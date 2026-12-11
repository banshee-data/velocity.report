# Visualiser documentation

Architecture, API contracts, and feature specifications for
VelocityVisualiser, the macOS 3D point cloud viewer for LiDAR data.

## Architecture & design

| Document                                                                           | Content                                                                  |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| [architecture.md](architecture.md)                                                 | System design, Track A/B split                                           |
| [api-contracts.md](api-contracts.md)                                               | gRPC/protobuf `FrameBundle` wire format                                  |
| [implementation.md](implementation.md)                                             | Milestone checklist (M0–M8)                                              |
| [menu-layout.md](menu-layout.md)                                                   | macOS menu bar and keyboard shortcuts                                    |
| [following-audit-workflow.md](following-audit-workflow.md)                         | Source-bound operator review records for following and experimental DRAC |
| [mesh-and-following-readiness-2026-11.md](mesh-and-following-readiness-2026-11.md) | Mesh failures, annotation fixes and five-site source-matched preparation |
| [workspace-ux-audit.md](workspace-ux-audit.md)                                     | UI flow audit, building-layer checks and redesign questions              |

The [run comparison plan](../../plans/lidar-visualiser-run-comparison-plan.md) proposes linked
trail, input and output diffs in the main visualiser with a separate evidence browser.

## Feature specifications

| Document                                                                   | Content                             |
| -------------------------------------------------------------------------- | ----------------------------------- |
| [camera-pane.md](camera-pane.md)                                           | Camera pane: orbit, fly, viewpoints |
| [gerardus-alignment.md](gerardus-alignment.md)                             | Gerardus alignment, street painter  |
| [light-mode.md](light-mode.md)                                             | Light/dark appearance tokens        |
| [performance-and-timeline-metrics.md](performance-and-timeline-metrics.md) | Scene health timeline               |
| [physics-checks.md](physics-checks.md)                                     | Violation types and thresholds      |
| [priority-review-queue.md](priority-review-queue.md)                       | Track review queue                  |
| [proto-contract.md](proto-contract.md)                                     | Track field serialisation contract  |
| [qc-dashboard-and-audit.md](qc-dashboard-and-audit.md)                     | QC dashboard and audit export       |
| [qc-enhancements-overview.md](qc-enhancements-overview.md)                 | Shared QC table architecture        |
| [road-surface-review.md](road-surface-review.md)                           | Road surface preview, driving view  |
| [run-list-labelling-rollup.md](run-list-labelling-rollup.md)               | Run list labelling rollup icons     |
| [server-settings.md](server-settings.md)                                   | Settings ▸ Servers, status, retry   |
| [split-merge-repair.md](split-merge-repair.md)                             | Track split/merge repair workbench  |
| [track-event-timeline.md](track-event-timeline.md)                         | Track event timeline bar            |
| [track-quality-scoring.md](track-quality-scoring.md)                       | Quality score weights and grades    |
| [trails-and-uncertainty.md](trails-and-uncertainty.md)                     | Ghost trails and uncertainty cones  |
