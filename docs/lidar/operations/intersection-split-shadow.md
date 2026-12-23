# Split recovery and competitor checks in shadow

The first study covers six surveys. The [competitor review](#competitor-guard-on-five-additional-junctions)
checks both guards at five additional junctions.

## Decision

Keep this rule in shadow. It proposes three likely continuations after a loss of
returns. Two are at Marina–Broderick and one at Embarcadero–Broadway. All three
passages would be straight. The two known linked Marina turns retain their original
decisions. There is no evidence here of a newly recovered turn.

I found no contradictory observation in the three gaps. The gaps themselves make
identity uncertain. These recordings supplied development cases, including the
negative controls that changed the rule. An independent estimate of precision or
recall needs new recordings and adjudicated identities.

## What changed

The [existing offline rule](marina-intersection-movements.md) compares the first new
centre with a prediction from the last measured state. A small visible corner of a car
can put that centre several metres away from the later path. The
[shadow check](../../../internal/lidar/l5tracks/passage_shadow.go) reconsiders only
`too_far` edges. The baseline still owns the decision, counts and movement classes.
The command puts diagnostics on the candidate and affected hypothetical chains in
`shadow_passages`. It never fills gaps, changes live assignment or writes to the recording.

1. Retain the original body screen, positive gap at most 0.8 s and birth within the
   old identity's coast. Require the two approach chords (at least 3 m) and the
   displacement across the gap to agree pairwise with cosine above 0.8.
2. Require nine consecutive observed centres before and six after, each leg with
   positive steps of at most 0.2 s. Fit constant velocity by least squares to the
   first six of the nine, avoiding the last three where the returns can collapse.
   Require at least 1 m/s, consistent direction and compatible body medians, including
   the last four new observations.
3. Predict the six new centres. At least four, including both final centres, must fall
   within the larger median length. The worst cross-track error over the last four
   must fit within the narrower median width.
4. Require the first footprint to be at most half the product of the median length
   and width of those last four observations. Project motion onto the fitted heading.
   The speed between new observations 1 and 3 must be at most half that between
   observations 4 and 6, which must be positive. This tests whether the centre
   initially hangs back while the visible box grows.
5. Veto competing continuations, including existing links and ambiguous alternatives,
   before consulting return counts. Missing evidence cannot remove a competitor.
   Require ten positive reconstructed counts. The last old count must be at most
   30% of the peak of the last four. The new peak must reach three times the first
   new count within six observations.

This is an offline test with look-ahead. The thresholds are part of this version of
the diagnostic. They are not live tuning parameters.

## Survey coverage

I used one complete retained full-rate recording per junction. Embarcadero covers
all four available junctions. Each comparison holds the recorded observations,
frame times, scene part and junction fixed. The two arms are the default movement
audit and the same audit with VV evidence supplied. Removing the two optional
shadow fields gave exactly equal decoded baseline reports at all six sites.

| Site                 | Centre (x, y), radius in m | Rotations | Raw IDs | Audit edges / unbound in VV | Existing links | Distance failures | Proposed |
| -------------------- | -------------------------- | --------: | ------: | --------------------------: | -------------: | ----------------: | -------: |
| Marina–Broderick     | (7, 14), 13                |    12,021 |   1,939 |                   1,303 / 4 |              8 |                 3 |        2 |
| Columbus–Broadway    | (4, −17), 15               |    20,330 |   8,994 |                  7,953 / 24 |             15 |                34 |        0 |
| Embarcadero–Broadway | (−17, 0), 21               |    12,096 |   5,299 |                  5,743 / 37 |              8 |                27 |        1 |
| Embarcadero–Folsom   | (2, −18), 22               |    12,128 |   4,669 |                  6,477 / 11 |             13 |                22 |        0 |
| Embarcadero–Bay      | (1, −25), 22               |     9,552 |   3,109 |                  2,418 / 12 |              2 |                 8 |        0 |
| Embarcadero–Bryant   | (−15, −31), 22             |    13,625 |   9,439 |                  9,471 / 42 |              6 |                44 |        0 |
| Total                |                            |    79,752 |  33,449 |                33,365 / 130 |             52 |               138 |        3 |

Marina uses the previous centre. For the others I estimated junctions in local sensor
coordinates from intersecting concentrations of motion above 5 m/s in a ±65 m
window, using 5° orientation bins and allowing for lane spread. These are provisional
review areas. Survey duration is complete but candidate selection is local. A zero
means no additional proposal within this screen.

Of 138 distance failures, the first veto was direction for 88, sparse sampling for
26, body difference for 16, path error for four and early motion for one. The other
three passed the evidence checks.

| Site                 | VV priority windows | All ten reconstructed | Distinct observations reproduced / requested |
| -------------------- | ------------------: | --------------------: | -------------------------------------------: |
| Marina–Broderick     |                  26 |                    26 |                                    250 / 250 |
| Columbus–Broadway    |                 262 |                   159 |                                1,754 / 2,401 |
| Embarcadero–Broadway |                 136 |                   107 |                                1,102 / 1,280 |
| Embarcadero–Folsom   |                 122 |                    91 |                                  990 / 1,126 |
| Embarcadero–Bay      |                  44 |                    37 |                                    371 / 418 |
| Embarcadero–Bryant   |                 278 |                   264 |                                2,470 / 2,541 |
| Total                |                 868 |                   684 |                                6,937 / 8,016 |

VV could not bind 130 audit edges to native identities. The priority queue includes
controls and alternatives as well as distance failures. Windows can share observations.
The L4 reconstruction must match the recorded cluster and centre within 1 mm.
Older recordings yielded mismatches and some requests lacked a result. All 184
partial windows remain incomplete. An unavailable measurement never counts as an
empty cluster. VV also encountered background and foreground records sharing one
timestamp with different frame IDs, for example 14195 and 14246 at
1788387979485585300 ns on Embarcadero–Broadway. It now keeps the foreground
rotation and still rejects conflicting foreground rotations.

## Three proposed continuations

Times are capture seconds from the start of the recording at the birth of the new ID.
Birth error uses the original prediction. Settled error uses the earlier fit and is
the larger of the fourth-smallest error and the last two errors. These are different
diagnostics. Neither measures absolute position accuracy.

| Site and proposed edge         |  Birth (s) |  Gap (s) | Birth / settled / lateral error (m) | First area | Early / late speed | Projected change of heading |
| ------------------------------ | ---------: | -------: | ----------------------------------: | ---------: | -----------------: | --------------------------: |
| Marina `47 → 4u`               | 105.524210 | 0.499847 |               4.993 / 2.117 / 0.477 |      1.34% |             −0.353 |                      −4.47° |
| Marina `pk → pn`               | 517.423798 | 0.599671 |               3.919 / 1.827 / 0.297 |      20.3% |              0.051 |                      −2.96° |
| Embarcadero–Broadway `xt → yb` | 315.418169 | 0.799443 |               5.153 / 1.578 / 0.507 |      17.6% |              0.414 |                      −0.79° |

I checked 225 bound link, distance and direction windows with the native VV reader.
For an additional check between observations, I counted recorded foreground points
with −2.1 < z < 0.7 m within 1.05 m across and 3 m along the chord about a search
centre advancing linearly with capture time. I looked for other observed boxes over
1.5 m long within 2 m across and 4 m along. This search region supplies no new
track positions. A vehicle outside the corridor or absent from the foreground can
escape this check.

- **Marina 47 → 4u.** Reconstructed cluster counts fell through 334, 296, 196, 81
  and resumed at 8, 104, 182, 166, 153, 102. All four rotations between 13072 and
  13077 were empty in the corridor. `4t` travelled the other way, `4c` occupied
  another lane and `4h` followed behind.
- **Marina pk → pn.** Counts fell through 225, 202, 139, 31 and resumed at 63, 199,
  185, 170, 151, 143. All five intervening rotations between 17190 and 17196 were
  empty. `p6` and `pl` were on the opposing side. The existing `ow → pk` link
  makes the proposed passage `ow → pk → pn`.
- **Embarcadero–Broadway xt → yb.** Counts fell through 257, 222, 149, 68 and resumed
  at 116, 284, 516, 561, 537, 514. Between 15243 and 15251 the corridor held 0, 0,
  0, 0, 1, 7, 0 points. The longer legs gave 13.9 and 14.6 m/s, with footprints
  about 4.3 × 1.7 and 4.3 × 1.6 m. No observed rival occupied the corridor. The
  gap is only 0.557 ms inside the limit, making this the first case to revisit on
  another pass.

### Spot checks

These checks include existing decisions and potential conflicts. A nearby box is
a reason for review, insufficient on its own to reject a continuation.

| Site                 | Cases and observations                                                                                                                                                                        |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Marina–Broderick     | Alongside both proposals, `10 → 1s` and `55 → 5n` kept their linked turns. `nm → o8` failed direction with `nm → o9` nearby. `17b → 17u` stayed rejected.                                     |
| Columbus–Broadway    | Checked `3e → 3i`, `mq → o1`, `1mu → 1o7`, `1r6 → 1rf` and `51d → 52k`. The third had another nearby box and the last had three empty rotations.                                              |
| Embarcadero–Broadway | Alongside the proposal, checked `1l → 2g` with two empty rotations, `8t → d1`, `u6 → u8`, `26k → 2dg` with an extra nearby box and `3u6 → 42g`.                                               |
| Embarcadero–Folsom   | `3l → 45`, `6o → 6z`, `ib → j8` and `kh → kw` had three, three, four and five empty rotations. `32v → 33v` had adjacent traffic. `ew → gf` failed early progress and lacked one count.        |
| Embarcadero–Bay      | Checked `2l → 39`, `99 → cd` and the direction veto at `zv → 117` despite loss of returns. `191 → 1bj` linked near another box. `1p4 → 1s1` had nearby traffic and incomplete reconstruction. |
| Embarcadero–Bryant   | Checked `5s → 62`, `m9 → mk` with two sparse rotations, `179 → 18p` with an extra box, `1ei → 1eo`, `4i9 → 4id` and `71f → 720`.                                                              |

## False-join challenge

[The optional coexistence test](../../../internal/cmd/scene/movements_test.go)
uses two distinct car-labelled tracks observed together on six matching timestamps
within 0.6 s. The second starts within 60 m. Their centres stay at least 2.5 m apart.
Keep 12 observations ending at the first timestamp on one track and 12 starting
at the sixth timestamp on the other. Hide their coexistence, extend the first coast
to the second birth, and screen with a 30 m core at the sensor, excluding weak bodies.
Feed distance failures a deliberately favourable synthetic loss and recovery
(100, 75, 50, 20 then 10, 20, 30, 40, 50, 60). Repeat with the first new width
quartered. Only the test copies change.

A first pass taking one window per ordered pair missed the problem. Across all
windows the initial shadow without the footprint and early progress checks added 20
wrong links across five pairs. The first footprints were 95–110% of settled size.
Columbus contributed `eh → e1` (10) and `3m4 → 3li` (1), Embarcadero–Broadway
`167 → 15l` (5), Bay `cf → cu` (1) and Bryant `ei → ec` (3).

| Site                 | Windows / ordered pairs | Distance failures | Baseline linked windows / pairs | Initial extra | Final extra / narrowed |
| -------------------- | ----------------------: | ----------------: | ------------------------------: | ------------: | ---------------------: |
| Marina–Broderick     |             7,583 / 510 |             5,503 |                        191 / 18 |             0 |                  0 / 0 |
| Columbus–Broadway    |          16,080 / 1,434 |            11,847 |                        321 / 38 |            11 |                  0 / 0 |
| Embarcadero–Broadway |            13,519 / 465 |             9,534 |                        551 / 58 |             5 |                  0 / 0 |
| Embarcadero–Folsom   |             7,231 / 371 |             5,601 |                        478 / 39 |             0 |                  0 / 0 |
| Embarcadero–Bay      |            15,421 / 439 |             9,727 |                        223 / 21 |             1 |                  0 / 0 |
| Embarcadero–Bryant   |            11,786 / 387 |             8,804 |                      1,148 / 83 |             3 |                  0 / 0 |
| Total                |          71,620 / 3,606 |            51,016 |                     2,912 / 257 |            20 |                  0 / 0 |

The existing offline rule linked 2,912 masked windows. These are artificial
counterexamples. They do not establish 2,912 errors in the surveys. The windows
overlap and two concurrent IDs could themselves represent a fractured object.
The final guard added no links in either challenge and retained all three survey
proposals. The same cases informed its design.

Next, test a competitor veto on **existing** links using the last simultaneous
observations and adjacent traffic. Check it against known split turns and queues
of similar cars. Resolve reconstruction mismatches on the older recordings and
repeat on held-out passes with independently labelled continuations and non-matches.
Keep signed turn classification separate from association. A turn-specific motion
model needs positive examples beyond these straight continuations.

## Reproduction and provenance

The base was `3115d103483f95f15210056b8fa46f56a86d77e2` plus the shadow code in
this change. Marina used the retained bumper recording produced at `26909640aeba8adfd3c9bdf9a3ebb8b9ec8b4361`
and its existing online tracks part. The other recordings were produced at
`42c8b39d909e4b077aa355e3cc7a8fae1df77f18`. The existing stamped exporter
`8d91756ae497005a390f8b9b8e84ec4dcd179e27` supplied their private stride-one parts.
The recorded tuning hashes were
`sha256:f0ec48390e82b7e05ae3923c59a5578e89ae8922d4a037218aa853cc7734defe`
at Marina and `sha256:c927ea3afe40a1be0fb1812083763d05a37269c7bfe6fe1098f91866fdec570d`
at the other five junctions. Frame counts and source fingerprints matched. This comparison rescored the same
recorded tracker output twice. No PCAP was rerun and no tuning configuration changed.

| Site                 | Recording ID                           | SHA-256 of VRLOG header and index                                  |
| -------------------- | -------------------------------------- | ------------------------------------------------------------------ |
| Marina–Broderick     | `b3639a51-9d39-4b89-bdc8-1e56dbb69e24` | `a08bb7eb8443cf685185f2014bcfeaf49cb5ae25865446df9859222e03fa21e4` |
| Columbus–Broadway    | `c49a8ff1-f134-4efa-a243-1d2774f4938a` | `07875172a384ccc7c28ef46857fc22da45f0013bd6551e3dcfec03d0b9dee07d` |
| Embarcadero–Broadway | `ba723648-6037-4a1c-8830-29b5ac1b54e1` | `3f5e9cc994b850f6773ae7757c846eb809fac7de7bc79ee8e41997f23e93aab8` |
| Embarcadero–Folsom   | `a6ce20cc-1378-43f3-a771-28c2f08d8d5c` | `bc6411b28a51bfca31af43108a8e178ddd5b52c7a7c1fc82b1685efc8c533ce0` |
| Embarcadero–Bay      | `aa45f16a-16a8-48e8-b48d-ae9e977f500b` | `9f2100bcf8de79bb1b3e980505b643bd70e326af5bd7f233f8691ea886685d00` |
| Embarcadero–Bryant   | `ba8f9b6c-3624-4e3c-8186-aefb27f6cf21` | `532130b038e1c79f6829550ad2aea7d8ca1a89e6eb37b14e56cb272f95b23ba8` |

Evidence remains on the attached LiDAR volume under `work/vv-passage-shadow-1501`.
I used the native Swift batch entry point with cached Debug dependencies and the
Go scene command entry point via a temporary test driver. Local storage limits
precluded a fresh packaged build. The point corridor was a separate read-only
cross-check using the VV reader. The commands below reproduce the decision audit
with a normal `make build-velocity` build and the
[VV batch tool](marina-intersection-movements.md#repeat-the-vv-review-without-a-window).
Set `A` to the VRLOG, `part` to its stride-one online tracks directory, `work` to
a fresh attached-volume directory per site and `x`, `y`, `radius` from the table.

```sh
export LLVM_PROFILE_FILE=/dev/null
./velocity scene movements --x "$x" --y "$y" --radius "$radius" "$part" > "$work/base.json"
/tmp/vv-splits "$A" --audit "$work/base.json" --requests > "$work/requests.json"
go run scripts/lidar_track_defect_clusters.go "$A" \
  < "$work/requests.json" > "$work/counts.ndjson"
/tmp/vv-splits "$A" --audit "$work/base.json" --counts "$work/counts.ndjson" \
  > "$work/cases.ndjson"
./velocity scene movements --x "$x" --y "$y" --radius "$radius" \
  --shadow-splits "$work/cases.ndjson" "$part" > "$work/guard.json"
/tmp/vv-splits "$A" --audit "$work/guard.json" --counts "$work/counts.ndjson" \
  --proposed > "$work/proposals.ndjson"
SHADOW_CONTROL_PART="$part" go test -tags=pcap ./internal/cmd/scene \
  -run '^TestShadowCoexistence$' -count=1 -v
```

In VV open the recording as A, load `guard.json` and the counts in **Compare → Split
review**, then select **Shadow proposals**. Inspect each side of the break on the
shared timeline. Switch back to the rejection list for veto reasons. A second
recording is only needed to check what another tracker actually emitted.

## Competitor guard on five additional junctions

**Keep both guards in shadow.** In the original implementation, the competitor
check withheld 2,155 of 2,394 deliberately wrong links when a competing approach
remained visible. It withheld
none of 17,709 accepted cuts of continuous turns. On the unmodified recordings it
never fired. This is useful evidence about the mechanism, with no measured reduction
in natural false joins yet. Both new recovery proposals have conflicting object labels.

### Two decisions per edge

The [competitor check](../../../internal/lidar/l5tracks/passage_competitor.go)
examines both existing links and `would_link` proposals. It runs after the
recovery check so a veto cannot turn another candidate into a unique match.

For a proposed A → B, a third ID can approach alongside A and disappear before B,
or start after A and depart alongside B. Require three common observed timestamps
at the boundary, steps of at most 0.2 s, and centres at least 2.5 m apart on each.
Use the proposed identity's first or last three observed scans and match the
rival on those exact timestamps, skipping any extra intervening rival observations.
If any of the three timestamps is missing from the rival, withhold the veto for
insufficient common support. A vehicle observed across both sides of the gap is
ineligible. Compare the rival's median body on those scans with the opposite
leg and require a car-sized match.
Its velocity must align with that leg's direction (cosine above 0.8).

Predict the opposite endpoint from both identities over exactly the same interval,
backwards for a competing departure. Require the rival's error to fit within the
opposite body's width and improve on the proposed identity by at least 1 m.
Report the greatest improvement, breaking ties by compact ID. These thresholds
were fixed before scoring the controls. No new identity is assigned to the rival.

The original decision and recovery verdict remain available separately. A
`competitor` record suppresses the link only in the combined projection. VV shows
the rival ID, side, minimum separation and both errors under **Competitor vetoes**.
**Shadow proposals** shows recoveries that survive both guards.

### Recordings and coverage

I chose five complete recordings from different junctions outside the six used for
development. These were retained surveys from the same collection campaign.
The inferred local review centres follow the observed traffic paths. I used the
main direction of moving tracks, the transverse concentration of crossing traffic
and the bends of slower vehicles at Webster and North Point. The areas are
approximate. This is a test on different sites, with no new field collection.
Columbus–North Point and Fulton–Divisadero are assigned to validation in the
[cohort manifest](../../../config/cohorts/cohort-manifest.json). They have now
been exposed to this shadow review; the fixed-threshold controls are not an
untouched future validation set for the competitor rule.

| Site                 | Centre (x, y), radius in m | Rotations |    IDs | Candidates / unbound in VV | Complete / priority windows | Existing links | Distance failures | Recovery / veto |
| -------------------- | -------------------------- | --------: | -----: | -------------------------: | --------------------------: | -------------: | ----------------: | --------------: |
| Marina–Webster–Beach | (4, 46), 14                |    12,020 |  1,811 |                  531 / 112 |                     11 / 11 |              2 |                 2 |           0 / 0 |
| Columbus–North Point | (8, −29), 16               |    11,037 |  2,201 |                  1,694 / 2 |                     31 / 36 |              3 |                12 |           1 / 0 |
| Fulton–Divisadero    | (−6, −15), 15              |    12,098 |  2,889 |                 2,844 / 11 |                     62 / 65 |              9 |                10 |           0 / 0 |
| Lombard–Laguna       | (10, −15), 17              |    23,276 | 11,379 |                14,360 / 73 |                   139 / 180 |             24 |                32 |           1 / 0 |
| Third–Folsom         | (−9, 38), 16               |    12,016 |  5,377 |                  4,926 / 3 |                   153 / 162 |             14 |                45 |           0 / 0 |
| Total                |                            |    70,447 | 23,657 |               24,355 / 201 |                   396 / 454 |             52 |               101 |           2 / 0 |

The Go audit screened the full recordings. VV resolved all 52 original links and
the two proposals. The 201 unbound decisions and 58 incomplete priority windows
limit what can be checked against the returns. The competitor check uses measured
track states independently of the return reconstruction. The recovery check still
requires complete support. Removing optional diagnostics reproduced every original
field on the five sites. Rechecking the six earlier recordings reproduced their
recovery-only audits exactly, including all three earlier proposals.

### Cases reviewed with the native VV reader

The foreground corridor check above covered all 52 existing joins. Eight had
another observed box within the wider search corridor on at least one scan.
Proximity alone cannot determine which vehicle owns a continuation. No competing
ID met the full criteria. I checked these cases and the two new proposals against
recorded positions, times, box dimensions and returns.

- **Marina–Webster–Beach.** `a5 → ao` (+91.3°, 210.86 s) and `gr → hh`
  (+91.5°, 353.56 s) both continued left on the next rotation. Return counts
  went from 23 to 22 and from 14 to 15 respectively before growing to 121 and
  107 within six observations. The narrow first widths of 0.14 and 0.17 m
  expanded to plausible body widths. Both trajectories bent from increasing y
  towards decreasing x. No other observed box occupied either gap. `gx → hp`,
  `pa → pl` and `p0 → pl` failed direction checks.
- **Columbus–North Point.** The new `12w → 12z` edge at 709.773829 s extends
  `12m → 12w`. The 0.500362 s gap had 5, 0, 0, 0 foreground points between
  endpoints. Counts fell from 71 to 15 and recovered from 10 to 42. The old
  error was 4.65 m, settled error 1.38 m and lateral error 0.36 m. The chain
  projects straight (+3.72°). Five pedestrian labels on `12z` conflict with
  the vehicle-sized path. `12u` moved away on a different line. Existing links
  `id → ii` and `im → ir` survived. `7v → 85` failed direction despite a large
  change in return count.
- **Fulton–Divisadero.** `4g → 4r` (−77.5°, 66.20 s) continued right. The
  intervening rotation was empty. Counts fell from 1,062 to 164 and recovered
  from 20 to 818. The path progressed towards decreasing y then decreasing x.
  `43` remained ahead. The early leg carried mixed labels, so this is a
  plausible continuation with weaker evidence than the two Webster turns.
  `ao → ay` had a nearby box. `m1 → mm`, `sg → sn` and `119 → 128` had
  empty scans in the corridor.
- **Lombard–Laguna.** `5v9 → 5vf` at 1543.164925 s extends `5uw → 5v9`.
  Both intervening scans were empty over 0.300082 s. Counts fell from 177 to
  26 and recovered from 45 to 237. Birth, settled and lateral errors were
  4.50, 1.76 and 0.63 m. The longer legs gave 10.2 and 10.1 m/s. `5vi`
  emerged 12.6 m behind along the path and failed direction. The projected
  chain remains partial with conflicting labels and unknown movement. Retain
  it for review. Nearby boxes also occurred at `2gt → 2hj`, `4ld → 4lg`,
  `5d5 → 5dc`, `5ud → 5un` and `6hl → 6hu`.
- **Third–Folsom.** Nearby boxes at `cz → dt` and `fj → fq` did not establish
  competing paths. `dt → e4` followed the first link. `fo → gb` and
  `3rl → 3s1` each crossed six empty scans. Only the latter chain was
  classified straight.

Both new proposals are consistent with a change of visible face. Neither is a
validated vehicle identity or an additional confirmed turn. The three existing
linked turns survived. Independent physical labels are unavailable.

### Negative and positive controls

The [Go controls](../../../internal/cmd/scene/movements_test.go) keep the original
blind masking test above. With both sources removed there is no third ID to
distinguish the cars. All 2,394 false links in that blind test remained. In a
second test, retain up to 12 observations of the other car through the last scan
of A as an expired third ID. Give the guard no later observations from that ID.
This isolates the effect of a visible competitor on exactly the same wrong edge.
The separate recovery rule added zero links in 52,465 distance failures, including
the repeat with a narrowed first box.

For positive controls, take intact single-ID car passages classified left or right.
Cut at every observation inside the junction with at least six observations per leg.
Resume one to five observed steps later within 0.6 s. Keep the original neighbours
and ask whether the competitor check would veto a baseline link between the two
pieces. This tests retention conditional on acceptance. It cannot establish that
the original rule joins every genuine turn.

| Site                  | Masked windows | Baseline wrong links | Withheld / remaining with rival | Intact turns / with accepted cuts | Cuts / accepted | Accepted cuts lost |
| --------------------- | -------------: | -------------------: | ------------------------------: | --------------------------------: | --------------: | -----------------: |
| Marina–Webster–Beach  |          3,617 |                   99 |                          92 / 7 |                             3 / 3 |       545 / 430 |                  0 |
| Columbus–North Point  |          1,631 |                   12 |                          12 / 0 |                           17 / 15 |   5,611 / 3,805 |                  0 |
| Fulton–Divisadero     |          6,831 |                  217 |                        191 / 26 |                           15 / 13 |   4,844 / 2,561 |                  0 |
| Lombard–Laguna        |         39,689 |                1,551 |                     1,381 / 170 |                           52 / 47 | 16,969 / 10,319 |                  0 |
| Third–Folsom          |         13,101 |                  515 |                        479 / 36 |                             4 / 3 |       817 / 594 |                  0 |
| Five additional sites |         64,869 |                2,394 |                     2,155 / 239 |                           91 / 81 | 28,786 / 17,709 |                  0 |
| Six earlier sites     |         71,620 |                2,912 |                     2,740 / 172 |                         117 / 111 | 29,431 / 24,444 |                  0 |

The five-site controls cover 4,723 ordered pairs. The 2,394 baseline links came
from 249 pairs. Repeated windows share observations. A 90.0% reduction in this
visible-competitor challenge is not a field false-join rate. The baseline already
missed 11,077 turn cuts and ten turns yielded no accepted cut. Prioritise review
of these misses and the 170 residual Lombard control links before changing any
gate. Obtain independently adjudicated examples of real identity swaps and
similar vehicles turning together before enforcement.

### Repeat the competitor comparison

The recorded totals above use the initial competitor implementation
(`11a2612b29b1b75638265cf4e739df9060cb8c18` on base
`63cbde3f932a344b358b07c9462b892e49ddd3c8`). The subsequent timestamp-matching
fix handles one identity missing an intervening observation, validated with
synthetic regression tests in both directions. The repeat of the archived
controls at the corrected implementation is reported separately below.
All five recordings used producer
`42c8b39d909e4b077aa355e3cc7a8fae1df77f18` and recorded tuning hash
`sha256:c927ea3afe40a1be0fb1812083763d05a37269c7bfe6fe1098f91866fdec570d`.
I used the stamped exporter and test driver described above, the native VV batch
tool and stride-one online tracks. The arms shared the same observations. No
tracker tuning, PCAP playback or public asset changed. The local evidence directory
is `work/vv-competitors-1502` on the attached LiDAR volume.

| Site                 | Recording ID                           | SHA-256 of VRLOG header and index                                  |
| -------------------- | -------------------------------------- | ------------------------------------------------------------------ |
| Marina–Webster–Beach | `2768a9bf-1323-4150-ad46-1f1151c7bc44` | `4e95010dc50a25f88b5affc1364859d7b1f2f51ac2ce6f4298145e79fd0226b4` |
| Columbus–North Point | `28d76fba-c4ad-46dc-93f8-db3a290d6fa2` | `d635f9e1b8b8918631bec7c63db8fe519de038b7a70460af27707f3561aab15f` |
| Fulton–Divisadero    | `052efbe2-b2bc-44de-8281-9d850a124786` | `4665f5fa1d8b4751347d073d5630d0dd99ca5054c991bcf44652ce886d0f5b0d` |
| Lombard–Laguna       | `ad42d43c-e80d-4e5a-8a79-be0e27f75091` | `a9e3cb82316e03bae6fe9126ef2b8d8e2aec9536a9356256df12e9ce8af25a33` |
| Third–Folsom         | `87bdb61e-a08f-4f11-86d1-7171cd07b199` | `f7c78bab49397ac8b4bedc4e2d38d599fc3240337c19d1a0aea3bea91a81d264` |

Run the [audit commands](#reproduction-and-provenance) with the new build, then
check the vetoes and both controls using the same junction coordinates.

```sh
/tmp/vv-splits "$A" --audit "$work/guard.json" --counts "$work/counts.ndjson" \
  --competitors > "$work/vetoes.ndjson"
SHADOW_CONTROL_PART="$part" SHADOW_JUNCTION="$x $y $radius" \
  go test -tags=pcap ./internal/cmd/scene -run '^TestShadow(Coexistence|TurnContinuations)$' -count=1 -v
```

### Repeat after the timestamp review fix

The same stride-one track parts were used to repeat both controls at
`f46c0b558d1a77acfc10a50e43ab0d57046bd008`, using the junction centres and radii
above. Each site's masked windows, baseline-accepted links, total turn cuts and
accepted turn cuts were unchanged. No accepted turn was lost, and every blind
masking and recovery-only assertion still passed.

| Site                  | Original vetoes | Revised vetoes | Additional vetoes |
| --------------------- | --------------: | -------------: | ----------------: |
| Marina–Webster–Beach  |              92 |             93 |                 1 |
| Columbus–North Point  |              12 |             12 |                 0 |
| Fulton–Divisadero     |             191 |            193 |                 2 |
| Lombard–Laguna        |           1,381 |          1,399 |                18 |
| Third–Folsom          |             479 |            482 |                 3 |
| Five additional sites |           2,155 |          2,179 |                24 |
| Marina–Broderick      |             181 |            181 |                 0 |
| Columbus–Broadway     |             305 |            306 |                 1 |
| Embarcadero–Broadway  |             516 |            520 |                 4 |
| Embarcadero–Folsom    |             440 |            440 |                 0 |
| Embarcadero–Bay       |             213 |            215 |                 2 |
| Embarcadero–Bryant    |           1,085 |          1,099 |                14 |
| Six earlier sites     |           2,740 |          2,761 |                21 |

The five additional sites withheld 2,179 of 2,394 simulated wrong links and
the six earlier sites withheld 2,761 of 2,912. Zero losses occurred among the
17,709 and 24,444 baseline-accepted turn cuts respectively. These are the same
correlated synthetic interventions, not new independent labels. The natural
link audits and the VV reconstruction report above have not been regenerated
after the timestamp fix. No PCAP replay, configuration adoption, new field
capture or public export took place. Keep the guard in shadow.

The [four-arm follow-up](passage-turn-comparison.md) repeated the natural link
audits with timestamp matching and checked the body and curve extensions on
the same eleven recordings.
