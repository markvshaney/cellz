# Batch 4 — measurement (PRD C) and the RNG stream

Work in `/home/bh/games/cellz`. Read `Cellz-DESIGN.md` (especially the batch 2 and batch 3
sections), then `cellz-game.html`, then `harness/conformance.js` and `harness/golden.js`.
Baseline: conformance 135, pref 12, ui 61, golden 6, all green, build `batch3-2026-12-06`.

Two parts, **in this order**. Part B must not change behaviour at all; part A is the one
deliberate change, and it is only about which numbers the random stream produces.

## Part B first — energy accounting (PRD C)

Goal: every joule in and out, per cell and per class, so a balance change can be read off one run
instead of inferred from thirty.

1. Route **every** energy mutation in the simulation through two helpers:
   `gain(c,amount,src)` and `spend(c,amount,src)`. The sites today:
   cooperation share (`c.e-=t; o.e+=t`), strike cost / bite payout / prey loss, per-frame upkeep
   drain, plant and carrion intake, toxin damage, parasite self-cost and parasite drain, the
   `learn()` floor refill, and the division cost. If you find another `c.e` write in the sim, route
   it too. Rendering, the inspector and the parameter boxes never write energy.
2. Sources and sinks, fixed vocabulary: in — `plant, carrion, prey, coop, learn, parasite`; out —
   `upkeep, strike, bite, toxin, coop, parasite, divide, death`. `bite` is the energy a prey cell
   loses to the bite; `death` is energy still held when the cell is reaped. Attribute to the class
   the cell has at the moment of the event (`diet(c)`), not to its eventual class.
3. Keep a **per-cell frame ledger**: at the top of the cell's turn record `c.e0`, accumulate
   `_in`/`_out` through the helpers, and expose `econCheck()` (harness-only, no cost in play) that
   walks every live cell and returns the list of cells where
   `|c.e - c.e0 - (c._in - c._out)| > 1e-6`. It must be empty after every frame of a long run,
   with predators, parasites, cooperation, toxin, carrion and division all present.
4. Rolling 30-second window per class, in `E/s`: a compact `#econ` row under the field, same
   pattern as `#prey` (10 px, one row, no wrapping past the field width). Text per class glyph:
   `● +1.2 ▲ −0.4 ◆ −2.1 ★ —` and a trailing `E/s 30s`. Absent class = `—`. It must not push
   the field shorter than it is now by more than 24 px at 430×900.
5. Harvest window: `econWindow()` returns the same numbers for the harness, plus per-class
   cumulative totals since `init()`; `econReset()` clears everything. Export both.

**Acceptance for part B: golden hashes must still match exactly** (all six checks). Nothing in this
part may consume a random number, move an energy value, or reorder anything.

## Part A second — the RNG stream

`farHue()` today tries 72 candidate hues and draws `R(-2,2)` for each; `newRoot()` draws one more.
So a Spawn or Restart tap shifts every later random number, and "same seed, same taps" is not
reproducible.

1. `farHue(from, id)` must use its **own** generator — `mulberry32` seeded from `from` and `id` —
   never the global stream. Keep the search and the scoring exactly as they are; only the source of
   the ±2 jitter changes.
2. `newRoot()` picks its base hue deterministically from the root count (`golden angle`,
   `(rootCount * 137.508) % 360`) instead of `R(0,360)`.
3. Result: creating a lineage must not change the global stream. Prove it with a harness assertion:
   record 10 `R()` values, reset the seed, create three lineages and two roots, then the next 10
   `R()` values must be identical.

## Proofs required in this batch

- `hue is cosmetic`: run a world 150 steps, hash it, replace every `lins[i].hue` with a random
  value, hash again — identical. Add it permanently to `conformance.js`. This is what licenses
  recapturing the golden file: hue changes cannot move the ecology.
- **Recapture the golden file last**, with `node harness/golden.js --capture`, and say in the doc
  that the hashes changed only because the stream is no longer consumed by colour. Include the new
  hash table.
- A deliberate out-of-band `c.e+=5` in a scratch copy must make `econCheck()` report the cell —
  prove the detector bites, then revert.

## Constraints

- One HTML file, no dependencies, no build step, no `localStorage`, no `alert`/`confirm`/`prompt`.
- Mobile layout intact: `#econ` is `flex:none`, capped, one row at 430 px.
- Light and dark both work; the canvas stays dark.
- Update `Cellz-DESIGN.md`: a "2026-12-06 batch 4" section, the new counts, the `#econ` row in the
  layout section, `econCheck`/`econWindow`/`econReset` in the checks section, and the recaptured
  golden table.
- Do not touch the three `TODO(PRD D)` items; do not tune any number.

## Report

Per part: what you changed, the evidence it is silent (part B) or intentional (part A), the new
suite counts, the golden table, and anything that surprised you.
