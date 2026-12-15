# SF driving on iPad and offline flights

Extend the existing `/sf/` offline download so an iPad player can launch, drive, save a
personal best and take a result off the device without a connection. Use the same release
and course to decide whether a standalone web app or a native wrapper improves that trip.

- **Status:** Proposed and unscheduled.
- **Primary anchor:** UI. World covers the playable tile set, Goals covers timed runs and
  personal bests, Data covers provenance and exports, and Physics covers parity when inputs
  cross a native bridge. The reference circuit uses the rules of its pinned release.

## Start from the shipped game

- **Offline World and Data.** The SF menu already offers **Download all tiles** and shows
  coverage. The service worker stores the shell and tiles. The replacement worker introduced
  in #1258 waits for open game tabs to close, reuses tiles by decoded-payload checksum, and
  verifies changed tiles from the earlier download before taking over. The Vista Point test
  in Chromium confirmed 138 reused tiles, 22 replacements and an offline restart with the
  saved checkpoint and emoji. Use that worker and its upgrade smoke test as the starting
  point. iPad process restarts, storage pressure and standalone installation still need
  qualification. [Driving view](../ui/sf-driving-view.md#tiles) ·
  [Offline upgrade evidence](../ui/sf-offline-map-upgrade.md#verified-upgrade-on-the-vista-point-bake)
- **Controller UI.** #1466 merged the read-only input check at `/sf/tech-demo/`. In windowed
  iPad Safari, David observed standard mapping on one Xbox Wireless Controller. The same
  sample showed LT 0.76, RT 0.24 and left-stick X −0.46. Record the missing OS and browser build
  on the next run. Use the diagnostic to isolate input exposure, then repeat the test inside
  the game to exercise focus, arbitration, vehicle response and restart.
  [Physical diagnostic result](https://github.com/banshee-data/velocity.report/pull/1466#issuecomment-7719536407)
- **Circuit Goals and Physics.** Open #1465 proposes a six-intersection Richmond release,
  directed legs, a map-pinned circuit fragment, Hatch, Electric and Formula profiles, and a
  finish card with a locally generated course-link QR. It polls once per animation frame
  and shares that sample across the 120 Hz physics steps, retaining independent pedals
  until brake-first arbitration. Its Chromium controller and QR tests supply regression
  fixtures. Use the landed contract after review and preserve the earlier game modes and
  their saved records. The merged calibration report supplies separate vehicle targets
  and repeatable checks. [Circuit PR](https://github.com/banshee-data/velocity.report/pull/1465) ·
  [Vehicle calibration](../research/sf-vehicle-calibration.md)
- **Circuit release Data.** The circuit plan merged in #1468 owns the public `/sf/`
  release index, directed routing, timing, controller contract and finish-card fields.
  A flight install should resolve its pinned release from local files. Retain the Richmond
  prototype's `#c=` decoder if it ships, and use the new release's `m` and `c` query parameters when
  that format lands. Start with the existing fixed-step JavaScript game. The circuit plan
  calls for profiling before deciding whether to use a shared WebAssembly core. Keep the
  circuit plan's release and default-mode gates in force.
  [Race this circuit plan](ui-sf-race-this-circuit-plan.md)
- **Survey handoff.** Take only published, reviewed World inputs from the existing city bake
  and survey export workflows. Use the layered roads plan for height and road-contact
  continuity. Keep the versioned district boundary and pickup ownership contract optional
  per city, and preserve the separate goals and scoring of safety practice. The shared game
  lane adapter remains parked in the lane export plan. Recent Street Painter and survey
  changes establish authoring provenance and reviewed scene exports within their stated
  bounds. A future pack should pin the accepted pose, source versions, coverage and licences
  of any derived features it ships.
  [Layered roads](ui-sf-layered-roads-plan.md) · [District trials](ui-sf-district-trials-plan.md) ·
  [Safer driving](ui-sf-safer-driving-plan.md) · [Survey lane exports](lidar-survey-lane-exports-plan.md) ·
  [Street Painter](https://github.com/banshee-data/velocity.report/pull/1458) ·
  [Survey review](../ui/december-survey-scene-review.md)

## iPad launch modes

| Mode                             | Proposed use                                                                                                                  | What to verify                                                                                                                                                                          |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Safari tab with CSS edge-to-edge | Flight baseline. Fit the canvas and controls to the available viewport and safe areas while Safari owns the toolbar.          | Cold start from a bookmark and independent analogue inputs with the toolbar visible and collapsed.                                                                                      |
| Safari tab with DOM fullscreen   | Optional player action using `requestFullscreen()` where supported.                                                           | Record the actual fullscreen state and compare input before entry, during fullscreen and after exit. Suppress the option for configurations that fail and keep the tab layout playable. |
| Add to Home Screen, standalone   | Launch the same game from its icon using the web app manifest's standalone display mode. Download and verify in that context. | Install, independently check cached data and personal bests, then relaunch and test the controller from the icon.                                                                       |
| Native wrapper                   | If the web options fail the decision gates, bundle the same game in `WKWebView` and use a Swift Game Controller bridge.       | Validate app-managed downloads, analogue values, neutral on disconnect or backgrounding, and parity with the browser from the same recorded input.                                      |

WebKit issue 311151 reports lost inputs at standard button indices 4–7 (L1, R1, L2, R2) in
DOM fullscreen on iPad. Treat the report as a targeted regression test. Home Screen
standalone has its own test row. WebKit documents separate Home Screen website data, so
perform a fresh download from the icon and verify it there. WebKit's best-effort storage
can be evicted, and a persistence request can be declined.
[W3C Gamepad](https://www.w3.org/TR/gamepad/#remapping) ·
[WebKit issue 311151](https://bugs.webkit.org/show_bug.cgi?id=311151) ·
[WebKit Home Screen apps](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) ·
[WebKit Home Screen storage](https://webkit.org/blog/14787/webkit-features-in-safari-17-2/#web-apps) ·
[WebKit storage policy](https://webkit.org/blog/14403/updates-to-storage-policy/)

## Install and verify a playable release

1. **Publish the first-party pack.** Prototype one Richmond circuit with its required
   road, collision and scenery tiles on the existing HTTPS origin. Include tile dependencies
   needed at boundaries, gates and recovery points, plus the game shell and local modules.
   Retain **Download all tiles** for existing SF play. Build a tiny second-city fixture to
   test identifiers and independent updates. Admit a real city once Gerardus and survey
   coverage can support a reviewed drivable course, with an explicit coordinate frame, bounds,
   source revisions and licensing. Keep raw captures, credentials, live scene endpoints
   and optional traffic clips outside the required set. Allowlist distributable assets.
   Keep Google 3D imagery tiles, their textures and tilesets out of the service worker,
   app bundle, downloadable packs and exported images. Use first-party vectors in the
   offline view and its result card. [Survey imagery boundary](../ui/google-3d-scenery.md#visual-and-data-boundaries) ·
   [Google Maps Tile API policies](https://developers.google.com/maps/documentation/tile/policies)
2. **Pin the complete install.** Add an immutable pack manifest over the current revisioned
   cache naming and tile checksums. Pin city and map revision, coordinate frame, required
   asset paths and hashes, download size, shell build, and circuit, rules and vehicle
   release. Use the existing course identity. Resolve compatible archived assets by
   exact release and hash. Reuse identical decoded road payloads according to the existing
   checksum rule. An older deep link should launch its exact installed release, or give
   the requested release and explain how to download it. Keep an active lap on its
   original shell, rules and pack until it ends.
3. **Stage and verify.** Extend the existing service worker download. Check quota where
   supported, show the transfer size, fully consume and verify required files, then read back
   the required shell and pack through the local serving path before marking them ready.
   Activate a complete compatible pair after old clients have closed or reloaded together.
   A failed transfer, checksum or write keeps the prior complete pair usable. Retain the
   previous complete install while updating and reclaim unreferenced caches after confirming
   no active clients or pinned installs need them.
4. **Make readiness specific to the launch context.** Show the city, release, required
   coverage and last successful verification. Show an intact installed release as playable
   when an update is pending. Recheck required local resources on launch and expose a repair
   path for missing or evicted files. Full origin eviction can remove the cached shell as
   well. In that case Safari may show its own offline error until the player reconnects and
   downloads again. Request persistent storage when offered and verify readiness by
   cold-launching the intended entry point in airplane mode.
   [WebKit service workers](https://webkit.org/blog/8090/workers-at-your-service/) ·
   [WebKit storage and eviction](https://webkit.org/blog/14403/updates-to-storage-policy/)

## Finish and export offline

Reuse the circuit plan's finish card and **Copy result** fields. Save a personal best
under the city and the release's
circuit, map, rules and vehicle identity. Save an improved time after a completed valid lap
and keep it through a cold relaunch. Preserve existing emoji and district records and use
the separate practice rules for safety results.

Keep the canonical course QR as a replay link. A second offline device can open its course
if it already has the matching release. Add a locally generated PNG result export, with a
plain-data QR or a readable text result containing time, car, circuit, city and release.
Exercise QR readability with both devices offline and distinct local storage. Save to
**On My iPad** and open the export after closing the game. Measure QR size and scanning
again with the result payload. The result is a self-reported record, consistent with the
serverless circuit plan.

## Conditional native prototype

Bundle the same static browser build and a verified starter course in `WKWebView` so a
fresh installation can play the starter course on its first offline launch. Use app-managed
durable storage for additional verified packs, staged updates and local scores. Reuse the
manifest and compatibility rules, with a native file-backed transport through the existing
game loader. Test modules, worker-dependent features and rendering in the chosen local
asset-loading scheme. Deliver game executable updates with the app build and keep
downloadable city packs data-only.

Use `GCExtendedGamepad` for the independent triggers and left stick. Deliver one normalised
state per render frame into the game's existing input path. Select one controller source at a
time, neutralise its held inputs on focus loss or disconnect, and use the landed circuit rules
to decide recovery or invalidation. Keep the 120 Hz physics and map code shared, and test
native Files export. A full Swift rewrite carries a second renderer, physics and routing
integration, and its own regression burden. Revisit that scope only if a measured limitation
survives the wrapper. Evaluate the native offline and controller features against Apple's
minimum functionality criteria before any distribution decision.
[Apple Game Controller](https://developer.apple.com/documentation/gamecontroller/gcextendedgamepad) ·
[Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/#minimum-functionality)

Use the current iOS product identities. `report.velocity` is reserved for Perception and
was used by older capture archives. p-Capture uses `report.velocity.pcapture`. A future game
target needs its own bundle, storage and release decision. Consume published survey outputs
through the existing export boundary and keep the game independently installable.
[iOS capture and perception](../ui/ios-capture-and-perception.md#app-identities-and-distribution)

## Physical iPad acceptance

Run the Safari and standalone rows on the oldest candidate iPadOS/device and a current
iPad/iPadOS combination, with Bluetooth Xbox and DualSense pads. Run DOM fullscreen where the
API actually enters it. Repeat the baseline controller check in iPad Chrome for the
circuit plan's compatibility matrix. Add the wrapper if warranted. Record device, OS and browser
builds, controller firmware, launch mode, pack size, free space, game and map revisions,
and elapsed times for download and cold start. Keep Chromium's repeatable upgrade checks
as a regression baseline. The physical iPad evidence so far is the #1466 diagnostic above.

| Check                             | Procedure and pass condition                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Independent input and fallback    | Pair, focus, press a button and log the mapping. Sweep LT and RT independently, hold both at different fractional levels while steering, and test L1 and R1. Record raw and applied values, verify left-positive steering, brake priority, coasting on release, and touch and keyboard fallback. In DOM fullscreen compare before entry, during and after exit.                                                           |
| Focus, disconnect and layout      | Complete a manual lap. In separate attempts test sleep, backgrounding, orientation change, disconnect with pedals held and reconnect. Inputs clear immediately, and driving requires a neutral sample on return. The race follows its pinned recovery or invalidation policy.                                                                                                                                             |
| Flight cold launch                | Verify the download in each intended launch context. Force-quit, turn on airplane mode, confirm Wi-Fi and cellular are off, enable Bluetooth, then open from a bookmark or icon. Repeat after reboot. Complete a lap, relaunch to inspect the best, and open its saved PNG and scan its result QR on a second offline device.                                                                                             |
| Updates, interruption and storage | Start from a verified earlier pack and leave a running tab open. Interrupt the download, force a quota or write failure, test a hash mismatch and try a complete update. The old client retains its coherent release and the new complete pair works after activation. Remove one required asset, then explicitly clear site data in a disposable profile. Readiness is lost and reconnection restores the download path. |
| Second city and archived release  | Install SF and the synthetic second city. Switch offline, update just one city and reopen an older course. Verify independent installs and scores, correct archived release resolution, and a clear message for an archive that was never downloaded.                                                                                                                                                                     |
| Wrapper parity, if built          | Replay the same tick-indexed input on the same shell and pack in Safari and the wrapper. Compare motion, contact, gate order and finish time against the pinned build's regression criteria, and measure input-to-render latency and cold launch time. Apply the circuit plan's exact replay checks to the shared build.                                                                                                  |

## Sequence and investment gates

1. **Browser flight slice, 3–5 engineering days.** Use the existing offline download,
   #1466 diagnostic and the circuit release once available. Qualify one course, one
   synthetic second pack, a local best and an offline export. Record the iPad matrix.
2. **Wrapper comparison, 3–5 additional days if justified.** Consider it when supported
   controllers or cold launches fail repeatedly in both the Safari baseline and standalone,
   or when Gerardus and survey coverage yield a second reviewed city and browser install
   recovery is materially worse. Require the wrapper to close the reproduced failure or
   demonstrate an offline install benefit, such as a first-launch starter lap without a prior
   visit, or reliable retention and faster repair across the same update tests.
3. **Release hardening, 2–4 engineering weeks for the chosen approach.** Recheck across
   supported devices, upgrades and archived courses. These are planning estimates and assume
   reusable game assets and offline-compatible dependencies. Broader content production,
   shared-core adoption and a native rewrite need separate estimates.
