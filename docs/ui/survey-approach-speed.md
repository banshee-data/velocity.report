# Survey speed by approach

Choose a road and direction to compare its car speeds with the whole recording. The survey viewer
accepts a click on a drawn lane or a direction button in the Vehicle speed card. Both existing
histograms update in place. **All approaches** returns to the recording-wide view.

## Traffic and data

An approach groups the saved Gerardus travel lanes with the same street and direction. The Web
build uses their sensor-frame positions, widths and bearings. It looks for repeated positions
with motion along the nearby lane segment during the first five seconds of a track's movement. An
assignment requires at least 2.5 m of progress over a minimum of 0.4 seconds. Similar matches
from different approaches are treated as ambiguous. The build uses the recording's available
placement coverage and retains the first supported origin through subsequent turns and lane
changes. Some cars enter the view after turning or never reach a saved lane. Independent review of
entrances, turns and short track fragments is needed to measure origin assignment accuracy.

Drawing, clicking and origin matching share each lane's reviewed windows in the saved vector
export. A window applies to the named recording part and includes its start up to its end time.
An explicitly empty window list hides the lane and excludes it from matching. Exports from
before reviewed windows were introduced still use their recording-level placement coverage.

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

## Lombard–Laguna lane review

At 03:35 in recording `2026-09-02T1758Z`, four active path sections form two observed Lombard
through guides. Their playback windows retain the reviewed source part and time intervals. Each pair
meets at a station crossed by the same through movements. Laguna turns and lane changes remain
visible in the vehicle trails. The published vector asset contains no DataSF street centrelines.

The older DataSF segments `8456101`, `8456201`, `8457101` and `8457201` converged at
one street-network node. Gerardus's original lane fitter built stations along those mapped
segments and placed each lane at an offset perpendicular to the station tangent. The saved
operator revisions inherited the angled ends. Removing the city layer removed the mapped X,
while the approved sections still retained the bends. Four original segments disagreed with
the median nearby vehicle heading by 31–34° in the first reviewed window. A whole-path bearing
and a whole-window review could pass despite these local errors.
[DataSF street centrelines](https://data.sfgov.org/d/3psu-pn9h)

The survey asset was refitted in sensor metres using repeat measured motor-vehicle passages in
the six reviewed time intervals. The recording SHA-256 is
`a9e3cb82316e03bae6fe9126ef2b8d8e2aec9536a9356256df12e9ce8af25a33`.
The input is the frozen `placement-release-20261202` measured-track support from that recording.
The velocity and position observations were accepted only along uninterrupted longitudinal
movement at 2.5 m/s or more. Each distinct track contributed at most one position per 2 m
cross-section. A hash of track identity reserved about one third of tracks for checking.
The fit used lateral medians from the remaining tracks, weighted towards the reviewed interval,
with continuous piecewise-linear sections and heights from the existing road surface.
It used the saved lane labels, widths and time intervals as review metadata.

The table compares absolute lateral residuals against the same held-out passages at stations
covered by both versions. A vehicle can contribute at several stations. The last column is the
90th percentile, which describes fit to the observed passages.

| First-window section                       | Held-out vehicle crossings at sampled stations | 90th-percentile residual, original → refitted |
| ------------------------------------------ | ---------------------------------------------: | --------------------------------------------: |
| Eastbound, east of the junction (`TCJB0N`) |                                            143 |                               3.45 m → 0.24 m |
| Westbound, east of the junction (`87C08Q`) |                                             24 |                               1.70 m → 0.42 m |
| Eastbound, west of the junction (`CMXPY9`) |                                            177 |                               2.34 m → 0.30 m |
| Westbound, west of the junction (`X0WZXZ`) |                                            204 |                               0.58 m → 0.45 m |

Across the nine refitted sections the peak departure from the sensor's longitudinal axis was
5.8°. The later eastbound section ending in `NJRY13` traded a 0.29 m held-out residual at the
90th percentile for 0.62 m after the refit. The shorter, smoother section stays within those
passages. The public test checks every released section for the observed longitudinal shape,
dataset provenance, and recording scope and checks that the active pairs meet at 03:35. The
speed comparison also checks vehicle motion against the local lane segment. These are checks on
tracked movements and public geometry. Painted lane boundaries and additional turn movements
require separate field or passage evidence.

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
