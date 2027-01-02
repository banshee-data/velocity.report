# Motion capture architecture

Future architecture specification for moving LiDAR sensors (vehicle-mounted, bike-mounted, robot, drone). Not in current release: current traffic monitoring uses a simpler 3DOF/2D+velocity model.

## Source

- Plan: [docs/plans/lidar-motion-capture-architecture-plan.md](../../plans/lidar-motion-capture-architecture-plan.md)
- Status: Future Work (not in current release)
- Layers: L2 Frames, L3 Grid, L4 Perception, L5 Tracks

## Scope notice

Architecture for **moving LiDAR sensors**. Current traffic monitoring uses:

- State vector: `[x, y, vx, vy]` (4-state Kalman filter)
- Object classes: `pedestrian, car, bird, other` (4 classes)
- Identity transform (sensor frame = world frame)
- Heading derived from velocity: `θ = atan2(vy, vx)`

See [docs/lidar/architecture/foreground-tracking.md](../architecture/foreground-tracking.md) for the implemented tracking architecture.

## Route capture (cargo bike and backpack)

A cargo bike or a backpack pedestrian covering a route, with stops at corners, is the near-term
moving-sensor case. It borrows this document's ego-motion compensation and leaves 3D object
orientation aside: the tracked objects stay on a ground plane in a world-fixed frame, so the
2D+velocity tracker survives once every frame carries a pose. Route segments run through offline
odometry and a world-anchored foreground engine; stops run through a keyframe stabiliser; the
outputs are speeds along road segments either side of intersections. That case is specified in
[lidar-route-capture-plan.md](../../plans/lidar-route-capture-plan.md).

The v0.6.0 spike narrows it to the archive's car drives between registered sites, in
[two phases](../../plans/lidar-route-slam-minimum-plan.md#two-phases). The
[first exports](route-slam-first-exports-2026-11.md) of three of those drives found and fixed a
seam defect in the export's azimuth clock. After the fix the median clock residual was 176–188 µs,
and a re-export under the tightened gate is pending.

The [offline motion replay](offline-motion-tracking.md) consumes the azimuth-clock export and its
Gerardus poses. It records world-frame centre tracks and the rotations that lacked time or pose support.

The [IMU-free drive study](route-facade-passes-2026-12.md) reports fresh local solves,
the limits of the parked alignments and the repeat coverage of mapped and local wall strips.
Its [field target](../../plans/lidar-route-capture-plan.md#repeat-passes-on-the-same-walls)
requires independent checks before assigning detail to a building.

The [portable timing design](../architecture/portable-capture-timing.md) specifies a costed
GNSS PPS/MCU/IMU prototype, measured fallbacks, and acquisition-time quality gates. Current point
timestamps and replay precedence need work before deskew; an IMU does not make correction exact.
Clock mapping, sensor filter delay, rigid extrinsics, and rotor phase are separate concerns.

## Reviewing a moving capture

Open **LiDAR → Captures**, expand a session and choose **Review route**. This is a read-only
view of the indexed packets. You can start before running a motion pass. A completed pass also
gives each amber motion period its own link. Static periods keep their
[clip and location controls](clip-management-implementation.md#locating-a-static-period-on-a-map).

1. Choose a segment or the whole session. **Set range** takes seconds from the first packet
   of the session. You can take each end from the cursor. **Reset range** returns to the
   selected segment. Each pair of bounds has its own draft.
2. Select **Start**, **End**, a possible stop or any time on the strip. Use the arrows for
   100 ms steps, the second buttons for larger steps, or enter the time in seconds.
   The optional `t` query parameter also takes session seconds.
3. Drag sideways to turn the cloud or down to tilt it. Shift-drag, right-drag or choose
   **Pan** to move the view. Scroll to zoom around the pointer. On a touch screen use two
   fingers to pan and pinch to zoom. **Tilt** starts an oblique view and **Top**
   restores the sensor view. Both panes show the same packet window. Auto uses 100 ms in
   motion and up to one second at a possible stop, bounded by that stop. Compare the two
   windows manually to check whether the extra points sharpen a corner or smear it.
4. Pan to a located clip or choose **Load local streets** and select one or more Gerardus
   `data/streets/l13/*.json` tiles. Type parts of both street names to find their crossing.
   At street scale you can also click a crossing. It is a starting point for the sensor
   position. Drag the pin to where the sensor was, which may be several metres away.
5. Rotate the scan with the slider or enter the bearing of the sensor's +Y axis clockwise
   from north. This may differ from the direction of travel. Check the projection, choose
   position, stop or intersection and save before changing time. Repeat at the other end
   and at recognisable points between.
   Use **Fit route** to check the order. Select a numbered marker on the timeline to
   revisit or update a pick.

The overview uses the City and County of San Francisco
[arterials](https://data.sf.gov/d/3psu-pn9h) and [shoreline](https://data.sf.gov/d/rgcx-5tix).
Street files stay in the browser. OpenStreetMap tiles are off by default. Enabling them
discloses the viewed map area to the tile provider. Scans and notes stay local.

### Clocks and review queue

The first visit reads the files to check their hashes and build a seek index. **PCAP receipt**
opens the historical fits. **Pandar elapsed** appears only when the whole recording passes
the [December timing checks](route-sensor-clock.md#two-clocks-one-set-of-returns). Sensor
time starts at the first packet and counts elapsed microseconds across file boundaries.
The calendar in the angled recording is years out. Never use it for UTC. A clock switch
opens the whole recording. Periods use receipt time. The `t` parameter uses the active clock.

Expand **Review queue**. Choose a leg end, the interval with the largest forward/reverse
disagreement on a leg, a withheld miss or a timing flag to open its scan. Each end remains
unverified until we have independent observations. The queue distinguishes a single control,
weak geometry, missing checks and picks outside pose coverage. Checks are ordered by miss.
A check between sweeps is interpolated after fitting, so it cannot split a solver edge.

The receipt diagnostic lists up to 128 of the largest intervals of at least 40 ms and
backwards steps. The threshold is two fifths of a nominal 100 ms sweep. It is a review
filter and says nothing about the number of missing returns. Select the same event on
either clock to see the corresponding window. The 260.684 ms receipt delay in the angled
recording leads to 41.977 s on the receipt axis and 41.758 s on the sensor axis.
The sequence continued through the delay. A gap alone never qualifies as a stop.

### Reading the timeline

The green trace shows change between consecutive seconds. The blue trace counts occupied
range cells relative to the busiest second in view. It measures angular coverage. Façade resolution needs
separate checks. Grey bands mark missing data or unreliable receipt timing. A flagged second and either
comparison touching it cannot count towards a stop. With few samples the change is unknown.

The comparison averages ranges beyond 5 m per non-negative elevation ring and 0.4° azimuth
cell. A cell matches when both means exist and differ by at most 3 cm. Divide matches by
the larger occupied count and round to a percentage. Both seconds need at least 100 packets
and 300 occupied cells. Three consecutive comparisons at 80% or above suggest a stop.
Shorter lulls remain visible. A steady scene can be ambiguous and passing traffic can hide
a stop. Neither the suggestion nor a packet gap identifies an intersection.

### Fitting the route

The [angled replay and controls](route-map-anchors-2026-12.md) describe how to prepare
the two odometry passes. Start the server with `VELOCITY_MOTION_REVIEW` set to that local
JSON file, or choose **Load odometry** in Motion review. The **Import** button in
**Route draft** takes the separate file of saved picks. A session, period and custom
range each retain their own draft.

Use `VELOCITY_PANDAR_MOTION_REVIEW` for an independently computed sensor-time trajectory.
Without one the sensor view still shows scans, timings and a separate draft. The
[retained levelled export](route-sensor-clock.md#retained-motion-review) has one leg
and 318.88 m of forward/reverse endpoint disagreement. It supports local review.
The three-leg controls and fitted paths belong to receipt time.
Re-establish the observations on sensor sweeps before using them on a new trajectory.

For a new compact export, select `--clock pandar` or `--clock pcap` with
`tools/route-slam/motion_review.py`. These select `sensor-85.json` and `grid-85.json`
respectively under `config/experiments/route-slam/`. The export requires a full offline
solve and a fresh output path. Omitting the option preserves the original receipt study.
Version two records the ordered filenames, SHA-256 of every part, total bytes, exact
receipt bounds, elapsed nanoseconds, recipe fingerprint and clock. The sensor version
also records packet count and cadence. The original version is restricted to the grid-85
receipt recipe in filename order. A different clock, recording or hash invalidates the
review, even if duration and file sizes happen to agree.

1. Select **Route & drift** to see the forward and reverse traces in local coordinates.
   A purple mark on the timeline starts a new leg after a clock break. Select a leg,
   then choose **Back to map**. All positions on a leg use the same session clock.
2. Place the sensor at two recognisable instants in the same leg. Separate them by at
   least 10 m in both the scan and the map, preferably by several blocks. One position
   with **Use known bearing** can orient a leg on its own. The bearing is the clockwise
   azimuth of the sensor's levelled +Y axis. Leave the box clear for a guessed heading.
3. Mark a further crossing **Withhold for check** before saving. It takes no part in
   setting the initial orientation or fitting the trajectory. Use a crossing identified
   independently of the trajectory for a meaningful check.
4. Save the position and choose **Fit route** to frame the route. Green shows the fitted
   path and dashed orange the original odometry in the initial map frame. A red line
   joins each fitted position to its pick. Selecting a route line seeks the nearest
   recorded position. The red cursor follows time. A saved pin takes precedence over the
   fitted pose when projecting a scan for editing.
5. Saving, updating or removing a pick repeats the fit. **Rerun fit** repeats the same
   calculation on the loaded LiDAR increments. Replaying the packets is a separate,
   slower step. **Export fitted route** includes the placed legs, clocks, input hashes,
   controls, checks and interval errors. Keep the original draft for further editing.

**Forward/reverse** compares horizontal displacements after aligning the two passes at
the start of each interval. **Map miss** measures the original displacement error against
the two marks before adjusting the poses. The initial orientation can already depend on
those marks. **After fit** gives distance to the saved location. Small residuals on
anchors can occur by construction. Compare them with the withheld checks.

### Gerardus stations

Open the compact file from the [station search](route-station-checks.md#reproduction)
with **Load odometry**, or set the server's `VELOCITY_MOTION_REVIEW` to that file.
The offline search runs once against the local station catalogue. The web page reads
its results without access to the registration databases.

**Gerardus stations** shows the number of placed sites and reference scans. Expand
**Session search results** to jump to a rejected proposal. The name describes the
candidate scan. Only repeated, distinct matches can supply positions and bearings.
The reported percentage counts scoring points within 40 cm of a reference.

With an empty draft, matched stations appear automatically when there are no outline
matches in range. With existing picks, choose
**Use station matches**. Each station button identifies the source placement and its
role. Select a withheld station to see the distance to the fitted route in **Route &
drift**. A range can contain just the check and leave its anchors outside. Reset the
range to recover them. Choose **Show my draft** to return to manual positions. The
two fits stay separate. No station locations are written back to Gerardus.

### Street crossings

Open the [Sunset crossing replay](route-sunset.md) with **Load odometry** or point
`VELOCITY_MOTION_REVIEW` at the combined review file. A saved draft takes precedence.
Choose **Use map crossings** to inspect the provisional street fit. **Show my draft**
returns to the saved positions. Neither choice edits a clip or the station catalogue.

1. Choose **Before park**, **Park turns** or **Sunset**. Each frames that section
   and seeks to its first timed crossing. Select a card to zoom to the intersection
   and see the scan. **Fit route** returns to the whole fitted track.
2. Compare **Park turns only** with **Turns + selected openings**. The second fit
   adds the approach turns and selected Sunset crossings. The cards report the
   distance between the fitted sensor and the mapped junction at the observed time.
   The group median always uses the original withheld set. An unused control is
   excluded from that median. A grey map-only point has no accepted crossing time.
3. Use **Route & drift** for interval distances, raw displacement differences and
   forward/reverse disagreement. **Export fitted route** preserves the fit choice,
   controls and checks. Short ranges refit using only their own controls. Widen a
   range if it lacks two well separated positions on the same leg.

The openings were timed from the scan and assigned names using the proposed route
and approximate travel distance. These checks include lane position, timing and map
uncertainty. They cannot establish the location of a surveyed point.

### Building outlines

With the [outline review](route-outlines.md) loaded, a fresh map fit opens on the
strongest available set in range. Strict and broader sets are fallbacks in that order.
Road trials require an explicit selection, including when inferred widths are present.
**Crossings + strongest outlines**
adds selected building matches. **Crossings only** restores the same controls used in
the Sunset replay. The other two outline choices vary support and separation from a
competing fit. All three compare against **Crossings only** in the selected time range.

- Expand **Compare** to see the change in metres at each paired check. Select its name to
  seek and zoom. The dashed orange track uses the original crossings. The solid green
  track includes outlines. Only leg three has crossing checks on this drive.
- Expand **outline anchors in range** to see the support for each violet marker. Select
  one to inspect the scan and nearby building outlines at zoom 16 or closer. An asterisk
  identifies the separately selected pair on the short first leg.
- **Export fitted route** includes the fitted legs, choice of controls and paired
  distances. Keep the original motion review file to switch fits when reopening the drive.

### Road edges

Load `angled.park-edges.motion.json` for the [whole drive comparison](route-edges.md).
**Road edges + park model (trial)** opens the four distances side by side under **Compare**.
Each row gives the miss with crossings, then with outlines, mapped edges and finally inferred
edges. The change is relative to the outline fit. Smaller is better. The three cards give
root mean square misses over the whole selection, the approach and Sunset.

- Select **Outlines + road edges** to leave out the assumed road widths. The strict setting
  accepted no extra positions on this drive. Switch back to **Crossings + strongest outlines**
  for the best overall fit observed here.
- Choose a check or road anchor to seek and zoom. The dashed orange route uses the outlines
  in both road trials. The green line includes the selected road positions. At zoom 16 or
  closer **Kerbs & islands** shows the available reference lines, including unmatched ones.
  Brown markers use the indicated distance on either side of a mapped street centreline.
  The approach and Sunset checks cannot establish accuracy inside the park.
- **Export fitted route** includes the selection, recipe fingerprints and paired distances.
  The road trials keep the original crossing distance in `crossings`, the outline fit in
  `before` and the selected fit in `after`. The park trial also records `mappedEdges`.

### Road level and height

Expand **Road level & height** below the point cloud. Choose a clear, level patch of road
at a stop. Compare several nearby scans. A slope, the vehicle's attitude and the mounting
angle all contribute to the detected roll and pitch. Height is the perpendicular distance
from the sensor to the local plane. The percentage and root mean square residual describe
the support and scatter of the fit. Neither measures absolute accuracy.

On a near-level recording choose **Use detected**, check or edit all three values, then
**Apply to session**. The browser remembers this correction for that recording across
ranges. **Reset** removes it. If detection fails, move to another scan or enter known
values. Both panes use one correction. **Level scan** switches it off to inspect the
sensor axes. Without a saved adjustment, a loaded trajectory supplies the recorded
normal and the current scan supplies the height when a plane is available.
**Road height** sets zero at the road. **Sensor Z** indicates a sensor-relative origin.

Recorded or detected tilt above 12° disables additional correction. The angled drive
keeps its recorded normal. Applying offsets changes the previews only. It leaves packets,
odometry, fitted positions, controls and exports unchanged.

### Evidence and limits

**Export JSON** preserves operator picks, the session and range, millisecond offsets,
coordinates, headings and labels. Only receipt picks carry UTC times. Each clock and exact
recording has separate browser drafts and mount adjustments. Older unbound drafts stay in
browser storage and are never silently reused. **Import** checks the source and bounds before
replacing that browser's draft. To reopen a custom range, use its `segment_ms` values divided
by 1,000. Without odometry the dashed lines show the order of observations.
Drafts neither change clip locations nor register buildings in Gerardus.
See the [intersection checks](route-intersections-2026-12.md) before using a pick as control.

The read-only `GET /api/lidar/capture/motion?session_id=…` scans up to 24 hours of indexed
Pandar40P files for per-second activity. The first read can take a while. The server keeps the
last session's activity and classic PCAP seek offsets in memory. PCAPNG reads start at the
file header. The browser supplies `clock=pcap` or `clock=pandar` and the matching
`source_id` for previews and configured odometry. Adding `from_ms` and `to_ms` selects a half-open window of up to 1,000 ms.
The preview counts returns from 1 to 100 m and displays at most 90,000, sampled across the
window. Sensor coordinates are rounded to centimetres for display. Rounding is no guarantee
of accuracy. If a file changes, rescan its volume.

## When motion capture is needed

| Scenario              | Why 7DOF is Needed                                           |
| --------------------- | ------------------------------------------------------------ |
| Vehicle-mounted LiDAR | Ego-motion compensation requires pose tracking               |
| Bike-mounted LiDAR    | Higher vibration, agile motion requires orientation tracking |
| Robot-mounted LiDAR   | Full 3D navigation requires Z velocity                       |
| Drone-mounted LiDAR   | Aerial mapping requires full pose estimation                 |

For static roadside sensors, the current 2D+velocity model is adequate.

## 7DOF pose representation

7DOF = 3 position (x, y, z) + 4 orientation (unit quaternion qw, qx, qy, qz).

Advantages over 4×4 matrix: more compact (7 vs 16 values), no gimbal lock, efficient interpolation (SLERP), standard in robotics.

| Field            | Type        | Purpose                           |
| ---------------- | ----------- | --------------------------------- |
| `TX, TY, TZ`     | float64     | Position (metres)                 |
| `QW, QX, QY, QZ` | float64     | Orientation (unit quaternion)     |
| `VX, VY, VZ`     | float64     | Linear velocity (m/s)             |
| `WX, WY, WZ`     | float64     | Angular velocity (rad/s)          |
| `Covariance`     | [36]float64 | 6×6 position+orientation matrix   |
| `ValidFromNanos` | int64       | Validity start (Unix nanoseconds) |
| `ValidToNanos`   | \*int64     | Validity end (nil = open-ended)   |

## Ego-Motion compensation

When the sensor moves, measured velocities include both object and sensor motion: `v_measured = v_object + v_sensor`.

**Solution:** Pose-compensated tracking:

1. **Prediction:** Transform track from world to sensor frame at t−1, predict object motion in sensor frame, transform back to world using current pose
2. **Update:** De-bias measured velocity by subtracting sensor velocity at measurement point (`v_object = v_measured − v_sensor`)
3. **Sensor velocity at point:** `v_point = v_sensor + ω × r` (angular velocity cross radius vector)

Requires: pose at each measurement time, pose velocity, ≥10 Hz pose estimates (preferably 100 Hz), pose interpolation.

## 3D tracking with orientation

**13-State Kalman Filter:**

- Position (3): x, y, z (metres)
- Linear velocity (3): vx, vy, vz (m/s)
- Orientation (4): qw, qx, qy, qz (unit quaternion)
- Angular velocity (3): wx, wy, wz (rad/s)

Quaternion prediction via integration: `q' = q + 0.5 · dt · Ω(ω) · q`, followed by normalisation.

Orientation estimation methods (in order of complexity): from velocity (`atan2`), from point cloud PCA, from Kalman tracking history.

## Data structures

**Pose-aware cluster:** adds `PoseID` (NOT NULL for moving sensors) and sensor-frame coordinates alongside world coordinates.

**3D tracked object:** adds Z position/velocity, quaternion orientation, angular velocity, 13×13 covariance, and last pose reference.

**3D track observation:** adds pose reference, 3×3 position covariance, 4×4 quaternion covariance.

## Implementation phases

| Phase | Goal                            | Effort    |
| ----- | ------------------------------- | --------- |
| 1     | 7DOF pose infrastructure        | 2–3 weeks |
| 2     | 3D tracking (no orientation)    | 3–4 weeks |
| 3     | Orientation tracking (13-state) | 4–5 weeks |
| 4     | Ego-motion compensation         | 3–4 weeks |
| 5     | Production integration          | 2–3 weeks |

Total: 14–19 weeks (3.5–5 months). Sequential dependencies: each phase requires the previous.

## External dependencies

Pose estimation sources: GPS+IMU (most common, 10–100 Hz), visual odometry (30–60 Hz), wheel odometry+IMU (100+ Hz), SLAM (LiDAR-based, most expensive).

The `PoseProvider` interface defines three methods:

| Method             | Signature                          | Purpose                                   |
| ------------------ | ---------------------------------- | ----------------------------------------- |
| `GetCurrentPose`   | `() (*Pose7DOF, error)`            | Returns the most recent pose estimate     |
| `GetPoseAtTime`    | `(t time.Time) (*Pose7DOF, error)` | Returns interpolated pose at a given time |
| `SubscribeToPoses` | `(callback func(*Pose7DOF))`       | Registers a callback for real-time poses  |

## Migration path

No data migration needed between phases. Static pose references work with motion code. NULL `pose_id` handled for legacy data. 7DOF backward-compatible with 4×4 matrices. 2D and 3D tracks can coexist.
