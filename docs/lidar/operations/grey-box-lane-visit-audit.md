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
