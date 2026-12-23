```
░██    ░██ ░██████  ░██████   ░██████  ░██████   ░███    ░██
░██    ░██   ░██   ░██   ░██    ░██   ░██   ░██  ░████   ░██
░██    ░██   ░██  ░██           ░██  ░██     ░██ ░██░██  ░██
░██    ░██   ░██   ░████████    ░██  ░██     ░██ ░██ ░██ ░██
 ░██  ░██    ░██          ░██   ░██  ░██     ░██ ░██  ░██░██
  ░██░██     ░██   ░██   ░██    ░██   ░██   ░██  ░██   ░████
   ░███    ░██████  ░██████   ░██████  ░██████   ░██    ░███
```

# Vision

Long-term product direction for velocity.report,
guiding backlog pruning and prioritisation decisions.

---

## 1. Mission

Help neighbourhood change-makers measure and report on street-level vehicle behaviour;
with no cameras, no licence plates, and no personally identifiable information.
Measurements stay local, the user owns the data,
and reports are compelling enough to drive policy change.

### 1.1 Data science principle

The project favours transparent, replayable, metrics-driven analysis over opaque inference.
Core pipeline logic must remain inspectable and tunable;
future classification research is allowed only as an optional lane that competes against explicit
rule-based baselines on fixed scorecards and never becomes a black box dependency for the reporting
pipeline.

### 1.2 Physical-measurement qualification (05x)

The first qualified LiDAR outcome is a reproducible static-sensor **bumper-to-bumper following-distance** measurement, with observed versus inferred physical endpoints, object identity and trajectory support, uncertainty with declared interval meaning, independently reviewed references, excluded opportunity counts and a documented operating envelope. A plausible body, smooth track or estimator covariance does not establish absolute physical accuracy.

**D-36 ownership:** Gerardus registers and maintains the static street geometry; L5 owns dynamic physical bodies; L7 assembles scene relations; L8 measures, qualifies and aggregates physical interactions. The reference, observation, geometry, uncertainty, metric, scene and evidence work drives v0.5.3–v0.5.9; the unified backlog tags in D-37 identify specific deliverables. 06x is reserved for SLAM/mobile transfer with independent pose/clock gates. See [BACKLOG.md](BACKLOG.md).

## 2. End-state goal

A deployment on a residential street produces:

1. **A professional PDF report** on vehicle speeds, volumes, and behaviour: suitable for submission to a local authority or community meeting.
2. **A queryable database of transits** with a description interface that exposes dynamically generated statistics (driving styles, work-crew clearance, cyclist passing space, complete-stop counts at intersections, and time-of-day profiles such as school pick-up).

Both outputs draw from a fused scene built from radar and LiDAR data.

## 3. Sensor fusion architecture

### 3.1 Radar feeds

The OmniPreSense OPS243 sensor provides three complementary data feeds:

| Feed                  | OPS243 Command               | Description                                                                          | Current Status                                |
| --------------------- | ---------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------- |
| **Speed / magnitude** | `OS`, `OM`                   | Doppler speed and signal strength per detection                                      | ✅ Ingested (`radar_data`)                    |
| **Objects**           | `OJ`                         | Sessionised object events with classifier, duration, speed envelope, length estimate | ✅ Ingested (`radar_objects`)                 |
| **FFT**               | `OF` (Doppler) / `of` (FMCW) | Frequency-domain spectrum: enables multi-target separation and signature analysis    | ⬜ Command allowed; ingestion not implemented |

All three feeds should be ingested simultaneously so that a single vehicle pass yields:

- a speed trace (magnitude over time),
- an object record (start, end, maximum speed, classifier),
- an FFT signature (spectral shape for multi-target disambiguation).

The fused radar record is the **primary speed measurement** for every transit.

### 3.2 LiDAR feeds

The LiDAR pipeline (L1–L6) progressively adds spatial context:

| Capability                   | Pipeline Layer          | Description                                                            | Current Status                   |
| ---------------------------- | ----------------------- | ---------------------------------------------------------------------- | -------------------------------- |
| **Detection & clustering**   | L3 grid → L4 perception | Foreground extraction, DBSCAN clustering, OBB geometry                 | ✅ Implemented                   |
| **Tracking**                 | L5 tracks               | Kalman-filtered multi-frame identity, speed profile, trail             | ✅ Implemented                   |
| **Classification**           | L6 objects              | Category, size, vehicle class (rule-based; optional model research)    | ✅ Rule-based; research deferred |
| **Long-track speed profile** | L5 tracks               | Per-observation speed, heading, and bounding box over the full transit | ✅ Stored in `lidar_track_obs`   |

As LiDAR matures, it contributes:

- **Spatial track**: position trail through the scene.
- **Speed profile**: per-frame speed over the full transit, not just peak/min.
- **Classification**: object category, physical size, and vehicle class.
- **Proximity measurements**: distance between tracked objects (e.g. vehicle-to-cyclist gap).

### 3.3 Fused scene

A **scene** combines both sensor feeds for a given street segment:

```
Radar feeds (speed, objects, FFT)
    ↘
      Fused Transit Record  → PDF Report
    ↗              ↘ Description Interface
LiDAR feeds (tracks, trails, classification)
```

Fusion associates a radar transit with a LiDAR track by temporal overlap and directional
consistency. The fused transit record carries:

- **Speed authority**: radar Doppler (higher accuracy at range).
- **Spatial authority**: LiDAR track trail and bounding box.
- **Classification authority**: LiDAR geometry + radar FFT signature.

When only one sensor is available the record degrades gracefully:
radar-only deployments still produce speed reports;
LiDAR-only deployments still produce spatial tracks.

## 4. Storage strategy

### 4.1 Principle: no long-term point clouds

Raw point clouds are ephemeral processing inputs.
They are **never stored beyond the current analysis run**. Long-term storage holds only:

| Data                   | Representation                                    | Storage                   |
| ---------------------- | ------------------------------------------------- | ------------------------- |
| **Radar events**       | JSON (`raw_event`)                                | `radar_data`              |
| **Radar objects**      | JSON (classifier, speed envelope, duration)       | `radar_objects`           |
| **Radar transits**     | Aggregate (speed, magnitude, point count)         | `radar_data_transits`     |
| **LiDAR tracks**       | Summary statistics (speed summaries, bbox, class) | `lidar_tracks`            |
| **LiDAR observations** | Per-frame (x, y, z, vx, vy, speed, heading, bbox) | `lidar_track_obs`         |
| **Fused transits**     | Combined record with sensor provenance            | ⬜ Schema not yet defined |

### 4.2 Polyline vector scene

For replay and visualisation the stored artefact is a **polyline vector scene**:
a compact set of 2D trails with per-vertex timestamps and bounding box dimensions:

```
Trail = [(x, y, ts, heading, length, width), ...]
```

This enables:

- **Replay** of bounding boxes moving through space: no point cloud needed.
- **Minimal storage**: a 30-second transit at 10 Hz is ~300 vertices (~7 KB uncompressed).
- **Low replay compute**: no clustering, no background subtraction, just polyline interpolation.

The existing `lidar_track_obs` table already stores the required per-frame data.
The vector scene is a read-time projection, not a separate stored artefact.

## 5. Traffic description language

A **Traffic Description Language (TDL)** provides a textual query interface over the transit
database: an abstract schema, a JSON filter API,
and an optional DSL for report templates and CLI queries. The schema is LiDAR-first; a narrow
radar speed/provenance union is its only fusion dependency, so the query language does not wait
on the broader sensor-fusion architecture in §3.3.

The point is to let people ask street-safety questions in ordinary traffic language
instead of SQL. That includes questions such as:

- how closely drivers pass work crews,
- how much space cars leave cyclists in a bike lane,
- how many cars come to a complete stop at an intersection,
- and how those answers change at specific times of day, especially when school gets out.

Full design: [TDL plan](plans/data-traffic-description-language-plan.md).

## 6. Reporting

### 6.1 PDF report

The Go PDF pipeline (`internal/report/`) produces professional street-speed
reports. The vision extends it to:

- **Pull from the fused transit schema** rather than raw radar tables alone.
- **Include LiDAR-derived metrics** when available (classification breakdown, speed profiles, close-pass counts).
- **Accept TDL filter parameters** to scope the report (date range, direction, time-of-day).
- **Generate comparison sections** (before/after intervention, weekday/weekend, peak/off-peak).

### 6.2 Description interface

A web-based interface over the transit database for browsing, aggregating, replaying,
and exporting transit data.

Full design: [TDL plan](plans/data-traffic-description-language-plan.md).

## 7. Backlog alignment

This vision document should inform prioritisation in [BACKLOG.md](BACKLOG.md):

| Vision pillar                         | Supports                                                                                                                                                                                       | Deprioritises                                            |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| **Radar feed expansion** (§3.1)       | FFT ingestion, multi-feed simultaneous capture                                                                                                                                                 | Features unrelated to sensor data quality                |
| **LiDAR maturation** (§3.2)           | Physical references, observation completeness, body geometry, calibrated uncertainty and qualified following                                                                                   | UI/classifier breadth before physical gates              |
| **Data science principle** (§1.1)     | Replay packs, scorecards, explicit thresholds, auditable transit metrics                                                                                                                       | Opaque model work that bypasses reproducible evaluation  |
| **Sensor fusion** (§3.3)              | Radar speed/provenance union on the transit record; full L7 fusion architecture remains unscheduled                                                                                            | Single-sensor features that duplicate fused capabilities |
| **Storage minimalism** (§4)           | Polyline vector scene, point-cloud ephemeral policy                                                                                                                                            | Long-term point-cloud storage, large BLOB tables         |
| **Traffic Description Language** (§5) | LiDAR-first transit schema (v0.5.8 contract, v0.7.0 materialisation), query engine and JSON API (v0.7.0), aggregation endpoints: [design doc](plans/data-traffic-description-language-plan.md) | Raw-SQL user interfaces, ad-hoc query endpoints          |
| **PDF reporting** (§6.1)              | Fused-data report templates, TDL-scoped reports                                                                                                                                                | Report features that only use radar data                 |
| **Description interface** (§6.2)      | Transit browser, aggregate stats, vector replay: [design doc](plans/data-traffic-description-language-plan.md)                                                                                 | Heavy 3D visualisation in production (development-only)  |

## 8. Phasing

Radar/LiDAR fusion is not a TDL dependency: the abstract transit schema is LiDAR-first, with a
narrow radar speed/provenance union as its only radar dependency. Full multi-sensor fusion (§3.3)
is a separate, unscheduled L7 question and does not gate any phase below.

| Phase                                | Focus                                                                                                                                                            | Depends On                                  | Target        |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ------------- |
| **A: Qualified static measurements** | Physical references/observation (05.3–05.4), body and identity (05.5–05.6), uncertainty (05.7), following (05.8), field evidence (05.9); PET and clearance later | Frozen references and physical trajectories | v0.5.3–v0.5.9 |
| **B: TDL transit schema**            | Materialise the transit record as an indexed query table; add the narrow radar speed/provenance union                                                            | Phase A                                     | v0.7.0        |
| **C: TDL query engine**              | Vocabulary registry, natural-language parser, query builder, JSON aggregation API                                                                                | Phase B                                     | v0.7.0        |
| **D: Description interface**         | Transit browser, aggregate statistics, vector-scene replay, CSV/GeoJSON export: [design doc](plans/data-traffic-description-language-plan.md)                    | Phase C                                     | v0.7.1        |
| **E: Fused PDF reports**             | Extend PDF generator to accept TDL filter parameters and generate comparison sections                                                                            | Phase C                                     | v0.7.1        |
| **F: Radar completeness**            | Ingest FFT data; extend the radar transit union with spectral signatures for multi-target disambiguation                                                         | Existing radar infrastructure               | Unscheduled   |
