# Primordial: design doc and agent instructions

Primordial is a 2D browser game. A colony of cells learns capabilities under environmental pressure. Each time a cell learns a capability, its appearance changes and it divides. A cell can hold 12 levels in total, so no cell can master everything: it specialises. The player shapes the environment (food, toxins, drought, parasites) and observes. The player does not choose what cells learn.

The whole game is one file, `cellz-game.html` (about 90 KB, vanilla JS, canvas, no libraries).

## Agent instructions

- Keep everything in one HTML file. Do not add external scripts, fonts, or images.
- Do not use `alert`, `confirm`, `prompt`, or `window.print`.
- Do not use localStorage unless asked. All state lives in memory.
- Capabilities are data-driven. To add one, edit the tables in the section "Adding a capability". Avoid hard-coding capability names elsewhere.
- Preserve the mobile layout: the page is a flex column (header, field, button bar) and must fit a phone screen. The field is the only flexible row (`flex:1;min-height:0`) and keeps its full height: the inspector and the dashboard are overlays inside `#wrap`, collapsed or expanded, and never take layout height from the field.
- Keep light and dark mode working. The UI colors are CSS variables on `:root`. The canvas background is always dark.
- After a change, mentally run the first 60 seconds: three founders (lean -0.35, 0, +0.35, three root families `1`/`2`/`3`), 20 food, hunger, learns Motility, divides.

## Lineages

Lineages form a family tree. `lins[]` holds `{id, parent, hue, label, kids}`; a cell's `lin` is an index into it. The world starts with **three root lineages** — one per founder — labelled `1`, `2`, `3`; a branch of `1` is `1.1`, its branch `1.1.1`. Three roots, not one shared root: with a single founding family and 6% branching, the measured colony stayed 100% kin (14 live cells, all lineage 1, zero non-kin pairs at 300 s), so `canTarget` was false for every pair, nobody could learn or use Predation, and the omnivore menu never fired. Three roots give the field non-kin neighbours from the first frame, which is what makes the diet rules observable and gives lineage colour something to mean. A branch's hue is chosen as the point on the colour wheel furthest from every *living* lineage (`lins` never shrinks, so dead entries are skipped; against 300+ dead hues every candidate was within a degree of one and branches landed 16.7° from the parent — a chart band of a lineage that died within the last ~160 s may therefore be matched in colour by a newcomer), then nudged toward the parent's hue, so a new branch is visibly a different colour while staying derived from the family it split off. The previous rule — the parent's hue shifted by up to ±40 — measured as no colour change at all: ten lineages all landed between hue 123 and 198, inside the founder's green band, and the field looked monochrome. Measured after the fix (300 s runs at 0.5x, offline Node harness): the first branches land 90–180° from the founder, and over runs holding 8–10 lineages the closest pair of hues stayed 22–45° apart with hues spanning ~315° of the wheel. Beyond roughly a dozen lineages the wheel saturates at about 20° between neighbours — that is the geometric ceiling of 360°/(2N), not a regression.

Kinship is **tree distance**, not id equality. `isKin(a,b)` is true when `lindist(a,b) <= KIN_DEPTH` (1): same lineage, parent, or child. Siblings and cousins are not kin. This one predicate drives who may bite whom (`canTarget`), threat detection, and the Cooperation pressure (`kin>=2`), so a mother can never eat the lineage her daughter founded. A root-wide rule (every two cells kin) was rejected: it would switch Predation off entirely for the whole field, and the three-root start already keeps families apart. Distances are cached per lineage pair (`lcache`).

## Core concepts

**Capability.** A skill a cell can learn, level 0 to `MAX` (3). There are 8:

| Key | Name | Prerequisites | Pressure that fills its meter | Effect | Look |
|---|---|---|---|---|---|
| motil | Motility | none | Low energy; standing in toxin | Speed +7 per level; costs 0.3 energy/s per level | Green flagella trailing behind |
| sense | Sensing | none | Low energy | Steers toward food within 40 + 35 per level px | White eyespots at the front |
| meta | Metabolism | none | Low energy | Energy drain x0.72 per level; +3 energy per food; speed +1.5 | Golden inner rings |
| def | Defense | none | Standing in toxin; being attacked | Toxin damage x0.5 per level; attack damage x0.7 per level | Blue shell |
| pred | Predation | sense, motil | Low energy with prey of a class this diet may eat in range | Hunts cells of the classes its diet is allowed to eat (see below) | Red spikes at the front |
| coop | Cooperation | sense | Two or more kin within 60 px | Shares energy; trades capabilities | Pink links between cooperators |
| reason | Reasoning | sense | Energy above 45 while having sense (Metabolism not required) | Avoids toxin; each level cuts learning thresholds by about 25% | Violet nucleus |
| tool | Tool use | reason | Food count below 10 while having reasoning | Food pickup reach +5 px per level | Orange arm |

**Pressure meter.** Each cell has `pr[cap]`, a number that rises while the pressure condition holds. Meters fill even if the capability is locked by prerequisites.

**Level budget.** A cell may hold at most `BUDGET` = 12 levels in total across the eight capabilities (24 if every one were maxed). `can()` is the single gate, so learning, the division mutation and `give()` all stop at the budget. A cell can master roughly four capabilities and must specialise in whatever the environment pressured it toward; the tree overlay and the inspector both state the budget, and the inspector says "no level budget left" instead of drawing a meter once it is spent.

**Learning.** In `step()`, for each capability in `CAPS` order, if `can(cell, cap)` (below max level, prerequisites met, and level budget left) and `pr[cap] > (8 + 5 * level) / (1 + 0.25 * reasoning level)`, then call `learn()`: level +1, meter reset to 0, flash, toast, energy raised to at least 30, then `divide(cell, false)`.

**Division.**
1. After learning a capability (no random mutation).
2. When energy is above 85 (daughter has a 15% chance of a +1 random mutation in an allowed capability).
3. Energy is split equally. Daughter inherits capabilities, starts with empty meters, appears within 6 px, generation +1 (the parent's generation is unchanged). It does not act in the frame it is born; its first turn is the following frame.
4. 6% chance the daughter founds a new lineage, a child branch of the parent's (see **Lineages** below). Otherwise it keeps the parent's lineage.
5. No division at the population cap (`POP` = 70).

**Acquiring and trading** (`give(a, b)` copies one capability level from a to b where a is higher and b already meets that capability's prerequisites):
- Cells within 16 px: if both have Cooperation, 15% per second chance of a two-way trade (`.075` per ordered pair, as each pair is visited twice). If not, 1% per second chance that the cell acquires a capability from the other.
- Predator hit: 25% chance the predator absorbs a capability from its prey.

A level is never gifted or absorbed ahead of its prerequisites: `give()` filters on `can(b, cap)`, the same test that gates learning, so a cell with no Sensing and no Metabolism cannot be handed Reasoning. Pressure meters are not transferred, so the receiver still has to fill its own meter before that level can go higher.

**Predation and the food web.** There are four classes and two grades of carnivore. A cell may only bite a cell of a class its own menu lists, and never its own lineage:

| Class | Eats (by force) | Also eats | Cannot eat |
|---|---|---|---|
| herbivore | nothing | plants | any animal, carrion |
| omnivore | herbivores, other-lineage omnivores | plants, carrion | secondary, apex |
| secondary carnivore | herbivores, omnivores, other-lineage secondaries | carrion | plants, apex |
| apex carnivore | herbivores, omnivores, secondaries, other-lineage apexes | — | plants, carrion |

`EATS` and `canEatCell(a,b) = a.sk.pred>0 && a.lin!==b.lin && EATS[diet(a)].includes(diet(b))` are the single rule behind threat detection, prey targeting, and the bite itself, so what the inspector says a cell eats is exactly what it can bite. Plants and carrion are two separate gates: `eatsPlant(c)` is herbivore or omnivore, `eatsCarrion(c)` is omnivore or secondary. Cannibalism is real but stops at the family: a predator eats another lineage's predator and never its kin.

**Plants are digested by yield.** `PLANT_YIELD = {herbivore 1, omnivore 1, secondary 0.5, apex 0}` scales the value of a plant pellet, and `eatsPlant(c)` is simply `PLANT_YIELD[class] > 0`. A new secondary can scrape a living at half value while it builds its hunting, which removes the cliff where one Predation level banned plants outright; the apex stays a hard specialist. The inspector reads `plants (half value)`.

**Every death leaves carrion.** Starvation, toxin, parasite, or a bite — whatever ends a cell, one `CARRION` pellet appears where it died (capped at `CARCAP` carrion pellets, counted separately from plants). Scavengers therefore live off all mortality in the world, not just kills. A pellet settles `SETTLE=2` s before it can be eaten and rots after 25 s.

A bite needs Predation above 0, a cooldown of 0, energy above `PRED_COST=8`, **energy below 70** (a fed hunter does not strike), and the target inside `r + rad(prey) + 4` px. It deals `26 × 0.7^armour × (1 + 0.15·pred)` damage; the energy it returns is `PREY_VALUE[prey class] × 0.7^armour × (1 + 0.15·pred) × 0.9`, so the class table decides the payout and the same armour and Predation terms still apply. `PREY_VALUE` defaults to 26 for all four classes, which reproduces the old "90% of the damage" economics exactly; the four boxes in `#prey` change it live. The prey's Defense meter gains 6. `armour` is the prey's Defence level, scaled by `PIERCE[class]`: **apex 0.5** (it counts half the shell — a hunter with no plants and no carrion has nothing to fall back on) and **secondary 0.85** (it cracks part of it, so a generalist hunter can make a slower living on armoured prey instead of being shut out). Grazers pierce nothing. Cooldown is `(1.5 + 3·min(1, e/85)) × STRIKE[class]` s — **satiation** (the fuller the hunter, the longer it waits) with a class weighting: apex 0.55, secondary 0.8, everyone else 1. A specialist killer recovers faster than a scavenger. The cooldown is per cell, not per lineage: a predator that divides hands its daughter a fresh 0 s cooldown, so two cells can hit the same prey quickly.

**Cooperation.** Cells with Cooperation within 45 px move energy from richer (more than 15 above) to poorer at 3 x level per second.

**Parasites.** A parasite is not a cell. It has no capability table, cannot learn, trade or divide, does not count toward `POP`, and is not drawn as a colony member. The player releases one per tap with the Parasite button. A parasite swims at 26 px/s toward the nearest cell within 400 px and latches when it is within the host's radius + 9 px. While latched it drains 3.5 x 0.5^host Defense energy per second, converts 80% of that to its own energy, and adds 2 per second to the host's Defense meter — so being parasitised is itself the pressure that teaches Defense. It loses 0.6 energy/s of its own and dies at 0; above 90 energy it splits into a second parasite while `PARCAP` = 12 is not reached; when its host dies it re-targets the nearest surviving cell. Constants: `PARCAP`, `PAR_HOST`, `PAR_SELF`.

**Energy.** Start 60. Drain 2.2 x 0.72^Metabolism + 0.3 per Motility level, per second. Food gives 22 + 3 per Metabolism level. A cell dies at 0 energy. Toxin zones deal 9 x 0.5^Defense per second.

**Environment.** Food spawns randomly at the **Seeding** rate (default 40 plants/min, i.e. one per 1.5 s; cap 30) unless Drought is on. The Seeding box changes that rate live, and the **Start food** box sets how many pellets `init()` lays down at Restart (default 20, range 0–80). Player taps: Food (6 pellets, clamped so plants never pass `FOODCAP` = 60; refused with a toast at the cap), Toxin (radius 45, lasts 30 s), Parasite (one parasite at the tap point; refused with a toast at `PARCAP`). Toxin fades visually over its life.

## Code layout (`cellz-game.html`)

| Area | What is there |
|---|---|
| `<style>` | Theme variables, layout, inspector (`#insp`), dashboard overlay (`#dash`), collapse button (`#dashBtn`), tree (`#tree`), parameter panel (`#par`) |
| Config | `CFG` (every tunable number: caps, energy, ranges, speeds, learning rates, parasite constants, and the shared tables `PROF`, `STRIKE`, `PIERCE`, `CARRION_GAIN`, `PLANT_YIELD`, `PREY_VALUE`) and `FEAT` (one boolean per optional rule). `MAX`, `POP`, `BUDGET`, `PARCAP`, `FOODCAP`, `PRED_COST`, `PRED_GAIN`, `PRED_UPKEEP`, `SETTLE`, `PAR_SELF`, `PAR_HOST`, `KIN_DEPTH`, `HERB_META` are now `CFG.X` |
| Tables | `CAPS`, `NM` (names), `REQ` (prerequisites), `COL` (colors), `POS` (tree node positions), `PARCAP`, `PAR_SELF`, `PAR_HOST`, `PROF` (the four class profiles), `SPAWN_GENOME` (the fixed genome each spawn button adds), `SPAWN` (button tool → class), `KNOTS`, `EATS` (the food web), `STRIKE` (class strike-cooldown multipliers), `PIERCE` (armour a class's bite must cut through), `CARRION_GAIN` (carrion value by class), `PREY_VALUE` (base bite energy by prey class) |
| State | `cells`, `food`, `tox`, `pars`, `tool`, `sel`, `speed`, `drought`, `treeOpen`, `hist`, `histT`, `START` (founding composition: `n`, `spread`, `food`) and `PRM` (the nine box parameters, some as accessors into `START.food` and `PREY_VALUE`), and the four-slot `profiles` array |
| Helpers | `mk` (new cell), `mkPar` (new parasite), `gain`/`spend` (the only energy writers, batch 4), `econCheck`/`econWindow`/`econReset` (the ledger, batch 4), `farHue` (pick a lineage hue, from a local `mulberry32`), `newRoot` (a player-spawned root family), `spawnCell` (add an organism of a class), `init`, `toast`, `lv` (levels held), `can`, `rad`, `sample` (one lineage-history sample), `PARAMS` (input id → state path, min, max, integer), `clampParam`, `readParams`/`writeParams`/`bindParams` (the one parameter table, batch 5), `captureProfile`/`canonProfile`/`applyProfile`/`profileJSON`/`profileFromJSON` (the in-memory profiles, batch 5) |
| Rules | `divide`, `learn`, `give`, `learnNeed`, and `step(dt)`, which is now the phases `environment · perceive · strike · steer · move · eat · pressure · learnDivide · parasites · reap` plus `record` (see **2026-12-06 batch 2**) |
| Drawing | `draw`, `drawSel`, `bodyPath` (organism body outline), `orgPts`/`orgLocal`/`traceClosed` (membrane shape), `drawCellBody` (membrane, cytoplasm, nucleus, organelles, capability appendages), `drawPlant`, `drawCarrion`, `drawParasite`, `blobPath`, `drawChart` (stacked lineage populations) |
| UI | `renderInsp` (cell inspector), `renderTree`, `ui` (top stats + bottom data panel), `bindParam` (the `pSpeed` run control's number-box binding), `bindParams` (every parameter box, through `PARAMS`), the `#prof` Save/Load handlers, the pointer handler, button handlers |
| Loop | `loop`: scales time by `speed`, splits large steps into pieces of at most 0.05 s |

A cell is `{x, y, a (heading), e (energy), sk (capability levels), pr (pressure meters), hit, cd (attack cooldown), gn (generation), fl (flash), lin (lineage), bias (innate lean), cls (class)}`. `cls` is set from the genome at birth and only ratchets up. A parasite is `{x, y, a, e, host}`.

## Layout

One column, top to bottom: header, the field (`#wrap`, `flex:1` with `min-height:0`), the button bar. The readouts and parameter boxes no longer sit below the field in flow — they live in the **dashboard overlay** (`#dash`) inside `#wrap`, collapsed by default, opened with the **Dashboard** pill (`#dashBtn`) or closed with its `×` (`#dashX`). Rules:

- **The dashboard is a collapsible overlay, not a measured block (2026-12-25 batch 12).** `#dash` is `position:absolute; left/right:8px; bottom:8px; max-height:70vh; overflow:auto; z-index:2`, translucent dark glass matching the inspector, with a sticky `Dashboard` header and `×`. Collapsed it is `display:none`; the field keeps 685 px at 430×900 whether the dashboard is closed or open (measured: 685.0 → 685.0, dashboard 363.5 px tall, anchored bottom 727 = wrap bottom). Open it shows cards: the data card (info line, capability totals, lineage chart, legend), the parameter grid (`#par`, auto-fit 118 px columns), the prey-value chips, then Profile and the E/s telemetry row. The tool bar (`#bar`) stays visible below the field as the always-present control strip. The old in-flow `#data` rule (`flex:none`, `max-height:26vh`) and `#par`/`#prey`/`#prof`/`#econ` rules remain as base styles, overridden inside `#dash` so the harness CSS assertions still hold. **`#data` holds three readouts stacked:** a one-line world state (`N cells · gen G · L lineages · class mix · N plants · carrion · parasites · seeding rate`), the capability totals, and a stacked-area chart of living cells per lineage (one sample per simulated second, a ~160 s window) with a hue chip and current count per lineage beneath it. The chart colours are the lineage hues the cells are drawn in, so a band on the chart and a cluster in the field are the same family. Sampling and drawing are separate: `sample()` runs inside `step()` on accumulated simulated time, `drawChart()` runs with the other panels on the 10-frame UI tick.

- **The inspector overlays the field (2026-12-25).** It lives inside `#wrap` as `position:absolute; left:8px; right:8px; bottom:8px`, so opening it never changes the canvas height: the field re-measures to the same box and the world keeps its full size. It is capped at `max-height:38vh` with its own scroll, translucent (`rgba(5,28,27,.93)`), above the canvas (`z-index:2`) and below the tree modal (`z-index:3`). It takes pointer events only on its own rectangle; taps elsewhere reach the canvas. The earlier in-flow version (below the field, `flex:none`, `max-height:26vh`) shrank the field whenever it opened, which changed `W`/`H` and clamped the world.
- **A one-line energy row sits under the field.** `#econ` (`flex:none`, 10 px, `white-space:nowrap`, `overflow:hidden`) shows the rolling 30-s energy rate per class glyph and the trailing `E/s 30s`; it is 15 px tall at 430×900 and costs the field exactly that. Details in the batch-4 section.
- **A one-line profile row sits directly above it.** `#prof` (`flex:none`, 10 px, `nowrap`) holds the label, a four-slot `<select>` and the Save/Load buttons at 20 px control height; measured at a 430 px layout width it is **24 px** tall (a 4 px top pad plus the 20 px controls) and the field loses exactly 24 px, which is the budget. Details in the batch-5 section.
- **`body` is `100dvh`, and the field re-measures its own box.** `height:100dvh` (with a `100%` fallback) tracks the visual viewport as phone browser chrome slides in and out, instead of overflowing under it. `rs()` is called from a `ResizeObserver` on `#wrap` as well as on `window.resize`, so any genuine change to the field's box (rotation, window resize, a panel that does affect layout) re-measures the backing store instead of leaving the world drawn at the wrong scale.

- **The inspector is never absent when it is armed.** Arming Inspect shows the panel immediately with a one-line prompt; tapping a cell replaces the prompt with the readout; the readout survives a switch to another tool and a stray tap on empty space (it toasts "tap a cell to inspect it" instead of clearing the selection). Three ways out, all cheap: the `×` in the panel's top-right corner, pressing the armed **Inspect** button a second time, or **Restart**. Closing also puts Inspect down (the tool falls back to Food) so the next tap on the field plants food instead of selecting. A selected cell that dies reads "This cell has died". A panel that silently disappears reads as a missing feature, which is what a reload used to look like.

The world is the canvas rectangle (`W`,`H`), so changing the field's shape changes the world: cells are clamped back inside the new bounds on the next step, and closing the inspector gives the space back.

## Controls

- Buttons: Food, Toxin, Parasite (release one parasite per tap), then one spawn button per organism class — **Herb**, **Omni**, **Sec**, **Apex** — then Inspect (tap a cell), Drought (toggle), Tree (toggle overlay), Restart. A spawn button arms a tool; the next tap on the field adds one organism of that class at the tap point. The bar is compact (34 px tall, two rows at a 390 px phone width) and wraps.
- Spawning is a player tool, not a founder path: each added organism starts from a fixed per-class genome (`SPAWN_GENOME`), founds a **new root lineage** (`newRoot`), and costs 60 energy. A new root is deliberate — kin never bite kin, so two spawned organisms have to be different families for the food web to be observable. The spawn respects `POP`, and the toast names the class it added. The genomes stay inside `BUDGET` and inside their own archetype's capacity table:
  - herbivore — Metabolism 3, Defense 2, Sensing 1, lean −0.6 (already `HERB_META`, so it reads as a herbivore and can never learn Predation)
  - omnivore — Metabolism 1, Motility 1, Sensing 1, lean 0
  - secondary — Predation 1, Metabolism 1, Motility 1, Sensing 1, lean +0.3
  - apex — Predation 2, Motility 2, Sensing 1, Reasoning 1, lean +0.8
- Parameter boxes (`#par`, a 3-column grid of label + number box, about 47 px tall in two rows): Speed (0.1–3x, default 0.5x); Seeding (0–300 plants/min, default 40 = one per 1.5 s, live); Start food (0–80 pellets `init()` lays down, default 20, takes effect on Restart); Carrion (1–99 energy in each corpse, default 16, applies to new deaths; the floor is 1 because a corpse is recognised by carrying a `v`, and 0 would be a worthless corpse); Carrion cap (0–80 corpses on the field, default 14, live); Plant value (6–60 base plant energy, default 22, live; 6 is the floor the payout formula `max(6, …)` already enforced, so the number shown is the number paid). A second row (`#prey`, one flex line about 23 px tall) sets the base energy of a bite on each organism class — **● 26, ▲ 26, ◆ 26, ★ 26** — live, default 26, range 0–60. Seeding is the world's income knob, so it changes carrying capacity; a run's ecology depends on it. Each box applies as you type (clamped to its range), settles to a clean value on change/blur, and reverts a blank or non-numeric entry instead of treating it as zero. All nine boxes are now driven by one table, `PARAMS` (batch 5), so the range and the integer rule live next to the input id instead of in nine handlers.
- Profile row (`#prof`, above the energy row): a `Slot 1`…`Slot 4` select and **Save** / **Load**. Save overwrites the selected slot with the current parameters and start composition; Load applies that slot and restarts the world with it. Four slots in an array in memory — see the batch-5 section for what that does and does not survive.

## Adding a capability

1. Add its key to `CAPS` (order matters: earlier ones are checked for learning first).
2. Add entries in `NM`, `COL`, and `POS` (and `REQ` if it has prerequisites).
3. Add its pressure rule in `step()` where the other `c.pr.*` lines are.
4. Add its effect in `step()`.
5. Add its look in `draw()`.

The inspector and tree read the tables, so they update automatically.

## Diet is a spectrum

A cell is not "predator" or "grazer" by a flag; it sits on a spectrum, and both its genome and its world push it along that spectrum.

- **Innate lean.** Every cell carries `bias` in −1…+1, inherited with ±0.14 drift per division. It multiplies the pressure that would teach Predation (`×(1+bias)`) and the pressure that would teach Metabolism/Tool use (`×(1−bias)`), so two cells in the same spot learn different things.
- **Environment gates the learning.** Grazing is learned while plants are plentiful (`plantsN>4`). Predation is learned only when potential prey is in range **and** plants are thin (`plantsN<12`) or the cell is starving (`e<25`). Being crowded by kin no longer teaches Predation — only non-kin count as prey pressure. This is what stops a grazer colony from turning into a hunter colony just by being dense.
- **Capabilities gate the economics.** A herbivore or omnivore eats plants; a secondary or apex does not — a plant pellet is food only for `eatsPlant(c)`. Each Predation level also costs `PRED_UPKEEP` energy per second whether or not the cell is hunting, and an apex pays above all: it can eat neither plants nor carrion, so every joule it spends on upkeep has to come from a fresh kill. Predation therefore has to pay for itself; it is not a free extra income stream.
- **Reading it.** `dscore(c) = 1.5·pred − (meta + tool) + 0.6·bias`. `clsFrom(d)` maps it to a class: `≥2.5` apex, `≥1.5` secondary, `≤−1` herbivore, else omnivore. The inspector shows the cell's class and innate lean; the stats bar counts the colony by class.
- **Shape and body are class (2026-12-25).** Cells are drawn as small living bodies, not geometric glyphs: a wobbling closed membrane, a lit cytoplasm, a nucleus (lavender when Reasoning is held), green chloroplasts for herbivores, food vacuoles per Metabolism level, eyespots per Sensing level with pupils, curved mouth hooks and an oral groove per Predation level, an orange probing spine for Tool use, and beating flagella behind per Motility level. The body outline still carries the class at a glance — **herbivore round alga**, **omnivore teardrop**, **secondary spindle hunter**, **apex lobed amoeba** — and lineage hue stays the fill, so a band on the chart, a cluster in the field and a genome's family remain the same language. The body fill, the Defence shell and the selection halo all use `bodyPath(x,y,a,r,cls,phase)`; the class factors are scaled so each body covers roughly the same area as the old circle, keeping visual weight tied to capabilities rather than class. Rendering is read-only over state; the wobble phase is derived from `lin`, `gn` and heading plus `performance.now()`, never the seeded RNG, so goldens stay unchanged. Shapes are still named in text readouts with the class marks (`● ▲ ◆ ★`), and the world line counts each class with its glyph.
- **Class is a ratchet for armed cells.** A cell with no Predation follows its dscore, with one commitment rule: it is a herbivore only when dscore <= -1 **and** it holds `HERB_META` (3) Metabolism levels; otherwise it stays an omnivore with Predation still learnable. Free drift made 85-95% of every colony herbivore, because the founder learns Metabolism first and that closed Predation for good. Once `sk.pred>0`, `diet(c)` upgrades `c.cls` whenever the cell's current dscore would put it in a higher class, and never downgrades it. A daughter inherits her parent's earned class. Without this, an apex that learned one level of Tool use fell from dscore 3.0 to 2.0 and became an omnivore inside twenty seconds — the two-tier predator split erased itself in play. Capabilities are not lost in this world, so a class once reached stays reached. `diet(c)` is a pure read plus that one-way upgrade; nothing else assigns a class except `mk`, which sets it from the genome.
- **Capacity follows the class.** `profw(c, s) = PROF[diet(c)][s]` — the class, not the raw dscore, decides how fast each capability is learned, so a ratcheted apex keeps apex weights even after its dscore slides back. (Interpolating on dscore let the label and the capacity disagree.) Every learning accrual is multiplied by that weight, and `profw>0` also gates `can()`, so no mutation or gift can push a cell outside its class's capability set.

| Capacity | Herbivore | Omnivore | Secondary | Apex |
|---|---|---|---|---|
| Defense | 1.00 | 0.56 | 0.30 | 0.12 |
| Reasoning | 0.10 | 0.55 | 0.80 | 1.00 |
| Motility | 0.30 | 0.65 | 0.83 | 1.00 |
| Metabolism | 0.85 | 0.50 | 0.30 | 0.15 |
| Sensing | 0.55 | 0.58 | 0.59 | 0.60 |
| Cooperation | 0.50 | 0.35 | 0.27 | 0.20 |
| Tool use | 0.05 | 0.30 | 0.43 | 0.55 |
| Predation | **0.00** | 0.50 | 0.80 | 1.00 |

Herbivores are the armoured, thrifty class; apexes are the fast, clever, armed class; the secondary sits between the omnivore and the apex, paying for its weapon in Metabolism; the omnivore is the spectrum's middle, able to eat plants and carrion both. Because the Predation weight of a herbivore is exactly 0, division, gifting, and absorption can never hand a herbivore a weapon — a herbivore lineage is plants-only for good.

Measured on the delivered build (headless, node harness replaying the shipped script):

- **Who can bite whom:** all 16 ordered class pairs behave as the table above says, kin are never bitten, and each menu gate is checked by eating the pellet for real rather than by reading the table back (scratch tool `cellz_probe_foodweb.js`: 27/27; `harness/conformance.js`: 135/135 as of batch 2).
- **Capability build, grown alone** (120 s, plants + toxin, 4 runs per class, 10 founders each): Defense **2.27 herbivore / 0.28 omnivore / 2.75 secondary / 1.98 apex**; Reasoning+Motility **1.98 / 3.82 / 2.68 / 3.86**; Predation **0.00 / 1.07 / 2.00 / 2.05**. The hierarchy the class weights describe is what the cells actually build, and the herbivore's Predation stays exactly 0 across every run.
- **Coexistence in one shared world** (16 runs, 150 s, 3 founders per class, plants on the shipped spawn rule): herbivore **11.8 mean cells, alive at the end 11/16**; apex **1.2, 8/16**; omnivore **1.7, 5/16**; secondary **1.8, 4/16**; all four alive at once **0/16**. Grazing plus a thin apex niche is what persists; the two middle classes do not, and no setting of the two niche levers or of the plant budget changed that (details under Known gaps). This is a regression against the three-class numbers this document used to report — see the withdrawn-claim note below.
- **Why the current constants.** `0.7^def` instead of `0.6^def`: at 0.6, a bite on Defence-2 prey returned less than its 8-energy cost and no hunter niche could persist (carnivores 0.2 mean cells, 1/10 runs). Satiation (cooldown grows with the hunter's fullness): a fed predator stops striking, which gives prey time to recover. `STRIKE` and apex armour-piercing (`PIERCE.apex=0.5`): without them the apex starved in 2 of 3 measured worlds, because it has no plants and no carrion to fall back on.
- **Earlier claims are superseded.** The 14-run plant-rich gradient (herbivore 13.3 > omnivore 8.5 > carnivore 5.9), the prey-rich ordering (omnivore 7.9 > herbivore 7.6 > carnivore 3.9), and the "every class alive in a majority of 12 runs" coexistence figure were all measured before the four-class food web and on a harness whose food budget and seeding did not match the shipped spawn rule. Treat them as historical. Niche claims about this game need ≥8 repeats, and the 6-run inversion episode is the reason why.

## Speed is circumstantial

Speed is not a gene. It is innate capability multiplied by situation, because a cell that ran at its top speed all the time would be as unreadable as one that never moved.

    base = 8 + 7·Motility + 1.5·Metabolism        what the body can do
    speed = base × factor(energy) × factor(threat) × factor(food) × factor(crowd)
             clamped to 0.35…1.6 × base

| factor | condition | effect |
|---|---|---|
| energy | energy < 25 | ×0.72 — starving cells crawl |
| | energy > 70 | ×1.12 — well-fed cells sprint |
| threat | non-kin predator within 160 px | up to ×1.35, scaled by `Motility` (legs to flee with) and by how close the predator is |
| food | no plant within 100 px | ×1.12 — search harder |
| | more than 3 plants within 100 px | ×0.92 — graze without moving |
| crowd | 3–5 rivals within 120 px | ×0.92 — jostling |
| | 6+ rivals within 120 px | ×0.82 — congestion |
| | no rivals within 120 px | ×1.05 — roam |
| prey | a huntable target is locked | ×1.15 — pursuit |

Two consequences are deliberate. A cell with no `Motility` cannot flee well no matter how scared it is, so threat-reaction is scaled by the capability that expresses it. And crowding *reduces* speed, so a dense colony diffuses instead of turning into a faster swarm — density costs movement, which keeps a bloom from steamrolling its own food supply.

Measured on one fixed genome (`sense 1, motility 2, metabolism 2, defence 1`, body 25 px/s): alone and fed **29.4**, starving **21.2** (0.72×), plant-rich **25.0** (0.85×), predator 40 px away **35.6** (1.21×), five rivals **25.8** (0.88×). The inspector reads out the current figure and the active factors, e.g. `Speed: 36 px/s (body 25, fleeing, searching)`.

## Niche economics

| niche | who can do it | income | cost | what makes it fail |
|---|---|---|---|---|
| Grazing | herbivore, omnivore | `22+3·meta` per plant pellet, reach `r+3+5·tool` | `2.2·0.72^meta + 0.3·motil + 0.3·pred` /s | depleted plant supply; low Metabolism |
| Hunting | omnivore, secondary, apex | `0.9 × PREY_VALUE[prey]·0.7^armour·(1+0.15·pred)` per bite (PREY_VALUE defaults to 26), minus `PRED_COST=8` | same drain plus its bullets | armoured prey, prey regrowth between bites (cooldown `(1.5+3·fullness)×STRIKE`), and hunger: a hunter above 70 energy will not strike |
| Scavenging | omnivore, secondary | `CARRION=16` per pellet, ×`CARRION_GAIN` — **32 to a secondary**, 16 to an omnivore | nothing extra | a corpse rots after 25 s, and the supply is whatever mortality the world is producing |

Each death — starvation, toxin, parasite or bite — drops exactly one carrion pellet, so scavenging income is proportional to total mortality in the world rather than to how many kills happen near you. A pellet settles `SETTLE=2` s before it can be eaten and rots after 25 s; carrion is capped at `CARCAP` carrion pellets, counted separately from plants pellets so it can never displace the plant supply.

The carrion gate is **the class label itself**: `eatsCarrion(c)` is true for omnivore and secondary only. A herbivore does not eat carrion, does not sense it as food, and does not swim toward it — and since the herbivore archetype's Predation weight is 0, it can never become a predator that would. The first version of this rule used `sk.pred > 0` instead, and it leaked: a grazer that learned one level of Predation read as `herbivore` yet still ate carrion, because the label and the gate were two different definitions of the same idea. Derive the gate from the readout, never from a proxy the readout ignores.

Digestion of *cells* is a separate menu, also class-based: `EATS` says a secondary may eat another lineage's secondary, an omnivore may not, and only an apex may eat an apex (see the food-web table above). Scavenging and killing therefore have different menus — an apex will kill an omnivore but pass over the corpse it leaves. Predation pressure uses `canTarget(a,b)` (the menu rule without the weapon requirement); `canEatCell` adds `sk.pred>0`. Using `canEatCell` for the pressure was circular and made Predation unlearnable. Pressure also used to require `dscore(c) > -2.5`, and that term was the second half of the same lockout: Metabolism is learned first because plants are everywhere, which drags dscore to -2 or lower before any non-kin prey exists to raise the pressure signal, so the gate closed in exactly the window where hunting became possible. Measured before removing it: 3 runs of 300 s, 0–2 armed cells, 0–4 strikes, all omnivore-on-omnivore. After, with three root families: 40–126 strikes per run, `omnivore→herbivore` 1–59, `omnivore→omnivore` 5–96, and secondary/apex classes appear in most runs. `profw(c,'pred')` already returns 0 for a herbivore archetype, so the digesting test is still enforced where it belongs.

**Preference is a table, not a ban.** `PREF` ranks food per class, lower tier preferred:

- omnivore — plants 0, herbivore 1, another lineage's omnivore 2, carrion 3
- secondary — herbivore 1, omnivore 2, another lineage's secondary 3, carrion 4
- apex — herbivore 1, omnivore 2, secondary 3, another lineage's apex 4
- herbivore — no entry, so every item ties at tier 0 and distance alone decides

A plant is absent from the two predatory lists, so it falls to the bottom tier (`??9`): a secondary crops plants only when nothing it ranks above them is in reach. `tierOf(c,item)` is the single read behind all three uses — prey targeting ranks by tier then distance inside `(30+25·sense)²`, food steering picks the best tier inside `(40+35·sense)²`, and eating is two-pass: find the best reachable tier, then eat only pellets at that tier. A lower-ranked pellet beside a higher-ranked one is therefore left for later, while carrion is still eaten when it is the best thing in reach — an ordering, not a menu.

The apex is the sharpest test of the economics. It has no fallback income at all — no plants, no carrion — so its bite has to out-earn its upkeep on its own. At the shared strike cooldown it could not: an apex starved even with prey supplied. The fix was not to make prey cheap but to make the apex a specialist: `STRIKE.apex = 0.55` (it arms faster) and armour counted at half (`0.7^(def/2)` instead of `0.7^def`), because a hunter with nothing to fall back on must be able to crack a shell. With those two rules in place the apex both survives and keeps building Predation.

## The 2026-12-06 patch

A review replayed the shipped script from the real `init()` founder, which is the path the earlier harnesses never exercised — they seeded finished class genomes, so founding and learning-by-pressure went untested. Patched items: food and toxin are clamped to the field when it shrinks, carrion has its own cap, the Food tool is capped, dead cells are ignored by neighbours, Restart closes the inspector, a full hunter no longer gets the pursuit speed bonus, and Reasoning no longer needs Metabolism pressure. Lineages are now a tree and kinship is tree distance (see Lineages), which closes the old hole where a predator's daughter lineage was legal prey. Still open: learning halves a cell to about 15 energy.

The diet change was an argument, not a number. Free drift let a cell spend its whole life drifting toward or away from a class and never commit, so armed cells were rare and a secondary almost never appeared at all. The commitment rule makes the class a one-way ratchet once a cell arms: what it is, it stays. That alone did not fix the income side, so the plant table followed — `PLANT_YIELD` pays a herbivore and an omnivore in full, a secondary half, and an apex nothing, which is what makes the apex's bite its only income instead of a supplement.

`HERB_META` sits at 3, not 2, because the herbivore band is a band and not a label: at `HERB_META` 2 a grazer that learned one level of Metabolism slipped out of the herbivore class and started eating carrion. Three keeps the class stable through early learning.

Both of those are the claims; the numbers that used to sit here were one session's 16-run sample and drifted with every later change to food, toxin and preference. Run `harness/` or the mixed-world tool for the current figures instead of reading a frozen table.

### Prey-value boxes (2026-12-06)

Until now only two incomes were tunable: Plant value and Carrion. The bite payout was hard-coded as 90% of the damage formula, so a predator's income from eating an organism had no knob at all. `PREY_VALUE` adds one base per prey class, set by four number boxes in a compact `#prey` row under `#par` (**● ▲ ◆ ★**, 0–60, default 26 each, live). The defaults are deliberately the old flat base of 26, so the shipped ecology is unchanged: a bite still pays `0.9 × 26·0.7^armour·(1+0.15·pred)`, and the harness's bite assertions pass untouched. Raising a class's value pays a predator more for that prey without making the prey easier to kill — damage stays on the 26 formula, so shell thickness and the biter's Predation still shape both. Measured at 390 px wide: the row is **one line, 23 px tall, four boxes, none clipped**, so the field keeps its height. Verification: `harness/ui.js` checks the four defaults, that 26 reproduces the old gain, that raising the box raises the measured payout, that the box writes the live table, and the range clamp — **40 passed, 0 failed**.

### Organism buttons (2026-12-06)

The bottom bar now carries one button per class — **● Herb**, **▲ Omni**, **◆ Sec**, **★ Apex** — alongside the environment tools, so the player can put a chosen class into the world instead of waiting for one to evolve. The bar was shrunk to make room: buttons went from 68 px basis / 11 px padding / 12 px font to 52 px basis / 6 px padding / 11 px font with a 34 px minimum height. Measured in headless Chrome with `#bar` forced to 390 px: **11 buttons, 2 rows, button 59.7 × 34 px, bar 86 px tall, zero labels clipped**. The previous seven-button bar was 68 px basis and ~36 px tall per button.

Each spawn button arms a tool exactly like Food/Toxin/Parasite, and the next tap on the field adds one cell at that point (`spawnCell`). A spawned cell uses a fixed per-class genome (`SPAWN_GENOME`), starts at 60 energy, and founds a new root lineage (`newRoot`) so two spawned organisms are not kin and can eat each other. Spawns stop at `POP` with a toast. Verification: `harness/ui.js` covers all four classes (class label, root lineage, level budget), one-cell-per-call, the `POP` refusal, and a real arming+tap through the pointer handler; the current count is in the harness table below. The probe page was deleted after the shot.

### Class silhouettes (2026-12-06)

The four classes are now drawn as four silhouettes (circle / wedge / diamond / star), with the shell and selection halo following the body shape and the readouts carrying the same glyphs (`● ▲ ◆ ★`). Verified by rendering a disposable copy of the page with one fixed genome per class in headless Chrome at 500×900, then reading the screenshot: all four shapes render complete, none clipped. The sim harnesses are unaffected and pass (current counts are in the harness table below). The probe page was deleted after the shot.

The geometric silhouettes were replaced by biological bodies on 2026-12-25 (see **Organism rendering** below). The text readouts still use the class glyphs; the spawn buttons are plain words (Herb / Omni / Sec / Apex) because the canvas now shows real organisms rather than the glyphs.

### Organism rendering (2026-12-25)

Cells, plants, carrion and parasites are drawn as living body forms instead of circles, triangles, diamonds, stars and plain dots. A cell is a 20-point closed quadratic membrane traced from a class-shaped radial profile with two slow wobble harmonics; inside the clipped body are a lit-side cytoplasm sheen, a nucleus with a denser nucleolus, green chloroplasts (herbivores), Metabolism food vacuoles, and outside are white Sensing eyespots with pupils, red curved Predation hooks and an oral groove, an orange Tool spine, green beating flagella (Motility), and the pale-blue Defence wall. Plants are golden oval diatoms that swell and green with stored energy; carrion is a ragged seven-point blob with pale debris; parasites are purple encapsulated flagellates with pili, three trailing flagella and a feeding tube to the host; toxin zones carry bubble outlines.

Area equivalence is preserved by sizing the class profiles by eye against the old circle, and nothing in the draw path writes simulation state or touches the seeded RNG: the wobble phase comes from `lin`, `gn` and heading plus `performance.now()`, and all organelle placement derives from `lin`/`gn`/`a`. Verified: `extract.js` regenerated `harness/cellz.js` (build `batch8-2026-12-25`), conformance 180, pref 12, ui 80, golden 6/6 (all unchanged — proving no state write and no RNG shift); a disposable probe copy spawning one of each class at 430×760 was rendered in headless Chromium at 2× and inspected: all four biological bodies are distinct, complete, unclipped, and legible against the field. The probe page and screenshot stay in the profile scratch cache, not in the project.

### 2026-12-06 batch 1: correctness fixes

Nine bugs from a review, fixed with no economy or behaviour redesign (each has a regression assertion that fails on the old code, proved by reverting the fix in a scratch copy):

1. **Threat distance.** `step()` compared squared `d` against a square-rooted `threat`; it now keeps `threatD` (squared) for the comparison, and `threat` (root) for the flight factor. The nearest predator wins whatever the `cells` order.
2. **Carrion truthiness.** One predicate, `isCarrion(f) = f.v!==undefined`, replaces every `f.v` / `!f.v` test (eating, `CAN_EAT_FOOD`, `tierOf`, rot, caps, draw, counts). The Carrion box minimum is now 1.
3. **Plant value floor.** `#pPlant` min 0 → 6.
4. **Pointer handler.** Ignores `isPrimary===false` and a mouse `button!==0`.
5. **Parasite tap** obeys `PARCAP` and toasts "parasite limit reached".
6. **Food tool** adds `min(6, FOODCAP - plants)` pellets (was up to 65).
7. **`farHue()`** measures against living lineages only.
8. **`conformance.js`** exits 1 on failure, with a self-test.
9. **Inspector** requirement text comes from `reqText(c,s)`: a capability the class has weight 0 for reads `none (… cannot learn this)`; otherwise the unmet prerequisites, or `none`.

Left alone on purpose and tagged `// TODO(PRD D)` in the code: the `Math.max(c.e,30)` floor in `learn()`, the bite payout that ignores the prey's remaining energy (overkill), and the absence of any energy ceiling.

### 2026-12-06 batch 2: modularity in place (behaviour-preserving)

The batch makes balance experiments measurable; it changes no number. The proof is `harness/golden.js`: five seeded replays hash identically before and after the refactor (below).

**Seeded RNG.** `Math.random` is gone. `rnd()` is mulberry32; `R(a,b)` keeps its signature. Seed sources, in order: `setSeed(n)` (tests), `?seed=n` on the URL, otherwise `Date.now()`. With an explicit seed `init()` rewinds the stream, so Restart replays the same founders and the same world; with the clock seed Restart simply continues the stream (a fresh world each time, as before). `init()` also resets `spawnT`, which it used to leave behind: without that, a Restart was not reproducible (see findings in the batch report).

**`CFG`.** One object holds every tunable number, grouped by purpose (caps, energy, food, body, predation, ranges, cooperation, speed, learning, division, class bands, parasites, history, player taps) and the shared tables. Names that existed keep their name (`CFG.BUDGET`, `CFG.PRED_UPKEEP`, ...). The sim reads `CFG.X` where it is used, so a sweep can set a field and re-run. The player-facing boxes still own `let CARRION, CARCAP, PLANT_BASE, initFood, seedRate`, initialised from `CFG` defaults. The harness `consts` export now reads `CFG` (plus `KIN_DEPTH`, `MAX`, `POP`, `FOODCAP`). Left as literals on purpose: drawing numbers, `farHue`'s search grid, and the `6.28` angle range.

**`FEAT`.** One boolean per optional rule, all `true`: `carrionRot, deathCarrion, plantYield, carrionGain, pierce, satiation, fedNoStrike, preference, coopShare, trade, acquire, absorb, energySpeed, threatFlight, pursuitBoost, foodSpeed, crowdSpeed, toxAvoid, learnFloor, divideMutation, branching, parasites`. A flag off removes exactly that rule (`plantYield` off drops only the yield multiplier; the `PLANT_YIELD>0` hard gate stays). With every flag true the RNG is consumed in the same order, which is what the golden hashes check.

**`step()` phases.** `step(dt)` is `environment` (world), then for each live cell `perceive → strike → steer → move → eat → pressure → learnDivide`, then `parasites`, `reap`, `record` (world). The per-cell phases stay in one loop over `cells.slice()` on purpose: one cell's bite, meal or division changes what the next cell sees in the same frame, so a phase-over-all-cells order would change the numbers. A perception record `P` carries `r`, `hungry`, `prey`, `pd`, `kin`, `preyNear`, `threat`, `crowd`, `plantsNear` between phases; `P.r` and `P.hungry` are frozen at the start of the turn exactly as the old locals were. `toast()` is still called inline from the sim. State was not moved into a `world` object.

| Moved | From | To |
|---|---|---|
| Constants block (`MAX`, `POP`, `BUDGET`, ...) | module `const`s | `CFG` fields |
| Inline numbers in `step`, `divide`, `learn`, `init`, taps | literals | `CFG` fields |
| Strike / steer / move / eat | one 130-line loop body | `strike`, `steer`, `move`, `eat` |
| Meters, toxin damage | loop body | `pressure` |
| Learn, divide, flash decay | loop body | `learnDivide` |
| Parasite loop; carrion drop and cull; history sample | tail of `step` | `parasites`; `reap`; `record` |
| Learn threshold `(8+5l)/(1+.25r)` | repeated in `step` and `renderInsp` | `learnNeed(c,s)` |

**Golden hashes (seed → 16-hex state hash).** Captured before the refactor, reproduced after it:

| run | hash | match |
|---|---|---|
| seed 1 | `6b1d723c75383520` | identical |
| seed 7 | `81a218e1eadf7681` | identical |
| seed 42 | `a9c1d9deaaa42e94` | identical |
| poked 1 | `0d233c8370ba5ed5` | identical |
| poked 7 | `9061d7be34f9b0f0` | identical |

**Mutant holes closed.** Each of these now fails a conformance assertion (and the golden hashes), verified by editing a scratch copy: `BUDGET` 24, `KIN_DEPTH` 0 and 2, `PRED_UPKEEP` 3, `SETTLE` 0 and 3, carrion rot off, `PLANT_YIELD.secondary` 1, the `−2·pred` term removed, new-lineage chance 50%; and a throwing `draw()` or `renderInsp()` fails `ui.js`. The `ROOT` remap in `conformance.js` is gone: every lineage id the tests use is a real one, and a new section builds a real tree with `newLineage` (0 → 3 → 4, and 0 → 5) and checks tree distance, `isKin`, and who may bite whom. The brief named `KIN_DEPTH ≠ 2`; the shipped value, the doc and the review's mutant are all **1**, so the assertion pins 1 (which kills both 0 and 2).

### 2026-12-06 batch 3: the render leak

`diet(c)` used to ratchet `c.cls` as a side effect of being read. `ui()` and `renderInsp()` call it every frame, so a *render* could write to the simulation. Split into a pure read and a write that belongs to the sim:

- `clsOf(c)` — pure: computes where the cell sits, writes nothing.
- `ratchet(c)` — writes `c.cls = clsOf(c)`; called once per cell at the top of the step loop.
- `diet(c)` — returns `ratchet(c)` only while `stepping` is true (set for the body of `step()`, cleared in a `finally`); otherwise `clsOf(c)`. So a read during the sim behaves exactly as before, and a read during rendering cannot change the world.

Golden hashes are unchanged, which is the proof the sim-side behaviour is identical. `harness/ui.js` gained three checks: `diet()` called 20 times outside `step()` leaves `c.cls` alone; one step still ratchets, and to exactly what `diet()` then returns; and a 300-frame world walked with `draw()` + `diet()` + `ui()` between steps hashes identically to the same world run headless (the guard for a regression; it passes on both builds, because the ratchet was idempotent — the pure-read check is the one that discriminates).

Not changed here: a Spawn or Restart tap still shifted the RNG stream (`farHue` burned 72 draws per new lineage), so "same seed, different taps" was not yet reproducible. Fixed in batch 4.

### 2026-12-06 batch 4: energy accounting (PRD C) and the RNG stream

Two parts. Part B adds measurement and changes no number — the golden hashes still matched exactly after it. Part A is the one deliberate change, and it only moves which numbers the stream produces.

**Part B — every joule in and out.** All simulation energy writes go through two helpers, `gain(c, amount, src)` and `spend(c, amount, src)`. Grep the sim and you find no `c.e +=` or `c.e -=` left outside them (the `c.e/=2` division cost, the `learn()` floor refill and the cooperation share are routed too). Rendering, the inspector and the parameter boxes never write energy, and still do not.

A source or sink is a fixed string, attributed to the cell's class *at the moment of the event* (`diet(c)`), so a cell that ratchets into a class mid-run is filed under the class it had then:

| direction | vocabulary |
|---|---|
| in | `plant, carrion, prey, coop, learn, parasite` |
| out | `upkeep, strike, bite, toxin, coop, parasite, divide, death` |

`bite` is the energy a prey cell loses; the hunter's copy of that energy is `prey`. `death` is whatever a cell still held when it was reaped, so the ledger closes even when a cell dies mid-frame.

**Per-cell frame ledger.** `mk()` pre-sets `e0, _in, _out`; each turn starts with `c.e0 = c.e`; the helpers add to `_in`/`_out`. `econCheck()` (harness-only, reads no clock and costs nothing in play) returns every live cell where `|c.e - c.e0 - (c._in - c._out)| > 1e-6`. On a 600-frame world holding predators, parasites, cooperation, toxin, carrion and division it returns `[]` on every frame.

**Rolling window.** `econWindow()` returns `{sec, rate, totals}` — the 30-s window per class in `E/s` plus cumulative per-class totals since `init()`. `econReset()` clears the bins and the totals and is called from `init()`. `#econ` sits under the field, above the button bar, in the same form as `#prey`:

    ● +1.2  ▲ −0.4  ◆ −2.1  ★ —  E/s 30s

A glyph is `—` before its class has existed in the window. Layout cost measured in headless Chrome at 430×900: the row is 15 px tall, one line, `scrollWidth == clientWidth`, and the field loses exactly 15 px — under the 24 px budget.

**Part A — colour no longer consumes the stream.** `farHue(from, id)` now runs on its own `mulberry32` seeded from `from` and `id`; the 72-candidate search and its scoring are untouched, only the ±2 jitter comes from the local generator. `newRoot()` takes its base hue from the root count by the golden angle, `(rootCount * 137.508) % 360`, instead of `R(0,360)`. So a Spawn, a lineage split or a Restart no longer shifts every later random number, and "same seed, same taps" reproduces.

Two new conformance blocks pin this: ten `R()` values after reset + three lineages + two roots must equal the ten from the untouched stream; and *hue is cosmetic* — run 150 steps, hash the world, overwrite every `lins[i].hue` with a fixed synthetic value, hash again (identical), then run 150 more steps and compare against an untouched world (identical trajectory). That second pair is what licenses the recapture: hue can move the picture and nothing else.

**Golden hashes were recaptured, and only because of Part A.** After Part B all five hashes still matched the batch-2 values. After Part A every one moved — the stream is no longer consumed by colour, so every later draw differs, and with it the whole ecology. `node harness/golden.js --capture` rewrote `harness/golden.json`; the Restart-replay check passes on the new file unchanged.

| run | batch 2/3 hash | batch 4 hash | cells, events |
|---|---|---|---|
| seed 1 | `6b1d723c75383520` | `c59ed1afd433e371` | 10, 279 |
| seed 7 | `81a218e1eadf7681` | `9148b45a4c71a6fa` | 12, 320 |
| seed 42 | `a9c1d9deaaa42e94` | `cc6b78937dc4f2df` | 8, 330 |
| poked 1 | `0d233c8370ba5ed5` | `4118a63ff7d231c3` | 28, 375 |
| poked 7 | `9061d7be34f9b0f0` | `5dd21c376ee67535` | 10, 222 |

The detector was proved to bite on a scratch copy of the HTML: one `c.e += 5` appended to `move()` makes `econCheck()` report all three founders with a residual of exactly 5.0.

### 2026-12-06 batch 5: one parameter table, start composition, profiles (PRD B)

Three parts, no number tuned. The golden hashes are unchanged (below), which is the proof that the defaults reproduce the old literals and that no RNG draw was added or removed.

**1. One parameter table.** The nine box parameters used to be wired one at a time, each with its own range literals and its own `oninput`/`onchange`. They are now one table:

    // PARAMS: input id -> {path in CFG/state, min, max, integer}
    pSeed   -> seed      0..300  int     (CFG.SEED_PER_MIN)
    pCarrion-> carrion   1..99   int     (CFG.CARRION)
    pCarcap -> carcap    0..80   int     (CFG.CARCAP)
    pIfood  -> ifood     0..80   int     (START.food)
    pPlant  -> plant     6..60   int     (CFG.PLANT_BASE)
    pPrey*  -> preyHerb|preyOmni|preySec|preyApex  0..60 int  (PREY_VALUE)

`pSpeed` is a run control (it scales `dt`), not a parameter, so it stays on the old `bindParam` and out of the table. The state lives in `PRM`, a six-part object whose `ifood` and four `prey*` keys are accessors into `START.food` and `PREY_VALUE` respectively, so the profile schema can name them without a second copy of the number. `clampParam` is the single range rule; `readParams(final, id)` reads one box (clamping, and on `final` restoring the last valid text when the field is blank or non-numeric), `writeParams()` writes all nine back, and `bindParams()` attaches the handlers. Findings:

1. **`P` was the wrong name for the state.** The perception record passed through `strike`/`steer`/`move`/`eat`/`pressure` is already `P`; the first cut shadowed it. The state object is `PRM`.
2. **A blank field must not become `NaN`.** `+''`, `+'.'` and `+'x'` are all falsy-or-`NaN`, and the old handlers differed on this. Every entry now clamps through one function that returns the previous value for anything non-finite, and on `change`/`blur` the box is rewritten with that value so the player sees what was kept.
3. **The clamp is the schema.** Because each entry carries min/max/integer, `applyProfile` validates through the same table it writes through — a profile cannot import a value the box would have refused.

**2. Start composition.** `CFG.FOUNDER_BIAS` (a fixed `[−.35, 0, .35]`) is gone. `START` (`{n:3, spread:.35, food:20}`) holds the founding composition, and `init()` builds the founders from it: `n` roots evenly spaced by `(i−(n−1)/2)·CFG.FOUNDER_GAP`, lean `spread·(2i/(n−1)−1)` (and `0` when `n<2`), hue from `CFG.FOUNDER_HUE[i]` or the golden angle past the table. For the defaults this is bit-identical to the old literals — the same three roots at the same three lean values — which the goldens confirm. The start-food count reads `START.food` through `PRM.ifood`, so the box and the profile cannot disagree.

**3. Profiles.** Four slots in an array, in memory only:

```js
{v:1, slot:1..4, seed:null|int,
 params:{seed, carrion, carcap, ifood, plant, preyHerb, preyOmni, preySec, preyApex},
 start:{n, spread, food}}
```

- `captureProfile(slot)` reads the nine `PRM` values plus `START` and the current fixed seed (`null` when the world is on the clock seed).
- `canonProfile(o)` is the one validation funnel: unknown keys are dropped, a missing or unusable key takes its default (`CFG.X` for the parameters, `START_DEF` for the composition), every number is clamped through `PARAMS`, and the key order is fixed. `profileJSON` is `JSON.stringify(canonProfile(p))`, so it round-trips byte-identically; `profileFromJSON` returns `null` for anything whose `v !== 1`, including non-objects.
- `applyProfile(p)` canonicalises, writes the parameters, makes `start.food` authoritative for the founding count, sets or clears the fixed seed, clears drought and the tree overlay, and calls `init()`. `init()` already rebuilds cells, plants, carrion, toxin, parasites, lineages, selection, generation, the lineage cache, the history and the econ bins; the two things it deliberately leaves alone on a plain Restart (drought, the tree) are cleared here.

**Determinism, proved in `harness/ui.js`.** A hash wide enough to notice a founding difference (positions, energy, genes, lineage ids and class lengths for every cell; plants; parasites; lineage count; generation) over 200 steps of 0.05 s:

| run | hash |
|---|---|
| profile A applied, 200 steps | `86ea1632` |
| profile A applied again, 200 steps | `86ea1632` (identical) |
| profile B (seed 4, same parameters), 200 steps | `e0ff958b` (differs) |

The leftover check is separate and blunt: a carrion pellet, a parasite, a selection, a drought flag and a phantom lineage are injected after a world is running, then the profile is re-applied — and the field holds no carrion, no parasites, no selection, three lineages, generation 1 and no drought. Findings:

4. **`init()` alone is not enough.** A plain Restart keeps drought and the open tree on purpose (they are view/world toggles the player set). A profile load is a different world, so `applyProfile` clears both; without that, a loaded profile would inherit the previous run's drought.
5. **Byte-identical round-trip needs a canonical key order.** `JSON.stringify` preserves insertion order, so `canonProfile` builds `params` by iterating `PROF_KEYS` and never spreads the input. A round-trip through a re-parse is then string-equal, which is what the harness asserts.
6. **`v !== 1` returns `null`, not a migrated object.** There is nothing to migrate yet; guessing at a v:2 shape would be inventing the schema.

**4. The row.** `#prof` sits directly above `#econ`, is `flex:none`, one line, 10 px type with 20 px controls and a 4 px top pad. Measured in headless Chrome with the page's layout width forced to 430 px (Chrome's headless minimum window is 500 px wide, so the measurement forces `body{max-width:430px}` and re-fires `resize`): the row is **24.0 px** tall and the field (canvas) measures 501 px with the row and 477 px without it — a cost of exactly **24 px**, the budget. Light and dark were both screenshotted at that width: the row reads as one line in both, and the controls use the same `--pan` fill and 20 px height as `#dr`/`#tr`/`#rs`.

**No persistence, by design.** Profiles do not survive a reload: there is no `localStorage`, no `indexedDB` and no cookie — both the saved parameters and the slot names live in memory only. (Batch 20 added the in-page name dialog as the one text input on the page; see the batch-20 section.) That is a deliberate scope cut for this batch (the brief asks for it), not an oversight: a stored profile is a stored schema, and the schema is still moving.

**Under-specified in the brief, decided here.** (a) For `n ≠ 3` the founder lean rule and the hue rule had no specification; the even-spacing formula above is `init()`'s existing geometry generalized, and hues past `FOUNDER_HUE` use the golden angle, matching `newRoot`. (b) `start.n` had no stated bound; it is clamped to 1..16. (c) `start.spread` had no stated bound; it is clamped to 0..1, the range of the innate-lean scale. (d) `seed:null` means "continue on the clock seed", so loading such a profile does **not** reproduce a world — Restart under it will not replay; the schema's `null` is honest about that.


### 2026-12-15 batch 6: world ledger (golden-neutral) and the day/night cycle

**1. World ledger.** The per-cell ledger (PRD C) books every cell's gains and spends but cannot say whether the world as a whole creates energy; the world ledger is a second instrument beside it. State: `WLD` with `sun`, `mint`, `sink`, `xfer` account maps, `worldStock()` = Σcells.e + Σpars.e + Σcarrion.v (plants store no energy; their value is minted at eat time), `worldReset()` from `init()`, `worldWindow()` → `{stock,start,delta,sun,mint,sink,xfer,minted,destroyed,residual}`, and `worldInject(e)` for fixture-created bodies. Closure: `stock(end) − stock(start) == sun + minted − destroyed`; `xfer` (divide, coop, parasiteDrain) is tracked but excluded from the identity. Accounts: mint `learnFloor`, `carrionSpawn`, `preyPayout`, `carrionDigest`, `deathDebt`, `spawn`, `parasiteSplit`; sink `upkeep`, `strike`, `bite`, `toxin`, `parasiteUpkeep`, `parasiteLoss`, `rot`, `parasiteSplit` (sign decides which side split lands on; normally a sink). Every `econMove` also calls `wldCell`, so per-cell and world views cannot drift. The change touches no `c.e` arithmetic: goldens stayed 6/6. Findings:

- **A real leak surfaced:** dead parasites with negative energy were dropped silently by `pars.filter(p=>p.e>0)`, leaving residual 0.03–0.07 E/run in the played scenario. They are now booked as `wldIn('deathDebt', −p.e)` before the filter.
- **Balance sheet** (`harness/world.js`, 24 seeds × 150 s): plain — sun 2769.5; mint 6621.6 (learnFloor 1895.7, carrionSpawn 2122.7, preyPayout 1706.9, carrionDigest 342.7, deathDebt 553.6); sink 9234.1 (upkeep 6542.5, bite 1896.6, strike 729.7, rot 65.3); xfer divide 3340.4, coop 1419.1; stock 180 → 337. Played — sun 2024.5; spawn 282.0, toxin 64.8, parasiteUpkeep 208.7, parasiteLoss 51.6, parasiteDrain 257.9. Closure residual ≤ 5.85e-9 (plain), 4.34e-9 (played).
- **Fable's "about half of inflow is corpse + learn-floor" is confirmed at 43%** (4018.4 of 9391.6 creation E/run): the qualitative claim holds, the figure slightly overstates.

**2. Day/night.** The sun is the original mint, so the sun now cycles. `CFG.DAY_LEN:60` (full day in simulated seconds), `CFG.DAY_LIGHT:.5` (fraction the sun is up), `FEAT.dayNight:true` (flag off = old continuous sun). `dayT` advances in `environment(dt)` and resets in `init()`. `isDay()` is `dayT < DAY_LEN·DAY_LIGHT`; seeding happens only in daylight exactly as if `PRM.seed` were the daily mean — the daylight interval is `60·DAY_LIGHT/PRM.seed`, so the daily plant budget is unchanged and the Seeding box keeps its meaning. `spawnT` ticks only in daylight (no catch-up burst at dawn). `drought` still stops seeding outright. The data panel appends `☀ day` / `☾ dark`. Measured on 24 seeds × 150 s: **no extinction in any variant**; mean-held keeps sun ≈ baseline (2707 vs 2770) while the shape changes (plants standing at end 11.1 vs 4.6); the "day-rate" reading halves income (1754) and shrinks the population (15.4 vs 21.0). Over 300 s: 60 s day 0/24 extinct, mean 14.3 vs 14.6 baseline; 40 s day is closest to baseline (14.6); 120 s day (60 s dark) kills 15/24. Closure residual ≤ 7.6e-9 in every variant. This is a deliberate behaviour change, so goldens were recaptured with `node harness/golden.js --capture`:

| run | before | after |
|---|---|---|
| seed 1 | `c59ed1afd433e371` | `bfb45bb629e8c18e` |
| seed 7 | `9148b45a4c71a6fa` | `f1b1d69ba7424cae` |
| seed 42 | `cc6b78937dc4f2df` | `093fb5af7b216f7a` |
| poked-1 | `4118a63ff7d231c3` | `d371334a0a30f2f0` |
| poked-7 | `5dd21c376ee67535` | `0e7596244586af28` |

The `poked-1` fixture dies out by 300 s under the cycle (28 cells before, 0 after); plain worlds show no extinction over 24 × 300 s. Conformance gained 5 day/night checks (7e) — daylight spawning, none at night, one-day count, dawn resumption, and the `FEAT.dayNight=false` escape — plus the 14 world-ledger checks (7d).

### 2026-12-15 batch 7: plants grow by accumulating sunlight

A plant is no longer a bare pellet whose value is minted at eat time; it is `{x, y, e}` and `e` is the sunlight it has captured. `FEAT.plantGrowth` (all `true`) selects the model; off keeps the batch-6 mint-at-eat rules (and `plantE(f)` reads a bare pellet as mature). `CFG.PLANT_SEED:4` (energy a seed starts with), `CFG.PLANT_GROW:2` (seconds of daylight from seed to mature). `growPlants(dt)` runs in `environment()` only in daylight: each plant gains `(PRM.plant − PLANT_SEED)/PLANT_GROW` E per second up to the live "Plant value" cap (`PRM.plant`, default 22), and every joule is booked as `WLD.sun` at the moment it is captured. Seeding now drops a seed (`newPlant(x,y,false)`); `init()`'s start food and the player's Food tool drop mature plants (`newPlant(x,y,true)`), the player's injection counted as sun income. Eating computes the old demand `max(PLANT_MIN, 22 + 3·meta − 2·pred)` but the plant can only pay what it holds: `val = min(plantE, demand) × PLANT_YIELD[class]`; the part the eater cannot extract is the new sink `plantLoss`, and the meal itself is now the xfer `plantEat` (not `sun`). `worldStock()` includes plant `e`, so the closure identity still holds. On canvas a plant's radius (`1.3 + 1.9√k`) and alpha (`0.45 + 0.55k`) scale with `k = e/PRM.plant`, so growth is visible.

**Calibration.** The first values tried (seed 2 E, 15 s to mature) starved the field: sun 1038 E/run, 5.5 cells at 150 s, and 3/24 extinctions by 300 s — once plants pay only what they captured, grazing on young sprouts removes most of the income. A sweep over grow 1.5–12 s × seed 3–8 E (24 seeds, 300 s) left `grow 2 / seed 4` as the only setting with 0/24 extinctions and a population near batch 6. At 24 seeds × 300 s: 0/24 extinctions, end cells 4.9 (batch 6: 5.7), cells at 150 s 10.8 (12.1). Plain `world.js` (24 × 150): sun 1873.1 E/run (batch 6: 2769.5, but that figure counted the 20 initial plants' 440 E as sun when eaten; the rest of the gap is sprouts eaten below maturity), plantLoss 145.8, plantEat 1957.8; played: sun 1398.5, plantLoss 160.7, plantEat 1452.6. Closure residual ≤ 2.80e-9 in both. `harness/world.js` gained the `plantLoss` sink and `plantEat` xfer.

Deliberate behaviour change; goldens recaptured with `node harness/golden.js --capture`:

| run | before | after |
|---|---|---|
| seed 1 | `bfb45bb629e8c18e` | `7a650dea70181fc3` |
| seed 7 | `f1b1d69ba7424cae` | `2de799fda0b85865` |
| seed 42 | `093fb5af7b216f7a` | `aea8bcf2f8db1e25` |
| poked-1 | `d371334a0a30f2f0` | `734e8b9b75103d19` |
| poked-7 | `0e7596244586af28` | `7c9884e4cba6d7dd` |

Conformance (180 passed, 0 failed) rewrote four stale expectations — `food meta=` now caps at the mature plant's 22, the omnivore meal is 22, and the outside-income fixture seeds a plant so sunlight exists — and added 15 plant-growth checks (7f): seed rate per daylight second, sun credited at growth, maturity cap, no capture when mature, overnight storage, no growth or income in the dark, meal paid from the stored store, closure across growth and meals, and the `plantEat` transfer account.

### 2026-12-25 batch 9: genes code for organs, organs carry traits and capabilities

A cell no longer *learns abilities by pressure* and no longer has its body shape assigned by class. It is born from an inherited **genome**, and the genome's loci are **organ genes**: copies of a gene build that organ, and the assembled organs are what grant both the capability levels and the visible body traits. `FEAT.genome` (true) selects the model; off restores the batch-8 learning-and-archetype rules exactly (proved by flipping the flag in a scratch copy of the extracted script and getting the batch-8 golden hashes back, five for five).

- **Genome shape.** `g.cap[cap]` — organ-gene copies per capability (0…`MAX`); `g.m` — four free morphology loci `size, shape, tint, frill` (0…3); `g.brain` — the brain weights (batch 10). `MORPH_GENES = ['size','shape','tint','frill']`.
- **Organs.** `ORGAN_NAME` names the organ each capability locus builds: motility → flagella, sense → eyespots, meta → food vacuoles, def → shell plates, pred → mouth hooks, coop → adhesion pili, reason → **brain**, tool → probing spine. `organCaps(organs)` is the single table from assembled organs to capability levels (`min(MAX, g.cap[s])`), and `express(g)` is the one reader returning `{organs, sk, tr, brain}`. Nothing else reads the encoding.
- **Body traits from genes.** `tr = {sizeF, elong, lobe, tint}` from `g.m`: `sizeF = 0.80 + 0.12·size` scales body radius, `elong = shape/3` and `lobe = frill/3` drive the membrane outline (`orgLocal`), and `tint` shifts the lineage hue by `tint·12°`. The renderer reads `traitsOf(c)` (expressed traits, falling back to `legacyTraits(cls)` when the flag is off) and draws organs from `c.organs`: a beating flagellum per Motility copy, orange Tool spine, knobbed adhesion pili, rim cilia for frill, food vacuoles per Metabolism, eyespots, hooks, shell wall, and the brain for Reasoning.
- **Inheritance.** `cloneGenome` copies; `inherit(parent, rng)` copies and rolls one mutation at `CFG.MUT_P` over `CAPS + MORPH_GENES + ['brain']`, and a lost prerequisite cascades to zero on the dependent loci so every expressed genome stays a valid adult. `founderGenome(bias, rng)` builds a starting genome of 4–6 capability levels plus four free morphology loci, capability choice weighted by the lean.
- **Learning is inert.** With `FEAT.genome` on, `can()` drops the archetype weight gate (`profw`), `pressure()` leaves the learning meters at 0, and the `learnFloor` mint never fires (`world.js` reports `mint learnFloor 0.0`). The old learning path is still there behind `FEAT.genome:false`.
- **Readouts.** The inspector shows `Organs: …`, `Body genes: size/shape/frill/pigment n/4`, and each capability row as `<organ> ×level` (with the requirement text when the count is 0); the tree caption says "organ gene copies".
- **Golden hashes (populated learning → organ genome), recaptured deliberately:**

| run | batch 8 | batch 9 |
|---|---|---|
| seed 1 | `7a650dea70181fc3` | `0c8df25a0cc5bcf7` |
| seed 7 | `2de799fda0b85865` | `81a619be4990cf23` |
| seed 42 | `aea8bcf2f8db1e25` | `f88bb2a17c6cfc07` |
| poked-1 | `734e8b9b75103d19` | `e0c194c940728ee2` |
| poked-7 | `7c9884e4cba6d7dd` | `c5e2e030bb78be7b` |

Conformance: 180 passed / 0 failed. It gated the archetype-weighted toxin-meter and learning-threshold tests behind `!FEAT.genome`, replaced them with a genome-mode assertion that toxin leaves the learning meters at 0, dropped `learnFloor` from the required mint accounts, and added a 9-assertion genome block (organ copies express levels, cells carry inherited genomes, morph genes change size/elongation/frill/pigment, inheritance copies without mutation, mutation changes a gene, founders are born with organs and body genes). `world.js` closes at 1.47e-9 (plain) and 9.35e-10 (played). A disposable probe page holding one organism per class plus a hand-built 8-organ genome rendered in headless Chromium at 430×760 @2×; vision inspection confirmed five distinct organisms with flagella, eyespots, hooks, vacuoles, shell, tool spine and pili, none clipped.

### 2026-12-25 batch 10: a brain for Reasoning (a heritable neural network)

Reasoning is now a **brain**: a small feed-forward neural net whose synaptic weights are part of the genome, so brains are inherited, mutated, and expressed like any other organ gene.

- **Neurons scale with the Reasoning organ.** `brainH(reason) = 2·reason` → 2, 4, 6, 8 neurons for Reasoning 0–3; `ORGAN_NAME.reason` is `'brain'`.
- **Weights are genes.** `baseBrain()` is the instinctive weight vector; `makeGenome` stores it, `cloneGenome` slices it, `express(g)` returns `brain: {h: brainH(organs.reason), w: g.brain}`, `inherit` adds `'brain'` to its mutation locus list (one weight moved by `(rng()·2−1)·CFG.BRAIN_MUT`, clamped to ±4), and `founderGenome` jitters the base brain (`jitterBrain(g.brain, rng, 5, .18)`) so founders start near instinct with heritable variation.
- **It steers the body.** `brainEval` feeds the cell's percepts to the net and the output modulates heading through `CFG.BRAIN_DRIVE` (0.45), on top of the existing steering. `FEAT.brain` (true) gates it. The draw path renders the Reasoning organ as a bilobed purple brain with neural nodes.
- **New constants:** `CFG.BRAIN_DRIVE: .45`, `CFG.BRAIN_MUT: .22`.
- **Conformance gained a 7-assertion brain block** (187 passed / 0 failed): neuron counts `[2,4,6,8]`, a cell with Reasoning 2 expressing a 4-neuron brain, an instinctive brain steering toward food, a two-neuron nerve net also steering toward food, a brain mutation altering a weight, the daughter keeping the neuron count, and the mutated brain computing a different steering output. The mixed-fixture carrion pellet was changed from `t:1` to `t:0` so the `carrionDigest` mint account is exercised again.
- **The legacy no-op-swap proof no longer holds:** with `FEAT.genome:false` the brain still changes steering, so the batch-8 hashes are not reproduced (5 mismatches). The legacy path is a fallback, not a frozen snapshot.
- **Golden hashes, recaptured deliberately:**

| run | batch 9 | batch 10 |
|---|---|---|
| seed 1 | `0c8df25a0cc5bcf7` | `119238a4ab612d2e` |
| seed 7 | `81a619be4990cf23` | `a4d2bde3522aa473` |
| seed 42 | `f88bb2a17c6cfc07` | `d67ede1eaa323489` |
| poked-1 | `e0c194c940728ee2` | `2f81582d256c858f` |
| poked-7 | `c5e2e030bb78be7b` | `7d6a06658879c27b` |

`world.js` closes at 8.16e-10 with `mint learnFloor 0.0`. Visual check: the probe render shows the selected cell's bilobed purple brain with neural nodes.

### 2026-12-25 batch 11: inspector overlays the field

The inspector panel no longer takes layout height: it is an absolute overlay at the bottom of `#wrap` (`left/right:8px; bottom:8px; max-height:38vh; overflow:auto; z-index:2`), translucent, with the tree modal above it (`z-index:3`). Opening it leaves the canvas height unchanged — measured in headless Chromium at 430×900: field **497.0 px before → 497.0 px after**, inspector 357.5 px tall anchored inside the field (wrap 42→539, inspector bottom 531). Readable over the dark field, scrolls when content exceeds 38vh. Pure CSS/DOM move (the markup moved inside `#wrap`), so no simulation change: suites conformance 187 / pref 12 / ui 80 / golden 6/6 all green with no golden recapture. The `ResizeObserver` on `#wrap` stays — it still guards any genuine field resize — and its comment was corrected.

### 2026-12-25 batch 12: collapsible dashboard overlay (restyle)

The data panel and parameter stack became a single **dashboard overlay**, collapsed by default, restyled as dark glass and opened/closed without touching the field's height.

- **Markup:** `#data`, `#par`, `#prey`, `#prof`, `#econ` moved inside `#wrap` inside `<div id="dash">` with a sticky header (`Dashboard` + `#dashX`). A floating pill `#dashBtn` ("Dashboard", top-right of the field) opens it; `#dash.open` is `display:block`. `#bar` stays below the field. All element ids unchanged; `#prof` still precedes `#econ`.
- **Style:** translucent dark glass (`rgba(5,28,27,.94)`, blur, shadow, 14 px radius) matching the inspector, `max-height:70vh`, own scroll, `z-index:2` (tree modal `z-index:3`). Inside: data card (`#info`, `#skills`, 68 px lineage chart, legend), auto-fit parameter grid (118 px min columns), prey-value chips, Profile row, E/s telemetry row, each with dark-appropriate input styling. The base `#data`/`#par`/`#prey`/`#prof`/`#econ` CSS rules are kept (overridden by `#dash …` selectors) so the harness regex checks on `#econ`/`#prof` still match.
- **Behaviour:** `setDash(v)` toggles the class, hides/shows `#dashBtn`, sets `aria-expanded`/`aria-hidden`, and calls `drawChart()` on open. Pure DOM: no sim state, no RNG.
- **Measured (headless Chromium, 430×900):** collapsed field **685.0 px**; open field **685.0 → 685.0 px**, dashboard 363.5 px tall, bottom 727 = wrap bottom. Vision check of both screenshots: collapsed = large field + pill + tool bar; open = polished, readable, nothing clipped.
- **Suites:** conformance 187 / pref 12 / ui 80 / golden 6/6 — no golden recapture (UI-only change).

## Checks

The numbers above are verified against the code with headless Node harnesses (sandboxed `document`/canvas, no browser), replaying the script extracted from the shipped HTML file. Current counts on the four-class build:

| harness | assertions | what it covers |
|---|---|---|
| `harness/conformance.js` | 187 | constants, prerequisites, level budget, toxicity rates, the four class profiles, the food web, the bite formula, class armour-piercing, carrion value by class, the class ratchet, daughter inheritance, the strike-cooldown multipliers, and a doc/code check that parses the `PREF` bullets above and compares them to the live table, and the batch-1 regressions for threat distance, `v:0` carrion, `farHue` after 400 dead lineages and the exit-code self-test, then the batch-2 mutant killers (BUDGET, tree-distance KIN_DEPTH on a real lineage tree, PRED_UPKEEP, SETTLE, carrion rot, PLANT_YIELD.secondary, the `−2·pred` plant term, the 6% new-lineage chance, seeded-RNG replay), and the batch-4 checks: ledger closure over 600 frames, every source and sink exercised, cumulative plant intake, the 30-s window and per-class rate, `econReset`, an injected `+5` caught with the ledger closed again after it, stream invariance under three lineages and two roots, and hue-is-cosmetic, then the batch-6 checks: 14 world-ledger checks (7d) and 5 day/night checks (7e) |
| `harness/world.js` | 24 × 2 runs | the balance sheet: seed/seconds sweep in plain and played scenarios, per-account mint/sink/transfer means, closure to 1e-6 on every run |
| `harness/pref.js` | 12 | the three preference orderings and the herbivore's absent one, then the behaviour each implies: which pellet is eaten when two are in reach, and which target a hunter steers at (tier first, distance second) |
| `harness/ui.js` | 90 | Start-food seeding count, the live Seeding rate (120/min vs 5/min), the one-sample-per-simulated-second history, Restart clearing it, the data panel / legend / chart render path, the four organism spawn buttons (class, new root lineage, level budget, one cell per call, `POP` refusal, armed tap position), and the four prey-value boxes (defaults, 26 reproduces the old bite gain, raising one raises the measured payout, the apex box pricing an apex-on-apex bite, live table write, range clamp), plus the batch-1 regressions: Carrion/Plant box floors read from the real markup, pointer filter, parasite and food caps, inspector requirement text, plus a render smoke: `draw()`, `drawSel()`, `renderInsp()` (live and dead selection) and `ui()` run once over a world holding all four classes, a parasite, carrion and toxin, so a throwing render fails the suite, and the batch-3 render leak: `diet()` read 20 times outside `step()` writes nothing, one step still ratchets, a 300-frame world with `draw()`/`ui()` between steps hashes the same as headless, and the batch-4 `#econ` row: the text matches the per-class rate format, an absent class reads `—`, and the CSS is `flex:none`/`nowrap`; and the batch-5 block: the table clamps `9999` down to 300 and `-5` up to 1 and the box settles to the clamped text, a blank box keeps (and restores) the last valid value, `PARAMS` holds exactly the nine keys and no `pSpeed`, `captureProfile` records parameters plus start composition, a profile round-trips through JSON byte-identically, `v:2` is rejected with `null`, `applyProfile` ignores unknown keys and defaults the missing ones, the same profile applied twice hashes identically over 200 steps while a different seed differs, a re-apply clears injected carrion/parasites/selection/drought/lineage leftovers, `#prof` is a `flex:none`/`nowrap` row above `#econ` with four slots and two buttons, and the page contains no `localStorage`/`alert`/`prompt`/`confirm`; plus the batch-20 block: New opens the name dialog on the next empty slot with a `Slot N` default, Cancel leaves everything untouched, Create names and selects the slot and resets the world to defaults, Save/Load use the slot's name in their toasts, a later New leaves saved named slots intact, and a blank name falls back to `Slot N` |
| `harness/golden.js` | 6 | seeded 300-simulated-second replays from the real `init()` founders, reduced to a state hash and compared with `harness/golden.json`: seeds 1, 7, 42, two "poked" runs (toxin, parasites, spawned predators, drought and a seeding change at fixed times), and a Restart-replay check. This is the proof that a refactor changed no number; recaptured 2026-12-15 for the day/night change, 2026-12-25 for the organ genome and the brain |
| `cellz_probe_foodweb.js` | 27 | the 16-pair bite matrix (who may bite whom, kin never bitten), the real-eat test behind each menu gate (does the pellet actually disappear?), carrion left by every death in all four classes, and capability build grown alone (session scratch) |
| `cellz_probe_mixed.js` | — | all four classes in one world, 150 s, argv sets runs / seconds / founders (session scratch) |
| `cellz_sweep_niche.js` | — | the coexistence sweep: secondary armour-piercing × carrion bonus, 10 runs per setting, scored by niches alive at the end (session scratch) |
| `cellz_sweep_income.js` | — | the same measure against the world's plant budget instead of a bite constant (session scratch) |
| `cellz_diag_mixed.js` | — | death causes per class in a shared world (session scratch) |
| `cellz_measure_mixed.js` | — | seeded 16 × 300 s replay from the real `init()` founder: armed runs, secondary/apex appearances, end mix, Predation levels learned (session scratch) |

The four `harness/` suites live in the project and are the ones to re-run after an edit. Run
them from the project root, after regenerating the extracted script from the current HTML:

    node harness/extract.js
    node harness/conformance.js && node harness/pref.js && node harness/ui.js && node harness/golden.js

279 assertions in total (187 + 12 + 80), plus 6 golden checks. `golden.js --capture` rewrites `golden.json`; do that only for a deliberate behaviour change, never to make a refactor pass. All three suites now exit nonzero on a failed assertion (`process.exit(fail?1:0)`); `conformance.js` carries a self-test for that convention, described in `harness/README.md`. The README says these are measurement tools, not a
contract. The `cellz_*` rows are tuning and diagnostic tools kept in the session scratch dir:
they measured a parameter space or one session's sample rather than the shipped behaviour, so
they are listed but not carried into the project.

These supersede `cellz_probe_carrion.js` (5), `cellz_probe_speed.js`, `cellz_probe_ecology.js` and `cellz_sweep_predation.js`, which were written for the three-class model and are now stale.

Verifying the panel visually takes one wrinkle: headless Chrome under `--virtual-time-budget` barely pumps `requestAnimationFrame` (2 frames in 20 s), so a screenshot of the live page shows an empty chart even though the code is correct. Inject a temporary copy of the page that calls `step()` in a loop and then `drawChart()`, shoot that, then delete the copy.

The simulation now draws from a seeded generator (see **Seeded RNG** below), but a default page load seeds from the clock, so single live runs still vary widely — compare builds over ≥12 seeds, not one. The older `cellz_*` scratch tools predate the seed and are noisy by construction. Probe hosts are placed at energy 60: above the 40 hunger threshold and below the 85 division threshold, so the measured cell never divides mid-measurement and the drain cannot silently land on a daughter.

Measurement windows also clear `food` before every step. The world spawns a plant on the Seeding schedule (default one per 1.5 s), and over a 3 s drain window one could land in reach and add 22 energy — which reads as a *negative* drain and looked like a flaky assertion for several sessions. It was not noise; it was a pellet the harness let in. Every drain number in this document now comes from windows that hold the plant supply at zero.

## Known gaps and ideas

- No minimum energy, cooldown, or energy cost for division. A starving cell that learns can split into two weak cells.
- Parasites are one-way: the player cannot remove or recall them, and a host has no counter except Defense and not dying. Defense does work — one level cuts the drain in half — but there is no active defense or ejection.
- **The four-class web does not coexist — grazing plus a thin apex niche is what actually persists.** 16 shared-world runs, 150 s, 3 founders per class, plants on the shipped spawn rule: niches alive at the end **1.75 of 4**; herbivore alive 11/16 (11.8 mean cells), apex 8/16 (1.2), omnivore 5/16 (1.7), secondary 4/16 (1.8). All four alive in the same world at the end: **0/16**. Empty worlds (everything dead): 2/16. The ratchet makes a *class* permanent but says nothing about a *niche* being survivable.
- **Both niche levers are implemented, and neither bought coexistence.** `PIERCE.secondary=0.85` and `CARRION_GAIN.secondary=2` (carrion pays a secondary 32, an omnivore 16). Measured against the same harness with both off: niches 1.75 vs **1.94**, all four 0/16 vs **0/16**, collapses 2/16 vs 2/16. The one effect large enough to trust is the secondary's own carrying capacity: mean end cells **1.8 vs 0.6** (3×), peak 10 both. So the levers make the secondary viable *when it exists* — its bite now out-earns its upkeep and a corpse is worth a plant — but they do not make it persist.
- **Neither the bite constants nor the plant budget decides coexistence on their own.** Same measure at four plant budgets: shipped 1.5 s/30 → **1.63** niches; 1.1 s/30 → 1.50; 0.8 s/40 → 1.69; 0.5 s/60 → **2.31** with 0 collapses and the apex alive 13/16 — but all four still 0/16 and secondary 2/16. Quadrupling world income raises everyone's floor and still cannot hold the middle classes.
- **The likely reason is structural: the secondary is strictly dominated as a hunter.** An apex strikes on a 0.55× cooldown against the secondary's 0.8×, pierces more armour, moves at full Motility weight, and is allowed to eat the secondary. The secondary can only out-compete the apex on a food source the apex cannot touch — carrion — and carrion supply is proportional to mortality, so in a healthy world there is nothing to scavenge and in a crash there is too much competition for it. Making the niche persist needs a real asymmetry (refuge space, a carrion supply independent of deaths, or upkeep low enough that a scavenger can idle), not another constant.
- **Every mixed-world number in this document is noisy by construction.** Until batch 2 `init()` and each cell's innate `bias` drew from unseeded `Math.random`, so two harness runs with the same plant seed were not the same world; with `setSeed(n)` they now are, and differences can be measured across fixed seeds. Differences under ~0.4 niches (about 7 runs' worth) are not resolvable at 16 runs per arm.
- **What the secondary's arithmetic used to be.** Before the levers, a Defence-3 herbivore took `26·0.7³·(1+0.15·pred) ≈ 11.6` from a Predation-2 secondary, of which 90% returned ≈ 10.5 energy for an 8-energy strike at a 0.8-multiplier cooldown — about 1.4 energy/s against upkeep of roughly 2/s, with no armour-piercing and carrion only when something else died. At `PIERCE.secondary=0.85` the same bite cuts ≈ 15.0 and a corpse is worth 32, so the income side is solved; the survival side is not, for the dominance reason above.
- **Why the omnivore fails.** It is a worse grazer than the herbivore (Metabolism weight 0.50 against 1.00) in a world where plants are the scarce resource, and it now also eats other-lineage omnivores, which adds pressure without adding income. It peaks around 8 cells and then loses the plant race.
- **The earlier three-class coexistence claim is withdrawn.** It came from runs whose food budget and seeding were not matched to the shipped spawn rule; the harness now replays `one plant per 1.5 s, cap 30` exactly. An over-stocked world (32 founders) starves every class to extinction and measures nothing.
- **World income is small, and now player-set.** At the default Seeding (40/min = one plant per 1.5 s, ≈15 energy/s) the whole ecology is capped by it: the carried population in a mixed world is a few dozen cells, and a 70-cell `POP` is only reachable in a herbivore monoculture. The slider can raise it to 120/min (≈60 energy/s), which changes the carrying capacity — any coexistence measurement must state the rate it ran at, and harnesses should pin `seedRate`.
- **A cell at the level budget stops learning for life:** there is no forgetting, decay, or respecialisation.
- **Hunting depends on prey being unable to flee:** threat-flight scales with `Motility`, and herbivores get 0.30 of that weight against the apex's 1.00, so a chase favours the hunter by design. The armour counter is what actually limits hunters, not escape.
- The lineage chart shows population per lineage, not capability mix, births or deaths; there is no history graph of capabilities over time.
- The lineage tree is a current-state overlay of nodes and links (the Tree button): it does not record which lineages traded or preyed on which over time.
- No pause button, and no fast-forward beyond 3x.
- No goals, scoring, or win condition. It is a sandbox.
- **No save or load.** Four profiles live in an in-memory array and vanish with the page: no `localStorage`, no file, no share link. A reload is a fresh world with fresh slots. This is scoped, not forgotten — persisting a profile means persisting a schema that is still moving.
- Numbers (thresholds, drain, damage, budget, parasite rates) are untuned. They now live in `CFG` (batch 2), which is what makes a sweep possible; they are still untuned.
- Not tested across browsers. Check the first minute of play after any change.


### 2026-12-25 batch 13: visible sun, moon and light/dark cycle

`drawSky(now)` runs first in `draw()` and paints the field's lighting from the same `dayT` the simulation advances in `environment(dt)`. It is read-only: it never writes `dayT` or any sim state and never calls `rnd()` (star positions are hash-based; ray angles are analytic), so goldens are unchanged.

- **Day (`dayT < DAY_LEN·DAY_LIGHT`):** a smooth radial pool of daylight from the top of the field (drawn with a guarded `createRadialGradient`; falls back to a flat wash when the harness canvas stub returns no gradient), plus a sun that arcs left→right: `cx = W·(0.10+0.80t)`, `cy = H·(0.50−0.38·sin πt)`, with a soft corona, twelve slowly turning rays, a warm disc and a highlight. Near sunrise/sunset `amt` drops toward 0 and a guarded radial twilight glow warms the area around the sun.
- **Night:** a dark blue wash over the field, 46 hashed stars twinkling with `now`, and a cratered moon on its own arc (`cx = W·(0.12+0.76t)`, `cy = H·(0.46−0.33·sin πt)`) with a soft radial halo.
- **`FEAT.dayNight:false`:** flat evenly lit field, no sun/moon (matching the simulation's always-day mode).
- **Rendering constraint:** the harness canvas stub is a Proxy with no usable gradient methods, so `skyGrad()` wraps `createRadialGradient` in try/catch and checks `addColorStop`; all other drawing uses plain primitives (`fillRect`, `arc`, `moveTo/lineTo`).
- **Visual check (headless Chromium, 430×900):** day = brighter teal at top fading to deep teal, sun ~top centre with soft corona/rays, no banding; dusk (`dayT≈29.2/60`) = sun low right with warm glow; night (`dayT≈45/60`) = dark blue field, cratered moon with halo, stars, organisms still clearly visible.
- **Suites:** conformance 187 / pref 12 / ui 80 / golden 6/6 match — no golden recapture (rendering-only change).

### 2026-12-25 batch 14: the liquid solution — 20 molecule species

The water is now a substrate, not a backdrop. `MOL_SPECIES` lists 20 species (water, CO2, O2, N2, NH3, NO3, PO4, SO4, H2S, CH4, glucose, amino acids, lipids, nucleotides, waste, toxin, peroxide, signal, detritus, iron) on a fixed 24×18 concentration grid (`CFG.MOL_GW/GH`, each cell 0..`MOL_EXCAP`=1.5). `FEAT.molecules` gates the whole layer.

- **Chemical energy is real stock:** one grid cell at concentration 1 holds `CFG.MOL_EDEN` (6 E) times the species' `e` factor. `molEnergy()` is cached as a running total (`MOL_ETOT`, Float64 grid, updated from the measured before/after of every reaction and exchange), is part of `worldStock()`, and is recounted on `worldReset()`. Nothing is minted from nothing: the grid starts stocked (~1.1k E) and every change is booked.
- **Diffusion:** Jacobi 4-neighbour average with no-flux walls, coefficient `CFG.MOL_DIFF`, conserving the sum.
- **Light reactions:** photosynthesis (CO2+H2O → glucose+O2), nitrate assimilation, nucleotide synthesis, sulfur photosynthesis (H2S+CO2 → glucose+SO4), photolysis (O2+H2O → peroxide), lipid synthesis. **Dark reactions:** respiration (glucose+O2 → CO2+H2O), fermentation, deamination, lipid hydrolysis, methane oxidation, sulfide oxidation, detritus decay, waste decay, sulfate reduction. Toxin hydrolysis, peroxide repair and signal decay run in either light. Changes in stored chemical energy are measured from the array before/after and booked as `WLD.sun` (gain) or `molDecay` sink (loss). Reactions run on a 0.2 s accumulator (`MOL_ACC`) so the 20 Hz physics loop stays cheap.
- **Cells take up and excrete:** `molExchange(c,dt)` runs once per cell per step in `move()`. The cell reads glucose and amino acids from the grid cell it occupies (oxygen-dependent rate, Metabolism copies raise uptake) and gains exactly the chemical energy removed (booked as `molecule` transfer). Above 1 E it spends energy to excrete waste (and a little CO2) into the grid; the spend equals the waste energy actually added (booked as `waste` transfer). Ledger closure holds across uptake, excretion, diffusion and reactions (~1e-8 residual in `world.js`).
- **Plants are molecule aggregates:** `growPlants()` draws CO2 and H2O from its grid cell (slowing growth when either is depleted), and the renderer paints each pellet as a core with glucose/amino/lipid/nucleotide beads.
- **Rendering:** `drawMolecules(now)` (read-only, no RNG) paints two soft dots per grid cell for its strongest non-water species in species colours, with hashed jitter and a slow shimmer; day and night both show the solution. The dashboard gains a `Solution · 20 species · mean concentration` readout of 10 key species, legible in the open overlay.
- **Golden recapture (deliberate behaviour change):** molecules feed cells, so the batch-10 hashes changed. Before: `119238a4ab612d2e`, `a4d2bde3522aa473`, `d67ede1eaa323489`, `2f81582d256c858f`, `7d6a06658879c27b`. After: `d599354742e4019a`, `a528d02347390689`, `a2a8377105ddb4d5`, `af0945bc591b3bd8`, `a36b0878d4ac0c6c`. The seeded RNG stream itself is untouched — the molecule code is entirely RNG-free.
- **Suites:** conformance 200 / pref 12 / ui 80, golden 6/6 match; `world.js` closure OK (≤4e-8); 3 new molecule conformance blocks cover species count, stock, light vs dark energy, diffusion conservation/spread, photosynthesis/respiration, uptake/excretion, ledger closure and transfer booking.

### 2026-12-25 batch 15: toroidal field (no walls)

- **Behaviour:** the field is a torus. `move()` wraps a cell's position with `((x % W) + W) % W` (same for y) instead of reflecting its heading and clamping at `CFG.WALL`; a cell that leaves the right edge enters at the left, top at the bottom, and its heading is unchanged. `CFG.WALL` is now unused by the simulation (kept in the config so existing references don't break).
- **Seam-aware sensing:** every distance that decides perception, steering, eating, toxin avoidance, parasitism and the world's neighbour checks now uses the short way across the seam: `wdx(d,L)` wraps a coordinate delta to `[-L/2, L/2]`, and `wrapD2(ax,ay,bx,by)` returns the squared toroidal distance. `perceive()`, `steer()`, `eat()`, `pressure()` and parasite pursuit all use them; the brain's food/prey/threat/toxin inputs are wrapped too. Rendering-only distance (coop link) is left Euclidean.
- **Tests:** conformance gained 7 torus checks (wrap on all four edges, heading preserved, seam-short separation both axes) — conformance **207**. `harness/ui.js`'s apex-on-apex bite fixture set the prey's cooldown (`q2.cd=1`) because on a torus the two cells are neighbours regardless of edge; ui **80**.
- **Golden recapture (deliberate behaviour change):** Before: `d599354742e4019a`, `a528d02347390689`, `a2a8377105ddb4d5`, `af0945bc591b3bd8`, `a36b0878d4ac0c6c`. After: `234545d7d944a1f7`, `cf26acaa140c1a91`, `6858c17e1f762cad`, `c7ed4f28b713a4c4`, `84a1b0ad9bcecd05`.
- **Suites:** conformance 207 / pref 12 / ui 80, golden 6/6; `world.js` closure OK at 4 seeds × 60 s (≤2.4e-8).

### 2026-12-25 batch 16: tool row moves into the dashboard (CSS/DOM only)

- `#bar` moved from below the field into `#dash`, under the molecule legend; buttons shrink to 22 px height, 10 px labels, 3 px gaps, wrapped in rows. The field gets the bottom strip back. No simulation change; goldens unchanged (6/6).

### 2026-12-25 batch 17: realistic plant appearance (rendering only)

- `drawPlant(f)` redrawn as a rooted aquatic shoot rather than a golden pellet: below 18% growth it is a brown seed with a pale seam and a green sprout point; from there a curved stem rises and 3–5 tapered leaves fan out, each with a midrib stroke and alternating green shades. Blade length (`L=2.3+4.4k`) and leaf count scale with stored energy `k`, all leaves lean with a slow current sway, and two bright specks mark highlights. Shape variation is a deterministic hash of position (no RNG), so the silhouette is stable frame to frame.
- Draw-only: no `rnd()` calls, no state changes. Suites re-run: conformance 207, pref 12, ui 80, golden 6/6 unchanged.

### 2026-12-25 batch 18: parameter row labelled Preset

- The slot row label reads **Preset** (aria-label "Preset slot") instead of "Profile" so it cannot be confused with a Hermes profile. Same four in-memory slots.

### 2026-12-25 batch 19: New button on the Preset row

- `New` picks the first empty preset slot (or the slot after the current one when all four are full), clears it, selects it, and applies factory defaults for all nine parameters and the founding composition (seed unfixed). Saved slots are left intact. `Save` and `Load` still act on the selected slot.

### 2026-12-26 batch 20: New asks for a slot name

- Clicking **New** now opens an in-page name dialog (`#namedlg`, inside `#wrap`, `z-index:4`) instead of creating the slot immediately. The text field is prefilled with the slot's current name or `Slot N` and focused/selected; **Create** (or Enter) trims the name, caps it at 24 characters, falls back to `Slot N` when blank, and proceeds with the batch-19 New (clear slot, select it, factory defaults, toast `New preset <name>`). **Cancel** or Escape closes the dialog and changes nothing.
- Slot names live in a parallel in-memory array `profNames[0..3]`; `refreshSlots()` rewrites the four `<option>` labels from it (`slotLabel(i)` returns the name or `Slot N`). `Save` and `Load` toasts and the empty-slot message use the slot's name. Names share the profiles' lifetime: reload clears both.
- No `window.prompt` — the dialog is markup + CSS, respecting the no-alert/confirm/prompt instruction. The harness markup check now asserts the dialog's input and buttons; new ui.js assertions drive New/Cancel/Create/Save/Load through the element stubs.
- Suites: conformance 207 / pref 12 / ui 90 / golden 6/6; world.js closure OK at 4 seeds × 60 s. No simulation change.

### 2026-12-26 batch 21: New asks about the previous slot and what to carry over

- **New** now opens the dialog on the **selected** slot ("the previous preset"). The name field prefills the position the new preset will take on Yes (the next free slot: first empty slot, or the slot after the selected one when all four hold presets).
- **Save the previous preset?** is a Yes/No radio pair (`#saveYes` / `#saveNo`, Yes ticked by default):
  - **Yes** keeps the previous preset in place — if that slot already holds a saved preset it is saved with the current live world settings first — and puts the new preset in the next free position in the slot list.
  - **No** overwrites the selected slot in place (its saved preset and name are replaced by the new preset).
  - An empty selected slot has nothing to preserve, so both answers target the first free position and no phantom saved slot is created.
- **Carry over into the new preset**: twelve checkboxes (`#cbSeed`, `#cbSeedRate`, `#cbIfood`, `#cbCarrion`, `#cbCarcap`, `#cbPlant`, `#cbPreyHerb`, `#cbPreyOmni`, `#cbPreySec`, `#cbPreyApex`, `#cbStartN`, `#cbStartSpread`) start unticked and show the previous slot's current value beside each label. Each ticked box copies that one field into the new preset; unticked fields stay at factory defaults. The new slot is named, selected, left unsaved (`null` until Save) and applied like any preset.
- The dialog is markup + CSS only (no `window.prompt`/`alert`/`confirm`); `#nameForm` scrolls inside the dialog on short screens. CSS/DOM and preset logic only — no simulation change.
- Suites: conformance 207 / pref 12 / ui 100 / golden 6/6 unchanged. `harness/ui.js` drives Yes/No, carry-over, the empty-slot and full-list paths through the element stubs.

### 2026-12-26 batch 32: sun radiance eases in/out (disc stays opaque)

- Removing the batch-27 edge alpha from the whole sun block made the **glow** switch abruptly at the day boundary: the twilight glow (`r*9`), corona (`r*5.2`) and rays were drawn at full strength right up to `t=0`/`t=1` and then disappeared when `drawSky()` left the day branch. A dark-teal world with a large warm glow, then night — a light switch.
- Fix: a separate envelope `env = clamp(min(t,1−t)/0.08)` multiplies the **radiance layers only** (twilight glow, corona stops, flat-halo fallback, ray alpha). Disc and highlight stay at `alpha=1` so the red/orange/yellow orb still arrives solid. At `t=0` and `t=1` the glow is 0 on both sides of the day/night switch.
- Measured mean frame colour across sunset 26.5→30.05: (34,106,156) → (13,48,58) → (7.2,33.6,32.9) → (6.6,33.3,31.5); dawn mirrors it at 59.5→1.6 with no step at the boundary.
- Suites: conformance 207 / pref 12 / ui 100 / golden 6/6 match. (One ui run hit the known flaky "Plant value" timing test; three reruns clean.)

### 2026-12-26 batch 31: sun opaque at the horizon; red → orange (1/3 across) → yellow (fully over)

- **No transparency fade on the sun.** The batch-27 edge fade (`globalAlpha=sf` on the sun block) is removed: the disc, corona and rays are fully opaque the moment the orb appears at the edge, so it reads as a solid bright red orb rather than a ghost fading in.
- **Two-segment colour ramp across the crossing.** With `k = min(t,1−t)/tin` as the horizontal crossing fraction, red→orange runs over `k∈[0,1/3]` and orange→yellow over `k∈[1/3,1]`: bright red at first appearance, bright orange a third of the way across the edge, fully bright yellow as soon as the orb has cleared the horizon. Because `k` uses `min(t,1−t)`, sunset mirrors dawn exactly (yellow → orange at 1/3 of the way out → red as it leaves).
- Visual check: `dayT=0.4` opaque red-orange sliver entering left, `dayT=0.8` orange, `dayT=1.5` yellow fully in; `dayT=29.2` orange leaving right.
- Suites: conformance 207 / pref 12 / ui 100 / golden 6/6 match.

### 2026-12-26 batch 30: single-pass foreground lift; sun turns fully yellow once it clears the edge

- **No per-draw-call filter.** The batch-28 lift was `g.filter=…` set across every foreground draw call (hundreds of molecule dots per frame), which is the pattern that kills fps on a phone canvas. Now `draw()` renders the foreground into one offscreen canvas (`fgLayer()`, sized `W*dpr × H*dpr`, same `dpr` transform) and composites it onto the main canvas with a single filtered `drawImage`. One filtered pass per frame; the look is identical. `fgLayer()` returns null when `document.createElement` is missing (test stub), and the old direct-filter path is used there.
- **Sun colour ramp tied to the edge crossing.** `k` is now `min(t, 1−t) / tin` with `tin = r/(W+2r)` (the fraction of the pass during which the orb slides from half-off the edge to fully inside), instead of `el/0.55`. The orb is red as it starts crossing, orange while crossing, and fully bright yellow the moment it has cleared the edge — no slow fade through the climb to the zenith. Sunset mirrors it: yellow until it starts crossing out, orange, red as it leaves.
- Headless render timing (software, no GPU): one frame went from 20–40 s with per-call filter to 0.3 s with the single-pass layer.
- Visual check: `dayT=15` day scene unchanged and vivid; `dayT=2.5` sun nearly fully yellow at the left edge (k≈0.89); `dayT=27.5` symmetric on the right.
- Suites: conformance 207 / pref 12 / ui 100 / golden 6/6 match.

### 2026-12-26 batch 29: sun colour follows its height — red at the horizon, orange, then yellow

- The sun's colour is now a function of elevation: `k = clamp(el/0.55)`, `k<0.5` blends bright red `rgb(255,58,36)` → bright orange `rgb(255,140,30)`, `k≥0.5` blends orange → bright yellow `rgb(255,215,92)`. Because `el` rises at dawn and falls at sunset, dawn reads red→orange→yellow and sunset reads yellow→orange→red without separate branches.
- The disc, highlight, corona gradient stops, rays and the twilight glow all derive from this colour (`mix3`/`rgbf` helpers), so the whole radiant light changes with the disc. Midday keeps the previous golden-yellow look.
- Visual check (430×900): `dayT=1.5` reddish-orange low on the left edge, `dayT=3` orange, `dayT=15` bright yellow at top centre, `dayT=28.5` orange at the right edge.
- Suites: conformance 207 / pref 12 / ui 100 / golden 6/6 match (rendering only).

### 2026-12-26 batch 27–28: sun/moon lights fade at the edges; vivid daytime foreground

- **batch 27.** The sun's twilight glow, corona, rays and disc (and the moon's halo, disc and craters) are wrapped in `globalAlpha = fade` where `fade = min(1, t/0.08, (1−t)/0.08)` for the body's own half-cycle, so the radiant light dims to nothing at the start and end of its pass instead of cutting off while part of the glow is still on-screen. Moon alpha is `ngt·fade`.
- **batch 28.** `drawSky()` stores the daylight level in a rendering-only global `skyAmt` (never simulation state). `draw()` uses it to apply a canvas `filter` lift to the foreground (molecule dots, toxins, plants, cells, parasites): `saturate(1+0.55·amt) brightness(1+0.30·amt) contrast(1+0.12·amt)`, reset to `none` after the last entity so the HUD/selection ring is untouched. In `drawMolecules()`, daylight also lightens each dot colour 55% toward white (cached per colour+level), raises the alpha cap to 0.92 and adds 0.5 px to the radius. At night (`skyAmt=0`) the old colours/alpha are kept exactly.
- Visual check (430×900, `dayT=15`): dots 8/10 contrast (near-white), plants 8.5/10, cells 9/10; night frame unchanged dark with subtle dots.
- Suites: conformance 207 / pref 12 / ui 100 / golden 6/6 match (rendering only).

### 2026-12-26 batch 26: day/night crossfade (no hard switch at sunset/sunrise)

- `drawSky()` now derives one continuous sun height `h` (positive by day via `el`, negative by night via `nel`), giving `amt=clamp(h·2.4)` for daylight and `ngt=clamp(−h·2.4)` for night. Both reach 0 exactly at the horizon, so the day wash and the night darkening crossfade smoothly through sunset and dawn instead of switching branches.
- Night overlay alphas, star brightness and moon opacity are all multiplied by `ngt`, so stars and moon fade in/out with the dark. The moon also now follows its own arc (`my` uses night elevation `nel` instead of the zero day elevation).
- Verified at 430×900 by sampling a fixed field patch across the transition: `dayT` 26→28→29→29.5→29.9→30.1→30.5→31 goes (18,99,165) → (13,68,104) → (9,52,69) → (8,42,51) → (~14,47,39) → (6,32,32) → (6,31,32) → (6,31,32); dawn mirrors it (59.9 dark → 0.1 fades → 0.5 → 1 → 2 brighter). No step change at the boundary.
- Suites: conformance 207 / pref 12 / ui 100 / golden 6/6 match (rendering only).

### 2026-12-26 batch 24–25: brighter blue daytime sky, sweeping sun and moon

- **batch 24 (brighter blue, more contrast).** The daytime wash moved from pale blue `rgba(146,206,240)` to a deeper saturated blue `rgba(18,104,176, 0.95·amt)` with a matching pool (`rgba(150,205,255)` → `rgba(22,112,185)`). The molecule-dot alpha floor/ceiling went from `0.10–0.42` to `0.16–0.60` and radius `1.1+` → `1.25+`, because on the bright blue field the dots, green plants and pale cells had too little contrast. Rendering only; golden unchanged.
- **batch 25 (sun and moon sweep across edges).** The sun used to appear at `0.10·W` and vanish at `0.90·W` mid-sky. It now travels `cx=-r+(W+2r)·t` — enters partially from the left edge, crosses, exits partially off the right edge — and the moon does the same on its night arc (`mx=-mr+(W+2mr)·t`). No duplicate/wrapped copy on the opposite edge (the earlier torus-wrap attempt drew both copies at once; rejected). Verified at 430×900: `dayT=0.4` sun half-visible left, no right-side copy; `dayT=29.6` sun exiting right, no left copy; `dayT=31` moon entering left, no right copy.
- Suites after batch 25: conformance 207 / pref 12 / ui 100 / golden 6/6 match.

### 2026-12-26 batch 22: light-blue daytime sky (rendering only)

- The daytime field was reading green (a teal/green radial pool over the dark base). `drawSky()` now paints a light-blue sky wash first — `rgba(146,206,240, 0.92·amt)` — so the blue fades in as the sun rises and is full at midday; the radial daylight pool stops changed from green-white/teal to pale white-blue (`rgba(236,247,255)` / `rgba(122,192,236)`), and the no-gradient fallback wash to `rgba(122,192,236)`.
- The sun itself is unchanged: warm yellow disc, `rgba(255,240,190)`/`rgba(255,220,135)` corona, twelve rays and the dawn/dusk orange twilight glow still layer over the blue sky, so the radiant yellow light reads over a light-blue background.
- Night is untouched (still the dark wash, hashed stars, cratered moon with halo); dawn/dusk transition through the same `amt` ramp into the blue.
- Visual check (headless Chromium, 430×900): day `dayT=15` = light-blue field with warm yellow sun glow at top centre; dusk `dayT=28.5` = dark teal field, sun low right with golden halo; night `dayT=45` = dark navy field, stars and moon as before. No white/black flash or banding.
- Suites: conformance 207 / pref 12 / ui 100 / golden 6/6 match — rendering-only, no golden recapture. Snapshot: `archive/2026-12-26-batch22/` (taken before this edit, also captures the earlier unarchived top-down plant-rosette redraw).

### 2026-12-26 batch 23: top-down rosette plants (rendering only)

- The batch-17 side-view shoot read as identical glowing orbs at game scale: one hash scalar moved a fan of thin leaves, a circular halo ringed every pellet, and all plants pointed "up" in a top-down torus world. `drawPlant(f)` is now a top-down aquatic rosette that has no up: 3–8 broad, rounded-tip blades radiate in all directions from a basal crown, each with its own hashed base angle, length, curl and shade (darker long outer blades, brighter short inner ones), plus 2 pale young centre shoots laid over them to cover the hub. Every blade is a filled teardrop with a dark outline, a lighter inner vane and a thin lit-edge glint; a soft contact shadow grounds the rosette and the seed husk lingers at the base through early growth.
- Growth stage (`k=plantE/PRM.plant`) drives size and blade count: below 18% it is still a tilted brown seed with pale seam and an extending green radicle; from 35% up the mature rosette spans roughly 11 px with broad leaves. Blade count, angle jitter, curl, length and hue come from position hashes (`h1..h3`); the rosette turns slowly with the current (`rot`), each blade sways on its own phase. No `rnd()` calls, no state changes.
- Suites re-run: conformance 207 / pref 12 / ui 100 / golden 6/6 unchanged. Headless-Chromium screenshots (full frame + 2× crop) confirm the rosettes read as soft organic plants in the dark field and match the cell art style. Snapshot before this edit: `archive/2026-12-26-batch23/`.

### 2026-12-26 batch 33: plants absorb molecules and their genes turn them into compounds (deliberate behaviour change)

- **Plant genes.** Every plant made by `newPlant` carries a four-locus genome `g` — `nitro` (nitrate reductase), `phospho` (phosphatase), `sulfo` (sulfotransferase), `lipo` (fatty-acid synthase) — with 0–3 copies per locus (`CFG.PLANT_GENE_MAX:3`), plus a `cmp` store aligned with `PLANT_CMP = [AMINO, NUC, LIPID]`. A founder genome is a position hash (`plantFounderGenome(x,y)`); a seed within `PLANT_GENE_SPREAD:80` px of an existing plant inherits the nearest parent's genome with one copy mutated at `PLANT_NUT_MUT:0.22` (`plantInheritGenome`). No RNG is drawn, so the seeded stream is untouched. Plants created as bare fixtures (`{x,y}` or `{x,y,e}` with no `.g`) keep the old behaviour exactly.
- **Absorption and synthesis (`plantNutrients(f,dt)`).** Called from `growPlants` in daylight before photosynthesis. Each pathway uses its locus expression `lv/PLANT_GENE_MAX` to take raw molecules out of the plant's own grid cell (`molAt`/`molAdd`) at `PLANT_NUT_RATE:0.025` product concentration/s at full expression, limited by available substrate and nutrient headroom:
  - `nitro`: NO3 + CO2 → amino acids (index 0)
  - `phospho`: PO4 + 0.5 NH3 + CO2 → nucleotides (index 1)
  - `sulfo`: SO4 + CO2 → amino acids (index 0)
  - `lipo`: 1.3 CO2 + H2O → lipids (index 2)
- **Compound store.** Total compound energy is capped at `PLANT_NUT_SHARE:0.5` of a mature plant's energy (`PRM.plant × 0.5 = 11 E`), shared across the three compounds. Compound energy uses molecule weights × `MOL_EDEN` (amino acids 4.8 E/unit, nucleotides 6 E/unit, lipids 6.9 E/unit). `plantE(f) = e + plantCmpE(f)`, so plants can be worth up to 33 E: full sunlight 22 E plus 11 E of compounds. `f.e` still caps at `PRM.plant`; compounds are a separate pool and can keep accumulating after the plant is mature.
- **Growth assist.** The photosynthesis rate is multiplied by `1 + PLANT_NUT_BOOST × min(1, nutE / nutCap)` with `PLANT_NUT_BOOST:0.6`; a plant with a full compound store grows 60% faster in daylight. A plant with no compounds grows at the old `(PRM.plant−PLANT_SEED)/PLANT_GROW` rate exactly.
- **Nutrients for grazers.** In `eat()`, a plant's digestible `want` is raised by its compound energy (`want = base + plantCmpE(f)`) and `val = min(plantE(f), want) × yield`, so a grazer eats the compounds as well as the sun store; the `plantLoss` sink only receives what the eater cannot use.
- **Ledger.** `before/after` energy of the reactant species in that grid cell gives `removed`; `MOL_ETOT -= removed`; `made = amt × MOL_EDEN × MOL_E[product]`; the difference `made − removed` is booked to `WLD.sun` when positive (light-powered synthesis) or `wldOut('molDecay')` when negative. `worldStock()` already sums `plantE(f)` and `molEnergy()`, so closure holds with compounds in plant stock. `harness/world.js`: max |residual| 2.3e-8 over both 24-seed runs.
- **Readouts.** `renderPlantInsp` now shows `energy E (sun X + compounds Y) · sun cap`, the boosted growth rate, the list of plant genes, and the three stored-compound energies with the nutrient cap. `drawPlant` draws up to three small beads around the crown in the molecule colours of the parent molecules (amino acids `#ffb36b`, nucleotides `#b9a7ff`, lipids `#f2a0c0`), sized by compound energy.
- **Config/FEAT.** `CFG.PLANT_GENE_MAX:3`, `PLANT_NUT_RATE:.025`, `PLANT_NUT_SHARE:.5`, `PLANT_NUT_BOOST:.6`, `PLANT_NUT_MUT:.22`, `PLANT_GENE_SPREAD:80`; `FEAT.plantNutrients:true`.
- **Tests.** New conformance block 7g (14 checks): gene loci present and bounded, nitrate/phosphate drawn from the grid, compounds accumulated with all three kinds, cap respected, ledger closes, `plantE = e + compounds`, inspector reads genes/compounds, a grazer's meal equals the full nutrient-rich `plantE`, the meal exceeds the sun store, no synthesis in the dark. Conformance 221/0, pref 12/0, ui 100/0, golden recaptured 6/6 (`234545d7d944a1f7 → 427d78e2ba9b132b`, `cf26acaa140c1a91 → 7cf5d1d744421faf`, `6858c17e1f762cad → e7c54326d6e676ea`, `c7ed4f28b713a4c4 → fd2c388d6308617b`, `84a1b0ad9bcecd05 → 59b4f3a334a1b230`).
- Snapshot before this edit: `archive/2026-12-26-batch33/`; playable copy `cellz-batch33.html` in Windows Downloads.

### 2026-12-26 batch 34: boot presets — Slot 1 saved, Slot 2 starts a simplified model of a real biological system

- **Boot state.** On page load (`bootPresets()`; guarded by `typeof window!=='undefined'`, so the Node harness boots the factory defaults unchanged) the game:
  1. saves the factory parameter set as **Slot 1** (`captureProfile(1)` — `seed 40, carrion 16, carcap 14, ifood 20, plant 22, prey 26/26/26/26`, `n=3, spread=0.35, food=20`);
  2. selects and applies **Slot 2**, named **Biological model**, left *unsaved* (null) exactly as the New dialog leaves a new preset until the player saves it. It is derived from the same nine fields and founding rules; its differences are ecological:
- **Trophic pyramid.** Prey value rises with trophic level: herbivore `14 E`, omnivore `20 E`, secondary `28 E`, apex `40 E` (the old table paid all four classes `26 E`, giving a flat web with no body-size pyramid). Total of the four prey fields is unchanged (104), so total energy in the system stays similar.
- **Standing producers.** Initial plant biomass `ifood: 40` (up from 20) and mature plant value `plant: 24` (up from 22), while new plant seeding stays at `seed: 40/min` (unchanged). More producer standing stock with the same colonisation rate.
- **Detritus pool.** `carrion: 12` (energy lost to decomposers rather than full 16) and `carcap: 24` (slow detritus pool up from 14).
- **Founding diversity.** `START.n: 5` (up from 3), `spread: 0.35`, `food: 40`: producers and hunters are both present at t=0 rather than a narrow founder set.
- **Verification.** Headless-browser DOM dump shows the preset row as `Slot 1 · Biological model · Slot 3 · Slot 4` with `Biological model` selected. A Node probe calling the boot path confirms Slot 1 holds the factory params, the applied `PRM`/`START` are the values above, and over 6 seeds × 120 s the model stays alive 6/6 with mean 11.2 cells (default 9.3) and a herbivore presence in the mix. Harness suites: conformance 221/0, pref 12/0, ui 100/0, golden 6/6 (factory-parameter baselines unchanged because boot is browser-only).
- Snapshot before this edit: `archive/2026-12-26-batch34/`; playable copy `cellz-batch34.html` in Windows Downloads.
