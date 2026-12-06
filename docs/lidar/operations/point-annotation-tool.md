# Point annotation tool

How to label the returns that belong to one physical object and follow it through a recording,
in the macOS visualiser's Annotation window.

- **Status:** Implemented on macOS; the labelling itself is open work
- **Layers:** L9 Endpoints, L10 Clients, offline analysis
- **Canonical:** [lidar-point-annotation-and-object-dataset-plan.md](../../plans/lidar-point-annotation-and-object-dataset-plan.md)
- **Related:** [annotation package README](../../../internal/lidar/annotation/README.md), [Track labelling](track-labelling-ui-implementation.md), [One-hour labelling](../../plans/lidar-one-hour-labelling-plan.md) (zones, carried bodies and exception review for label0001)

## What it is for

The main view labels tracks, which are the tracker's account of the scene. This tool labels
points, which are the sensor's. An **object** here is one real thing followed through the
frames: this car, that wall. It is your answer and is kept apart from the tracker's tracks on
purpose, so that a track the tracker split in two cannot split the reference it is judged
against.

The unit of work is an object, not an object in each frame. Measured on a real twenty-second
pack there are about 43 clusters a frame and 8,600 object-frames, and labelling one at a time
took about six seconds each. So the tool proposes, carries and lets you review in bulk, and
painting by hand is for fixing what those get wrong.

### What review records today

Open a pack, correct which returns belong to each object, separate chains that join different
cars, and join fragments of the same car across frames. Review the object and its masks. These
actions establish membership, class, and identity independently of the tracker's account.

Use the window's Physical mode to author body dimensions, keyframe positions, orientation and
bumper evidence through the [physical reference workflow](#physical-references). Point selection
and physical geometry remain separate judgements: a rectangle selecting returns does not declare
a vehicle's full body. Fitted and lifecycle-refined shells are proposals until reviewed. Their
support-frame inspection links remain available after saving the proposal, but are cleared when
geometry is edited, undone, discarded or reloaded so they cannot describe a different shell.

The [reference workflow plan](../../plans/lidar-physical-reference-review-plan.md) records the wider
accuracy gates. Completing membership review alone cannot close physical box or bumper-gap
accuracy gates. An unseen bumper remains unknown unless independent evidence supports it.

## Words

The window uses the main view's words where it means the same thing.

| Word        | Meaning                                                                                                                                                                                                |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Run         | The recording the pack was cut from                                                                                                                                                                    |
| Frame       | One scan. Named by its sample, as every tool and record names it: "Sample 500". The recording's own frame number, the one the main view's timeline uses, follows it where shown: "recording frame 504" |
| Pack        | An immutable excerpt of a run: the points a label can cite, fixed by a digest                                                                                                                          |
| Object      | One real thing, named by class and number: "car 2". Clicking one goes to its first frame                                                                                                               |
| Labelled by | Your name. Saved with every label. Not the name of an object or a track                                                                                                                                |
| Proposed    | Made or suggested by an algorithm, or saved and not yet reviewed                                                                                                                                       |
| Reviewed    | You have checked it. Only a reviewed frame of a reviewed object is reference truth                                                                                                                     |

## Getting a pack

1. Start the server with `make dev-go-lidar` and replay or record the run you want.
2. In the visualiser, **Annotation → New Annotation Window** (⇧⌘A), then **Generate from Run…**
3. Choose the run and state its coverage. Recordings keep foreground returns and periodic
   settled-background snapshots, so choose **foreground only**. The exporter refuses **full**
   when every point is classed foreground, because a full scene always has background in it.
4. The first time, grant the packs folder when asked. It is remembered.

A pack carries the run's L4 height band and the settled background in force over the excerpt.
Packs cut before those were added have neither: generate them again.

### Opening packs in separate windows

Use **Annotation → New Annotation Window** again to keep multiple packs open. In each window,
choose **Open Annotation Pack…** to browse or **Open by Path…** to paste the absolute path to the
pack folder. The same choices are under **Open Another…** once a pack is open. A folder picker or
access prompt belongs to its annotation window. Use the **Window** menu to switch to another
annotation window or the main replay while a picker is open or a pack is being checked. If a
replacement fails to open, the previous pack stays open in that window. Each annotation window
follows the shared replay when **Follow the main view** is enabled for that window.

### Where labels are saved

A pack is one run's view of a capture: its points, and the return each came from. The window keeps
labels only in a **label set**, which cites those returns rather than the pack's points, so another
run of the same capture can show and edit the same labels. The format is specified in the
[labelset package README](../../../internal/lidar/annotation/labelset/README.md).

- Label sets live in the pack's capture folder, `<root>/<capture>/<name>/`, beside the capture's
  `packs/` folder ([layout](label-sets.md#where-things-live)). The pack names its set in
  `label-set-link.json`. The first save makes the set from the pack (revision 1,
  `create_from_pack`) and saves the edit as revision 2. If the app has not been given the capture
  folder, the window asks for it when the pack opens, and opens read only if refused.
- A view, a pack in its set's `views/` folder, is opened like any pack, locally or in the Hugging
  Face dataset; grant `labels/<capture stem>` when asked. To save physical references in the
  dataset too, start the server with `--lidar-annotation-dir=<clone>/labels`. Committing an edit
  is described in [label sets](label-sets.md#editing-from-the-dataset).
- Each save appends one line to the set's `journal.ndjson`, then rewrites the head files and
  `labels.json`, under an exclusive lock on `.lock`. A propagation, a merge, a split or **Apply
  to every sample** is one save. A save that changes nothing writes nothing. No snapshot is kept.
- A save is refused if another window saved first (reload, then save again) or holds the lock
  (retry). The unsaved selection is kept either way.
- **Undo last save** and **Restore** (beside the revision number under the review buttons)
  rebuild an earlier revision from the journal and save it as a new revision, recording which
  one it restored. Nothing earlier is rewritten.
- A pack of the same capture from another run can join an existing set: **Attach to …** lists
  sets in `labels/` that share its packets. Its foreground becomes a second domain. An edit made
  through one run keeps the members that only the other run shows. Removing or merging an object
  that has labels this run cannot see is refused.
- Under the label set's name and revision, the left column lists the capture files the set has
  been verified against with `velocity lidar labels bind`: file name, the first 8 hex digits of
  its SHA-256, packets found of the set's packets, and whole frames of the set's frames. Three are
  listed, then a count. A set verified against none says so and gives the `bind` command with its
  directory. A migrated set names the version 1 pack and revision it came from.

Every pack is version 2: each point also names the return in the capture it was decoded from, by
packet and position, which is what lets a
[label set](../../../internal/lidar/annotation/labelset/README.md) apply to other runs of the same
capture. A run recorded before recordings carried that identity cannot be exported, and **Generate
from Run…** says so: replay its PCAP again with the current build and generate from the new run.

The window opens version 2 packs only. Every version 1 pack that held labels was migrated, with
its history, into a label set, as the [migration report](annotation-label-set-migration.md)
records. Opening a version 1 pack is refused with a message that says so and names the git tag
`annotation-v1-reader`, which keeps the last build that reads one.

### Choosing what to cut

An hour of labelling covers tens of seconds of a busy street, so the window matters more than the
speed. Open **LiDAR → Windows** at `/app/lidar/windows` (once Segments; the old address
redirects), choose a run and a selector, then inspect the score strip and ranked windows.
**Preview in Tracks** shows a tuning window with the run's tracks. **Make clip** fixes the capture
and offset; **Queue pack** replays it with points and exports the annotation pack. The page lists each pack with its label set
([where label sets show](label-sets.md#where-it-shows)). Labels and review decisions still belong
in the macOS window.

A selector is one way of choosing: following, close following, moving traffic, a random draw, or
one of the tracker-failure hunts. The list is grouped by category and each selector says what it
ranks by and what it requires. The selectors are defined in
[segment-selectors.defaults.json](../../../config/segment-selectors.defaults.json), which the
server reads when it starts; [SELECTORS.md](../../../config/SELECTORS.md) says how to add one.
Every window you make a case from records the selector that chose it, and so does its pack.

A run is ranked from wherever it kept its tracks. A live run stores track observations. A replayed
run does not, because a replay must not add to the live track store, so it is ranked from its own
recording. A run with neither has nothing to rank, and only the random finder offers it a window.

A chosen window outlives the run it was chosen from. Deleting the run clears the link and keeps
the window, its replay case and its pack, with the run's name still recorded beside them. Deleting
the replay case is what removes the choice.

A clip that fails or is cancelled leaves nothing in the annotation packs directory. If the server
stops while a clip is being cut, the job runs again when the server starts: it keeps the pack if
the pack was finished, and cuts it again if not. The job remembers its pack by a path inside the
packs directory and by the pack's digest, so the directory can be moved without losing the link.

For an evidence database, the Go finder produces a JSON report. Give it the capture path
when selecting at random, so an empty stretch remains eligible even if the tracker saw nothing:

```bash
velocity lidar segments --db "$LIDAR_EVIDENCE_DIR/<run>/observations/observations.db" \
  --source "$SOURCE_ID" --selector following --capture "$CAPTURE" --top 1 > "$SEGMENTS_JSON"
velocity lidar annotation-clip --pcap "$CAPTURE" \
  --start-seconds "$(jq -r '.windows[0].offset_seconds' "$SEGMENTS_JSON")" \
  --duration-seconds 10 --selection "$SEGMENTS_JSON" --output "$PACK_OUTPUT"
```

`--list-selectors` prints the selectors. The report records each 10 s window's score, capture
offset, finder version and parameters, and the selector that ranked it. Pass
`--segment-id` as well when the report contains several windows. The clip command uses the
report's selection and replay manifest to write `vrlog/`, `pack/` and `pack/segment.json` in one
new output directory. It refuses a selected window whose role, capture, offset or duration does
not match the command. The old `scripts/lidar-following-windows.py` remains a useful reference
for comparing following scores.

Decide a pack's role before choosing its window. Tuning packs may be chosen for tracker failure.
Held-out packs, Embarcadero's among them, are drawn on the Windows page by the random selector
only, one window per capture at the selector's own seed, which the page shows. The server still
accepts the standard following and moving-traffic selectors for a held-out window, after a random
window from the same capture, and refuses a held-out request that sets parameters; the page no
longer offers them. **Select** records the window and **Cut pack** exports it; review and freezing
happen on the Labelling page, which each held-out row links to. Blind review hides tracker
previews.
The warm-up precedes the clip and is not exported; random windows start at least 35 seconds into
a capture with measured packet times so that this prefix is available.

When the macOS annotation window first opens a pack, it saves its moving and fixed suggestions
as proposal layers. They load again on the next open, while dismissals live in the label set. The
pack opens near the selected segment's peak sample. Proposals are suggestions, not reference
truth; only reviewed objects and masks count as such.

## The window

| Area                  | What it is                                                                               |
| --------------------- | ---------------------------------------------------------------------------------------- |
| Left sidebar          | What is being labelled: run and frame, this frame's progress, proposals, objects         |
| 3D view (top)         | The main view's renderer on this frame. For looking, not selecting. Draws physical boxes |
| Top view (below left) | The largest selection view: this is where a selection is usually made                    |
| Four elevations       | Stacked to its right: Front and Back along Y, Side and Far side along X                  |
| Frame strip (bottom)  | One bar a frame: green agreed, amber in question. A yellow marker is a background update |
| Right sidebar         | The mode, pinned at the top; then how: display, tools, depth slab, saving and review     |

Each elevation is the sensor looking outward and **shows only the half of the scene in front of
it**: 180° of azimuth each, the pairs opposed. Without that the half behind the sensor lands on
top of the half in front and two views along one axis are the same picture mirrored. Every
return is in front of exactly two elevations, one from each pair, so between them every side of
an object is on screen without orbiting anything. Back and Far side are turned around rather
than mirrored: a car driving right in Front drives left in Back. The axes are the sensor's own
— a pack records no site transform — so they are not compass directions.

The top view frames the whole sample. An elevation frames its **height** and is panned along,
because a street is a hundred metres wide and four high and fitting its width would leave a car
too small to see.

The mode — **Object Points**, **Physical**, **Facets** or **Compare** — is the menu at the top of
the right sidebar, above the controls it chooses between. It stays there however far the sidebar
is scrolled.

The 3D view opens at about a quarter of the height and the Top view at about two fifths of the
width beside the elevations. Both dividers drag, and the window keeps the proportions you leave
them at, as proportions, so a larger window or another display shows the same layout.
Double-click a divider to put it back.

Only the editing view takes strokes, so there is always another view to check a selection in.
Changing the editing view drops a depth slab that was set along the old view's depth axis.

The status line across the top of the views always says what went wrong or what to do next.

### Moving about

| Action                       | How                                                                                     |
| ---------------------------- | --------------------------------------------------------------------------------------- |
| Zoom a selection view        | Scroll or pinch, about the cursor                                                       |
| Pan a selection view         | Right-drag, middle-drag, or control-drag                                                |
| Orbit, pan, zoom the 3D view | Drag, shift-drag, scroll                                                                |
| Frame one object             | Click it in the object list, or **Fit the views to** · **Object**                       |
| Frame the views              | **Fit the views to**: Selection, Foreground, Whole frame; or click a sector             |
| Step a frame                 | `←` and `→` wherever the focus is, except in a text field; `,` and `.`; the frame strip |
| Follow the main view         | **Follow the main view**, on by default                                                 |

The two bars across the top say how far through you are: this frame, and every frame in the
pack, as labelled, agreed and in question. The ring in the left sidebar says where in the frame
what is left is.

The views hold their framing from frame to frame. Only a fit, your own pan and zoom, or an
object being followed moves them.

**Clicking an object** in the list frames it whole in all six views, the elevations included,
and the 3D view glides round to look at it along the sensor's own line of sight, a little from
above and at least 10 m back. Its distance only grows while it follows, so a car driving at the
sensor, which shows little more than its front, does not draw the camera in until it drives past
it. With **Keep the chosen object in view** on, the default, every step after that moves the
views with it: a view you have not touched keeps the object centred and grows, never shrinks, to
keep it whole; a view you have panned or zoomed keeps your offset and scale and moves with the
object. In a frame the object is not labelled in, it is placed between the labelled frames
either side; before its first and after its last, the views stay where they are. An elevation the
object is behind is left alone. Any other fit stops following, until an object is clicked again.

The arrow keys belong to the window: `←` and `→` step a frame whichever view was clicked last,
the 3D view included, and only a text field being typed in keeps them. With **Follow the main view** on, stepping here seeks the main view to the same frame and
moving the main view steps here; the main view has to be replaying the same run.

Frames are matched by time, which cannot tell two captures apart. So when the main view is on one
of this pack's frames, a second line compares the packets that frame was decoded from (the
stream's packet keys) with the label set's packet table, or with the pack's own packets before
its first save. It is information only, and blocks nothing.

| Line                               | Means                                                                                   |
| ---------------------------------- | --------------------------------------------------------------------------------------- |
| Same capture: _n_ of _m_ packets … | At least nine in ten of the frame's packets are in the table                            |
| Partly the same capture (orange)   | Some of them are, fewer than nine in ten                                                |
| Different capture (orange)         | None are: the main view is replaying packets this label set does not cover              |
| Cannot check the capture           | The frame carries no packet keys: an older recording, a live source, or an older server |

**Loop this pack's frames**, on by default, keeps a playing main view inside the pack: when it
runs past the pack's last frame, or off the end of the recording, it is sent back to the first.
When several annotation windows are open, the last one you focused controls this loop, even after
you return to the main view. Other windows can still follow the replay where it overlaps their
packs. Space plays and pauses the main view. A paused main view is left wherever you put it. While the
main view plays, this window follows as many frames as leave the 3D view responsive, and skips
the rest; paused, it follows every frame.

With the Annotation window in front, the Playback menu's bare keys mean this window: `,` and
`.` step its frames, and `[` and `]` size its brush. In the main window they are unchanged.

### What is drawn

| Colour                    | Meaning                                                       |
| ------------------------- | ------------------------------------------------------------- |
| Green, tan, grey          | Foreground, ground, background, as the main view colours them |
| The object's class colour | Saved points of an object, with its name above them           |
| Orange                    | Selected and not saved                                        |
| Red ring                  | Saved, and taken out since                                    |
| Cyan                      | Proposed: a carried selection, or a proposal being looked at  |
| Yellow                    | What the stroke or the brush under the cursor would take      |
| White                     | Settled background that the latest snapshot added or moved    |

**Ground** is exactly what the run's height band removed before clustering: below its floor or
above its ceiling, by the filter's own strict comparisons. Hiding it leaves what the tracker had
to work with. A pack that does not record its band uses the pipeline default and says
"assumed". A hidden class cannot be selected.

Display also switches the three states the progress bars count: **agreed**, **in question** and
**unlabelled**. Turning the settled ones off leaves the work still to do on its own — the saved
masks go with them — and since a hidden return cannot be selected, a lasso thrown over what is
left cannot take back what is already agreed. Agreed is reviewed or labelled by hand; in
question is saved but still the algorithm's word for it.

Hiding a _class_ is different: a mask is still drawn through it, because switching the
background off must not hide what a mask claims about it.

The **settled background** in force is drawn behind each frame. It is context: no tool selects
from it. Stepping forward onto a new snapshot shows a banner, and returns that moved by half a
metre or more are drawn in white.

## The quick way through a pack

1. Enter your name under **Labelled by**. It is remembered.
2. **Propose objects.** Fixed clutter comes back as one proposal a patch; everything else as one
   proposal an object, followed through the frames. Clicking one goes to its first frame.
   **Propose more** adds to the list: it finds only what nothing yet covers, never clears what is
   already there, and does not hand back anything you dismissed.
3. Click a proposal and step through its frames. Then:
   - **Accept** as a class, or **Noise** if it is not an object.
   - **Accept up to here** or **From here** to split a chain that ran from one car onto another.
     The rest stays proposed.
   - **Add to car 1** to merge it into the object being edited, which is how the two halves of
     a car that went behind a bus are joined. Frames the object already has are left alone.
   - **Dismiss** to drop it from the list.
4. Fix what is wrong by hand (below), then **Review all frames…** for the object.

Proposals can be listed by most frames, most points, furthest moved, steadiest return count
or earliest, and filtered by proposed type. Steadiest is the least lurching count from frame to
frame, which is the chain least likely to have hopped between things. The small and short ones,
mostly the speckle of every frame, are behind a toggle.

## Labelling by hand

1. Select the object's points in the editing view.
2. Choose a class and press **New object from selection**. Selecting first and naming second is
   the expected order.
3. **Save points** (**S** or ⌘S), or **Save and next** (**X**) to save and step to the next frame.
4. **Forward ▶▶** (⌘]) or **◀◀ Back** (⌘[) carries the mask through the frames on its own and
   saves them at once. It stops, and leaves you on that frame with the refused fit to nudge,
   where the object is lost, has doubled, could be in two places, is further than it could have
   moved, or takes in another object's points.

### Tools

| Tool   | Use                                                                                                                                                                                                       |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lasso  | Drag an outline. Command-drag for a rectangle. Shift adds, option subtracts. Shift-click takes the one return under the cursor; option-click removes the object's nearest one; a plain click does nothing |
| Sphere | A paint brush. Click or drag. `[` `]` size it, shift-scroll moves it in depth, option subtracts. Before the button goes down it shows where it would mark in every view                                   |
| Column | Paints 0.5 m columns in the Top view, from the voxels switched on. Option subtracts. `0`–`7` toggle a voxel, `↑` `↓` move the ground plane                                                                |

A brush takes its depth from the return nearest the cursor. Holding option, it takes it from
the nearest return **of the object** instead: in the Top view a car's returns lie over the
road's, and a brush riding the road passed a metre under the return it was meant to remove. A
stroke that removes nothing says so beside the brush.

The **depth slab** limits every tool along the view's depth axis. Set by hand, it is kept from
frame to frame until reset.

Voxel 0 is the ground, so excluding the road while keeping the bottom of a car standing on it is
one press of `0`. Where that leaves kerb or tarmac in, or the wheels out, the ground plane is in
the wrong place rather than the filter being too blunt: `↑` and `↓` move it a twentieth of a
metre, or a quarter with shift. **Estimate** puts it back where a twentieth of this frame's
returns lie below it.

**Grid angle** turns the views and the columns together so they follow the kerbs instead of the
sensor's mounting: the top view's axes become the lattice's axes, so the grid sits square on
screen, and the four elevations cut along the street. Changing it re-frames the views, because a
framing kept from before is a position in the old view plane. It
is the scene's `grid_azimuth_deg`, and **this window is not where that value lives**: it belongs
to `tools/s2-archive/map-marks.json`, one per site, because it is a property of the street and
is shared by every site on the same grid. What the window keeps is a working value, remembered
for this pack on this machine. When you have it right, type the site id and press **Copy**: that
gives you the one line to paste into map-marks.json, the same way the scene viewer's own angle
panel does. Nothing reads the angle back from the scene yet — see Limits.

Stepping to the next frame lays the last frame's selection over it in cyan. Arrows nudge it
(shift for 0.5 m), Return accepts, Esc dismisses. While it is on screen it claims all four
arrows, so the frame cannot step out from under it. For something that does not move, **Apply to
every frame** saves its mask into all of them.

⌘Z and ⇧⌘Z undo and redo selection edits.

### Two objects that are one

Click the object to keep, then tick the merge arrow on each of the others and press
**Merge N into …**. Every frame of them becomes a frame of the first, and they are gone. Where
both have the same frame the returns are unioned: two masks over one thing are two accounts of
the same returns. Several at a time, because a chain that broke twice comes back as three.

This is the repair for a chain that came back as two objects because it went behind a bus, and
the undo for a split that should not have happened. Merged frames go back to proposed even where
both sides were reviewed — what was checked was two objects, and nobody has yet looked at the
one — so step through them before reviewing.

### One object that is two

1. Make the object the one being edited, on a frame where the two can be told apart.
2. Take the second one's points out of it (option-drag with a brush). They are ringed in red.
3. Choose its class and press **Split off as new object**.

That frame is divided as you divided it. The division is then carried both ways through the
frames the object is labelled in: the pair is followed together and each return goes to
whichever of the two it is nearer. It stops where the second object cannot be found as itself,
which is where the label only ever covered the first. Every frame it changes goes back to
proposed, so step through them before reviewing.

## What counts

Reference truth is a **reviewed** frame of a **reviewed** object, and nothing else. Saving does
not review. [Per-frame evaluation](per-frame-evaluation.md#the-reference) is where that rule is
applied: a mask it does not certify becomes an ignore point, neither found nor missed.

- **Review this frame** reviews the saved points on screen. **Review all frames…** reviews every
  saved frame of the object, which is how frames an algorithm filled in become agreed.
- Both need the second-view check ticked and a saved, unchanged frame.
- Changing a reviewed frame's points puts that frame back to proposed.
- A frame records how its points got there (`footprint_carry`, `cluster_chain`,
  `persistent_voxels`, or none for by hand), and keeps that through a review.

A held-out number needs a frozen split as well
([freezing a split](per-frame-evaluation.md#freezing-a-split)). Freezing refuses an object with a
frame still proposed, or a reviewed frame whose completeness was never stated, and pins the
revision it froze: review every frame of an object before putting it in a split.

The **This frame** ring shows the frame's foreground in sixteen 22.5° sectors laid out as the top
view is: agreed, in question, and not labelled. Click a sector to go to what is left in it.

### Checks

Below the ring, **Checks** lists likely mistakes in the saved labels, worked out again after every
save. They are warnings: nothing stops a save. Click one to go to its object at the frame it is
about. `velocity lidar labels check --pack <pack>` lists the same, from the same rules.

| Check         | Warns when                                                                                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One frame     | An object has a mask in one frame only                                                                                                                        |
| Gap           | An object goes more than 10 frames without a mask between two of its masks                                                                                    |
| Speed         | Two masks of an object up to 3 frames apart put its centre further apart than its class moves: 4 m/s for a pedestrian, 15 for a cyclist, 45 for anything else |
| Shared return | A return is in two objects' masks in one frame                                                                                                                |
| Tiny mask     | A mask has one or two returns                                                                                                                                 |
| Twin          | Two objects' centres are within 0.5 m in three frames or more: one thing labelled twice                                                                       |

On kirk0's reviewed reference, 4,102 masks of 30 objects, the checks find 152 tiny masks (distant
or occluded returns, mostly right) and 4 gaps, and nothing else.

## Physical references

A mask says which returns belong to an object. A physical reference says what is known about its
body: where its centre or a named face was, which way it faced, how long, wide and high it is, and
how each of those is known. The two have separate files and separate reviews. Reviewing a mask
never reviews a pose, and a mask's optional `pose` is not read as a physical reference.

The service reads a pack's membership from the label set the pack is linked to, projected onto the
pack's samples and points, and a reference pins it by the label set's state digest. A pack with no
label set yet has no saved membership for a reference to cite.

References stay bound to the pack, in `physical-references.json` in its directory, with every
earlier revision kept byte for byte in `physical-reference-revisions/`. A physical save takes the
pack's `.annotations.lock`, is refused if the base revision changed, and checks every link against
the membership as it reads it at that commit. Membership is saved through the label set, under the
label set's own lock, so the two saves do not exclude each other: a membership edit that lands
after that read is found on the next load, as below. Each revision has two digests:
one over its exact bytes, and a **content digest** over the references alone. Two revisions with
the same content share a content digest; that is what an evaluation cites.

A later membership edit can still invalidate a saved reference: rejecting its object, or removing
a mask a reference cites. Membership saves are not refused for that, because the macOS client
saves membership without reading the references. Instead every load checks the links again and
lists what no longer holds, `validate` reports it, and the next save of references refuses until
those records are repaired or removed. Nothing is rewritten to mark them, so no file's bytes
change.

### The record

The document is `velocity.report/physical-reference`, schema version 1. Unknown fields are refused.

| Field                               | Meaning                                                                                   |
| ----------------------------------- | ----------------------------------------------------------------------------------------- |
| `pack_digest`, `dataset_id`         | The pack. Must match                                                                      |
| `source`                            | Sensor, VRLOG header and frame digests, coordinate and reference frame, transform, units  |
| `source.calibration_id`             | Optional calibration identity; evaluation holds each prediction to it                     |
| `objects[].object_id`               | An object the pack's membership declares and has not rejected                             |
| `objects[].body`                    | The body belief for the whole episode: `length`, `width`, `height`, axis convention       |
| `objects[].keyframes[]`             | One reviewed instant: sample, capture time, anchor, position, yaw, front and rear bumpers |
| `following[]`                       | A leader, `no_leader` or `ambiguous` decision over an interval, with gaps at instants     |
| `record_origins`                    | Every record ID ever held, with the origin it was created under. The store keeps it       |
| `revision`, `updated_utc`, `change` | Set by the store                                                                          |

Every component has a **status**: `observed` (the sensor saw it, in named frames), `inferred`
(from named frames or an external reference), `prior_only` (a named class prior) or `unknown` (no
value at all). Observed needs supporting frames; a prior must name itself. Bounds are conservative:
a dimension is `lower_m`/`upper_m` with an optional `value_m`, a position has a horizontal
`bound_m`, a yaw a `bound_rad`, a gap `lower_m`/`upper_m`. They say what the record's
`uncertainty_assumptions` state.

Observed claims are held to the returns. Every frame a record cites must hold returns of the
object in its mask (for a gap, of the parties it cites). An observed position, yaw or bumper at a
keyframe, and an observed gap or gap bumper, must cite its own sample. A claim the returns cannot
test is refused as observed; state it as inferred.

- **Span.** A dimension is `full` or `partial`. A partial span is an observation of part of the
  body and carries only `lower_m`. An observed dimension is measured in its cited frames: height
  from the returns, length and width along the axis of a keyframe at that frame. It is refused if
  no cited frame can measure it, or if the returns fall short of its lower bound by more than
  0.5 m.
- **Bumpers.** An observed bumper must be reached, to within 0.5 m, by the keyframe's own returns
  along its axis: at the anchor when the anchor is that face, and otherwise half the body's lower
  length from the centre. With neither a face nor a centre and a length, it cannot be observed.
- **Anchor.** A keyframe's position is the `body_centre`, or the centre of the `front_face`,
  `rear_face`, `left_face` or `right_face`. A face may declare `offset_m` and `offset_bound_m`, the
  distance from it to the centre; that offset must agree with the body's own bounds. A face with no
  offset locates the face, not the centre. The anchor is never a mask's centre.
- **Axis.** Yaw is the direction of the body's front (`x_front_y_left_z_up`). The axis is
  `resolved`, `front_rear_ambiguous` (known modulo half a turn) or `unknown`. Only a resolved axis
  may name a bumper or a face.
- **Shared errors.** `shared_errors` name an observation that several components rest on, such as
  one outline fit that places the centre and bounds the length. Anything derived from several
  components is bounded by adding their bounds, which holds however their errors are correlated.
- **Following.** A gap is `along_follower_axis`: the leader's rear extreme minus the follower's
  front extreme, projected onto the follower's body axis. For aligned cars these are the bumpers.
  It is a straight chord, not the along-path headway arc. A gap is no better known than the weaker
  of its two bumpers, and a bumper no better known than its party's keyframe at that sample says:
  a party whose axis is unresolved there has no named bumper, and an observed bumper needs the
  party's keyframe there. Two reviewed records for one follower that overlap must agree on the
  decision and leader, and cannot both give a gap at one sample; a proposal may disagree with a
  reviewed record.
- **Review.** Each body, keyframe and following reference has its own `review`: status, origin,
  method, author and uncertainty assumptions. A `tracker_assisted` record names the tracker output
  it came from, and never becomes `independent`: not by review, not by editing its origin, not by
  deleting it and adding it back under its old ID. Only a reviewed, independent record is truth.

A keyframe covers its own sample and nothing else. Frames between keyframes have no reference
until someone reviews one there.

### Authoring in the window

Physical references are authored in the annotation window, in the **Physical** mode chosen at
the top of the right-hand column. The window never writes `physical-references.json` itself: it
sends each edit to the local server, which applies the rules below, and shows what the server
answers. The server must hold the same pack folder the window opened, under its
`--lidar-annotation-dir`. A pack opened from anywhere else can be viewed, but not saved.

Entering the mode pauses the link with the main view. The main view draws the tracker's boxes, and
a reference is independent only if its author has not seen them, so keep the main window's boxes
out of sight while authoring. If you have used its estimate, disclose it under **I used the
main-window estimate** and name the estimate/run/stage. **Declare assisted authoring** marks
current unsaved and later edits as tracker-assisted. Undo cannot erase that disclosure; unchanged
saved independent revisions remain in history. A pending independent proposal cannot be reviewed
as independent after viewing an estimate. **Continue as assisted proposal** forks it without
changing previously reviewed independent records; save that proposal before reviewing it.

For assisted work on a tuning pack, **Start from tracker estimate · assisted** imports the chosen
arm of a report already open in Compare. It requires the same pack/object and exact timestamp,
a unique association, and a stated physical body centre. A medoid, visible OBB centre, nearest-time
match or unknown point meaning is refused. Direct main-window import is not available: that
stream does not state its physical position semantics. Save or discard outstanding work first.
Existing shared size and marked poses are retained; import is available only at an unmarked frame.

The imported values are inferred proposals with lasting tracker provenance and a digest of the
report bytes. Their bounds remain absent: state conservative bounds and assumptions yourself,
then save and review. The original estimate is a dashed pink outline in Top while you edit.
It is a source sketch, not another independent reference. Discard removes that session's ghost.

1. Choose the object in the list. Membership and identity come first, in Points mode: the fit
   reads only a reviewed object whose every frame is reviewed, from the saved masks.
2. **Fit to reviewed points** is first in the column. **Fit object** measures the size from the
   frames that show it end to end and places a pose at each of them; **Fit pose here** places the
   pose at this frame and keeps the draft's size if it has one. The fit fills the draft as one
   undo step and stores nothing. Below the buttons it shows the fitted size, any notes (returns
   apart from the body usually mean a mask holding something else), and what this frame shows of
   each face: seen or not, why, and its bound with the terms it adds up. See
   [Fitting to reviewed points](#fitting-to-reviewed-points) for what a fitted box means.
   **Refine lifecycle** extends this same fit across every reviewed frame, using one persistent
   body. Resolved, uncontaminated frames support its dimensions; sparse, detached or ambiguous
   frames abstain. Its diagnostics name the extent-supporting frames, every target and the
   latest capture time used. Earlier poses are explicitly non-causal; hidden ends stay inferred.
   The action replaces this object's draft poses, including removal at abstained frames, in one
   undo step. It does not change the original online track or accept a physical reference.
   The same headless workflow is `velocity lidar annotation-reference fit --lifecycle`, with
   `--diagnostics` retaining the lifecycle support and abstentions beside the normal import file.
   Lifecycle imports name `replace_keyframes` and require `--replace`: the complete pose set is
   replaced, so an old pose cannot survive at a frame where the new fit abstained.
   For a read-only gap comparison, keep the baseline view unchanged and import the
   proposals into a separate view of the same pack and membership. Run
   `velocity lidar annotation-reference compare-following --pack BASELINE_VIEW --candidate-pack PROPOSAL_VIEW --out DIAGNOSTIC_JSON`.
   The diagnostic holds the baseline's reviewed leader decisions and interval samples
   fixed, retains missing poses/endpoints, and reports candidate minus frozen gap values
   only where both exist. Both versions use their own follower axis; a change can include
   heading as well as endpoint displacement. Candidate geometry uses the same bounded
   preview semantics as VV, without reviewing the body or pose. This is a proposal
   comparison, not an acceptance score, an online-tracker rerun or evidence of improved
   physical accuracy. Do not use the result to update online DRAC or ground truth.
3. **1 · Object size · all frames** holds one length, width and height for the whole episode.
   Each dimension is **Full**, **At least** or **Unknown**; there is no evidence picker. A fitted
   dimension says how it is known beneath it. Set by hand, a full value is inferred from the
   frame it was read at and a lower bound is an observation of that frame. Enter a whole span as
   **value ± tolerance**; **Exact min/max** keeps asymmetric bounds. A value without `±` is
   flagged beside the field.
4. **2 · Pose at this frame** shows the pose at a glance: its anchor, position and heading with
   their bounds, and what is still missing. The one judgement per end is a checkbox, **Front is a
   real end in this frame** and the same for the rear: tick it when this frame's returns reach
   the vehicle's real end, not the edge of something in front of it. Unticked, an end is placed
   by the body's length when that is known end to end. Everything else is under **Adjust by
   hand**: the axis, heading and its bound, the anchor and its offset, the position (click in Top
   to place it; a typed position is an observation of this frame), **Anchor height (optional)**,
   which is the anchor's height and not the body's, shared errors, and the method and
   assumptions. A named face position is its **face centre**; its offset is only along the
   inward normal.
5. Method and assumptions fill themselves: a fitted record states the fit's, and a record whose
   bounds are set by hand states that they were read off the returns with the tolerance beside
   them. The server checks the draft as you edit and says what it would refuse, and which
   reviews a save would reset. A refusal appears in red beneath the field that causes it: a
   missing `±` beneath the position row, missing assumptions beneath the method, an end the
   returns do not reach beneath its checkbox. A closed group that holds a refused field, such as
   **Adjust by hand**, stays open until the refusal is fixed, and the line above **Save proposal**
   names where to look. A refusal with no field on screen, such as one in a pose at another frame
   or in a following record, is shown in full above **Save proposal** instead. Each refusal keeps
   the service's own message under **Service detail**.
6. **Save proposal** (**S**) saves the draft as a new revision; **Save and next** (**X**) saves it
   and steps to the next frame. A save never reviews anything. A changed body dimension is a new
   body under a new ID, and every keyframe of that object returns to proposed.
7. Inspect the saved record in both views, then **Review body** and **Review saved pose**,
   separately. Review is refused while the draft has unsaved changes, because it confirms the
   saved record.

The object list shows three separate progress lines: membership frames, the body's review, and
keyframes saved and reviewed. A pose is a keyframe: one marked instant, with no interpolation
between it and another. Use **Poses: N marked frames** to return to a recorded pose after saving or
discarding current edits. The overlay immediately draws an editable marker after placement, even
before its bound is entered; **bounds not set** marks that sketch as incomplete. A missing bound
is never written as zero or used for scoring. The supported geometry summary still requires
bounds. The overlay draws a marker and its bound for a supported position, an arrow for a
resolved axis, an unsigned line for an ambiguous one, and a
box only when centre, yaw, length and width are all known. It labels each reference as unsaved,
proposed or reviewed, and uses a different line style for each.

The elevations and the 3D view draw the same box whole, in the same three colours: orange
unsaved, yellow proposed, green reviewed. A reference has a footprint and at most a height, and
no floor, so the box is stood on the object's lowest return in that frame (the column grid's
ground where it has none) and is as tall as the body's height, or its returns when the height is
not known or is less. The height drawn is for looking; nothing reads it back. In an elevation a
turned box shows its near and far vertical edges inside the outline.

Unsaved physical work guards stepping, switching objects, opening another pack and closing the
window, as unsaved membership does. Undo and redo apply to the draft only. After a conflict,
**Reload, keep draft** rereads the stored references and keeps your draft to reconcile against
them. If a save gets no answer, the window will not save again until it has reloaded, because the
first save may have committed. **Reload** reads the saved physical document and reports the
revision or explains that none exists. It does not create a body, import a tracker box, or discard
unsaved object membership.

More in the Physical column:

- **Drag handles** in the Top view: drag the square to move the anchor with the size and yaw held,
  the dot to turn the pose about the body's centre (the first turn creates a front/rear-ambiguous
  axis), and the diamond at the far end of the body to revise its length with the anchor held.
  A pose anchored on a face, as a fit that saw only one end leaves it, keeps its centre when
  turned: the face swings round it, and a typed heading does the same. The
  outlined square labelled **width** revises width about the supported centre, keeping position,
  heading and length fixed. A side-face anchor has no width handle: its inward offset would need
  an explicit coupled edit. Resizing carries the dimension's stated interval with its value and
  is a body change: saving it makes a new body and returns every keyframe of the object to
  proposed. A drag is one undo step.
- **Copy keyframe from sample N** starts this frame's keyframe from the nearest one. The copy is
  a proposal: whatever the source observed becomes inferred from the source's frames, and its
  origin stays the source's. Check it against this frame's returns before claiming anything
  observed.
- **Shared errors** name one observation several components rest on, such as one rear-face fit
  that placed the anchor and bounded the length.
- **Stale records** after a membership change (a rejected object, a removed mask) can be removed,
  or moved to another object after a merge. Moving refuses when the target already has a body or
  a keyframe at the same sample.
- **History** lists every saved revision. **Restore** makes an old one current as a new revision;
  the current one stays in history.

A review records the membership revision it was made against. If membership later changes in a
frame the record rests on (its own frame, or any frame it cites), the column lists it under
**Reviewed, but membership changed since**, and it can be reviewed again. The link checks alone
would miss this, because every link can still hold while the points a person judged are
different.

Membership saves refuse to make one return belong to two objects in a frame, because Go's tools,
the physical service included, refuse labels where one does, and a label set cannot hold one. The
refusal names the sample, the point and the two objects.

When a proposal cannot save, common messages name the object, size field or pose frame and say
which bound or citation is missing. **Service detail** preserves the exact validator message
and internal IDs for an issue report. A prior-only size still needs its named prior and bounds;
it is not scored. These explanations do not relax the writer's validation.

### Comparing with an estimate

**Compare** mode opens a per-frame evaluation report run with `-physical-reference` (see
[per-frame evaluation](per-frame-evaluation.md#physical-references)) and shows, at each frame, the
reference the report scored beside the chosen arm's estimate. The window writes nothing while in
this mode.

- The report must be for this pack. The column shows its split, the membership revision and the
  reference revision it scored, and whether that revision is still kept with the same bytes. If
  the references have moved on since, the report is still shown as it was scored. It is never
  mixed with the current references; run a new evaluation to compare those.
- For each object at this frame it shows the matched track, the centre, yaw, dimension and end
  errors against the reference bounds, and why any component was not scored. It also compares
  the reference's movement since the previous frame with the estimate's, so a real turn is not
  read as jitter. A medoid or visible-return centre is labelled as that, never as a body centre.
  Following instants at the frame show the reference gap, the estimate's gap and the error. In
  the elevations each layer is a vertical at its own planar position: the report records no
  heights.
- A reviewed record whose membership changed after its review is shown by the evaluator and not
  scored, with its own reason, and the report's caveats name it. Review it again against the
  scored membership and run a new evaluation.
- **Seeing is recorded.** Once an estimate for an object has been shown, any later edit of that
  object's reference is saved as tracker-assisted, naming the estimate, in any mode. A record
  saved as independent is not relabelled. The edit becomes a new record, and the independent one
  stays in history. This is kept per pack across launches, and cannot be cleared from the window.
- A pack whose `segment.json` role is `held_out`, or a report of a held-out split, is not
  compared.

### Freezing from the window

The web [labelling workspace](labelling-workspace.md) previews and freezes the same way, from
a label set's page, and tracks what is left to review before a freeze.

**Freeze Split…** (beneath the editing column) freezes a reviewed split through the service. The
window does not author the split: choose a draft file in the CLI's format
(`velocity.report/split-draft`), naming each pack by its folder beneath the service's annotation
folder, as the physical-reference service names packs. **Preview** shows what the service would
pin: for each pack its membership revision and digest, its physical revision and digests (or that
it has no physical reference pin), each object's
partition, each object's body and keyframe review, the components that reviewed keyframes leave
unavailable, and every problem that stops the freeze. **Freeze** is enabled only when the preview
is of the chosen draft and says it would freeze; it writes the split once, under the name you
give, into `splits/` beneath the annotation folder, and refuses to overwrite. A new revision of an
existing split names it under **Supersedes**. The same rules refuse a freeze on the command line;
the button is not where they are enforced.

Open **Optional facet evidence · proposals, not truth** to pin saved facets for a pack. Enabling
the pack's toggle adds `feature_revision: 0` to this freeze request, which previews the saved
head. A positive revision already named in the draft is retained; disable the toggle to omit the
pin. This changes the request, not the draft file. A pin records exact bytes, canonical content
and counts of active/retired facets, supported frames, absence/rejection decisions and body
registrations, including how many were tracker-seeded. None becomes physical truth. A body
registration keeps the physical revision it was made against; when that is not the revision the
split pins, or the split pins none, the facet pin records the registration's revision and digest
under `physical_divergences`, and the sheet says so. That is recorded, not refused. Changing a
facet pin or **Supersedes** requires another preview. Support must remain definite in the frozen
object mask, even when its original observation pins an older mask revision. An unavailable
facet revision refuses the freeze. Feature-free freezes keep schema version 3; opting into facet
pins writes version 4. Existing version-2 and version-3 bundles remain readable.

### Importing and validating

An independent reference measured elsewhere comes in through an import file,
`velocity.report/physical-reference-import` version 1. It holds `pack_digest`, `dataset_id`,
`source`, `objects` and `following` exactly as the record does, without the fields the store sets.
The optional `replace_keyframes` array names objects whose complete pose sets must be replaced.
Each needs a replacement body in the import and explicit `--replace` permission. Older strict
readers reject this field rather than silently retaining poses that a lifecycle fit rejected.
It is merged into the current references, and the merged document passes every check a save
makes, including the stored origin ledger and the links, before it is saved as a new revision. It
is never checked on its own, since it may add a keyframe to a body already stored:

```bash
velocity lidar annotation-reference validate --pack "$PACK" --file references.json
velocity lidar annotation-reference import --pack "$PACK" --file references.json --author "$NAME"
velocity lidar annotation-reference validate --pack "$PACK"
```

`validate --file` is a dry run of that import, `--replace` included, and writes nothing: what it
passes, the import passes against the same stored state. An import that would replace a body, a
keyframe at the same sample or a following reference is refused unless `--replace` is given.
`validate` on its own checks the stored references against the current annotation and names every
record that no longer holds; on a pack with none it says so. `validate --revision N` checks a
retained revision. Each command prints the revision, the digests and the counts, including how
many keyframes are reviewed and independent.

### Drafting a following reference

The window shows following references but does not author them. `draft-following` writes the
import file for one decision: what a follower follows over an interval of samples.

```bash
velocity lidar annotation-reference draft-following --pack "$PACK" --follower "$FOLLOWER" \
  --leader "$LEADER" --first 120 --last 180 --author "$NAME" --reviewed --out following.json
velocity lidar annotation-reference import --pack "$PACK" --file following.json --author "$NAME"
```

`--decision` is `leader` (the default, with `--leader`), `no_leader` or `ambiguous`. The decision
is yours; the gaps are not typed in. For a leader, the helper drafts a gap at each sample in the
interval where both parties have a reviewed, independent keyframe that places the bumper the gap
needs: the follower's front and the leader's rear. The gap is the leader's rear minus the
follower's front along the follower's axis, its status the weaker of the two bumpers', and its
bounds add both bumpers' bounds and the chord the follower's yaw bound sweeps across the
separation. Every other sample where either party has a keyframe is listed with the reason it has
no gap: no keyframe for the other party, a keyframe not reviewed or tracker-assisted, a bumper the
keyframe does not place, or a leader behind the follower. Those instants score as having no gap
reference.

The draft is checked exactly as `validate --file` would check it, and is written only if the
import would accept it. An existing file is never overwritten, and nothing is stored until you
import. A following record has no review step after import, so its review is the one it is
imported with: without `--reviewed` it is a proposal, which scoring counts as unreviewed. To
review a proposal, draft it again with `--reviewed` and the same `--id`, and import that with
`--replace`. `--tracker-source` names tracker output the decision was made against; the record is
then tracker-assisted, and a later draft under its ID cannot make it independent.

### Fitting to reviewed points

Once an object and every one of its masks are reviewed, `fit` measures its body from those
returns instead of asking you to type it: its length and width from the frames that show them
end to end, its height as a lower bound, and a pose at each frame that measured them and at any
`--sample` you add. It writes the result as an import file of proposals
([plan](../../plans/lidar-physical-fit-to-points-plan.md)):

```bash
velocity lidar annotation-reference fit --pack "$PACK" --object "$OBJECT" --sample 504 \
  --author "$NAME" --out fit.json --diagnostics fit-frames.json
velocity lidar annotation-reference import --pack "$PACK" --file fit.json --author "$NAME"
```

What a fitted box means:

- **The plan-view envelope of the reviewed returns**, mirrors included. A face sits at the
  outermost return along its normal, ignoring at most five stragglers.
- **The front is the direction of travel.** An object that does not move gets a
  front/rear-ambiguous axis and no named ends.
- **Every bound is a conservative half-width** that adds named terms: the azimuth step where a
  face is seen edge-on, range accuracy where it is seen face-on, the stragglers ignored, and the
  chord the heading bound sweeps. The command prints each term for every pose's ends and sides;
  `--diagnostics` writes them for every frame.
- **An end is seen** when it faces the sensor, or when the side facing the sensor runs to it, and
  nothing nearer lies just beyond it. An end that a nearer return borders is reported as cut.
- **A length or width is stated end to end** from at least three frames that measure it, as the
  90th percentile of their spans: one frame's span is a lower bound, because a frame sees at most
  the whole body. With fewer frames it is a lower bound.
- **Returns apart from the body** along its axis are reported in runs of frames, with the worst
  frame named. They usually mean a mask that holds something else.

Every record is a proposal with method `fit:mask_v1`, independent of the tracker, with its
uncertainty assumptions written out. Import it, check each pose in the window, and review the body
and each pose as you would anything typed by hand. Fitting over a body or keyframes already stored
needs `--replace`, as the import would. The file is checked as an import before it is written, an
existing file is never overwritten, and nothing is stored until you import. The fit refuses an
object with proposed masks, and a pack with a site transform, whose sensor position it cannot
know.

### Scoring against physical references

The [per-frame evaluator](per-frame-evaluation.md) scores two estimate versions against the
reviewed masks at a visible-mask position. That comparison is for identity; it is not a body-centre
accuracy score and is not relabelled as one. `-physical-reference` adds a separate physical score
for each arm against these references:

```bash
bin/lidar-ground-truth-eval perframe -pack "$PACK" -split-manifest "$SPLIT" -split tuning \
  -allow-tuning-split -physical-reference \
  -a-label near_edge -a-db "$DB" -a-param-hash "$PARAMS" -a-stage online -a-declared-baseline -a-solid-body \
  -b-label medoid -b-db "$DB" -b-param-hash "$PARAMS" -b-stage online -b-declared-baseline \
  -json physical.json -markdown physical.md
```

| Flag                             | Meaning                                                                                                     |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `-physical-reference`            | Score each arm's centre, yaw, dimensions, bumpers, box, following gap and leader choice                     |
| `-physical-reference-revision N` | Score a retained revision; the default is the current one. Both are recorded                                |
| `-physical-gate-metres M`        | How far a prediction's point may be from the reference centre, or anchor (3 m)                              |
| `-following-criteria FILE`       | Cite a [following-criteria record](#the-following-criteria-record) and read the following strata against it |

An arm is read from `lidar_track_estimates` by default, from `lidar_track_solid_bodies` with
`-a-solid-body`, or with `-a-boxes` from the published box a replay files beside each online
estimate (`lidar_track_observations`), read as the body through `TrajectoriesFromBoxes`. A box arm
needs `-a-stage online -a-declared-baseline`, cannot also be `-a-solid-body`, and is named by the
estimates' version; its identity reports the table and the observation model
`published_box/<the estimates' model>`. A box records no face, so every endpoint it places is
temporally inferred and its sigma is a lower bound (see the
[headway report](headway-report-oracle.md#what-a-persisted-row-supports)). With
`-a-measurements` the arm is the measurement each online estimate's update consumed
(`lidar_track_residuals`): the L4 cluster position under the replay's position model, on the track
the filter gave it to, in place of the filtered state. It names the estimates' version, cannot be
combined with `-a-boxes` or `-a-solid-body`, and its identity reports the residual table. The same
flags with `-b-` select arm B.

Each arm's physical result also carries `centre_by_view`. It places every pose with a compared
centre by the reference centre's range from the sensor (at the pack frame's origin) and its
aspect, the angle between the line of sight and the reference heading's axis, from 0° end on to
90° broadside. Each pose gets its offset toward the sensor, positive where the prediction sits
nearer the sensor. The poses are pooled per prediction reference by object, by range band (under
10, 10 to 20 and 20 m or more), by aspect bin (0 to 30°, 30 to 60° and 60 to 90°) and by both.
Reference poses with no compared prediction are counted unmatched, by object.
[geom0015](../../../data/experiments/geom/geom0015.md) reads it as kirk0's measurement-bias
baseline.

A prediction matches a reference by source (every row's sensor, and one calibration: the
reference's, if it names one), by capture instant (the frame tolerance), in the pack's frame, and
by object: at each sample, reviewed keyframes and predictions pair one to one, nearest first,
within the gate. Objects the split manifest puts in another split take no part, so another split's
references never change this one's outcomes; a prediction of such an object, like one of an
untracked neighbour, may then match a scored object inside the gate.

A component is scored only where the reference has it, reviewed and independent, with its bound.
A derived bound adds its inputs' bounds and the chord a yaw bound sweeps with its lever arm. Each
error is reported beside that bound. Only a body-centre prediction scores the centre: a medoid or
a visible-box point is counted as a missing prediction, and its distance from the body centre is
reported only by prediction reference. A signed front or rear needs a scorable yaw, and an
ambiguous axis gives an axis error and an unsigned comparison of both ends, never a signed front or
rear error. A box overlap needs a complete box on both sides. The gap is the behaviour layer's
projected footprint gap, along the reference follower's axis. Where that keyframe has no resolved
axis, the gap is counted as unknown geometry (`follower_axis_unavailable`) rather than measured
along the prediction's own heading; so is a gap whose leader the episode does not score
(`leader_outside_episode`) or has no keyframe for (`no_leader_keyframe`).

Every object of every episode is expected at every sample where it has a mask or a keyframe, and
every follower once at each sample its following records cover, whichever record speaks for it. Each
expected instant is **scored**, or counted, per component, as **unknown geometry** (no keyframe
there, not reviewed, tracker-assisted, or the component unknown, a prior, a lower bound only),
**unmatched** or **missing prediction**, with its reason. A reviewed `no_leader` or `ambiguous`
decision is counted as **not following**. Each per-instant record keeps the reference layer, the
prediction layer and the comparison apart, and names the reference revision and the estimate
version, so an inspector showing it cannot pair one instant's reference with another's estimate.
Consecutive scored centres also report how far each layer moved: a step at a face change that the
reference does not make shows up there.

#### The following-criteria record

The following limits are predeclared on tuning data before any held-out window is read, as the
geometry levels are in the [geometry convergence criteria](geometry-convergence-criteria.md) (W0).
That record is prose. This one is a versioned JSON file that the scorer reads and cites
([l8fol0004](../../../data/experiments/l8fol/l8fol0004.md)):

| File                                                                                                    | What it is                                                       |
| ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| [`config/criteria/following-limits.schema.json`](../../../config/criteria/following-limits.schema.json) | The layout, schema version 1                                     |
| [`config/criteria/following-limits.draft.json`](../../../config/criteria/following-limits.draft.json)   | The unpinned template. It chooses nothing: every value is `null` |

A record holds:

- **Limits:** the gap error limit (on a stratum's 95th percentile of the absolute gap error, by
  nearest rank), the reference precision, the nominal coverage and the accepted coverage range,
  the minimum independent encounters per stratum, the maximum missing and suppressed shares of
  opportunity, and the wrong-leader tolerance.
- **Valid following:** the definition E-01 fixed, with its values and the ceiling chosen by E-09's
  rule. These are the measurement floor, opportunity floor, band edge, net ceiling (4 or 6 s, with
  a provisional flag), hysteresis margin, minimum dwell and sensitivity ceilings.
- **Bootstrap plan:** draws, seed, family confidence and correction.
- **Status and provenance:** the status, and once pinned, the `D-NN` that pinned it, the date and
  the tuning split and report it was drafted on.

The file is read strictly: an unknown field or trailing data is refused. A **draft** may leave
anything `null`. A **pinned** record must state every value. Never edit a pinned file. Copy the
template to a new file, fill it, set `status` to `pinned` with the decision and date, and cite the
new file. An amendment is another new file under another decision.

```bash
bin/lidar-ground-truth-eval perframe ... -physical-reference \
  -following-criteria config/criteria/following-limits-kirk0-r1.json -json physical.json
```

`-following-criteria` needs `-physical-reference`. The score cites the record in its reference
identity as `following_criteria`: the path as named, the record id, the SHA-256 of its bytes, its
status and decision, and the values the verdicts need that it leaves unset. A changed limit is
therefore a changed digest. A verification bundle keeps a copy of the record, and `verify-bundle`
refuses it if the record has changed where it was cited.

**A held-out split** is refused when no record is cited, or when the cited record is a draft. It is
admitted once the record is pinned, and the first caveat then names the record and its decision.
The geometry components of a held-out score are reported, but the scorer does not read W0's
levels. On a tuning split a draft is a preview: every interval is reported, and a stratum that
needs an unset value is insufficient. Missing truth or a missing criterion is insufficient
evidence, never a pass.

#### Leader choice

Each instant of a reviewed, independent following record also carries the arm's own leader choice
(`leader_choice`). The arm's trajectories are analysed by the following method
(`following_encounter_v1`) under the field run's bounds. Those bounds are the analytic scenarios'
uncalibrated values, and their hash is reported. The pairing decision for the track matched to the
record's follower at that sample is then set against the record:

| Record      | Right                                    | Wrong leader                                                                     | Missed leader | Refused                                |
| ----------- | ---------------------------------------- | -------------------------------------------------------------------------------- | ------------- | -------------------------------------- |
| `leader`    | The track matched to the record's leader | A track matched to another reviewed body, or to none while the leader is matched | Free flow     | `ambiguous_leader` or `no_common_path` |
| `no_leader` | Free flow                                | Any leader                                                                       | -             | A suppression                          |
| `ambiguous` | A suppression                            | Any single leader                                                                | Free flow     | -                                      |

A wrong leader with an accurate gap is still a wrong leader. An instant is **unscored**, with its
reason, when its follower has no truth keyframe there or no matched track, when the estimator never
evaluated the follower, or when neither the chosen track nor the record's leader can be identified
with a body. An instant is also unscored when the arm's leader choice could not be read at all;
the result then says why.

#### Strata and verdicts

`following_acceptance` reads the following instants by stratum (method `following_acceptance_v1`).
Each sample of a reviewed leader record whose gap reference is usable is one **opportunity**,
counted once per follower and sample however many episodes hold it. An opportunity is one of:

- **Imprecise:** its reference half-width exceeds the reference precision. It is counted and never
  scored toward a pass.
- **Wrong leader.**
- **Suppressed:** a refused choice, a follower never evaluated, a body the behaviour layer could not
  project, or a gap it would not publish.
- **Missing:** no match, no prediction, or free flow.
- **Scored.**

A **gap** stratum is the follower's and leader's reference class, and its unit is the body pair. A
**leader-choice** stratum is the record's decision and the follower's class, and its unit is the
body pair, or the follower body for a `no_leader` or `ambiguous` record. Bodies and body pairs are
counted by reviewed object id, never by track id, so a fragmented track does not inflate the
count. Each stratum reports its bodies, body pairs and units, and the Kish effective count of its
units weighted by their cases. The encounter floor is read against that effective count, so one
long encounter beside a short one counts as nearer one than two.

Each stratum's units are drawn with replacement under the record's seed. Each test's interval is
the percentile interval at 1 − α/m, where α is one less than the family confidence and m is the
number of tests across the arm (Bonferroni). The tests are:

- **Gap strata:** p95 of the absolute gap error against the limit, coverage against its range, and
  the missing and suppressed shares against their limits.
- **Leader-choice strata:** the wrong-leader share against the tolerance.

A test passes when its whole interval is within its limit and fails when its whole interval is
beyond it. Otherwise it is insufficient, and it is also insufficient when the statistic is
undefined on any draw or its limit is unset. A stratum is **insufficient** when a value it needs
is unset, when its effective count is below the floor, when leader choice could not be read, or
when none of its references was precise; it still lists the tests it fails. Otherwise it **fails**
on any failed test, is insufficient on any insufficient one, and **passes**. The arm's verdict is
the worst of its strata. The Markdown gains a "Following acceptance" table.

What this does not do yet. The valid-following definition is recorded and validated, not applied
to the scored instants, so the count of `leader` records each candidate ceiling keeps (E-09) is
still read by hand. The strata expected are not listed in advance. The along-path gap waits for
persisted paths.

## Feature candidates

Choose **Facets** in the editing-mode menu after saving the active object's membership
in **Object Points**. Choose **Sphere** to click a return, or **Lasso subset** to draw an exact
subset through the current depth slab. Shift adds to the draft subset; Option removes from it.
Both tools select only that object's saved, definite returns. It cannot add or subtract object membership. Orange rings mark an unsaved
feature preview; cyan marks saved support. The mode, feature ID, method and proposal origin remain
visible. The companion 3D view supplies object context; feature rings are in the orthographic views.

1. Enter **Labelled by**, choose the object, and select **New facet**. Click a return in either
   orthographic view. Dragging pans rather than painting object points.
2. For a sphere, adjust its radius; it starts at **0.20 m**, a **0.40 m diameter**. Check top and elevation
   views. The selected returns must be saved definite members of this object, with conflicting
   or uncertain object claims excluded. A lasso retains exact selected indices; its enclosing
   sphere is a selection envelope, and resizing does not broaden it. Different features may
   overlap, so their support must not later be counted as independent evidence.
3. Name the feature and choose unknown, edge, corner, patch or protrusion. A semantic hint such as
   “wing mirror” is optional. These are descriptions, not recognition presets: the tool does not
   fit a right-angle corner, recognise a headlight or detect a wheel-well recess.
4. **Save facet proposal** retains a proposal under a persistent feature ID. **Reject**, **Missing**
   and **Occluded** retain decisions without measured support. Missing/occluded can be recorded for
   an existing feature even when this frame has no return to click. **Cancel / stop** drops only
   the unsaved proposal. No feature action reviews a physical pose or changes an object mask.
5. **Preview next frame** moves to one consecutive source frame and proposes fresh return indices
   inside that same object's saved domain. A lasso carries its occupied voxel shape, rather than
   selecting every return inside its enclosing sphere. Its radius stays an envelope; edit the
   subset with a lasso. Inspect, accept, reject or stop before continuing. It does not save
   automatically or jump across gaps. A weak/ambiguous fit, changed
   membership or already annotated next frame stops it; seed that frame manually if appropriate.
6. To revise saved support, select the feature and use **Edit this frame**, then click or resize
   and save. Names/types/hints are saved with that frame edit. Reopen the pack and select the same
   ID to inspect its saved decisions. **Edit this frame** preserves a lasso's exact support.
   Historical revisions retain the earlier interpretation. At most four facets can be active for
   one object. **Retire facet, keep evidence** frees a slot without deleting observations; a fifth
   activation is refused. Zero active facets is a supported abstention.

**Facet frames: N decisions** returns to a recorded support or absence decision. **Previous facet
frame** and **Next facet frame** keep the selected facet identity. Save or cancel outstanding
work first; a current frame filter is not bypassed. The panel separates supported frames from
absence/rejection decisions, so a long list of occlusions is not mistaken for measured support.

**Inspect retained revision** opens one of the twenty most recent saved facet revisions for
inspection. Its subsets and body registrations retain their original membership/physical pins;
later mask edits do not silently rewrite them. The revision is read-only, including when it is
still the latest. **Return to latest** restores the editable head. Save or cancel a draft before
switching revisions. An unavailable revision is reported rather than substituted with today's
document. Offline archives can be inspected read-only, but service validation is needed before
editing. The service also accepts an exact positive `revision` on the facet GET endpoint; POST
refuses that parameter.

The proposal is deliberately limited: it uses observed-object centroid translation and a small
local footprint search, with 0.25 m voxels. It does not estimate rotation or establish that every
selected return belongs to the same physical surface. Nearby competing fits are checked at the
feature scale. Changing visibility can shift the observed centroid; reject an implausible result.
A missing or hidden feature is not a new measurement. General feature recognition, directed
front/rear placement, part motion and full rigid registration remain unfinished. The compact
feature and straight-edge paths below can store horizontal body registration proposals; unresolved relations stay
explicitly unresolved.

**Geometry check · proposal only** reports an initial line or surface fit, its span, transverse
spread and residual. A line needs at least three returns and sufficient span; a surface needs
non-collinear support in two directions. The initial sampling floors are 0.10 m span and 0.05 m
surface spread, with a covariance ratio at most 0.10; they are experimental support checks, not
calibrated sensor uncertainty. A scan boundary can still look like an edge. A surface leaves its
two tangent directions weak, and its visible centre must not become a fixed body anchor. Compact
features require a repeatability check across frames. These diagnostics neither review a facet
nor establish a rigid relation.

**Facet support** shows the selected definite returns as a share of the saved object's definite
returns in this frame. It is not accuracy or a minimum percentage: a small repeatable mirror tip
can be useful. Facets may overlap. A stale mask pin, unsaved object points or support outside the
current definite mask withholds the percentage rather than borrowing a new denominator. Missing
and occluded decisions have no measured support. **New facet** is disabled at four active facets;
retire an existing one to free a slot without deleting its evidence.

### Registering a compact feature or straight edge to the body

For a repeatable **Corner** or **Protrusion**, first save accepted feature support in two frames.
The registration panel shows the prerequisites: two distinct saved support frames, this frame's
current definite mask, and a reviewed resolved body/pose with explicit bounds and named assistance
where applicable. An incomplete prerequisite keeps registration disabled; point/segment checks
run when the chosen returns are registered. Save outstanding Physical edits first.
Review the body and a resolved physical pose at the source frame against the same
saved membership. In **Body registration · proposal**, select the exact physical spot with
**Fixed return**. Alternatively, enable **Inspect returns**, hover that spot, press **M**, then
choose **Use pinned return**. The chosen return is yellow in the orthographic views. Name what
makes it repeatable, such as the outer rigid mirror tip, and enter a positive return uncertainty
in metres before choosing **Register to saved body**.

The stored coordinates are metres forward and left from the pinned body centre. They are
horizontal only; height is unresolved, because physical schema v1 has no vertical uncertainty.
The conservative bound adds the source position bound, the yaw lever-arm displacement and the
stated return bound. The Go writer rechecks the coordinates, definite point support, membership,
body/keyframe IDs and exact physical revision digest. A missing or stale review, ambiguous axis,
absent source point or understated bound is refused.

For an **Edge**, use **Segment start** and **Segment end**, or pin each return with **M** and
choose the corresponding pinned-return button. The yellow dashed segment shows the chosen
direction. These are direction-defining samples on the same physical straight edge, not
permanent endpoints. Save support in two frames and review the source body/pose as above. Name
the physical edge and state a positive return bound. At least three distinct finite returns
must lie within that bound of the chosen 3D line; horizontal span must be at least 0.10 m and
greater than twice the return bound. A vertical edge cannot establish this horizontal relation.

The stored relation is `normal · body_position = offset`, in the original metric body frame.
The panel shows normal offset and its bound, normal-angle uncertainty and **along-edge position
unconstrained**. It stores no point coordinate at the visible midpoint. The angular bound adds
the source yaw bound and `asin(2 × return_bound / horizontal_span)`; an axial uncertainty reaching
90° refuses registration. The offset bound conservatively includes source position/return error
and the angular displacement at the source lever arm. Go recomputes the relation from the exact
saved returns and refuses understated bounds. Choosing samples farther along the same straight
edge does not add a tangent anchor. This is still an operator's proposal: straight scan strands
and mask boundaries need a physical repeatability check. Surface/plane registration remains
unavailable, and none of these mappings moves the online tracker.

An independently authored body/pose produces a reference-seeded proposal. If either reference
is tracker-assisted, the mapping is a tracker-seeded proposal and the pane labels its assistance.
Neither kind is independent registration truth; an assisted relation cannot be relabelled as an
independent seed. Complete and review the source bounds before registering a tracker sketch.

Changing body dimensions does not rescale the stored offset. A later physical revision is shown
as needing a recheck, while the mapping retains its original body-frame pin. **Detach
registration, keep facet** removes the current mapping while preserving its revision history;
do this before changing the registration's source support. These are annotation proposals seeded
from references, never independent physical truth or online tracker resets. A folding mirror
must not be treated as rigid support. Edge and surface point anchors are refused: those need a
constraint that preserves weak tangent directions, rather than a moving visible centroid.

The local Go annotation service owns feature saves, using the same confined pack root as physical
references. It must serve the same folder the window opened, not another copy with matching bytes.
No Internet connection is required. Without the local service, a supported `feature-proposals.pb`
can be inspected read-only. Authoritative saves go through the shared recording-domain protobuf,
revision tokens, annotation lock and exact-byte history in `feature-proposal-revisions`.

If a save is not confirmed, the draft remains and further writes are disabled. Cancel it and
**Reload** to inspect what the service actually committed before retrying. Do not assume a lost
response means nothing reached disk. Changed membership stops propagation; reconcile and reseed
against its new revision. Old support keeps its original membership pin and is not silently
reinterpreted. Proposals are not independent reviewed references, and the held-out scoring gate
is unchanged.

### Checking a fixed relation in another frame

After saving a body registration, move to another frame with a reviewed, bounded, resolved
Physical pose for the same body. In Facets, choose **Project saved relation here · assisted**.
The purple dashed Top overlay projects the original metric relation through that frame's pose;
it does not refit the body, move a tracker box or spend a runtime reanchor event. Height remains
unresolved, so the overlay is not drawn in the elevations. **Hide projected relation** clears
the drawing, and stepping frames clears it too.

For a compact facet, the marker is the fixed body spot. For an edge, the drawing is an infinite
line with its along-edge direction unconstrained; the visible segment is only a camera clipping
choice. If this frame has accepted facet support against its current saved object membership,
the panel reports count, mean and maximum absolute horizontal distance to the spot, or normal
distance to the line. Uncertain members are excluded. These are alignment diagnostics, not
accuracy or uncertainty-coverage scores. With stale support, the distances are withheld.

The target frame's timestamp, body identity, membership pins and reviewed pose must agree.
Unsupported schemas, unreviewed poses, missing bounds or broadly uncertain line normals refuse
the preview with an explanation. A changed Physical revision keeps the original metric body
mapping, but requires current reviews before projection; a changed body identity cannot be
substituted. Seeing a projection marks subsequent facet proposals for that object/frame as
assisted, including after hiding, cancelling or reopening the pack. Existing saved observations
are not rewritten. Tracker-seeded relations also retain the Physical assistance ledger.

### Offline pose proposal from a manually matched facet

**Offline pose from matched facet · experiment** supplies a separate, read-only estimate. It
uses a saved source body relation and the target frame's accepted, definite facet returns.
The target must be a different frame from the registration source. It does **not** require a
reviewed target pose, and does not borrow one from Physical or Compare. Existing target
references may be used for a later comparison, never as a hidden solver input.

1. Save the target object's membership and its facet support. Choose the same rigid spot with
   the return picker, or choose two widely separated direction returns on a straight edge.
2. Enter an explicit prior centre, yaw, position/yaw bounds, and a named source with uncertainty
   assumptions. These fields have no target-reference defaults. Prior yaw is the signed direction of the
   body front, anticlockwise from pack +X; this version does not accept an unsigned axis or
   two-heading hypothesis. State a positive matched-return
   bound and describe the same physical part and bound assumptions.
3. Tick the manual-correspondence confirmation and choose **Propose body pose · read-only
   assisted**. Go resolves the exact facet revision/digest, current membership and pinned source
   body. A compact spot constrains planar position given prior yaw. An edge constrains normal
   displacement and measures yaw from the edge's normal and the saved body-frame normal. The
   measured yaw's bound is the two normal bounds; the prior only chooses between the two
   half-turn readings and must agree with the measurement. Tangential position remains from the
   prior.
4. Inspect the pink matched returns and orange dashed Top footprint. The footprint uses the
   unchanged source body's full length/width intervals; absent or partial dimensions withhold
   it. Height remains unmeasured. Hidden ends are body predictions, not fresh endpoint returns.
5. Correct the explicit inputs and recompute, or **Discard pose proposal**. Input/frame/facet
   changes invalidate the displayed result and late responses. This increment has no
   accept-to-reference or durable proposal-save operation. To reproduce it, retain its request
   inputs and exact source/evidence pins; reopening alone does not reload the transient result.

For a worked compact example, let the fixed body offset be 2 m forwards and 1 m right. With
prior yaw 90°, a confirmed return at (11, 7) implies centre (10, 5). A declared prior at
(9.8, 5.2) ±0.4 m is compatible; yaw remains prior-only. For an edge with body normal (0, 1)
and offset −1 m at prior yaw 0°, returns along y=2 measure yaw 0° and constrain centre y=3.
Prior centre x=10 remains x=10; changing the visible segment's midpoint does not set the body's
tangential origin.

Bounds propagate conservatively and do not shrink below the declared prior position bound.
Uncertain points are excluded. Straightness is tested in plan view, so a flat side whose ring
sags in height still registers. Sparse edges, edges not straight in plan view, broad or
contradictory directions, missing/occluded support, stale membership/revisions and hard-bound
prior conflicts refuse the proposal. The single-facet operation performs no correspondence search
or joint yaw fit. Viewing the result persists
assistance for later authoring without rewriting saved masks, facets or Physical references.
This experiment cannot update a live tracker or spend its future reanchor budget.

### Joint pose from confirmed saved facets

The first multi-anchor increment extends the same **Offline pose from matched facet** section.
It uses the existing saved registrations and return pickers, with one explicit prior for all
matches. It remains a read-only assisted proposal, separate from Physical references and the
online tracker.

For each participating facet at the same frame, pick its definite matched spot or straight-edge
direction returns, state its return bound, describe the physical correspondence and confirm it.
Choose **Add or replace this match**, select the next saved facet, and repeat. The basket holds
two to four distinct facets. Choosing another facet preserves the basket; moving to another
frame or loading a changed saved feature revision clears it. Nothing is saved by adding or
removing a basket entry.

Choose **Propose joint body pose** to combine the confirmed evidence. The existing overlay
highlights the contributing returns and draws the predicted body footprint. The panel reports
geometric support for position and yaw, data-only rank, conservative bounds and unresolved
directions. Complementary landmarks or nonparallel edge constraints can support XY/yaw;
parallel edges retain tangential position from the prior. Duplicate, overlapping, stale,
contradictory or uncertainty-degenerate evidence cannot create a fully supported lock.

These states are evidence-support diagnostics, not calibrated match probabilities. No percentage
or high-confidence badge is supplied. Hidden endpoints remain predictions from the pinned
source body. Surface/plane registration, automatic matching, lifecycle backward refinement and
field qualification remain later work under the
[existing multi-anchor scope](../../plans/lidar-facet-registration-experiment-plan.md#31-multi-anchor-refinement-extend-the-existing-vv-workflow).
The increment does not convert a patch into a persistent point or add an Accept-to-reference path.

The current endpoint retains strict legacy request version 1 and result version 2. Joint
requests use version 2 and the distinct `velocity.report/facet-joint-pose-proposal` result kind,
version 1. Mixed request fields and unsupported versions are refused. Existing saved feature
protobuf documents remain unchanged; this increment needs no second annotation store.

## Raw intensity

**Intensity (raw 0–255)** in the right-hand column is independent of the modes. It writes nothing,
and marks nothing unsaved.

- **Reflectivity colour** is off by default. On, it colours the returns in the orthographic views
  and the 3D view from one 256-entry table, so a code has the same colour in both. Measured zero
  has a fixed swatch; the gradient covers 1–255, and unavailable intensity has its own colour.
  The range, ramp,
  contrast and brightness only change how returns are drawn. A nonzero code outside the range is drawn in
  the end colour, and the column counts how many were clamped in this frame. Off restores the
  class colours, without the intensity brightening the main view uses.
- **Distribution (experimental)** shows a 16- or 32-bin histogram of the chosen object's saved
  mask at this frame (definite members; uncertain points are counted as excluded), of the unsaved
  selection, of the chosen proposal, or of the chosen **Facet subset** in Facets mode.
  A facet uses its explicit definite return subset; uncertain members are excluded. Unsaved
  support and an older membership pin are labelled. This adds a raw-code diagnostic, not a
  reflectivity matching score or a material map. A proposal is the proposer's own clustering of the pack's
  points, with every member recorded, so it is exact membership; it is an algorithm's suggestion
  and not a review, and not the tracker's output. It also shows up to four peaks by a fixed rule, `intensity-peaks/v1`: each
  with a centre and width (the mean and spread of the raw codes in it), a support count and a
  fraction of all measured returns. A peak is not a surface or a material, and changing the colour
  range does not change it.
- **Inspect returns** reads out the return under the cursor: its stored byte, point index, sample
  and position. **M** pins it; **N** steps to the next return under the same place. The readout
  is the stored byte, whatever the colour settings.

A pack declares intensity for the whole pack, and packs cut since presence was recorded also say
it per frame (`has_intensity` on each sample). A frame that says is read by its own flag, whatever
the pack-wide flag says: if its source carried no intensity column, its stored bytes are zero-fill,
the readout says unavailable and every return is drawn in a distinct "not measured" colour. A frame
that does not say, as in packs whose samples were cut before presence was recorded (the migrated
packs among them), is read by the pack-wide flag, and the column says that a frame the source did
not measure would read as zeros. When every frame says, a pack-wide flag that disagrees with them
is refused when the pack opens. The code is the sensor's raw byte, not a calibrated reflectance.

## Revision history

A label set's history is its journal: one delta per save, rebuilt by replay and checked against
the state digest recorded for each revision. A one-return edit writes a line of a few hundred
bytes. A save interrupted after its journal line is rolled forward when the set is next opened.

Version 1 packs kept a whole snapshot per save instead. Every revision of the version 1 packs that
held labels was carried into a label set journal, one line per revision, as the
[migration report](annotation-label-set-migration.md) records with the sizes before and after.

## Limits

- The point domain is what the recording kept: foreground. Background is shown and cannot be
  labelled.
- The proposer clusters the pack's points itself. It does not read the run's clusters or tracks:
  a recording keeps cluster boxes and not which returns were in them, and the tracker's
  identities would bring its fragmentation with them.
- Class guesses come from size and distance travelled only. The class you choose is what is
  saved.
- Every save rewrites the label set's head files, so a save costs time in proportion to the whole
  set, not the edit. Only the journal line is proportional to the edit.
- Physical references, features and facet proposals go through the server, which reads a linked
  pack's membership from its label set. They stay bound to the pack they were made through, and pin
  membership by the label set's state digest; moving them into the label set is open work.
- Proposal dismissals are kept in the label set under pack-local proposal ids, so two runs'
  packs in one set can dismiss each other's same-numbered proposals.
- **The grid angle is not yet synced from the scene.** A pack records the sensor, the capture
  and the run, and nothing that says which junction it stood at, so the angle cannot be looked
  up; and no server reads `map-marks.json`. The channel that should carry it already exists —
  `CoordinateFrameInfo.rotation_deg` in the visualiser proto, "rotation of X-axis from East",
  which reaches the macOS client and is never populated. Filling that in, and recording the site
  in the pack, is what would close the loop.
- The web client has none of this. It keeps its existing track label CRUD.
- Following references are read and kept, but not authored, in the window; draft them with
  [`draft-following`](#drafting-a-following-reference). Height is set
  numerically. Length and width have separate handles; a side-face position anchor requires a
  numeric width edit because its centre offset is coupled to width.
- Compare opens a saved report; it does not start an evaluation.

The [November facet and shell review](facet-shell-gap-review-2026-11.md) records a
worked example using saved corners, bounded endpoint inspection and the frozen
following comparison. Offline single and joint pose requests allow up to five minutes
for source validation on attached storage. A timeout does not save a proposal; retries
are manual and the endpoint remains read-only.
