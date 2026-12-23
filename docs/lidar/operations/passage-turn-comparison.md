# Body continuity and curved paths at eleven junctions

**Keep both extensions in shadow.** They recovered 5,465 more simulated cuts on
continuous turning tracks. Neither changed a join on the original recordings.
That difference matters more than the improvement on the controls.
The [subsequent face comparison](#face-comparison-on-arrow-worker) added one
possible continuation outside the junction and no new turn.
The [partial visibility study](#partial-visibility-on-five-fresh-surveys) found
one plausible continuation at Lombard and no additional links at five fresh sites.
The [delayed return check](#delayed-return-recovery-at-howard) found two
apparently stable steps at Howard that still missed the approach path.
The [surface comparison](#surface-continuity-and-delayed-negative-controls)
found too little evidence of a consistent rear surface in both cases.
The [queue and shared-path controls](passage-queue-controls.md) test
the same policy on three further recordings with separate membership checks.

## Question and decision

Can earlier complete views of the vehicle and the geometry of a bend help reconnect
a split turn without joining different vehicles? The
[previous study](intersection-split-shadow.md) found that a large share of missed
turns failed a size check before reaching the direction check.

The comparison below measures offline passage identity. All four arms share the
same observed positions, boxes, velocities, classes and timestamps. The original
track IDs, movement counts, trails, speed estimates and coasts are unchanged.
There are no invented observations across a gap. This study cannot establish a
change in live jitter or speed accuracy. It uses look-ahead and does not measure
live association latency.

## Arms and safeguards

| Arm | Name in VV audit      | Rule                                                                                                                                               |
| --- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| A   | `baseline`            | Existing offline passage decision                                                                                                                  |
| B   | `recovery_competitor` | A plus the return-collapse recovery and timestamp-matched competitor check from [#1503](https://github.com/banshee-data/velocity.report/pull/1503) |
| C   | `body`                | B plus alternative body support on `weak_body` or `different_body` rejections, retaining the baseline direction test                               |
| D   | `curve`               | C plus a signed bend test, also considering `direction` rejections                                                                                 |

The [study manifest](../../../config/experiments/passage/study.json) fixes all
four arms, parameters, input digests and junctions. The
[L5 implementation](../../../internal/lidar/l5tracks/passage_turn.go) requires
six observations on each leg, a positive gap of at most 0.55 s inside the original
coast, and four observed centres on each side with adjacent intervals at most
0.2 s. Exclude the two boxes closest to each boundary. Require three or more
car-sized boxes on each leg within two seconds of its endpoint. Compare median
dimensions with the existing length, width and height tolerances. Selecting
complete boxes can itself bias the estimate towards vehicle geometry.

Estimate each leg's motion independently from displacement over its four endpoint
observations and actual elapsed time. Both predictions across the gap must miss
by at most 0.65 m. Require at least 0.1 m of displacement. A preliminary run used
endpoint filter velocities and accepted 46,591 and 46,770 cuts in C and D. A
synthetic split inherits velocity from the intact track while a genuine birth can
start at zero. I discarded those estimates and repeated all arms with leg-local
displacements. No numeric threshold changed.

For a curved path, require both 3 m chords. The signed heading changes from
ingress to bridge and from bridge to egress must have the same sign and differ
by at most 30°. The local bend must be 15–85°. Divide the distance between chord
midpoints along the three segments by the absolute bend in radians to estimate
a radius of at least 3 m. This is a local consistency test. Movement classification
still uses the longer approach and departure outside the junction core.

Reserve accepted, ambiguous and competing endpoints before accepting another
link. Require uniqueness in both directions and apply the competitor check.
Existing decisions remain visible beside the projected chain. The recovery
test in B still requires reconstructed returns. C and D use observed track
geometry on separate rejection classes.

## Original recordings

I used the native VV batch reader on all 11 full stride-one recordings. There
were 150,199 foreground rotations. VV checked identical source fingerprints,
junctions, raw movements, original passages and edge lists before comparing
the arms. It bound every selected link to the native filter record. Some
other rejected candidates remain unbound as detailed in the earlier report.

| Measure                        |   A |   B |   C |   D |
| ------------------------------ | --: | --: | --: | --: |
| Links after projection         | 104 | 109 | 109 | 109 |
| Existing linked turns retained |   9 |   9 |   9 |   9 |
| New linked turns               |   0 |   0 |   0 |   0 |
| Competitor vetoes              |   0 |   0 |   0 |   0 |

The nine linked turn edges were Marina–Broderick `10 → 1s` and `55 → 5n`,
Webster `a5 → ao` and `gr → hh`, Fulton `4g → 4r`, Columbus–Broadway
`4dr → 4gt`, Embarcadero–Bay `1p4 → 1s1` and Embarcadero–Broadway
`1l → 2g` and `1a9 → 1bd`. These are movement classifications with
recorded observations, without independent physical labels.

B reproduced all eleven retained audits after removing the arm label. Its five
proposals remained identical in C and D. Marina `47 → 4u` and `pk → pn`,
Embarcadero–Broadway `xt → yb` and Columbus–North Point `12w → 12z`
project straight. Lombard `5v9 → 5vf` remains partial. The latter two sites
have conflicting class evidence. The [earlier review](intersection-split-shadow.md)
records the return counts and at least five individual checks per site.

Of 447 natural edges reaching D's additional checks, 374 lacked compatible
body support and 73 failed the motion check. **No natural edge reached the new
curvature test.** The smallest maximum error across the two predictions was
1.518 m at Third–Folsom `292 → 297`, followed by 1.553 m at Bryant
`5nk → 5nu` and 1.800 m at Lombard `2bs → 2by`. Review the actual returns
and face changes at those boundaries before relaxing the threshold. The
unmodified recordings establish no additional false join by C or D relative
to B. They cannot certify the inherited links or measure absolute precision.

## Turning controls

Start with one continuous car ID classified left or right. Mask a gap inside
the core, retaining six or more observations on either side. Use one to five
observed intervals up to 0.6 s. The original ID supplies the continuity proxy.
Recheck the cut edge with neighbours available for the competitor veto. This
is a pair test, without reassigning the entire surrounding scene. No artificial
loss counts are supplied for these turns.

| Site                 |   Cuts | A and B accepted |      C |      D | Distinct original turns with an accepted cut, A → D |
| -------------------- | -----: | ---------------: | -----: | -----: | --------------------------------------------------: |
| Marina–Broderick     |  4,525 |            3,877 |  4,184 |  4,184 |                                             21 → 21 |
| Columbus–Broadway    |  3,899 |            3,473 |  3,670 |  3,670 |                                             17 → 17 |
| Embarcadero–Broadway | 13,835 |           11,721 | 12,720 | 12,743 |                                             55 → 56 |
| Embarcadero–Folsom   |  6,136 |            4,726 |  5,050 |  5,071 |                                             14 → 15 |
| Embarcadero–Bay      |    841 |              574 |    782 |    782 |                                               3 → 4 |
| Embarcadero–Bryant   |    195 |               73 |    150 |    150 |                                               1 → 1 |
| Marina–Webster–Beach |    545 |              430 |    519 |    519 |                                               3 → 3 |
| Columbus–North Point |  5,611 |            3,805 |  4,826 |  4,976 |                                             15 → 16 |
| Fulton–Divisadero    |  4,844 |            2,561 |  3,571 |  3,588 |                                             13 → 14 |
| Lombard–Laguna       | 16,969 |           10,319 | 11,329 | 11,339 |                                             47 → 49 |
| Third–Folsom         |    817 |              594 |    594 |    596 |                                               3 → 3 |
| Total                | 58,217 |           42,153 | 47,395 | 47,618 |                                           192 → 199 |

Acceptance increased from 72.41% to 81.41% to 81.79%. C added 5,242 cuts
and D added 223 more. No baseline-accepted cut was lost. The 10,599 remaining
misses include nine of the 208 source turns with no successful cut. Repeated
cuts on one vehicle are correlated. The largest additional gain from the curve
check came at North Point (150 of 223).

### Seven previously missed source turns

These IDs had no accepted cut under A or B. All seven acquired coverage in C.
The final column counts successful cuts including body recoveries.

| Site                 | ID    | Signed movement |   C |   D |
| -------------------- | ----- | --------------- | --: | --: |
| Columbus–North Point | `14t` | Left +132.2°    | 576 | 604 |
| Fulton–Divisadero    | `1he` | Right −79.6°    |  54 |  58 |
| Lombard–Laguna       | `yd`  | Right −76.9°    |  30 |  30 |
| Lombard–Laguna       | `66h` | Right −76.3°    |  19 |  19 |
| Embarcadero–Broadway | `314` | Right −72.7°    | 284 | 284 |
| Embarcadero–Folsom   | `1v0` | Left +79.3°     |  35 |  35 |
| Embarcadero–Bay      | `1br` | Left +86.5°     | 190 | 190 |

VV checked the first improved cut per source ID and recovery method. All 106
examples (91 body, 15 curve) resolved to the same unique observed native ID at
both endpoints within 1 cm. The native positions support the continuity proxy.
A tracker could already have switched identities inside a continuous ID.

## False-join challenge

Use two distinct car-labelled tracks simultaneously observed at least 2.5 m apart
at six matching times. Retain 12 observations ending on one and 12 beginning on
the other. Vary the artificial break from one to five intervals. Include weak
bodies in this challenge. This expands the earlier five-interval cohort, so its
totals differ from #1503. Supply an adverse synthetic return-collapse cue for
distance failures. Score once with all competing evidence hidden, then retain
the second vehicle's earlier approach as a separate expired ID.

| Site                 | Windows | A wrong links | B, C and D wrong links with rival |
| -------------------- | ------: | ------------: | --------------------------------: |
| Marina–Broderick     |  31,340 |           432 |                                13 |
| Columbus–Broadway    |  73,404 |           973 |                                31 |
| Embarcadero–Broadway |  69,196 |         1,316 |                                84 |
| Embarcadero–Folsom   |  31,964 |         1,301 |                               112 |
| Embarcadero–Bay      |  75,602 |           522 |                                14 |
| Embarcadero–Bryant   |  56,205 |         2,921 |                               108 |
| Marina–Webster–Beach |  14,365 |           250 |                                 9 |
| Columbus–North Point |  12,396 |            19 |                                 0 |
| Fulton–Divisadero    |  31,017 |           739 |                                50 |
| Lombard–Laguna       | 166,022 |         4,233 |                               388 |
| Third–Folsom         |  50,101 |         1,294 |                                61 |
| Total                | 611,612 |        14,000 |                               870 |

All four arms linked the same 14,000 wrong windows with the competing approach
hidden. With that approach present, B withheld 13,130. Neither C nor D added
any false joins in either condition. The remaining 870 include 388 at Lombard.
Two separate IDs can belong to one fractured object. These are deliberate
counterexamples, not a field error rate.

## Reproduction and next run on arrow-worker

The base is `c0cef1ca050d09eec5aa3cfe816ad4dafc20c9c9` plus the implementation
in this change. The manifest SHA-256 is
`fd20c94bab76642723f68ec091213b92c4127db154d588b736478fe53025d0b1`.
The [six-site provenance](intersection-split-shadow.md#reproduction-and-provenance)
and [five-site provenance](intersection-split-shadow.md#repeat-the-competitor-comparison)
identify the VRLOGs, producers and recorded tuning. No pipeline parameters changed.
All eleven sites have been seen during development. The validation assignments in the
[cohort manifest](../../../config/cohorts/cohort-manifest.json) do not make these
examples an untouched qualification set.

The [batch entry point](../../../internal/cmd/scene/passage_study_test.go) ran on
macOS. Its repeat produced 55 byte-identical local files, comprising four audits
and one control sample file per site. The native VV comparison used cached Debug
dependencies. No interactive Metal session or new PCAP replay was required.
Evidence remains on the attached volume under `work/vv-four-passage-arms-1503`.
The Linux run was pending at this stage. The follow-up below records its outcome.

### Worker hand-off

1. Pin the reviewed commit and record `git rev-parse HEAD`, `go version` and the
   manifest digest. Use a clean checkout with Go and libpcap installed. Use the
   [worker storage preflight](../../platform/operations/worker-hygiene.md) and a
   unique run directory under `/srv/banshee/evidence/`. Retain the configured free
   space floor. Keep the original evidence on the attached volume.
2. Stage verified local copies under `$run/inputs/<site>/` for every short site
   name in the manifest. Include `part/header.json`, `part/index.json`,
   `part/frames/chunk_*.ndjson.gz` and `cases.ndjson`. The latter is the VV case
   export with reconstructed counts for that recording. Use the original
   `*-final.ndjson` from the six-site run and `*-cases.ndjson` from the five-site
   run. The input payload is 108,520,443 bytes. Resolve local links when staging.
   Neither NAS mounts nor remote paths belong in the working set.
3. Verify each site before scoring. Its pin is SHA-256 over the concatenated binary
   SHA-256 digests of header, index, sorted frame chunks and case file, in that
   order. A changed input, missing case file, empty control cohort, lost accepted
   turn or new false link fails the run. Preserve failed attempts. The output
   directory must be new.
4. Run one site at a time from the repository root. The batch command runs them
   serially. The local repeat used about 78 MiB of output space.

```sh
set -eu
: "${run:?set an absolute, worker-local run directory}"
export PASSAGE_ROOT="$run/inputs" PASSAGE_OUTPUT="$run/audits"
go test -tags=pcap ./internal/cmd/scene -count=1 -timeout 1h \
  -run '^Test(AllPassageSites|PassageStudyManifest)$' -v > "$run/study.log" 2>&1
```

Return the private audits to the attached volume. On macOS build the
[VV batch tool](marina-intersection-movements.md#repeat-the-vv-review-without-a-window)
at the same commit. For each site set `A` to its original VRLOG and `site` to
the short name. Compare selected edges, signed classes and unresolved controls
with the local reference. Investigate every difference before interpreting it.

```sh
export LLVM_PROFILE_FILE=/dev/null
/tmp/vv-splits "$A" --study "$run/audits/$site" > "$run/$site-vv.ndjson"
```

VV refuses mismatched source headers, junctions, original movements and edge
lists. Inspect any row with `bound: false` and the unresolved example list on
standard error. In **Compare → Split review**, open an arm's JSON against the
same recording. **Shadow proposals** shows proposed chains. **Rejected** exposes
body support, forward and reverse errors, local bend and estimated radius where
available. The CLI comparison is offline and does not modify the recording.

For an exploratory recording outside this frozen batch, use the same policy
with `velocity scene movements`. Supply a verified stride-one online part and
its matching VV case file. Set the junction in sensor metres before comparing.
The single-arm command checks the recording binding. Only the batch entry point
also verifies the frozen input digests.

```sh
./velocity scene movements --x "$x" --y "$y" --radius "$radius" \
  --passage-study config/experiments/passage/study.json --arm curve \
  --shadow-splits "$cases" "$part" > "$work/curve.json"
```

Use `body` or `recovery_competitor` for C or B. For A select `baseline` and
omit `--shadow-splits`. With no study options the original CLI remains available.

### Draft results PRs for discussion

Use a separate ordinary branch per worker run. The
[connected harness publisher](../../platform/operations/experiment-harness.md#notes-and-connected-publication)
can merge a completed machine note. Keep that publisher disabled for this review.
This study uses an explicit Go batch test, outside the unattended queue.

On a clean review workstation, start from the reviewed code on main. Create a
branch such as `review/passage-turns-<run-id>`. Author a short Markdown section
in this report and a new pending devlog fragment. Include the pinned revision,
manifest hash, platform, per-arm table, newly recovered and lost IDs, unresolved
examples and a recommendation. Link the comparison to the implementation PR.
Never stage audits, logs, generated tables or row-level evidence. With `branch`
and `fragment` set to the chosen branch and new fragment path, review and open
a draft using the existing authorised GitHub session.

```sh
git add docs/lidar/operations/passage-turn-comparison.md "$fragment"
git diff --cached --check
git diff --cached
make check-no-results check-devlog check-agent-doc-links
git commit -m "[ai][docs] Compare arrow-worker passage results"
make check-no-results
git push -u origin "$branch"
gh pr create --draft --base main --head "$branch" \
  --title "Compare arrow-worker passage results" \
  --body "Review the measured differences and unresolved turns before deciding on any tracker change."
```

Keep the PR open for discussion. A separate adoption change would need independent
labels for natural splits, queues and adjacent turns. Prioritise a face-aware
position comparison at the three nearest motion failures above, with the same
false-join controls. The present results give no basis for widening the distance
gate or changing live assignment.

## Face comparison on arrow-worker

Could an observed vehicle edge remain consistent across the filter jump? I
reviewed the three closest failures above with VV, then ran the same eleven
recordings and both sets of controls on arrow-worker. **Keep the face check in
shadow.** It proposed one plausible continuation at Bryant, outside the junction
core. It added no naturally split turn.

### What moved at the break

Each pair spans one rotation. VV matched all thirty samples to the original
observed IDs and the previously reconstructed L4 clusters by recording, time,
rotation, cluster ID and measured position. I projected the cluster members
onto the direction from the first to the last observed position in each ten-scan
window. The rear and front extents below are the minimum and maximum along that
axis. Occlusion and changing point density can shift either extremum. They are
evidence about the visible surface, without a fixed physical landmark.

| Site and IDs                   | Last and first rotations | Returns  | Filter step | Rear / front step | Centre errors | Face errors   | Shadow result         |
| ------------------------------ | ------------------------ | -------- | ----------: | ----------------- | ------------- | ------------- | --------------------- |
| Third–Folsom `292 → 297`       | 167787 → 167788          | 25 → 43  |        2.22 | 0.45 / 1.86       | 1.518 / 1.398 | unavailable   | Insufficient support  |
| Embarcadero–Bryant `5nk → 5nu` | 146334 → 146335          | 107 → 85 |        2.06 | 0.82 / 1.83       | 1.553 / 1.348 | 0.215 / 0.143 | Propose trailing face |
| Lombard–Laguna `2bs → 2by`     | 77606 → 77607            | 61 → 169 |        2.21 | 0.93 / 1.84       | 1.656 / 1.800 | 0.704 / 0.529 | Withhold leading face |

All distances are metres. Errors give forward then reverse prediction residuals
over the measured time gap. The filter step uses the scene positions rounded to
centimetres. The face comparison uses the published box, separately from the
cluster-member check.

- **Third**, at 663.865061 s. The rear extent moved 2.88 m on the next scan and
  later moved backwards. The box axis on rotation 167784 had absolute alignment
  0.9779 against a minimum of 0.98. There was another observed ID, `28c`, as
  close as 2.91 m and present across the break. It warrants inspection for
  occlusion. The evidence does not establish a shared detection.
- **Bryant**, at 1082.629194 s. The rear extent advanced 0.57–0.73 m on the
  neighbouring intervals, with 0.82 m across the break. The leading extent
  jumped 1.83 m. Within-leg drift of the trailing box face was 0.057 m. No
  other observed track centre came within 9 m across the ten scans. The incoming
  class evidence conflicts. The projection is a car with unknown movement and
  the break lies 31.37 m from the junction centre. This is consistent with
  one vehicle whose visible surface changed. Independent identity remains open.
- **Lombard**, at 609.365394 s. Returns fell from 244 to 61 before the break.
  The front extent moved backwards by 0.13 m and then advanced 1.84 m.
  The chosen face drifted 0.316 m within the legs and failed the forward test by
  0.054 m. Keep it unresolved. Relaxing the gate on this example would use the
  same observation for tuning and evaluation.

### Fifth arm

Arm E runs after D. It only reconsiders motion failures produced in the same
audit, preserving linked, disputed and competitor-vetoed endpoints. Require a
gap of at most 0.15 s and aligned 3 m approach and departure chords. Use the
published box centre, length and yaw for four observed scans on each leg.
Reject missing centres, lengths outside 2.5–6.5 m, offsets from the filter
greater than half a length and axes with absolute alignment below 0.98.
Resolve a yaw flip by orienting each box in the direction of travel.

Compute the two longitudinal face midpoints. For each end, predict the two
interior samples on each leg from its outer samples and actual times. Choose
the end with the smallest worst error across the legs, breaking ties in favour
of the trailing end. This choice uses no cross-gap error. Require positive
progress on each leg, at most 0.35 m of within-leg drift, at least 0.10 m of
movement across the break for both the filter and the chosen face, directional
agreement and the existing 0.65 m bound on both predictions. Check uniqueness
and competing tracks again. No face is substituted into a recorded track.

### Results from the eleven recordings

| Measure                           |      A |      B |      C |      D |      E |
| --------------------------------- | -----: | -----: | -----: | -----: | -----: |
| Projected links                   |    104 |    109 |    109 |    109 |    110 |
| Original linked turns retained    |      9 |      9 |      9 |      9 |      9 |
| Accepted simulated cuts of 58,217 | 42,153 | 42,153 | 47,395 | 47,618 | 47,618 |
| Source turns represented of 208   |    192 |    192 |    199 |    199 |    199 |
| Wrong links with rival visible    | 14,000 |    870 |    870 |    870 |    870 |
| Wrong links with rival hidden     | 14,000 | 14,000 | 14,000 | 14,000 | 14,000 |

Of D's 73 natural motion failures, 66 failed the time or direction requirements,
five lacked face support, one exceeded the prediction tolerance and one passed.
Only Bryant gained a link. The nine original turn links survived. The per-site
control results for E exactly match D above. Testing each of the 611,612 negative
windows found no additional false join against D with or without the rival.
These are artificial challenges. Bryant is a new unlabelled link, so the change
in physical false joins remains unknown.

A development run accepted 12 more simulated cuts, all on North Point `14t`.
In the first example at 780.573834–780.673736 s the filter moved only 0.078 m
and both observations carried pedestrian labels, although the full passage
was classified as a car. A motion rejection covers insufficient progress as well
as excess prediction error. The first face check inadvertently allowed the former
through. I restored the 0.10 m requirement for the filter and required the same
progress from the selected face. Two regression cases cover those failures.
The final worker repeat removed all twelve gains without changing a natural
decision. No frame was filled and no original observation changed.

The serial batch took 44.97 s on arrow-worker after setup. VV checked the
transferred audits against the original recordings on macOS. All selected links
bound to observations, as did all 106 control examples. The earlier four arms
retained their decisions and classes across platforms. Small floating-point
differences were below 0.00000001 in the reported units. This is a repeat on
development data using the native batch reader. It gives no live latency,
interactive rendering or independent physical validation.

### Reproduce the worker run

The worker ran the Go study on Linux amd64 using Go 1.27.4 and libpcap 1.10.5
with four Go execution threads. I staged the required source directories from
`c3f8d7e5b22eef5fa974684f5c678e536ba1ce78` and verified the changed Go sources,
tests and configuration against the review branch by SHA-256. The
[face manifest](../../../config/experiments/passage/face.json) has SHA-256
`1353697028197ad481635829876f41eadbe578f9616880d7b6d5a4e9e4088d1e`.
The [four-arm manifest](../../../config/experiments/passage/study.json) is
unchanged. The new manifest appends `face` and adds `face.max_gap_s`,
`face.min_alignment` and `face.max_drift_m`. A test requires identical junctions,
input pins and original policy. The checked run is
`vv-face-1509-c3f8d7e5b/minimum` under the worker evidence root. Its private
audits and VV checks stay on the attached volume under `work/vv-face-1509/minimum`.

Use the [worker hand-off](#worker-hand-off) above with a new output directory.
After staging the pinned inputs and Go dependencies, run the following from the
repository root on arrow-worker.

```sh
set -eu
: "${run:?set an absolute worker-local run directory}"
export PASSAGE_FACE=1 PASSAGE_ROOT="$run/inputs" PASSAGE_OUTPUT="$run/audits"
GOMAXPROCS=4 GOPROXY=off go test -tags=pcap ./internal/cmd/scene -count=1 -timeout 1h \
  -run '^Test(AllPassageSites|PassageStudyManifest|FaceManifest)$' -v > "$run/study.log" 2>&1
```

Verify the transferred audit checksums. On the Mac, use the same VV build for
each recording. For the single-pair example set `A` to the Bryant VRLOG and
`counts` to its L4 witness file. Replace the pair and site together to inspect
the other two breaks. The pair command requires one uniquely bound decision.

```sh
/tmp/vv-splits "$A" --study "$run/audits/$site" --face > "$run/$site-vv.ndjson"
/tmp/vv-splits "$A" --audit "$run/audits/bryant/face.json" \
  --counts "$counts" --pair 5nk 5nu > "$run/bryant-face.ndjson"
```

For a new recording, use the single-arm command above with
`--passage-study config/experiments/passage/face.json --arm face`.
Load the resulting audit in **Compare → Split review** to see the chosen end,
drift and both sets of prediction errors. Missing face measurements remain absent.

### Recommendation

Review Bryant against an independently labelled passage. Include stopped vehicles,
adjacent traffic like Third and weakening returns like Lombard in the next unseen
cohort. Keep at least five individual checks per site, including rejected links.
An independent review should resolve vehicle identity and junction movement
separately. There is no evidence here to change the live tracker or increase its
distance tolerance.

## Partial visibility on five fresh surveys

**Keep the check in shadow.** At Lombard the rear of the visible cluster moved
consistently while the front disappeared and returned. This supports one possible
continuation. At Third the next rotation contradicted an apparently good match.
Neither case establishes a recovered turn. The five additional surveys supplied
no new link and no evidence for relaxing the motion tolerance.

### What VV measured

Can the visible part of a cluster explain a sudden jump of the estimated centre?
I used VV's native Split review reader at stride one. I matched filter observations
to the recorded foreground returns using the cluster ID, rotation, timestamp and
reconstructed mean. I examined four measured rotations before each break and
six after it. These are observed extents along a shared direction of travel.
A moving end of the visible surface can differ from the physical bumper.

| Site and pair              | Last and first rotation | Returns at first, last, birth and sixth | Span growth (m) | Rear step (m) | Forward / reverse / next errors (m) | Shadow decision           |
| -------------------------- | ----------------------- | --------------------------------------- | --------------: | ------------: | ----------------------------------- | ------------------------- |
| Lombard–Laguna `2bs → 2by` | 77606 → 77607           | 244, 61, 169, 602                       |           0.960 |         0.885 | 0.287 / 0.386 / 0.228               | Propose, movement unknown |
| Third–Folsom `292 → 297`   | 167787 → 167788         | 36, 25, 43, 68                          |           1.501 |         0.825 | 0.154 / 0.065 / 2.185               | Withhold, nearby track    |
| Third–Folsom `2rk → 2rx`   | 169516 → 169517         | 37, 15, 16, 55                          |               — |             — | —                                   | Insufficient returns      |
| Howard–6th `16p → 16s`     | 128626 → 128627         | 148, 39, 24, 127                        |           0.804 |         1.702 | 1.045 / 0.893 / 0.414               | No immediate rebound      |
| Howard–6th `19q → 19v`     | 128883 → 128884         | 159, 43, 23, 87                         |           0.733 |         1.934 | 1.136 / 1.245 / 0.135               | No immediate rebound      |
| Howard–6th `17n → 1cj`     | 129236 → 129237         | 216, 40, 8, 83                          |               — |             — | —                                   | Insufficient returns      |

Lombard's centre missed by 1.656 m forward and 1.800 m in reverse. The leading
box face still missed by 0.704 m forward. The cluster lost 75% of its returns
while its reported box length held at 3.80 m for the last two rotations.
Its lateral median varied by just 0.145 m over the window. The measured rear
passed all three motion checks without increasing the 0.65 m tolerance.

At Third, `28c` remained visible only 2.908 m away. That observation is consistent
with an obstruction, though it does not establish who occluded whom. The return
loss was only 30.6%. Even without a neighbour veto, the following rear position
missed by more than two metres. An algorithm that used the two predictions at
the break alone would miss that warning. The length dropped from 5.64 m to
3.58 m on that next rotation. Both sites informed the design.

### The sixth arm

The [partial policy](../../../config/experiments/passage/partial.json) keeps
A–E and adds F, `partial`. It only reconsiders E's `face_motion` and
`face_support` decisions. The original time, movement, body, direction,
uniqueness and competitor checks still apply. Existing links retain priority.
The [offline check](../../../internal/lidar/l5tracks/passage_visibility.go)
requires all of the following.

1. Bind the ten observations to the same full-rate recording and their respective
   legs. Use all matched cluster members, at least 20 per rotation. Project onto
   the chord from the first to the last centre, at least 1 m long. Use the fifth
   and 95th percentiles for rear and front and the median lateral position.
   VV takes the lower order statistic at each fraction of the last array index.
   Require the filter position to agree with the extent and lateral median
   within 0.65 m. Missing or conflicting evidence cannot support a link.
2. Require a fall of at least 50% from the highest count on approach to the
   last count before the break. Require an immediate rise in count and at least
   0.75 m of visible length regained. Limit lateral variation to 0.35 m.
3. Require positive approach rear and departure front velocities and at least
   0.10 m of rear progress across the break. Use actual elapsed times. Compare
   that step with both predictions and the following rear step with the
   departure prediction. Limit each error to 0.65 m.
4. Withhold if another identity was observed within 3.5 m at any of the ten
   timestamps. This conservative proximity test can withhold genuine neighbours
   in adjacent lanes. It cannot determine line of sight.

F is a retrospective passage projection. It changes no raw ID, observation,
live association, public export, speed or movement count. It needs future
observations. No coast was filled.

### Worker comparison and controls

The five survey names below were absent from the eleven-site comparison.
They are archived recordings from September 2026, processed in November,
with 61,376 native rotations altogether. They are fresh to this comparison.
I estimated junction centres from the observed traffic paths and fixed them in
the manifest. Haight had mainly longitudinal traffic and a short cross-flow.
Its declared empty turn cohort gives no measure of turn retention.

| Site                 |  Rotations | Natural links E → F | Simulated turn cuts accepted by E / tested | Co-visible tests | E wrong with rival / hidden | Eligible for F |
| -------------------- | ---------: | ------------------- | -----------------------------------------: | ---------------: | --------------------------: | -------------: |
| Laguna–Eddy          |     13,108 | 2 → 2               |                              4,320 / 5,359 |            2,210 |                       0 / 0 |              0 |
| Haight–Divisadero    |     11,549 | 0 → 0               |                                      0 / 0 |            3,054 |                       0 / 0 |              0 |
| Howard–6th           |     12,015 | 12 → 12             |                              1,612 / 2,199 |           44,428 |                    36 / 145 |              2 |
| Bush–Powell          |     12,018 | 4 → 4               |                             6,941 / 10,250 |           64,481 |                  65 / 1,207 |              3 |
| Van Ness–Sacramento  |     12,686 | 10 → 10             |                            16,498 / 19,990 |           69,012 |                 210 / 1,767 |              3 |
| **Five fresh sites** | **61,376** | **28 → 28**         |                        **29,371 / 37,798** |      **183,185** |             **311 / 3,119** |          **8** |
| Lombard development  |     23,276 | 25 → 26             |                            11,339 / 16,969 |          166,022 |                 388 / 4,233 |              8 |
| Third development    |     12,016 | 14 → 14             |                                  596 / 817 |           50,101 |                  61 / 1,294 |              4 |

All six arms retained the same 28 links at the five fresh sites. VV confirmed
the same 85° left turn at Bush (`1jr → 1kh`). Only the three Howard cases in the
first table reached F on those original recordings. None passed. At Howard the
new fragment sometimes began before its returns recovered. Waiting for more
returns might help, but both measurable breaks also exceeded the motion limit.

For artificial cuts on continuous turning tracks, the first five arms accepted
26,977, 26,977, 29,024, 29,371 and 29,371 cuts respectively across the fresh
sites. No cut qualified for F, so none could gain or lose a link there. These
overlapping cuts represent 82 source tracks. The fifth arm accepted at least
one cut on 79. These are classifier-selected turns, without independent labels.

Co-visible controls pair two different simultaneous IDs, then hide the
continuation of one to simulate a tempting join. The table gives errors
inherited from E with the rival visible and hidden. Windows overlap and
different IDs can describe one object. Treat the counts as challenges to
the rule, never as a physical false-join rate.

The worker exported all 20 eligible negative windows. Its synthetic stress
check assigned each a short, moving span with a single collapse and recovery.
None passed, but one artificial shape cannot bound all possible returns.

I therefore checked the actual rotations separately on the Mac. A temporary
driver matched each leg to a single observed filter ID by time and position
(within 1 cm), required distinct IDs and queried the recorded cluster means
and firing members. I applied VV's `SplitWitness.span` and the Go
`comparePartial` check to these masked windows, with and without the rival.
This second check is a diagnostic on the exported legs, separate from the
worker's six natural projections.

- The eight fresh windows covered six ID pairs. Both Howard windows
  (`wo → wg`) and three Bush windows (`14r → 13s` and twice `1f0 → 1f6`)
  lacked the collapse and rebound pattern. One Bush window also had a
  nearby rival. At Van Ness `84 → 8c` fell to 15 returns. Neither
  `55 → 5i` nor `4gj → 4ge` reproduced the recorded cluster means or
  counts reliably. All three lacked usable support.
- Seven Lombard and four Third windows lacked the pattern. Lombard
  `170 → 15y` reproduced only three of ten clusters. Missing support
  prevented a link there as well.

No control gained a false join in either context. Only five fresh windows
had sufficient verified returns to test the geometry. A missing witness is
an abstention and supplies no evidence that the geometry was correct.

### A sample from every survey

I prioritised face failures, then existing links and substantial losses of
returns. Each of the following five pairs per survey had ten reconstructed
cluster counts. A verified small count can still be too sparse to estimate an
extent. These targeted checks cannot estimate prevalence.

| Survey   | VV pairs                                              | Observation                                                                                             |
| -------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Lombard  | `2bs→2by`, `5vi→5vo`, `65q→65s`, `2fo→2ft`, `5tw→5u1` | Only the first changed. Four existing links survived.                                                   |
| Third    | `292→297`, `2rk→2rx`, `ye→yh`, `xu→yu`, `185→18u`     | The two rejections remained separate. Three links survived.                                             |
| Laguna   | `127→12b`, `rz→sk`, `8m→93`, `170→17d`, `17r→186`     | Two existing links. The last pair fell from 180 to 62 returns, then to 32, with incompatible direction. |
| Haight   | `os→ot`, `i6→iy`, `ht→io`, `oy→p6`, `64→6w`           | All withheld. Even a rise from 24 to 321 returns on the first pair was insufficient.                    |
| Howard   | `16p→16s`, `19q→19v`, `17n→1cj`, `1us→1uz`, `6→1c`    | Three failed checks above and two retained links.                                                       |
| Bush     | `2hc→2hr`, `js→jv`, `1jr→1kh`, `1my→1pi`, `p0→pg`     | The left turn stayed linked across 0.3 s despite only 17 returns at birth.                              |
| Van Ness | `2id→2ik`, `307→32o`, `3t8→3z9`, `4bw→4dx`, `2b0→2bw` | Five links survived, including the last with only 11 returns at birth.                                  |

### Repeating the partial comparison

I used the archived stride-one VRLOGs built from
`42c8b39d909e4b077aa355e3cc7a8fae1df77f18` and the online filter record.
The recording directory prefixes in manifest order were `ad42d43`, `87bdb61`,
`146ebd8`, `766ca4c`, `a810861`, `ddd141a` and `6311df3`. The manifest fixes
a SHA-256 over the binary digests of the header, index, ordered frame chunks
and VV case file for each site. Its own SHA-256 is
`810c8a6c4d3f2b14229c309982d7d86f09290fce874b74e1ae7b6447baf9d30f`.

I staged the Go source from `0c594ad3a5c7acf61af6303ab804894e8fa02c2a`
plus the checked changes in this revision. I verified the eight changed worker
files by SHA-256. The check ran on arrow-worker with Linux amd64, Go 1.27.4,
libpcap 1.10.5 and four Go execution threads. The worker run was
`vv-partial-1511-0c594ad3`. Its `probes` repeat added the negative windows
and reproduced all 42 audits and seven turn example files byte for byte.
Private evidence stays under `work/vv-partial-1511` on the attached volume.

Follow the [worker hand-off](#worker-hand-off) with the partial manifest.
Use a tracks export at stride one. Prepare the VV case file with full
`members` from `scripts/lidar_track_defect_clusters.go` as the `--counts`
input. A count-only witness cannot provide a visible extent. Keep the
original input files for byte-for-byte repeats. Use a new manifest for
regenerated exports, which can differ in metadata.

```sh
set -eu
: "${run:?set an absolute worker-local run directory}"
export PASSAGE_PARTIAL=1 PASSAGE_ROOT="$run/inputs" PASSAGE_OUTPUT="$run/audits"
GOMAXPROCS=4 GOPROXY=off go test -tags=pcap ./internal/cmd/scene -count=1 -timeout 1h \
  -run '^Test(AllPassageSites|PassageStudyManifest|FaceManifest)$' -v > "$run/study.log" 2>&1
```

After checking the audit digests on the Mac, run the first command for each
VRLOG and corresponding site. For the second, use the Third recording and
its full witness file.

```sh
/tmp/vv-splits "$A" --study "$run/audits/$site" --partial > "$run/$site-vv.ndjson"
/tmp/vv-splits "$A" --audit "$run/audits/third/partial.json" \
  --counts "$counts" --pair 292 297 > "$run/third-check.ndjson"
```

The VV batch reader bound all 402 selected arm rows and resolved all 87
sampled turn examples. This does not cover every rejection. The individual
scans also reported unbound baseline decisions, including 73 at Lombard,
three at Third and four at Howard. This was a comparison of retained
observations. It did not rerun packet ingestion or exercise interactive
Metal rendering.

**Next experiment.** Independently label Lombard and Third first. Collect
delayed recoveries like Howard and stopped or adjacent vehicles on additional
surveys. Test whether two consecutive stable surfaces after a delayed return
can support the same motion limit. Keep the existing rejection when the
visible end changes, and check the effect of waiting on live latency before
considering promotion.

## Delayed return recovery at Howard

**Keep the original splits.** In both measurable cases two recovered observations
moved consistently with one another, yet both were too far along the path for
the approach and departure estimates. A check on the local step alone would
have missed that discrepancy. The third pair had too few verified returns at
birth. We still need independent evidence of identity for all three.

### What changed in the seventh arm

Can the tracker recover a continuation if the visible length and return count
recover a rotation or two after birth? The [delayed manifest](../../../config/experiments/passage/delayed.json)
retains the six preceding arms and their exact input pins. G, `delayed`, adds
one offline pass after F. Keep every earlier accepted or ambiguous endpoint
reserved. Require F's ten measured spans, at least 50% loss, at most 0.35 m of
lateral variation and the same neighbour and competitor safeguards. Only
consider cases where the birth count did not exceed the last approach count.
No face or approach gate is relaxed.

For the ten observations, number the four approach samples 0–3 and the six
departure samples 4–9. Sample 4 is the new track's birth.

1. Require consecutive measurements. Reject a leg with an interval above
   0.15 s at the recorded 10 Hz rate. F already checks the break itself.
2. Take the **first** qualifying pair, either 5–6 or 6–7. Each count must
   exceed the count at 3 and each visible length must exceed the length at
   3 by at least 0.75 m. A failed motion test ends the attempt. Never choose
   a later pair on the strength of its smaller error.
3. Estimate approach velocity from the visible rear at 0 and 3. Estimate
   departure velocity from the visible front at 8 and 9. The last two
   observations are held out of the selection. Require positive velocities
   and at least 0.10 m of rear progress to the first observation and then
   between the two.
4. For each selected observation, compare its rear displacement from sample
   3 with both velocities times the actual elapsed time. Also compare the
   local rear step with the departure velocity times the pair interval.
   All five absolute errors must be at most **0.65 m**.

The [Go check](../../../internal/lidar/l5tracks/passage_delay.go) uses measured
times throughout. VV shows the selected observations, elapsed time to the
first, both sets of errors, the local step error and the immediate birth
diagnostics. The decision needs the sixth departure observation, around
0.50 s after birth here. The displayed 0.20 s wait is the time to the first
recovered observation. It is not the decision latency.

### What the pairs tell us

| Howard–6th pair | Birth rotation | Recovered rotations | Returns at last approach, birth and pair | Forward errors (m) | Reverse errors (m) | Local step error (m) |
| --------------- | -------------: | ------------------- | ---------------------------------------- | ------------------ | ------------------ | -------------------: |
| `16p → 16s`     |         128627 | 128629–128630       | 39, 24, 55, 93                           | 1.652, 1.219       | 1.402, 0.886       |                0.517 |
| `19q → 19v`     |         128884 | 128886–128887       | 43, 23, 66, 90                           | 1.412, 0.980       | 1.767, 1.454       |                0.313 |
| `17n → 1cj`     |         129237 | None eligible       | 40, 8, then 18 at the next rotation      | —                  | —                  |                    — |

The first two entered `delayed_motion`. Their counts rebounded after
0.200007 and 0.199844 s respectively. Every prediction across the break
still failed. The last stayed at F's `missing_support` because two rotations
fell below 20 returns. No unmeasured interval acquired a position.

As a diagnostic, take the displacement from sample 3 to each selected rear,
allow ±0.65 m, divide by elapsed time and intersect the two resulting intervals.
This gives the range of constant longitudinal velocities consistent with both
observations under our choice of reference point.

| Pair        | Approach rear (m/s) | Departure front (m/s) | Required range (m/s) |
| ----------- | ------------------: | --------------------: | -------------------: |
| `16p → 16s` |                6.56 |                  7.39 |           9.90–11.23 |
| `19q → 19v` |                7.99 |                  6.80 |          10.53–12.07 |

Neither estimate lies in the corresponding range. These are velocities of
visible extents. A change of visible surface can move either estimate. The
difference does not establish physical acceleration, a wrong identity or a
particular occluder. It gives us a reason to check which surface supplied
each measurement before trying another timing rule.

### Survey and control comparison

I ran all seven arms on arrow-worker using the same seven recordings as the
[partial comparison](#partial-visibility-on-five-fresh-surveys). All are now
development data. The comparison covers 96,668 native rotations.

| Survey              | Candidate decisions | Links F → G | New delayed checks |
| ------------------- | ------------------: | ----------- | -----------------: |
| Lombard–Laguna      |              14,360 | 26 → 26     |                  0 |
| Third–Folsom        |               4,926 | 14 → 14     |                  0 |
| Laguna–Eddy         |               1,997 | 2 → 2       |                  0 |
| Haight–Divisadero   |               1,323 | 0 → 0       |                  0 |
| Howard–6th          |               3,948 | 12 → 12     |                  2 |
| Bush–Powell         |               4,863 | 4 → 4       |                  0 |
| Van Ness–Sacramento |               6,792 | 10 → 10     |                  0 |
| **Total**           |          **38,209** | **68 → 68** |              **2** |

The only differences among the candidate records were the two new Howard
diagnostics. All passage chains and movement labels matched F, including
Bush's left turn and Lombard's proposed continuation of unknown movement.
Third's neighbouring track still blocked the proposal.

No simulated cut among 55,584 on continuous turning tracks reached the
partial check. Of 399,308 co-visible negative windows, 20 reached F.
I reran those 20 with the saved measured spans on the worker. With the rival
hidden, 16 failed the collapse and rebound check and four lacked support.
With it visible, 15 failed that check, four lacked support and one had a
nearby track. **None reached G.** There was no additional control error,
but these controls cannot estimate the false-join rate of the new rule.
The inherited errors in the preceding study remain.

Synthetic regressions exercise one and two rotations of delay, a stable pair
displaced by 1.5 m, a misleading first pair, missing or skipped observations,
a nearby vehicle and competing endpoints. A passing synthetic continuation
shows the branch is reachable. It supplies no independent vehicle identity.

### Repeating the delayed comparison

The worker used the source from `260c503f6791c14626e8694eef12d0e502247658`
with the changed Go files and manifest verified by SHA-256. The manifest digest
is `24fb0faa9ab5cf02e93ae84eded84b65318d2acca92ef5c103704c93e380d613`.
Use the preceding input pins and the same worker environment. No packet
reprocessing or live association took place.

The worker run is `vv-delayed-1514-260c503f6`. The repeat with the skipped
observation check has suffix `-final`. Private files are retained under
`work/vv-delayed-1514` on the attached volume. For each site with eligible
negatives, `controls/<site>.json` contains the ordered ten-span windows from
the preceding VV control review. The `negative_sha256` pin covers the exact
bytes of the regenerated `negative.json` followed by those of the span file.
Changed legs or reordered spans stop the comparison. The harness also stops
if a new cut requires a measured turn witness.

```sh
set -eu
: "${run:?set an absolute worker-local run directory}"
export PASSAGE_DELAYED=1 PASSAGE_ROOT="$run/inputs"
export PASSAGE_OUTPUT="$run/audits" PASSAGE_NEGATIVES="$run/controls"
GOMAXPROCS=4 GOPROXY=off go test -tags=pcap ./internal/cmd/scene ./internal/lidar/l5tracks \
  -count=1 -timeout 1h -run '^Test(AllPassageSites|PassageStudyManifest|FaceManifest|DelayedManifest|DelayedRecovery|PartialVisibility|VVSplitEvidence|ShadowCommand)$' \
  -v > "$run/study.log" 2>&1
```

Verify the audit hashes before inspection. Use the [native reader](marina-intersection-movements.md#reviewing-splits-in-velocityvisualiser)
on the Mac, with the corresponding Howard recording and full cluster witnesses
for the second command.

```sh
/tmp/vv-splits "$A" --study "$run/audits/$site" --delayed > "$run/$site-vv.ndjson"
/tmp/vv-splits "$A" --audit "$run/audits/howard/delayed.json" \
  --counts "$counts" --pair 16p 16s > "$run/howard-16p.ndjson"
```

The repeat matched all 63 files by SHA-256, covering 49 natural audits,
seven turn example files and seven negative window files. The first six
arms and turn examples also matched the preceding study byte for byte.
Keep G in shadow. The next useful measurement is whether the same surface
remained visible through each break.

## Surface continuity and delayed negative controls

**Keep H in shadow.** A cluster can regain many returns while the small part
of it we need for motion remains poorly observed. At Howard neither candidate
had enough evidence to compare the same end across the break. The tracker
still has two identities in each case. The evidence cannot tell us whether
either pair belongs to one vehicle.

### What H measures

The [surface policy](../../../config/experiments/passage/surface.json) adds
one offline arm to the previous seven. H only reconsiders a `delayed_motion`
failure from G. It keeps G's first qualifying pair, the loss and growth
requirements, timing, nearby-track and competition checks. It cannot displace
an accepted link or change a recorded ID.

1. Match VV's observed samples to the L4 cluster by time, rotation, cluster
   ID and return count. Require distinct packet and firing pairs. Keep the
   original observed positions for the projection. The rounded scene
   coordinates can shift the edge of a narrow band.
2. Use the line between the first and last observed centres as the common
   direction. A receding track selects the rear, an approaching track the
   front. Withhold if the sign changes or the smallest absolute cosine
   between the sensor ray and travel falls below 0.10. This is a viewing
   angle proxy. It does not measure a surface normal.
3. At the first and last approach scans, the two delayed observations and
   the final two scans, take returns within 0.25 m of the selected fifth or
   95th longitudinal percentile. Each band needs eight returns, 0.40 m of
   width and 0.35 m of height between the tenth and 90th percentiles.
   Limit the range of lateral medians to 0.35 m. No search over ends or times.
4. Use the median position along the path in each band. Estimate approach
   speed from the first two selected scans and departure speed from the last
   two. Both must be positive. Require at least 0.10 m of progress to and
   within the delayed pair. Keep the **0.65 m** limit on both forward errors,
   both reverse errors and the local step error. Never fill in missing scans.

### Howard at native cadence

Both cases selected the rear and waited two rotations. Counts below follow
the six-scan order in step 3. Minimum width and height can occur on different
scans.

| Pair        | Wait (s) | Minimum absolute cosine | End returns           | Minimum width (m) | Minimum height (m) |
| ----------- | -------: | ----------------------: | --------------------- | ----------------: | -----------------: |
| `16p → 16s` | 0.200007 |                   0.109 | 19, 12, 7, 10, 13, 11 |             0.210 |              0.171 |
| `19q → 19v` | 0.199844 |                   0.187 | 16, 13, 10, 11, 13, 9 |             0.182 |              0.222 |

At rotation 128629 the first cluster had 55 returns, only seven in the
rear band. At 128887 the second had 90 returns and eleven at the rear,
yet those eleven spanned only 0.182 m across the path. On both tracks
the height also fell short on the scans reserved for departure speed.
H withheld both before measuring motion. G's local errors of 0.517 and
0.313 m remain visible in VV. Neither is a surface error.

A separate calculation from the original VV coordinates and firing positions
caught two counts of 14 that should have been 13 at rotations 128883 and 128888. Using the original projection in H corrected both. A boundary test
places a point 0.251 m from the end and shifts the scene origin by 0.002 m.
The point stays outside the band.

### Seven surveys and adverse cases

The same 96,668 recorded rotations gave identical G and H chains, movements
and selected edges. Only the two Howard explanations changed. The last
three columns describe negative controls. A distinct pair is counted once
per site even if several cuts use it.

| Survey    | Candidates | Selected G → H | Co-visible windows (pairs) | Usable windows (pairs) | Masks failing spread or count / end switch / drift |
| --------- | ---------: | -------------- | -------------------------: | ---------------------: | -------------------------------------------------- |
| Lombard   |     14,360 | 26 → 26        |                      8 (4) |                  7 (3) | 12 / 2 / 0                                         |
| Third     |      4,926 | 14 → 14        |                      4 (1) |                  4 (1) | 6 / 2 / 0                                          |
| Laguna    |      1,997 | 2 → 2          |                          0 |                      0 | —                                                  |
| Haight    |      1,323 | 0 → 0          |                          0 |                      0 | —                                                  |
| Howard    |      3,948 | 12 → 12        |                      2 (1) |                  2 (1) | 2 / 2 / 0                                          |
| Bush      |      4,863 | 4 → 4          |                      3 (2) |                  3 (2) | 0 / 4 / 2                                          |
| Van Ness  |      6,792 | 10 → 10        |                      3 (3) |                      0 | —                                                  |
| **Total** | **38,209** | **68 → 68**    |                **20 (11)** |             **16 (7)** | **20 / 10 / 2**                                    |

I checked the [same five VV pairs per site](#a-sample-from-every-survey)
against the cluster time, rotation, ID and member count. All 350 observations
matched. Howard `17n → 1cj` still lacked support. Lombard
`2bs → 2by` remained a proposal of unknown movement. Third `292 → 297`
retained its nearby-track veto and Bush `1jr → 1kh` its 85° left turn.
This was a programmatic check of saved VV cases. No independent reviewer
established vehicle identity or which surface was visible.

**Original windows.** None of 55,584 simulated turn cuts reached F. Only
20 of 399,308 co-visible challenges reached F and none reached G. The
inherited adverse decisions from earlier arms remain. The total of 68
includes existing links and unvetoed proposals.

**Delayed masks.** We removed returns from those 20 measured windows without
moving points or changing times. Four windows lacked 20 returns on at least
one scan. On each remaining window we kept the 20 returns closest along the
path to the last approach centre. We kept 20 evenly ranked along the first
departure cluster and, for the two-rotation variant, the following cluster.
The harness recomputed the affected spans. These are simulated delays on
measured points. A mask does not guarantee a qualifying rebound.

The 32 variants ran with the rival both hidden and visible. With it hidden,
all 32 stopped at `no_collapse`. Their lateral ranges were 1.230–1.955 m,
well above the 0.35 m gate for entering G. With it visible, 30 stopped there
and two hit `nearby_track`. G and H agreed throughout. The last column above
shows a separate diagnostic that imposed the delay and applied the surface
test directly to each variant. Even there none reached the final motion test.
The 64 runs share seven source pairs. **No measured negative reached H
through the complete decision path.** We cannot estimate its false-join rate.

**Directed regressions.** For each delay, a synthetic receding vehicle
with a consistent rear and a displaced leading extent passed H. Shifting
the departure by 0.75 or 1.50 m preserved its local velocity. All four
wrong joins reached the motion test and failed it despite zero local step
error. A nearby rival blocked every variant. These examples exercise the
decision path without identifying any vehicle in the surveys.

### Repeating the surface comparison

Use the seven frozen inputs and negative span files from G. The worker
directory was `vv-surface-1520-66907be2` on arrow-worker. The runs
`precise` and `final` used Go 1.26.5 on Linux amd64, base
`9a6e1271e8bb68293290f4514bf705ad7b17c484` and the Go changes in this PR.
The worker verified the following SHA-256 fingerprints.

| Item                                                             | Digest                                                             |
| ---------------------------------------------------------------- | ------------------------------------------------------------------ |
| `config/experiments/passage/surface.json`                        | `5220402063f771abb2d96121634427bc7a4403340b4834ffa6ff7e7d5d3c0aa9` |
| Ordered manifest of the policy and changed Go files, `files.sha` | `f2f0f8f8f32ed7bd3cfda1c50423bb9565bd6c823bbd5d0cbe898bbe92d64d9b` |
| `witnesses/sha256`, 17 input files                               | `9dbdb0a110282391216f2acc3c02f4bf9eac58c8d9251ac83818dd2f80045914` |
| `audit.sha`, 70 output files                                     | `b34ba5635c4a5a2c269f8217bad576f682b4ac4ccb5bc99f5ebe1b5e94850d54` |

Under the attached volume's `work` directory, `vv-partial-1511` holds five
`<site>-members.ndjson` files and the `probes` pairs of `<site>-p.json`
and `<site>-l4.ndjson` for sites with negative windows. The other two full
membership files are `vv-competitors-1502/{lombard,third}-counts.ndjson`.
Keep these private. Use the pinned witness manifest to check their copies
before running. Set `run` to the absolute worker directory and `out` to a
fresh private output directory.

```sh
set -eu
export PASSAGE_SURFACE=1 PASSAGE_ROOT="$run/inputs"
export PASSAGE_WITNESSES="$run/witnesses" PASSAGE_NEGATIVES="$run/controls"
export PASSAGE_OUTPUT="$out/audits"
GOMAXPROCS=4 GOPROXY=off go test -tags=pcap ./internal/cmd/scene ./internal/lidar/l5tracks \
  -count=1 -timeout 1h -run '^Test(AllPassageSites|PassageStudyManifest|SurfaceManifest|DelayedManifest|FaceManifest|Surface.*|ShadowCommand|VVSplitEvidence)$' \
  -v > "$out/study.log" 2>&1
(cd "$out" && sha256sum audits/*/*.json > audit.sha)
```

Both runs matched all 63 previous files. The repeat matched all 70,
including the seven surface audits. For [VV review](../../../tools/visualiser-macos/README.md),
use `vv-splits "$A" --study "$out/audits/$site" --surface` or open
`surface.json` in Split review. The earlier delayed measurements remain
available alongside the band counts and support decision.

**Next experiment.** Follow the [blinded review plan](../../plans/lidar-visualiser-run-comparison-plan.md#experiments-after-delayed-recovery)
on fresh recordings. Prioritise two distinct vehicles sharing the same path
as a queue moves off. Confirm separate bodies before hiding the rival and
look for a real loss and delayed return that passes the lateral gate. Keep
the error limit fixed. Require exposure to a labelled negative and recovery
of a labelled continuation before considering any live change.
