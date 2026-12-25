# Searching the angled drive for Gerardus stations

Can stationary scans locate the [angled drive](route-map-anchors-2026-12.md) well enough
to reserve whole intersections for drift checks? Two searches of all three continuous
legs found four leads. None survived the checks. **No automatic geographic anchor or
withheld error is available for the angled drive.** The review keeps the forward and
reverse paths in local metres. It can seek to each lead without putting a rejected
location on the map.

## Station evidence

The earlier [intersection study](route-intersections-2026-12.md) tried ten stationary
captures at the ends and resets. This search compared 726 sweeps throughout the drive
with 38 reference clouds. It made no use of the route draft, a supposed street or a
predicted map position. A stop was neither necessary nor sufficient.

Read the local Gerardus cells in read-only mode. Keep a registration only if no later
record supersedes it, including a later rejection. Verify the record identity, point
count and SHA-256 of the scan blob. The 36 current records covered 28 site cells.
Seventeen records at nine sites were registered and 19 at 19 sites were manually
placed. Some records share scan contents. A cell gets at most one vote in the final fit.
Use the inventory to name results after retrieval. Keep the two further recordings
labelled Broadway–Steiner and Union–Webster as unplaced rivals. Their names cannot
supply a location. No site record, clip or original trajectory changed.

## Comparing the searches

Use the saved dense rotation every 20 accepted turns of the 85 cm replay. Interpolate
firing times between adjacent forward poses when the previous turn is less than
150 ms away. Otherwise use the single rotation without deskew. Estimate a road plane,
level the scan, keep points 0.6–12 m above the road at 3–40 m range and sample on a
20 cm lattice. The deskew routine limits the moving cloud to 38 m. Form a plan of
maximum heights capped per cell, blur it, normalise its energy and correlate it across
a full turn and ±32 m on each axis. The two arms change several settings together.

| Search       | Minimum height | Cap |  Grid |  Blur | Yaw step | Sites per sweep | Pairs sent to refinement | Returned fits |
| ------------ | -------------: | --: | ----: | ----: | -------: | --------------: | -----------------------: | ------------: |
| Above road   |          0.6 m | 6 m |   1 m | 0.7 m |       5° |               2 |                    1,752 |         1,593 |
| High returns |          2.4 m | 3 m | 0.8 m | 0.5 m |       3° |               3 |                    2,453 |         2,213 |

Keep three separated yaw peaks per pair, with the best shift at each angle. Also
retain up to twelve queries per reference at least four seconds apart, so that a
station which seldom wins can still be tested. Both arms refine on the same
three-dimensional height range. Fit up to 1,400 points by robust point-to-plane
registration in six dimensions. Score the alternate half of a seeded shuffle. These
points participated in retrieval and share a rotation with the training points.

Require 35% of scoring points within 40 cm, 55 distinct matched square metres on a
one-metre grid and at least 8% of horizontal normal energy on the weaker axis. The
training score must beat any distinct refined pose by a factor of 1.25. A competing
pose differs by over 1 m or 4°. Where the point support alone passes, repeat the search
against every reference within five seconds either side. The training winner's scoring
share must also beat the best other site by a factor of 1.25.

| Session time | Leg | Initial lead                     | Point support | Decision                                                                                                 |
| ------------ | --: | -------------------------------- | ------------: | -------------------------------------------------------------------------------------------------------- |
| 16.571 s     |   1 | Pierce–Haight, high              |         46.6% | Only 6.7% weaker-axis energy. No qualifying repeat.                                                      |
| 148.972 s    |   2 | Pierce–Haight, high              |         41.4% | Only 4.8% weaker-axis energy. Training scores 41.8% and 38.1%.                                           |
| 986.483 s    |   3 | Marina–Webster–Beach, high       |         35.8% | Competing poses scored 36.6% and 36.0%. California–Leon–Baker won the full search but failed separation. |
| 1,098.284 s  |   3 | Marina–Webster–Beach, above road |         35.7% | Embarcadero–Bryant won the full search with 38.3% scoring support, too close to Marina.                  |

The five above-road and fifteen high-return full comparisons yielded no qualifying
sites. As an additional check, read the original six packet files again and compare
turns five and ten accepted rotations before and after each lead. Require steps of
at most 150 ms throughout the interval and a usable previous rotation for deskew.
Eight of sixteen offsets qualified for inspection. The four leads in time order
contributed four, one, one and two extra rotations. None passed. At the first lead
the next two Pierce–Haight fits had 43.1% and 38.8% support, but weaker-axis energy
fell to 6.3% and 3.3%. Repeated agreement on a wall leaves motion along it uncertain.

This experiment cannot establish that the vehicle missed every station. A two-second
sample can miss a brief view. A different mounting angle, partial overlap, traffic,
repeated façades, imperfect deskew or the shortlist can hide a real crossing. The
separate controls below mostly show parked views. They do not measure recall for a
moving tilted scanner. A useful next observation is a timed, identified crossing on
each leg, with a separate recognisable crossing to test it. A repeat drive should
linger at known stations and record the mount and bearing.

## How a station becomes an anchor

Require a second passing sweep of the same placed record within five seconds on the
same leg. Compare relative motion in three dimensions with odometry. Allow 1.2 m and
3°. Undo both levelling rotations and heights before applying the stationary sensor's
WGS 84 position and orientation to the moving sensor. This locates the sensor at turn
end. The intersection centre and the fixed scanner can be many metres away.

Reject conflicting station identities within the confirmation window. Keep the
highest-support observation per site across both searches and all legs. Order distinct
sites by time within each leg. Reserve alternate interior sites, starting with the
second. With only two, use the first position and bearing and reserve the second.
With one, orientation is possible but a geographic check is unavailable. Withheld
positions and bearings take no part in initialisation or pose optimisation. They
still share the underlying odometry and station catalogue. The [operator guide](motion-capture.md#gerardus-stations)
explains how to inspect the fit separately from a manual draft.

## Separate controls with real endpoints

Compare the eight archived endpoint sweeps against all 38 references using the same
two searches. Both returned the seven previously observed identities and rejected
the late Lombard departure. The scoring shares below are for the training winner.
The checks identify scan overlap. A manual reference retains its original uncertainty.

| Drive    | Start                                                        | End                                    |
| -------- | ------------------------------------------------------------ | -------------------------------------- |
| Steiner  | Broadway–Steiner 93.8%, unplaced                             | Union–Webster label 98.3%, unplaced    |
| Marina   | Marina–Webster–Beach 99.2%, manual                           | Lombard–Laguna 90.7%, registered       |
| Broadway | Broadway–Franklin 88.9%, manual                              | Laguna–Eddy 99.4%, registered          |
| Lombard  | Rejected at 57 s. Howard–6th 19.5% above road and 23.5% high | Columbus–North Point 57.3%, registered |

For the two drives with both ends placed, transfer the full starting pose to the
original archived displacement. Withhold the arrival from that calculation and compare
the prediction with the independently matched arrival in local east and north. Account
for both sensor offsets. This tests a one-anchor prediction, without fitting away
the error at the destination. It uses the above-road arm.

| Control  |    Frames |    3D path | Horizontal miss at withheld end |
| -------- | --------: | ---------: | ------------------------------: |
| Marina   | 380–4,522 | 1,277.80 m |                         12.02 m |
| Broadway | 269–8,300 | 2,645.57 m |                         90.59 m |

These differences combine trajectory drift, heading and placement errors, matching
uncertainty and frame approximations. The earlier 6.5 cm Broadway result checked a
local end handover at a single site. It did not predict the arrival from the start.
Neither control measures the accuracy of the angled recording or validates a building.

## Reproduction

Use this report's commit, based on `2a5dc1ca5`, and the
[replay environment](route-map-anchors-2026-12.md#reproduction-and-provenance).
The reader used protoc 36.2 and Python protobuf 7.37.1. Generate the Python reader
from the vendored Gerardus schema in a temporary import directory. The site query
uses current records, so a changed registration set is a different run. The search
receipt records each decision and point-block digest. The subsequent stages reject
a changed set. The software reads the attached store and its local active cells.
Keep all generated files outside Git.

```sh
set -eu
L=/Volumes/lidar
T=tools/route-slam
C=config/experiments/route-slam
D=$(mktemp -d "$L/evidence/route-stations-repeat.XXXXXX")
P=$(mktemp -d)
protoc -I proto --python_out="$P" proto/gerardus/align/v1alpha1/align.proto
export PYTHONPATH="$P"
S="$L/evidence/route-intersections-20261222/grid-85/last.npz"
M="$L/evidence/route-anchor-20261223/angled.motion.json"
for arm in stations stations-high
do
  for stage in station_search station_fit station_checks
  do
    python3 "$T/$stage.py" "$C/$arm.json" "$L" "$S" "$M" "$D/$arm"
  done
done
python3 "$T/station_detail.py" "$C/station-detail.json" "$L" "$S" "$M" \
  "$D/detail.json" "$D/stations" "$D/stations-high"
python3 "$T/station_controls.py" "$C/station-controls.json" "$L" "$D/stations"
python3 "$T/station_review.py" "$C/stations.json" "$L" "$S" "$M" \
  "$D/angled.stations.motion.json" "$D/stations" "$D/stations-high"
```

The retained arms are `route-stations-20261223` and `route-stations-20261223-high`
under `/Volumes/lidar/evidence`. The first holds the compact review and closer checks.
Use `verification.json` for the final all-reference checks. An earlier diagnostic
only expanded candidates which had already passed the direction and pose tests.
The broader verification included all four leads. Neither changed the acceptance rules.

| Input or product                                                                      | SHA-256                                                            |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| [stations.json](../../../config/experiments/route-slam/stations.json)                 | `ecace746d58e568349797317a6fa396cef4b7d62ed80aaae7275843e7e9a658a` |
| [stations-high.json](../../../config/experiments/route-slam/stations-high.json)       | `9138ba001651490b30486aa3ce91cda3f2bc0eb443cb2308680012516807a17d` |
| [station-detail.json](../../../config/experiments/route-slam/station-detail.json)     | `1b03764ee09d491bb9766cebfbdbfd9dcf702193a5a4a4661046e4e941b125aa` |
| [station-controls.json](../../../config/experiments/route-slam/station-controls.json) | `0500f09dd7574f92dd696e964ea0b5f662df8bff3ceefe8fbe54fa7d775f05ac` |
| Cached sweeps                                                                         | `404eb6291471d65e93a8ff1f37c0ca9d43e3fa664b6870f1dc37e9512b854290` |
| Original motion review                                                                | `1835c0e33ba82cf7a87b1bbeb0b6d4ee4cd024cbae7bc7e23d6f36bb74db000b` |
| Above-road verification                                                               | `d2b85b6181905fceec1b9a25454649054e14e38dcd563765875cbd051b3b1b0c` |
| High-return verification                                                              | `fcb7a3766ac32ccb4957b455e7bf5fe83aeb0879b320b0818abc978e60005cbd` |
| Closer turns                                                                          | `c4eea66cce10f64b12d368dcabcee1a1b655e11f4db8c4565c92e4a7b80d3ede` |
| Marina trajectory                                                                     | `a7833313f4a8b867fc72d55d4ca462bc192b9f24deeabf37c8e5cb86aa471acc` |
| Broadway trajectory                                                                   | `32234ab25c07f623e282a3061de1c189bdb5337ab4d6202f10c99f98d7574ba5` |
| Station review                                                                        | `4ea528e0fedcbbc278b8d61ecf22773d5659e009185fa93b0e0fe1b8d74b2a88` |
