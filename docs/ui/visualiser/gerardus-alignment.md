# Gerardus alignment pane

The visualiser's client for the Gerardus alignment service: it draws USGS 3DEP aerial points and city reference geometry over a capture's settled background, places the sensor from its eye-read position, registers the scan automatically, lets the operator judge and correct the result, and records the operator's decision in Gerardus's alignment log.

- **Plan:** [lidar-visualiser-gerardus-alignment-plan.md](../../plans/lidar-visualiser-gerardus-alignment-plan.md) (the work still to come)
- **Contract:** [proto/gerardus/align/v1alpha1/align.proto](../../../proto/gerardus/align/v1alpha1/align.proto), vendored from banshee-data/gerardus

## Summary

Gerardus is a separate service in its own repository. It prepares reference data for a survey site and registers sensor scans against it. The visualiser talks to it directly on a second gRPC channel, beside its channel to velocity.report; velocity.report's Go server is not in the path. The dependency is optional: when no Gerardus server answers, the app shows no alignment control and behaves as it did before.

**What the pane draws.** Measured or derived geometry at each source's acquisition time, in the
site frame, in metres. The reference bundle names each input's source, version, licence and
retrieval time (`Site.sources`) and the exact inputs it was prepared from (`bundle_id`). The 3DEP
points and the accepted scans are measured; footprints, boxes, building parts and roof planes are
derived from public data and refined by the scans; street-use marks are the operator's reading of
the street, not a measurement. The fit gates and residuals below say how well a scan sits against
the reference. None of it is a plan, a land or boundary survey, a structural assessment or a
specification, and a feature that is not drawn is not asserted absent. See
[Geometry priors: data purpose and interpretation](../../geometry-priors-data-purpose.md).

What ships is Gerardus MVP 0's operator loop, without tie points:

- the reference and a pose placed from the hint;
- automatic registration, with its hypotheses and gates;
- scoring of the pose drawn now, with the scan coloured by residual, and Snap;
- local nudges;
- accepting a hypothesis or the operator's own pose;
- paint mode, the street painter: marking the site's surfaces, travel lanes, parked-car spaces and driveways from a top-down view over the placed reference ([Paint mode](#paint-mode-the-street-painter)).

Gerardus does not build tie points yet, so the pane does not call `SolveTiePoints`.

## Running it

1. Start Gerardus with `gerardus serve`. It needs the site prepared under its data directory, or the NAS EPT copy and configured city sources to prepare it. To be reached from another machine it must listen on more than loopback, for example `--listen 0.0.0.0:50061`.
2. Start velocity.report on `localhost:8080` and open a capture in the visualiser.
3. The toolbar shows **Align** once Gerardus answers `GetServerInfo`. While the visualiser is connected to velocity.report it asks at once, then every 30 seconds until a server answers, so Gerardus can start before or after the visualiser. It stops asking when the visualiser disconnects.

### Which Gerardus server

Settings (⌘,) ▸ **Servers** has a **Gerardus** section, below velocity.report's ([server-settings.md](server-settings.md)). It holds the server's address: a host name or IP address, with an optional port (50061 if left out). For example: `machine.tailnet.ts.net`, `100.64.0.1:50061`, or `[fd7a:115c:a1e0::1]:50061`.

- **Saved:** the address is kept in the app's preferences as `alignment.serviceAddress`. An unset preference, and **Use this Mac**, mean `127.0.0.1:50061`.
- **Changing it:** **Connect** reconnects at once, closes the pane until the new server answers, and drops whatever was placed against the old one.
- **Status:** the line under the field names the address in use, and says whether Gerardus answered there and, if not, why. The status inlaid in the top left of the 3D view shows the same under velocity.report's.
- **Bad addresses:** text that is not a host and port is refused before anything is sent. An address with no Gerardus behind it leaves the alignment controls hidden, and nothing else in the app changes.
- **Test connection:** asks for `GetServerInfo` on a channel of its own, at the typed address when it parses, with a 3 s timeout, and reports reachable with the round trip in milliseconds, wrong service (`UNIMPLEMENTED`: no Gerardus `SiteService` there), unreachable or no answer. When it answers, **This Gerardus** shows its version and git sha, which Gerardus sends together as `server_version` (`0.1.0+3f2a9c1e0b7d`: the sha is the semver build metadata), and its API version.
- **Serves registered scans:** shown when `GetServerInfo` lists any layer: yes when it lists `REGISTERED_SCANS`, which Gerardus does only under `serve --serve-scans`. It is the server's setting, read only here; a server that lists no layers says nothing either way, and the line is left out.
- **Author:** the street painter's author name, kept as `streets.author`. The painter's own **Author** field is the same setting.

The velocity.report HTTP address that the site lookup shares with the other clients is set in the same tab, as `velocityReport.serverURL` (formerly `annotation.serviceURL`, moved at launch).

Reaching Gerardus on another machine needs nothing more over Tailscale:

- The app is sandboxed with the outgoing-network entitlement (`com.apple.security.network.client`), which covers any host.
- macOS 15's Local Network privacy covers only networks on broadcast-capable interfaces, Wi-Fi and Ethernet, not VPNs (Apple TN3179). A Tailscale address or MagicDNS name therefore needs no permission.
- A server's LAN address does. The first connection makes macOS ask whether VelocityVisualiser may use the local network, giving the app's `NSLocalNetworkUsageDescription`. The system may refuse that first attempt before you answer; the 30-second re-probe then finds the server once access is allowed. If it is denied, re-allow it in System Settings → Privacy & Security → Local Network.

## Reference sources

Alignment excludes OSM downloads, ways, intersections and road-snapping fallbacks. City streets,
city intersections, kerbs and islands, public marking records and markings inferred from LiDAR
remain. Without a city layer, no replacement road geometry is fetched. Public bike-lane and
crosswalk records locate those features; observed paint geometry is a separate measured layer.

The protocol reserves retired layer numbers 2 and 4. Gerardus rejects explicit requests for them,
filters old manifests from discovery, and rebuilds a legacy bundle on preparation without OSM.
Old generations, accepted records and their provenance remain intact. Browser cycle maps and
optional map tiles are independent of this alignment path.

## The operator's path

| Step                  | What the pane does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Gerardus RPC                                                                      |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Open the pane         | Lists velocity.report's located clips and picks the open capture's                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `GetServerInfo` (on connect)                                                      |
| Place from hint       | Prepares the site, places the sensor from the eye-read position and the typed `north_azimuth_deg`, and streams 150 m of reference around it, the street layers on a call of their own when the server lists them, each W4–W7 layer (buildings, lane markings, street furniture, trees) on a call of its own when the server lists it, then reads the site's street use                                                                                                                                                                               | `PrepareSite`, `PoseFromHint`, `StreamReference`, `GetSiteModel`, `ListStreetUse` |
| Update reference data | Shown when the bundle lacks layers the server lists and builds. Gerardus adds them from the downloads it holds, keeping the 3DEP cut; nothing is downloaded again. The reference is drawn again at the same place                                                                                                                                                                                                                                                                                                                                    | `PrepareSite` (refresh false), `StreamReference`                                  |
| Regenerate…           | After a confirmation naming the site, downloads every source again and cuts 3DEP again. Shown whenever a bundle is stored                                                                                                                                                                                                                                                                                                                                                                                                                            | `PrepareSite` (refresh true), `StreamReference`                                   |
| Accumulate frames     | During a pcap replay (with velocity.report's full frames on meanwhile) or a full-frames run's VRLOG replay, collects the background and ground points of the next N frames, thins them to 0.05 m and uploads them as an accumulated scan, which Register then uses                                                                                                                                                                                                                                                                                   | `UploadScan` (`SCAN_KIND_ACCUMULATED`)                                            |
| Register              | Uploads the settled background once per snapshot (or takes the accumulated scan), then registers it from the position drawn now, against 3DEP alone or, with **Against site model** on, against the site model too. **Against DataSF boxes** also fits it against the site's DataSF box walls, corrected by the measured wall planes; it can be on with the other switch, and is disabled, with the reason shown, when Gerardus lists no boxes layer or streamed no box walls. Hypotheses show as they converge; the best is drawn when the run ends | `UploadScan`, `Register`                                                          |
| Pick a hypothesis     | Draws it; Accept then records that hypothesis                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | none                                                                              |
| Nudge                 | Moves the reference along the sensor's axes, or turns it about the sensor; once the pose has rested for 0.4 s it is scored and the scan coloured by residual                                                                                                                                                                                                                                                                                                                                                                                         | `EvaluatePose` (after the rest)                                                   |
| Snap                  | Refines the pose drawn now with local ICP from it, draws and scores the result                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `EvaluatePose(refine)`                                                            |
| Accept or reject      | Records the hypothesis drawn, or the pose as it stands, or a rejection with its reason, then redraws the site model's layers if the model moved                                                                                                                                                                                                                                                                                                                                                                                                      | `ReviewRegistration`, `ListRegistrationRecords`, `GetSiteModel`                   |
| Refine site           | Opens the refinement column left of the pane. Re-solves the ticked accepted poses at the site together (all of them unless some are unticked), with the N_eff chosen there, then reads each scan's run for its gates. Needs two ticked scans                                                                                                                                                                                                                                                                                                         | `RefineSite`, `GetRegistration`                                                   |
| Accept refinement     | Records every scan's refined pose (hypothesis `j1`) in order, then redraws the site model's layers. Stops at the first refusal                                                                                                                                                                                                                                                                                                                                                                                                                       | `ReviewRegistration`, `ListRegistrationRecords`, `GetSiteModel`                   |
| Paint streets         | Locks the camera to a top-down plan view and marks the site's street use; nothing is sent while painting                                                                                                                                                                                                                                                                                                                                                                                                                                             | none                                                                              |
| Save street use       | Sends every change since the marks were read as one batch, then draws the marks Gerardus answers with and its problems                                                                                                                                                                                                                                                                                                                                                                                                                               | `EditStreetUse`                                                                   |

### Placement controls

**Place from hint**, **Regenerate…** and the **info** icon share one row. The icon opens the stored
bundle's preparation and source details, any missing-layer warning, and **Update reference data**.
Regenerate keeps its confirmation sheet.

For a recording without a located clip, confirm the run ID and capture name in **Runs**.
Choose the site in **Align**, refresh **Records** and select its current accepted decision.
With no reference open, the viewer reads the stored bundle and centres the reference on
the saved sensor position. It checks the site and sensor frames, then checks the bundle
and latest decision again after streaming. Opening this view makes no location hint and
uploads no background for automatic scoring. If the recording and scan have different
capture references, this comparison sets no preferred scan.

Two decisions can share a displayed minute, heading and position. **Records** shows
the final eight characters of the decision ID and the first eight of the capture
reference. Check the full decision and scan IDs in the tooltip before selecting
between similar rows.

Some saved decisions lack enough façade returns to report a percentile or slope.
Gerardus can send these values as `NaN`. When the same statistic is missing on
both reads, VV keeps the omission. A newly available value, changed pose or
superseding decision still stops the reopen. Loading the reference for comparison
does not establish that the placement passes a physical check.

After a server change, explicitly open the recording on the new server. Check the displayed
run, site and duration before using **Paint streets**. A frame mismatch calls for checking
the selected capture and record. Leave the accepted pose in place.

**Move the reference** stays pinned above the scrolling details, so status messages, pose summaries
and fit results cannot move the arrow buttons under the pointer. Translation steps are 0.1, 0.5, 2
and 10 m; turns are 0.2°, 1°, 5° and 30°.

### Registration

**Search radius** sets a horizontal distance of 1–30 m from the pose drawn now, defaulting to 5 m.
Register and Snap share it. **Register** searches within this radius at every heading (the start's
heading is not used), and never returns a hypothesis outside it. **Snap** refines locally with ICP
and refuses a result beyond the radius, keeping the drawn pose. Snap does not search every heading.
These controls require Gerardus to advertise `supports_bounded_placement`; older servers show an
update notice and keep their legacy search behaviour with the slider disabled.

**Register** refines the best distinct poses with point-to-plane ICP and gates the best. That takes 10 to 25 s on a real scan, and **Cancel** stops it.

- **Hypotheses:** each one appears as it converges. When the run ends the list is ranked, best first, and the best is drawn. Each row gives:
  - its heading and how far it moved from the eye-read position;
  - ground p95, facade p75, the facade range slope and the inlier share;
  - how many of the 20 seeds converged on it, and any weak directions.
- **Gates:** the result is `CANDIDATE` when all six gates pass on the best hypothesis, else `FAILED`, and the pane lists each gate with its value and threshold. A `FAILED` run with no hypotheses (no aerial data, or no ground plane in the scan) leaves the operator's pose to place by hand.
- **Accept** says what it will record:
  - **Accept hypothesis N (registered)** for a hypothesis of a run that passed every gate;
  - **(manually placed)** for one that did not;
  - **Accept this pose (manually placed)** once the pose has been nudged or snapped off the hypothesis. A snapped pose is recorded with source `ICP`.

**Accept this pose** is available before Register has run, once a settled background or accumulated
scan is available and a reviewer is named. Gerardus requires a registration ID for every decision:
the first acceptance uses `Register(manual_only)` to persist the placement without an automatic
search, then submits the manual pose. Later acceptances reuse the run; **Reject** still requires an
existing run. With an older Gerardus, acceptance creates a normal registration while keeping the
manual pose drawn, then accepts that pose rather than a generated hypothesis.

### Against the site model

The site model is Gerardus's name for the site's accepted scans, from which the registered-scan,
observed-feature and ground layers are built (see below). It holds measured surfaces and positions,
not a plan of the site.

The **Against site model** switch beside Register sets `RegisterRequest.against_site_model`. It is off by default. On, Gerardus fits the scan against 3DEP plus the site's accepted scans, leaving out the scan being registered (Gerardus `docs/plans/SITE-MODEL-SPIKE.md` §6.3).

- **Gates:** the ground and facade gates are still measured against 3DEP alone, so a pose that passes still sits on public data.
- **Model residuals:** when a hypothesis's fit used the model (`FitQuality.model_points > 0`), the pane shows `model_p50_m`, `model_p75_m` and `model_points` under the gates, and on that hypothesis's row. They are reported as Gerardus gives them, and are not gates: they never change the verdict or what Accept records.
- **Disabled, with the reason under it:**
  - when `GetServerInfo` lists no `REGISTERED_SCANS` layer;
  - when the site model holds no accepted scan, or none besides the one being registered;
  - when the pane cannot tell which scans the model holds.
- **The model's scans:** the pane asks `GetSiteModel` once the reference is placed, and again after each decision. When Gerardus answers `UNIMPLEMENTED` it uses the scans the registered-scans layer streamed.
- **When it is decided:** the switch is read once the scan is uploaded, when its `scan_id` is known. A model holding only this scan therefore sends `against_site_model = false`, whatever the switch shows.

A Gerardus that does not yet build this ignores the field and leaves the `model_*` fields at 0, so nothing extra is shown.

### Accumulated frames

**Accumulate frames** builds a second kind of scan from the replay's own frames, for the null test in the spike's §7: the background and the frames accumulated over the same replay should register to the same pose.

1. **Collect.** Press it during a replay; it collects the next N frames that reach the visualiser. N is chosen beside it and is 50 by default, about 5 s.
   - **A pcap replay** is split-streamed, foreground points only, so the pane first asks velocity.report for full frames (`POST /api/lidar/replay/full_frames {"enabled": true}`), waits out the split frames already on their way, collects, and switches full frames off again however the collection ends: done, refused partway, **Cancel**, another capture, the source turning live, or the pane closing. The off request waits for the on request's answer. velocity.report ends full frames with the replay in any case, and the switch never changes what that replay records.
   - **A VRLOG replay** accumulates only when its run was recorded with full frames (the run's `frame_mode` is `full`, shown as **Full** in the Analysis Runs sheet's Frames column): its frames carry background as recorded, and nothing is switched. A foreground run's VRLOG (**FG**) is refused up front.
   - **Kept:** only points classed background (0) or ground (2). Foreground (1) points are never collected (ADR-0011: an accumulated scan is a settled background, with no foreground and no per-point time).
   - **Full rate only:** frames must have `decimation_ratio` 0 or 1, no voxel decimation, and nothing stripped.
   - **Repeats:** a frame seen twice counts once.
2. **Thin.** The points stay in the sensor frame and are thinned in the client to one per 0.05 m voxel, at the centroid of the points in it.
3. **Upload.** `UploadScan` sends them with header `kind = SCAN_KIND_ACCUMULATED`, in blocks of at most 65,536 points, with no confidence (each point weighs the same).
   - **`capture_ref`:** `<run id>#f<first>-<last>`. The run id is the replay's run, or the site's clip id when the replay has none. The frame numbers are the replay's position in its log for a VRLOG, else the frames' own ids.
4. **Use.** The accumulated scan becomes the scan Register and scoring use, with the switch on or off, and the pose drawn now is scored against it. **Use background** goes back to the settled background. Opening another capture or site drops it.

The button refuses, and says why, when:

- the frames come from a live sensor;
- the replay is a foreground run's VRLOG: "This run's VRLOG holds foreground points only; replay its pcap with Full frames, or load a full-frames run.";
- velocity.report refuses full frames (409 when no pcap replay is running, 501 without its gRPC stream), with the server's reason;
- velocity.report is older than the switch (it answers 404 or 405, or a 200 that does not state `full_frames`), which the pane says rather than collecting nothing;
- the request to switch fails (it is still followed by a switch-off, in case it did switch);
- the stream is decimated;
- the stream carries foreground points only and no source says it is a pcap replay;
- the frames carry no point classes;
- the replay jumps back during the collection;
- the frames hold no background or ground points.

A decimated frame arriving partway through stops the collection, and nothing is uploaded.

### Refining the site

Refining has a column of its own, 460 pt wide, to the left of the alignment pane. The pane keeps a compact **Refine site…** button under **Site model**, which opens it. A refinement opens it too, from its start. Its close button hides it. Closing keeps the refinement and each scan's run, and reopening shows them again. A new site closes it and drops the refinement.

**Refine site** in the column asks Gerardus to re-solve the site's accepted poses as one small pose graph: each scan's fit to 3DEP, and the fits between overlapping scans (Gerardus `docs/plans/SITE-MODEL-SPIKE.md` §6.4). It is enabled once the site model holds two accepted scans; until then the column says how many it holds. The **Weighting** picker beside it sets `n_eff`, how many independent residuals each fit counts as (500 by default, or 250 or 1,000); the result names the weighting it ran with, so the spike's q2 can be answered by refining twice.

**Scans to refine.** Each of the site model's scans has a box, ticked by default, that keeps it in the next Refine. Before a refinement the column lists them; once there is one the boxes sit on its summary rows. With every box ticked the request names no scans, which Gerardus reads as all of them; with some unticked it sends the rest as `RefineSiteRequest.scan_ids`. Refine needs two ticked scans, and says how many are ticked when there are fewer.

**The summary.** The result opens with a one-line verdict, for example "7 scans · largest move 0.5 cm, 0.05° · all gates pass", then how many iterations it ran, its N_eff and the model it refined. A row per refined scan follows, largest move first (by distance, then by heading):

- a swatch in the scan's state colour (see below);
- a label: the scan's `capture_ref`, from `GetSiteModel` or else the registered layers, shortened in the middle to 24 characters, then the last 6 characters of its `scan_id`, as the pairs table names scans;
- Δ position in centimetres and Δ heading in degrees;
- what accepting it records: `REGISTERED` when its run passed every gate, else `MANUALLY_PLACED`. A run Gerardus did not return counts as not passed;
- its joint constraint rank.

Scans the site model holds but the refinement did not refine follow, with no move and "not refined". Each row's detail folds under it, closed at first: the full `scan_id`, the move to the millimetre, its gates one row each (the mark, the name, and the value against its threshold), its 3DEP scores after refining, and any weak direction. The pair table folds into **Pairs (used n of m)**: whether each pair was used, its p75 residual before and after, the points matched, and why a pair was left out. Gerardus also gates how far a `REGISTERED` scan may move (0.10 m, 0.5°) and that no 3DEP score gets worse (Gerardus `docs/plans/SITE-MODEL-SPIKE-PORT.md` §7).

**States.** Each scan takes one of four states, coloured the same in the column and the scene (see the colour table):

| State                   | When                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------ |
| **unchanged**           | moved under 1 cm and under 0.05°, whatever its gates                                                   |
| **moved, gates pass**   | moved 1 cm or 0.05° or more, and its run passed every gate: accepting records `REGISTERED`             |
| **moved, a gate fails** | moved as far, and a gate failed or was not read: accepting records `MANUALLY_PLACED`                   |
| **left out or stale**   | none of its pairs was used, it was not refined, or it was accepted on its own since the refinement ran |

Left out or stale wins over the move. A refinement that reports no pairs leaves no scan out on that account.

**Picking a scan.** Clicking a row (its label, move, records or rank) selects that scan:

- **Camera:** the scene frames it, centred on its sensor: the refined pose's position, or the accepted one for a scan the refinement did not move. The site point goes through the reference's model matrix, so it lands where the scene draws it. The camera stays 25 m back along the direction it already looks.
- **Bold:** its sensor arrow and correction line are drawn five times, as given and 5 cm to each side, so they read bold. The other registered scans' points dim to 30 % of their colour.
- **Clearing:** clicking it again, or Escape, clears the selection. The camera stays where it is.
- **Kept:** the selection survives closing and reopening the column with the same refinement. A new refinement, or a new site, clears it.

**Accept refinement** says, beside the button: "Accepts all N refined poses together. Each was solved against the others, so they are accepted as one; to leave a scan out, refine without it." It records every scan's `j1` together, in order: accepting some would leave the rest placed against poses that were never accepted, so a refinement cannot be accepted in part. Gerardus refuses a `j1` whose scan's accepted pose has changed since the refinement ran; the pane then stops, says how many were recorded before the refusal, and the way on is to refine again. An Accept recorded since the refinement ran, for one of its scans, makes that refusal certain. Accept refinement is then disabled before it records any scan, and says to refine again; that scan's row turns left out or stale.

### Why Accept is disabled

Accept, Reject and Accept refinement list why they are disabled, in orange text under the button, not only in a tooltip. One line is given per reason:

- **No pose drawn**, or **no settled background or accumulated scan** (Accept before a run exists);
- **Reject** remains disabled until a registration exists;
- **No refinement yet**, **the refinement moved no scan**, **already recorded** (with the count), or **a scan accepted again since the refinement ran** (Accept refinement);
- **Busy**, naming what is running, for example "Busy re-streaming the site model: wait for it to finish.";
- **No reviewer name.** Gerardus refuses any decision, a rejection included, without a reviewer.

The reviewer is one field, pinned under the pane's title above the scroll. It is shown whenever Accept or Accept refinement is, and its label turns orange while it is blank. The name is saved as `alignment.reviewer`. A name saved blank is passed over at launch for the annotation operator's name, then the account's, so a cleared field cannot block every decision from then on. It is trimmed before it is sent, as Gerardus trims it.

Before this, accepting a refinement left the pane busy for good. When the model moved, the re-stream of its layers set "Re-streaming the site model" after Accept refinement had cleared its own busy line. Nothing cleared it, and Accept, Reject, Register and Refine site all stayed disabled until the site was placed again.

### Scoring and residuals

- **Scoring:** moving the pose sends nothing while it moves. Once it has rested for 0.4 s, `EvaluatePose` scores it against the reference and returns a residual for every uploaded scan point. That takes about 35 ms with the area cached, and a second or two the first time.
- **Fit line:** the pane shows the fit of the pose drawn now: ground p95, facade p75, the range slope, the constraint rank and any weak direction.
- **Residual colours:** the scan is drawn over its own background, green on the 3DEP surface, through yellow to red at 0.5 m off, and grey where no reference lies within 1 m. A pose that is a few centimetres out shows as a band of colour. A heading error shows as colour that grows with range.
- **Stale scores:** a score that arrives after the pose has moved again is dropped.

The accepted record is not yet written back to velocity.report: that needs `PUT /api/lidar/sites/{l16}/pose` (Gerardus MVP step 2), and the code marks the place with a TODO.

## Resume a survey review

Open **Align → Review…** during a seekable recording. The run browser shows the opening
run and elapsed time while the server loads it. The review panel waits for replay frames,
a bound run and a placed reference. **Copy review context** copies JSON to the clipboard.
It includes recording identity, replay frame, the displayed and accepted decisions when
present, local edit state and crossing revisions. Times in nanoseconds are decimal strings.
Check the service address before sharing the copied text.

**Registration** shows fixed reference controls. **Crossing** switches to the painter's
plan view with traffic and lane proposals hidden. To keep your current layer settings,
use **Add view** before switching. Each view stores the review layer switches, camera and
replay frame. **Restore** requests a paused seek. Check the displayed frame when it lands.
A changed pose or an unfinished street edit prevents a restore.

In **Crossing**, **Add saved crossings** creates local views centred on the loaded
crossing surfaces. A new row gets a new view. Old views remain local bookmarks.
Use **Add view** for other approaches and name each span separately. **Update view**
replaces the selected bookmark and returns it to **Pending**. **Next unresolved** cycles
through pending views. Use the menu to revisit **Blocked** or **Inspected** views.

The list lives in this Mac's app preferences, scoped to the service, site, recording,
reference model and decisions. A changed scope opens its own list. These labels have no
effect on Gerardus approvals or published assets. Record evidence and unresolved work
separately using the [survey review workflow](../../../.claude/skills/vv-survey-review/SKILL.md).

## Which site

Gerardus keys everything by the site's S2 L16 token, and its hint needs the eye-read latitude and longitude. The pane reads both from velocity.report's clips (`GET /api/lidar/clip-locations`), and finds the open capture’s clip by, in order:

1. the run's `clip_id`, for the run loaded from the run browser or the one the server is replaying (a VRLOG replay names its run only by its directory);
2. the run's source file, matched against each case's capture files;
3. the published capture stem `<start>_<L13 display>_<site id>`, whose L13 cell names the site, with the site id's words choosing between cases in a shared cell.

When nothing matches, the operator picks the site from the list.

The operator types `north_azimuth_deg` from `tools/s2-archive/site-index.json`. No velocity.report API serves it, and serving it needs a stored column, which belongs to the step-2 pose record. The pane remembers the typed value per site.

`north_azimuth_deg` is not the bearing of the sensor's +Y. It is measured with the web scene viewer's "Align from above" tool, against that viewer's camera. The pane sends `(180 − north_azimuth_deg) mod 360` as `PoseHint.heading_deg`, the bearing of +Y, and shows that value beside the field. The rule is measured, not derived. Gerardus's automatic registration searched every heading and ignored the hint. At three sites whose `north_azimuth_deg` is 35, 131 and 51, it found +Y at 143.5°, 49.4° and 129.9°: 180 − N each time, within 1.5°. A mirrored copy of the scan fitted much worse, so the sensor frame itself is right-handed. An empty field sends no heading, and Gerardus then reports a heading uncertainty of 180°.

## Reference data: how current it is

Below the site picker the pane reads the stored bundle with `GetSite`, which builds nothing. The
info icon beside **Regenerate…** opens its preparation time (`Site.prepared_at`) and each source's
version and retrieval date (`Site.sources`).

The bundle is flagged **out of date** when `GetServerInfo` lists a layer the bundle holds no summary for. Only layers the server lists when its builder can make them are judged: footprints, city streets and city intersections. Gerardus lists kerbs, lane markings, street furniture and trees on every server, because they also carry what scans observed, so their absence from a bundle cannot be told from the server's list. Update still adds them whenever it rebuilds.

**Update reference data** sends `PrepareSiteRequest.refresh = false`. Gerardus's `Builder::prepare` rebuilds a bundle that lacks footprints, streets, kerbs, lane markings, street furniture or trees from the caches, keeping the stored 3DEP cut and ground grid. Gerardus 0.2.0+a2c2ac10e649 never reached that check: `prepare_site`'s fast path returned any stored bundle when `refresh` was false. The fix is in banshee-data/gerardus (`Builder::current_site`). Until a server carries it, Update returns the stored bundle as it was; the pane then says the bundle still lacks the layers and points to Regenerate…. Place from hint also prepares with `refresh = false`.

**Regenerate…** sends `refresh = true`, and only after the operator confirms in a sheet naming the site. Each item in the sheet was checked against Gerardus's source (`src/server.rs`, `src/site.rs`, the dataset modules, `src/model.rs`, `src/roofs.rs`, `src/store.rs`):

- **Downloads again**: DataSF footprints, streets (with the Street Names list), kerbs and islands, SFMTA bike lanes and crosswalks, signs, meters and signals, and the Street Tree List, for the site's L13 cells and their neighbours, wherever the server's builder has that source set up. The DataSF and SFMTA sources cover San Francisco only. The cached cells under `<data>/{footprints,streets,kerbs,lane_markings,street_furniture,trees}/l13` and `streets/names.json` are overwritten as each arrives, so a build that fails partway leaves some downloads replaced and the current bundle unchanged. Neighbouring sites share those caches and read the newer downloads the next time they rebuild; their bundles are not rebuilt by this.
- **Cuts 3DEP again**: the points and the 1 m ground grid, from the EPT index the server is set up with (`GERARDUS_EPT`; arrow's is under `/mnt/results/sf-gis/`). With the index out of reach the call fails and the current bundle stays. A server with no index builds a bundle with no 3DEP points.
- **Ids can change**: the bundle id is a hash of the layers' content, so it changes only if something downloaded or cut differs from before. The site-model id hashes the bundle id with the accepted records, so it moves with it, and so does the model id that `tools/s2-archive/scene-vectors.py` records as `placement.model_id`. Features derived from scans are derived again for the new model, and the earlier derivations stay in Gerardus's append-only log. The roofer cache is keyed by bundle id, so `gerardus roofer` has to run again where it was used.
- **Kept**: registration records and accepted poses, street-use edits (both are rows in the site's cell database, not in the bundle), and the previous bundles under `sites/<l16>/bundles/`, which stay on disk; only the `current` link moves.

## Frames and drawing

The visualiser draws in the sensor frame, velocity.report's pipeline frame: +Y is azimuth zero, +X is 90° clockwise from it, and +Z is up. Reference geometry arrives in the site frame, east-north-up at the centre of the L16 cell. A pose maps sensor to site, `p_site = R(q)·p_sensor + t`, with `q` a Hamilton quaternion, `w` first.

The renderer draws the reference with the inverse of the pose as its model matrix, folded into `Uniforms.modelViewProjection` and `Uniforms.modelView` for those draws only. A nudge replaces that matrix and sends nothing. Each nudge moves the drawing by one step in the sensor frame, and the pose becomes `P·N⁻¹`, so the reference lands where the operator put it.

| Layer             | Pipeline                                                                                                                                                                                                                       | Colour                                                                                                                                                                                                                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3DEP points       | Point pipeline, `[x, y, z, code / 255, 0]` per point, table colouring                                                                                                                                                          | The ASPRS class picks a ramp (ground amber, unclassified violet, building red, and so on); intensity picks the shade within it                                                                                                                                                          |
| Scan residuals    | Point pipeline in the sensor frame, drawn over the background with a less-or-equal depth test                                                                                                                                  | By the size of each point's `EvaluatePose` residual: green, yellow, red at 0.5 m; grey with no reference in reach                                                                                                                                                                       |
| Footprints        | Debug-line pipeline                                                                                                                                                                                                            | DataSF's in red; the outlines Gerardus found in 3DEP where DataSF lists no building (`source=3dep`) in violet. One toggle, **Footprints (N DataSF, M from 3DEP)**, or **DataSF footprints (N)** when there are none from 3DEP                                                           |
| DataSF boxes      | Debug-line pipeline, in the site frame; each wall a closed vertical polygon drawn as given, a rectangle or, with `top=roofline`, more vertices along the roof                                                                  | A muted building red, darker and greyer than the flat footprints. Walls on an edge another footprint shares (`party=true`) are the same red, fainter. A toggle of their own, **DataSF boxes (N walls)**                                                                                 |
| Registered scans  | Point pipeline in the site frame, with a buffer and toggle of its own                                                                                                                                                          | One palette code per scan, above the ASPRS ramps (codes 224 to 255): a distinct hue per scan, skipping the foreground's greens. The open capture's own scan is hidden by `scan_id` unless **Include this capture's own scan** is on                                                     |
| Observed features | Debug-line pipeline                                                                                                                                                                                                            | By `FeatureKind`: sensors white, corrections amber, facade traces cyan (with a top edge at `height_m` and an upright at each end), poles blue. While a refinement is shown in its column, each scan's sensor and correction (by their `scan_id` tag) take its refinement state's colour |
| Wall planes       | Debug-line pipeline; each a closed vertical rectangle drawn as given, with no top edge or uprights                                                                                                                             | By the `role` tag: walls cyan-teal, popouts orange, recesses violet, any other role grey. A toggle of their own, **Wall planes (N)**, apart from the observed features                                                                                                                  |
| Ground mesh       | Debug-line pipeline, as a wireframe of the heightfield: no triangles                                                                                                                                                           | Faint green. Cell by cell within 40 m of the sensor and every 2 m beyond, clipped to the 150 m streaming radius; cells with no ground are holes                                                                                                                                         |
| Kerbs and islands | Debug-line pipeline, a buffer and toggle of its own (`REFERENCE_LAYER_KERBS`)                                                                                                                                                  | Orange; islands the same                                                                                                                                                                                                                                                                |
| City streets      | Debug-line pipeline, one buffer and toggle for `CITY_STREETS` and `CITY_INTERSECTIONS`                                                                                                                                         | Centrelines pale slate; a white cross at each City intersection, without approach ticks                                                                                                                                                                                                 |
| Buildings         | Debug-line pipeline for each building part's base outline, its wall surfaces' outlines (an older server's wireframe prism) and its roof planes' outlines, and triangles for the roof planes' fills; one buffer pair and toggle | Parts sand. Roof planes by `slope_deg` (flat blue, 22.5° yellow, 45° and steeper red) or, with **Roofs by Shape**, by their part's `roof:shape` (each Simple 3D Buildings shape its own colour, grey for none or `unknown`)                                                             |
| Lane markings     | Debug-line pipeline, 0.10 m above the road, closed area markings closed (`REFERENCE_LAYER_LANE_MARKINGS`)                                                                                                                      | Bright and opaque: white or yellow by the `colour` tag, cream when it has none                                                                                                                                                                                                          |
| Street furniture  | Debug-line pipeline (`REFERENCE_LAYER_STREET_FURNITURE`), drawn where Gerardus places it                                                                                                                                       | Poles blue: a line base to top and a ring of `diameter_m` (0.2 m when absent) at each end. Signs crimson: the face's segment and four copies 4 cm about it, so it reads thick                                                                                                           |
| Trees             | Debug-line pipeline (`REFERENCE_LAYER_TREES`), drawn where Gerardus places them                                                                                                                                                | Trunk brown, base to the crown's base; crown green, a ring of `crown_radius_m` (2 m when absent) at `crown_base_m` and at `height_m` above the trunk's base                                                                                                                             |
| Street use        | Debug-line pipeline, triangles for fills and bands and lines for outlines, in the site frame                                                                                                                                   | By kind, as in the [painter](#what-the-painter-draws)                                                                                                                                                                                                                                   |
| Refinement states | The column's swatches, and the observed layer's sensors and corrections while a refinement is shown                                                                                                                            | Okabe–Ito colours, each at least 0.25 apart in RGB from every layer colour above and from each other: unchanged slate grey `#80808F`, moved with gates passing bluish green `#009E73`, moved with a gate failing vermillion `#D55E00`, left out or stale blue `#0072B2`                 |

The point shader's table mode reads a palette from fragment buffer 0. The reference binds its own 256-entry palette there, so one byte carries both class and brightness and the shader needs no new mode. Draped lines sit 0.10 m above the 3DEP ground so they do not fight its points for depth; this offset is display only. Aerial points draw at half the scene's point size.

DataSF boxes (`REFERENCE_LAYER_BOXES`, Gerardus site model spike §6.6) are vertical faces raised along each footprint's edges from the 3DEP ground to a roof height measured in 3DEP, moved by the site's footprint shift: an extent inferred from dated public data, not observed walls. Once Gerardus has derived the site model, a wall of a building with roof planes follows their roofline instead (tag `top=roofline`, else `top=box`), so it has more than four vertices where it rises to a gable; the pane draws every wall as the closed polygon it comes as, and adds nothing for `height_m`. Footprints arrive moved by their box's shift (tags `shift_east_m`, `shift_north_m`) and are drawn where they arrive: the pane does not shift them again. Boxes are public reference data, built with the bundle, so the pane asks for them on the bundle's call, and only when `GetServerInfo` lists the layer: a server from before it would refuse the whole call. A layer served empty, as Gerardus serves it before it builds boxes, shows the toggle with no walls. The DataSF attribution shows while footprints or boxes are drawn.

**Faces.** The toolbar's **W** toggle, after **G**, with the tooltip "Faces: DataSF boxes and wall planes" (and the W key), shows or hides the site's faces in one click: the DataSF box walls and the wall planes. Off hides both, whatever the pane's **DataSF boxes** and **Wall planes** toggles say. On gives them back to those toggles. Like the other letter toggles it is not saved between launches.

### The site model's layers

Registered scans, observed features and the ground mesh are built from the site model: the site's accepted scans (Gerardus `docs/plans/SITE-MODEL-SPIKE.md`). They arrive in the site frame, like every other layer, and draw with the same model matrix. The pane asks for each on a call of its own, after the bundle's layers, and only for the layers `GetServerInfo` lists:

- **Refused:** Gerardus serves registered scans only under `serve --serve-scans`, and to loopback and tailnet peers. A `PERMISSION_DENIED` leaves that layer empty and says why in the pane; the other layers draw as usual.
- **Empty:** a layer served empty, with no accepted scans yet, is simply empty.
- **Wall planes:** `FEATURE_KIND_WALL_PLANE` features arrive in the observed layer, each a wall plane the registered scans measure against a box wall. The pane keeps them apart from the other observed features, with a toggle of their own and their count by role. Until Gerardus builds them the observed layer holds none.
- **After a decision:** once Accept or Reject is recorded, the pane calls `GetSiteModel` and compares its `model_id` with the one the layers carry. When it has moved, or when Gerardus answers `UNIMPLEMENTED`, the three layers are streamed again. The bundle's layers are not.

### Buildings, lane markings, street furniture and trees

Gerardus's W4–W7 layers: building parts with fitted roof planes, and their walls (`REFERENCE_LAYER_BUILDINGS`, `FEATURE_KIND_BUILDING_PART`, `FEATURE_KIND_ROOF_PLANE` and `FEATURE_KIND_WALL_SURFACE`), painted markings (`REFERENCE_LAYER_LANE_MARKINGS`, `FEATURE_KIND_LANE_MARKING`), poles and signs (`REFERENCE_LAYER_STREET_FURNITURE`, `FEATURE_KIND_POLE` and `FEATURE_KIND_SIGN`), and trees (`REFERENCE_LAYER_TREES`, `FEATURE_KIND_TREE`). Gerardus derives them in parallel, so the pane asks for each on a call of its own, after the street layers, and only when `GetServerInfo` lists it. A server that lists no layers at all is not asked for them either. A layer that fails is left empty and named under the toggles; the others draw as usual. Each layer has a toggle with its counts, shown only when the server lists the layer.

- **Building parts** come as their outline at the part's base: the ground, or `min_height` above it. Their tags retain the Simple 3D Buildings vocabulary, so `height` is the top of the roof (the highest roof cell), not the eave, and the pane does not raise the outline to it when the server sends wall surfaces.
- **Wall surfaces** (Gerardus `docs/plans/ROOFLINE-WALLS.md`) are vertical faces Gerardus derives along each part's outline: closed vertical polygons from the part's base up to its roofline, with their z in their vertices and `height_m` 0, derived from public data and the scans rather than observed as walls. An eave face (`role=wall`) stops at the eave, a gable face (`gable`) rises to the ridge, a `step` stands between two roof faces inside a part, and a face on an edge shared with a neighbouring part (`party`) shows only what stands above that part's roof. The pane draws each outline as it comes, a little darker than the parts' sand, and counts them in the toggle, **Buildings (N parts, M roof planes, K walls)**.
- **An older server** sends no wall surfaces. The pane then draws a wireframe prism: a copy of each part's outline raised by `height − min_height` (`height` is measured from the ground), joined to the outline with an upright at every vertex, as before. It is an extent inferred from the part's height tags rather than from its roof planes. A part with no `height` uses `height_m`; with neither, only the outline is drawn. The toggle's help says which the server sent.
- **Roof planes** are closed planar polygons with their z. The pane fills each by ear clipping in the plane it lies in, so a steep face fills as well as a flat one, and outlines it. **Roofs by** switches the colouring between slope and the `roof:shape` of the part named by the plane's `part` tag; it rebuilds the overlay.
- **Model ids.** BUILDINGS names a model of its own. Only the registered layers' `model_id` is the site model's, so streaming buildings does not change the model the pane compares after a decision. The W4–W7 layers are not streamed again after a decision.

## Paint mode: the street painter

No public layer says which stretch of kerb is a driveway, where cars park, or where lanes run, so an operator marks them once per site (Gerardus `docs/plans/VECTOR-MAP.md` §4.1). The marks are the operator's reading of the street, recorded with their author and edit time; they are not measurements. Paint mode is where: it replaces the web Streets page, now the read-only [Site viewer](../../lidar/LIDAR.md#site-viewer) at `/lidar/sites`, and ports that editor's logic (the snap, rows of spaces, a lane's direction, the save diff and Undo).

**Getting there.** Place the sensor from its hint, then press **Paint streets**, in the alignment pane's header or in the main toolbar beside **Align**. It is disabled, with the reason as its tooltip, until a reference is placed, and when the server answers `ListStreetUse` `UNIMPLEMENTED`. The pane's sections give way to the painter's while it paints; pressing it again, closing the pane, choosing another site or losing the server leaves paint mode.

**The plan view.** The camera snaps to an orthographic view looking straight down the site frame, north up and east to the right, centred over the sensor. It pans (drag empty ground, or right-drag) and zooms (scroll or pinch, about the pointer), and does not turn: the renderer refuses orbiting, its own pan and zoom, and the arrow keys while the plan view holds the camera. Leaving paint mode puts back the camera the operator had. The camera is built in the site frame and carried into the sensor frame by the reference's own model matrix, so a pixel maps to one site (east, north) at any height, and a click lands on the ground under it: the ground mesh's height there, else the nearest kerb's or street's height within 60 m, else 0. Gerardus drapes every vertex again on save, so these heights are only for drawing.

**Under the marks.** The pane's layers toggles for kerbs and islands, the City's streets and intersections, the DataSF boxes and footprints, lane markings and signs and poles (when the server lists those layers; without lane markings a line says so), the ground mesh, registered scans and 3DEP points. The marks themselves are the site's street use (`STREET_USE`), read with `ListStreetUse` rather than streamed, because the painter needs each mark's id, author and row. **Show the marks outside paint mode** keeps them drawn in the 3D view.

**Tools.**

| Tool          | How                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Tags                                |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Surface       | Click the corners; Return or a double-click finishes. A closed polygon (`FEATURE_KIND_SURFACE`)                                                                                                                                                                                                                                                                                                                                                                | `surface`                           |
| Lane          | Click along the lane in its direction of travel; Return or a double-click finishes. **Reverse** turns a selected lane round                                                                                                                                                                                                                                                                                                                                    | `lane_type`, `width_m`              |
| Space         | Click the corners; Return or a double-click finishes                                                                                                                                                                                                                                                                                                                                                                                                           | `space_type`, `count`, `time_limit` |
| Row           | Click two points along the kerb: `count` equal spaces run between them, **Depth** deep, on the side towards the nearest centreline; **Away from the street** flips them                                                                                                                                                                                                                                                                                        | `space_type`, `count`, `time_limit` |
| Driveway      | Click the two ends of the kerb cut                                                                                                                                                                                                                                                                                                                                                                                                                             | none                                |
| Split at sign | Click a travel lane where its limit changes: it is cut at the sign when one stands within 5 m of the click (the point on the lane nearest the sign), else where you click. Two lanes share that vertex, keeping direction, type and width; the first keeps the lane's id, the second is new with its limit cleared but for unit and jurisdiction                                                                                                               | as the lane                         |
| Join lanes    | Click a travel lane, then the lane that continues it in the same direction: they become one lane with every vertex kept, so Gerardus still counts each proposal either came from as adopted. The order clicked does not matter. Ends must be within 5 m and turn under 45°; lanes with different limits or lane types stay apart, and the reason shows under the tool. The saved lane's id is kept, with the first lane's tags and any only the second carries | as the lanes                        |
| Select        | Click a mark to select it and edit its tags. Drag a vertex to move it; drag (or click) an edge to add one; right-click a vertex to remove it. Delete removes the mark                                                                                                                                                                                                                                                                                          | as above                            |

The values offered are those Gerardus's contract lists: `surface` carriageway, sidewalk, verge, apron, median, crossing; `lane_type` general, bus, bike, turn; `space_type` metered, permit, loading, disabled, free. A vertex is never removed below what its kind needs (three for a polygon, two for a line), and a driveway stays one span.

**Snapping.** While drawing, the cursor shows where the next vertex will go: a green ring when it snapped, a white cross when not. A vertex snaps, as a preview, to a vertex within 0.5 m of a kerb, a city centreline, a box wall's foot or footprint, or another mark; otherwise to the nearest point along one of their edges within 0.5 m. A vertex is preferred to a nearer edge, so marks meet end to end. A mark being moved does not snap to itself. Painted markings are targets too, but only where the paint is: the public rows Gerardus places on a centreline or at an intersection (`position` tagged) are not. A travel lane is its centreline, so its vertices do not snap onto paint: a lane vertex within 0.75 m of the midline between two near-parallel lane, centre or edge lines (within 15°) that are a lane's width apart (2.4–4.5 m) goes onto that midline, unless it meets another mark's vertex. The markings are traced from intensity, today 3DEP's alone, so they show the paint at the survey's flight date.

**Keys.** Return finishes a mark; Escape cancels it, or clears the selection; Delete or Backspace takes back the last vertex placed, or deletes the selected mark; a right-click while drawing takes back the last vertex. Edit ▸ Undo and Redo (⌘Z, ⇧⌘Z) step through the unsaved changes, and while drawing Undo takes back a vertex. **Revert** drops every unsaved change.

**Saving.** **Save** sends one `EditStreetUse`: the site, the author (required: Gerardus records who marked each feature, and the button stays off without one), the note, and the difference between the marks as read and as they stand: a remove for each saved mark deleted, then an upsert for each new mark (`feature_id` empty) or changed one. A mark moved and moved back sends nothing, and heights are not compared. The batch is applied whole or not at all; a refusal keeps the unsaved marks and shows Gerardus's message. Gerardus answers with every current mark, snapped within 0.5 m and draped, and these replace the local ones. Its problems (`"<feature id>: message"`) are shown under the mark they name, in the marks list and the selected mark, with a red halo round it in the view; a problem naming no mark is shown under Save. Ids hold colons, so they are matched as prefixes, longest first.

### From traffic to lanes: the steps

The **From traffic to lanes** section, at the top of the painter, lists the steps from a recording
to lanes velocity.report reports by, each done, next or waiting, with what the next one needs:

1. **Check the pose.** A saved pose shows the decision and capture IDs. For an accumulated
   scan, **Records** also shows which frames supplied the points. **Comparing a saved pose**
   means you can inspect the reference but the decision cannot place this recording's lane
   field. A VRLOG scan labelled `#f9-108` uses zero-based indices. Its first and last
   frames appear as **F10** and **F109** on the timeline. For a stream without a log
   position, the numbers are source frame IDs. Reopening the same run leaves the decision
   unchanged. Choose the current accepted decision for the recording in **Records**.
   If none exists, leave the field unsent until the placement passes review. A site field
   can appear during a comparison. For a new placement, leave Paint streets, register the
   capture and check the fit before accepting the pose.
2. **Open a run.** A field belongs to a run; Live is counted on screen and never sent. When the
   server is replaying a VRLOG and no run is open here (a replay started from the web, or before
   the app restarted), the step names the run whose recording it is, matched by the replayed path
   against the latest runs (or by the recording's directory name when only one run has it), and
   **Open run** loads it as the run browser does; the replay starts again.
3. **This run's field** shows progress while velocity.report reads the recording. Wait for
   the track count before comparing it with the site aggregate. If the request fails, check the
   error under Traffic and use **Read again**. An empty result has its own message. See the
   [Bryant recording check](../../lidar/operations/bryant-lanes-and-frontage-review.md#live-arrow-readback-after-maintenance).
4. **Send lane field** (hidden when Gerardus takes no lane fields): done once Gerardus sums a
   capture at the site.
5. **Proposals**: how many are high and medium. With none, it says what the busiest vehicle cell
   of the site's field holds against Gerardus's grades (10 distinct vehicle tracks along 60% of a
   lane for medium, 30 along 80% for high): a short capture proposes nothing, and the fields of
   more recordings add up.
6. **Approve and save**, and 7. **Send lanes to velocity.report**.

### Traffic: the lane field under the marks

The **Traffic** section, above the tools, draws a lane field under the marks
([lanes from tracks](../../plans/lidar-lane-proposals-from-tracks-plan.md) §1): what distinct
tracks did in each 0.25 m cell, counts only, no cell under five tracks. It is measured spatial data,
where tracked objects were over a stated interval; see
[Geometry priors: data purpose](../../geometry-priors-data-purpose.md).

| Control         | Does                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source          | **The site**: Gerardus's `GetLaneField`, every capture uploaded so far summed in the site frame. **This recording**: the open run's field from `GET /api/lidar/runs/{run_id}/lane-field`, in the sensor frame, placed by the pose drawn now. **Live**: counted from the stream as it plays, "live, this replay only", never saved, under the same floor of five tracks. The line under it names the source's captures, tracks, cells and field ids |
| Show            | **Centres** (tracks whose centre was in the cell) or **Extents** (tracks whose box covered the cell's centre)                                                                                                                                                                                                                                                                                                                                      |
| Classes         | Vehicles, cycles and people, each a checkbox with its cell count                                                                                                                                                                                                                                                                                                                                                                                   |
| Floor, Opacity  | A floor above five hides thinner cells; opacity is the densest cell's                                                                                                                                                                                                                                                                                                                                                                              |
| Send lane field | Uploads the open run's three fields (the whole run and its halves) to Gerardus with `UploadLaneField` against the accepted record that places the capture, then reads the site's field and the proposals again. Off, with the reason in a line under it, without an accepted pose for this capture, while a street-use save is pending, while Gerardus is busy, or with no run open                                                                |

A cell is a quad on the overlay the marks use, drawn first so the marks lie over it, 0.05 m above
the ground, only while painting. Its hue is the 45° sector its dominant heading bin falls in, from
true north (the legend names the sectors held, NNE to NNW), grey where nothing moved at 2 m/s or
more; cycles are yellow and people violet. Opacity follows the log of the count. A run's field moves
with the pose, so traffic that misses the kerbs shows a pose error. The section and its site source
and Send are hidden when the server's `GetServerInfo` says `supports_lane_fields` is false; the
run's field and the live layer still draw.

The run's field and the site's are read when the section opens and again whenever the open run or
the site changes. The refresh button reads them again on demand. While Visualiser is reading the
open recording's field, Send is unavailable. Switching recordings discards a late field from the
earlier run.

The run field request uses `progress=1` to keep the connection active through a long recording
read. The server flushes JSON whitespace every ten seconds until the standard field is ready.
After a flush, a build failure arrives as JSON with its original `status` and `error`. A request
that ends before the first flush uses the ordinary HTTP status. The field still counts the same
observed tracks for the requested run and interval.

#### Bryant replay timing

The September 3 Embarcadero–Bryant run `248883d2-d569-44f9-83f1-8ed74846f20d`
contains 13,625 rotations and 46 background snapshots. The VRLOG fingerprint is
`3730da50fd91b1d0724c5f71745d1c5cb80e19c9444fbd29127a3114de053d35`.
The loopback server returned the whole-run field in 77.1 s with the original reader. Visualiser
timed out first. A subsequent timed read spent 90.4 s on the recording and 1.0 s on the raster.
Skipping point decoding took 79.1 s to read, and seeking past the point arrays took 62.2 s.
Those timings reflect the local storage and a single run. Both alternatives exceeded the
application's idle timeout and were set aside. Using the progress response, the macOS Foundation
client received the same whole-run field after 70.6 s with a 20 s idle timeout. The server verified
the payload byte for byte against the original response after removing the progress whitespace.
The reference response used `k=5`, contains 1,456 counted tracks and
62,351 cells and has SHA-256
`7435c017d3453fd0523c286c58d86fca33fe7bd917ae100c75dec92e5f614a6e`.

### Proposals: approve, reject, reopen

The **Proposals** section, under Traffic and shown only when the server takes lane fields, lists
Gerardus's proposed travel lanes (`ListLaneProposals`, read with the marks) by bound, high before
medium, each with its street, tracks, spread, agreement and half-window agreement. They are
inferences from the summed field; a mark made from one is the operator's reading. In the view a
high proposal is a solid line and a medium one dotted, in its direction's hue with arrowheads every
8 m over a faint band its width across; an adopted one (`adopted_by`) is faint and a rejected one
struck through. Selecting one, in the list or by clicking it, draws its lateral profiles as
cross-lines with the density curve read from them.

- **Approve** adds a new travel lane along it with its `lane_type` and `width_m`, `proposal=<feature
id>`, `confidence=<grade>` and the limit prefilled (below), selected; it is then an ordinary mark.
  One undoable change. A rejected proposal cannot be approved until reopened.
- **Approve all high** approves every high proposal not adopted, not rejected and not already
  approved in the draft, as one undoable change.
- **Reject** and **Reopen** send `ReviewLaneProposal` with the author, the proposal's `row_id` as
  listed and a request id kept until the outcome is known: an answer lost in transit is retried
  with the same id, a stale row (`ABORTED`) reads the proposals again and says so, and a refusal
  (`FAILED_PRECONDITION`, `NOT_FOUND`) is shown and dropped. The review is Gerardus's, append-only;
  Undo does not take it back, Reopen does.

Approved lanes reach Gerardus on Save, which then tags the proposal adopted.

### Limits and directions per lane

A selected travel lane shows its **Direction** (the bound from Gerardus after a save, else from its
vertices, and the street Gerardus snapped it to) and a **direction name** that **Name** writes as
`direction_name` on every lane of the same street and bound, as one change. Its **Limit** row
writes Gerardus's tags: `speed_limit` (a whole number), `speed_limit_unit` (`mph` or `km/h`),
`speed_limit_source` (`sign`, `city`, `statutory`, `operator`), `speed_limit_jurisdiction` (ISO
3166-2), `speed_limit_effective_from` and `_to` (`YYYY-MM-DD`) and `speed_limit_note`.

Every new travel lane, drawn or approved, is prefilled with the jurisdiction's statutory default
where it has no limit: 25 mph for `US-CA`, source `statutory`, in force from the capture's date
(the open run's first frame, else today) with a note that it is a lower bound and not a sign.
Gerardus has no City speed-limit record yet, so there is no `city` prefill. The source is printed
on the lane, so a default never reads as a posted limit.

**Checks before Save** are shown, never blocking: a limit Gerardus would refuse (not a whole number
above 0, over 90 mph or 150 km/h, a unit or source missing or unknown, a bad jurisdiction or date,
an end before the start), a lane with no limit, a changed limit without a new effective date (a
limit that changes over time is a new version of the same lane), two lanes of one street and bound
with different limits that share no end vertex, and limits in more than one unit at the site.
Gerardus's own problems come back after Save as before.

### Send lanes to velocity.report

After a save the pane shows **Send lanes to velocity.report**, with a standing notice that the
reports still use the previous lanes until it is sent. It writes `PUT /api/lidar/sites/{l16}/lanes`
with the street-use features exactly as the save returned them, the accepted record's id and pose
(the snapshot cannot place lanes in the sensor frame without one, so the button is off until a pose
is accepted), the author, and Gerardus's version and address. velocity.report answers with the
snapshot's id and the directions it derived, which the pane lists. A request whose outcome is
unknown is retried unchanged with the same request id; a refusal (an unknown site, a malformed
request, a reused request id) is shown with the server's reason and not retried. Gerardus is written
first and is authoritative; the snapshot is velocity.report's append-only copy
([lane snapshot and attribution](../../plans/lidar-lane-snapshot-and-attribution-plan.md)).

### What the painter draws

| Mark          | Drawn as                                                                                                                     |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Surface       | Filled at 30 % opacity and outlined, by `surface`: carriageway grey, sidewalk sand, verge green, apron orange, median violet |
| Travel lane   | Its centreline with an arrowhead every 8 m in the direction of travel, over a faint band `width_m` across, by `lane_type`    |
| Parking space | Outlined, faintly filled, with a divider between spaces when `count` is above 1, by `space_type` (the web editor's colours)  |
| Driveway      | A band 0.8 m across along the kerb, pink                                                                                     |
| Selected      | A white band round the mark, with a handle on each vertex; the vertex being dragged green                                    |
| Problem       | A translucent red band round the mark                                                                                        |

Fills and bands are triangles on the debug-line pipeline, lifted 0.15 m above the vertices. While the plan view holds the camera they draw over everything; outside it they are depth-tested like the reference.

### Correct an open reference kerb

With Gerardus street-use rules v3, open the recording at its accepted pose and choose
**Paint streets → Kerb override**. Enter an independent measurement reference, then click the
open reference kerb. The painter selects the new draft. Drag or insert vertices, or use
**Move line**, **Extend start**, and **Extend end**. Inspect the draft and save it with an
author. After reopening the recording, select the saved mark again to check its revision.

The correction is an authored line alongside the measured reference, not a replacement for it.
The original kerb, reference bundle and accepted pose are unchanged. The correction keeps its
reviewed height and cannot snap to a different layer. One accepted source line has at most one
active correction per reference bundle. Separate source kerbs cannot be joined in this slice.
The public survey and scoring exporters do not adopt these corrections automatically.

## What the pane shows

- The server's `PoseSummary` for the hint pose: heading with its 1σ, pitch and roll, height above the 3DEP ground, position on NAD83(2011), and NAVD88 height. Ellipsoidal height reads "not given" until Gerardus wires in GEOID18.
- The nudge as east, north and up offsets and a heading change, computed in the client. The server never sees a summary of a nudged pose until it is registered or accepted.
- The background snapshot that Register would upload, and whether the grid has settled. An unsettled snapshot is not uploaded, scored or registered.
- The registration's state, gates and hypotheses, and the fit of the pose drawn now; the site model's residuals beside the gates when the fit used the model.
- Which scan Register uses: the background, or the accumulated frames with their point counts and `capture_ref`.
- A refinement, in its own column: a verdict, then per scan its state, move, what accepting records and rank, with its gates and scores folded under it, then its scan pairs, folded.
- The site's records, newest first. Clicking one snaps the drawn pose to where that decision put the sensor (a rejected record has no pose, and cannot be clicked); the row stays highlighted until the pose is moved off it, and Accept then records the pose as manually placed. On placement the newest record with a pose is drawn by default, this capture's own (by `capture_ref`) before any other at the site; **Reset nudges** goes back to the hint.

## Known limits

- The street painter is tested against a fake Gerardus, not yet against a server with `FEATURE_KIND_SURFACE`, which is being built alongside it.
- The W4–W7 layers are tested against a fake Gerardus with the contract's tags (Gerardus `f3beec1`, which merged the roofline walls of banshee-data/gerardus#35), not yet against a server that derives them. Wall surfaces are drawn as outlines, not filled. A sign's face has no facing in the contract, so it is drawn as a thick vertical segment, not a plate.
- A lane's width band and a driveway's span are drawn segment by segment, so their corners show small gaps or overlaps where a line turns.

- Historical comparison, before OSM layer retirement: OSM building outlines sat about 0.8 m east of the 3DEP points at the measured sites, and named intersections sit 9 to 34 m from the eye-read positions. These were properties of the historical inputs; current alignment uses the 3DEP points.
- The sensor model in a scan header is always `hesai-pandar40p`.
- **Accumulate frames needs a pcap replay, or a full-frames run's VRLOG** (the spike's q4). velocity.report split-streams foreground points only, so the pane switches its full frames on for the collection. Every VRLOG recorded before `frame_mode` existed, and every run started without **Full frames**, holds foreground points only, and is refused. This has been checked in tests against fake servers, not yet on a real replay.
- velocity.report's full frames classify points 0 (background) and 1 (foreground) only: ground is in class 0, so "background and ground" means class 0 in practice.
- A full-frames replay streams about 70,000 points a frame to the visualiser while it runs, and a full-frames VRLOG is correspondingly larger than a foreground one.
- A pcap replay started with **Full frames** keeps them on until it ends: the pane's switch-off is refused (409) and only logged.

- The visualiser's client passes on at most about 30 frames a second, so above 3× playback of a 10 Hz capture the N frames are not consecutive; `capture_ref` still names the first and last.
- `lidar-state-estimation-baseline`'s `siteCalibration` rotates the sensor's +X onto `north_azimuth_deg`. By the measurement above, +Y lies at 180° − N, so +X lies at 270° − N: that transform is wrong too. It is not used here.

## Safe writes and conflicts (2026-10-25)

The vendored alpha contract includes Gerardus #33's safe-write requirements.
Every decision carries the record the operator read and a request ID. Street
updates and removals carry their original row IDs; creates have no expected row.
An unchanged retry after an unknown outcome retains the entire request and its ID, so a lost response
cannot create a second contribution. Changing an unresolved request is refused
until the operator reconciles it with a deliberate read.

A conflict keeps the pose, note or street draft in place. The client reads the
current server state separately and never replaces an expected revision and
resubmits automatically. Use the records refresh to inspect the current log
before making a new review decision. Reloading street marks discards the street
draft explicitly; copy any wanted changes before doing so.

Joint refinement acceptance uses one `ReviewRegistrations` RPC for every j1.
There is no sequential fallback for an older server. A failed batch accepts no
partial subset; after a connection failure retry the identical batch, and after
a stale-head refusal refine again. Reads in the web site viewer remain read-only.

Session tests exercise the real visualiser state/client contracts against a fake
service, including lost responses, conflicts and atomic batch refusal. They do
not establish production deployment, storage recovery or physical scan quality.

The fake applies the same write rules as Gerardus, so a client that omits a field
fails its tests as it would fail against the server:

| Request                                             | Gerardus answers      |
| --------------------------------------------------- | --------------------- |
| `request_id` empty, over 128 bytes or not printable | `INVALID_ARGUMENT`    |
| Same `request_id` with the same content             | The saved answer      |
| Same `request_id` with different content            | `ABORTED`             |
| Review without `expected_record_id`                 | `FAILED_PRECONDITION` |
| `expected_record_id` not the scan's latest record   | `ABORTED`             |
| Street update or removal without `expected_row_id`  | `FAILED_PRECONDITION` |
| `expected_row_id` not the feature's current row     | `ABORTED`             |
| Street create with a non-empty `expected_row_id`    | `INVALID_ARGUMENT`    |

The fake keeps only successful writes, as Gerardus does, so a refused request
can be corrected and sent again. It can also apply a write and then lose the
answer. The tests use that to check that an unchanged retry adds no second
record or mark.

A definite validation refusal keeps the draft editable and gives a corrected
intent a new request ID. A transport/internal failure retains the pending ID
until its outcome is reconciled. Review heads follow the server's append order,
independently of the timestamps used to display the records.

## Endpoint and selection regression checks

When adding or changing a Gerardus endpoint, keep the supported and older-server
cases together. `go test ./internal/lidar/gerarduspb` exercises the vendored
preparation/generation client and server over an in-memory gRPC transport: method
dispatch, capability fields, progress/result oneofs, request parameters, stream
completion and `UNIMPLEMENTED` status preservation. The existing frozen road
fixtures independently check the upstream wire format and support semantics.
Upstream Gerardus tests exercise the fitting implementation; a fake service in
this repository does not establish that a deployed server implements an RPC.

`make test-mac` covers selected sites absent from the clip list, duplicate choice
IDs, manual selection during refresh, changing site or server while preparation
is outstanding, late errors, fixture refusal and recovery after an unsupported
preparation call. Endpoint changes need both a wire-contract test and the
client's supported/error lifecycle cases. Keep the tests on the normal Go and
macOS suite paths so they run with the existing CI jobs.

The site lists use bounded popovers with search and a close control, and dismiss
on Escape or application deactivation. Check both the toolbar and Alignment
selectors while replay frames are arriving and after bringing another app to
the front; a passing RPC test does not establish native popup behaviour.

### Directed approach stop zone

In **Paint streets**, choose **Stop line** with a Gerardus server advertising street-use
rules version 2. For the first Broderick approach, identify both ends of the paint across
the reviewed lane using independent measured evidence. Enter the measurement source or
asset revision and save. Select the saved line, choose the directed approach lane and
crossing polygon, then choose **Create approach zone**. The directed lane segment nearest the stop-line midpoint
supplies the travel direction. Check it before placing the zone.

The initial depth is 4.5 m. Adjust the initial depth or drag the upstream polygon vertices
after creation. Save with an author and reopen the zone to inspect the stored shape. Its
downstream edge follows the two pinned line endpoints. Gerardus records the feature and
row IDs of the line, lane and crossing. Updating a source requires reviewing its zone
again before export.

Select a zone or travel lane and use **Add to selection** to preview a compatible second
saved feature. **Apply merged preview** replaces the pair in one undoable edit. Zone union
requires overlapping polygons with matching tags and a single outline. Lane joins accept
ordered shared endpoints or vertex runs with matching tags. The retained revision records
both input IDs and revisions. Move a line by placing its first endpoint, or extend a travel
lane at either end. The stop-line tool represents a single measured lane span.

Export the current Gerardus site-frame GeoJSON collection with the accepted recording
placement. The resulting record includes the stored polygon, full source features, their
row IDs, the placement and a content digest. The broad survey display has its own outline.

```sh
python3 tools/s2-archive/directed_stop_zone.py site-street-use.json ZONE_ID placement.json
```

Pass `--observations FILE --max-gap-s SECONDS` to score one pass against that revision.
Each observation supplies increasing `time_s`, `observed`, `same_direction`, a measured
site-frame `front_xy` and unsigned `speed_mph`. Emit missing observations explicitly.
The approach minimum uses same-direction bumper observations inside the saved zone, up
to and including the stop line. Once a directed observation is past the line, that
minimum is frozen. A slowdown outside the zone does not count. Two uninterrupted
zero-speed samples 0.5 s apart on the line record 0.5 s of observed dwell; an isolated
zero can set the minimum to 0 mph but adds no dwell.

Crosswalk entry speed is separate. It uses the first observed sample inside the
crosswalk, at or downstream of the line, only when a preceding observed sample outside
the crosswalk brackets entry within the allowed gap. A valid entry can be reported even
if no approach minimum was observed. A hidden entry remains unknown, even if the track
later leaves and re-enters the crosswalk.

The automated tests cover scoring and revision provenance on fixtures. They do not
verify the physical Broderick stop line. Before publishing a score, verify both painted
endpoints against independent measurements, record that evidence with the saved line,
and verify the recording placement and the source of bumper positions and directions.
If measurement uncertainty changes the result, leave it unscored.
