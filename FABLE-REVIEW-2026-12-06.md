PRIMORDIAL (CELLZ) — REVIEW AND EXPANSION EVALUATION

No project file was modified, including the empty FABLE-REVIEW-2026-12-06.md. I read the doc, the HTML and the harness in full, ran the three suites (102 / 12 / 40, all pass), and ran probes, a 28-mutant test and a 16×300 s spike on a scratch copy. "L310" means cellz-game.html line 310; "doc L66" means Cellz-DESIGN.md.


PART 1 — REVIEW OF WHAT EXISTS

1. Correctness bugs

- **Threat distance, step() L310.** `d<threat` compares a squared distance with a stored square root, so only the first predator in `cells` order counts unless a later one is within about √threat px. Same cell, predators at 150 px and 35 px: speed 25.2 px/s with the far one listed first, 31.4 with the near one first.
- **Carrion box at 0, L429.** It pushes `v:0`, and every other site tests `f.v` for truthiness (L232, L295, L296, L454), so each corpse becomes a plant. A herbivore gained 31.0 from one; the pellet was still there after 40 s; it bypasses CARCAP and counts in `plantsN`. The box's min is 0 (L64).
- **Armed omnivore steering, L340–341.** `if(prey)…else if(c.sk.sense)` means any prey in range pre-empts food steering, which contradicts PREF.omnivore `plant:0` (L242). With a plant at 50 px and a herbivore at 90 px, the heading was cos −0.93 toward the herbivore.
- **learn() floor, L287.** `c.e=Math.max(c.e,30)` creates energy and revives a cell on its death frame (0.02 energy became two cells at 15). In the spike, 82% of learn events fired below 30 energy, injecting about 1,790 energy per run (about 6/s against a plant income of about 14.7/s).
- **Bite payout, L327–328.** It ignores the prey's remaining energy: a bite on a prey holding 1 energy netted +22.4. Overkill averaged 615 energy per run.
- **No energy ceiling.** At POP, divide() returns at L280 and L404 does nothing. One cell reached 1,919 energy.
- **Plant value box at 0, L379.** `Math.max(6,…)` still pays 6 (measured 5.96 net of drain); the box's min is 0 (L66).
- **Inspector, L506.** A herbivore holding sense and motil shows "needs ?" for Predation. The spawn herbivore shows "needs motility", though `PROF.herbivore.pred` is 0 for good.
- **Pointer handler, L560.** There is no `isPrimary` or button filter, so every finger and every mouse button fires the tool. The Parasite tap (L568) ignores PARCAP, which is only checked on splitting (L421). The Food tool overshoots its cap to 65 (L566).
- **farHue(), L116.** It scans every lineage ever created; `lins` is never pruned. With 300 or more records, the median hue distance of a new branch from its parent is 16.7°, against the doc's 90–180°.

2. Doc versus code

- Doc L66 gives `a.lin!==b.lin`; the code uses `!isKin` (L221).
- Doc L63, L66 and L136 say a secondary eats no plants; `PLANT_YIELD.secondary` is .5 (L226), as doc L68 says.
- Doc L76 says a parasite adds 2/s to the host's Defense meter; L420 multiplies by `profw` (apex 0.24/s). Splitting also needs `cells.length>1` (L421), which is undocumented.
- Doc L78 and L191 give food as 22 + 3·meta and omit −2·pred, the floor of 6 and the yield (L379). The drain formula omits PRED_UPKEEP (L367).
- Doc L87 lists `KNOTS`, which does not exist (orphan comment at L204–205). It omits PLANT_YIELD, PREF, RANK, HERB_META and KIN_DEPTH.
- Doc L95 lists `hit`, which is never read (L152), and omits `spd`, `why`, `spBase`.
- Doc L46 says "15% … in an allowed capability"; L284 draws from all eight and discards disallowed ones.
- Doc L101 says the panels run on the 10-frame tick; `ui()` L547–558 rewrites stats, info, legend and skills every frame.
- Doc L214 says toxin is clamped; only food is (L291). A zone placed at (5000, 5000) stayed there.
- Doc L113 says a spawn "costs 60 energy"; it starts with 60 and costs nothing.
- Doc L176–181: "no plant" is actually any edible food (L305), so an apex is always "searching". The pursuit row omits `e<70` (L356).
- Doc L242 says conformance covers the level budget. It does not.
- Stale comments: L223, L261, L294, L300–301, L323 ("three quarters" against .85); conformance.js L255 ("gain 80%").

3. Harness reliability

Of 28 single-point mutants, 24 passed all three suites. The survivors:

- **Constants:** BUDGET 24, KIN_DEPTH 0, PRED_UPKEEP 3, SETTLE 0, rot disabled, `PLANT_YIELD.secondary` 1, the −2·pred term removed, new-lineage chance 50%.
- **Behaviour removed:** `give()` returning null, parasite drain, flee, cooperation sharing, trade, the speed factors, toxin avoidance, tool reach, cooperation pressure, the `e<70` gate, the Food tool.
- **Other:** bite range ×3, learn() not dividing, energy division removed, `draw()` throwing, `renderInsp()` throwing.

Why they survive:

- conformance.js never calls `process.exit(fail?1:0)` (it ends at L372), so the `&&` chain in doc L256 cannot stop on a failed assertion.
- conformance.js L279 computes its expectation from the code's own PRED_GAIN.
- conformance.js L317–321 passes when `give()` returns null; L323–330 asserts nothing.
- conformance.js L291 computes `divided` before the loop it is meant to guard. L293 says 1.5 s but tests 1.0 s.
- About 25 of the 102 assertions read a table back (L128–135, 140–143, 150–157, 199–200, 206–209).
- ROOT (conformance.js L31) maps every lineage onto a root, so tree kinship is never exercised.
- The doc path is absolute and the check is skipped silently if the file is missing (L334–339).
- Stub effects:
  - `querySelectorAll` returns `[]`, so no button handler (L572) is ever bound; ui.js arms tools through `setTool`.
  - ui.js's world is 390×54, because every element shares one rect (ui.js L25).
  - `min` and `max` exist only where ui.js L89 sets them, so the clamp test checks its own numbers.
  - "starts at 16/26" reads back what `bindParam` wrote (L598).
  - `draw`, `drawSel`, `renderInsp`, `renderTree` and `loop` are never called.
- `Math.random` is unseeded.

4. Simulation model

- **Fleeing is not fleeing.** L355 scales speed only; `want` (L340–342) never points away from a threat.
- **Threat detection ignores Sensing.** It is 160 px for every cell (L310).
- **Tool use does nothing for an apex.** `PROF.apex.tool` is .55, the class's third-highest weight, but the only effect is pellet reach (L368, L377–378) and an apex eats no pellets. It spends BUDGET and still triggers a division.
- **Tool use is counted as grazing.** It sits in `dscore` (L158) and its pressure is scaled by `(1−bias)` (L402).
- **Cooperation is not kin-gated** (L312, L314). A prey can feed and trade with the predator that bites it.
- **Reproduction is mostly learning.** 130 learn-divisions against 37 energy-divisions per run. A lineage at BUDGET loses its main birth channel.
- **Apex is not sustained from `init()`.** At 300 s the mean end mix was 6.0 omnivore, 1.8 herbivore, 0.5 secondary, 0.0 apex (population 8.3, no extinctions).
- **Dead code:** the `hit` field; the .35 floor at L362 (the minimum product is .54); `??26` at L328; `if(!G)` at L255.


PART 2 — EXPANSION IDEAS

Balance predictions below are UNVERIFIED unless a number is attached. The spike that settles each is a seeded mixed-world run (PRD C). "Four harnesses" is read as conformance.js, pref.js, ui.js and extract.js.

**1. Perception and communication**

- Communication: build if scoped to an alarm. A cooperating cell with a threat sets `c.alarm`; kin inside the existing 60 px loop (L311) inherit the threat.
- Sight: already implemented as Sensing (prey radius L317, food radius L341, eyespots L467). Build the missing part: threat radius by sense level (L310).
- Smell: build if camouflage or shelters ship, as the detection that ignores them. Without occlusion it is sight with a larger number.
- Hearing: cut. There are no sound sources; it would be the alarm radius.
- Touch: cut. Contact already exists at `d<256` (L313) and bite range (L319).
- Taste: build if toxic prey ships (a per-cell aversion memory); otherwise cut.
- Shape: a table `DETECT={food:[40,35],prey:[30,25],threat:[60,35]}` replacing the literals at L310, L317, L341; one predicate `sees(c,o)`; `ALARM_R=60`, `ALARM_T=1.5`. Risk: sense-0 cells lose the Defense pressure at L399, so they armour later. Tests: pref.js steering cases per sense level; conformance, the Defense meter rises only if a predator is inside the radius; extract.js `need` list (L15) gains `sees`.
- Constraint flag: five senses as five capabilities would dilute BUDGET 12 and the uniform mutation draw (L284). Keep one capability.

**2. Organs**

- Senses, movement, defense, attack, tool use, reasoning, communication: already implemented as capability plus look (L467, L460, L464, L468, L461, L466, L456).
- Reproduction organ: build if PRD D lands, as fields rather than a capability.
- Camouflage organ: build if `sees()` lands.
- Shape: no organ system. Make each capability one table row `{key,name,req,col,pos,pressure,effect,draw}`, which is the data-driven rule the doc already states but steps 3–5 of "Adding a capability" break. New organs become variants on an existing level (for example `lins[i].dv` for the defense type), so CAPS stays at 8 and PROF and BUDGET are untouched. Tests: conformance "capability count 8" and "CAPS order" must stay green.

**3. Defense**

- Avoidance: build. See PRD E.
- Safety in numbers: cut for now. It rewards the clustering that L359 penalises, and buffs herbivores, the class the doc's mixed-world runs already show dominating (doc L159).
- Shelters: build. See PRD G; this is the "refuge space" doc L278 asks for.
- Secreting toxins: build if taste ships. Otherwise it is the same change as spines.
- Shells: already implemented (armour at L325–326, shell drawn at L464).
- Spines: build as a defense variant: the biter loses `SPINE=4` per Defense level at L328.
- Camouflage, invisibility: build if `sees()` exists. Hidden unless within a reveal radius or moving above a speed threshold.
- Camouflage, mimicry: build if predator discrimination is extended. `tierOf` reads `item.cls` (L246), so a displayed class is one function. It conflicts with "Shape is class" (doc L138): draw the true silhouette with a false outline.
- Predators distinguishing prey: partly implemented (PREF and `tierOf`, L241–246). Build ranking by expected payout (the `scale` term at L326) within a tier, at L317.
- Shape: `DEFV={shell:{armour:1},spine:{armour:.5,retal:4}}` on the lineage record; `shown(o)` used by `canTarget` (L221) and `tierOf`. Risk: stacked anti-predation on a web whose apex already ends at 0.0. Tests: conformance bite matrix per variant; pref.js targeting under mimicry.

**4. Weapons**

- Tool use as a capability: already implemented (L81, `REQ.tool`, L368, L461), but it never touches hunting.
- Spear: build as bite range `+TOOL_BITE=4` per tool level at L319. Requires removing tool from `dscore` (L158).
- Webs: build if the shelter zone list exists (a slowing zone with an owner lineage); otherwise cut.
- Harpoon: cut. It duplicates the spear and needs a projectile, which nothing models.
- Engulf: cut. `rad()` (L151) grows with sense, meta, def and reason, so herbivores are the largest cells and hunters the smallest.
- Poison: cut. It only re-times the same damage at L328.
- Shape: one constant, one edit at L319, one at L158. Risk: range favours the hunter in a chase that already does (doc L285). Tests: conformance bite-range boundary at tool 0 and tool 3.

**5. Reproduction and offspring**

- Division frequency and prerequisites: build. See PRD D.
- Maturation stages: build if PRD D holds. `c.age`, `JUV_T=8`; a juvenile cannot bite or divide.
- Protection of offspring and eggs: build if maturation ships. An egg is an immobile stage 0. It needs a PREF row per class, or `tierOf` returns tier 9.
- Sexual dimorphism: cut. Mate finding at a mean population of 8.3 is an extinction mechanism.
- Self-cloning: already implemented by `divide()` (L279–286).
- Seeds: build inside PRD H as local spread.
- Spores, pollination: cut. Pellets have no identity.
- Tests: conformance division gate; ui.js inspector shows the stage.

**6. Plants**

- Energy value: already implemented (PLANT_BASE at L140, the `#pPlant` box, the per-eater formula at L379).
- Growth cycle, fruiting: build. See PRD H.
- Plant types: build if limited to leaf and fruit.
- Plant evolution: cut. Plants have no genome, no lineage and no death other than being eaten.

**7. Genetics**

- Genes: partly implemented (`sk` and `bias`, L152–153). Build a `GENES` table (`{bias:{lo:-1,hi:1,drift:.14}}`) so `mk` and `divide` loop over it instead of the inline code at L282.
- Mutation: already implemented (bias drift at L282, +1 level at L284). A loss mutation: build if respecialisation is wanted. It contradicts the class ratchet (L175, comment L167).
- Inheritance: already implemented (L282–283).
- Exchange: already implemented by `give()` (L288) at L314, L315 and L336. Gene exchange: build as bias averaging on a cooperation trade.
- Tests: conformance drift bounds per gene, which needs the seeded RNG.

**8. Symbiosis**

- Cooperation: already implemented (L312, L314, L400, L456).
- Symbiosis: exists by accident, since L312 has no kin check. Build a flag `COOP_KIN_ONLY`.
- Parasitism: already implemented (L250, loop L407–425). Cell-on-cell parasitism: cut as a duplicate.
- Commensalism: already emergent. Scavengers eat others' kills (L429 plus `eatsCarrion`, L230). Cut as a feature.
- Tests: conformance, a cooperating prey does not transfer energy to a non-kin predator when the flag is on.

**9. Hibernation**

- Build if Drought should select rather than kill. Enter when hungry, no edible food within 100 px (the `plantsNear===0` branch at L357) and no threat for `DORM_T=5` s. While dormant: speed 0, drain ×0.15, no pressure, no bite. Wake on food in sense radius or on being bitten.
- Risk: sleepers fill POP=70 and become free prey. Tests: conformance drain ratio; a 120 s drought survival run.

**10. Architecture and modularity**

See PRD A and the architecture verdict. Constraint flag: this breaks "keep everything in one HTML file" unless the shipped artifact stays one file.

**11. Start conditions and settings**

Build all three; see PRD B. Constraint flag: saving settings touches "no localStorage unless asked". The request counts as asking, but a URL hash avoids it.

**12. Movement and encounters**

- Speed relates to energy burn: build (PRD E). Today the cost is per level (L367), not per px/s (L362).
- Speed against defense: build (PRD E). Defense has no speed term at L351.
- Two omnivores, one winner: build (PRD F). Today both bite: 60/60 became 49/49 in one frame.
- Carrion after a kill: already implemented. L429 drops the pellet, L341 steers to it once no prey is locked, and L377–380 eats it when it is the best tier in reach. Differences from the request: no energy-deficit condition, a 2 s SETTLE, and the apex is excluded by `eatsCarrion` (L230).

**13. Data and UI**

- Partly implemented (`drawChart` L526–545, `#info`, `#skills`, legend). Build class and cause-of-death history; see PRD C. Constraint: `#data` stays at 26vh, with no chart library.


FULL PRD SKELETONS (8)

**PRD A — Modularity in place**

- Problem: `step()` (L289–432) is one function over module-level `let`s; 24 of 28 mutants survive; no run is reproducible.
- Player-visible change: none.
- Mechanism:
  - `rnd()` (seeded mulberry32) replaces `Math.random` at L147, L281, L284, L314, L315, L336.
  - `CFG` object holds every tunable.
  - `FEAT={…}` booleans, one per optional rule.
  - `toast()` calls inside the sim (L287, L314, L315, L335, L336, L254, L258) become `events.push`.
  - `step()` is split into `environment`, `perceive`, `strike`, `steer`, `move`, `eat`, `pressure`, `learnDivide`, `parasites`, `reap`.
  - `process.exit(fail?1:0)` in conformance.js.
- Balance risks: none if behaviour-preserving. A golden trace proves it (seed 1, 300 s, state hash before and after).
- Test plan: new `harness/golden.js`; conformance gains mutation-killing assertions for BUDGET, KIN_DEPTH (drop the ROOT remap), PRED_UPKEEP, SETTLE and rot; ui.js calls `draw()` and `renderInsp()` once; extract.js `need` list gains `CFG`, `FEAT`.
- Effort: M. Mechanical, but it touches every harness hook (conformance.js L5–17, pref.js L8–11, ui.js L6–13).
- Kill criterion: the golden hash cannot be held across the refactor in two attempts. Then stop at RNG, CFG and exit code.

**PRD B — Settings registry, start composition, profiles**

- Problem: ten separate `bindParam` closures (L603–611); `init()` hard-codes three bare founders (L268–274); nothing persists.
- Player-visible change: a "Start ● ▲ ◆ ★" row, a profile select in the header, and settings that survive a reload.
- Mechanism:
  - `PARAMS=[{id,key,min,max,round}]` drives `bindParam`.
  - `CFG.start={founders:3,herbivore:0,omnivore:0,secondary:0,apex:0}`; `init()` calls `spawnCell` per class.
  - `PROFILES={default,rich:{seedRate:120},lean:{seedRate:20},hunters:{start:{apex:2,herbivore:6}}}`.
  - Persist as `location.hash`. Use localStorage only if a spike on the Pixel 8 (set, reload, read under file:// and content://) passes. UNVERIFIED.
- Balance risks: spawned genomes skip founding, the path the 2026-12-06 patch says earlier harnesses missed. Keep `founders:3` as the default.
- Test plan: ui.js, hash round-trip, each profile sets every key, start counts by class, clamp from the real HTML attributes (parse them instead of setting `min`/`max` at ui.js L89); conformance pins `CFG`.
- Effort: M. Mostly UI, plus one more row on a phone: put `#par`, `#prey` and the new row behind one toggle.
- Kill criterion: the field loses more than 23 px at 390×844 with settings collapsed.

**PRD C — Instrumentation and a project mixed-world harness**

- Problem: the chart shows lineage only (doc L286), the mixed-world tools are session scratch, and every balance claim rests on them.
- Player-visible change: tapping the chart cycles lineage, class and births/deaths.
- Mechanism:
  - `c.dc` is set at L328 (bite), L381 (toxin), L420 (parasite); the default at L429 is starve.
  - `sample()` (L276) adds `cls:{}` and `ev:{born:{learn,energy,spawn},died:{…}}`.
  - `drawChart(mode)`.
  - New `harness/mixed.js` (runs, seconds, seed, founders per class) prints niches alive, class means and deaths by cause.
- Balance risks: none.
- Test plan: ui.js, sample sums, mode cycling, one death per cause tagged; conformance, cause tags; mixed.js is the instrument for every kill criterion below.
- Effort: M. The data is small; three chart modes are not.
- Kill criterion: none. This is a prerequisite.

**PRD D — Division prerequisites and energy accounting**

- Problem: the 30-energy floor (L287) injects about 1,790 energy per run; 78% of births are learn-divisions; energy is unbounded at POP.
- Player-visible change: a starving cell that learns no longer splits into two.
- Mechanism:
  - Remove the floor.
  - `DIV_MIN_E=40`: `learn()` divides only at or above it.
  - `DIV_CD=5` s per cell (`c.dcd`).
  - `E_MAX=120` clamp at L328 and L380.
- Balance risks: births may fall by up to 78% and the world loses about 40% of its effective income. Expect collapse at Seeding 40. Sweep the 85 threshold over {70, 85} and Seeding over {40, 60}.
- Test plan: conformance, no division below 40, a cooldown window, a cell at 0.02 energy with a full meter dies; doc L15's first-60-seconds script must be re-checked.
- Effort: S. Four edits.
- Kill criterion: at the best swept setting, more than 2 of 16 runs extinct (baseline 0) or a mean end population below 5 (baseline 8.3).

**PRD E — Movement economics and real fleeing**

- Problem: cost is per Motility level, not per speed; armour is free to carry; "fleeing" has no direction.
- Player-visible change: sprinting costs energy, shelled cells are slower, prey turn away.
- Mechanism:
  - L367: `.3*motil` becomes `MOVE_COST*Math.max(0,sp-(8+1.5*meta))`, with `MOVE_COST=.3/7`. This is identical to today at speed factor 1.
  - L351: `spBase-=DRAG*def`, with `DRAG=1.5` and a floor of 4.
  - L310: fix the comparison and store the threat's position.
  - L340–342: `want` points away when the threat is within `FLEE_R=80` and the cell has Motility, ranked below toxin avoidance.
- Balance risks: a Defense-3, Metabolism-3 herbivore drops from 12.5 to 8 px/s. Fleeing cuts hunter income when the apex already ends at 0.0.
- Test plan: the conformance drain cases change (a solo cell runs at ×1.176: "alone" × "searching") and must be recomputed, not loosened; pref.js, heading away from a predator, and both orderings of two predators.
- Effort: M. Three coupled rules and a re-baseline.
- Kill criterion: bites per run fall below 50 (baseline 102) with no gain in herbivore survival.

**PRD F — Contest rule**

- Problem: mutual-menu pairs trade bites (49/49 in the probe). The author wants one winner.
- Player-visible change: one cell strikes and the other breaks off.
- Mechanism: at L319, if `canEatCell(prey,c)` and `power(prey)>power(c)`, then `c.cd=max(c.cd,STUN)` and no strike. Otherwise strike and set `prey.cd=max(prey.cd,STUN)`. `STUN=1.5`; `power=c.e*(1+.15*pred)*(1+.2*def)`. Optional flag `conserveBite`: payout capped at the prey's pre-bite energy × PRED_GAIN.
- Balance risks: the victim was ready to strike back in only 1.1 of 102 bites per run, so the same-frame case is rare; most of the effect is the stun. `conserveBite` removes about 615 energy per run of hunter income. Default it off.
- Test plan: conformance, an equal pair leaves exactly one cell damaged, and the higher-power cell wins from both list orders.
- Effort: S.
- Kill criterion: mixed.js shows omnivore mean cells down more than 0.4 at 16 runs.

**PRD G — Shelters**

- Problem: doc L278 states the middle classes need a real asymmetry.
- Player-visible change: a Shelter tool. Cells inside cannot be bitten and cannot bite.
- Mechanism:
  - `zones=[{k:'shel',x,y,r:38}]`, `SHEL_MAX=4`, `SHEL_CAP=4` (the nearest four are protected).
  - `SHELTER_OK={herbivore:1,omnivore:1,secondary:1,apex:0}`.
  - `sheltered(o)` is checked at L310 and L317.
  - No seeding inside (L292).
  - A threatened cell with Sensing steers to a shelter in range.
  - A twelfth bar button.
- Balance risks: it protects herbivores most. The costs are the cap and the absence of plants inside.
- Test plan: conformance, a bite is refused inside, the fifth cell is not protected, an apex is not protected; ui.js, the tap places a zone and the bar is still two rows at 390 px (this needs a real browser check; the stub cannot measure it).
- Effort: M.
- Kill criterion: niches alive at the end do not rise by at least 0.4 over the mixed.js baseline at 16×150 s (doc baseline 1.75).

**PRD H — Plant growth, local spread, fruit**

- Problem: plants are identical `{x,y}` pellets seeded uniformly (L292). The omnivore has no income of its own (doc L281).
- Player-visible change: plants ripen, cluster, and drop fruit.
- Mechanism:
  - Pellet `g` goes 0 to 1 over `GROW_T=20` s; value ×(0.4+0.6g) at L379.
  - `SPREAD=.5` of seedings land within 30 px of a ripe plant.
  - A ripe plant drops a fruit every `FRUIT_T=15` s.
  - `FRUIT_YIELD={herbivore:.5,omnivore:1.5,secondary:.5,apex:0}`.
  - PREF.omnivore gains `fruit:0` (plant becomes 1).
  - The literals 30 (L292) and 60 (L566) become `CFG.PLANT_CAP`.
- Balance risks: unripe grazing lowers world income; patches concentrate herbivores.
- Test plan: conformance, value at g=0 and g=1, fruit yield per class; pref.js, an omnivore takes fruit over a plant. The doc's PREF bullets must change in the same commit or the parser at conformance.js L341–366 fails.
- Effort: M to L. A new pellet kind touches `tierOf`, steering, eating and drawing.
- Kill criterion: omnivore mean end cells do not rise by at least 0.4, or herbivore extinctions rise.


SEQUENCING

Phase 1 is modularity in place, not a file split. Every later idea needs a balance comparison, and today that is impossible: unseeded runs, no exit code, 24 of 28 mutants surviving. The file split buys none of that.

1. PRD A, plus the Part 1 fixes (L310, L429, L506, tox clamp, L379).
2. PRD C, then PRD B. Depends on `CFG`.
3. PRD D, then E, then F, one at a time behind FEAT flags, each measured with mixed.js. Depends on phases 1 and 2.
4. PRD G, then PRD H. Depends on the zone list, `CFG.PLANT_CAP` and the class chart.
5. `sees()` and `DETECT`, alarm, the `GENES` table, defense variants (spines), spear, mimicry, hibernation. Depends on phase 4 for smell and camouflage to mean anything.
6. Optional: maturation and eggs, webs.


CONFLICTS AND COMPOUNDING

- PRD D × PRD E: both remove energy. Together they likely collapse the world at Seeding 40.
- Hibernation × POP=70 × PRD D: sleepers hold population slots.
- Shelters × camouflage × spines × avoidance: four anti-predation layers on a web with 0.0 apex. Ship one at a time.
- Safety in numbers × the crowd penalty (L359) × cooperation pressure (L400).
- Spines × secreted toxins × poison: one and the same change at L328.
- Organs × capabilities: duplicates.
- Mimicry × "Shape is class" (doc L138).
- Spear × `dscore`'s tool term (L158) and the `(1−bias)` factor (L402).
- Loss mutation × the class ratchet (L175).
- Webs × shelters: share one `zones[]`.
- Fruit and eggs × PREF: every new item kind needs a row per class, or it lands at tier 9.
- Alarm × non-kin cooperation: a predator in the cooperation network would hear it.
- Local spread × the Seeding box: it stops being a pure income knob.


ARCHITECTURE VERDICT

Keep one shipped HTML file permanently. Keep one source file through phases 1 and 2. Split the source at phase 3, with a build step that writes the same single file.

The reason is the phone. `<script type="module">` does not load from file://. Whether a classic `<script src>` sibling loads when the file is opened from Android's Files app (content://) is UNVERIFIED; the spike is a two-file page opened on the Pixel 8.

Layout after the split:

```
src/shell.html           markup, CSS, a script placeholder
src/sim/rng.js           seeded rnd, R
src/sim/config.js        CFG, PARAMS, FEAT, PROFILES
src/sim/tables.js        CAPS, NM, REQ, COL, POS, PROF, EATS, PREF, PLANT_YIELD,
                         STRIKE, PIERCE, CARRION_GAIN, PREY_VALUE, SPAWN_GENOME
src/sim/lineage.js       lins, farHue, newLineage, newRoot, lindist, isKin
src/sim/cell.js          mk, dscore, clsFrom, diet, profw, can, rad, lv, give, divide, learn
src/sim/world.js         init, spawnCell, sample, events, W/H as plain fields
src/sim/step.js          the phase functions
src/sim/features/*.js    one file per FEAT flag
src/ui/draw.js           draw, drawSel, bodyPath, tri
src/ui/panels.js         renderInsp, renderTree, ui, drawChart
src/ui/input.js          pointer handler, buttons, bindParam
src/ui/main.js           rs, loop
build.js                 node, no dependencies: concatenates in that order into one
                         <script>, writes cellz-game.html
```

- **Module boundary:** nothing under `sim/` touches `document`, the canvas or `performance`.
- **Harness loading:** a `harness/load.js` runs the concatenated `sim/` files in a vm with no DOM stub and returns the namespace. ui.js keeps its stub against the built HTML.
- **Phone:** unchanged; copy the one built file.

Migration order and what breaks:

1. Exit code and seeded RNG. Nothing breaks.
2. `CFG`. Breaks the `consts` and setter hooks at conformance.js L12–16 and ui.js L7–13, and the box tests.
3. Events and W/H as fields. Breaks nothing asserted; the toast stub becomes unnecessary.
4. Phase functions and FEAT. Guarded by the golden trace.
5. Physical split. Breaks extract.js (replaced by build.js), the `.replace('init();requestAnimationFrame(loop);'…)` hook in all three suites, and ui.js's `<script>` regex (L5).


CUT LIST

- Hearing, touch: no mechanism distinct from what exists.
- Taste, secreted toxins: only if both are built together.
- Five senses as separate capabilities: BUDGET dilution.
- Organs as a system: capabilities already are organs.
- Safety in numbers: buffs the dominant class.
- Harpoon, poison: duplicates of spear and bite.
- Engulf: contradicts `rad()`.
- Sexual dimorphism: population too small.
- Spores, pollination, plant evolution: pellets have no identity or genome.
- Commensalism, cell-on-cell parasitism: already emergent or duplicated.
