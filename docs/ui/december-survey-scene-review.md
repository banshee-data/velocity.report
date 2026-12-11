# December survey scene review

Three December 7 roadside recordings were reopened in VelocityVisualiser on Hydra. The scene assets use the completed replays and the travel lanes reviewed against their saved Gerardus poses.

## Registration and lane review

| Survey                | Completed replay suffix | Gerardus pose reopened in Visualiser                | +Y bearing | Ground p95 / façade p75 | Reviewed export lanes                                                      |
| --------------------- | ----------------------- | --------------------------------------------------- | ---------: | ----------------------: | -------------------------------------------------------------------------- |
| Polk at Jackson       | `cff5fe48`              | `gms:01M9HB2GCTYN2MW2FRFJ2DTG9P`, registered        |    176.77° |         0.185 / 0.078 m | Polk northbound and southbound, two Jackson westbound                      |
| California at Steiner | `81ec1d0b`              | `gms:01M9HB92B5DASFQ3HY2WND0QR5`, registered        |    265.48° |         0.114 / 0.103 m | Two California eastbound, two westbound, Steiner northbound and southbound |
| Scott at Clay         | `48706b54`              | `gms:01M9HBR7PTWF80WHKJEA93T6Y9`, manually accepted |    355.87° |           0.09 / 0.08 m | Scott northbound and southbound                                            |

The Polk and California fits agreed between the 3DEP-only and DataSF-assisted reference models. Scott's local ICP converged from multiple starts and agreed with the visible façade, roadway and kerbs, with 81% inliers. The automated Scott search reached the same fit but only 7 of 20 seeds agreed. The pose was accepted after manual review for the stable epoch. Each exported background independently scored higher at its saved pose than after moving it 2 m or turning it 5° against the wall and kerb samples.

The marks were saved and reloaded in the native street editor. Observed vehicle centres from the same replays and the independent static geometry establish the supported portions. Each centreline has two vertices. Widths are nominal. Turn fans, driver deviations and coasting were excluded from the lane evidence. The public vectors omit the automatically assigned statutory speed tags. Southbound Steiner is named from the reviewed centreline and reference geometry, which place it on Steiner.

- **Polk.** All four marks had a heading-matched observed centre cell within 1 m at every metre sampled across the full field. The shorter Jackson lane had sparse second-half support, so its directional attribution window ends after the first half. The overlay retains the straight geometry supported by the first half and the street reference.
- **California.** Both eastbound centrelines show continuous support on the west approach within the drawn extents. The Steiner northbound mark was shortened after the south end failed the centre check. Static returns fall within 2 m of the mapped outbound stop 16486 in both checked settled grids, with 48 and 40 returns respectively. The later grid's returns are at road height. The stop marker could not be identified independently. [SFMTA outbound Route 1](https://www.sfmta.com/routes/1-california) and [stop 16486](https://www.sfmta.com/stops/steiner-st-california-st-16486).
- **Scott.** The two Scott through lanes are supported by the stable field and kerb geometry. The Clay approaches showed intermittent, turning and sparse support and were left out.

## Scott replay scope

The source is the completed `48706b54` replay. Its VRLOG header SHA-256 is `39d766cb70417888f4a732dec8ac4cc1bb881d7caded2537364365995939586c` and its seek index SHA-256 is `2f7bdde6a5b9bf4db1494c45d9b14d5e8a91016eb9803b76c32c023407fe07b7`. The [sensor-motion review](../plans/lidar-sensor-motion-scene-clutter-plan.md) places the first unstable interval about 1.5 s before the anchor at 01:57:49.226558330 UTC on December 8. The export uses an exclusive cutoff five seconds before that anchor, at `1796695064226558330` ns.

1. Read complete rotations from the seek index in acquisition order and check the timestamps in the frame payload and track set. Keep rotations strictly before the cutoff and skip the first 400 settling rotations. The scene starts at `1796693870120191330` ns. Its last retained rotation is timestamped `1796695064225856330` ns, 100.119 ms before the next native rotation.
2. Retain background index `12340` from the original seek index. Its time is `1796695060225864330` ns and it contains 68,258 settled points. The first original snapshot belongs to the disturbed tail, so omit it and all other snapshots from the scoped replay.
3. Exclude tracks active on either retained boundary, tracks appearing on the next rotation and tracks whose recorded lifetime crosses the retained bounds. Retain observed, non-deleted samples. Recompute the running speed maximum from retained samples. Discard stored trails and the full-run filter record. The web viewer builds its trails from the exported frames.
4. Run the normal `velocity scene export` tracks and background exports on that subset. The manifest contains one part. Validate the frame indexes and rebuild the count and speed summaries against those same frames. Bind each lane window to the scoped recording fingerprint and part start.

The resulting 11,939 rotations contain 64,932 observed samples from 779 tracks. Sixteen track IDs were excluded at the window boundaries. The scoped replay fingerprint is `fe0bcf10c938727ca055a09efcadb910e3c2a91e1150649b0e1fb6b007cd5f02`, and the length-framed payload SHA-256 is `4740ed483a4618b1a68186605fd29b1a5f56f13f262d10e0ae27bfb21e1f424c`. The revised lane field contains 238 confirmed tracks. Both Scott lane centrelines had a heading-matched observed centre cell within 1 m at all 51 points sampled along each line.

The disturbed interval, pickup, unsupported recovery and tail are outside the export and its metrics. The replay ends approximately 3.5 s before the earliest instability identified in the pose-step review.
