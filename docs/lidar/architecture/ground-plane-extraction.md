# LiDAR ground plane extraction: architecture specification

> **Status: Specification; Not Yet Implemented**
>
> **Planned** ground plane extraction subsystem.
> Production code uses `HeightBandFilter` ([internal/lidar/l4perception/ground.go](../../../internal/lidar/l4perception/ground.go)),
> a simple fixed-height band filter (floor −2.8 m, ceiling +1.5 m).
> The tile-based plane-fitting approach described below is a future evolution.

Geographic persistence follows the repository-wide [S2 geographic-indexing
decision](geographic-indexing.md). S2 partitions global data; it does not replace
the metre-scale surface tiles used for ground modelling.

## 1. Overview & motivation

### Purpose

A **ground plane extraction subsystem** within L4 Perception that models the road surface as a piecewise-planar grid of tiles. The ground plane provides a stable geometric reference for measuring object heights above ground, enabling robust object classification and reducing false positives from ground clutter.

### Architecture principles

**Sensor-iterative (LiDAR-only first):** All local PCAP observations are sensor-iterative. The ground plane subsystem **must function with the LiDAR sensor alone, with no GPS**. GPS is only additive; it supplies WGS84 geometry and canonical S2 indexing but is never required for core ground plane extraction or height-above-ground queries. Every algorithm described in this document operates in sensor-local coordinates by default.

**Two-tier ground model:** The system distinguishes between:

1. **Local scene ground**: per-observation-session ground tiles settled from live LiDAR returns. These are the working data for real-time perception.
2. **Global published ground**: persistent WGS84 ground geometry partitioned by canonical S2 L13 cells, with the L10 parent used for coarse filesystem grouping. It accumulates across observation sessions and remains a shared, publishable artefact. The S2 cell is an index around the detailed metre-scale ground tiles, not a replacement for their geometry or a site/session identity.

### Motivation

The current L4 `HeightBandFilter` ([internal/lidar/l4perception/ground.go](../../../internal/lidar/l4perception/ground.go)) removes ground returns using fixed Z-band thresholds (floor at −2.8 m, ceiling at +1.5 m, chosen for a ~3 m sensor mount; the deployed sensor sits ~2.3 m above the road, where the floor is about 0.5 m below the road surface). This approach has limitations:

1. **No geometric surface model**: The filter discards ground points but doesn't model the surface itself. Height-above-ground measurements require a reference plane for accurate object classification (e.g., distinguishing pedestrians from vehicles).
2. **Fixed thresholds vulnerable to terrain variation**: San Francisco's hilly streets exhibit significant slope and curvature; a fixed floor height misclassifies points on steep grades.
3. **No confidence metric**: The current system cannot report "this area's ground is flat within ±5 cm" or "high curvature here—height measurements unreliable".
4. **No spatial awareness**: Height bands don't capture discontinuities like kerbs, driveways, speed humps, or transitions between road plates.

The ground plane subsystem addresses these needs by:

- **Extracting a geometric surface model** validated by point returns but defined as a mathematical surface (plane equations per tile)
- **Settling rapidly** to provide stable height references within seconds of observation
- **Handling discontinuous surfaces**: modelling flatness and curvature locally without requiring a global solver
- **Providing confidence metrics**: queryable per-tile planarity and coverage statistics
- **Optionally publishing geographic geometry**: WGS84 geometry partitioned by canonical S2 L13 for integration with mapping tools and multi-device deployments (GPS additive, never required)

### Relationship to existing systems

The ground plane subsystem is part of **L4 Perception**, publishing a non-point-based interface (plane equations per tile) that is unioned into scene understanding alongside point-based cluster outputs:

```
L1 Packets → L2 Frames → L3 Background Grid → L4 Perception → L5 Tracks → L6 Objects
                                                  ├── Clustering (point-based)
                                                  ├── Ground Plane (surface-based)
                                                  └── Height-above-ground queries
```

- **L3 Background Grid** identifies static scene elements via EMA-updated per-cell range statistics and neighbour confirmation. It distinguishes background (stationary) from foreground (moving) but doesn't model surface geometry.
- **L4 Ground Plane** (within [internal/lidar/l4perception/](../../../internal/lidar/l4perception)) consumes points classified as static ground (from L3 or raw frames) and fits local plane equations to build a geometric surface model. It publishes a `GroundSurface` interface: a non-point-based representation of the scene geometry.
- **L4 Clustering** uses the ground plane to compute height-above-ground for each cluster, improving object classification and reducing ground-clutter false positives.

This keeps all perception-level scene understanding within L4, maintaining the L3 grid's role as a fast foreground/background separator while adding geometric reasoning for height-based classification.

---

## 2. Ground surface model

### Piecewise-Planar tile representation

The ground surface is modelled as a **mosaic of locally-flat tiles** with curvature and discontinuities at tile boundaries. Each tile stores:

1. **Plane equation**: Unit normal vector **n** = (nx, ny, nz) and scalar offset **d** such that a point (x, y, z) lies on the plane if **n** · (x, y, z) = d. Equivalently: nx·x + ny·y + nz·z = d.
2. **Confidence metrics**: Point count, planarity score (ratio of eigenvalues from PCA), last-update timestamp.
3. **Settlement status**: Boolean indicating whether the tile has sufficient observations to be considered stable.
4. **Bounding box**: Tile centre and extents in the grid's coordinate frame.

### Local plane fitting: no global solver

Each tile fits its plane **independently** via incremental algorithms:

- **Incremental PCA**: Maintain per-tile running sum of points, sum of squared deviations, and 3×3 covariance matrix. Update eigenvalue decomposition periodically (e.g., every 10 observations or when settlement check is triggered).
- **Least-squares plane fit**: Alternatively, accumulate ΣX, ΣY, ΣZ, ΣXX, ΣXY, etc., and solve the normal equations for best-fit plane coefficients.

Both methods support **online updates** without storing all historical points, enabling efficient streaming operation on resource-constrained hardware (Raspberry Pi 4).

**Rationale for local fitting:**

- San Francisco's streets have **known high-curvature zones** (steep hills, curved intersections). A global plane solver would fail or require expensive iterative optimisation.
- Local tiles can have different Z-heights and orientations (e.g., driveway ramps, kerbs, speed humps).
- Independent tile fitting is **parallelizable** and **incrementally updatable**, matching the streaming data model.

### Discontinuity handling

Tile boundaries may exhibit:

- **Height discontinuities** (kerbs, driveways): Adjacent tiles have different Z-offsets.
- **Slope transitions** (road curvature, hills): Adjacent tiles have different normal vectors.
- **Coverage gaps**: Occlusion or limited sensor visibility leaves some tiles unobserved.

The system **does not enforce continuity constraints** between tiles. Each tile is an independent surface patch. Downstream consumers (L4 perception) can detect discontinuities by comparing adjacent tile normals and offsets.

---

## 3. Grid structure & alignment

### Two-Tier grid model

The ground plane operates at two distinct spatial scales:

#### Tier 1: local scene grid (sensor-iterative)

The **local scene grid** is the primary working data, settled from live LiDAR returns during each observation session. It operates in sensor-local Cartesian coordinates and requires **no GPS**.

- **Grid axes**: X = right, Y = forward, Z = up (sensor-local frame, matching `SphericalToCartesian` output).
- **Origin**: Sensor position (0, 0, 0).
- **Tile indexing**: Integer indices (ix, iy) with tile centre at (ix · tileSize, iy · tileSize) relative to sensor origin.
- **Tile size**: Configurable, default 1.0 m × 1.0 m (see tile size table below).
- **Coverage**: Determined by sensor range and visibility; typically 50–100 m radius.
- **Lifecycle**: Created per observation session; settles within seconds; discarded when session ends (or published to the global dataset if GPS is available).

This is the only tier required for core perception. The system **must** function at this tier with LiDAR data alone.

#### Tier 2: global published dataset (GPS-enhanced, optional)

When a GPS WGS84 position is available, settled local tiles can be transformed to
WGS84 geometry and published in a persistent S2-partitioned dataset:

- **Fine geographic partition**: canonical S2 L13, calculated from the WGS84
  position associated with the geometry.
- **Coarse partition**: canonical S2 L10, derived from the L13 CellID with
  `Parent(10)` and used for filesystem grouping.
- **Surface resolution**: the local ground polygons retain their metre-scale
  bounds and plane parameters. L13 is the database/aggregation partition, not
  the ground-tile size.
- **Persistence**: L13-partitioned records are stored in SQLite and exportable
  as a shared artefact. They can be loaded to seed a local scene before LiDAR
  settling completes.
- **Diff/merge**: a settled session is compared with records in the applicable
  L13 partition. Consistent ground strengthens confidence; divergence triggers
  re-evaluation for construction, seasonal change, or bad alignment.
- **Identity**: site, sensor deployment, and observation-session IDs remain
  separate. Several of each may legitimately contribute to one L13 cell.

Global tiles contain aggregate statistics from multiple observation sessions:

| Field             | Description                                         |
| ----------------- | --------------------------------------------------- |
| Mean plane normal | Weighted average of contributing local tile normals |
| Mean Z-offset     | Weighted average ground height                      |
| Session count     | Number of observation sessions contributing         |
| Last updated      | Timestamp of most recent contribution               |
| Acquisition range | Earliest and latest observation across the sessions |
| Confidence        | Combined planarity from all contributing sessions   |

### WGS84 alignment and S2 partitioning (tier 2)

When GPS is available, the local sensor-frame grid can be transformed through
an East/North local tangent plane to WGS84 geometry, then indexed by S2:

**Benefits of Cartesian geographic alignment:**

1. **Multi-device fusion**: Multiple sensors at different locations can contribute to a shared ground dataset by mapping observations into WGS84 and the same L13 partition.
2. **Export to GIS tools**: Tiles can be exported as WGS84 GeoJSON polygons or ASC raster grids carrying canonical S2 L13 metadata for inspection in QGIS, Google Earth, and similar tools.
3. **Terrain databases**: Future integration with external elevation models (e.g., USGS DEMs) for prior seeding or validation.

**Tradeoff:** Geographic publication requires a coordinate transform from
sensor-local spherical (distance, azimuth, elevation) → sensor-local Cartesian
(X=right, Y=forward, Z=up) → world-frame Cartesian (X=East, Y=North, Z=up) →
WGS84. S2 is applied after that transform. It does not provide the transform or
replace the precise geometry.

### Tile size selection

Tile size trades off between:

- **Spatial resolution**: Smaller tiles capture fine-grained features (kerb edges, potholes) but require more storage and suffer from sparser observations per tile.
- **Robustness**: Larger tiles average out noise and converge faster but miss local discontinuities.
- **Computational cost**: Number of tiles grows as (coverage area / tile size²).

**Recommended tile sizes:**

| Tile size | Use case                                                                 | Typical tile count |
| --------- | ------------------------------------------------------------------------ | ------------------ |
| 0.5 m     | High-resolution mapping; detect kerbs and small features                 | ~10,000 for 50 m²  |
| 1.0 m     | **Default**: Balance between detail and performance for urban streets    | ~2,500 for 50 m²   |
| 2.0 m     | Coarse mapping; rapid convergence for low-point-density or sparse scenes | ~625 for 50 m²     |

For velocity.report's traffic monitoring use case, **1.0 m × 1.0 m tiles** are recommended: sufficient resolution to model road curvature and kerbs without excessive tile proliferation.

### Coordinate transforms

**Sensor spherical → Sensor Cartesian:**

Points transform through `SphericalToCartesian` → `ApplyPose` → floor division to tile indices, reusing existing transform functions in [internal/lidar/l4perception/](../../../internal/lidar/l4perception).

The ground plane subsystem **can optionally** integrate with GPS/PTP parsing (see [internal/lidar/l1packets/parse/extract.go](../../../internal/lidar/l1packets/parse/extract.go)) to obtain sensor position and heading for the pose transform. Without GPS, only Tier 1 local scene tiles are available (which is sufficient for all core perception tasks).

### Relationship to L3 polar background grid

The L3 `BackgroundGrid` and L4 ground plane serve complementary roles:

| Aspect               | L3 Background Grid (polar)                       | L4 Ground Plane (Cartesian)                             |
| -------------------- | ------------------------------------------------ | ------------------------------------------------------- |
| **Geometry**         | Rings × azimuth bins                             | Cartesian tiles (sensor-local or WGS84-referenced)      |
| **Purpose**          | Foreground/background separation                 | Surface modelling for height-above-ground               |
| **Representation**   | Per-cell range statistics (mean, spread, freeze) | Per-tile plane equation (normal, offset)                |
| **Update rate**      | Per-frame EMA updates                            | Incremental PCA/least-squares                           |
| **Coordinate frame** | Sensor-centric polar                             | Sensor-local Cartesian (Tier 1) or world-frame (Tier 2) |
| **Export format**    | VTK ImageData, ASC (debugging)                   | GeoJSON, ASC raster, VTK StructuredGrid                 |
| **GPS required**     | No                                               | No (Tier 1); Yes (Tier 2 global dataset)                |

The ground plane can consume **ground-classified points** from the L3 background grid (cells marked as static and within ground Z-band) or operate independently on raw L2 frame points filtered by elevation. Initial implementation should support both modes for flexibility.

---

## 4. Settlement & stabilisation

### Fast convergence via incremental algorithms

Each tile must converge rapidly to a stable plane estimate. Target: **settled within 5–10 seconds** of first observation (approximately 50–100 LiDAR frames at 10 Hz).

**Incremental covariance accumulation:**

For each new point (x, y, z) added to tile (ix, iy):

1. Update running statistics:

   ```
   n += 1
   sum_x += x;  sum_y += y;  sum_z += z
   sum_xx += x*x;  sum_yy += y*y;  sum_zz += z*z
   sum_xy += x*y;  sum_xz += x*z;  sum_yz += y*z
   ```

2. When `n ≥ minPointsForPlane` (e.g., 10 points), compute mean and covariance matrix:

   ```
   mean = (sum_x/n, sum_y/n, sum_z/n)
   cov[i,j] = (sum_ij / n) - (sum_i/n)*(sum_j/n)
   ```

3. Perform eigenvalue decomposition of covariance matrix. Smallest eigenvector is plane normal **n**; offset **d** = **n** · mean.

**Efficiency:** No need to re-fit from scratch; eigenvalue decomposition is ~O(1) for 3×3 matrices (closed-form solution via cubic equation).

### Minimum point threshold

A tile is marked **settled** when:

1. `pointCount ≥ minPointsForSettlement` (recommended: 20 points)
2. `planarityScore ≥ minPlanarityThreshold` (e.g., 0.95: see Confidence section)
3. `timeObserved ≥ minSettlementDuration` (e.g., 5 seconds)

Tiles that don't meet these criteria are marked **unsettled** and excluded from height-above-ground queries.

### Freeze/Lock mechanism

Once a tile is **settled**, it enters a **locked baseline** state analogous to the L3 background grid's freeze mechanism:

- **New observations within tolerance** (±2 cm from plane) increment a confirmation counter and update plane parameters with a low alpha (e.g., 0.01).
- **Observations outside tolerance** (potential ground change or outlier) decrement confirmation counter. If counter falls below threshold, tile reverts to **unsettled** and re-accumulates.
- **Freeze window**: After detecting a potential outlier, the tile freezes updates for a short duration (e.g., 3 seconds) to avoid thrashing from transient occlusions (vehicle shadows, debris).

### Warm-up vs steady-state behaviour

**Warm-up phase (first 10 seconds):**

- Tiles accumulate points aggressively with high update rate.
- Settlement checks run every 1 second.
- No height-above-ground queries permitted until sufficient tiles are settled.

**Steady-state phase (after warm-up):**

- Settled tiles update slowly (alpha = 0.01) for stability.
- Unsettled tiles continue accumulating at higher rate (alpha = 0.1).
- Settlement checks run every 10 seconds to reduce CPU load.

**Per-tile state machine:**

```
EMPTY → ACCUMULATING → SETTLED → LOCKED_BASELINE
         ↑                ↓
         └─── REACQUIRE ←─┘
            (outlier detected)
```

### Settlement propagation

Tiles settle **independently**; there is no spatial coupling during convergence. However, a tile's **confidence score** can inform its neighbours:

- If a tile has high planarity and many observations, adjacent tiles can seed their plane normals from the settled neighbour (orientation hint) to accelerate convergence.
- This is an **optional optimisation** and not required for correctness.

---

## 5. Confidence & curvature classification

### Per-Tile confidence metric

Each tile computes a **planarity score** from the eigenvalues of its covariance matrix:

Let λ₁ ≥ λ₂ ≥ λ₃ be the eigenvalues (sorted descending). For a perfect plane, λ₃ = 0 (no variance in the normal direction).

**Planarity score:**

```
planarity = 1 - (λ₃ / λ₂)
```

- **planarity ≈ 1.0**: Tile is highly planar (points lie on a tight plane)
- **planarity < 0.9**: Tile has significant scatter; potential curved surface or mixed ground/object returns
- **planarity < 0.5**: Tile is non-planar; unreliable for height measurements

**Classification thresholds:**

| Planarity | Classification       | Use for height queries? |
| --------- | -------------------- | ----------------------- |
| ≥ 0.95    | High-confidence flat | Yes                     |
| 0.85–0.95 | Moderate-confidence  | Yes, with caution       |
| 0.70–0.85 | Low-confidence       | No (warn user)          |
| < 0.70    | Non-planar/invalid   | No (exclude from map)   |

### Flatness vs curvature classification

**Flatness**: Measure of local planarity within a single tile (via planarity score).

**Curvature**: Measure of plane orientation change across adjacent tiles:

```
curvature = arccos(n₁ · n₂)
```

where n₁ and n₂ are normal vectors of adjacent tiles.

- **Low curvature** (<5°): Smooth, continuous surface (typical for straight road segments)
- **Medium curvature** (5–15°): Gentle slope change (curved road, ramp)
- **High curvature** (>15°): Sharp transition (kerb, speed hump, hill crest)

**Known high-curvature zones (San Francisco):**

- Steep hills (e.g., Filbert St, 31.5% grade → ~17° slope)
- Curved intersections (e.g., Lombard St switchbacks)
- Freeway on/off ramps

The system can pre-load a **curvature mask** from prior mapping data (if available) or learn curvature zones dynamically from observed plane normals.

### Confidence propagation to neighbours

A tile's confidence can inform adjacent tiles:

1. **Spatial smoothness prior**: If all 8 neighbours are high-confidence flat, a tile's planarity threshold can be relaxed (e.g., 0.90 instead of 0.95) since it's in a confirmed flat region.
2. **Boundary discontinuity detection**: If a tile's plane differs significantly from neighbours (large curvature or Z-offset), mark the boundary as a **discontinuity edge** (potential kerb or ramp).

This propagation is **optional** and can be implemented as a post-processing step after initial tile settlement.

### User-Queryable confidence

The system must support queries like:

`QueryFlatness(position, radius, tolerance)` queries flatness around a WGS84
position within its canonical S2 L13 partition by checking that all tiles are
settled, have planarity ≥ 0.95, and Z-deviation is within the tolerance. This
enables downstream consumers to assess height measurement reliability and flag
uncertain regions.

---

## 6. Pixel validation

### Ground plane validated by point returns

Each tile's plane equation is **derived from and checked against the raw LiDAR point returns**
that fall within its spatial bounds. The plane is not imposed externally; it is the
**least-squares or PCA fit to observed data**. This tests fit consistency in the configured
sensor frame, not independent physical accuracy of beam angles, sensor pose or absolute road
height. Repeated observations and same-source withheld points test repeatability, not absolute
accuracy; see [Sensor mount calibration](#sensor-mount-calibration).

**Validation process:**

1. **Point assignment**: Each incoming point (x, y, z) is assigned to tile (ix, iy) based on its world-frame X and Y coordinates.
2. **Inlier filtering**: Compute point's distance to current plane:
   ```
   distance = |n·(x,y,z) - d|
   ```
   If distance > outlierThreshold (e.g., 10 cm), mark as outlier and exclude from fit.
3. **Incremental fit update**: Inlier points update the tile's running covariance statistics and re-trigger plane fitting.

### Outlier rejection

Two outlier rejection strategies:

**1. RANSAC-like iterative fitting** (offline/batch mode, e.g., PCAP replay):

- Randomly sample 3 points, fit plane, count inliers within ε.
- Repeat N times, keep plane with most inliers.
- Refine plane with all inliers.

**2. Median-based filtering** (online/streaming mode):

- Maintain a circular buffer of recent point-to-plane distances (per tile).
- Compute median distance. Reject points with distance > 3 × median.
- This is computationally lighter than RANSAC and suitable for real-time operation.

**Recommendation:** Use median-based filtering for streaming; RANSAC for PCAP post-processing.

### Minimum coverage requirements

Not all tiles have equal sensor visibility:

- **Near-field tiles** (within 10 m) receive many points per frame due to dense azimuth/elevation sampling.
- **Far-field tiles** (>30 m) receive sparse points; may take minutes to accumulate sufficient observations.
- **Occluded tiles** (behind buildings, vehicles) may never be observed.

The system must track **coverage density** per tile. Each tile tracks `PointDensity` (points per m² per second); tiles below the minimum density threshold are excluded from confident height queries.

### Re-validation cadence

**Streaming mode:**

- Tiles re-validate incrementally with every frame (add new points, update covariance).
- Outlier checks run per-frame for new points.

**PCAP replay mode:**

- Multi-pass: first pass accumulates all points per tile, second pass fits planes, third pass refines with outlier rejection.
- Faster convergence than streaming (can use global statistics).

**Confidence decay:**

If a tile hasn't received new observations for `staleTimeout` (e.g., 60 seconds), its confidence score decays:

```
confidence *= exp(-deltaTime / decayTimeConstant)
```

This prevents stale tiles from being trusted indefinitely in dynamic environments (parked cars move, construction zones change).

---

## 7. Integration with existing pipeline

### Layer position: L4 perception (ground surface interface)

The ground plane is part of **L4 Perception**, publishing a **non-point-based interface** (`GroundSurface`) that is unioned with point-based clustering for scene understanding:

```
L2 Frames (SphericalToCartesian)
    ↓
L3 Background Grid (identifies static points)
    ↓
L4 Perception
    ├── Ground Plane Extractor → GroundSurface interface (plane equations per tile)
    ├── Clustering (DBSCAN → WorldCluster)
    └── Height-above-ground queries (using GroundSurface)
         ↓
L5 Tracking
```

The `GroundSurface` interface is deliberately **non-point-based**: it exposes plane equations, height queries, and confidence metrics rather than point clouds. This allows L4 clustering to query height-above-ground without coupling to the internal tile representation.

### Two operating modes

**Mode 1: Post-L3 (uses background grid)**

- L3 background grid classifies points as background/foreground.
- Ground plane extractor consumes **static background points within ground Z-band** (e.g., −2.6 m < Z < −2.0 m about a road near −2.3 m at the deployed ~2.3 m mount).
- Advantage: Pre-filtered points reduce noise; faster convergence.
- Disadvantage: Depends on L3 settlement (background grid must stabilise first).

**Mode 2: Direct from L2 (independent)**

- Ground plane extractor receives all L2 frame points, applies its own ground filter (simple Z-band threshold, e.g. −2.8 m < Z < −1.8 m at the deployed ~2.3 m mount).
- Fits planes independently of L3 background grid.
- Advantage: No dependency on L3 settlement; can operate in parallel.
- Disadvantage: More noisy points (vehicles, pedestrians) require robust outlier rejection.

**Recommendation:** Support both modes via configuration flag. Default to Mode 1 (post-L3) for production; Mode 2 for offline PCAP analysis where L3 grid may not be available.

### Replacing heightBandFilter

The current `HeightBandFilter` in [internal/lidar/l4perception/ground.go](../../../internal/lidar/l4perception/ground.go) uses fixed `FloorHeightM` and `CeilingHeightM` thresholds.

**Migration path:**

1. **Phase 1 (co-existence)**: Ground plane extractor runs in parallel with HeightBandFilter. Both produce height-filtered points; compare outputs for validation.
2. **Phase 2 (hybrid)**: Phase 2 hybrid uses the tile's Z-offset as a dynamic floor threshold instead of fixed constants.
3. **Phase 3 (replacement)**: HeightBandFilter replaced by `GroundPlaneFilter` that queries the ground plane grid directly.

**Backward compatibility:** HeightBandFilter remains available as a fallback if ground plane is unsettled or unavailable.

### Data flow diagram

```
┌─────────────────┐
│ L1: UDP Packets │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ L2: Frame Build │ (SphericalToCartesian → sensor-local Cartesian)
└────────┬────────┘
         │
         ▼
┌──────────────────┐
│ L3: Background   │
│     Grid         │
│ (foreground sep) │
└────────┬─────────┘
         │ Ground-classified static points
         ▼
┌───────────────────────────────────────────────────────────┐
│ L4: Perception                                            │
│                                                           │
│  ┌─────────────────────┐    ┌──────────────────────────┐  │
│  │ Ground Plane        │    │ Clustering (DBSCAN)      │  │
│  │ Extractor           │    │                          │  │
│  │ (tile plane fitting)│───▶│ height-above-ground      │  │
│  │                     │    │ queries via GroundSurface│  │
│  └─────────┬───────────┘    └──────────────────────────┘  │
│            │                                              │
│  ┌─────────▼───────────┐   (optional, GPS additive)       │
│  │ Global Ground       │                                  │
│  │ S2 L13 partitions   │                                  │
│  └─────────────────────┘                                  │
└───────────────────────────────────────────────────────────┘
         │
         ▼
┌───────────────────────┐
│ L5: Tracking          │
└───────────┬───────────┘
            │
            ▼
┌───────────────────────┐
│ L6: Object classes    │
└───────────────────────┘
```

### Export formats

The ground plane grid must support export for visualisation and analysis:

**1. ASC Raster Grid** (existing format used by background grid):

```
ncols 100
nrows 100
xllcorner 0.0
yllcorner 0.0
cellsize 1.0
NODATA_value -9999
<grid of Z-offsets, row-major>
```

**2. VTK StructuredGrid** (for ParaView/LidarView):

A VTK `StructuredGrid` file with `WholeExtent` matching the grid dimensions (e.g. `0 99 0 99 0 0`). The `Points` array contains X/Y/Z coordinates for each grid vertex. `CellData` arrays carry per-tile attributes: `PlaneNormalX`, `PlaneNormalZ`, `Planarity`, and `PointCount`.

**3. GeoJSON** (for GIS tools):

A GeoJSON `FeatureCollection` where each feature represents one ground tile.
Each feature's `geometry` is a WGS84 `Polygon` following RFC 7946 coordinate
ordering. Each feature and collection carries its canonical S2 L13 token.
Feature `properties` include:

| Property       | Type     | Description                     |
| -------------- | -------- | ------------------------------- |
| `z_offset`     | float    | Ground height (e.g. −2.3 m)     |
| `plane_normal` | [3]float | Unit normal vector (nx, ny, nz) |
| `planarity`    | float    | Planarity score (0–1)           |
| `point_count`  | int      | Observation count               |
| `settled`      | bool     | Whether the tile has converged  |

The collection also carries the interpretation members of the
[prior file format](geometry-prior-service.md) (§File format specification) in its `metadata`
object: coordinate reference system, units, vertical reference, acquisition interval, dataset and
processing versions, and sources with their terms. A tile contributed as a prior takes the
allow-list's member names, as the prior format's ground-plane mapping sets out. The tiles are
measured spatial data about the
road surface at those times, not a survey of the road or a statement of its current condition; see
[Geometry priors: data purpose and interpretation](../../geometry-priors-data-purpose.md).

**4. PCD (Point Cloud Data)**: Export tile centres with attributes:

```
# .PCD v0.7
FIELDS x y z normal_x normal_y normal_z planarity point_count
SIZE 4 4 4 4 4 4 4 4
TYPE F F F F F F F I
...
```

These exports integrate with the existing `exportFrameToASC` workflow and LidarView standards (see [docs/lidar/architecture/lidar-background-grid-standards.md](lidar-background-grid-standards.md)).

---

## 8. Data structures (Go)

### Core types

**`GroundTile`**: Stores tile spatial bounds (centre, size), plane equation (normal vector + offset), running statistics for incremental fitting (sums and sums-of-squares for x/y/z and their cross-products), settlement state (planarity score, settled boolean, confirmation counter), freeze mechanism (frozen-until timestamp, locked-baseline flag analogous to `BackgroundCell`), and coverage metrics (point density). Target: [internal/lidar/l4perception/](../../../internal/lidar/l4perception).

**`GroundPlaneGrid`** (Tier 1): Sparse hash map of `TileIndex` (integer ix, iy pair) → `*GroundTile` with configurable tile size, settlement thresholds (min points, min planarity, min duration), and outlier tolerance. Protected by `sync.RWMutex`. Tracks aggregate statistics (total points, settled/unsettled tile counts). Config via `GroundPlaneParams`, which mirrors the `BackgroundParams` pattern and adds stale timeout, per-state update alphas, and an outlier-rejection toggle.

**`GroundSurface` interface**: Non-point-based interface published to the rest of L4 Perception. Exposes `QueryHeightAboveGround(x, y, z) → (height, confidence, ok)`, `IsSettled() → bool`, and `TileAt(x, y) → (normal, offset, confidence, ok)` without leaking the internal tile representation.

**`GlobalGroundDataset`** (Tier 2, GPS-required): future
S2-L13-partitioned storage aggregating WGS84 ground geometry across sessions.
Each record retains the detailed ground bounds and stores the canonical L13
CellID/token plus `MeanNormal`, `MeanZOffset`, `SessionCount`,
`LastUpdatedNanos`, `Confidence`, `TotalPoints`, and the acquisition range. L10 is derived with
`Parent(10)` for filesystem grouping; it is not calculated independently.
Implementation must define how ground polygons crossing an L13 boundary are
split or multi-indexed without inventing a parallel string-bucket scheme.

### Key methods

**`AddPoint(x, y, z, timestamp)`**: Checks outlier distance for settled tiles (rejecting points beyond threshold, decrementing confirmation counter, applying 3-second freeze), updates running sums for unsettled tiles, triggers `FitPlane` when point count meets the settlement threshold, and performs slow EMA updates for already-settled tiles. Promotes to locked baseline when confirmation count exceeds threshold.

**`FitPlane(tile)`**: Computes 3×3 covariance matrix from running sums, performs eigenvalue decomposition to extract the smallest eigenvector as plane normal, and computes planarity as `1 − λ₃/λ₂`.

**`DistanceToPlane(x, y, z)`**: Absolute dot-product distance `|n·p − d|`.

**`QueryHeightAboveGround(x, y, z)`**: Looks up tile by `floor(x/tileSize)`, returns signed distance to plane and tile's planarity score. Returns `ok=false` if no settled tile exists at (x, y).

**`WorldToTileIndex(x, y)`**: Floor division of world coordinates by tile size.

**`GetOrCreateTile(idx)`**: Lazy tile creation with default horizontal normal (0, 0, 1) and unsettled state.

### Storage schema

Planned SQLite table `ground_plane_snapshots` will store periodic snapshots as
gzip-compressed gob-encoded tile arrays with SHA256 dedup hash, indexed by
timestamp. Columns include sensor ID, WGS84 origin, canonical S2 L13 token, tile
size, settled tile count, total point count, and JSON-serialised
`GroundPlaneParams`. Future Tier 2 records retain the precise WGS84 measurement
at the geometry boundary and use canonical L13 for every geographic lookup;
the SQLite representation must first resolve S2 `uint64` versus signed 64-bit
`INTEGER`, canonical-token strings, indexes, migrations, and JSON
serialisation.

---

## 9. Open questions

### Sensor mount calibration

**Problem:** The sensor's tilt angle (pitch, roll) relative to gravity affects the ground plane orientation in sensor frame. A sensor mounted with 2° forward tilt will observe the ground plane at a different angle than a perfectly level sensor.

**Options:**

1. **Manual calibration**: User provides pitch/roll/yaw offsets during sensor setup. Apply correction transform before ground plane fitting.
2. **Ground-plane orientation screen (offline)**: Compare normals of settled tiles over multiple
   ranges and azimuths. Apparent tilt may come from road slope or sensor pose. Without
   independent level or pose evidence, this is a diagnostic, not an automatic correction.
3. **IMU integration**: Use IMU (if available) to measure sensor orientation relative to gravity. Apply IMU-derived transform to correct LiDAR points.

**Recommendation:** Start with manual, independently referenced mount calibration; use
settled-ground analysis as an offline diagnostic, not an automatic pose update. IMU integration
is future work (requires hardware support).

#### Beam-elevation bias

A common beam-elevation bias is an intrinsic hypothesis, not a fourth rigid-body rotation.
With the sign convention used in the
[December 28 LEVEL review](../operations/brief/research-briefing-2026-12-28.md), a small effective
offset δ (radians) changes apparent height on level ground by approximately −ρδ at horizontal
range ρ. A plane-plus-radial fit and per-ring residuals can screen apparent geometry: see the
[December 21 briefing](../operations/brief/research-briefing-2026-12-21.md). A fixed site cannot
separate crown, camber, vertical curvature, pose, common angle bias, or ring-dependent angle and
range errors.

For example, a common 0.1° bias at 10, 30 and 50 m predicts apparent height residuals of about
−17, −52 and −87 mm. If three rings each sample only one of those ranges, zero common bias and
three different road-patch heights can give identical residuals. Repeating the same sweeps does
not distinguish them.

Report ring/range/azimuth coverage and uncertainty; report insufficient evidence where coverage
is inadequate. Neither large nor small per-ring spread identifies a hardware calibration error.
Physical attribution requires independently surveyed geometry spanning rings, ranges and
azimuths, a constrained sensor pose and a withheld check. Keep the apparent fit, source
calibration table and a validated correction distinct. Do not apply an inferred offset to the
parser, tracker or defaults. Any future validated correction must identify the capture-matched
table and version, then replay and re-evaluate geometry, height and metric outputs.

The current L3 global and regional ground fits require settled cells and a complete, finite ring
elevation table in the same locked snapshot; invalid or absent angles make the surface
unavailable, not a flat plane at Z = 0. The pipeline clears cached fits if these inputs become
unavailable. Pandar40P embedded correction tables must contain every channel exactly once with
valid finite angles and times. Persisted ring tables must also distinguish missing JSON values
from genuine zero degrees. Region-map placement rejects incomplete or invalid metadata; the
legacy ASC export labels caller, live-manager or XY-only approximations separately from stored
metadata. Neither the export nor default-table backfill proves capture-specific calibration.
Structural validation of a table does not establish its physical accuracy.

### Multi-Pass PCAP vs single-pass streaming

**PCAP replay mode:**

- Multiple passes enable global statistics (e.g., compute median Z-offset across all observations before fitting planes).
- Can use RANSAC with larger sample sizes for better outlier rejection.
- Slower but more accurate.

**Streaming mode:**

- Single-pass only; must make decisions with limited context.
- Relies on incremental algorithms and median-based outlier filtering.
- Faster but less robust to transient occlusions.

**Recommendation:** Support both modes. PCAP analysis tool ([internal/lidar/lidarbench/lidarbench.go](../../../internal/lidar/lidarbench/lidarbench.go)) should use multi-pass for maximum accuracy; live streaming uses single-pass incremental algorithms.

### GPS geo-referencing integration (additive only)

**Principle:** GPS is strictly additive. The ground plane **must** function without GPS. GPS enables Tier 2 global dataset population and geographic exports but is never required for core perception.

**Current state:** GPS parsing exists ([internal/lidar/l1packets/parse/extract.go](../../../internal/lidar/l1packets/parse/extract.go)) but integration with LiDAR pipeline is incomplete.

**When GPS is available:**

1. **Sensor WGS84 position and elevation** to geo-reference detailed ground geometry and calculate its canonical L13 partition.
2. **Sensor heading** (compass bearing) to transform sensor-local X/Y → world-frame East/North.
3. **Timestamp synchronisation**: GPS time must align with LiDAR frame timestamps (PTP or GPS-disciplined system clock).

**When GPS is unavailable (primary operating mode):**

- Tier 1 local scene grid operates in sensor-local coordinates.
- Height-above-ground queries, clustering, and all L4 perception functions work normally.
- No geographic exports (GeoJSON tile corners require a precise WGS84 position).
- No Tier 2 global dataset population (requires geographic positioning).

**Recommendation:** GPS integration is a separate enhancement phase. Core ground plane implementation is LiDAR-only.

### Integration with external elevation models

**Future enhancement:** Seed ground plane tiles from prior terrain data (e.g., USGS DEMs, OpenStreetMap elevation layers).

**Benefits:**

- Faster convergence (start with prior estimate).
- Coverage for occluded areas (sensor never observes but terrain model provides estimate).

**Challenges:**

- External DEMs may be outdated (construction, road changes).
- Resolution mismatch (DEM at 10 m resolution vs ground plane at 1 m).
- Licensing and data availability.

**Recommendation:** Defer to future work. Initial implementation uses LiDAR observations only.

### Ground plane maintenance in dynamic environments

**Problem:** Parked cars, construction equipment, temporary barriers can occlude ground points. How to maintain ground plane when parts of the scene change?

**Options:**

1. **Confidence decay**: Tiles not observed for >60 seconds lose confidence; excluded from queries.
2. **Temporal filtering**: Maintain history of plane parameters per tile; detect sudden changes (construction, kerb modification) and flag for manual review.
3. **Multi-device cross-validation**: If multiple sensors observe the same area, compare their ground plane estimates to detect sensor-local occlusions.

**Recommendation:** Implement confidence decay (Option 1) for initial version. Temporal filtering (Option 2) is future enhancement for long-running deployments.

### OpenStreetMap integration (future V2)

**Vision:** Import OSM polylines (kerbs, crosswalks, signs, road edges) as real-world geometric anchors for ground plane validation and refinement.

**Import workflow (v1: read-only, optional):**

OSM import is explicitly opt-in. It is not part of the offline default and must
not run unless the operator enables remote map/prior requests for the
deployment.

1. Query OSM Overpass API for road geometry within the selected global dataset's WGS84 bounds.
2. Parse polylines (ways) for kerb lines, crosswalks, stop lines, sign positions.
3. Project OSM features onto the ground plane grid as **anchor constraints**: known height discontinuities (kerbs: +0.15 m), known flat regions (crosswalks), known positions (signs).
4. Use anchors to validate and refine ground plane tile boundaries.

**Update workflow (v2: write-back, requires OSM API key):**

1. Compare settled ground plane against existing OSM data.
2. Identify discrepancies: kerb positions shifted, crosswalk faded/repainted, new road features.
3. Propose edits to OSM as changesets with more accurate positions derived from LiDAR measurements.
4. Requires user authentication via OSM API key and manual review before submission.

**Privacy note:** OSM write-back shares geometric features (kerb positions, road edges); never vehicle data or PII. This is consistent with privacy-first design as it enriches the public map, not a private database.

**Deferred to:** Future work (v2). Core ground plane and the Tier 2 global dataset must be stable first.

---

## References

### Related documents

- **LiDAR Data Layer Model**: [docs/lidar/architecture/LIDAR_ARCHITECTURE.md](LIDAR_ARCHITECTURE.md) (six-layer model, L1–L6 definitions)
- **Background Grid Standards**: [docs/lidar/architecture/lidar-background-grid-standards.md](lidar-background-grid-standards.md) (VTK/PCD export standards, ROS interop)
- **L3 Background Grid**: [internal/lidar/l3grid/background.go](../../../internal/lidar/l3grid/background.go) (EMA updates, freeze mechanism, settlement detection)
- **L4 HeightBandFilter**: [internal/lidar/l4perception/ground.go](../../../internal/lidar/l4perception/ground.go) (current Z-band filtering, replacement target)
- **PCAP Analysis Tool**: [internal/lidar/lidarbench/lidarbench.go](../../../internal/lidar/lidarbench/lidarbench.go) (multi-pass pipeline, export formats)

### External standards

- **VTK File Formats**: [VTK XML formats](https://vtk.org/wp-content/uploads/2015/04/file-formats.pdf) (`.vti`, `.vts`, `.vtp`)
- **GeoJSON Specification**: [RFC 7946](https://tools.ietf.org/html/rfc7946) (geographic feature collections)
- **PCD Format**: [Point Cloud Data](https://pointclouds.org/documentation/tutorials/pcd_file_format.html) (PCL standard)
- **WGS84 / EPSG:4326**; [World Geodetic System 1984](https://epsg.io/4326) (precise geometry reference; S2 remains the geographic identity)

---

## Implementation roadmap

### Phase 1: core extraction (MVP)

- [ ] Implement `GroundTile` and `GroundPlaneGrid` structs
- [ ] Incremental covariance accumulation and plane fitting (PCA-based)
- [ ] Tile settlement detection (point count + planarity + duration)
- [ ] Basic outlier rejection (median-based filter)
- [ ] Integration with L2 frames (Mode 2: direct from frames)
- [ ] ASC raster grid export
- [ ] Unit tests for plane fitting accuracy

### Phase 2: confidence & stability

- [ ] Planarity score computation (eigenvalue ratio)
- [ ] Freeze/lock mechanism (similar to BackgroundCell)
- [ ] Confidence decay for stale tiles
- [ ] Neighbour-based curvature detection
- [ ] VTK StructuredGrid export (ParaView/LidarView)
- [ ] Integration tests with PCAP replay

### Phase 3: pipeline integration

- [ ] Mode 1: Post-L3 integration (consume ground-classified points from background grid)
- [ ] Replace HeightBandFilter with GroundPlaneFilter
- [ ] L4 perception: query `HeightAboveGround` per cluster
- [ ] GeoJSON export (requires GPS geo-referencing)
- [ ] Multi-pass PCAP analysis (global statistics, RANSAC)

### Phase 4: production hardening

- [ ] Storage: `ground_plane_snapshots` table and periodic flushing
- [ ] Performance profiling (target: <5 ms per frame on Raspberry Pi 4)
- [ ] Spatial index (R-tree or quad-tree) for fast radius queries
- [ ] Sensor mount calibration (manual pitch/roll/yaw correction)
- [ ] Documentation: user guide, calibration procedure, troubleshooting

### Phase 5: future enhancements

- [ ] Independently referenced sensor tilt calibration; offline ground-shape diagnostic
- [ ] Multi-device ground plane fusion
- [ ] External DEM integration (USGS, OSM elevation)
- [ ] Temporal change detection (construction zone monitoring)
- [ ] IMU integration for dynamic tilt correction
- [ ] Tier 2 global dataset: canonical S2 L13 partitioning and diff/merge across observation sessions
- [ ] Derive the S2 L10 filesystem parent with `CellID.Parent(10)`; never by token-prefix manipulation
- [ ] Decide SQLite/JSON representation for canonical L13 and add known-vector, hierarchy, level-marker, and boundary tests
- [ ] OSM polyline import for anchor constraints (kerbs, crosswalks, signs)
- [ ] OSM write-back workflow (v2, requires API key)
- [ ] **Vector scene map**: Extend tile-based ground plane into polygon-based multi-feature representation with buildings, vegetation, and hierarchical LOD (see [docs/lidar/architecture/vector-scene-map.md](vector-scene-map.md))

---

## Conclusion

The ground plane extraction subsystem provides a geometric foundation for height-based object classification in velocity.report's LiDAR pipeline. By modelling the road surface as a mosaic of locally-flat tiles, it enables:

- **Accurate height-above-ground measurements** for pedestrian/vehicle/cyclist classification
- **Adaptive ground filtering** that handles San Francisco's hilly terrain and kerb discontinuities
- **Confidence-aware queries** for assessing measurement reliability
- **Optional WGS84 alignment with S2 L13 partitioning** for multi-device fusion and GIS integration (GPS additive)

The piecewise-planar tile approach balances **spatial resolution** (1 m tiles capture local features), **computational efficiency** (incremental PCA, O(1) per-tile updates), and **robustness** (outlier rejection, confidence decay). Settlement within 5–10 seconds ensures rapid deployment while maintaining stability via locked baseline mechanisms.

The ground plane lives within **L4 Perception**, publishing a `GroundSurface` interface: a non-point-based representation of the scene geometry that is unioned with point-based clustering for scene understanding. This preserves the existing L3 background grid's role for foreground/background separation while adding geometric surface reasoning within perception.

The **two-tier model** (local scene tiles + S2-partitioned global published ground) separates concerns: Tier 1 operates with LiDAR alone (sensor-iterative, no GPS dependency), while Tier 2 enriches the system when GPS is available, enabling cross-session accumulation and geographic exports. The system always functions with the LiDAR-only sensor; GPS is only additive.

Open questions around sensor calibration, GPS geo-referencing, and multi-device fusion are deferred to future work, allowing an incremental implementation path that delivers value early (accurate height measurements) while preserving extensibility for advanced features (geographic alignment, OSM integration, external terrain databases).
