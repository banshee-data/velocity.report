# Which grey boxes had support from the same lane visit?

**Count boxes separately from vehicles.** On four short recordings, 388 of
6,096 measured car-shaped boxes were still grey after the earlier preview.
Checking the entire continuous visit left 93. Every proposed change involved
a tracker ID that already carried a car label. This result measures
consistency within an ID. A tracker can change physical vehicles within an
ID, and a consistent label can be wrong.

## Question and comparison

The [approved lane comparison](approved-survey-lane-replay-comparison.md)
found no gain in adherence from an association discount. This separate
offline check kept the assignments fixed. It asked whether measured
returns from the same passage could support earlier or later grey boxes.
The clips and lane evidence may overlap the windows used to approve the
lanes. Keep these results out of production confidence and scoring.

The original harvest joined 75,718 confirmed, observed tracker updates to
their foreground clusters by rotation and cluster ID. It found 8,220 with
a unique aligned lane using applied measurements and recent motion.
The shape screen retained boxes at least 3 m and under 7 m long, 1.5–2.6 m
wide and 0.9–2.2 m tall. Grey means an absent class or `dynamic`.
At Columbus the median share of returns inside the lane was 100% for
both car and cyclist labels. Occupancy alone cannot distinguish them.

The three archived policies used the same supporting measurements.
A supporting cluster needed at least 24 returns, 70% within the lane
and plausible dimensions along and across it. The 5th to 95th percentile
spans had to fall within 2.4–6.0 m, 1.1–2.25 m and 0.65–1.95 m for length,
width and height. Across the supporting observations, progress had to
reach 1.5 m. A truck or bus label anywhere on the ID, or three uncut
clusters each over 7 m long, 2.3 m wide and 2 m high, vetoed the ID.
Explicit current classes stayed in place.

- **Fixed window.** Require three supporting car observations on the same
  ID and lane within two seconds either side of the grey update.
- **Wholly grey IDs.** Also check IDs with only grey decisions, requiring
  five supporting observations. This added no changes.
- **Continuous visit.** Use three supporting car observations anywhere on
  the same measured visit. Crossing, leaving or changing lanes ends it.
  Allow at most 0.45 s between aligned measurements, at most 0.75 m of
  backward progress and a displacement up to 26 m/s times elapsed time
  plus 0.75 m. Slow or insufficient observations do not reset the clock.
  Later measurements can support earlier frames. This is an offline rule.

## Results by recorded box

| Survey             | Screened updates | Originally grey | Earlier preview | Fixed window | Continuous visit |
| ------------------ | ---------------: | --------------: | --------------: | -----------: | ---------------: |
| Columbus–Broadway  |            2,579 |             564 |             158 |           91 |               48 |
| 3rd–Folsom         |            1,547 |             383 |              86 |           45 |               16 |
| Embarcadero–Folsom |              946 |             399 |              95 |           21 |               18 |
| Lombard–Broderick  |            1,024 |             157 |              49 |           18 |               11 |
| Total              |            6,096 |           1,503 |             388 |          175 |               93 |

Across all aligned shapes the visit rule proposed 580 changes, 295 within
this screen. The archived Web census used filtered motion of at least 2 m/s
and included displayed boxes without a confirmed applied update. Its
denominator was 6,896. The grey count fell from 432 to 140 (6.3% to 2.0%).
By site in the table order the changes were 159 to 49, 111 to 41, 109 to
32 and 53 to 18. The archived comparison preserved the 324 earlier peak
entries and their histogram bins.

Of the 140 remaining grey Web boxes, 74 had aligned measurements, 32 lacked
useful source motion, 30 lacked a confirmed applied update and four had
ambiguous lane context. Inspect continuity and nearby large vehicles before
borrowing a shape across a gap. In a directed check of 40 rotations from
14 cases with the labels, lanes and policy hidden, six of eight sampled
promotions showed a passenger-car body in at least one scan. One was plausible
near a second body and one remained unresolved. Of six sampled IDs without
a measured car decision, five showed partial faces and one possible overlap.
A time-selected sample with independently reviewed physical classes and
identities is still needed to estimate precision and recall.

## Verification and provenance

On 30 December 2026 the [offline verifier](../../../tools/s2-archive/audit-lane-car-recall.py)
matched all three saved score receipts including their individual changes.
It checked both Web parts against each input digest and matched each applied
row to its frame time, ID, original and candidate class and box dimensions.
It rejects a repeated track update or cluster claim in one rotation. The
capture time is in nanoseconds. The corresponding Web time is the elapsed
time from the part start truncated to microseconds. A matching class on a
different frame is insufficient.

This check starts at the archived measurement streams. It does not re-extract
clusters, replay the tracker, regenerate the Web census or repeat the blind
review. The original harvest required confirmed observations and exact
foreground membership. Preserve that upstream evidence when reviewing a cue.

The local evidence batch is `survey-lane-pilot/20261130T062429Z`.
The two Web parts per survey are in `class-projection-approved-20261201T022800Z`.
Measurements and scores are in `lane-car-recall-20261201T064500Z`.
Use the archived files from `config/experiments/` at
`8f6f93403a8d814b4f22293c317475f071e6d0b4`. The historical tuning files and
private inputs are required. All digests below use SHA-256.

| Score receipt                   | Digest                                                             | Original tuning file             |
| ------------------------------- | ------------------------------------------------------------------ | -------------------------------- |
| `continuity-strict-config.json` | `55d9951260c6d10ca9527f65b3139b2581fcf1867afb84c5119c163858737846` | `class-lane-car-continuity.json` |
| `recovery-strict-config.json`   | `65bf3dd779694cf3830d6408e1388f4b4e21778312c41005519f51fd5b8772e2` | `class-lane-car-recovery.json`   |
| `visit.json`                    | `db0c2fea9d376b607140a2cf8b722cbee0ca9eedb45eee5413476aef0eef6ddc` | `class-lane-car-visit.json`      |

| Other input or cross-check       | Digest                                                             |
| -------------------------------- | ------------------------------------------------------------------ |
| `class-lane-car-continuity.json` | `76841617c8b47c0c6823d2f929c4ee9fbbf37380c202b908ee822f8e85fabb2a` |
| `class-lane-car-recovery.json`   | `bfdbf643e4d45a760824d40c1f2cd2394ca2f016de56ca744992ecca44ec1e51` |
| `class-lane-car-visit.json`      | `dc10c202391e020cd7103b9a1553b9b3e48bfc788ffbd98be78289f908461baa` |
| `harvest_test.go`                | `d5e6e5d877d9d3fa48ff1dff112b87b1ce5d1ac46aa63375f21ea50a6133e414` |
| `web-grey-census.ndjson`         | `5d383257acf2ec80c24101db997de131dfeeaaa914638f4734f71e0abef3aaf4` |
| `visit-web-grey-census.ndjson`   | `8b6c15f37df809252e58794b45644d95252509bdee73b5b3390e1ced8dedd286` |
| `source-shape-review.json`       | `c5f6202a57bc9821685d968cb194a3c4a4d4a5d20275786223d4212186bd6ad3` |

Set `EVIDENCE` to the measurement directory, `PREVIOUS` to the Web comparison
directory and `TUNING` to the historical experiment directory. Use the
corresponding receipt, digest and tuning file for each comparison. The command
prints aggregate counts only after every survey agrees.

```sh
python3 tools/s2-archive/audit-lane-car-recall.py \
  --receipt "$EVIDENCE/visit.json" \
  --receipt-sha256 db0c2fea9d376b607140a2cf8b722cbee0ca9eedb45eee5413476aef0eef6ddc \
  --tuning "$TUNING/class-lane-car-visit.json" --previous "$PREVIOUS" \
  --measurements edfdc734fa1960ebb6ff3f0f8ed63a855fde86e6af849bd9ca62539f83037d30 "$EVIDENCE/3rd-folsom-points.ndjson.gz" \
  --measurements 7df8505bea0db4c8789684b69e17a7fdd7ed70bfcbdcd7e63a2ea52bd09c6b4b "$EVIDENCE/columbus-broadway-points.ndjson.gz" \
  --measurements 8ab2efcba247b4863c8fad1763d4aeac10de22cb1b28caee0b6b33cb110513eb "$EVIDENCE/embarcadero-folsom-points.ndjson.gz" \
  --measurements fafbe9d678a22c40339f499cc3e85e7ded1185a13b2925ccb4faa1d9387b0ae0 "$EVIDENCE/lombard-broderick-points.ndjson.gz"
```

## Did larger footprints recover reviewed cars?

**None of the three alternatives improved the 68 car labels on 107
decisions attributed to reviewed cars.** The lane visit check above asks
about consistency over time. This earlier comparison asks what happens
if we change the dimensions used for classification while keeping each
measurement and track assignment fixed.

### Which decisions changed?

The baseline used lifetime mean dimensions. At each decision, keep the
five accepted clusters with the most returns so far, preferring earlier
ones at ties. Require positive return count, length and width. With fewer
than five, keep the original decision.

- **All classes** used the median length and median width separately in
  the car rule. Length above 3 m or width above 1.5 m had to coincide with
  mean height above 1.2 m, mean speed above 5 m/s or peak speed above
  7.5 m/s. Other predicates kept the recorded features.
- **Dynamic only** applied the same rule only when the original label was
  `dynamic`. This guard followed the first Columbus result.
- **Truck confirmation** checked baseline car decisions against the truck
  rule using both lifetime means and the five medians, including height.
  Both had to exceed 5.5 m long, 2 m wide and 2 m tall and pass the speed
  test above. A bus decision under either set of dimensions took precedence.

On 30 December 2026 I checked the hashes of the 14 retained inputs to the
development comparison. I recounted both sets of recorded decisions by
original class and track ID. The three source classes below count changes **to car**.

| Recording         | Decisions | Rule         | From dynamic | From pedestrian | From cyclist | IDs affected |
| ----------------- | --------: | ------------ | -----------: | --------------: | -----------: | -----------: |
| Columbus–Broadway |     1,865 | All classes  |          136 |             119 |            9 |           17 |
| Columbus–Broadway |     1,865 | Dynamic only |          136 |               0 |            0 |           12 |
| Ashbury–Downey    |       236 | All classes  |            2 |               1 |            0 |            2 |
| Ashbury–Downey    |       236 | Dynamic only |            2 |               0 |            0 |            1 |

At Columbus, dynamic only changed 17 of 21 matched decisions on Web ID
`6b` and five of ten on `6m`. At Ashbury the two changes on `p` brought
the first car decision forward from 100.6 to 99.6 s. Its final label was
already car. None of those changes supplies an independent vehicle label.

### What did the Kirkham masks establish?

The archived `whole-pack` tuning comparison used reviewed masks, including
partial ones. It matched 1,663,281 of 1,680,596 measured mask returns to
the replay with agreeing float32 coordinates. Another 17,300 were absent
from the foreground and 15 lacked a neighbouring frame. The reference
supplied 3,253 object instants on 20 road users.

A reviewed object needed at least five returns and a strict majority of
the associated cluster on that rotation. The comparison withheld 609
decisions without a matching update, 1,162 without a majority and two
with ambiguous claims, including possible splits. That leaves **176 of 1,949 decisions**. I counted
the original class trace independently and summed the per-object receipts
for each rule. Those sums plus the three withheld groups agree with the
recorded totals. The table counts car labels.

| Reviewed class                   | Objects with decisions | Decisions | Baseline | All classes | Dynamic only | Truck confirmation |
| -------------------------------- | ---------------------: | --------: | -------: | ----------: | -----------: | -----------------: |
| Car                              |                     11 |       107 |       68 |          68 |           68 |                 68 |
| Truck                            |                      3 |        51 |       32 |          33 |           32 |                 32 |
| Pedestrian                       |                      3 |        17 |        0 |           0 |            0 |                  0 |
| Bus                              |                      1 |         1 |        0 |           0 |            0 |                  0 |
| All decisions including withheld |                        |     1,949 |      601 |         639 |          606 |                601 |

Only one of the 38 extra labels from the first alternative could be
checked. It belonged to a truck. All five changes under dynamic only
were outside the attributed sample. Two trucks accounted for the 32
baseline errors on truck decisions. Both speed thresholds failed in
all 32 cases. Using medians reduced length failures from 18 to four,
but the bus rule took precedence in 28. These checks overlap.

Keep the classifier unchanged. Repeated decisions on the same object
are correlated, only 9% were attributable and there was no cyclist
control. Check whole passages, including slow trucks, cyclists and
identity changes at stops, before treating fewer grey boxes as better
car recognition.

### Which Kirkham revision was used?

The original `kirk0-reference-tuning-r1.json` survived in the local label
migration rehearsal. Its revision 2 selects samples 0–831. The journal
state at revision 2232 matches the frozen manifest and the parent of the
next journal entry. Revision 2233 attaches the pack and has the state
recorded for [Arrow's separate tuning selection](arrow-kirk0-tuning.md).
The two selections share a pack and a partition name. Keep the original
interval and revision with these results. Arrow starts at sample 61.
Nothing here changes a label, adopts a split or scores held-out data.

The November producer stamps below identify `0.5.1-pre52`. Scoring times
are seconds from capture start, after warm-up from zero. Kirkham processed
832 rotations and recorded 831 replay frames. Its separate observation
log verified 832 frames without a gap. The check above reconciles saved
decisions and receipts. It did not rerun the classifier or the mask join.

| Recording | Scored interval | Producer Git revision                      | Capture SHA-256                                                    |
| --------- | --------------- | ------------------------------------------ | ------------------------------------------------------------------ |
| Columbus  | 34 to 62 s      | `4343583f5bcd6f020987a7a35ebdeafeae35f61f` | `aa69875be4dd45094d79c371ca25e434b3a4d8bec0966c116931720cc1653b66` |
| Ashbury   | 60 to 109 s     | `2f5846b2ee93fe69868a6c2fc9d82a76d99be5a1` | `0f6811cd96c8a3aea33b9b960d83ed8a0352280e2e79959b1060dda96225d963` |
| Kirkham   | Whole capture   | `2f5846b2ee93fe69868a6c2fc9d82a76d99be5a1` | `2864ebde38e736b496d33361e9bcdc9246aa5147459ec48aee0f8f11f1f58b9a` |

The historical audit at local revision
`9512ed47a0048de0489419b587df362f45e7bf2a` contains the three parameter
files below under `config/experiments/`. It is a source reference for
the rules. The stamps alone cannot identify local changes at build time.
The historical commands and presets are outside the current release.

| Input or receipt                               | SHA-256                                                            |
| ---------------------------------------------- | ------------------------------------------------------------------ |
| Baseline parameters                            | `ab0c4035780dcc678bc21b112890c1db6cdc9c802eb3d1ab5d0f8d442e872d08` |
| `class-footprint-five.json`                    | `ed2711ca26eeb81a1da7af4d0ea21adec10e3b449163c268d11480fdfbfbf5f6` |
| `class-footprint-five-dynamic.json`            | `5cb142a9c6873cfea09783ca0e727cf54f3dc9855f624ed7307185e784edc3a5` |
| `class-footprint-five-truck-confirmation.json` | `2498218c45be5d5bec925dd96a95762b1d29a1e13e9ad63d87da78e30adcc1b1` |
| Development comparison                         | `ecbd7e6ed208b37f0a8685a21adf2a8affe9f099e79c11eb1f7aeb6623fd57a0` |
| Kirkham pack digest                            | `67842cb1b22b70e7dff46aa53af48405e44ddd69503d3c43a0c7670450a1507e` |
| Revision 2232 state                            | `75a268d1a9a089545f6b532615133de5e9f2a14b5cb22731994cb9f316a5590c` |
| Split file                                     | `5df495173ec5a3c3ad4e4637d816c69deed784d67d3f4862880dc331f0b673b3` |
| Split digest                                   | `74ddd659346d28a3158db009d3cd6e73437a5d7deee913ccfd243a5e0fad5617` |
| Kirkham decision trace                         | `e2cdefa5d27f99387f77a390ba12eee46dc3ba967a661e2d2208476b63b2115a` |
| All classes receipt                            | `34ff624d896e543dae8771a5ce03f52cd07e807aa4c571ce87c5886327b38307` |
| Dynamic only receipt                           | `066375796ac37d45b3cb1ec6ad0a21088ec656e75ad7cf02af990104eace0290` |
| Truck confirmation receipt                     | `f706c1c8e8476886aa6c29b34ce2b07cb5563f5646b63a29a02503cb27e9ea0e` |
| Truck rule failures                            | `ff9292bdffd119b97fe8f2d56b5074fc839058dcc61e1fb824f66be45f2f1aca` |
