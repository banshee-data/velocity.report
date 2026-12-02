# Survey speed by approach

Choose a road and direction to compare its car speeds with the whole recording. The survey viewer
accepts a click on a drawn lane or a direction button in the Vehicle speed card. Both existing
histograms update in place. **All approaches** returns to the recording-wide view.

## Traffic and data

An approach groups the saved Gerardus travel lanes with the same street and direction. The Web
build uses their sensor-frame positions, widths and bearings. It looks for repeated positions
with compatible motion near a lane during the first five seconds of a track's movement. An
assignment requires at least 2.5 m of progress over a minimum of 0.4 seconds. Similar matches
from different approaches are treated as ambiguous. The build uses the recording's available
placement coverage and retains the first supported origin through subsequent turns and lane
changes. Some cars enter the view after turning or never reach a saved lane. Independent review of
entrances, turns and short track fragments is needed to measure origin assignment accuracy.

Drawing, clicking and origin matching share each lane's reviewed windows in the saved vector
export. A window applies to the named recording part and includes its start up to its end time.
An explicitly empty window list hides the lane and excludes it from matching. Exports from
before reviewed windows were introduced still use their recording-level placement coverage.

In the Lombard–Laguna preview (`2026-09-02T1758Z`), Chromium displayed four of eight saved
paths at 03:35. A click on an inactive path left the direction clear. A click on an active path
selected eastbound Lombard. Seeking to 05:05 displayed the next window's one path, and 10:00.6
cleared the overlay after that window ended.

At the same Lombard–Laguna frame, toggling the mapped street-centreline layer reproduced the
X independently of the four reviewed lane strokes. DataSF segments `8456101`, `8456201`,
`8457101` and `8457201` join at one basemap node. The public survey renderer excludes mapped
centrelines and lane proposals. It draws saved lanes within their reviewed windows, including
any gaps between approved approaches. [DataSF street centrelines](https://data.sfgov.org/d/3psu-pn9h)

In the first reviewed window, 1,550 of 1,749 moving car-labelled samples within 14 m of that
node had velocity within 20° of the local Lombard axis. These are replay samples, with multiple
samples per track. They describe the dominant movement through the junction. Reviewing individual
turns or extending a saved lane across a gap requires passage evidence.

The comparison uses one peak per car track from the recording's existing speed summary. Car tracks
with unknown origins stay in the recording-wide denominator. Direction percentages use the number
of assigned car tracks in that direction. Each 5 mph bin places the darker recording-wide bar
beside the selected direction on the same percentage scale. The bar tooltip gives both shares
and counts. Percentile markers within the charts refer to the selected direction. The readout
shows the posted-limit exceedance rate where a limit is recorded, the share reaching 30 mph, and
P85 alongside the recording-wide figures. The 30 mph band compares speed tails. It is a screening
threshold for review. A traffic safety assessment also needs the road context and enough passages.

Other motor-vehicle tracks and moving tracks without a class appear as separate counts where the
same origin rules support them. Lane association alone is weak evidence for object class. Review
these tracks with the tracker classifications and observed passages before proposing label changes.
The public page carries aggregate statistics. It uses the same part and cohort as the existing
recording histogram.

## Local preview and release coverage

The public build uses saved lanes from `vectors.geojson.gz`. Sites and recordings gain buttons
when that native export carries usable directed lanes and the recording has a complete peak index
and frame export. The local review preview also uses earlier reviewed lane windows at sites awaiting
native exports, with a visible preview label. Those direction samples use the dated lane windows
and should be reviewed against the current Gerardus saves before release.

The 24-site local build generated a comparison at every site. These samples show the range of
coverage and how the posted-limit and higher-speed comparisons can differ.

| Origin                         | Assigned cars / baseline | Above posted limit, origin / baseline | 30 mph and above, origin / baseline |
| ------------------------------ | -----------------------: | ------------------------------------: | ----------------------------------: |
| Southbound Van Ness Avenue     |                 14 / 797 |                         28.6% / 32.0% |                         0.0% / 4.8% |
| Southeastbound Columbus Avenue |               21 / 1,173 |                         81.0% / 46.1% |                         0.0% / 0.9% |
| Northwestbound 3rd Street      |                 73 / 686 |                         43.8% / 25.5% |                         1.4% / 3.5% |
| Northwestbound Embarcadero     |                 22 / 667 |                         18.2% / 10.5% |                       18.2% / 10.5% |
| Westbound Lombard Street       |              100 / 1,249 |                         57.0% / 37.3% |                        13.0% / 6.9% |

Van Ness had 35 cars assigned to either direction out of 797 in the baseline. Its sample covers
the earlier reviewed window and can support a viewer check. More reviewed entrances across the
recording would be needed to estimate the southbound rate for the site. The figures above use
the pilot lane windows from `becbe1dd8` and the public recording exports from `3788cfb83`.

The browser checks cover clicking the canvas and the direction buttons, returning to All
approaches, and matching the displayed denominator and speed tail against the source aggregates.
Unit tests cover ambiguous, opposing, late and outside-lane tracks, class exclusions and a car
that changes lanes after its origin has been assigned.
