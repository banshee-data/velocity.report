# Protecting survey reference context on export

A full scene replacement must preserve the existing reference features, ground and saved crossings
unless their changes have been reviewed. This note records a recovery rehearsal that exposed a
missing check in the lane-only replacement guard.

## The Embarcadero–Broadway rehearsal

The frozen Arrow cell copy held the original ten recovered lanes and three crossing surfaces. I
served a disposable copy on loopback and ran the normal `build_collection` exporter against it,
using the published background, placement and recording header. The copied site bundle was
incomplete. The server listed only layers it could serve from that copy; the exporter accepted a
pose check based on the remaining observed features.

| Measure               | Published file | Isolated candidate |
| --------------------- | -------------: | -----------------: |
| City streets          |              7 |                  0 |
| Building footprints   |             45 |                  0 |
| Wall surfaces         |          2,974 |                  0 |
| Roof planes           |            378 |                  0 |
| Other vector features |             21 |                 21 |
| Saved crossing spans  |              3 |                  3 |

The lane identities and properties, all three crossing records and the ground matched. Tree
features differed. The previous lane replacement guard accepted the candidate because it checks
lanes and reviewed windows, not these other layers. A second in-memory check kept one wall but
removed 2,973 others; another erased nine paint strokes under an unchanged crossing ID. Both
were accepted by the draft whole-layer check. No live Arrow row or public file was changed.

The comparison used public vectors SHA-256
`23a000201243bddbde5fb4e03acad7ef724d5fb159d3a9b23311134caedea685`, recording source
`ba7523af8eeb20bf27fd15cb9dd99cc748947c06ae04b3bb836a4de3f37695f8`, and placement record
`gms:01M67BVJCNT7A4DSBZKRX5GJEG`. The staged cell and native lane receipts are in the
Embarcadero–Broadway recovery drill on the attached LiDAR volume. The exporter at main
`068f14d010b33ebf496398d0c1f0e93646f41962` had SHA-256
`3a19663e8cefe189f50cfd15a83b9fe338c41c699029f36ab83ba0f31c1a5615` and the Gerardus
`0.2.0+683b09dac4bc` executable had SHA-256
`f7cc55d45f69773a57232d638b333d0b4806b8d7220768c3d18289ddea3fe485`. The candidate had
SHA-256 `027784b8ca57720ffa15726bff90df88458709fc6f361b7af38bc57413af433c`.
The candidate and additional bundle files remain in temporary local storage pending an admitted
copy to the attached LiDAR volume; this observation is not yet an independently retained drill.

## Check past reviewed releases

I compared each published vector file immediately before and after three earlier releases, using
its Git commit and parent. Scott–Clay's north crossing in
[#1585](https://github.com/banshee-data/velocity.report/pull/1585), commit
`f4de568e5502feb05ee48c4c878c8445a8a85ca0`, added one crossing; Bryant's southeast crossing in
[#1512](https://github.com/banshee-data/velocity.report/pull/1512), commit
`1ece24b3d79cf504adfa928522b7b07733a4ee35`, also added one. Neither changed existing reference
features, ground, crossing records or lanes. Both candidates pass the lane and reference checks.

Laguna–Eddy's [#1593](https://github.com/banshee-data/velocity.report/pull/1593), commit
`411edcd433130f76a66bb45440a4e9019821c3bd`, added four crossings without changing prior
references, ground or crossing records. It shortened the end of its one lane's reviewed window
from `1788304107396008000` to `1788304102295932330` ns, keeping the same recording fingerprint
and start. The reference check accepts that candidate, but the existing lane check refuses the
narrowed interval. The [end-motion review](survey-end-motion.md) explains why the site needed a
stable recording interval. This comparison checks the guards against historical outputs; it does
not revalidate their physical evidence.

A reviewed release path must therefore support both a deliberate change to an existing reference
or crossing and a justified narrowing of a lane window. Bind any such decision to the exact old
and candidate assets, source revision, recording and review evidence. Do not silently widen an
interval, erase other scope, or treat a matching ID as approval. No override is supplied here.

## Replacement check and limits

Before either a direct vector write or the final staged asset swap, compare every prior feature
except operator-saved travel lanes, the ground mesh, and complete crossing records against the live
vectors. This includes older or unknown layers, proposals and other street-use kinds. Reject missing,
changed, malformed or duplicated protected entries, even when the candidate's layer summary claims
they exist. Newly added references and crossings are allowed. The existing lane check separately
protects saved lane identities, geometry and recording windows. A reference coordinate is meaningful
only in its original frame: the check also holds the vector coordinate frame, units, vertical reference
and complete placement metadata, even when the vector file has no features or ground. A separate
sidecar check holds a placed survey's full registration record, sensor, site and city frames, transforms
and marker before a direct placement write or staged
asset swap. It applies even when no vectors file exists. A changed model, bundle or diagnostic under
the same record ID still needs review.

This check is deliberately conservative: an intentional change to an existing reference feature,
ground or crossing also stops the normal full replacement. Such changes need a separate reviewed
release procedure; this check does not certify physical placement or infer an approved change.
Run a full candidate comparison and native and browser reviews before publication. Rehearse again
from a complete, independently verified bundle after the storage guard admits the evidence copy.
