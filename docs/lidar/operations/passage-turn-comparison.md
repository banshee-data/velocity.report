# Body continuity and curved paths at eleven junctions

**Keep both extensions in shadow.** They recovered 5,465 more simulated cuts on
continuous turning tracks. Neither changed a join on the original recordings.
That difference matters more than the improvement on the controls.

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
The Linux run and worker-side publication are planned, not verified.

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
