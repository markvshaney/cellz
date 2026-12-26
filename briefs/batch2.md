# Sonnet batch 2 — modularity in place (behaviour-preserving)

Work in `/home/bh/games/cellz`. Read `Cellz-DESIGN.md`, then `cellz-game.html` in full, then the
four harness files. This batch follows a prior review's PRD A. **Behaviour must not change** —
this is the refactor that makes every later balance experiment measurable, not a redesign.

Batch 1 is already applied (110 / 12 / 52 assertions, `process.exit` in conformance, `isCarrion`,
`threatD`, `FOODCAP`, `reqText`). Do not undo any of it.

## Do these in this order

**1. Seeded RNG.** Replace `Math.random` with a seeded generator (mulberry32 is fine). Keep the
existing `R(a,b)` signature and call sites. Seed sources, in order: an explicit `setSeed(n)` used
by tests, `?seed=` on the URL, otherwise `Date.now()`. `init()` must reseed so Restart is
reproducible under a fixed seed.

**2. Golden trace, captured BEFORE the refactor.** Add `harness/golden.js`: it loads the extracted
script (same vm/stub approach as `conformance.js`), calls `setSeed(s)`, `init()`, then steps
300 simulated seconds at a fixed dt with no rendering, and prints a state hash (cells: lineage id,
x, y rounded, energy rounded, skills; food count and positions rounded; a running event count).
Capture hashes for seeds `1, 7, 42` into `harness/golden.json`. This file is the proof that step 3
changes nothing.

**3. CFG and FEAT.** Move every tunable literal into one `CFG` object (grep the constants block and
the inline numbers in `step()`: speeds, radii, thresholds, gains, caps, timings). Keep the current
names as `CFG` fields where a name already exists. Add `FEAT` — one boolean per optional rule,
default `true` for everything that is live today, so default behaviour is unchanged. Anything that
was a `const` used by the harness must remain reachable through the existing `consts` export.

**4. Split `step()`.** Break it into named phase functions —
`environment · perceive · strike · steer · move · eat · pressure · learnDivide · parasites · reap`
— called in that order from `step(dt)`. Move state into an explicit `world` object only if it does
not change the numbers; if in doubt, leave the module-level `let`s alone. Keep the exact strings
the harness replaces (`init();requestAnimationFrame(loop);`) valid: the three suites patch that
snippet, so a renamed boot line breaks all of them.

**5. Prove it.** Re-run `harness/golden.js` for the same three seeds. Every hash must be identical
to step 2. If a hash moves, the refactor changed behaviour; find it, don't regenerate the file.
Report per seed: match or not.

**6. Close the mutant holes the review named.** Add conformance assertions that fail when:
`BUDGET` ≠ 12, `KIN_DEPTH` ≠ 2 (and drop the `ROOT` remap so real tree kinship is exercised),
`PRED_UPKEEP` ≠ .3, `SETTLE` ≠ 2, carrion rot disabled, `PLANT_YIELD.secondary` ≠ .5, the
`−2·pred` term removed, new-lineage chance ≠ 50%. Call `draw()` and `renderInsp()` once in
`ui.js` so a throwing render is caught.

## Constraints

- One HTML file, no dependencies, no build step, no `localStorage`, no `alert`/`confirm`/`prompt`.
- Mobile layout and both colour schemes untouched.
- `toast()` calls inside the sim: keep calling it (it is stubbed in the harness). Do not move them
  into a queue yet.
- Design doc updated in the same pass: new counts, `CFG`/`FEAT` described, `harness/golden.js` in
  the harness table, and a "2026-12-06 batch 2" section.
- Leave the three `TODO(PRD D)` items alone.

## Acceptance

- `node harness/extract.js` then conformance / pref / ui / golden — all green, conformance still
  exits nonzero on failure (the batch-1 self-test must keep passing).
- Golden hashes identical before and after the refactor, reported per seed.
- A short table: what moved where, which assertions were added, which mutant now dies.
- No commit (not a git repo).

## Report back

Anything you found while moving code that changes the economy or fixes a latent bug — describe it,
do not fix it in this batch unless it is a crash.
