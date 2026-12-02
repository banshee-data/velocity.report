# Marina tracker identity measurements

This is the initial evidence for the [24-hour Marina–Broderick tracker spike](../../plans/lidar-marina-identity-spike-plan.md).
The screen measures discontinuities in stored tracker estimates. Independent passage-level
review supplies the denominator for a physical error rate.

## Discovery screen

Read the 20 published chunks in order. Group rows by part-local ID. Compare consecutive
estimates 0.15–0.25 s apart with both endpoints within 50 m of the sensor. For each pair,
subtract the mean endpoint velocity times elapsed time from the XY displacement. Flag residual
magnitudes above 2 m. Short IDs have under one second between their first and last retained row.

| Measure                            | Observed |
| ---------------------------------- | -------: |
| Retained frames                    |    6,011 |
| Distinct IDs                       |    1,908 |
| IDs lasting under one second       |    1,146 |
| Flagged steps                      |      282 |
| IDs with at least one flagged step |      209 |

The development leads include ID `2k` at 42.0 s (3.04 m), `ai` at 258.6 s (3.11 m) and `ke`
at 461.2 s (3.55 m). Times are elapsed from the export origin. The export carries inferred
states at about 5 Hz and omits per-row observation support. Each flag needs the surrounding
native rotations to distinguish a mistaken identity, an observation shift and a coast.

## Provenance

The source packet file is `20260902T1003_80858-12c_marina-broderick.pcapng`. Run
`cef1edf5-eaaf-4667-8ed6-ac640629a163` contains 12,021 rotations. Its header gives
start time `1788368604602530330` ns and producer commit
`42c8b39d909e4b077aa355e3cc7a8fae1df77f18`. The published VRLOG digest is
`fc0863e951844b792aa012ce3a18be37c9c50f8bd16d4fcd25b7294761bb369f`.
The initial replay tools were built at `50b6ee3f03c0b9210f7e6a269a4274e3037415e7`.

## First development pack

The packet file SHA-256 is
`1d7d876b99ca3ea9a9374eb079f16ed63ea4fd57401ca9d55303f927db827d58`.
The seven-second development pack brackets the previously flagged `5t` transition near
124.824 s from the published origin. It contains 70 native samples and 111,555 foreground
returns with capture-relative return identities. Its digest is
`d4f09e0752f6ecaf658ecb69796c7a60173301063606fe5d1c9912b60e1600ec`.
The excerpt spans `1788368725626292330` to `1788368732526765330` ns and the largest sample
gap is 0.102 s. Foreground selection occurred before these returns were recorded. The original
packet file is required to investigate points lost before that stage.
