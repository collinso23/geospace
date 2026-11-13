# Build order step 4: shrinking maps, clouds of a dimension that isn't whole (rules v30)

> **Status (2026-11-13):** approved, building. Saved as
> `~/.claude/plans/step4-shrinking-maps.md` and copied to `design/GAME_01_SHRINKING_MAPS_PLAN.md` (if
> the two differ, the newer wins). It refines the build order guide's *Step 4*
> (`design/GAME_01_BUILD_ORDER_PLAN.md`) against measurements.

## Context

**The aim:** step 4 brings the agreed rule for shape, shrinking maps (iterated function systems). An
anomaly's points come from applying one of a few shrinking maps at random, over and over, and pile
up on a fractal: a cloud with detail at every scale. It brings a new reading, a dimension that isn't
whole (1.58 for a shape made of 3 half-size copies of itself). A still fractal has no motion, so it
turns like the rigid shapes, and that gives it weight (agreed 2026-11-12).

**The operator's choices (2026-11-12, approved 2026-11-13):**
1. **The dimension is read from the shadow, exactly.** The deep scan stays as it is. A direct
   measurement could come later, perhaps as a technology to discover.
2. **Sector 01 gains a 4D and a 5D cloud,** each half as likely as the nine, each world drawing its
   own.

## What measuring showed (2026-11-12, throwaway scripts)

1. **The correlation dimension works in a cloud's own space** (Grassberger and Procaccia 1983).
   - **Accuracy:** with 3,000 points it reads within 0.03 of the true value.
   - **Spread:** 0.01–0.03 between random clouds of the same object.
   - **Cost:** about 30 ms.
2. **A shadow can't read it directly.** A 3D shadow reads low: 2.23 for a true 2.32, 2.67 for 3.03.
   A flat one reads lower still.
3. **The deep scan's own noise pushes it high,** by 0.04 to 0.10, so its honest band would be about
   ±0.15. That is why the operator chose the shadow.
4. **A 3D shadow often shows a cloud's parts apart.** The parts are the first, biggest copies. Share
   of random views, at the merge distance 0.04:

   | Base | Parts | Size 0.30 | 0.35 | 0.40 | 0.45 | 0.50 |
   |---|---|---|---|---|---|---|
   | simplex 4D | 5 | 79% | 60% | 35–50% | 13% | 0% |
   | simplex 5D | 6 | 44–54% | 15–31% | 4% | 0% | |
   | cross 4D | 8 | 48–60% | 25–31% | 4% | 0% | |
   | cross 5D | 10 | 4–23% (0.25: 38–54%) | | | | |
   | cube 4D | 16 | 0% | 0% | 0% | | |

   - **A twist in each map** keeps the share in much the same band.
   - **Size 0.5** makes parts that touch, so they never show apart.
   - **Cube clouds** have 16 parts, which always crowd.
   - So simplex and cross clouds fit the puzzle band (18–55%), and cube clouds stay in the lab.
5. **Seen apart, the parts give the exact dimension.**
   - **Apart in the shadow means apart for real:** a shadow never brings points farther apart than
     they are.
   - **So the copies don't overlap,** and the cloud fills exactly log(parts) / log(1 / size)
     dimensions (Moran 1946, Hutchinson 1981).
   - **The size can be read exactly:** the pair already reads true lengths between things it tells
     apart (step 1's rule).
6. **A cloud weighs 0.35–0.6 of a tesseract at the same spins and size.** Its points sit inside, not
   all on the rim.
7. **The shadow's all-pairs clarity loop** (`projection.ts:229`) would take 4.5M steps a snapshot on
   3,000 points. A grid makes the gap test linear.

**Changed from the guide:**
- **The dimension is no longer measured by `readShadow` with the correlation dimension.** It follows
  exactly from the parts and their size, so the guide's tests (Sierpinski 1.585 ± 0.05 and so on)
  become exact ones.
- **The cloud is seeded by its numbers, not by `def.id`,** so the same object is the same cloud.
- **The lab's dimensions run 2–6,** not 2–5.

## Build

### Part 1. Shrinking maps and the cloud shadow (lab only; no rules change)

**The model:** a new `src/sim/anomalies/shrinkingMaps.ts`, with `class ShrinkingMaps extends
RigidShape` (`anomalies/polytope24.ts:72`).
- **The anchors:** the base shape's corners in `dims` dimensions, from `regularShapes(k)`
  (`shapeNames.ts:89`), looked up by Schläfli symbol:
  - simplex {3,3,…};
  - cross {3,…,4};
  - cube {4,3,…}.

  With `midpoints` on, its edges' midpoints (`edges()`) are anchors too.
- **The chaos game:**
  - each step is x ↦ a + r·R(x − a), for one anchor a picked at random;
  - R turns the 1–2 plane by `twist1` and the 3–4 plane by `twist2`;
  - 50 steps are thrown away, then 3,000 points are kept;
  - each point's part is the map applied last.
- **Seeded from its numbers in use** (`forkRng('shrinking-maps', …)`), so the same family and
  numbers give the same cloud, matching how identity works.
- **Centred on its mean,** then passed to `RigidShape(points, ω1, ω2, 0, 0, [])`. Empty edges skip
  the O(n²) edge search.
- **Overrides:**
  - `structure()` gives `{kind: 'cloud', points, part, parts, ratio}`;
  - `parts()` and `partVelocities()` use a fixed 64-point subset, since the probe's rigidity check
    is O(P²);
  - the turned points are kept for the current angles, so a tick turns them once.
- `StructureShape` (`spec.ts:48`) gains the `cloud` variant.

**The family `shrinkingMaps`, "Shrinking maps"** (`src/sim/ruleFamilies.ts`), radius 24:
- **Numbers:**
  - `base` (whole, 1–3: simplex, cross, cube);
  - `dims` (whole, 2–6);
  - `ratio` (0.2–0.6, step 0.05);
  - `twist1` and `twist2` (0–180°, step 15);
  - `midpoints` (whole, 0–1);
  - then `SPIN`.
- **In use:** `numbersInUse` drops `twist2` below 4D.
- **`ruleLabel`:** "5 maps shrinking to 0.40 toward a 4-simplex's corners, twisted 30° and 0°". The
  Sierpinski triangle and tetrahedron are named when the numbers are exactly theirs.
- **The `rule` text:** the chaos game, and why the parts give the dimension.
- **Wiring:** `GeneratorId` and `FamilyId`, and `buildModel` in `create.ts`.

**The cloud shadow** (`src/sim/instruments/projection.ts`):
- **`Shadow`** gains kind `cloud` and a `part` list that stays in the sim. `castShadow` projects every
  point.
- **`cloudGap(shadow)`:** on a grid of cells 0.04 wide (`MERGE_EPS`), it finds:
  - the closest pair of points from different parts;
  - the points within 0.04 of another part.

  It is linear in the number of points.
- **Clarity:**
  - **parts apart** (gap ≥ 0.04): 0.8 + 0.2 · min(1, (gap − 0.04) / 0.04);
  - **parts touching:** 0.8 × the share of points standing clear of every other part.

  So "clear" means the parts stand apart, and the meter still warms and cools while they overlap,
  which the survey needs. The scale is tuned with `scripts/clarity-survey.ts`.
- **`seenShadow`:** passes the points on but drops `part`, so nothing hidden leaves the sim. Its
  `stacked` list is the points where parts meet, drawn amber as stacked corners are.
- **`readShadow`** gives `{kind: 'cloud', parts, apart, partSize, dimension}` and draws no random
  numbers:
  - **`parts`** is counted as seen: parts whose shadows touch count as one;
  - **only when the parts are apart:** `partSize` (the true size ratio) and `dimension`
    (log parts / log(1/size), to 2 decimals).
- **`viewClarityOf`** returns a cloud's clarity, so the check at spawn and the survey work unchanged.

**Evidence** (`evidence.ts`): a cloud capture is weak when its parts touch ("its parts overlap in
this view") or its clarity is under 0.8. No watch is needed.

**Classification** (`classify.ts`, `protocol.ts`):
- **Types:**
  - `StructureReading` gains the cloud variant;
  - `FacetForm` gains `cloud`;
  - `FacetKey` gains `parts`, `partSize` and `fillDimension`.
- **Form and motion:** form `cloud` rests on the structure and the dynamics, since a cloud turns
  rigidly. Its motion is "turns rigidly".
- **Facets:** the parts, their size and the dimension it fills, each resting on the structure slot.
- **A new rule, `self-similar-cloud`:**
  - **confirmed:** "Self-similar cloud · 4 dimensions · 5 parts at 0.40 · fills 1.76 dimensions";
  - **provisional:** "a cloud in 4D";
  - **kind:** `cloud/4D/5p/0.40`.
- **The logbook's contradictions** (`logbook.ts:107`) compare parts and size exactly.
- **`labTruth`** works as it is.

**Tests:**
- the same numbers give the same cloud; another twist gives other points with the same parts and
  size;
- the grid's gap equals a brute-force gap on small clouds;
- a view with the parts apart reads the exact parts, size and dimension;
- a view where they touch is weak, with stacked points and fewer parts seen;
- no part list leaves the sim (`tests/session.test.ts` leak check);
- perfect readings confirm a 4D simplex cloud at 0.35 as "5 parts at 0.35, fills 1.53 dimensions";
  a cube cloud stays provisional;
- Save as and Load resume exactly;
- the golden hash is unchanged.

**Commit:** "Lab: shrinking maps, clouds whose parts give a dimension that isn't whole".

### Part 2. Drawing clouds, and the rule map (lab only)

**Drawing:**
- **`render/anomalies.ts`:**
  - a cloud is a `THREE.Points` with the glow sprite, and no frustum culling (its extent changes as
    it turns);
  - its point size is a new setting, `view.cloudPointSize` (`ui/framework/settings.ts`);
  - `store.ts` interpolates clouds as it does corners.
- **The plate** (`plates/plate.ts`):
  - dots, up to about 1,200, thinned evenly;
  - the caption "parts seen apart" or "some parts overlapped";
  - the Shadow cell "5 parts · 0.40".
- **The logbook thumbnail** (`ui/logbook.ts:48`): the same, with about 300 dots.

**Wording:**
- `slotText`, `truthText` and `readingNotes`;
- the Lens line (`companionLines.ts`, chosen in `companion.ts:104`);
- a field-guide note for parts that overlap (`fieldGuide.ts`);
- the event text (`world.ts:1283`);
- the Ships page (`shipGuide.ts`);
- the logbook's form filter (`ui/logbook.ts:194`);
- `shared/facets.ts` (form `cloud`, and a `parts` filter);
- the agent help (`agentApi.ts:61`, `:141`).

**The lab's Rule section** (`client/lab/selected.ts`):
- words for base, ratio and twist;
- Draw another works for shrinking maps too, on the sector's reach.

**The scenario** `lab/scenarios/clouds.json`, which is also a test: a 4D and a 5D cloud.

**The rule map,** `npm run rulemap -- maps` (`scripts/rulemap.ts`):
- **It covers:** base × dims 3–6 × size 0.2–0.5 × four twist pairs, with midpoints off and on.
- **It reports, for each:**
  - the share of 96 views with the parts apart;
  - the dimension;
  - the weight, against the tesseract and the ring of 5;
  - the faintest direction a deep scan would hear;
  - the build time.
- **It writes** `lab/rulemaps/maps.{json,csv,html}`.
- **From it, a base setting each for 4D and 5D:**
  - parts apart from 30–45% of 96 views;
  - passing their entry's own check;
  - pinned in tests.

**Commit:** "Lab: drawing clouds, and the shrinking-map rule map".

### Part 3. A 4D and a 5D cloud in Sector 01 (rules v30)

**The entries** (`src/content/recipes.ts`): "self-similar cloud, 4D" and "self-similar cloud, 5D".
- **Weight:** 0.5 each.
- **Numbers:**
  - `base` 1–2 (simplex or cross);
  - `ratio` 0.25–0.45;
  - twists 0–90°;
  - `midpoints` 0;
  - spins as the mirrors'.
- **The check:** `clearShare` 18–55%. `redraws` is set from the map's pass rate, and the entry's base
  is the map's pick.
- **Nothing new in `RecipeEntry`:** `clearShare`, `redraws` and `base` exist since step 3.

**Bump `RULES_VERSION` to 30,** and add the golden entry once everything else passes.

**Tests:**
- **Spawn:** over 10 seeds, every drawn cloud is clear from 18–55% of 24 views, and perfect readings
  confirm it with its exact parts and size.
- **`tests/puzzle.test.ts`:** good-wrong 0 for drawn clouds.
- **Drawing speed:** both clouds draw fast.
- **The logbook test's shared kinds:** two clouds with the same base, dims and size but another twist
  share a kind. Their reveals tell them apart, as in step 3.

**Gravity:** `npm run sweep`. Clouds are lighter than the tesseract, so no station should be
overpowered.

**The clarity survey:** the two clouds.

**Docs:**
- `docs/INSTRUMENTS.md`: the cloud shadow, its clarity, the facets and rule, and the recipe table;
- `docs/PROTOCOL.md`: the cloud kind in `ProjectionFeed` and `StructureReading`, and the facets;
- `README.md`: fourteen objects;
- `lab/README.md`: the family, the rule map, the scenario, Draw another.

**Commit:** "A 4D and a 5D cloud in the starting sector, each world its own (rules v30)".

### Records
- **The brainstorm:**
  - its pin;
  - to-do 21 (step 4 done);
  - the findings.

  The calm triad flows stay on the list as the operator's open call.
- **This plan's Progress note,** and its copy.
- **Memory.**

## Reused
- **The model:** `RigidShape`'s spin and weight (`polytope24.ts`).
- **Shapes:** `regularShapes` and `edges()` (`shapeNames.ts`).
- **Randomness:** `forkRng`.
- **The recipe and spawn path:** `identityOf`, `drawNumbers`, `spawnProblem` with `clearShare`, and
  `objectTraits`.
- **Instruments:** `MERGE_EPS`, `CLEAR` and the survey's clarity meter.
- **Lab and readings:** `labTruth`, the Rule section, Draw another.
- **Scripts:** the rule map and the clarity survey.

## Risks
- **Snapshot size:** a projected cloud sends 3,000 points (9,000 numbers) each snapshot, five times a
  path's. If the browser check shows it dragging, the client gets every other point. The readings
  stay in the sim and don't change.
- **Lighter objects:** clouds weigh less than the shapes they're built on. The sweep says whether
  that matters.

## Verification
- **Checks:** `npm run check` after each part. Parts 1–2 leave the golden unchanged; Part 3 adds v30.
- **The rule map:** shares close to the measured table, and the base settings' shares.
- **The clarity survey:** good-wrong 0 and no close calls for the clouds.
- **Browser** (`verify-in-browser`, `game-test` on 5174, my own tab):
  - **Lab** (`?lab`, the `clouds` scenario):
    - the Rule section and Draw another;
    - Show hidden truth: the dotted hologram and plate, reading "5 parts at 0.40 · fills 1.76
      dimensions";
    - a pair's capture of a cloud with its parts apart.
  - **Game:** a fresh v30 world runs at 8× with no console errors.
  - **Snapshot time** with a projected cloud.
  - One screenshot, then close the tab.
