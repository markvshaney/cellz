# Sonnet batch 1 — correctness fixes, no behaviour redesign

Work in `/home/bh/games/cellz`. Read `Cellz-DESIGN.md` first, then `cellz-game.html` in full, then
`harness/conformance.js`. The game is one HTML file with inline CSS/JS; the harness runs under
plain `node` and must stay dependency-free.

A prior review found the bugs below. Fix them, add a regression assertion for each, and keep the
three suites green. **Scope is deliberately narrow**: these are correctness and safety bugs, not
balance changes.

## Fix list

1. **Threat distance comparison** (`step()`, the `d<25600&&d<threat` line). `d` is a squared
   distance but `threat` holds a square root. Compare like with like; keep the nearest threat.
   Regression: two predators, far one first in `cells` order, near one must still set the threat.
2. **Carrion truthiness.** `CAN_EAT_FOOD` and the eat loop test `f.v` for truthiness, so a pellet
   with `v:0` is treated as a plant. Make an explicit carrion test (e.g. `f.v!==undefined` /
   `f.v>0` consistently — pick one and use it everywhere) and clamp the Carrion box minimum to 1
   so the state cannot arise from the UI. Regression: a carrion pellet at v=0 is not eaten as a
   plant.
3. **Plant value floor.** The `#pPlant` box allows 0 but the payout is `Math.max(6,…)`. Clamp the
   box minimum to 6 (the floor the formula already enforces) so the number shown is the number
   paid. Regression: the box cannot be set below 6 through `bindParam`.
4. **Pointer handler.** No `isPrimary`/button filter: every finger or mouse button fires the tool.
   Guard on `e.isPrimary` and, for mouse, `e.button===0`. Regression: a simulated secondary
   pointerdown does not place a cell.
5. **Parasite tap ignores PARCAP.** The tap path adds a parasite without the cap that splitting
   respects. Apply the same cap and refuse with a toast. Regression: cap+1 taps produce no extra
   parasite.
6. **Food tool overshoot.** `#food` can push past its own cap (observed 65). Clamp at the cap.
   Regression: repeated taps stop at the cap.
7. **farHue() never prunes `lins`.** With 300+ lineages new branches land 16.7° from the parent
   instead of 90–180°. Prune dead lineages (or compute hue distance against live roots only).
   Regression: after N spawn/kill cycles the chosen hue is still far from its parent.
8. **conformance.js never exits nonzero.** It ends without `process.exit(fail?1:0)`, so a failed
   assertion still exits 0. Add it, and add one deliberate self-test documenting the convention in
   `harness/README.md`.
9. **Inspector text.** A herbivore with sense+motil shows "needs ?" for Predation, and a spawn
   herbivore shows "needs motility" though `PROF.herbivore.pred` is 0. Fix the requirement text so
   it names capabilities the class can actually learn, or says "none".

## Do not touch in this batch

- `learn()`'s `Math.max(c.e,30)` floor, the bite-payout overkill, the missing energy ceiling —
  these change the economy and belong to PRD D. Leave them, and leave a `// TODO(PRD D)` comment
  naming each.
- `step()` structure, the tables, spawn genomes, prey boxes' values.

## Acceptance

- `node harness/extract.js` then `node harness/conformance.js`, `node harness/pref.js`,
  `node harness/ui.js` — all green, and conformance now exits nonzero on failure (prove it by
  temporarily breaking one assertion, showing exit 1, then restoring).
- Each fix has a regression assertion that fails on the old code. State per fix how you proved it
  (temporarily reverting the fix is acceptable).
- `Cellz-DESIGN.md` updated: assertion counts, any line numbers or formulas you changed, and a
  short "2026-12-06 batch 1" note listing the nine fixes.
- No new dependencies, no second shipped file, no `alert`/`confirm`/`prompt`, no `localStorage`.
- Mobile layout unchanged: `#bar` still fits two rows at 390 px.

## Report back

A list of: fix → file:line changed → assertion added → suite result, plus anything you found that
was out of scope but looks wrong. Do not commit (this is not a git repo).
