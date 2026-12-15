# Race This Circuit

## Release 2

The bare SF game opens the Richmond circuit. Use **Modes → Race This Circuit**
to choose adjacent intersections and a car. The mode selector still opens
free drive, self-driving and driving school. Race landmarks use yellow road
guides, concrete on the corners and unused arms of turns, and passable cones
at straight-through junctions. Crossing the course corridor turns the progress
indicator red and invalidates the attempt. The minimap shows the current leg,
completed legs, and the car's position. Emoji pickups appear in free drive.

Use the left face button (standard gamepad button 2, Xbox X or PlayStation
Square) to cycle the view. The top face button restarts the attempt. The default
rules-2 link is `/sf/#c=12h.abef.0000`. Existing rules-1 links keep their timing
and vehicle behaviour and use the course guides without solid barriers.
An automated Hatch lap completed all four legs in 90.608 simulation seconds
and opened the rules-2 finish card. Chromium suppressed WebGL draws for that
run while executing the real tile, movement and collision paths.

### Recover or update an offline install

Open [Update the offline SF game](https://velocity.report/sf-update/) online in
the same Safari context that downloaded the tiles. Close other open SF game
tabs so the verified shell can activate, then reopen the game. The updater
keeps downloaded tiles and saved progress. An interrupted map migration keeps
the previous install. The update page is available outside the old service
worker's scope, including when a cached game page cannot start.

The former shell cache omitted a dependency of the driving entry point. In
Chromium, the replacement installed over the previous shell with saved
Richmond tiles, retained the cached tiles and a local storage marker, and drove
the default race from a fresh offline tab with the HTTP cache disabled.
Physical Safari upgrade, camera button and race checks remain open.

## Release 1 pilot

Open Modes → Race This Circuit on the SF page. Undo stops to edit the initial loop.
Choose adjacent intersections in order and read the final return leg before starting.
The six identifiers cover Lake and California at 10th through 12th avenues. Seven
active two-way DataSF centrelines were selected by intersection node CNN, with one
directed edge per permitted traversal. Release 1 offers direct segments only.
A missing directed connection cannot be saved. A crossing without a shared node is
disconnected. A playable fragment is `#c=11h.abef.0000`.
The map manifest SHA-256 is recorded in the immutable release dictionary. A changed
manifest, unknown rules version or unsupported leg fails to load.

## Physics and verification

At base caa4b62dc2e64b50ee936a5b78a371aaca729594 the hatch implements a 1,280 kg
bicycle model with 350 hp, 420 Nm, an idealised 8:1 ratio and 88% efficiency.
A frozen 120 Hz test covers launch, steer and braking before the circuit changes.
The two additional vehicles use game fits. Electric has 2,241 kg including driver,
2.96 m wheelbase, combined AWD thrust capped at 24.5 kN and 710 kW wheel power.
Its motor envelope includes the effect of reduction. Formula has 803 kg, a
3.6 m fitted wheelbase, eight illustrative ratios, a 590 kW ICE shaft cap,
120 kW hybrid boost, a 4 MJ budget and brake energy recovery. The Formula
traction limit approximates rear drive. Grip, drag, gearing, downforce and energy
management are estimated, with no axle-specific load transfer or tyre temperature model.

| Level-pavement test at 120 Hz                                 |  Hatch | Electric | Formula |
| ------------------------------------------------------------- | -----: | -------: | ------: |
| Standing 0–60 mph, no rollout (s)                             |  4.342 |    2.500 |   1.950 |
| Standing quarter-mile (s)                                     | 12.308 |    9.625 |   7.942 |
| Full braking from 60 mph (m)                                  |  29.34 |    31.33 |   18.15 |
| Lateral acceleration after 1 s full steer from 20 m/s (m/s²)  |   7.50 |    10.30 |   17.91 |
| Fixed-input replay on the same level four-stop course (ticks) |   7138 |     7001 |    6934 |

The lap test records a bounded-speed steering controller's inputs and replays them
through each physics model. The reported ticks apply to the level fixture. City
terrain, collisions and browser scheduling require separate verification. The
2021 Car and Driver electric sedan comparison used different tyres and rollout. Its 2.1 s to 60 mph and 9.4 s
quarter-mile are comparison points, without a stock-car calibration claim.
Car and Driver road-test report a38423992 records those measurements.

At the production origin the longest release-1 URL is 47 ASCII bytes. The largest
test course was `#c=11e.abcdef.000000`. The card encoded the URL locally at level M,
33 modules square plus four white modules per side, five pixels per module (205 px).
A Chromium screenshot of the result component was resized to 55% and encoded at
JPEG quality 55. jsQR recovered the exact URL from the 190 × 230 image. The test
advanced synthetic gate positions to exercise the result path. Real iPhone 13 and
iPad camera scanning and a complete manual browser lap remain unverified.

## Browser and rolling tests

Opening the built SF page, choosing the editor from Modes and starting the
default course produced `/sf/#c=11h.abef.0000`. Chromium reported grounded
city contact, heading −3.0883 radians along the first leg, and keyboard input
moved the Hatch at 4.077 m/s. A separate controller completed the four-stop
city course in 99.383 simulation seconds through keyboard events. For that
run Chromium suppressed WebGL draw calls. The game loaded the actual tiles,
ran its normal contact and collision logic, and opened the finish card.
This verifies the full timing path with automated input. It does not provide
a visual review of a human-driven lap.

The maximum-URL JPEG decoded to the original six-stop Electric link. Opening
the decoded URL in Chromium with the production origin mapped to the local
build restored the Electric, all six legs, grounded contact and the return
along 10th Avenue. No public deployment was used.

Rolling 20–40 m/s took 466 Hatch, 250 Electric and 153 Formula ticks at 120 Hz.
A 90-second full-throttle Formula run exhausted the simulated boost energy.
One subsequent second of full braking recovered 90 kJ. The comparison uses
fixed simulation steps on level pavement.

## Controller support

David physically verified the standard Gamepad API mapping in windowed Safari
on an iPad with an Xbox Wireless Controller (reported as Xbox Wireless Controller
Extended Gamepad). In the merged diagnostic at `/sf/tech-demo/`, Safari reported
`mapping === "standard"`. LT, RT and left-stick X each reached 1.0. The screenshot
captured LT 0.76, RT 0.24 and left-stick X −0.46 at the same time.
[Physical test report in PR #1466](https://github.com/banshee-data/velocity.report/pull/1466#issuecomment-7719536407).

The circuit reads brake from `buttons[6].value`, throttle from
`buttons[7].value` and left-positive steering from `-axes[0]`. It polls once per
driving animation frame and shares the sample across that frame's 120 Hz physics
steps. Brake-first arbitration suppresses propulsion while retaining the
fractional brake demand. Releasing RT while moving lets the car coast. The
automatic brake holds a stationary car while its pedals are idle. Keyboard and
touch remain available. A held controller input must return to neutral after
blur or disconnect before it can drive again. Press the top face button
(`buttons[3]`, Xbox Y or PlayStation Triangle) or **R** in the driving view to
restart at the first waypoint. A button press restarts once, including during a
crash replay or from the finish card.

A Chromium run of the built circuit injected Gamepad API samples. The Hatch
accelerated at fractional RT, coasted on release and stopped with both triggers
held. The run observed no duplicate polls in 383 sampled frames and exercised
synthetic blur and disconnect events. DOM fullscreen, other controller and
browser combinations, a physical controller lap in the race build, and
physical blur and disconnect tests are pending.

## Later desktop Formula setup

Keep the versioned default and waypoint link unchanged. Add a separate labelled
practice setup with reset-to-default and bounded hybrid deployment and aero controls
after modelling their effects. Brake bias requires axle-level braking. Ride height
requires an aero or contact response. Any comparable custom time must include its
versioned setup. Controller response belongs to input settings.

## Sources

[DataSF streets, active and retired](https://data.sf.gov/d/3psu-pn9h), retrieved
14 December 2026. Jurisdictional centreline topology supplies nodes and directions.
The licensed QR module is Kazuhiko Arase's qrcode-generator 2.0.4.
