# velocity.report

**Measure velocity, not identity**

<div align="center">

[![CI](https://github.com/banshee-data/velocity.report/actions/workflows/go-ci.yml/badge.svg?branch=main)](https://github.com/banshee-data/velocity.report/actions/workflows/go-ci.yml)
[![Coverage](https://img.shields.io/codecov/c/github/banshee-data/velocity.report?label=coverage)](https://codecov.io/gh/banshee-data/velocity.report)
[![License](https://img.shields.io/github/license/banshee-data/velocity.report)](LICENSE)
[![Last commit](https://img.shields.io/github/last-commit/banshee-data/velocity.report)](https://github.com/banshee-data/velocity.report/commits/main)
[![Privacy](https://img.shields.io/badge/privacy-no%20PII%20by%20design-brightgreen)](TENETS.md)
[![Discord](https://img.shields.io/discord/1387513267496419359?logo=discord&label=discord)](https://discord.gg/XXh6jXVFkt)
[![Release](https://img.shields.io/github/v/release/banshee-data/velocity.report?label=release)](https://github.com/banshee-data/velocity.report/releases/latest)
[![Sample report](https://img.shields.io/badge/sample-PDF%20report-blue)](https://banshee-data.com/velocity.reports/2026-01-19_velocity.report_Clarendon-Avenue-San-Francisco.pdf)

</div>

velocity.report measures what traffic does on a street, so the people who live there can make
their case with evidence rather than being asked to bring louder anecdotes. Radar and LiDAR
measure speed and movement: no cameras, no licence plates, and no person is identified, tracked,
or recorded. The data belongs to the community that collected it.

<div align="center">

[![Setup your radar](https://img.shields.io/badge/HOWTO-Setup_your_radar_%E2%86%92-0077cc?style=for-the-badge)](https://velocity.report/guides/setup)

</div>

- 📊 PDF reports: speed distributions, percentile statistics, before-and-after comparisons
- 🔒 Privacy by architecture: the hardware cannot collect what the design never asked for
- 📡 Radar speed measurement and LiDAR object tracking (working toward [sensor fusion](docs/plans/lidar-l7-scene-plan.md), combining both sensors)
- 🏠 Runs locally in your neighbourhood, offline-first; optional map/prior
  downloads are explicit opt-in
- 🔒 Open source and auditable, because trust should be verifiable

The [experiment harness](docs/platform/operations/experiment-harness.md) runs approved
mechanical experiment steps on arrow-worker, recovers interrupted work, and publishes
bounded run notes when connected. It can continue from checked-in inputs offline.

```
                                ░░░░░░                                  ░░░░░░
   ░░░░░    ░░░░░░░░░░░    ░░░░░ :::. ░░░░░░░░░░    ░░░░░░░░░░░    ░░░░░ :::.
  ░▒▒▒▒▒░░░░▒▒▒▒▒▒▒▒▒▒▒░░░░▒▒▒▒▒ .:.  ▒▒▒▒▒▒▒▒▒▒░░░░▒▒▒▒▒▒▒▒▒▒▒░░░░▒▒▒▒▒ .:.
░░▒▓▓▓▓▓▒▒▒▒▓▓▓▓▓▓▓▓▓▓▓▒▒▒▒ .::.::: : ▓▓▓▓▓▓▓▓▓▓▒▒▒▒▓▓▓▓▓▓▓▓▓▓▓▒▒▒▒ .::.:.: :
▒▒▓.  . ▓▓▓▓████ ... . ▓▓▓▓ :....:::::. ▓▓▓.  . ▓▓▓▓████ ... . ▓▓▓▓ :.::..::::
▓▓█ ..::████████ :.::: ████ :: :  : . ::▓▓▓ ..::████████ :.::: ████ :: :: : ::
:.: : ::████:.:: : ::: ████ .: : .  ... :.: ::::████:.:: : ::: ████ .::: .:::.
.::  .  .   ::.:    .  .          .     .::  .  .   ::.: ::::  .          .
    .     .       .
                         ▄▀▀▀▀▀▀▄
                       ▄▄█▄▄▄  ▄▄▌
                         ▌▐▀▀▀█  ▌
▀▀▀▀▀▀█████▀▀▀▀▀▀▀▀▀█▀▀█▀▐▀  ▄▄▀▀█▀▀▀▀▀▀▀█▀▀██▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀
▄▄▄▀▀▀░░ ░ ░ ░▒▓▄▄▀ ▄▄▀▀ ▄▓▀▀▀  ░▐▌       ▀▀▄▄▀▀▄▄▓▒ ▒   ░ ░    ░  ░   ░  ░
 ░ ░░ ░ ░ ▒ ▄▄▀▀▄▄▀▀▄▄▄▄▓░   ░▄  ░█           ▀▀▄▄▀▀▄▄  ▒ ░   ░   ░   ░ ░    ░
  ░  ░ ▒▄▄▀▀▄▄▀▀   ▀▄▀█░ ▄▄▀█▀░░ ░█               ▀▀▄▄▀▀▄▄   ▒ ░    ░      ░
░░ ▒▄▄▀▀▄▄▀▀       █▀▀▓▀▀▌  ▐▌░ ░░▒▌                  ▀▀▄▄▀▀▄▄   ░ ░   ░  ░  ░
▄▄▀▀▄▄▀▀           ▓  ▓  ▌  █▀▀▀▀▀▀█                      ▀▀▄▄▀▀▄▄  ▒░ ▒
▄▄▀▀               ▓▀▀▓▀▀▌ ▐▌░  ░  ▐▌                         ▀▀▄▄▀▀▄▄   ░ ▒
                   ▓__▓__▌ █░  █▄░ ▐▌                             ▀▀▄▄▀▀▄▄   ░
                   ▓  ▓  ▌ █░ ▐▌ █░ █                                 ▀▀▄▄▀▀▄▄
▄▄▄  ▄▄▄▄▄▄  ▄▄▄▄  ▓  ▓  ▌▒▒▒▒▒  ▒▒▒▒   ▄▄▄▄▄  ▄▄▄▄   ▄▄▄▄▄  ▄▄▄▄▄  ▄▄▄▄▄▄▄  ▄
█▀ ▄█████▀ ▄████▀  ▄████   ████   ████  ██████  ▀███▄  ▀████▄ ▀████▄ ▀██████▄
 ▄█████▀  ▄████▀  ▄████▀  ▄████   █████  ██████  ▀███▄  ▀████▄  █████▄ ▀██████
█████▀  ▄█████   ▄████▀   █████   █████   ██████   ████▄  █████  ▀█████▄ ▀████
████▀  ▄█████   ▄█████    ████▀   ▀████▄   ██████   ████▄  ▀████▄  ▀█████  ▀██
██▀  ▄█████▀   ▄█████    ▄████     █████    ██████   ▀████▄ ▀█████  ▀█████▄  ▀
▀   ▄█████▀   ▄█████▀    █████     ██████    ██████   ▀████▄  █████▄  ▀█████▄
```

## Warning ⚠️ alpha software 🚧

```
    ░██       ░██                                ░██                      ░██
    ░██       ░██                                                         ░██
    ░██  ░██  ░██  ░██████   ░██░████ ░████████  ░██░████████   ░████████ ░██
    ░██ ░████ ░██       ░██  ░███     ░██    ░██ ░██░██    ░██ ░██    ░██ ░██
    ░██░██ ░██░██  ░███████  ░██      ░██    ░██ ░██░██    ░██ ░██    ░██ ░██
    ░████   ░████ ░██   ░██  ░██      ░██    ░██ ░██░██    ░██ ░██   ░███
    ░███     ░███  ░█████░██ ░██      ░██    ░██ ░██░██    ░██  ░█████░██ ░██
                                                                      ░██
                                                                ░███████
```

> **This is alpha software.** It works. It is tested. It is not yet hardened.
> **No authentication, no access control**: an exposed instance will serve its data to anyone who
> asks and the PDF endpoint will fill up a hard drive if someone keeps clicking "Generate Report".
> Deploy on a private network or a dedicated VLAN with its own storage budget (or better yet,
> dedicated hardware like a Raspberry Pi).
> Do not point it at the open internet and hope for the best: hope is not a security architecture.
> See [BACKLOG.md](docs/BACKLOG.md) for current priorities.

## Why velocity.report?

Communities trying to make their streets safer face a familiar problem:
everyone has an opinion about how fast cars go, but nobody has evidence.
Council meetings run on anecdote. Speed surveys cost thousands and arrive months late.
Meanwhile, someone's child is still crossing that road while motorists zip by.

velocity.report exists to close the gap between _feeling unsafe_ and _proving it_.

A radar measures vehicle speeds.
The logged data stays on a local device in someone's house.
The reports are professional enough for a planning committee.

Evidence over opinion. Privacy over convenience. Community ownership over cloud dependency.

## Who it's for

- **Neighbourhood groups** measuring speed on their street, with evidence instead of guesswork
- **Community advocates** building a case for traffic calming, with data strong enough for a formal submission
- **Transport agencies and government departments** running street speed surveys (whether for planning, compliance, or understanding what a road redesign actually did to driver behaviour) without the cost or lead time of traditional survey contractors
- **Academics and researchers** studying street-level vehicle behaviour with raw LiDAR point clouds, multi-object tracking, and replayable datasets
- **Perception and robotics engineers** exploring a transparent LiDAR pipeline: DBSCAN clustering, Kalman-filtered tracking, and rule-based classification; all tuneable and documented from raw UDP frames to classified tracks
- **Before-and-after studies** showing whether traffic calming interventions actually work

## Privacy

The system is built to measure traffic speed and protect vulnerable road users.
That defines what we log, what we store, and what we report.

The software does not collect, store, or expose anything that identifies an individual
or a specific vehicle. No licence plates. No faces. No make or model.
Object classification tracks road user types: pedestrian, cyclist, car, bus.
Not people. Not plates.

The measurement data stays on a local device. Reports are generated locally.
Browser map requests, such as OpenStreetMap tile downloads or Overpass
lookups for map display, are optional operator actions and must be explicit, disableable, and
documented. They are not telemetry and must not send PII, vehicle data, or raw
sensor captures. LiDAR reference preparation, registration and snapping use
3DEP, city datasets and sensor observations; they do not fetch or fit against OSM geometry.
If personal data reaches a log, a response body, or an export, that is a bug,
[please report it.](https://github.com/banshee-data/velocity.report/issues)

See [TENETS.md](TENETS.md) for the full set of non-negotiable principles.

### In practice: Clarendon avenue school zone

Clarendon Avenue runs past an elementary school in San Francisco,
designated a high injury road for years.
Parents worried about vehicle speeds and whether the city's planned repaving would actually help.

When the city announced a quick-build to repave Clarendon,
the Banshee team ran a baseline speed survey in June 2025 and sent the results to the city
engineering team ahead of their October planning meeting. The city repaved in December 2025.
A second survey in January 2026 showed what parents feared: speeds had climbed, not fallen.
The repaving, funded to improve safety, had made the school run more dangerous.

The team [presented the findings at a San Francisco City Hall street safety hearing](https://www.youtube.com/watch?v=ZTJOI5gYZM4) in January 2026.
The [full PDF is available at banshee-data.com](https://banshee-data.com/velocity.reports/2026-01-19_velocity.report_Clarendon-Avenue-San-Francisco.pdf).

| Metric        | Period 1  | Period 2  | Change |
| ------------- | --------- | --------- | ------ |
| P50 speed     | 30.54 mph | 33.02 mph | +8.1%  |
| P85 speed     | 36.94 mph | 38.70 mph | +4.8%  |
| P98 speed     | 43.05 mph | 44.21 mph | +2.7%  |
| Max speed     | 53.52 mph | 53.82 mph | +0.6%  |
| Vehicle count | 3,460     | 2,455     |        |

<div align="center">
  <img src="public_html/src/images/stack.png" alt="PDF speed reports from the Clarendon Avenue school zone, showing speed distributions, site map, percentile statistics, and before-and-after comparisons" width="700">
  <br>
  <em>Clarendon Avenue school zone survey: speed distributions, percentile statistics, and period-over-period comparison</em>
</div>

## What's included

| Component            | What it does                                                                                                                                                                                                            |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Go server**        | Collects radar speed data and LiDAR point clouds, stores both in SQLite, serves the API -> [cmd/](cmd/), [internal/](internal/)                                                                                         |
| **PDF reports**      | Turns speed data into professional PDF reports with charts, statistics, and proper formatting. Go + Typst -> [internal/report/](internal/report/)                                                                       |
| **Web frontend**     | Data visualisation and interactive charts for recorded speed data. Svelte + TypeScript -> [web/](web/README.md)                                                                                                         |
| **macOS visualiser** | Native 3D LiDAR point cloud viewer with object tracking, replay, debug overlays, and point-cloud annotation for building reference datasets. macOS/Metal -> [tools/visualiser-macos/](tools/visualiser-macos/README.md) |
| **p-Capture**        | Record wired Pandar40P packets on iPhone and iPad, recover interrupted recordings, and inspect PCAP arrival rates. [p-Capture guide](tools/ipad-capture/README.md)                                                      |
| **SF driving game**  | Explore the measured city in `/sf/`, collect intersection emojis against the clock, and see recorded traffic and speed histograms near survey sites -> [driving game](docs/ui/sf-driving-view.md)                       |

In Captures, [review a motion segment](web/README.md#motion-review) alongside an offline map,
inspect possible stops and save a draft of the route's ends and intermediate positions.
The [angled replay](docs/lidar/operations/route-map-anchors-2026-12.md) uses these picks
as optional map constraints and checks the resulting route at withheld crossings.
The [station search](docs/lidar/operations/route-station-checks.md) compares moving scans
with placed Gerardus captures and keeps rejected locations off the map.
The [JFK and Sunset check](docs/lidar/operations/route-park-check.md) compares the
recorded turns with the park roads and shows how far the fit holds.
The [Sunset replay](docs/lidar/operations/route-sunset.md) adds timed crossings to
Captures and compares drift at withheld intersections before and after the park.
The [station coverage check](docs/lidar/operations/route-station-corridor.md) tests
the fitted route near Fulton and south of Ortega, with a separate wall comparison.
The [building outline comparison](docs/lidar/operations/route-outlines.md) covers all three
legs of the angled drive and shows where the extra anchors helped or hurt at 25 crossings.
The [road edge comparison](docs/lidar/operations/route-edges.md) tests mapped kerbs and
islands, then inferred boundaries through the park. Both trials increased the overall miss.
The web app includes a [SLAM route debugger](web/README.md#slam-route-debug) for reviewing
Gerardus trajectories, handovers and mapped wall coverage by height.
The [offline motion replay](docs/lidar/operations/offline-motion-tracking.md) uses those timed
poses to produce world-frame tracks for review.
The [IMU-free drive study](docs/lidar/operations/route-facade-passes-2026-12.md) compares
repeatable façade coverage at several grid sizes and includes the angled Pandar40P recording.
The [intersection follow-up](docs/lidar/operations/route-intersections-2026-12.md)
checks the parked intervals, street identities and motion estimates behind those measurements.
The [sensor clock review](docs/lidar/operations/route-sensor-clock.md) traces two apparent
breaks in the drive to the timing test and recovers 538 rotations.

## Quick start

Requires Go 1.26+, Node.js 22+, and pnpm 10+ for the web app and embedded repository docs builds.
See [CONTRIBUTING.md](CONTRIBUTING.md) for full prerequisites.

```sh
git clone git@github.com:banshee-data/velocity.report.git
cd velocity.report
make build-web
make build-radar-local
```

The build produces `velocity-report-local`. Start it without a connected sensor:

```sh
./velocity-report-local --disable-radar --listen :8080
```

The server creates a new SQLite database if one does not exist.
Open [localhost:8080](http://localhost:8080) to see the dashboard.
Use `--db-path` to point at an existing database elsewhere.

## Architecture

```
   ┌──────────────────┐     ┌──────────────────────────┐     ┌──────────────────┐
   │     Sensors      │────►│  velocity.report Server  │◄───►│ SQLite Database  │
   │ (Radar / LiDAR)  │     │        (Go)              │     │ (sensor_data.db) │
   └──────────────────┘     └──────────────────────────┘     └──────────────────┘
                                  │              │
                       HTTP :80   │              │ gRPC :50051
                                  │              │
                   ┌──────────────┴─┐            │
                   │                │            │
                   ▼                ▼            ▼
        ┌──────────────┐ ┌──────────────────┐ ┌─────────────────────┐
        │ Web Frontend │ │   PDF reports    │ │  VelocityVisualiser │
        │   (Svelte)   │ │  (Go + Typst)    │ │ (macOS/Metal, gRPC) │
        └──────────────┘ └──────────────────┘ └─────────────────────┘
```

The web frontend connects to the Go server over HTTP (port 80 on the Pi image, 8080 in local dev).
The macOS visualiser uses gRPC (:50051) for streaming point cloud data.
Its [following review workflow](docs/ui/visualiser/following-audit-workflow.md) keeps track labels,
source-bound distance/headway evidence and experimental DRAC audits separate from physical qualification.
For the full architecture see [ARCHITECTURE.md](ARCHITECTURE.md).
Sensor fusion plans live in [VISION.md](docs/VISION.md).

## Development & contributing

Every contribution needs three commands:

```sh
make format    # format Go, web, macOS, Markdown, and SQL
make lint      # check formatting, code quality, and repo hygiene
make test      # run all test suites
```

These are the core quality checks for local development and CI,
but pull requests may also run additional repository or documentation checks.

Check out [docs/plans](docs/plans/) and [BACKLOG.md](docs/BACKLOG.md) for any work that catches your eye.

See [CONTRIBUTING.md](CONTRIBUTING.md) for dev environment setup, coding standards,
and pull request workflow. [COMMANDS.md](COMMANDS.md) lists common Make workflows. Use
`make dev-public-html` for the public site and `make dev-docs-offline` for the repository docs preview.

Use the [decision-review workflow](docs/platform/operations/decision-review.md) to prepare open
project, schema, maths, and research questions, discuss them by voice, and carry confirmed
decisions through technical review and downstream updates in a PR.

**Codebase breakdown, hatched area denotes code not covered by tests**

<img alt="Lines of code by language, with test coverage shown as hatched uncovered regions" src="https://raw.githubusercontent.com/banshee-data/velocity.report/stats/loc-coverage.svg" width="440">

## Deployment

The Go server runs as a systemd service on Raspberry Pi.
See [public_html/src/guides/setup.md](public_html/src/guides/setup.md) for the complete setup guide.

## Vision: sensor fusion

The LiDAR pipeline already runs a full perception stack:
DBSCAN spatial clustering,
Kalman-filtered multi-object tracking with state and covariance estimation,
and rule-based classification across eight object types (car, truck, bus, pedestrian, cyclist,
motorcyclist, bird, and general dynamic). Radar provides independent Doppler-accurate speed.
Today, both run in parallel.

The [LiDAR tracker update index](docs/lidar/operations/tracker-update-index.md) links the
tracker's implementation history to default changes, experiments and replay evidence.

The [October near-edge campaign report](docs/lidar/operations/near-edge-campaign-2026-10.md)
records the completed geometry, duration, timing, and diagnostic comparisons. It recommends
retaining the production medoid tracker: the candidate breaches update cost at all 29 cases and
geometry at nine, while physical accuracy and Pi performance remain unverified.

The next stage fuses them into a single scene:
cross-sensor track handoff using Mahalanobis-distance gating,
Bayesian evidence accumulation for persistent geometry,
and canonical object refinement via streaming statistics.
A lorry clipping a corner at 35 mph tells a different story to a bicycle at the same speed;
radar captures the speed regardless, and fusion adds the geometry to tell the two apart.
Geometry kept about the physical structure around the road is measured spatial data at a stated
time, not a plan or survey: see
[geometry priors: data purpose](docs/geometry-priors-data-purpose.md).
Published 3D survey playback uses registered true vertical and one planar elliptical flight
above the hillside. Building context and ground extend to 180 metres where available, fading
from 150 to 170 metres. It keeps experimental street furniture
and markings out of the scene, and hides apparent tracks inside building footprints. LiDAR
background points start hidden; the [scene export guide](tools/s2-archive/README.md#street-geometry-from-gerardus)
explains the geometry and the limits of this presentation filter.

The full plan is in [docs/plans/lidar-l7-scene-plan.md](docs/plans/lidar-l7-scene-plan.md) and
[VISION.md](docs/VISION.md).

<div align="center">
  <img src="public_html/src/images/visualiser-demo.gif" alt="LiDAR point cloud visualiser showing real-time object tracking with bounding boxes and velocity vectors" width="700">
  <br>
  <em>LiDAR point cloud visualiser: real-time multi-object tracking with bounding boxes and velocity vectors</em>
</div>

### macOS LiDAR visualiser

Native Metal renderer for live and recorded LiDAR data,
with 96% bandwidth reduction through background caching and foreground-only streaming.
Requires macOS 15+ and a Mac with Metal support.

```sh
make dev-mac
```

Open the LiDAR Status page at
[localhost:8080/app/lidar/status](http://localhost:8080/app/lidar/status) to replay captured point
cloud data (.pcap files).
See [tools/visualiser-macos/README.md](tools/visualiser-macos/README.md) for controls and camera
navigation.
Signed GitHub release DMGs use Developer ID Application signing and Apple
notarisation; see the
[macOS signing guide](tools/visualiser-macos/BUILDING.md#signing-notarisation-and-distribution)
for the local and CI release setup.

## 🔑 key documents

- 📐 [TENETS.md](TENETS.md): the six tenets that guide the project: privacy, safety, evidence, local-first, simplicity, DRY
- 🔭 [VISION.md](docs/VISION.md): where this is going, and what it looks like when it gets there
- 🏗️ [ARCHITECTURE.md](ARCHITECTURE.md): how the parts fit together: sensors, server, database, frontend
- ✨ [MAGIC_NUMBERS.md](MAGIC_NUMBERS.md): canonical constants for ports, limits, and tuning defaults
- 🔢 [MATHS.md](data/maths/MATHS.md): the maths behind tracking, clustering, and classification, with no handwaving
- 🤝 [CONTRIBUTING.md](CONTRIBUTING.md): how to contribute without producing an exciting new class of bug
- 🧱 [COMMANDS.md](COMMANDS.md): every make target, in one place
- 🎨 [DESIGN.md](docs/ui/DESIGN.md): how the interface should look and why
- 🧭 [DECISIONS.md](docs/DECISIONS.md): why things are the way they are
- 📊 [COVERAGE.md](docs/COVERAGE.md): what is tested, what is not, and where the gaps live
- 🪵 [CHANGELOG.md](CHANGELOG.md): what changed and when
- 📓 [DEVLOG.md](docs/DEVLOG.md): engineering journal ([pending updates and workflow](docs/devlog-fragments/README.md))
- 📋 [BACKLOG.md](docs/BACKLOG.md): prioritised work queue
- 🌲 [MATRIX.md](data/structures/MATRIX.md): test and validation surface coverage
- ❓ [QUESTIONS.md](data/QUESTIONS.md): things we do not know yet
- 🛠️ [DEBUGGING.md](DEBUGGING.md): when things go wrong, start here
- 🤝 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md): how we treat each other

## Community

[![join-us-on-discord](https://github.com/user-attachments/assets/fa329256-aee7-4751-b3c4-d35bdf9287f5)](https://discord.gg/XXh6jXVFkt)

Join the Discord to discuss the project, get help, and help make streets safer.

## Licence

Apache License 2.0. See [LICENSE](LICENSE).

LiDAR evaluation windows are [clips](docs/lidar/operations/clip-management-implementation.md). The API uses
`/api/lidar/clips` and `clip_id`; ordered capture rows supply each clip’s paths.
