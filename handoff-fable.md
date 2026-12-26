# Handoff — Cellz PRD discussion with Fable 5.2

**Date:** 2026-12-26 · **Build:** `batch34-2026-12-26-biological-model-preset` · **Status:** playable; on load Slot 1 saves the factory params and Slot 2 starts the **Biological model** preset; the field is a torus (no walls), genes code for organs and for plant nutrient enzymes, Reasoning runs on a heritable neural network, and the water is a 20-species molecule solution.

## State of the build (verified)

- One file: `cellz-game.html` (~90 KB, vanilla JS, canvas, no external scripts/fonts/images).
- Toroidal field (2026-12-25, deliberate behaviour change): cells leaving an edge reappear on the opposite side with heading unchanged; `wdx`/`wrapD2` make perception, steering, eating, toxin avoidance and parasite pursuit see across the seam. Golden recaptured batch-15 (hashes in `Cellz-DESIGN.md`).
- Suites: conformance **221**, pref **12**, ui **100** — all green, exit 0; golden **6/6** match at batch-33; `harness/world.js` closure max |residual| 2.3e-8 over both runs.
- Liquid solution (2026-12-25, deliberate behaviour change): 20 molecule species on a 24×18 concentration grid (`FEAT.molecules`); diffusion, light/dark reactions, cell uptake of glucose/amino acids and waste excretion, plant pellets as molecule aggregates; molecule energy is in the world ledger and closes to ~1e-8; dashboard shows mean concentrations. Golden recaptured batch-14 (before/after hashes in `Cellz-DESIGN.md`).
- Organism rendering (2026-12-25, visual only): cells are membrane/nucleus/organelle bodies with class-shaped outlines (round alga, teardrop, spindle, lobed amoeba) and capability appendages; plants, carrion, parasites and toxin zones also have organic forms. Render path is read-only and RNG-free; details in `Cellz-DESIGN.md` → **Organism rendering (2026-12-25)**.
- World ledger (2026-12-15, golden-neutral): `harness/world.js` + `worldWindow()` — closure `stock Δ = sun + minted − destroyed` holds to 1e-8 over 24 seeds × 150 s (plain and played).
- Day/night (2026-12-15, deliberate behaviour change): a 60 s day with 30 s light / 30 s dark; plant seeding happens only in daylight, `PRM.seed` kept as the daily mean, `FEAT.dayNight` turns the cycle off. 0/24 extinctions over 300 s; info line shows ☀ day / ☾ dark.
- Plant growth (2026-12-15, deliberate behaviour change): a plant is `{x,y,e}`; seeds enter at `PLANT_SEED:4`, capture sunlight in daylight at `(PRM.plant−4)/PLANT_GROW:2` E/s up to the Plant value cap, and eating pays only what the plant holds (`min(e, demand)×yield`), with `plantLoss` sink and `plantEat` xfer; `FEAT.plantGrowth` off restores mint-at-eat. 0/24 extinctions over 300 s, cells 10.8 vs 12.1 at 150 s.
- Plant nutrient genes (2026-12-26, batch 33, deliberate behaviour change): every `newPlant` carries a four-locus gene set (`nitro`, `phospho`, `sulfo`, `lipo`, 0–3 copies) and a `cmp` store for amino acids, nucleotides and lipids. In daylight it absorbs NO3/PO4/SO4/NH3/CO2/H2O from its grid cell via `plantNutrients` and its enzymes turn them into compounds capped at `PLANT_NUT_SHARE:0.5` of a mature plant's energy (11 E). `plantE = e + plantCmpE`; compounds speed photosynthesis by up to `PLANT_NUT_BOOST:0.6` and raise a grazer's digestible share (`want += nut`), so a nutrient-rich plant is a bigger meal with no `plantLoss` waste. Genomes are position-hashed (founder) and inherited from the nearest plant within `PLANT_GENE_SPREAD:80` px with a `PLANT_NUT_MUT:0.22` mutation, drawing no RNG; ledger books made-minus-removed to `sun`/`molDecay`. Fixture plants without `.g` behave exactly as before. Plant inspector lists genes and compound energies; `drawPlant` shows up to three compound beads. New conformance block 7g (14 checks); golden recaptured batch 33.
- Golden: **6/6** match at batch-33 (recaptured 2026-12-26 for plant nutrient genes: `234545d7d944a1f7 → 427d78e2ba9b132b`, `cf26acaa140c1a91 → 7cf5d1d744421faf`, `6858c17e1f762cad → e7c54326d6e676ea`, `c7ed4f28b713a4c4 → fd2c388d6308617b`, `84a1b0ad9bcecd05 → 59b4f3a334a1b230`; earlier chains in `Cellz-DESIGN.md`).
- Organ genome (2026-12-25, deliberate behaviour change): one inherited genome, loci are organ genes (`g.cap[cap]` copies build that organ; `ORGAN_NAME`; `organCaps`), four morphology loci `size/shape/tint/frill` drive radius, elongation, lobing and hue, brain weights in `g.brain`; `express(g)` returns `{organs, sk, tr, brain}`; `inherit` mutates one locus at `CFG.MUT_P`; `FEAT.genome` off restores the batch-8 learning rules. Learning meters stay 0 and `mint learnFloor` is 0.
- Brain (2026-12-25, deliberate behaviour change): Reasoning builds a feed-forward neural net, `brainH(reason)=2·reason` neurons, weights inherited and mutable (`CFG.BRAIN_MUT`), output modulates steering (`CFG.BRAIN_DRIVE`), drawn as a bilobed purple brain; `FEAT.brain` gates it. With `FEAT.genome:false` the brain still steers, so the batch-8 hashes are no longer reproduced.
- Determinism: proved in `harness/ui.js` — profile A applied twice hashes identically, profile B differs (the batch-5 recorded hashes `86ea1632`/`e0ff958b` predate plant growth).
- `#prof` row measured at a true 430 px viewport: **24.0 px**, field loses exactly 24 px.
- Visible sky (2026-12-25, rendering only): `drawSky(now)` draws a smooth daylight pool + arcing sun with corona/rays/twilight glow by day, and a dark wash + hashed twinkling stars + cratered moon with halo by night, driven read-only by `dayT`; `skyGrad()` guards `createRadialGradient` for the harness canvas stub. Goldens untouched (no rnd/state reads).
- Dashboard overlay (2026-12-25, CSS/DOM only): `#data`/`#par`/`#prey`/`#prof`/`#econ` moved into a collapsible `#dash` overlay inside `#wrap` (dark glass, sticky header, `×`, `#dashBtn` pill); collapsed by default; field 685.0 → 685.0 px at 430×900 when open. No sim change; goldens untouched.
- Inspector overlay (2026-12-25, CSS/DOM only): `#insp` moved inside `#wrap`, absolute bottom overlay (`max-height:38vh`, `z-index:2`, tree modal `z-index:3`); field height unchanged when it opens (497.0 → 497.0 px at 430×900). No sim change; goldens untouched.
- Tool row in the dashboard (2026-12-25, CSS/DOM only): `#bar` moved from under the field into `#dash` as a compact row (22 px buttons, 10 px labels, 3 px gaps) below the molecule legend; the field gains the bottom strip back. No sim change; goldens untouched.
- Plant appearance (2026-12-25, rendering only): plants are rooted aquatic shoots — a brown seed stage below 18% growth, then a stem and 3–5 tapered blades with midribs, leaf-count/height driven by stored energy, swaying gently in the current; removed the old molecule-bead pellets from plant art. Draw-only, RNG-free; goldens untouched.
- Preset row (2026-12-26): the parameter-slot row is labelled **Preset** (was "Profile", to avoid confusion with Hermes profiles). **New** opens an in-page dialog on the selected slot: name the new preset (prefilled for the next free position, 24-char cap, blank falls back to `Slot N`, Cancel/Escape changes nothing), answer **Save the previous preset?** — Yes keeps it (saving its live settings when it holds a saved preset) and puts the new preset in the next free slot (or the slot after the selected one when all four are full); No overwrites the selected slot — and tick any of twelve carry-over checkboxes to copy that field from the previous slot into the new preset (unticked fields stay at factory defaults). The new slot is selected and left unsaved until Save; slot names live in memory alongside the profiles and label the `<select>` options, Save/Load toasts and the empty-slot message. No `window.prompt`; the dialog is markup + CSS.
- Snapshot: `archive/2026-12-26-batch21/`; playable copy in Windows Downloads as `cellz-batch21.html` (static — the live copy is the served page).
- Served on the tailnet at `http://100.116.108.104:8090/cellz-game.html` by the systemd user unit `cellz-serve.service`, which runs `live-server.py` (port 8090): `no-store` headers plus an SSE `/__livereload` channel so edits to project HTML/CSS/JS reload open pages within ~0.3 s.

Done in batches 1–5: seeded RNG and reproducible restarts; energy ledger (`gain`/`spend`, economy checks); one `PARAMS` table driving all nine parameter boxes; `START` founding composition; four in-memory profile slots (`captureProfile`/`applyProfile`/`profileJSON`/`profileFromJSON`); `FEAT` flags for optional rules.

Outstanding and deliberately untouched: three `TODO(PRD D)` items — learn-floor `Math.max(c.e,30)`, overkill payout, no energy ceiling.

## The architectural question I want discussed (implemented in batch 9–10: `inherit`/`express` seam, `FEAT.genome`/`FEAT.brain` gates, organs as the phenotype).

Before more PRD work I want the biological systems — inheritance, organs, senses, defense, reproduction — treated as one architectural question, not a feature list.

The worry: replacing the inheritance mechanism (genes, mutation, exchange, epigenetics, sexual vs. clonal) must not ripple into learning, class ratchet, predation, or the harness. My inclination is a **phenotype contract**: a fixed set of expressed traits the simulation consumes, with inheritance as one implementation behind it.

Sketch:

```
inherit(parents, rng) -> genome        // mechanism-specific; only this module knows the encoding
express(genome) -> traits              // the contract; fixed key set
```

Consumers (divide, learn, dscore, canTarget, draw) read **only** `traits`, never the genome. Today the matching fields are `bias`, `sk` (capability levels), `cls`, `gn`, plus the ratchet/pressure rules inside `learn()` and `divide()`.

## Four questions for Fable

1. **Is the seam right?** `inherit` + `express` with a rule that no consumer reads the genome. Or is a different boundary better given the existing `PARAMS`/`FEAT` patterns?
2. **Phenotype contract first, or genome first?** I lean contract-first: freeze what the sim may read, so every alternative inheritance mechanism must emit the same trait object and swapping is provably safe.
3. **Does it survive the one-file constraint?** ES modules do not load from `file://` on Android, so "module" here means a self-contained section with a narrow interface and contract tests — unless the phase-3 build step should move earlier.
4. **What must the harness prove?** My proposal: (a) swapping inheritance implementations leaves the default world hash unchanged; (b) one alternate mechanism (e.g. Mendelian) changes outcomes predictably with zero consumer edits; (c) contract tests assert trait keys, not encodings.

## Two things that change the answer

- **PRD D comes first.** The three energy TODOs mean the fitness signal is still slightly wrong; inheritance work done before that will need rebasing.
- **Sequencing gap.** The review's own plan needs a seeded `mixed.js` (16 runs, 150 s) before any balance work can be judged. That harness does not exist yet.

## Also to ratify

- `seed:null` currently means "clock seed, no replay," so such a profile cannot reproduce its world. Accept, or refuse at Save?
- Batch 5 invented bounds: `start.n` 1..16, `start.spread` 0..1. Ratify or replace.
- Golden-hash policy for PRD D: behaviour change is legitimate, so it needs an explicit `--capture` protocol with before/after hashes.
