# Body continuity and curved paths at eleven junctions

**Keep both extensions in shadow.** They recovered 5,465 more simulated cuts on
continuous turning tracks. Neither changed a join on the original recordings.
That difference matters more than the improvement on the controls.
The [subsequent face comparison](#face-comparison-on-arrow-worker) added one
possible continuation outside the junction and no new turn.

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
