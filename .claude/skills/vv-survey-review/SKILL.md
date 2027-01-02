---
name: vv-survey-review
description: Resume a VelocityVisualiser survey campaign, review registration and crossing spans in VV, check Gerardus readback and verify survey paint in the browser.
---

# VelocityVisualiser survey review

Work one approach or median span at a time. Keep the recording open for adjacent approaches.
The task determines whether you may edit, save or publish. These are separate decisions.

## Resume cheaply

1. Check the build revision once per session. Read the relevant site row and outstanding
   evidence in the [crosswalk inventory](../../../docs/lidar/operations/survey-crosswalk-inventory.md).
   Use the latest local checkpoint on the attached LiDAR volume if one exists. Keep raw evidence,
   screenshots and run state there. Put durable findings in the repository.
2. In VV, open the exact recording and wait for the first replay frame. Use **Align → Review…**
   and **Copy review context**. Read the JSON once. Recheck after a recording change or save.
   If the button is missing, confirm the build and use the
   [alignment pane](../../../docs/ui/visualiser/gerardus-alignment.md) directly.
3. Check service, cell, run, capture, recording header when available, displayed decision
   (`drawn`) and accepted decision (`accepted`). Either decision can be absent. A different
   displayed decision may be a useful comparison. Resolve that difference before any write.
   Pause playback at the intended evidence time and check the frame after seeking.
4. Use **Restore** for the selected bookmark or **Next unresolved** for a pending one.
   If starting a checklist, choose **Crossing → Add saved crossings** and visit each named
   road arm, including arms with no saved marks. Use **Add view** for missing approaches,
   separate spans and gaps. Give each a junction, direction and span name. The saved marks
   alone cannot establish coverage.

## When main predates the Review button

Use **Align** to check the endpoint, site, records and open capture. Read the run ID and
frame mode in **Runs**. Wait for a changing frame counter or a confirmed paused frame.
For registration, show ground, kerbs and wall controls. For crossings choose **Paint
streets**, hide traffic and proposals, and compare the marks list with the observed paint.
Record replay frame, view, layer switches and next pending approach in the existing local
checkpoint. Use that list to advance. Do not spend a turn looking for the newer controls.

## Inspect

- **Registration** shows fixed controls. Compare ground, kerbs, building faces and landmarks
  near the crossing across the relevant replay windows. Check for sensor movement. Reconcile
  the actual pose with the published transform. Preserve historical poses and their windows.
- **Crossing** opens Street Painter with traffic and lane proposals hidden. Distinguish
  reference markings from editable crossing surfaces. A foreground-only replay may omit road
  paint. Check original packets or other available recordings before declaring paint absent.
  Use dated aerial evidence where available. Never manufacture missing ends from symmetry.
- Compare the observed count, width, pitch, parallelism and endpoints. Preserve real blanks,
  gaps, medians and separate spans. Check the
  [pattern procedure](../../../docs/lidar/operations/survey-crosswalk-display.md#checking-the-pattern-in-street-painter)
  for partial groups and historical overhang.

## Verify and advance

1. For an authorised edit, check the destination and current row first. Reopen after saving
   and compare feature and row IDs, outline, stripes and gaps with an independent readback.
   If the response is ambiguous, inspect the current server row before retrying. Keep
   uncertain geometry pending.
2. Before export, run `python3 tools/s2-archive/scene-vectors.py --check-lane-sources SITE`
   against the intended service. Compare lane IDs, geometry and every reviewed time window.
   If a regression would remove evidence, hold the release. For a local comparison use
   `--crosswalk-preview SITE --scan SCAN` with the same script. Keep preview and publication
   status separate.
3. For each span check the intended recording in the browser with Google 3D tiles loaded.
   Use the debug player with `replay-source=published`, `replay-paused=1`, the exact
   `replay-time`, URL-encoded `crosswalk` ID and `crosswalk-view=overhead` then `oblique`.
   Check both ends, road height, kerbs and spacing with normal occlusion. Use **Show paint
   through scenery** only to diagnose a failure. Keep screenshots of both normal views.
   If the browser returns JPEG bytes without a file, use the
   [local screenshot receiver](#retaining-browser-screenshots).
4. Record site, node, approach, span, recording and window, pose, source revisions, stripe
   count, evidence paths, separate save/readback/export/browser states and the next action.
   Record a supported absence separately from missing evidence. **Inspected** only records
   a local visit. **Blocked** needs a reason and a specific condition for reopening.
5. Retry an interaction once after refreshing state. If two independent evidence checks
   leave a discrepancy, log the next untried source and continue elsewhere. Queue tooling
   issues separately. Revisit blocked work with new evidence and exhaust available sources
   before recommending fieldwork. Skip unchanged verified work.
6. Checkpoint at each approach and before a budget stop. When no eligible work remains,
   report verified, pending and blocked counts with the remaining evidence needs. Never
   report an empty local queue as completed survey coverage.

## Retaining browser screenshots

Start the receiver with an existing directory on the attached LiDAR volume and the exact
capture names for this review. The names are lower-case slugs, without file extensions.

```sh
python3 tools/s2-archive/survey-review-screenshots.py \
  /Volumes/lidar/work/survey-browser-review north-overhead north-oblique
```

Use the browser's ordinary screenshot action after the replay, camera and scenery have
settled. If the browser provides JPEG bytes only, open the receiver on the same machine at
`http://127.0.0.1:18265/`. Select the capture name, fill **JPEG payload** with the base64 of
the JPEG bytes and use **Save local screenshot**. The receiver reports the filename, size
and SHA-256 and refuses to overwrite an earlier image. Verify the file and record its hash,
recording, replay time, feature ID and view in the checkpoint. Keep the visible scenery
attribution on the image. Close the receiver when the batch is done.
