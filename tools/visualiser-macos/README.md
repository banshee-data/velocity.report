# VelocityVisualiser for macOS

A native macOS application for visualising LiDAR point clouds, tracks, and debug overlays from the velocity.report tracking pipeline.

## Overview

This is a SwiftUI application that connects to the Go LiDAR pipeline via gRPC and renders:

- Point clouds (live and replay)
- Clusters with bounding boxes
- Tracks with IDs, velocities, and trails
- Debug overlays for algorithm tuning
- Labelling workflow for classifier training

## Requirements

- macOS 15.0+ (Sequoia)
- Apple Silicon (M1/M2/M3) or Intel with Metal support
- Xcode 16.0+

## Building

```bash
# From repository root
make build-mac
```

For detailed build instructions and troubleshooting, see [BUILDING.md](BUILDING.md).

### Prerequisites

- macOS 15.0+ (Sequoia)
- Xcode 16.0+

## Usage

```bash
# From repository root
make build-mac

# Launch the app
open tools/visualiser-macos/build/Build/Products/Release/VelocityVisualiser.app
```

### Connecting to live pipeline

1. Start the Go pipeline with gRPC enabled:

   ```bash
   velocity-report --grpc-enabled --grpc-addr localhost:50051
   ```

2. Launch VelocityVisualiser. It connects to the server in Settings (⌘,) ▸ Servers,
   `http://localhost:8080` with the stream on port 50051 unless you change it, and retries with
   backoff until the server answers.
3. The status indicator at the top left says whether it is connected; click it for Settings ▸
   Servers, where **Test connection** checks a server before you use it. File ▸ Reconnect (⌘R)
   retries at once. See [server-settings.md](../../docs/ui/visualiser/server-settings.md).
4. The visualiser will start rendering live data

### Replaying recorded logs

1. File → Open Recording (⌘O)
2. Select a `.vrlog` directory
3. Use playback controls to navigate

### Comparing two recordings

Open A as the active VRLOG replay, choose **Compare**, then open the B folder.
**Overlap** shows both runs, and **Diff** highlights changed box and trail
geometry. In **Delta**, select an A track and confirm a B candidate in
**Variables**. Use the chart to seek the shared replay cursor, or **Swap A/B**
to reverse the signed difference. The browser explains gaps and unavailable
pairings. [Position and jitter definitions](../../docs/plans/lidar-visualiser-run-comparison-plan.md#native-delta-and-variables).

### Investigating split tracks

In **Compare → Split review**, open an A movement audit or scan the local filter
record. Inspect rejected links and nearby alternatives, then jump to the last and
first observed rotations on the shared timeline. Load reconstructed counts to
filter by loss and recovery of returns. Compare B's observed identities with its
offline decision. The [Marina workflow and batch commands](../../docs/lidar/operations/marina-intersection-movements.md#reviewing-splits-in-velocityvisualiser)
use the same checks as the viewer.
For a shadow audit, select **Shadow proposals** to inspect the projected passage,
position errors and change in visible footprint beside the original rejection.
The [six-survey review](../../docs/lidar/operations/intersection-split-shadow.md)
includes the audit commands and false-join controls.
Select **Competitor vetoes** or use `--competitors` to see which links a rival
would block. The [competitor review](../../docs/lidar/operations/intersection-split-shadow.md#competitor-guard-on-five-additional-junctions)
explains the shared observations and prediction errors behind each decision.
Use `vv-splits A --study DIR` for the [four-arm turn comparison](../../docs/lidar/operations/passage-turn-comparison.md).
Open an individual arm in Split review to inspect paired motion errors, bend and radius.
Use `--study DIR --face` for the [fifth arm](../../docs/lidar/operations/passage-turn-comparison.md#face-comparison-on-arrow-worker).
Use `--audit FILE --pair FROM TO` to check one exact hand-off and inspect the
selected face, drift and prediction errors alongside the original centre errors.
Use `--study DIR --partial` for the [six-arm comparison](../../docs/lidar/operations/passage-turn-comparison.md#partial-visibility-on-five-fresh-surveys).
Supply the full cluster witness file to `--counts` when preparing the cases.
Counts alone cannot describe which part of the vehicle was visible.
Open `partial.json` in Split review to inspect the measured span, the next
rotation's error and the nearest track that blocked a link.
Use `--study DIR --delayed` for the [seven-arm comparison](../../docs/lidar/operations/passage-turn-comparison.md#delayed-return-recovery-at-howard).
Open `delayed.json` to compare each recovered position against the approach
and departure predictions. The local step can pass while both positions fail.
Use `--study DIR --surface` for the [eight-arm comparison](../../docs/lidar/operations/passage-turn-comparison.md#surface-continuity-and-delayed-negative-controls).
Pass the same full cluster file used for `--counts` to `velocity scene movements`
with `--arm surface --surface-witness FILE`. Open `surface.json` in Split review.
The six end counts cover the first and last approach scans, the delayed pair
and the final two scans. Compare the narrowest width and height with the
support limits. If support fails, the delayed errors remain visible and the
surface motion errors stay blank.
The [queue controls](../../docs/lidar/operations/passage-queue-controls.md)
pair a continuous follower with a separate leader and keep the withheld
observations for verification. Their simulated cuts use the same shadow
policy. The report explains how to locate the original rotations in VV.

### Labelling tracks

On a live or replayed frame, **car (inferred)** means the streaming server
estimated a class because the source track had none. The inspector, box
label and frame list show the estimate. A reviewer’s label still takes
precedence on the box. The estimate does not change the recording or the
web export. Older servers send no marker, so an unmarked class alone
cannot establish when the recorded classification began.

When you open a VRLOG directly, pause and step to compare the frame list
with the inspector. The list refreshes on each paused step, even at low
frame rates. Its speed column keeps the highest speed seen for the track
during the session. Read the inspector for speed at the current frame.

1. Click on a track in the 3D view to select it
2. Use the Label panel (press L) to assign a class
3. Export labels via File → Export Labels (⌘E)

## Release Distribution

VelocityVisualiser GitHub releases ship as a signed and notarised DMG:

```bash
make release-mac
```

Local release signing requires a `Developer ID Application` identity with its
private key in Keychain, plus a `notarytool` credential profile named
`velocity-report` or App Store Connect API-key environment variables. The
successful local release path is:

```bash
security find-identity -v -p codesigning
xcrun notarytool history --keychain-profile velocity-report \
  --keychain ~/Library/Keychains/login.keychain-db
make build-mac
make sign-mac CODESIGN_IDENTITY=<Developer ID Application SHA1>
make dmg-mac-release
make notarise-mac
make verify-mac
```

Store certificates, private keys, app-specific passwords, and App Store
Connect API keys only in Keychain, local environment variables, or GitHub
Actions repository secrets. Do not commit credential material to this repo.
Detailed setup and CI secret names are in the
[build guide](BUILDING.md#signing-notarisation-and-distribution).

### Annotating points

1. **Annotation → New Annotation Window** (⇧⌘A)
2. Generate a pack from a run, browse to a pack folder, or paste its path with **Open by Path…**
3. Propose objects, grade them, fix by hand, and review

The editing-mode menu separates **Object Points**, **Facets**, **Physical** and
**Compare**. Facets selects a sphere within a saved object's returns, saves a shared
protobuf proposal through the local Go service, and previews one adjacent frame at a time using
bounded translation. Compact body anchors, straight-edge normal constraints and offline pose
proposals retain their individual support and review. Every frame needs an operator decision;
these proposals do not update the online tracker. Feature saves do not modify object masks or
physical review. The raw intensity
palette has a separate measured-zero swatch, a 1–255 gradient and an unavailable style.

In **Physical**, **Fit object** proposes dimensions and poses from reviewed returns. The
body boundary-support panel counts resolved frames constraining each horizontal boundary; **Inspect**
prefers a frame with a fitted pose. Finish and save edits before moving between frames. Unseen
faces and partial height remain unknown, and the fit's bounds remain proposals for review.

The existing **Offline pose from matched facet** section also accepts a basket of two to four
confirmed saved point/edge matches at one frame. Reuse the return pickers, add each match, then
choose **Propose joint body pose**. The same overlay reports supported/partial position and yaw,
with prior-only directions explicit. These are geometric support states, not calibrated match
probabilities; the operation saves no reference and does not update the online tracker.

The full workflow is in
[point-annotation-tool.md](../../docs/lidar/operations/point-annotation-tool.md).
The [Marina–Broderick annotation checkpoint](../../docs/lidar/operations/marina-broderick-annotation-checkpoint.md) records a paired pack and replay for review.

### Aligning a capture with Gerardus

When a Gerardus server (`gerardus serve`, banshee-data/gerardus) answers at the address in Settings (⌘,) ▸ Servers, `127.0.0.1:50061` unless you change it,
the toolbar shows **Align**. While connected, the visualiser looks for one every 30 seconds until
it answers, so Gerardus can be started after the visualiser. The pane draws USGS 3DEP points and DataSF street geometry over the
capture, places the sensor from its eye-read position and the `north_azimuth_deg` you type, lets you nudge it,
and records an accepted pose in Gerardus's alignment log. Movement controls stay pinned above the
scrolling details, with steps up to 10 m and turns up to 30°. A manually snapped pose can be accepted
directly, without an automatic search on a Gerardus that supports manual placement. Register and
Snap share a 1–30 m horizontal radius from the current pose, defaulting to 5 m; Snap remains local
ICP and refuses a refinement beyond that radius. The reference layers (buildings, kerbs,
poles, trees) are observed or derived geometry at each source's acquisition time, not a plan or a
survey; see [geometry-priors-data-purpose.md](../../docs/geometry-priors-data-purpose.md). Without
a Gerardus server the toolbar and the app are unchanged. See
[gerardus-alignment.md](../../docs/ui/visualiser/gerardus-alignment.md).

The alignment path does not request or render OSM geometry. Kerbs, islands, city streets,
public marking records and markings observed in LiDAR remain available where their inputs exist.
Without city centrelines the street painter uses available kerbs and walls plus manual placement;
it does not fall back to OSM roads. Older service responses containing retired layers are ignored.

### Painting a site's streets

Once the sensor is placed, **Paint streets** (in the alignment pane's header, or beside **Align**)
snaps the view to look straight down on the site, north up, which pans and zooms but does not turn.
Mark surfaces (carriageway, sidewalk, verge, apron, median), travel lanes, parked-car spaces or a
row of them along a kerb, and driveways; vertices snap to kerbs, centrelines, box walls and other
marks within 0.5 m. **Save** sends the changes to Gerardus in one batch under your author name,
and shows its problems beside the marks they name. This replaces the web Streets page; see
[Paint mode](../../docs/ui/visualiser/gerardus-alignment.md#paint-mode-the-street-painter).

## Keyboard shortcuts

| Action            | Shortcut |
| ----------------- | -------- |
| Reconnect         | ⌘R       |
| Settings          | ⌘,       |
| Pause/Play        | Space    |
| Step Forward      | .        |
| Step Backward     | ,        |
| Increase Rate     | ]        |
| Decrease Rate     | [        |
| Toggle Points     | P        |
| Toggle Boxes      | B        |
| Toggle Clusters   | C        |
| Toggle Trails     | T        |
| Toggle Velocity   | V        |
| Toggle Debug      | D        |
| Reset Camera      | R        |
| Label Track       | L        |
| Export Labels     | ⌘E       |
| Annotation window | ⇧⌘A      |

With the Annotation window in front, some keys mean that window instead:

| Action                       | Shortcut         |
| ---------------------------- | ---------------- |
| Previous / next frame        | , and .          |
| Smaller / larger brush       | [ and ]          |
| Carry back / forward         | ⌘[ and ⌘]        |
| Save points                  | ⌘S               |
| Undo / redo a selection edit | ⌘Z and ⇧⌘Z       |
| Nudge a carried selection    | Arrows (⇧ 0.5 m) |
| Accept / dismiss it          | Return / Esc     |

## Architecture

```
VelocityVisualiser/
├── App/                 # Application entry and state
├── gRPC/                # gRPC client and protobuf decoding
├── Rendering/           # Metal renderer and shaders
├── UI/                  # SwiftUI views
├── Labelling/           # Label storage and export
└── Models/              # Swift data models
```

### Rendering pipeline

1. gRPC client receives `FrameBundle` stream
2. Frames are decoded based on `frame_type`:
   - **Background frames** (M3.5): Cached in `CompositePointCloudRenderer`
   - **Foreground frames** (M3.5): Rendered over cached background
   - **Full frames**: Legacy mode (all points)
3. Metal renderer draws:
   - Point cloud as point sprites (background + foreground)
   - Cluster boxes as instanced geometry (cyan, M4)
   - Track boxes as instanced geometry (state-coloured)
   - Trails as line strips
   - Overlays as 2D layer
4. SwiftUI displays Metal view + controls + cache status

### M3.5 split streaming

The visualiser supports bandwidth-optimised streaming:

- **Background caching**: Static background points cached client-side (sent once)
- **Foreground streaming**: Only dynamic points + clusters + tracks sent @ 10 Hz
- **Bandwidth reduction**: ~80 Mbps → ~3 Mbps (96% reduction)
- **Cache indicator**: Green dot + "BG" in stats panel when cached

See [implementation plan](../../docs/ui/visualiser/implementation.md) and [architecture](../../docs/ui/visualiser/architecture.md) for details.

### M4 cluster rendering

Clusters (detected foreground objects) are rendered as:

- **Cyan wireframe boxes** (RGBA: 0.0, 0.8, 1.0, 0.7)
- **Semi-transparent** to distinguish from tracks
- **AABB dimensions** from cluster features
- **OBB heading** if computed by clusterer

Toggle with 'C' key or toolbar button.

See [implementation plan](../../docs/ui/visualiser/implementation.md) and [architecture](../../docs/ui/visualiser/architecture.md) for details.

## Configuration

The app stores preferences in `~/Library/Preferences/com.velocity.visualiser.plist`:

- `velocityReport.serverURL`: velocity.report's HTTP API, set in Settings (⌘,) ▸ Servers; unset means http://localhost:8080. Moved at launch from `annotation.serviceURL`, which earlier builds read
- `velocityReport.streamPort`: the gRPC frame stream's port on the same host; unset means 50051
- `pointSize`: Point rendering size
- `trailDuration`: How long trails persist (seconds)
- `defaultOverlays`: Which overlays are enabled by default
- `alignment.serviceAddress`: Gerardus server, set in Settings (⌘,) ▸ Servers; unset means 127.0.0.1:50061
- `streets.author`: the street painter's author name, set in Settings ▸ Servers or the painter's Author field

## Development

### Analysis runs

The Analysis Runs browser loads the run history in pages and groups runs by
their recorded clip. A located clip shows its site label when one is available.
Runs made without a clip association remain under **No clip**; a source filename
alone does not establish which site or interval the run represents. A listed
VRLOG path does not guarantee that the recording is still present on the server.
Foreground-only recordings show **FG** in the Frames column. The duration shows
the recorded interval, which may be shorter than the source capture.

The [weekend focus inventory](../../docs/ui/visualiser/weekend-focus-recording-inventory.md)
names the four complete foreground recordings in the main catalogue and their verification.
The [local Gerardus recovery](../../docs/ui/visualiser/gerardus-local-focus-recovery.md)
records the working set on lidar, restart command, initial cold checks with NAS access blocked,
and the later native five-site checks with NAS shares unmounted. Ashbury's existing foreground
recording is a 90-second preview; the four focus recordings cover their complete captures.

In **Choose site** on the toolbar or in **Align**, search by name or paste a Gerardus
L16 token. Both `808580ced` and `80858-0ced` find Scott at Clay. Several recordings
can share a cell. Check the capture and decision in **Records** before using a placement.

Choosing a current accepted registration for the clip in Alignment remembers its scan across
review runs and app restarts. Some older decisions name a particular run. Open that exact
run in **Runs**, then select the decision in **Align → Records** before placing a hint.
Street Painter can use it for that run alone. The [Bryant and North Point checks](../../docs/lidar/operations/survey-crosswalk-inventory.md#which-recording-does-the-saved-decision-name)
show how to distinguish it from another recording of the same clip. If the preferred scan
loses its accepted head, placement asks for another accepted record.

### Running tests

```bash
# From the repository root
make test-mac

# With coverage output
make test-mac-cov
```

### Regenerating Protobuf stubs

When a protobuf schema changes, including the vendored Gerardus contract in
`proto/gerardus/align/v1alpha1/align.proto`:

```bash
# From repository root
make proto-gen-swift
```

## Related documentation

- [UI docs](../../docs/ui/)
- [API contract](../../docs/ui/visualiser/api-contracts.md)
- [Architecture](../../docs/ui/visualiser/architecture.md)

Native trails preserve capture-time display anchors and distinguish observations, predicted
support and unrecorded legacy history. Gaps and estimate changes cannot create connecting
strips. `make test-mac-trails` checks the pure geometry without an app host or Metal device;
see the [native trail contract](../../docs/lidar/operations/native-trail-support-cloud-2026-11.md)
for the wire fields, styles and remaining physical/visual acceptance work.

### Game controls and test servers

The toolbar's **Game** toggle (⌥⌘G) starts or stops free camera navigation and opens
its Camera settings. W/S and ↑/↓ accelerate forward/back, A/D and ←/→ steer,
Space brakes, Z/C strafe, and Q/E descend/climb. Escape exits Game. Hold Option
while moving the mouse to look; click the 3D view to give it keyboard focus.
This is free camera navigation; the Road pane's profile-following drive remains
available for reviewing a loaded measured road corridor.

A Gerardus server identifying itself as a fixture supplies test geometry. The
Alignment pane explains this and offers **Use local Gerardus**; road loading and
site placement are blocked on that connection. Start the real Gerardus data
service on port 50061, or select its address in Settings → Servers, to align a
capture and load the site's geometry. Test road patches cannot establish the
shape or alignment of the selected survey site.

From **Align → Generate road geometry…**, or the Road pane's selected survey,
choose a nearby-street radius and an inferred width per side, then **Generate
roads**. This prepares the site's reference, asks Gerardus to fit its nearby City
streets to indexed 3DEP, shows progress, and opens the generated surface. Matching
requests reuse the cached preview; **Regenerate** rebuilds after source data
changes. The same controls are available for an opened road site.

These buttons require Gerardus's `supports_road_generation` capability. Older
servers show an upgrade message. A started build continues on the server if the
client disconnects; only one build runs at a time. Changing site or connection
while it runs keeps the later view rather than opening a stale completion.
Widths are inferred, junction overlaps need review, and missing ground remains
open. See Gerardus's [site-generation contract](https://github.com/banshee-data/gerardus/blob/main/docs/roads/README.md#generate-near-a-prepared-site-from-the-visualiser).

The toolbar and Alignment site selectors use searchable, height-limited popovers.
They close on selection, Escape, or switching to another application. Alignment
keeps its selected site in the choices even when it came from the city index
rather than the server's clip list. A manual selection survives a list refresh;
the refresh arrow explicitly resolves the current capture again.

Changing site, capture or Gerardus connection invalidates outstanding preparation
responses. Late progress, errors and geometry cannot replace the next site's
state or keep its controls busy. Fixture servers cannot place, update or
regenerate reference data; choose **Use local Gerardus** or select the data
server in Settings → Servers.

### Following evidence review

The native Following inspector and follower-review window include a per-frame projected-gap
chart for the selected follower within the loaded evidence window. Capture timestamps drive
both axes and exact-sample seeks, so 10 Hz and 20 Hz data need no resampling. Cyan raw points
are joined only within contiguous, observed, same-leader spans. Unsupported raw estimates
are orange; missing values are grey ticks. Missing time and leader switches break lines.
Pause replay and click the chart to seek an exact exported sample; the existing source-bound
3D overlay supplies its endpoints only after the matching frame arrives. The optional purple
±0.2-second centred mean is display-only: it preserves raw samples and never changes gap,
headway, DRAC, evidence, or audit values. This is not a physical-accuracy validation.

Choose **Following** on a recording in **Runs**, or **Review this recording** in Inspector.
The separate **Follower review** window has saved-period cards, Previous/Next case controls
and a short leader/gap/speed checklist. Selecting a case pauses and seeks the shared 3D recording.
VV retrieves its verified following evidence, fitted paths and saved annotations from the backend.
Minute boundaries are automatic; normal review has no evidence or audit file chooser.

Select a follower to see its chosen leader, competing candidates and projected front-to-rear
gap. Other following links retain their own gaps. A shared timeline supports exact-sample
navigation and shows missing or excluded periods. Viewport overlays require matching frame,
source and recording coordinates; unknown agreement withholds the overlay.
For prepared recordings without trail source IDs, the replay reader's resolved recording path
and exact header digest must match the server-verified review. VV shows the agreement status;
conflicting sources or unmatched geometry still withhold the 3D gap. This verifies the recording
association, not physical endpoint accuracy. See the [recording-bound review contract](../../docs/lidar/operations/following-managed-review.md).

**Review this period…** opens a label dialog with the selected case's end prefilled, optional observed leader,
endpoint/identity/speed observations and notes. Records save automatically and stay separate
from the analyser's decisions. Failed saves retain the same record for retry. Detailed provenance
and legacy file compatibility remain behind disclosure controls.

See the [operator workflow](../../docs/ui/visualiser/following-audit-workflow.md) and
[backend contract](../../docs/lidar/operations/following-managed-review.md). These experimental
review tools do not establish physically qualified traffic-safety measurements.

Native build output can use attached storage through `VISUALISER_BUILD_DIR` and
`MAC_TEST_DERIVED_DATA`. `MAC_XCODE_FLAGS` can reuse existing local package checkouts;
`MAC_TEST_OPTIONS` selects focused tests. Small active build databases may use a suitable
internal filesystem when locking requires it; preserve required evidence independently of caches.

### Regenerating a recording with its site binding

Use a located clip's `POST /api/lidar/clips/{clip_id}/replay`, rather than a file-only
PCAP start, to retain the clip/site relationship in Runs. Its optional recording controls are
`full_frames`, `settle_before_recording`, `speed_mode` (`analysis`, `realtime`, or `scaled`),
and `speed_ratio` (positive for `scaled`). Defaults preserve the existing clip replay behaviour;
multi-capture clips require analysis speed. Full frames require the gRPC publisher.
The clip's stored capture sequence and time window remain authoritative.

Start a dedicated server with `--config` naming the checked-in parameter file before running
these review replays. Keep its database and recording root together, preserve existing evidence,
and check the completed run's `clip_id`, `frame_mode`, header bounds and producer stamp before
opening it in Runs. A full-frame recording contains background points in every rotation;
settling first gives a second, recorded pass over the complete clip window.

On a machine short of internal disk space, set `VELOCITY_LOCAL_BIN` in untracked `local.mk`
to an external executable path before `make build-radar-local`. The target still applies the
normal build tags and version stamps; recording and database paths are configured separately.
