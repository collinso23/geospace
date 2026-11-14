# Build order step 8b: lab round five (light-speed fixes, spawn controls)

> **Status (2026-11-14):** approved. Saved as `~/.claude/plans/step8b-lab-round-five.md`
> and copied to `design/GAME_01_LAB5_PLAN.md` (if the two differ, the newer wins). The brainstorm's
> *Build order* › *Reshaped 2026-11-14* names this step; decision 37 describes the spawn controls.

## Context

**Why now:** steps 9 and 10 are tried in the lab first, and the lab has two gaps.
1. **Light speed.** In the operator's lab, Anomaly α was already moving at about 200,000 units/s
   when light speed (1,000) was switched on. The guard for an impossible speed gave it
   near-infinite momentum, rounding then threw away the edge's push, and it flew off for good. The
   lab also starts with light speed off, though the game has run at 100 since step 8, and its box
   still says "no light-speed effects (the game)".
2. **Spawning.** The lab's Spawning switch only runs the game's settings (`labView.ts:202`). The
   operator wants to adjust, randomize and toggle what spawns, how many, how often, where and for
   how long.

**What this step is:** lab only (dev server, `?lab`). Nothing in the game changes, so there is no
rules bump: the golden v36 entry must still pass.

**Agreed (2026-11-13 and 14):**
- the three light-speed fixes (decision 1 of *Galaxies, crossing the edge and multiplayer*);
- the spawn controls (decision 37): a Spawning section in the Force lab, folding by group; each
  number a field with "draw at random" from a seed; entries and checks on/off; one button resetting
  to the game's values; Save as keeps them.

## Choices in this plan (recommended; say if you'd rather otherwise)

1. **A body over light speed is slowed to 99% of it** when light speed is switched on or lowered,
   and the lab says so ("Anomaly α was faster than the new light speed: slowed to 0.99 of it").
2. **Spawn settings apply on an Apply button,** as one Undo step, rather than live on every field.
   An "unapplied changes" note shows until then.
3. **The scenarios that use "the sector's own laws" switch to light speed 100:** `sandbox` (which
   the lab opens with), `empty` and `scatter`. The rest are physics checks and keep their own laws.

## Build

### Part 1. The light-speed fixes (lab only, no rules change)

**The sim** (`src/sim/world.ts`, `src/sim/labView.ts`):
- **`World.labSetLaws`:** under a finite light speed, every sighting and ship at or above it is
  slowed to 0.99 of it (direction kept). It returns who was slowed; `runLabOp`'s `laws` op tells
  the client as the lab tells refusals (`commandResult`, "lab: …").
- **Refused at or above light speed** (`applyEdit`): a `velocity` edit, an `add` whose bodies carry
  a velocity, and an `orbit` whose circular speed would reach it. A scenario that starts any body at
  or above it is refused on `load`.

**The client** (`src/client/lab/selected.ts`, `src/client/lab/lab.ts`):
- **Push** refuses a speed at or above light speed with a toast before sending; its field's top is
  light speed when one is set.
- **The Laws section:** the box reads "no light-speed effects (Newton's motion)"; its tip and the
  slider's say the game's light speed is 100; the slider shows 100 when light speed is off (not
  1,000); the note under it says what light speed does (nothing reaches it, clocks slow, Spin; no
  light delay yet, so partial physics).

**Scenarios:** `sandbox`, `empty` and `scatter` take light speed 100, their notes saying so.
Their tests are re-run and any expectation that moves is re-set with its reason in the note.

**Tests** (a new `tests/labLight.test.ts`):
- switching light speed on (1,000) with a body at 205,000 slows it to 990 and says so; a body below
  is untouched;
- lowering light speed below a body's speed slows it too;
- `velocity`, `add` and `orbit` at or above light speed are refused; below, accepted;
- a scenario starting a body at or above its light speed won't load;
- every file in `lab/scenarios` starts its bodies below its own light speed (`scenarios.test.ts`).

**Commit:** "Lab: nothing set moving at or above light speed, and the lab starts at the game's 100".

### Part 2. Spawn controls (lab only, no rules change)

**The settings** (a new `SpawnSettings` in `src/shared/lab.ts`; helpers in a new
`src/sim/labSpawn.ts`):
- **A. How many and how often:** alive at the start, fewest alive, most alive, the gap between new
  sightings and its spread, and a spawn seed (default: the world's).
- **B. Where and how fast:** the spawn zone's radius (up to the edge), clear of ships, apart from
  other sightings, and the arrival speed range (below light speed).
- **C. How long they last:** the lifetime and its spread, the fading warning, and how much each
  watching ship, the Anchor's hold and the floor slow a clock.
- **D. What appears:** the recipe's entries, each on or off, with its weight, standard size and
  numbers (a value or a range on the family's own grid; triad flows and clouds by their reach);
  size variation; the opening (every entry once first) on or off; any rule family added as an entry
  at its default numbers; added entries removable.
- **E. The check at spawn:** on or off; per entry its redraws, clear views and share, and the
  triad flows' chaos and weight checks.
- **Limits** (`SPAWN_LIMITS` in `labSpawn.ts`), used for checking and for "draw at random": for
  example most alive 1–20, the gap 5–1,800 s, the lifetime 10–7,200 s, arrival below light speed,
  and the family's own limits and grid steps for numbers (`RuleNumber` in `ruleFamilies.ts`).
- **`gameSpawnSettings()`:** the game's values, from `SECTOR_01.life` and `SECTOR_01_RECIPE`.
  **`lifeOf(settings)`** turns them into a `SectorLife`; **`settingsProblem(settings, c, edge)`**
  says what's wrong (for example "fewest alive can't be more than most alive"), or nothing.

**The sim, game paths unchanged** (`src/sim/lifecycle.ts`, `src/sim/world.ts`):
- **`SectorLife`** gains optional lab fields (spreads, size variation, clock factors, opening, check,
  seed). Absent, every draw and constant is exactly today's (`rng.range(0.85, 1.15)` and the rest
  untouched), so the game and the golden hash don't move.
- **`SightingSource`** takes options: the opening on or off, the check on or off, and the ids
  already taken (so a rebuilt source never repeats one). **`objectTraits`** takes the check flag and
  size variation, both in its cache key.
- **`clockRate`** takes the clock factors (defaults today's constants); the fading warning likewise.
- **`World.labSetSpawnSettings(settings | null)`** keeps the lab's settings (null: the game's). If
  spawning is on, the sector's life becomes `lifeOf(settings)` and the source is rebuilt, counting
  its draws from zero. **`labSetSpawning(on)`** uses the kept settings. The clock factors apply to
  every sighting in the lab world, spawning or not.
- **Undo and Save as stay exact:** `scenarioFromWorld` saves the settings (`Scenario.spawn`) and the
  draws from the current source (`Scenario.spawnDrawn`); `scenarioSector` and `startSpawning` skip
  that many on reload. `LabState.spawn` carries the settings, so the panel shows them after a load
  or Undo.

**The lab** (`src/sim/labView.ts`): a new edit, `spawnSettings`, checked by `settingsProblem` and
refused with its reason; the `spawning` edit uses the world's settings.

**The panel** (a new `src/client/lab/spawn.ts`, mounted in `lab.ts`'s Add section in place of the
Spawning box):
- **A Spawning section** with the on/off box, then sub-sections A to E, each folding and remembered
  (`panel.section`).
- **Every number** is a field with a tip; ranges are two fields; entries and checks are boxes.
- **Draw at random**, per group, from the panel's seed and a counter (`forkRng`, as Scatter and
  Draw another do), within the limits.
- **Apply** (one Undo step), **Reset to the game's values**, and an "unapplied changes" note.
- **The entries list:** one row each (on, label, weight, size, Numbers… to unfold its numbers);
  "Add entry" with a family picker; Remove on added entries.
- The summary line on the folded section says what's set (for example "8 alive · every 20 s · 3
  of 14 entries").

**Tests** (`tests/labSpawning.test.ts`, extended):
- the game's settings give exactly today's spawns (same ids, places and clocks as now);
- most alive 8 and a 20 s gap fill to 8; only the ring of 5 on gives only rings; the opening off
  starts by weight; the check off keeps first draws;
- a spawn seed changes the sightings, the same seed repeats them;
- arrival, lifetime and clock settings take effect;
- bad settings are refused with a reason (fewest above most, no entry on, arrival at or above
  light speed, a number off its family's limits);
- Save as and Undo pick up exactly with custom settings, before and after a mid-run change;
- the golden v36 entry still passes.

**Docs:** `lab/README.md` (the Spawning section, the new scenario fields `spawn` and `spawnDrawn`,
light speed's default).

**Commit:** "Lab: spawn controls: how many, how often, where, how long and what appears".

### Records
- **The brainstorm:** its pin (step 8b done, next step 9), to-do 21, and decision 37 marked built.
- **This plan's Progress,** and its copies.
- **Memory.**

## Reused
- **Lab edits and Undo:** `applyEdit` and `runLabOp` (`src/sim/labView.ts`); `scenarioFromWorld`
  and `scenarioSector` (`src/sim/scenario.ts`); the panel's `section`, `row`, `num`, `boxed`,
  `rowName` and `button` helpers (`src/client/lab/lab.ts`).
- **Spawning:** `SightingSource`, `objectTraits`, `spawnPlan`, `spawnGap`, `clockRate`
  (`src/sim/lifecycle.ts`); `drawNumbers`, `baseNumbers`, `triadNumbers`, `cloudNumbers`
  (`src/sim/recipe.ts`); `spawnProblem` (`src/sim/spawnCheck.ts`).
- **Numbers:** each family's `RuleNumber` limits and steps (`src/sim/ruleFamilies.ts`), and the Rule
  section's sliders and seeded Draw another (`src/client/lab/selected.ts`).
- **Light speed:** `lorentzFactor` (`src/sim/physics.ts`).

## Risks
- **Game paths must not move:** every new option defaults to today's exact draw. The golden test
  and the existing spawning tests guard it.
- **A rebuilt source** must never repeat an id or break Save as: ids taken are passed in, and draws
  are counted per source.
- **The panel is large:** groups fold, and the entries list keeps each entry to one row until its
  numbers are unfolded.

## Verification
- **`npm run check`** after each part; the golden entry for v36 unchanged.
- **Browser** (`verify-in-browser`, `game-test` on 5174, my own tab at `?lab`):
  - the lab opens on `sandbox` at light speed 100 (the status line says "c 100");
  - Push at 150 is refused with a toast; with light speed off, push a body to 300, switch light speed
    back on, and it is slowed to 99 with a toast;
  - Spawning: most alive 8, a 15 s gap, only the ring of 5 on, Apply: rings arrive until 8; Undo
    puts the game's values back; Reset to the game's values;
  - no console errors; one screenshot; close the tab and bring the operator's tab back to the front.
  - Save as is checked by the tests, not the browser (it would write a file into `lab/scenarios`).
- **Commits:**
  1. this plan: "Record step 8b's plan: lab round five";
  2. Part 1;
  3. Part 2;
  4. the records.

  Nothing is pushed. Today's uncommitted design notes (the brainstorm and `CLAUDE.md`) go in with
  the plan's commit, or first on their own if you prefer.
