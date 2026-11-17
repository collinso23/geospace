# Build order step 2: the catalogue becomes families (rules v26 and v27)

> **Status (2026-11-12):** built, rules v27. Saved as
> `~/.claude/plans/step2-catalogue-families.md` and copied to `design/done/GAME_01_FAMILIES_PLAN.md` (if
> the two differ, the newer wins). It refines the build order guide's *Step 2*
> (`design/GAME_01_BUILD_ORDER_PLAN.md`) against the code.

## Context

Step 1 taught the classification to read any shape. Step 2 makes everything in the game a rule-family
body. Today's nine catalogue objects (`src/content/catalog.ts`) become settings of families, drawn by a
sector **recipe** with numbers on a grid, so "the same object" is the same family and numbers (agreed
2026-11-12). The look-alike puzzles depend on today's nine, so they stay exactly as they are. The
operator chose four new objects for the starting sector (2026-11-12): a **cube**, an **icosahedron**,
a **rectified tesseract** (32 corners, 96 edges, no name) and **two locked rhythms** (a loop in two
directions). Settling points wait for step 7, because their shape changes after they appear.

## What the code showed (2026-11-12)

1. **Mirror polytopes weigh and move exactly as today's.** A regular polytope's spread is the same in
   every direction, so its spin energy (`polytope24.ts:97`), its scale and so its weight don't depend
   on how its corners are turned. Each sighting also gets a random frame (`world.ts:268`), so its
   shadows are just as varied. Only individual worlds change, which is fine with a rules bump.
2. **A ring is already today's Lorenz-96.** `ringFlow {N, F}` builds `new Lorenz96(N, F, 0.5)`, the
   same model as `lorenz96 {N, F, timeScale: 0.5}` (`create.ts`).
3. **Today's torus and loop fit no family.** `TorusFlow` and `PeriodicOrbit` (`flows.ts`) live in 5 or
   6 dimensions, while k coupled rhythms live in 2k. So a fifth family wraps them unchanged.
4. **Old defaults differ.** Polytope ids default to spins 0.31 and 0.17, mirrors to 0.27 and 0.19,
   so migration writes every number explicitly.
5. **The rate sliders already hide** on family bodies (`rateSpecs` returns `[]`). The `motion` edit
   (`world.ts:1653`, `withRates` → `takeMotion`) keeps a body's place in its motion; a `rule` edit
   rebuilds it from the start. Every model has `takeMotion`, so the `motion` edit can serve family
   numbers that only change rates.
6. **62 uses of the old ids** sit in 24 scenario files, about 60 in tests, and the fixtures, scripts
   and lab. The golden demo uses `FIXTURE_01` (a 24-cell and a Lorenz-96, no gravity).
7. **Clear views**: `tests/puzzle.test.ts:50` requires 18–55% clear random views per catalogue object;
   `scripts/clarity-survey.ts` is read-only and measures it.

## Build

### Part 1. The winding-paths family, and rates that keep their place (lab only; no rules change)
- **`phaseFlow` in `RULE_FAMILIES`** (`src/sim/ruleFamilies.ts`), label "Winding paths", radius 30:
  - **numbers:** `paths` (whole, 1–2: a loop or a torus), `w1`, `w2` (0.05–1, step 0.005; base 0.21
    and 0.34), `faint` (0–0.5, step 0.01; base 0), `period` (10–120 s, step 0.5; base 40);
  - **in use:** `numbersInUse` gives `paths` and `period` for a loop, or `paths`, `w1`, `w2` and
    `faint` for a torus;
  - **the rule:** steady phases wound on a torus (or one closed knot) and lifted into 5 dimensions, or
    6 with a faint one;
  - **`buildModel`** (`src/sim/anomalies/create.ts`): a loop is `PeriodicOrbit(2π/period)`, a torus
    `TorusFlow(w1, w2, faint)`;
  - **`ruleLabel`:** "a loop closing every 40 s", or "a torus winding at 0.21 and 0.34 rad/s (faint
    0.37)".
- **Rate numbers:** a `rate: true` flag on `RuleNumber` for the numbers that only change rates, so a
  change keeps the body's place: spins (`omega1`, `omega2`), `w1`–`w4`, `K`, `F`, and phaseFlow's
  `w1`, `w2` and `period`. Structural numbers (counts, angles, `off`, `N`, `paths`, `faint`) still
  rebuild.
- **`src/sim/labRates.ts`** becomes family-aware:
  - `rateProblem(generator, params, rates)`: every key must be a rate number of the family, and
    `ruleProblem` must accept the result;
  - `kindLabel` becomes `ruleLabel`;
  - `turnTime` stays;
  - the catalogue parts go in Part 2.
- **`src/client/lab/selected.ts` Rule section:** a rate number's slider sends `{kind:'motion', id,
  rates}`, and a structural number sends `rule`, as now.
- **Tests:**
  - `tests/ruleFamilies.test.ts`: phaseFlow builds today's torus and loop exactly (same corners,
    `n`, energy);
  - a `motion` edit on a ring's F keeps its state;
  - `faint` crossing 0 is a rebuild.
- **Commit:** "Lab: the winding-paths family, and rule numbers that keep a body's place".

### Part 2. The recipe replaces the catalogue (rules v26: the same nine objects)
**New `src/content/recipes.ts`:**
- **`RecipeEntry`:** `{label, family: FamilyId, weight, radius, numbers: Record<key, number | [lo, hi]>, hard?}`.
- **`CLASSIC`:** the nine as family settings, with today's ranges on each number's grid:

  | Today | Family setting | Ranges |
  |---|---|---|
  | 24-cell | mirrors 3·4·3, off 1 | spins 0.28–0.34, 0.15–0.19 |
  | tesseract | mirrors 4·3·3, off 1 | 0.24–0.30, 0.17–0.21 |
  | 16-cell | mirrors 4·3·3, off 8 | 0.21–0.25, 0.26–0.32 |
  | 5-cell | mirrors 3·3·3, off 1 | 0.32–0.38, 0.19–0.23 |
  | Lorenz-96 N 5 and N 6 | ring, N 5 or 6 | F 7.6–8.4 |
  | torus, and torus with a faint direction | phaseFlow, paths 2, w 0.21/0.34 and 0.19/0.31 | faint 0 and 0.37–0.41 (the tori keep their rates) |
  | loop | phaseFlow, paths 1 | period 36–44 s |

- **`SECTOR_01_RECIPE`** holds the nine (weight 1 each). `CatalogEntry` becomes `RecipeEntry`, and
  `src/content/catalog.ts` is deleted.

**Drawing (`src/sim/lifecycle.ts`, `src/sim/sectorGen.ts`):**
- **`objectTraits(seed, i, entry)`** draws each range on its grid from `forkRng(seed, 'object/'+i)`:
  `lo + step·k`, rounded to the step, plus the size as now.
- **`identity`** becomes `family:key=value,…`, over `numbersInUse` sorted by key. Repeats share it,
  and `knownSame` (`world.ts:1415`) is unchanged.
- **`SightingSource`** keeps its opening (every entry once, shuffled).
- **`generateSector`'s no-life path** (the fixtures) uses each entry's base numbers.

**One way to make everything:**
- **Generator ids:** `GeneratorId` (`src/sim/anomalies/spec.ts`) keeps only the five families.
  - Remove the old cases, `POLYTOPE` and the old reveals from `create.ts`.
  - `revealFor` handles families only: `ruleLabel`, then `family.rule`.
  - The model classes stay, used by the families and by tests.
- **Migration:** a scratch script rewrites every `lab/scenarios/*.json` and the fixtures in
  `src/content/sector01.ts` with the mapping above, writing old defaults explicitly (spins 0.31 and
  0.17 when missing). Tests and scripts use `CLASSIC`:
  - scripts: `scripts/sweep.ts` and `scripts/clarity-survey.ts`;
  - tests: anchor, gravimeter, labEdits, labMotion, lifecycle, logbook, lookalikes (classes only),
    physics, puzzle, quickscan, sector, session (its hidden-spec list), shipsGravity, survey,
    variation.

**Lab, enough to drop the catalogue** (`src/shared/lab.ts`, `src/sim/labView.ts`,
`src/client/lab/*`):
- **The `kind` edit goes.** The Kind menu lists the recipe's entries ("tesseract · sector") and the
  families, and either choice sends `rule`.
- **The catalogue rate sliders go** (the "Size and motion" section keeps Size). Rule-section sliders
  are shaded by the recipe's range when the body matches an entry's fixed numbers
  (`recipeEntryFor`).
- **Add/Place, Scatter and Weight:** they draw from the recipe, and Weight compares against the
  entry's radius, or else the family's.
- **Labels:** the hard-coded `kindNote` goes. The Bodies panel's kind column uses `ruleLabel`.

**Bump `RULES_VERSION` to 26.** The golden entry comes from the migrated `FIXTURE_01`.

**Tests:**
- **`tests/variation.test.ts`:** numbers within their ranges and on their grid; repeats share them;
  the polytopes' counts; the loop's 36–44 s; the faint torus.
- **`tests/puzzle.test.ts`:** each classic entry keeps 18–55% clear views.
- **`tests/labTruth.test.ts`:** every entry confirms under its `ruleLabel`.
- **`tests/lifecycle.test.ts`:** identity strings.
- **`tests/labMotion.test.ts`:** rewritten for family rate numbers.
- **The scenario expectations** (Kepler, weighs and others) must hold unchanged. That proves the
  weights and motion matched.

**Commit:** "The catalogue becomes rule families: one recipe, numbers on a grid".

### Part 3. Four new objects, weights and the check at spawn (rules v27)
- **Recipe entries** (weight 0.5 each, so they turn up less often):
  - cube: mirrors 4·3, off 1, radius 22;
  - icosahedron: mirrors 3·5, off 1, radius 22;
  - rectified tesseract: mirrors 4·3·3, off 2, radius 24;
  - locked rhythms: rhythms 2, w 0.2 and 0.3, K 0.18–0.25 (always above the 0.1 that locks them),
    radius 30.
- **Weights:** `SightingSource` picks by weight after the opening.
- **New `src/sim/spawnCheck.ts`, `acceptable(def)`:**
  - **builds** the model (`createModel`, phase 0);
  - **requires:**
    - a finite scale;
    - energy above a floor (it moves, so it has weight);
    - `n ≤ SENSOR_DIM`;
    - readable: the best of 24 views from `forkRng(seed, 'check/'+i)` reaches `CLEAR`
      (`viewClarityOf`), unless the entry is `hard`;
  - **if rejected:** `objectTraits` redraws, up to 8 times, then falls back to the base numbers.
- **The clear-view check:**
  - **Measure:** `scripts/clarity-survey.ts` reads the recipe, so it can measure the four; each must
    show 18–55% clear random views, as today's do.
  - **Act on it:** one that fails is dropped from the recipe and reported.
  - **Keep it:** the puzzle test covers every entry.
- **Bump `RULES_VERSION` to 27**, and add a golden entry.
- **Tests:**
  - `tests/spawnCheck.test.ts`: it refuses a ring at rest and a 600-cell; it accepts every entry;
  - `tests/labTruth.test.ts`: the cube and icosahedron are named, the rectified tesseract
    described, and the rhythms a periodic orbit in 2 dimensions;
  - `tests/logbook.test.ts`: every entry's kind differs from every other entry's;
  - weighted picks are deterministic.
- **Docs:**
  - `README.md`: thirteen objects, made by rules;
  - `docs/INSTRUMENTS.md`: sightings come from a recipe, and the reveal is the rule and its numbers;
  - `docs/PROTOCOL.md`: `kind` is gone, and `motion` covers family rate numbers;
  - `lab/README.md`: Kind, Rule shading, the removed rate table, Add/Scatter, and the scenario list's
    family names.
- **Rule maps:** regenerated (`npm run rulemap -- all`).
- **Commit:** "Four new objects in the starting sector, drawn by weight and checked at spawn".

### Records (end of step)
- The brainstorm: pin, to-do 21 (step 2 done), findings.
- The plan's Progress note and its copy.
- Memory.

## Reused, not rewritten
- **Models:** `RigidShape` and `wythoff` (mirrors); `Lorenz96`; `TorusFlow` and `PeriodicOrbit`;
  `CoupledRhythms`.
- **Family helpers:** `ruleProblem`, `ruleLabel`, `numbersInUse` and `ruleDefaults`
  (`src/sim/ruleFamilies.ts`).
- **The motion path:** `withRates`, with `takeMotion` and `labSetMotion` (the `motion` edit).
- **Readings and randomness:** `viewClarityOf` and `CLEAR` (`instruments/projection.ts`);
  `forkRng`; `labTruth`.
- **Scripts:** `scripts/clarity-survey.ts` and `scripts/rulemap.ts`.

## Verification
- **Checks:** `npm run check` after each part. Part 1 leaves the golden unchanged; Parts 2 and 3 add
  v26 and v27.
- **Part 2 proves the migration kept the game:**
  - every scenario expectation holds;
  - the clear-view shares of the nine stay in the band;
  - every entry confirms with perfect instruments.
- **Part 3:** the clarity survey's numbers for the four new objects, reported.
- **Browser** (`verify-in-browser`, `game-test` on 5174, a tab of my own):
  - play a fresh world through `window.geometrica` until a few sightings are confirmed;
  - each reveal shows a rule and its numbers;
  - the logbook's first-of-kind marks;
  - in the lab, if opening `?lab` is allowed this time: the Kind menu's recipe entries, Rule
    sliders that keep a ring's place, and the shading;
  - no console errors, one screenshot, then close the tab.

## Progress (2026-11-12)

All parts built, each through the pre-commit hook (427 tests; golden v26 = 4c23ceef, v27 = b2a077e2).
Nothing pushed.

| Part | Commit |
|---|---|
| 0. This plan, recorded | 0a91a69 |
| 1. The winding-paths family, and rate numbers that keep a body's place | bbeda63 |
| 2. The recipe replaces the catalogue (rules v26: the same nine objects) | 327e1ea |
| 3. A new object, weights and the check at spawn (rules v27) | dc2f9b4 |

**Found along the way:**
- **The migration kept the game.** Every scenario expectation held unchanged (Kepler periods,
  weighings, holds), and each of the nine kept its share of clear random views
  (`scripts/clarity-survey.ts`): 24-cell 41%, tesseract 36%, 16-cell 29%, 5-cell 30%, rings of 5 and
  6 32% and 41%, torus 25%, faint torus 24%, loop 46%; no clear view ever read a path wrong.
- **Of the four new objects, only the rectified tesseract passed** the agreed check (clear views
  about as common as today's, 18–55%): 24%, confirmed by description. Left out and reported:
  - **the cube and the icosahedron: 100% clear.** A 3D shape seen in 3D loses nothing, so every view
    shows it whole. Not a fault, just no shadow puzzle.
  - **two locked rhythms: 91% clear, and 7 clear views read the loop wrong.** A finding about the
    coupled-rhythms family: a clear view of a locked pair can misread whether its path closes. It
    stays in the lab until that is understood (the game never draws it).
- **The faint direction is structural now,** not a rate: crossing 0 changes the dimension (5 or 6),
  so it rebuilds the body; the catalogue's slider kept it above 0.01 instead.
- **The lab:** the old `kind` edit and catalogue rate sliders are gone; rates live in the
  Rule section and keep a body's place (the `motion` edit), shaded by the sector's range.

**Checked in the browser** (`game-test`, a tab of my own, closed afterwards; the server stopped; no
console or server errors):
- a fresh world (v27) played through `window.geometrica`: the first sighting was the rectified
  tesseract, confirmed as "Rigid shape · 4D · 32 corners · 96 edges", revealing "mirrors 4·3·3, off 2:
  32 corners, 96 edges" with the mirror rule; the second a ring of 6, confirmed as a chaotic attractor
  in 6 dimensions, revealing "ring of 6 cells, drive F 7.8" (F drawn on the grid) with the Lorenz-96
  rule; both marked first of their kind in the logbook;
- the lab (`?lab`, sandbox): the Kind menu and Add picker list the ten sector objects and the five
  families; the ring's F slider is shaded 7.6–8.4 ("what the sector draws for the Lorenz-96 ring of
  5"); F set to 9 applied with no refusal (the Kind menu then shows "rule: Ring"); Kind → "tesseract ·
  sector" made it "mirrors 4·3·3, off 1: a tesseract", its spins shaded by the tesseract's range.

**Decided and found after step 2 (2026-11-12):**
- **3D shapes stay out (operator):** anomalies are 4D and up; a 3D shape wouldn't be strange or hard
  to observe in the known universe. The cube and icosahedron are left out for good.
- **A Witness Frame trapped inside a sighting is expected (operator):** like losing a unit, it stays
  trapped until the sighting fades. A way out comes later, through orbital escape or another
  technology upgrade.
- **Why two locked rhythms misread (investigated, nothing changed):**
  - **Reproduced exactly:** all 7 wrong clear views came from one moment, about 71 s into the body's
    life. The true closest self-repeat was then 0.041, just under the 0.05 line between "closes" and
    "never repeats"; each clear reading adds a small measurement noise (always upward, σ = 0.01 at
    full quality), and it read 0.051 to 0.068, "never repeats".
  - **Why it sat on the line:** a new rhythms body records its first minute from random phases, so its
    60 s trail holds the seconds it spent falling into step. As that part leaves the trail, the
    closest self-repeat slides from 0.127 to 0.004 in about 25 s, crossing the line. Before the
    crossing it reads "never repeats", after it "closes", both right; only near the line can noise
    flip a clear reading.
  - **Why today's flows never misread:** they stay far from the line (rings 0.080–0.369, tori
    0.094–0.107, loop 0.000), and noise only pushes a reading up, so nothing above the line can flip.
  - **Why it is so clear (91%):** locked, the path is one circle in a flat plane, and every shadow of
    a circle is an ellipse, which never crosses itself.
  - **The general gap:** the shadow's closing test has no "too close to call" band (the probe has one:
    ambiguous between 3σ and 4σ). Any path whose closest self-repeat sits within the noise of 0.05,
    such as one still settling or changing, can give a good reading that misleads. In theory even the
    loop could, at low quality (above about 3σ), very rarely.
  - **Recommended fix, when asked:** grade a closing reading weak when its residual is within 3σ of
    the line ("the path almost closes: too close to call"), as the probe does; and start a rhythms
    body's trail after it has fallen into step when the game spawns it (the lab keeps watching it
    lock).
