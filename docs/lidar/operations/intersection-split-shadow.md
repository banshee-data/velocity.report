# Split recovery in shadow across six intersection surveys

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
