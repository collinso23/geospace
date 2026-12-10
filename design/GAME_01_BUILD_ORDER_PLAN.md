# Game 01 build order: implementation guide

> **Status (2026-11-12):** approved. This file is the only copy (its twin under
> `~/.claude/plans/` was retired on 2026-11-16). The
> brainstorm's to-do item 21 points here; item 17 (gravity at scale) is folded into steps 6 and 10.
> Each step gets its own plan first. Steps 1 to 9b are built (2026-11-25), each by its own plan,
> listed in `GAME_01_HISTORY.md`; where a step's plan differs from this guide, the plan wins (step 9,
> for one, became 9a in the lab and 9b in the game, with true negative weight in the lab now).

## Context

**Where this comes from:** across four discussion rounds (2026-11-11 and 12), the operator agreed
every recommendation, and the brainstorm records them all:
- the rule families and emergent rules;
- the classification;
- gravity, Nullspace and travel;
- the map edge;
- first-finder credit;
- the larger and shared world.

**The aim:** something simple and elegant to build on for years. The build order puts those
decisions in a sequence where each step stands on the last:
1. read the world honestly;
2. fill it with rules;
3. make the physics trustworthy;
4. add new rules;
5. grow the world;
6. share it;
7. last, the technology to discover.

**What this guide covers:** the technical steps, the files, what to reuse, the tests and the
checks.
- **Steps 1–9:** worked out to the level of files and functions. Step 1 is the most detailed,
  because it is next.
- **Steps 10–12:** each needs several plans of its own. They are outlined here, so the earlier
  steps leave room for them.

**Each step still gets a short plan of its own before it is built:** this guide is the map, not
the approval for every line.

## How every step runs (from `CLAUDE.md`, applied to each step)

1. **Plan first.** Write the step's own plan and get the operator's OK; once approved it is copied
   into `design/`, the only copy from then on.
2. **Lab first for physics.** Build and check it in the lab before the game:
   - a lab scenario in `lab/scenarios/`, which is also a test;
   - `npm run probe`, `npm run sweep` and `npm run rulemap`;
   - measurements from throwaway scripts in the scratchpad, never kept in the repo.
3. **Rules bumps.** Any change to sim outcomes:
   - bumps `RULES_VERSION` (`src/shared/version.ts`, now 24);
   - once everything else passes, adds the new version's hash to `tests/golden.json` (never edit
     an existing entry);
   - means a fresh world, without a warning.
4. **A new command** touches the whole checklist in `CLAUDE.md`:
   - `protocol.ts`;
   - `validate` and `apply` in `world.ts`;
   - an `Order` in `units.ts`;
   - `orderView` in `visibility.ts`;
   - the HUD status and help in `hud.ts`;
   - `controls.ts` and `keymap.ts`;
   - the agent help in `agentApi.ts`;
   - `docs/PROTOCOL.md`, README and tests.
5. **Interface standards:**
   - every panel or window registered with the panel manager;
   - sections via `panel.section()`;
   - every control has a tip (`tip()`, `button(cls, text, tip)` in
     `src/client/ui/framework/tooltips.ts`);
   - every key rebindable in `keymap.ts`;
   - presentation values are settings (`ui/framework/settings.ts`).
6. **Docs to keep in step:**
   - `README.md`, `docs/PROTOCOL.md`, `docs/INSTRUMENTS.md`, `lab/README.md`;
   - the logbook's Ships page (`ui/shipGuide.ts`);
   - the companion's lines (`src/content/companionLines.ts`).
7. **Checks:**
   - `npm run check` before every commit (the hook runs it);
   - a browser check through the `verify-in-browser` skill, only on `game-test` (5174), in a tab of
     my own that I close afterwards.
8. **Commits:**
   - one part per commit, in plain English, never pushed;
   - a multi-file change lands in one write, so the operator's tab reloads once.
9. **Records at the end of each step:**
   - the brainstorm (its pin first);
   - the plan's progress note and its copy;
   - memory.

---

## Step 1: The faceted classification (rules v25; large)

**Why first:** everything a rule makes passes through the classification. Today `classify()`
(`src/sim/classify.ts`) has two limits:
- it names only the six regular 4D shapes (`REGULAR_4_POLYTOPES`);
- it refuses to confirm any other shape, so every 3D or 5D shape "fits no rule".

**The design:**
- Every measured property becomes a **facet**, and each facet has its own tier.
- A **name** is a label on certain facet combinations.
- A **kind** (for first-finder credit) is the set of confirmed identity facets.

### Found while planning
- **A good shadow already proves nothing hides.** `readShadow` (`instruments/projection.ts:256`)
  counts corners "as seen", and the evidence grades a capture weak if any points overlap (stacked)
  or its clarity is below 0.8. So in a good capture every corner is its own cluster, and every true
  edge between two clusters is counted: **V and E are exact.**
  - The old gate, "the counts must be in the table", was belt and braces.
  - "Confirmed by the evidence" therefore needs no new multi-view machinery: one good view already
    satisfies the agreed principle that nothing can be hiding.
- **There are two naming tables:** `REGULAR_4_POLYTOPES` in `classify.ts`, and `REGULAR` in
  `ruleFamilies.ts:178`. They become one module.
- **A bug:** `src/client/plates/verse.ts:26` keys on `'chaotic-attractor'`, but `classify` emits
  `'chaotic-flow'`, so the chaotic verse never shows. Fix it here.
- **Evidence never combines views.** `better()` (`src/sim/logbook.ts:67`) keeps the single best
  reading per slot. That stays.

### 1a. Shape names in every dimension (new `src/sim/shapeNames.ts`)
- **`regularShapes(k)`** lists, for each regular shape in dimension k:
  `{name, alias, schlafli, V, E, vertices()}`.
  - **k = 2:** regular n-gons, n = 3–12.
  - **k = 3:** the five Platonic solids.
  - **k = 4:** the six regular 4D shapes, with the facts that are in `classify.ts` today.
  - **k ≥ 5:** the three that exist in every dimension:
    - simplex: V = k+1, E = k(k+1)/2;
    - cross: V = 2k, E = 2k(k−1);
    - cube: V = 2ᵏ, E = k·2ᵏ⁻¹;
    - Greek aliases as an extra fact (penteract, hexeract and so on).
- **`vertices()`** reuses existing code:
  - `polytopeVertices` (`anomalies/polytope24.ts`) for 4D;
  - closed forms for the simplex, cross and cube;
  - `wythoff` (`anomalies/mirrors.ts`) for the 3D solids.
- **`spectrum(vertices)`** gives the distinct distances from one corner to all the others, divided
  by the edge length and rounded to 3 decimals. It is the shape's fingerprint (the same signature
  that counted the 288 mirror shapes).
- **`nameShape(k, V, E, spectrum)`** returns the regular shape whose (k, V, E) **and** spectrum
  match, or null.
  - Counts alone can collide: the truncated tesseract and the 8-8 duoprism share 64/128.
  - The spectrum keeps a confirmed name never wrong.
- `ruleFamilies.ts` `ruleLabel` switches to `nameShape` (delete `REGULAR`).

### 1b. Richer shape readings (`src/shared/protocol.ts`, `instruments/projection.ts`)
`StructureReading` discrete gains three fields (keep `edgeCV` and `regular`, which existing code
reads):
- `lengths: number[]`: the distinct edge lengths, relative to the shortest. Group measured lengths
  wherever the gap between neighbours is over 5% of the mean; the noise in `readShadow` is
  1–1.5% per length.
- `sameCorners: boolean`: every corner has the same number of edges and the same multiset of
  incident length groups.
- `spectrum: number[]`: from corner 0, true distances to every other corner. This is the same
  premise as edge lengths: "the pair's parallax gives depth".

All three are computed in `readShadow` from `s.vertices` and the seen clusters. A weak capture
fills them with what it saw.

### 1c. Facets and the new `classify()` (`src/sim/classify.ts`, `protocol.ts`)
**The new types:**
- `FacetKey = 'dimensions' | 'form' | 'corners' | 'edges' | 'edgeLengths' | 'sameCorners' |
  'motion' | 'divergence' | 'weight'`.
- `Facet = {key, value: string | number | boolean, tier, from: ('dimension'|'structure'|'dynamics'|'mass')[], reasons}`.

**Where each facet comes from:**

| Facet | From | Tier |
|---|---|---|
| dimensions | `dimension.value` | that slot's grade |
| form | structure kind + `dynamics.rigid`: rigid shape, shifting shape (discrete, not rigid), flow | both slots |
| corners, edges, edgeLengths, sameCorners | the discrete reading | the structure slot |
| motion | rigid shape: turns rigidly; flows: closes on itself / never repeats / chaotic (from `nonRepeating` + regime) | structure + dynamics |
| divergence | λ | the dynamics slot |
| weight | the mass slot (value ± sigma, steady) | the mass slot; never gates the overall tier |

**What `classify()` returns:**
- **Status:** `incomplete` stays (fewer than 3 slots).
  - A complete reading always gets a description; "fits no rule" is retired.
  - `inconsistent` is kept only for good readings that contradict each other (e.g. the corners'
    true distances need more directions than the scan heard). Pin the cases with tests.
- **Overall tier:** confirmed iff the dimension, structure and dynamics slots are all good. This
  is the same as today minus the table gate.
- **Name and title:**
  - When confirmed and the facets match `nameShape`: "cube {4,3}", "the 6-cube".
  - Flows keep periodic orbit, quasi-periodic flow and chaotic attractor, with dimensions.
  - Otherwise a description, e.g. "a rigid 4D shape: 64 corners, 192 edges, 1 edge length, every
    corner alike".
  - A provisional verdict speaks in plain words, as today.
- **`ruleId` values:**
  - kept: `periodic-orbit`, `quasi-periodic-flow`, `chaotic-flow`;
  - new: `regular-polytope`, `described-shape`, `shifting-shape`.
- **`kind`**, only when confirmed, a canonical string:
  - shapes: `shape/4D/64c/192e/1l/same`;
  - flows: `flow/chaotic/5D`.
- **`facts`** (for plates) are derived from the facets. `family` and `taxonomy` follow `form`.

### 1d. Discovery and the world (`src/sim/evidence.ts`, `src/sim/world.ts`, `src/sim/logbook.ts`)
**The Discovery type gains:** `facets`, `kind?`, `firstOfKind?` and `foundAt: Vec3`, plus a
`mass?` observation id in `evidence`.

**`discoveryOf`** (`evidence.ts:45`) fills them. The reveal is attached on confirmed, unchanged.

**In `world.ts`:**
- `evaluate` (1330) compares `tier`, `ruleId`, `name`, `title` and the facet tiers to decide
  whether to revise.
- On a confirmation, `firstKinds: Set<string>` marks `firstOfKind`. It is logged, so replays agree.
- `knownDifferent` (1410) compares `kind`, not `title`.

**`logbook.ts`:** `pooledVerdict` (125) uses the new `plainName`. `Contradiction.slot` is
unchanged.

**`labTruth.ts`** needs no change: it calls `classify`.

### 1e. Showing facets (client)
- **`hud.ts` Anomaly panel (589–645):** a facet list, each row with its value, tier and a tip; the
  title line is unchanged.
- **`plates/plate.ts` (208–305):**
  - facts from the facets;
  - "Evidence N of 3" stays;
  - the `rule ·` line shows the new `ruleId`.
- **`plates/verse.ts`:** key on `regular-polytope` and `chaotic-flow` (the fix).
- **`companion.ts`:** one new line for a first of its kind (`companionLines.ts`).
- **`logbook.ts` (client):**
  - `slotText` and `evidenceTable` show the new lengths and `sameCorners`;
  - `keptTogether` and `buildLinkChooser` compare `kind` instead of `title`.

### 1f. Filters in the logbook, and for agents
**The logbook window's Entries tab** (`src/client/ui/logbook.ts:190`):
- **A Filters section** (`panel.section('filters', …)`), with:
  - dimensions (a chooser);
  - form;
  - motion;
  - corners (a number);
  - "confirmed only";
  - "first of its kind".
- **Each control has a tip.**
- **How it filters:** the entries are filtered client-side from the entries' discoveries.
  - The filter state lives in the HUD for the session. It is UI state, not a presentation setting.

**`agentApi.ts`:**
- **`findDiscoveries(filter)`:** the same filters over `store.discoveries`, so humans and agents
  see the same thing.
- **`getView`'s discovery summary** gains `facets`, `kind` and `firstOfKind`.
- **The help text** is updated.

### 1g. Docs and tests
**Docs:**
- `docs/INSTRUMENTS.md` (114–159): the verdict table becomes a facet table, with names.
- `docs/PROTOCOL.md`: the Discovery fields and `findDiscoveries`.
- README: the classification paragraph.
- `lab/README.md` › *Rule families*: what the rules make of them.

**Tests:**
- **New `tests/shapeNames.test.ts`:** every regular shape in 2–8D names itself, both from counts
  and from the spectrum. Non-regular look-alikes don't.
- **New `tests/facets.test.ts`:**
  - facet tiers per slot grade;
  - a cube is confirmed as "cube";
  - the mirror 64-corner shape is confirmed by description;
  - the 600-cell stays provisional (crowded);
  - a resting ring.
- **Update `tests/session.test.ts`:**
  - the demo: `an-a` regular-polytope confirmed, `an-b` chaotic-flow provisional;
  - the direct `classify` cases.
- **Also update:** `logbook.test.ts`, `labTruth.test.ts` and `ruleFamilies.test.ts`, plus the 3D
  and 5D mirror cases.
- **Golden:** add v25.
- **Rule maps:** regenerate them (`npm run rulemap -- all`). Expect:
  - every readable mirror shape confirmed;
  - only the regular shapes named.

**Commits:**
1. **1a + 1b + 1c + 1d**, with just enough client change to typecheck (rules v25).
2. **1e:** the display.
3. **1f + 1g:** filters, agent API and docs.

**Browser check:**
- **In the lab** (`?lab`, the `rules` scenario):
  - mirrors 4·3 make a cube, confirmed with that name;
  - off both ends gives 64 corners, confirmed by description.
- **In the game:**
  - the logbook filters narrow the entries;
  - `geometrica.findDiscoveries({form:'flow'})` returns the right ones.

---

## Step 2: The catalogue becomes families (rules v26; medium–large)

**Why:** the game then meets rule-made objects. Today's nine catalogue objects become family
settings. Identity becomes family + numbers, and the reveal shows the rule.

### 2a. A family for today's winding paths
- `TorusFlow` and `PeriodicOrbit` (`anomalies/flows.ts`) are embedded phase flows. They don't map
  onto the rhythms family: their dimensions differ (5–6), and the look-alike puzzles depend on
  them.
- **Add a fifth family, `phaseFlow`,** to `RULE_FAMILIES` (`src/sim/ruleFamilies.ts`):
  - numbers: `paths` (1 = loop, 2 = torus), `w1`, `w2`, `faint`;
  - its `buildModel` case wraps the existing classes, so objects stay identical.

### 2b. One way to make everything
- **The polytope generators become mirror settings:**
  - `polytope24` = mirrors 3·4·3 off 1;
  - `tesseract` = 4·3·3 off 1;
  - `polytope16cell` = 4·3·3 off 4;
  - `simplex5` = 3·3·3 off 1.
- **The rest:** `lorenz96` becomes `ringFlow`, and `torusFlow` and `periodicOrbit` become
  `phaseFlow`.
- **Remove the old ids** from `GeneratorId` (`anomalies/spec.ts`), `buildModel`, `revealFor` and
  `POLYTOPE` (`anomalies/create.ts`).
- **Migrate everything that names them:**
  - every `lab/scenarios/*.json`;
  - the fixtures in `src/content/sector01.ts`;
  - `scripts/sweep.ts` and `scripts/clarity-survey.ts`;
  - the tests.
- **Lab:**
  - the catalogue "kind" edit and the rate sliders (`labRates.ts` `catalogEntryFor`, `rateSpecs`,
    `rateProblem`; `LabEdit` `kind`/`motion`) give way to the existing Rule section and the `rule`
    edit;
  - the Kind menu lists the recipe's entries and the families;
  - keep the `AnomalyDef.motion` edits mechanism (replays need it).
- **Check the shadow puzzle's frequency** (about 1 view in 3) with `scripts/clarity-survey.ts`. A
  mirror tesseract's corners come in a different order and orientation than the catalogue's.

### 2c. The recipe (new `src/content/recipes.ts`; `src/sim/lifecycle.ts`, `sectorGen.ts`)
- **The recipe type:** `Recipe = {entries: {family, weight, numbers: Record<key, number | [min, max]>, hard?: boolean}[]}`.
  - Ranges sit on each number's grid (`RuleNumber.step`).
  - Natural variation becomes ranges on the grid: spins ×0.9–1.1 at 0.01 steps, F 7.6–8.4 at 0.05,
    and the loop's period kept at 36–44 s.
- **`objectTraits`** (`lifecycle.ts:62`) draws an entry's numbers on the grid from
  `forkRng(seed, 'object/'+i)`. Repeats still share them.
  - `identity` becomes the canonical string `family:key=value,…`, so "the same object" is the same
    family and numbers. `knownSame` (`world.ts:1405`) is unchanged.
- **The starting recipe:**
  - today's nine, as they are (the puzzles depend on them);
  - a few new entries the step 1 classification can now read, chosen with the rule maps in the
    step's plan: 3D regular shapes, one non-regular mirror shape, two rhythms near locking, and
    settling points (6 and 12). These get lower weights.

### 2d. The check at spawn (new `src/sim/spawnCheck.ts`)
- **`acceptable(def)`:** build the model (`createModel`), then require:
  - a finite scale;
  - energy above a floor (it moves, so it has weight);
  - dimensions ≤ `SENSOR_DIM` (8);
  - readable: for rigid shapes, the best of 24 seeded views reaches `CLEAR`. `hard` entries are
    exempt, like the 600-cell.
- **If rejected:** redraw the numbers, up to N times, then fall back to the entry's base numbers.
- **Deterministic:** it uses `forkRng(seed, 'check/'+i)`.

### 2e. Reveal, docs and tests
- **`revealFor`** handles families only: the rule label and its equation.
- **Docs:** README (objects are families), `lab/README.md` (catalogue → recipe, the Kind menu),
  `docs/INSTRUMENTS.md` (the reveal).
- **Tests:**
  - `labTruth.test.ts`: every recipe entry confirms unless it is `hard`;
  - `variation.test.ts`: grid variation still reads correctly;
  - `puzzle.test.ts`;
  - `lifecycle.test.ts`: identity = family + numbers, and repeats share it;
  - `sector.test.ts`;
  - golden v26.
- **Playtest:** the natural point for the tabled End-of-Part-2 playtest.

---

## Step 3: Polynomial flows (lab, then the recipe; medium)

### 3a. The model (new `src/sim/anomalies/polyflow.ts`)
- **`PolynomialFlow(dims, coeffs, timeScale)`:** every quadratic monomial in d variables
  (d·(d+1)(d+2)/2 numbers: 30 in 3D, 105 in 5D).
- **Integration:** RK4 via `integrate` (`src/sim/math/integrate.ts`, maxH 0.01).
- **It follows the `Lorenz96` pattern** (`anomalies/lorenz96.ts`):
  - spin-up;
  - a 600-point history;
  - `center`/`scale` from the history;
  - energy = mean ½|v|² over the last 64 points / scale².
- **Replays identically on any machine:** it uses only adding and multiplying, unlike sine and
  cosine.

### 3b. The family (`ruleFamilies.ts`, `create.ts`)
- **`polyFlow`:**
  - numbers: `dims` (3–5) and coefficients `c<i>_<m>` that are whole numbers −1, 0 or 1;
  - `ruleProblem` refuses a flow that flies apart (a quick integrate);
  - `ruleLabel` writes out the equations.
- **The lab Rule section:**
  - a dims chooser;
  - the equation;
  - "draw another" (seeded);
  - per-coefficient choosers in a folded section.

### 3c. The search and a library (new `scripts/flowlib.ts`, `npm run flowlib`)
- **The judge,** as measured on 2026-11-12 (0.15% of random whole-number 3D flows are chaotic;
  about 1,600 judged per second per core):
  - bounded (|x| < 1000);
  - keeps moving (mean speed above a floor);
  - chaotic (λ > 0.01, from two nearby paths) or regular;
  - spans d dimensions.
- **Dedupe** by canonical form: axis relabellings and sign flips (48 copies in 3D).
- **The library:** writes `src/content/flowLibrary.json`, e.g. 200 chaotic + 200 regular per
  dimension, chosen near the edge of chaos (Langton 1990).
- **Why a library:** the spawner draws from it instantly, which avoids a half-second search
  inside a 100 ms tick. Searching off the tick comes later, with regions.

### 3d. Tests, rule map, game
- **Tests:**
  - Sprott's case B (ẋ = yz, ẏ = x − y, ż = 1 − xy) reads as chaotic;
  - every library entry passes the judge, and a sample confirms through `labTruth`;
  - determinism.
- **Rule map:** `npm run rulemap -- poly`.
- **Then the game:** library entries join the recipe (rules bump).

---

## Step 4: Shrinking maps (lab, then the recipe; medium)

### 4a. The model (new `src/sim/anomalies/ifs.ts`)
- **`ShrinkingMaps`** takes `base` (simplex, cross or cube), `dims` (2–5), `ratio` (0.3–0.6, step
  0.05), `twist` (a rotation per map, grid angles) and `midpoints` (on or off).
- **The anchor points:**
  - the base shape's corners (`shapeNames.vertices`);
  - plus edge midpoints if set (the cube + midpoints at 1/3 = 20 maps, the Menger sponge).
- **The chaos game:**
  - a map: x ↦ anchor + ratio·R(twist)(x − anchor);
  - 3,000 points (capped), seeded `forkRng(def.id, 'ifs')`.
- **It turns rigidly,** reusing the `RigidShape` spin (`anomalies/polytope24.ts`), so it has weight.

### 4b. A new reading: dimension that isn't whole
- **`StructureReading`** gains `{kind: 'cloud'; dimension: number; selfSimilar: boolean}`.
- **`readShadow`** measures the correlation dimension (Grassberger and Procaccia 1983): pair counts
  within radii rᵢ, using true distances; dimension = the slope of log C(r) against log r.
- **Clarity** for clouds reuses the continuous measure.
- **Other code that must handle clouds:**
  - `castShadow`, `seenShadow` and `shadowClarity`;
  - the spatial analyzer, which reads `model.cloud()`;
  - the client renders a point cloud: `src/client/render/*`, next to the discrete and trail
    renderers.
- **Facets:**
  - form gains `cloud`;
  - a new `fractalDimension` (2 decimals);
  - the classification describes ("a self-similar cloud, dimension 1.58"), and the reveal names the
    known ones (Sierpinski triangle and tetrahedron, Menger sponge).

### 4c. Tests and game
- **Tests:**
  - Sierpinski triangle 1.585 ± 0.05;
  - Sierpinski tetrahedron 2.0 ± 0.06;
  - Menger 2.727 ± 0.08;
  - determinism;
  - facets.
- **Rule map:** `npm run rulemap -- ifs`.
- **Then the game:** recipe entries (rules bump).

---

## Step 5: The map edge (rules; small)

### Found while planning
- **The sector edge removes only sightings** today (`world.ts:673` fades them as "left"), and only
  at the 1,400 spawn radius.
- **Ships can fly anywhere** inside `BOUNDS` = 5,000 per axis (`world.ts:152, 324`).
- **The landmarks sit at 1.7–2.3 × 1,400.** So the edge should sit beyond them.
  - **Proposed:** 3,500 (2.5 × the spawn radius), a world setting, with sightings still spawning
    within 1,400.

### Build
- **The edge setting:** `SectorDef.edge`, stored with the world, with lab scenarios gaining `edge`.
- **A spring wall in physics** (`src/sim/physics.ts`):
  - **The force:** `wallAccel(pos, mass, edge, k)` = −k(r − R)/m · r̂ for r > R. Energy is kept,
    as the potential ½k(r − R)².
  - **Who feels it:**
    - sightings, in `stepFree`'s kicks;
    - ships, in the gravity term `g` used by `thrust` (`units.ts:215`).
  - **The bounce comes from the object:** heavier things sink deeper (depth v·√(m/k)) and take
    longer (contact π√(m/k)).
  - **Stability with 0.1 s steps:** ω·dt ≤ 0.3 for the lightest body (the Gravimeter, mass 1),
    so k ≈ 9.
- **Remove the 'left' fade:**
  - in `world.ts:673`;
  - the `anomaly_left` event;
  - its companion line;
  - the sweep's "left" metric becomes "touched the edge".
- **Ships:**
  - `validate` refuses move and follow targets beyond the edge, replacing the `BOUNDS` check;
  - an `edge_bounce` event when a body the player knows of first enters the wall ("turned back at
    the edge"), as pillar 2 requires.
- **Client:** `overlays.ts:94` draws the edge sphere.
- **Lab:** an edge slider in the Force lab's laws section (a new `LabEdit {kind: 'edge', radius}`).
- **Scenario:** a new `lab/scenarios/edge-bounce.json`, with light and heavy bodies thrown outward
  (`returns` expectations).
- **Tests:**
  - energy within 1e-4 through a bounce;
  - heavy sinks deeper than light;
  - contact time ≈ π√(m/k) within 5%;
  - targets beyond the edge refused.
- **Sweep:** check whether a sealed sector condenses over long runs.

---

## Step 6: Per-body steps (rules; medium)

**What it fixes:** today `stepFree` (`physics.ts:123`) is one velocity-Verlet step per 0.1 s tick
for every sighting. Fast passes gain energy: up to 2% in `falls-from-above`, and under 0.25% per
pass live (`lab/README.md` › *Known limits*).

**Build block time steps:**
- **Each sighting gets a level ℓ**, so it steps at dt/2^ℓ, with ℓ ≤ 4.
  - ℓ is chosen from its closest neighbour: the smaller of r/|v_rel| and √(r³/(G(mᵢ+mⱼ))), times η.
  - Levels nest, and every body syncs at each tick boundary.
  - It uses kick–drift–kick, as in Quinn et al. 1997.
  - The step choice is time-symmetric (Hut, Makino and McMillan 1995).
- **Ships stay at 0.1 s steps,** because they steer with engines. Check the Gravimeter's orbit
  accuracy with `tests/gravimeter.test.ts`.
- **Measure:**
  - `falls-from-above` swing from 2% to below 0.05%;
  - momentum;
  - the cost with `npm run sweep`: at most 2× at 12 sightings.
- **Update `lab/README.md`'s known limits.**

---

## Step 7: Weight from somewhere, and anomalies that change (rules; large)

### Found while planning
- **Weight wanders today.** It is `massScale·size³·model.energy()`, recomputed every tick
  (`world.ts:664`), so a chaotic flow's weight wanders up to ×3 with nothing paying for it.
- **That wandering is also a clue today:** the Gravimeter's `steady` flag.

### 7a. Steady weight
- **What sets the weight:** an anomaly's weight comes from its **long-run mean** energy. It is
  measured once at creation over a long window and stored with the runtime.
- **The swing becomes internal:** the Flow Probe reports how much the flow's own motion energy
  swings, so the clue moves there.
- **When weight can change:** only when something pays for it.

### 7b. Changes in play, with a ledger
**How an anomaly can change:** during its life, through an exchange that keeps a total:
- **The first source is tides:** a close pass converts orbital energy into internal motion, as
  tides heat Io (real physics).
- **Examples of what changes:** spin rates up, or the drive F.
- **The exchange rate:** one fixed rate, set by the weight law, so that orbital energy + "weight
  energy" stays constant.

**How changes are stored:** each change is recorded as an `AnomalyDef.motion` edit at its tick, so
replays and saves rebuild it. This mechanism already exists (`anomalies/create.ts:18`).

### 7c. Honest stale readings (the parked layers 2–4)
- **Epochs:**
  - each runtime gets a `changes` count;
  - each observation records the epoch it was taken in.
- **Old readings:**
  - readings from an older epoch are marked "before the change" in the Anomaly panel and the
    logbook;
  - the classification uses only current-epoch readings;
  - a confirmed discovery is kept but dated ("it has changed since").
- **A ship that sees a change** gets an event line, and a survey in progress restarts.
- **Agents** get the same, via observations' `epoch`.

### Tests
- The book balances through tidal passes (to 1e-6).
- Replays rebuild the changes.
- Readings are marked; nothing is cleared.

---

## Step 8: Relativistic motion (rules; medium)

### Found while planning
- **`c` is `Infinity` in the game** (`LAWS_01`). It only affects the lab preview: `clockRate`, and
  the spin pull.
- **Ships' `maxSpeed` is only a cruise limit:** gravity can push past it (`units.ts:250`).
- **`properRate` rebuilds both body arrays on every call** (`world.ts:751`). Fix that here.

### Build
- **Proper velocity.** Bodies integrate u = γv:
  - kick u += a·dt;
  - v = u/√(1 + |u|²/c²);
  - drift x += v·dt.
  - This applies in `stepFree` and in `thrust` (`units.ts`).
  - The result: nothing reaches c, and the limit arrives smoothly; no energy is deleted.
- **Choose c** in the step's plan, with the lab and the sweep. The ships' cruise speeds (14–26)
  stay well below it.
  - Once c is finite, `clockRate` (time slowing) and the spin pull go live in the game, so measure
    their size.
- **Each ship class's engines top out below c** (its existing `maxSpeed`).
- **To decide later:** light's delay in what ships see.
- **Tests:**
  - pushing forever never reaches c;
  - at low speed it matches Newton to 1e-6;
  - a two-body run conserves relativistic energy.

---

## Step 9: Nullspace (lab, then the game; medium–large)

> **Replaced by the step's own plans:** 9a by `done/GAME_01_NULLSPACE_PLAN.md`, 9b by
> `done/GAME_01_NULLSPACE_GAME_PLAN.md`. Kept as first written, for history; where it differs
> (Body.layer's form, weighing with a sign, the `sense` order's details), the plans win.

**The invented premise** (the second, recorded in `CLAUDE.md`'s physics rule): a parallel layer
exists, and its pull on ours is reversed.

### 9a. Physics
- **Layers:** `Body.layer: 0 | 1` (`physics.ts:22`).
- **`accelAt` (55):**
  - sign +1 within a layer, −1 across layers;
  - equal and opposite, so momentum and energy are kept, with no runaway pairs.
- **True negative weight** (runaway pairs, the drive) stays out until the technology step.
- **The Anchor** assumes attraction (`world.ts:1078`), so it never holds a layer-1 body.

### 9b. Hidden, found by its effects
- **Hidden:** layer-1 anomalies never appear in snapshots or agent views (`visibility.ts`, pillar
  5).
- **Spawning:** recipe entries with `layer: 1`, rare.
- **Weighing:** the Gravimeter's weighing becomes signed (`world.ts:1107`). Its samples use `len3`
  today and lose the sign, so a body that pushes now reads as negative, "pushes instead of pulls".
- **A new order, `sense`** (Gravimeter), with the full command checklist:
  - hold a point;
  - measure the local acceleration, as in `weighStep`;
  - report it against the pull expected from the sightings the player has weighed.
  - An unexplained push points at something unseen, the way Neptune was found from Uranus's motion
    (Le Verrier 1846).

### 9c. Lab
- The Add picker gains a layer.
- The View section: layer 0, 1 or both.
- Hidden truth includes layer 1.
- Scenarios: `layers-push.json` and `hidden-push.json`.
- **Lab only first** (no rules change), then the game (rules bump).

---

## Step 10: The larger world (several plans; very large)

> **Reshaped on 2026-11-14:** steps 10 to 12 here predate it. Step 10 is now *Two galaxies and one
> crossing* (10a physics, 10b ships, 10c the second galaxy; the brainstorm's *Build order* and
> *Two galaxies and one crossing, step 10*). Of what follows, the path ahead and saves as snapshots moved to 10c; tree gravity, chunks,
> regions and detail by distance to step 13. Kept as first written, for history; step 10's own plans
> replace it.

Each part below gets its own plan, in this order.

1. **The path ahead.**
   - **What:** a coasting line for selected ships, reusing the lab's free-fall paths
     (`labView.ts:240`, `fieldView.ts:52`).
   - **Pillar 5:** it is computed only from what the player knows: the sightings they have weighed,
     with the unweighed ones left out and the line saying so. Snapshots carry no masses, so the
     server computes it from player-known data.
2. **Gravity by a tree.**
   - **What:** an octree with quadrupole summaries (Barnes and Hut 1986). Symmetric interactions
     (Dehnen 2002) keep momentum.
   - **Determinism:** deterministic ordering.
   - **Measurement:** against every pull summed (`accelAt`), giving force-error percentiles and
     energy drift (sweep), with a switch-over body count.
   - **Hook:** it attaches through `Receiver.cutoff` (`physics.ts:43`), which nothing uses yet.
3. **Chunks inside the edge.**
   - **Generation:** each chunk is made from `forkRng(seed, 'chunk/i,j,k')` only, never depending on
     when it is first made. That keeps a later edge growth consistent.
   - **Spawning:** per chunk near players.
   - **Origin:** positions relative to chunks, for rendering precision.
4. **Regions like biomes.**
   - **Fields:** deterministic noise (own simplex noise from integer hashing, no `Math.random`,
     Perlin 1985) gives smooth fields over the world.
   - **Recipes:** fields map to recipes: family mix and number ranges, wilder with distance from
     the start.
5. **Detail by distance.**
   - **Near:** full ticks within the render distance of what players control.
   - **Far:** coarser steps, and lone bodies on Kepler formulas.
   - **Never frozen.**
6. **Saves as snapshots.**
   - **Building on:** `scenarioFromWorld` (`scenario.ts:52`) and model `state`/`setState`.
   - **What is saved:** every runtime field, orders, the logbook and discoveries.
   - **Versioning:** a rules version per snapshot, with upgrader functions (like Minecraft's data
     fixers); the command log only since the last snapshot.
   - **Storage:** IndexedDB, since localStorage tops out around 5 MB.
   - **Replacing:** the `replay` refusal across versions (`session.ts:45`).

## Step 11: The shared world (very large; its own design round)

> **Replaced on 2026-12-07:** step 11 is now *Building and the economy*, and its outline is
> [GAME_01_STEP_11_PLAN.md](done/GAME_01_STEP_11_PLAN.md). The shared world below became step 12's
> multiplayer elements in the reshape of 2026-11-14. Kept as first written, for history.

1. **Real servers:**
   - the sim runs in Node (it already does for tests and scripts);
   - WebSocket transport carrying `protocol.ts`;
   - browsers as clients;
   - one authority per region, handing bodies over at borders and sharing gravity summaries.
2. **Accounts:** first finders' names shared.
3. **Safety:** damage, and limits on player-made mass per chunk and per player.
4. **Shared time:** no speed-up, so retune surveys, weighings and lifetimes.

## Step 12: Technology to discover (tabled)

Each upgrade's limits come from real physics, so it can't be exploited but keeps its character.

1. **The negative-weight drive** (needs 8 and 9):
   - fuel-free acceleration, still under c;
   - its push depends on how much negative weight it carries and how close.
2. **Wormholes:**
   - the throat size limits what fits;
   - the mouths are carried slowly;
   - mass sent through shifts weight from one mouth to the other (Visser 1995).
3. **The warp:**
   - needs a route laid on a slow first trip (Krasnikov 1995);
   - its arrival releases a blast at whatever is ahead (McMonigal, Lewis and O'Byrne 2012).
4. **Growth** (needs 7).
5. **The deduction instrument:** sparse regression recovers a flow's equations (SINDy, Brunton,
   Proctor and Kutz 2016).
6. **Stakes on the way home.**
7. **A player-facing rule lab.**

---

## Verification (end to end, per step)

- **`npm run check`:** typecheck, all tests and the golden guard. Golden entries are added only
  after a rules bump.
- **Lab:**
  - each step's scenario passes in `tests/scenarios.test.ts`;
  - `npm run probe -- <scenario>` shows the motion;
  - `npm run sweep` compares the costs and outcomes;
  - `npm run rulemap -- <family>` for each family step.
- **Browser** (`verify-in-browser`, `game-test` on 5174, my own tab):
  - text first: `geometrica.getView()`, `findDiscoveries`, `__lab`;
  - `read_console_messages` with errors only;
  - then one screenshot as proof;
  - close the tab and bring the operator's tab back to the front.
- **Playtests:** after step 2 (End-of-Part-2), and after step 9.

## Critical files (by step)

| Step | Files |
|---|---|
| 1 | `src/sim/classify.ts`, new `src/sim/shapeNames.ts`, `src/sim/instruments/projection.ts`, `src/shared/protocol.ts`, `src/sim/evidence.ts`, `src/sim/world.ts`, `src/sim/logbook.ts`, `src/sim/ruleFamilies.ts`, `src/client/ui/hud.ts`, `src/client/ui/logbook.ts`, `src/client/plates/plate.ts`, `src/client/plates/verse.ts`, `src/client/agentApi.ts`, `docs/INSTRUMENTS.md` |
| 2 | `src/sim/ruleFamilies.ts`, `src/sim/anomalies/{spec,create,flows}.ts`, new `src/content/recipes.ts`, `src/content/catalog.ts`, `src/content/sector01.ts`, `src/sim/lifecycle.ts`, `src/sim/sectorGen.ts`, new `src/sim/spawnCheck.ts`, `src/sim/labRates.ts`, `src/client/lab/selected.ts`, `lab/scenarios/*.json` |
| 3–4 | new `src/sim/anomalies/polyflow.ts` and `ifs.ts`, new `scripts/flowlib.ts`, `src/content/flowLibrary.json`, `scripts/rulemap.ts`, `src/sim/instruments/projection.ts`, `spatialAnalyzer.ts`, client renderers |
| 5–8 | `src/sim/physics.ts`, `src/sim/units.ts`, `src/sim/world.ts`, `src/content/sector01.ts`, `src/client/render/overlays.ts`, `src/shared/lab.ts`, `src/sim/labView.ts`, `src/client/lab/lab.ts` |
| 9 | `src/sim/physics.ts`, `src/sim/visibility.ts`, `src/sim/world.ts` (Gravimeter, new `sense` order), `src/shared/protocol.ts`, `CLAUDE.md` |
