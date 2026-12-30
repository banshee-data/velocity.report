# Four-survey replay with approved lanes

**The bounded association term did not improve lane adherence.** The only
in-lane changes to car labels occurred at Embarcadero–Folsom. Eight
observations gained the label and 13 lost it. None had an independently
reviewed physical class. Keep the production settings unchanged.

This historical comparison from 30 November 2026 measured what changed
when the tracker could favour assignments
that agree with the approved lanes at Columbus–Broadway, Embarcadero–Folsom,
3rd–Folsom and Lombard–Broderick.

## Comparison

Both arms replay the same sealed detector observations, including the same
warm-up. The comparison checks the sealed observation digest and reconciles
the baseline with its archived filter steps and recorded classifier decisions.
The baseline (`weekend-following-baseline.json`)
uses the approved lane geometry for shadow diagnostics. The
bounded arm (`lane-association-bounded.json`) can
reduce the association cost by up to 0.5 inside the same measurement gate.
The car classification rule is identical in both arms.

The lane snapshots used the then approved Gerardus row revisions, the accepted
recording placement and the exact capture digest. The scored interval at every
site begins after the 60-second warm-up. The pose margins use prior fixed-return
measurements from the relevant stationary periods. The intervals were selected
from available sealed recordings. Independent validation of class and passage
accuracy needs its own reviewed sample.

| Survey             | Approved lanes | Scored capture seconds | Pose margin |
| ------------------ | -------------: | ---------------------: | ----------: |
| Columbus–Broadway  |              6 |            1,862–2,032 |      0.11 m |
| Embarcadero–Folsom |              3 |                600–755 |      0.09 m |
| 3rd–Folsom         |              2 |                739–763 |      0.08 m |
| Lombard–Broderick  |              5 |                737–761 |      0.08 m |

A shared measurement must have the same capture rotation, cluster ID,
acquisition time, measurement type and horizontal position in both confirmed
tracks. To select an expected lane, the comparison uses the same matched track
pair's earlier measurement 0.2–0.6 s before the current one. A usable example
moves at least 2 m/s and is compatible with a unique directed lane. The score
checks the filtered position and heading against that lane, using the approved
half-width plus 0.5 m and a heading tolerance of 45°. Near-outside rows are
outside any applicable corridor and within 3 m of one on a supported span.
Areas beyond the mapped spans and slow or ambiguous motion are reported
separately. Neither snapshot included an approved lane on Folsom Street itself.

## Results

Adherence uses the same eligible observations in both arms. The car columns
count matched observations with a tracker `car` label. The removals and
additions count individual label transitions even if they cancel in the total.

| Survey             | Shared observations | Adherence before → after                 | Near-outside car rows before → after | In-lane car rows before → after      |
| ------------------ | ------------------: | ---------------------------------------- | ------------------------------------ | ------------------------------------ |
| Columbus–Broadway  |              40,210 | 3,625 → 3,625 of 3,730 (97.18% → 97.18%) | 1,168 → 1,168, 0 removed and 0 added | 2,313 → 2,313, 0 added and 0 removed |
| Embarcadero–Folsom |              24,552 | 1,222 → 1,222 of 1,243 (98.31% → 98.31%) | 529 → 529, 0 removed and 0 added     | 603 → 598, 8 added and 13 removed    |
| 3rd–Folsom         |               3,163 | No eligible observations                 | 36 → 36, 0 removed and 0 added       | No eligible observations             |
| Lombard–Broderick  |               3,965 | 1,468 → 1,468 of 1,471 (99.80% → 99.80%) | 869 → 869, 0 removed and 0 added     | 1,044 → 1,044, 0 added and 0 removed |

Every eligible shared observation had the same adherence outcome in both
arms. Near-outside car labels stayed the same for every shared observation.
In-lane car labels changed only at Embarcadero–Folsom.

At Columbus–Broadway, 958 of 1,700 scored filter rotations differed. The
baseline applied 40,211 observations and the bounded arm applied 40,215.
Both arms had 47 in-lane track IDs with at least one car decision. This run
fed the six approved lanes directly to the tracker. The earlier rescore in
`survey-lane-coverage-baseline.md` at `76f98a42d`
evaluated tracks produced with 13 draft lanes against the six saved lanes.

At Embarcadero–Folsom, 681 of 1,550 scored filter rotations differed. Both
arms had 45 in-lane track IDs with at least one car decision. The baseline
applied 24,560 observations and the bounded arm applied 24,568. The car-label
changes group into three track pairs.

| Capture seconds | Baseline → bounded track sequence | Class before → after | Observations |
| --------------- | --------------------------------- | -------------------- | -----------: |
| 715.06          | 725 → 725                         | Dynamic → car        |            1 |
| 726.66–727.86   | 789 → 848                         | Car → dynamic        |           13 |
| 734.66–735.26   | 882 → 853                         | Dynamic → car        |            7 |

The 725 baseline track already had a car decision elsewhere in the scored
clip. Its one promoted observation had a 4.96 × 2.09 m retained cluster.
The 882 baseline track had no car decision. Its seven promoted observations
contained 12–18 returns per cluster, with measured extents of 1.69–2.13 m in
length and 0.48–1.18 m in width. The small retained groups could represent
partial returns, leaving the physical class unresolved. Eight of the 13
demoted observations on `789 → 848` had 4.77–5.62 m long and 1.34–1.77 m
wide clusters. Review the two passages as a pair of potential classification
changes before interpreting the net loss.

At Lombard–Broderick, 212 of the 240 scored filter rotations differed. Both
arms had 20 in-lane track IDs with at least one car decision. There were five
applied observations unique to the baseline and four unique to the bounded
arm. The headline scores use their 3,965 shared observations.

Per-frame car-label changes are review cues. Confirming a true car recovery or
the removal of a false car requires an independently reviewed physical class
and a verified match to the same passage. One vehicle can contribute many
rows in the comparison.

There were zero reviewed masks across the eight available annotation journals
for these captures. The two Columbus object candidates and the Embarcadero
`e9` candidate were unreviewed at the time. The replay can establish how the software's
car labels changed on matched observations. Physical false-car removals and
true-car recoveries remain unscored at all four sites.

## Reading the 3rd–Folsom result

Neither arm changed any of the 240 scored filter rotations. The two approved
lanes lie on 3rd Street. Of 3,163 matched observations, 102 crossed or
opposed a mapped corridor, 106 were near but outside a corridor and 1,024
were beyond the mapped context. The others were slow or lacked a usable
prior measurement. There were zero eligible observations for adherence in
this interval. Capture seconds 515–551 contain long forward Web traces on
both approved 3rd Street lanes and give a candidate for a separate replay.
Assess Folsom Street against a separate lane snapshot.

## Raw-capture cross-check

An independent pair of raw-capture runs at Lombard–Broderick used the same
five approved corridors and pose over the same score window. Of 3,963 shared
applied observations, 1,469 had a unique expected lane and 1,466 adhered in
both arms (99.80%). The same three observations missed. Among rows with a
recorded class in both arms, the near-outside car count was 862 in each arm
and the in-lane car count was 1,036 in each arm. Neither cohort gained or lost
a car-labelled row. This check begins tracking class state at the first
archived class decision and only scores rows with a known class in both arms.

## What to review next

Review the three Embarcadero passages at full rate, retaining both tracker
IDs, the assigned points and their times. Include neighbouring vehicles,
partly obscured larger vehicles and non-car objects as controls. Decide
the physical class without using the lane match or either predicted label.
Count each matched passage once and report unresolved identities separately.
The short 3rd Street clip supplies no estimate of adherence. Use a separate
clip with eligible forward motion before drawing conclusions there.

## Provenance

This records an archived comparison. The private captures, sealed detections,
test drivers and experimental tracker are required for a rerun. The current
tracker cannot reproduce this test from the report alone. The source revision
`76f98a42d537cde243a4767e7d00caa325507984` identifies both original files
under `config/experiments/`. The bounded file explicitly set
`likelihood_cost` and `containment_claim` to false and set
`lane_replay.max_cost_reduction` to 0.5 in `l5.cv_kf_v1.association`.

| Historical file                   | SHA-256                                                            |
| --------------------------------- | ------------------------------------------------------------------ |
| `weekend-following-baseline.json` | `9ad7377fa5d356ba5f9d8756d48721708071da3295702350c835110b38b41675` |
| `lane-association-bounded.json`   | `2564970b914216f7ed8cdcb7125212ad138157621baa0f13b87c6ff1df7dca70` |

On 30 December 2026 the six input and cross-check digests and all four
pair receipts below matched the retained files. Each pair also recorded
both tuning file digests above. This was a check of the archived results.
No new replay or physical labelling took place.

The directly attached evidence batch `survey-lane-pilot/20261130T062429Z`
contains `four-site-approved-lane-comparison-20261130T212558Z`. Its
`inputs.json` pins each capture, sealed observation stream and accepted
placement. `live/` holds the Gerardus read-back, `class-reference/` holds the
annotation journal receipts and `pair_test.go` records the local comparison
driver. Each comparison records the baseline archive parity, the exact
lane context, the paired observation counts and the label-change cues.
`serial-comparisons.tar.gz` holds the Columbus and Embarcadero `pair.json`
receipts, label cues, lane traces and test logs.
`embarcadero-exact-cluster-check.tar.gz` records the source cluster checks by
capture rotation and exact cluster ID for all 21 car-label changes.

The Go 1.27.1 replay test binary has SHA-256
`ea93860d36d4b9fe8c5c58b4509ea0b92d445b854c00038dfb4dcb0c894cc8b2`.
The applicable replay, tracker and classifier source is identical in
`b1c933a9e`, `8006abd11` and `76f98a42d`.

| Input or cross-check                     | SHA-256                                                            |
| ---------------------------------------- | ------------------------------------------------------------------ |
| `inputs.json`                            | `b8a1b8ada8ee994744dff89b31a1511068aadbff3eead5dc653062ed3eaaacc0` |
| `context_test.go`                        | `08f3bfc9f9fcee0b45adc4ba4044cf01caea5dcc5a15013b6185ba1fa913b9c4` |
| `pair_test.go`                           | `c80ca7aa1d185e4163f31eb474c846b670604796e2dea82e979989875381bd5d` |
| `serial-comparisons.tar.gz`              | `ac667cadc43164fabfb3388a32d1d01b0fb7f0c3fc386c706d2c2f5e1b815da5` |
| `embarcadero-exact-cluster-check.tar.gz` | `10e43a37b7a5c440f5d52196d65c11c3684faf686ac982788821dce59c513eb7` |
| `lombard-raw-class-crosscheck.json`      | `25e459ac97ea955aaab890ed28f39fd519afe6acffa13cc064019cde5585e521` |

| Survey             | Saved lane snapshot            | Exact baseline filter rotations | Exact baseline class decisions | Pair receipt SHA-256                                               |
| ------------------ | ------------------------------ | ------------------------------: | -----------------------------: | ------------------------------------------------------------------ |
| Columbus–Broadway  | `lsn_11ea164fbfded1bc17f310b2` |                           2,300 |                         11,402 | `669b76e3b67b2fc0a757521ea0f631388f5db145cb11f6b77aeb186aff51e9c9` |
| Embarcadero–Folsom | `lsn_db464d9ef26c4249dafd8178` |                           2,151 |                          8,259 | `769a30bc7ad00b359805994859dfbe9bfc98727dfe412f98904793f4e6873903` |
| 3rd–Folsom         | `lsn_6b8d94912a96abdae45c9a1b` |                             841 |                          1,473 | `cbc4eef00af4ec310232f48d730004a27021e98761a60bf94b91b56695245984` |
| Lombard–Broderick  | `lsn_150fb0d364f1b04a0d7982fc` |                             840 |                          1,438 | `3241eedd3756cf3cdc417bc50a0a2258ef9fb231d0f2b7c9f2dfc880144f1704` |

## Separate forecast check at Ashbury–Downey

Does following the lane predict a later position more closely than continuing
in a straight line? In the original Ashbury development clip the lane estimate
was closer on **556 of 723** comparable two-second predictions with ordinary
association. Its mean error was 2.72 m against 2.90 m. These estimates use the
later observation assigned by that same tracker. The result supports testing
a forecast. It cannot establish physical identity through an occlusion or
justify changing assignment costs in the four surveys above.

This separate November 2026 comparison used 60 seconds of warm-up and scored
the next 90 seconds. Before each assignment, a confirmed track following a lane
could issue two estimates from its predicted state. One kept the lateral offset
and carried the along-lane speed along the directed centreline. The other
extended the current velocity in a straight line. A target beyond the supported
geometry or time interval was withheld. At the nearest rotation within 60 ms
(earlier on a tie), require an applied measurement on the same confirmed ID
and creation sequence. The largest time difference scored was 10.104 ms.

The shadow run used ordinary association. The bounded run allowed a cost
reduction of up to 0.5. Each run generated its own predictions. Compare the
two errors **within a row**. The two runs need not follow the same vehicles
at the same instants. One vehicle may contribute many predictions.

| Run     |  Lead | Issued | Compared | Within lane width | Lane closer | Mean lane error | Mean straight-line error |
| ------- | ----: | -----: | -------: | ----------------: | ----------: | --------------: | -----------------------: |
| Shadow  | 0.5 s |  1,304 |    1,172 |             1,152 |         770 |          0.76 m |                   0.79 m |
| Shadow  |   1 s |  1,143 |    1,017 |               990 |         729 |          1.34 m |                   1.41 m |
| Shadow  |   2 s |    852 |      723 |               689 |         556 |          2.72 m |                   2.90 m |
| Bounded | 0.5 s |  1,265 |    1,172 |             1,153 |         767 |          0.75 m |                   0.77 m |
| Bounded |   1 s |  1,112 |    1,018 |               993 |         731 |          1.29 m |                   1.36 m |
| Bounded |   2 s |    834 |      722 |               691 |         559 |          2.68 m |                   2.86 m |

Of 1,441 lane-keeping instants in the shadow run, 589 could not support a
two-second target. Of the 852 issued, another 129 lacked a measurement on
the same track. The bounded counts were 1,397, 563 and 112 respectively.
All issued targets had a nearby rotation. Testing the hardest interruptions
requires independent labels for the missed targets as well.

### Which archive matches the Ashbury forecast?

On 30 December 2026 we checked the manifests and recorded Web histories
in `ashbury-shadow/lane-forecast-20261130T134136Z` in the same local batch.
The reference pair is **`native-distinct-corridors`**. Its source, parameters,
lane context and recorded frame counts match. The older `bounded-comparison`
has matching Web histories but a different lane context in both runs and
different parameters in the bounded run. Keep those inputs separate.

Each matched pair agreed on the start, all 901 frame times and all 122
track histories after removing part-local identifiers and retaining duplicate
histories. The shadow export contained 4,426 track rows and the bounded
export 4,372. This verified the archives without running a new replay.

Use the two tuning digests above. The recorded score starts at
`1788290793019449000` ns. The lane context covers
`1788290793019926330` to `1788290883017953330` ns. The producer was
`0.5.1-pre52` at `0432e3f0a9be04511e879478edd08ded520e7090` with the
local changes identified below. The base commit alone omits those changes.

| Ashbury input or receipt                | SHA-256                                                            |
| --------------------------------------- | ------------------------------------------------------------------ |
| Source capture                          | `0f6811cd96c8a3aea33b9b960d83ed8a0352280e2e79959b1060dda96225d963` |
| Lane context in both forecast manifests | `9fe4a8c2bbdcdc6f255adee483042ca1d596eaa9c6b263dfc5bd5a8cd40c8257` |
| `tracked-source.patch`                  | `5e3e542f527c30827348b41ac2d4b0aa1e67eeba3574b00eba6b6c2c9b4e8d21` |
| `tracker-forecast-source.go`            | `fda97557bfdb893eeb1da3dcce89cfc7c6b64141df7ab18a7f0a6e777240400b` |
| `replay-forecast-source.go`             | `78e5b9e9b03bfdd636b01c60ca3b8f7d11becb2d4541310055c19cc8d294cad3` |
| Reference shadow manifest               | `a8d74dcad486d4575c3eefa17e4dafef166f12c567cc9e0aad7fbeda8753e7dd` |
| Reference bounded manifest              | `44a370e1135e7dc906151c077af64b7d7ed5c435492ef2e89def41684376fb4b` |
| Forecast shadow manifest                | `4ec2a2684ba213c279ea5df0d443a91d4f7ae2d44ed870af7712e119ed2ddb33` |
| Forecast bounded manifest               | `616fd1b531ca4a2274d7a2e2f299a2cbbb41380f789028fdd7edb27b250349b8` |
| `forecast-verification.json`            | `f52ddabf9b8877b1a468b7bb4e0ef22a3136349656c8cf240195f4f7ee58d3af` |
