# Cellz / Primordial — design discussion brief for Fable 5.2
Date: 2026-12-11 · Build under discussion: `batch5-2026-12-06`

## Your role
You are a **design interlocutor** for a small artificial-life game ("Cellz"/"Primordial").
We want a **discussion, not a deliverable**: no new PRD, no feature list, no code. Read the
actual build, reason over the ideas below, and push back where the code or the literature
disagrees with us. We decide; you advise.

## What the game is right now
A single self-contained HTML file (vanilla JS + canvas). Playable and green, frozen at build
`batch5-2026-12-06`. You have file tools — read these directly, do not rely on any summary:

- `/home/bh/games/cellz/cellz-game.html` — the whole game (~72 KB)
- `/home/bh/games/cellz/Cellz-DESIGN.md` — design doc **and the hard constraints the author must keep**
- `/home/bh/games/cellz/handoff-fable.md` — state of the build
- `/home/bh/games/cellz/harness/` — regression suites (conformance 146, pref 12, ui 80, golden 6 fingerprints) — all currently green

Hard constraints that must not be broken (from `Cellz-DESIGN.md`): one HTML file; no external
scripts, fonts, or images; no `alert`/`confirm`/`prompt`/`print`; no `localStorage` (all state
in memory); capabilities are **data-driven** (add one by editing tables, never hard-coding
capability names elsewhere); mobile flex layout with the field the only flexible row; light and
dark mode both work; the canvas background is always dark.

## How we are working (important)
We deliberately did **not** keep the old PRD. Development restarts from the shipped build
"**without preconception**": the user brings one idea at a time, we work it out against the
code and cited sources, discuss with you, and only then consider implementation. **Do not**
reopen the old 13-group idea list or propose a roadmap.

## Discussion 1 — Energy: "where should the plants obtain energy from?"
The user's frame: energy is money in accounts. `energy in − energy out = change in everything
stored`. Energy may move between cells, pellets, and corpses, and may cross the system
boundary only at defined points (sunlight in, heat out) — **never conjured mid-system**.

Current reality in the build (verify against the code):
- Nothing conserves energy. Plants are tokens `{x, y}` with **no energy field**; the value is
  computed at eat time (`22 + 3*meta`, floored at 6). Eating **mints** energy.
- A bite pays a **flat table value** (~26 per class), not the prey's remaining energy.
- The only real store is carrion (`v = 16`), which rots after ~25 s and **vanishes** — matter leaves the system.
- Upkeep is charged **per second, not per distance** (`(2.2*0.72^meta + 0.3*motil + 0.3*pred)*dt`).
- Net effect: the ledger leaks — energy is created at plant-eating and at the bite, destroyed only by drain and carrion rot.

What the literature says (see Sources): the standard pattern in working models is
**open to energy, closed to matter** — an open, rate-controlled input (sunlight) feeds
producers, while matter cycles (carrion decomposes back to plant matter) rather than vanishing.

Candidate honest links (proposed by us, **unratified**):
1. The plant pellet holds a **finite energy amount** (SFI-style `grass-amount`), not a flag.
2. A kill **transfers** the prey's remaining energy into carrion, instead of minting a flat value.
3. A bite transfers a **fraction (~10%?)** of the prey's actual energy (Lindeman-style), not a flat payout.

## Discussion 2 — Locomotion
The user wants to explore "**different locomotions**". Current build: one scalar speed =
`base * situation`, with `base = 8 + 7*motil + 1.5*meta` px/s and situational multipliers
clamped 0.35–1.6. Steering priority: prey → best food in range → toxin avoidance → wander; walls
bounce. Motility is a **learned capability** (+7 px/s per level), drawn as green flagella
(count = level). Upkeep is per-second, so there is **no per-distance cost**.

Observation we want you to weigh: **speed is currently nearly free and strictly better**, so
Motility is close to a pure upgrade — its only cost is +0.3 energy/s per level.

Three readings of "different locomotions" we identified:
- **A. Gait/effort modes** (drift / cruise / sprint / burst): same flat plane, different
  cost-vs-speed-vs-endurance curves. Data-driven table. The smallest honest slice.
- **B. Medium/terrain modes** (swim / crawl / fly / burrow): requires a world that *has* media
  or layers — the field today is a featureless plane with wall-bounce, so this is a new world model.
- **C. Sessile/anchored**: a cell that stops moving at some threshold — cheap to add,
  thematically big for a *primordial* game, and it collides with the plants question (a sessile
  cell that photosynthesises *is* a plant).

Grounded hooks already in the code: classes already sit on a motility gradient
(`PROF` motil weights: herbivore 0.30 → omnivore 0.65 → secondary 0.83 → apex 1.00); the
situational multipliers are already a proto-mode table; `draw()` already renders flagella by level.
Constraint: the design doc states speed is **not a gene** — "a cell that ran at its top speed all
the time would be as unreadable as one that never moved" — so modes must be **capability ×
situation**, not a purchasable slot.

## Sources (curated — read the URLs; a local full text is provided where noted)
1. **NetLogo Models Library — Wolf Sheep Predation** — https://ccl.northwestern.edu/netlogo/models/WolfSheepPredation .
   Classic baseline: grass is a boolean `pcolor` flag; `eat-grass` mints via
   `set energy energy + sheep-gain-from-food`; reproduction is `set energy (energy / 2)`.
   Use as the "what a naive energy model looks like" reference.
2. **Santa Fe Institute, Agent-Based Modeling for Archaeology (ABMA)** — https://github.com/SantaFeInstitute/ABMA (see `ch6/ch6_wolf_sheep.nlogo`).
   Upgrade of the above: `patches-own [countdown grass-amount]` — grass is a **finite store**,
   eating *subtracts* from it, regrowth is continuous, and a climate multiplier varies input.
3. **"Closed ecosystems extract energy through self-organized nutrient cycles"** — https://arxiv.org/abs/2305.19102 (publisher: https://www.pnas.org/doi/10.1073/pnas.2309387120 ).
   Key claims: Earth is "roughly closed to matter, but open to energy input from the sun"; the
   model is "fully closed to matter, and open only to an external source of energy (light)";
   organisms acquire energy through redox transformations of matter **not matter itself**;
   diverse communities self-organize toward **≈10% extraction** (a Lindeman-like convergence);
   nutrient cycles need **coordinated producer/heterotroph rates**.
4. **Sibly et al. 2013 — "Representing the acquisition and use of energy by individuals in agent-based models of animal populations"**, *Methods in Ecology and Evolution* 4(2):151–161, DOI 10.1111/2041-210X.12002.
   Full text (read this; you have a local copy):
   `/home/bh/.hermes/profiles/loki-game/skills/research/curated-external-sources/references/sibly-2013-energy-budgets-abm.pdf`
   Mechanics to reuse: energy-balance identity `C = P + R + F + U`; allocation priority
   **maintenance → growth → reproduction → storage** up to an optimal reserve level, with a
   critical threshold below which all intake goes to maintenance; **finite buffered reserves**;
   Holling **type-2** ingestion `IGmax*density/(density+k)`; assimilation efficiencies (~50–60%
   overall; flesh/seeds ~80%, detritivores ~20%, herbivores ~40%, carnivores ~80%);
   **locomotion cost multiples of BMR: swim ≈ 2.2×, walk ≈ 1.7×, fly ≈ 10×** (Kahlert 2006);
   reproduction has a minimum size/age and a parent cost; allometric metabolism
   `B = B0*M^(3/4)*e^(-0.65/kT)`, FMR ≈ 3× BMR.
5. **EcoSim** (Robin Gras et al., U. Windsor) — https://en.wikipedia.org/wiki/EcoSim .
   Agent-based ecosystem with per-organism energy and stoichiometry (organisms as conserved
   elements transferred on consumption). *Caveat: tertiary source; name collides with an
   unrelated Rust project (`ecosim.io`, `github.com/GTFerguson/EcoSim`). Treat as a pointer, not an authority.*
6. **Lindeman 1942 — "The Trophic-Dynamic Aspect of Ecology"**, *Ecology* 23(4):399–417, DOI 10.2307/1930126.
   The ~10% trophic-transfer rule — but note the observed range is ~0.1%–37.5%, so 10% is a
   **default, not a law**.

## What we want from you
Give us your read, concretely anchored to **this** build:
1. **Energy.** Is "open to energy, closed to matter" the right target for Cellz? Of the three
   candidate links, which is the *first* one to make honest, and what does it break (the golden
   fingerprints encode current behaviour, so any of these is a deliberate behaviour change)?
   Where does the current build's "mint at eat" most distort play?
2. **Locomotion.** Of readings A / B / C, which fits *this* codebase and its constraints with the
   least new world model? How would you make locomotion *cost something* without violating the
   design doc's "speed is not a gene" rule?
3. **The joint.** Energy and locomotion are entangled: Sibly prices locomotion as a cost multiple,
   which is exactly the lever that makes speed non-free. Do the two ideas belong in one change or
   two, and in what order?
4. **Risks.** Name the ways either idea could make the sim *less* legible or the 60-second
   first-contact experience worse.

Output discipline: a focused discussion, not a PRD. Be specific to this build. Flag where you are
uncertain or where a claim is a judgment rather than a fact. Length: as long as the thinking
needs, no padding.
