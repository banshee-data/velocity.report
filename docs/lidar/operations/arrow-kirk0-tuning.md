# Arrow Kirk0 tuning check

Arrow recovered all 32 files of the Kirk0 set and linked view from the
[pinned dataset](https://huggingface.co/datasets/banshee-data/sf-street-speeds/tree/8387192334bb53c5edeaf6b36dea155d503049df/labels/20251205T1417_80858-75c_kirkham-9th).
The Git blob or LFS digest and size of each file matched. A staging copy
passed `labels nest`, `check-tree` and `check-view`. The original pack is
foreground-only. Keep the superseded version 1 archive out of scoring.

| Input                        | SHA-256                                                            |
| ---------------------------- | ------------------------------------------------------------------ |
| Kirk0 capture                | `2864ebde38e736b496d33361e9bcdc9246aa5147459ec48aee0f8f11f1f58b9a` |
| Pack                         | `67842cb1b22b70e7dff46aa53af48405e44ddd69503d3c43a0c7670450a1507e` |
| Label state at revision 2233 | `12b47778fdf9119e83d18e9e8e0ebeadaea1b52b5ba32b35441c83d8e8edfad8` |
| Arrow tuning split           | `211d4f5f10895c14f25126799b0492b0d03242a14e7a2fa838f9a479d803fa66` |

The historical `kirk0-reference-tuning-r1.json` was absent from that dataset.
Arrow froze a separate `kirk0-tuning` selection from six seconds, crediting
`agent:openai/gpt@6.3-astra` for the freeze. All pins verified under the worker
account. The episode covers samples 61–831, 20 reviewed objects and 3243 masks
before the parked-car exclusion. Compare any recovered historical manifest
independently. Keep these labels confined to tuning.

## Repeated replay at bab49d947

Both whole-capture arms passed deterministic repeat checks. The
[development protocol](../../platform/operations/experiment-harness.md)
gave the following online results against 2472 reference instants.

| Arm  |   HOTA |   IDF1 | Switches | Fragmentations | False negatives |
| ---- | -----: | -----: | -------: | -------------: | --------------: |
| a0   | 0.4284 | 0.4728 |       90 |             46 |             265 |
| join | 0.4307 | 0.4804 |       89 |             42 |             262 |

Only 688702 of 1667679 baseline sample points and 688621 of 1667524 join
points matched the original pack. Both scored 41.3% against a 50% minimum.
The [cloud check](cloud-run-kirk0-labelled-2026-11.md) saw the same share
with reconstructed points. Investigate the original foreground and replay
domains before qualifying retention. The 20–35 m fragmentation criterion
for l4clus0008 remains unresolved here. No defaults change.

The l5id0013 tuning step needs only per-frame estimates. Keep its separate
manual held-out step open until label0001 supplies independent reviewed data.
