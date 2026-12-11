# Offline tracking with sensor motion

`velocity lidar motion-track` takes a timed motion export and its Gerardus trajectory into the existing DBSCAN and centre tracker. It emits world-frame tracks for review against independently labelled passages.

## Run the replay

First use [the route export workflow](route-slam-first-exports-2026-11.md) and [Gerardus route odometry](https://github.com/banshee-data/gerardus/blob/main/docs/plans/ROUTE-BRIDGE.md). Use the azimuth-clock motion export from the same run that produced the trajectory. Keep the LAS files, `frames.csv`, and `run.json` together.

Supply a JSON reference with `schema` set to `velocity.report/motion-track-reference/v1`, `frame` set to the trajectory frame, and `trajectory_sha256` set to the hash of that exact trajectory file. Each element of `scans` contains the sensor's `origin_m` and its settled, reviewed `points_m` in that frame. Both fields use XYZ vectors in metres. Retain only returns from stationary surfaces and build the reference separately from the passages being scored. A replacement trajectory needs a reference checked in its frame and bound to its hash.

```sh
make build-velocity TYPST_EMBED=0
./velocity lidar motion-track \
  --motion-export MOTION_DIR --trajectory ODOMETRY_JSON \
  --reference STATIC_REFERENCE_JSON --config config/tuning.defaults.json \
  --out REVIEW_NDJSON
```

The output starts with the build, tuning and input digests. Each subsequent row identifies the rotation and its session time. Track IDs are local to this replay. `gap` records an unsupported rotation and `gap_before_s` flags unrecorded capture time before a retained rotation. Review `reference_returns` against `returns` for the spatial coverage. A region without prior free-space evidence yields no observation about traffic there.

## Measurement gates

- The trajectory and LAS point export must agree on the epoch and the digests of `run.json` and `frames.csv`. Each pose must refer to its original rotation. The reader verifies point files and reconciles point counts with their rotation records.
- A rotation needs a complete spin, a valid azimuth-clock fit and qualified poses bracketing all its returns. Interpolation refuses skipped pose samples and intervals over 1.5 ordinary rotations. Pose samples need an inlier share of at least 0.20, a fit residual at most 0.10 m and stated position standard deviation at most 0.075 m. These are screening limits for review. They do not establish absolute field accuracy.
- Each return is transformed at its own acquisition time. The world-frame foreground stage uses free space observed along the settled reference rays, with a 0.25 m voxel grid and a one-voxel guard around mapped surfaces. Only supported foreground reaches clustering. The centre tracker adds the largest bracketing position variance to its measurement noise. Orientation and clock bias still need independent field assessment.
- The replay emits confirmed observed states. Unsupported rotations advance the estimator without a measurement. The command operates on local files and its output is marked `review_only`.

## Validation

The labelled test uses two independently specified constant-speed passages at 4 and 3 m/s. The simulated rig translates and rotates during each sweep, with an additional abrupt pose change. The test exercises LAS input, per-return deskew, foreground selection, clustering and track matching. Both IDs stayed continuous over all 79 scored rotations. The largest position error was 0.232 m and the largest speed error was 0.035 m/s. The negative control withheld a failed-clock rotation and its unbracketed neighbours. A different source clock was refused.

The real-capture check used the original Scott evidence cut and the previously reviewed settled pre-bump grid. The motion export used full rotation and azimuth rates over 49 s from capture offset 297 s, with returns limited to 75 m. The offline replay allowed 251 of 490 rotations to reach tracking. It withheld 54 for failed clock fits and 185 for pose quality or missing brackets. Within the declared hold, 38 of 115 rotations passed. This count uses the output timestamps from 1.5 s before the `2026-12-08T01:57:49.226558330Z` anchor, inclusive, to 10 s after it, exclusive. All withheld rotations carried zero observed tracks in the output.

The Scott survey stays within its reviewed pre-bump window. The field check establishes that the runner detects unsupported data on the real capture. Demonstrating identities and speed through the bump requires qualified timing and independently labelled passages spanning the disturbance.

- Scott evidence PCAP SHA-256 `dd5eb90c12f418280d65be961861cc98b983fc7473c40cf1f9e121054fc66f93`.
- Motion manifest SHA-256 `88a661b9b8e93cf0882c7386a53ec4f5e0fa8bc8e5d16e050aa2cae65ddebb9b` and frame clock `0f0c8a6b179b433590cc7022cf1b07e0d41078212a40141f7539a8d99a684196`.
- Gerardus 0.2.0 local odometry SHA-256 `1b961a3287e63693de79e6c14b42b51dd650d199cbe736476df8896a7e925738`.
- Reference used 66,212 returns within 75 m from the saved grid at `1796695060225864330` ns with the closest stable odometry pose. Reference SHA-256 `5dead232eb9174239a1a87920d182547f5d41719f7bd61d8e18496e50e4b44d2`.
- Effective default tuning SHA-256 `0cf5a46d7b9f2e1df2830ce7d1028ecb2e6bb0b9667b799b912f6768d2175164`.
