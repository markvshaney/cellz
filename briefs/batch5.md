# Batch 5 — PRD B: settings, start composition, profiles

Work in `/home/bh/games/cellz`. Baseline: build `batch4-2026-12-06`, conformance 146, pref 12,
ui 64, golden 6, all green. Read the batch 2, 3 and 4 sections of `Cellz-DESIGN.md` first, then
`cellz-game.html`, then `harness/ui.js`.

Three parts. The schema in part 2 is **decided — implement it exactly**; do not invent a different
shape, and do not rename keys.

## Part 1 — one parameter table

The ten box parameters are currently wired one by one. Replace that with a single table:

```js
// PARAMS: input id -> {path in CFG/state, min, max, integer}
```

The boxes, by id: `pSeed` (seeding), `pCarrion`, `pCarcap` (carrion cap), `pIfood` (start food),
`pPlant` (plant value), `pPreyHerb`, `pPreyOmni`, `pPreySec`, `pPreyApex`. `pSpeed` is a run
control, not a parameter — keep it out.

Each entry carries its own clamp, so one `readParams()` and one `writeParams()` replace the
per-box handlers. Out-of-range input clamps to min/max; a blank or non-numeric field falls back to
the last valid value, never to `NaN`. Every existing `pref` and `ui` check must still pass.

## Part 2 — the profile

A profile is a plain in-memory object, versioned, and nothing else. This is the schema:

```js
{ v:1, slot:1..4, seed:null|int, params:{seed, carrion, carcap, ifood, plant, preyHerb, preyOmni, preySec, preyApex}, start:{n, spread, food} }
```

- `params` keys are the box ids **without the leading `p`**, lowercased as written above.
- `start` is how the world is founded: `n` founders per lean sweep (today a hard-coded 3),
  `spread` the lean half-range (today 0.35), `food` the starting plant count (today 20).
  `init()` must read `START` for these instead of the literals; `START` defaults must reproduce
  today's world exactly.
- `seed` = the fixed seed, or `null` for the `Date.now()` fallback.
- Four slots, held in an array in memory. No `localStorage`: profiles do not survive a reload, and
  the doc must say so.
- Functions: `captureProfile(slot)` reads current parameters and `START`; `applyProfile(p)`
  validates (unknown keys ignored, missing keys taken from `START`/`CFG` defaults, values clamped
  through the `PARAMS` table), writes the parameters, sets the seed, and calls `init()`. Also
  `profileJSON(p)` / `profileFromJSON(o)` for the harness, which must round-trip a profile
  byte-identically and reject `v !== 1` by returning `null`.

**Determinism contract, and this is the part to get right:** applying a profile twice must produce
the identical world — same seed, same parameters, same founders. Applying a profile must not leave
any leftover state from the previous world (no stale lineages, selection, parasites, carrion, or
`econ` counters). The harness must prove it: apply the same profile twice, run 200 steps, compare
state hashes; then apply two *different* profiles and confirm the hashes differ.

## Part 3 — the UI

One new row directly above `#econ`:

- a `<select>` of the four slots (labels `Slot 1`…`Slot 4`),
- two small buttons, `Save` and `Load`, styled like the existing `#dr`/`#tr`/`#rs` buttons.

`Save` overwrites the selected slot with the current parameters and start composition and shows the
existing toast; `Load` applies it. No `prompt`, no `alert`, no text input — the slot name is the
only identity. The row is `flex:none`, one line at 430×900, and must cost the field **at most 24 px**.
Report the measured cost.

## Acceptance

- conformance / pref / ui green; **golden 6/6 unchanged** — at defaults this batch changes no
  behaviour, because `START` reproduces the literals and no RNG draw is added or removed.
- New checks (put them where they fit; count them in the doc): the parameter table clamps a
  `9999` and a `-5` to its bounds; a blank field keeps the previous value; profile round-trips
  through JSON; `v:2` is rejected; the determinism pair above; applying a profile clears leftover
  carrion/parasites/selection; the `#prof` row measures ≤24 px.
- `Cellz-DESIGN.md`: a "2026-12-06 batch 5" section, `#prof` in the layout section, `PARAMS`/
  `START`/profile functions in the helpers table, the new counts, and the "profiles are in memory
  only" sentence.

## Constraints

One HTML file, no dependencies, no `localStorage`, no `alert`/`confirm`/`prompt`, mobile layout
intact, light and dark both work, canvas stays dark. Do not tune any number. Do not touch the three
`TODO(PRD D)` items. Do not change the golden hashes.

## Report

What changed per part; the measured `#prof` height; the new suite counts; the determinism hashes;
and anything in the schema that turned out to be under-specified.
