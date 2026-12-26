# Fable 5.2 — code review + expansion evaluation (PRD input)

You are reviewing a single-file browser game, Primordial (project "Cellz"). The files are on disk:

- `/home/bh/games/cellz/cellz-game.html` — the entire game (HTML, CSS, vanilla JS, no libraries)
- `/home/bh/games/cellz/Cellz-DESIGN.md` — design doc and agent constraints (read this first)
- `/home/bh/games/cellz/harness/conformance.js` (102 assertions), `pref.js` (12), `ui.js` (40),
  `extract.js`, `cellz.js` (extracted script)

Read the doc, then the game source in full, then the harness. Do not modify any file.

## Part 1 — Review of what exists (keep this tight, ~800 words)

1. Correctness bugs: function/line, triggering input, wrong outcome. UI and pointer paths too.
2. Doc-vs-code discrepancies, including stale numbers.
3. Harness reliability: tautological assertions, assertions that survive a broken feature, untested
   behaviour, where the DOM stub hides real browser behaviour.
4. Simulation-model criticisms: dead code paths, knobs with no effect, classes that can never be
   reached or sustained. Mechanism-level, not taste.

## Part 2 — Evaluate the author's expansion ideas, numbered as below

For each numbered group:
- Per sub-item: a one-line verdict — `build` / `build if <condition>` / `cut` — with the reason
  anchored in the existing code (name the table, constant, or function it touches).
- Then, for the group as a whole: the minimum viable shape as concrete data and function deltas
  (constants, tables, new functions, UI rows), balance risks, and test-plan additions to the four
  harnesses. Two to four sentences each. No prose about "adding a system".
- Flag any sub-item that violates the design doc's constraints — one HTML file only, no external
  scripts/fonts/images, no alert/confirm/prompt, no localStorage unless asked, mobile flex layout,
  light and dark mode, data-driven capabilities.
- Ignore an idea only if it is already implemented; if so, say which function already does it.

Output discipline: this is the important part. Full PRD skeletons (Problem · Player-visible change ·
Mechanism with numeric deltas · Balance risks · Test plan · Effort S/M/L with reason · Kill
criterion) for at most EIGHT things total — the ones you judge most load-bearing, chosen across
groups, not the first eight. Everything else gets the one-line verdict and shape.

Then:

- **Sequencing**: a phased plan (1..n) with dependencies. Phase 1 must be the modularity work if
  you think it is a prerequisite; argue it either way.
- **Conflicts and compounding**: pairs of ideas that duplicate, conflict, or would blow up the
  ecology together. Name them.
- **Architecture verdict**: the author asks to restructure away from one HTML file. Give a concrete
  recommended layout (file names, what moves where, module boundaries, how the harness loads it,
  how it still opens from `file://` on a phone), plus the migration order and what breaks in the
  harness per step. If a single file is still right for the first N phases, say so plainly.
- **Cut list**: the ideas you would drop outright, with the reason.

Rules: exact identifiers and line numbers; no invented behaviour; mark UNVERIFIED and say what a
spike would settle; no restating the doc; no cheerleading.

## The ideas (verbatim from the author, grouped only for addressing)

1. **Perception and communication.** Communication between cells. Senses: sight, smell, hearing,
   touch, taste.
2. **Organs.** Organs for senses, reproduction, camouflage, movement, defense, attack, tool use,
   reasoning, communication.
3. **Defense.** Defense types: avoidance behaviour, safety in numbers, shelters in the environment,
   secreting toxins, shells, spines, camouflage. Predators have senses that distinguish prey
   characteristics. Camouflage types: invisibility, mimicry.
4. **Weapons.** Tool use as a capability; weapon types: webs, harpoon, spear, engulf, poison.
5. **Reproduction and offspring.** Protection of immature offspring including eggs; offspring
   maturation stages; division frequency and prerequisites; sexual dimorphism versus self-cloning;
   seeds, spores, pollination, eggs.
6. **Plants.** Plant types, plant evolution, energy value, growth cycle, fruiting.
7. **Genetics.** Genes, mutation, inheritance, exchange.
8. **Symbiosis.** Cooperation, symbiosis, parasitism, commensalism.
9. **Hibernation.**
10. **Architecture and modularity.** Restructure from a single HTML file to whatever structure is
    recommended. Every above functionality should be an option rather than hard-wired, so model
    complexity can be broken down and tested.
11. **Start conditions and settings.** Seed the environment with different organisms at restart;
    save settings; different setting profiles.
12. **Movement and encounters.** Speed of movement should relate to energy burn. Trade-off between
    speed and defense. When two omnivores meet, only one should win. When prey is killed, if there
    is no other food around and there is an energy deficit, and carrion is on the organism's food
    web, it should eat the carrion.
13. **Data and UI.** Informational graphs and data display.
