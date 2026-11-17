# Force lab: rule families — let the shapes emerge

> **Status (2026-11-11):** built, no rules change (still v24). Saved as
> `~/.claude/plans/lab-rule-families.md` and copied to `design/done/GAME_01_LAB_RULES_PLAN.md`; if the
> two differ, the newer wins.

## Context

The operator's vision (2026-11-11): no predefined shapes. Anomalies should come from **sets of rules**,
and what a player meets is whatever those rules make. Questions to answer:
- What rules make a tesseract, a torus, a loop, a chaotic flow?
- What else do those rules make?
- Does the game's classification still work?

Agreed: **explore in the force lab first**, with no change to the game (rules stay v24).

Today's objects are already rules, but each is fixed to one outcome. This round adds four **rule
families**, each real mathematics, where a few numbers decide what appears:

| Family | The rule | What it can make |
|---|---|---|
| **Mirrors** | Reflect one point in a few mirrors set at angles π/m. Every reflection of a reflection is a corner (Wythoff's construction; Coxeter, *Regular Polytopes*). | Every regular and uniform shape in 3, 4 and 5 dimensions. {4,3,3} gives the tesseract, {3,4,3} the 24-cell, {3,3,5} the 600-cell; other choices give truncated shapes and duoprisms. Some angles make no finite shape: those mirrors tile space forever (Coxeter's test: the angles' matrix must be positive definite). |
| **Coupled rhythms** | k rhythms, each nudged toward the others: dθᵢ/dt = ωᵢ + (K/k) Σⱼ sin(θⱼ − θᵢ) (Kuramoto 1975). | Weak coupling: a torus that never repeats. Two rhythms lock exactly when K ≥ \|ω₁ − ω₂\|, giving a loop. With 3 or 4, partly locked: a smaller torus. |
| **Ring** | A ring of N cells, each pushed by its neighbours and driven by F: dxᵢ/dt = (xᵢ₊₁ − xᵢ₋₂)xᵢ₋₁ − xᵢ + F (the Lorenz-96 rule, at any F). | Small F: rest. The first change is a travelling wave, a loop (van Kekem & Sterk 2018). Larger F: chaos. |
| **Settling points** | P points on a sphere in d dimensions push each other apart, and settle where the pushing balances (the Thomson problem). | In 3D: 4 → tetrahedron, 6 → octahedron, 12 → icosahedron. 5 points are not regular (a triangular bipyramid), and 8 are not a cube (a square antiprism). In 4D: 5 → the 5-cell. The shape forms in front of you. |

**The aim:** slide a family's numbers in the lab and watch our own instruments' perfect readings
change. A rule-map tool charts what each family makes across its whole range.

## What does not change

- **The game.** `RULES_VERSION` stays 24, `CATALOG_P2` is untouched, and the spawner never draws a
  family. The golden hash proves the game's path is the same, including the shared-code refactor
  of rigid shapes.
- **Physics and weight.** A family's body weighs what its motion's energy says (mass scale × size³
  × energy), like every anomaly. The instruments, classification and evidence bars are unchanged,
  except that a body at rest reads cleanly (part 3).
- **Pillar 5.** Families appear only in lab messages.

## Build order

Each part is one commit through the pre-commit hook, never pushed. Parts that touch files an open
tab loads land in one write.

### 1. The family registry, rigid shapes, and Mirrors

**The registry** (`src/sim/ruleFamilies.ts`, new; shared by the lab client and the host, like
`labRates.ts`):
- per family: its generator id, label, what it is, and its numbers (key, label, tip, whole or real,
  min, max, step, default);
- `ruleProblem(generator, params)`: why numbers can't be used, or null;
- `ruleLabel(generator, params)`: plain words, e.g. "mirrors 4·3·3, off mirror 1 (a tesseract)".

**`GeneratorId`** (`spec.ts`) gains `mirrorShape`, `coupledRhythms`, `ringFlow` and `settlingPoints`.
`createModel` and `revealFor` (`create.ts`) build and name them. `kindLabel` (`labRates.ts`) covers
them, and `catalogEntryFor` returns null for them, so they have no catalogue rate sliders.

**Rigid shapes** (`polytope24.ts`):
- `RegularPolytope` becomes a subclass of a new `RigidShape(vertices, ω₁, ω₂)`;
- turning happens in the xy-plane and, where there is one, the zw-plane (3D shapes turn in one
  plane only);
- the vertex order, energy and everything else stay identical, and the golden hash checks it.

**Mirrors** (`src/sim/anomalies/mirrors.ts`, new):
- **its numbers:** mirrors n (3–5), the angles m₁…mₙ₋₁ between neighbouring mirrors (2–6, meaning
  π/m), which mirrors the seed point sits off (at least one), and spin rates ω₁ and ω₂;
- **the mirrors:** build the angle matrix Gᵢⱼ (1 on the diagonal, −cos(π/mᵢ) beside it, 0 elsewhere).
  Cholesky gives the mirrors' normals; if Cholesky fails, there is no finite shape;
- **the corners:** the seed s solves rᵢ·s = 1 for each mirror it sits off and 0 for the others. Apply
  the reflections x − 2(x·rᵢ)rᵢ until nothing new appears, merging corners within 10⁻⁹;
- **the cap:** over 600 corners, `ruleProblem` refuses it as too many to draw;
- **edges:** the nearest pairs (`polytopeEdges`: a uniform shape's edges are all one length).

**Tests** (`tests/ruleFamilies.test.ts`):
- in 4D: {4,3,3} off mirror 1 → 16 corners and 32 edges (tesseract); off mirror 4 → 8 and 24
  (16-cell); {3,4,3} → 24 and 96; {3,3,3} → 5 and 10; {3,3,5} → 120 and 720;
- in 3D: {4,3} → cube (8, 12), {3,5} → icosahedron (12, 30);
- {3,3,3} off the middle mirror → 10 corners (the rectified 5-cell);
- {3,2,4} off mirrors 1 and 4 → 12 corners (a duoprism);
- {3,3,6} refused (no finite shape);
- a mirror tesseract matches today's catalogue tesseract corner for corner (up to rotation and
  scale) and reads the same with perfect instruments (`labTruth`).

### 2. Coupled rhythms

**`CoupledRhythms`** (`src/sim/anomalies/rhythms.ts`, new):
- **its numbers:** rhythms k (2–4), their rates ω₁…ω₄ (rad/s), and the coupling K;
- **its motion:** the phases follow the Kuramoto rule, integrated with `src/sim/math/integrate.ts`;
- **its place in hidden space:** each rhythm turns in a plane of its own, (cos θᵢ, sin θᵢ), so in
  2k dimensions;
- **what follows (real, not chosen):** unlocked, the path never repeats and spans 2k directions.
  Fully locked, it is one circle in one plane: 2 directions, and the path repeats. Locking is a fall
  in the dimension the scan hears;
- **its start:** phases seeded from its id, so it can be seen locking after it is placed. Its body
  is its recent path, and its energy is the mean of ½|v|² over that path (as for Lorenz-96).

**Tests:**
- two rhythms with Δω = 0.1: at K = 0.12 the phase gap settles (a loop, dimension 2); at K = 0.08 it
  keeps drifting (never repeats, dimension 4);
- three rhythms with two near each other: the near pair locks first (dimension 4, from 6).

### 3. Ring, and a body at rest

**`ringFlow`:** today's `Lorenz96` class with N 4–8 and F 0–16, its own label and the same
equation. `Lorenz96` gains a floor on its scale, so a ring that comes to rest (all its parts at one
point) never divides by zero.

**A body at rest:** check that every instrument reads it without a NaN, and fix it where not:
- the Spatial Analyzer, the shadow (projection and clarity) and the Flow Probe;
- the rules (it fits no rule, honestly);
- weight 0, since no motion means no weight under the game's rule.

These guards fire only at zero spread, which no game body reaches, and the golden hash checks it.

**Tests:**
- N = 5: F = 0.5 rests (dimension 0, a point, weight 0); F = 8 reads as today's Lorenz-96 (chaotic,
  5 directions);
- a value just past the first change gives a repeating path.

### 4. Settling points

**`SettlingPoints`** (`src/sim/anomalies/settle.ts`, new):
- **its numbers:** points P (4–32), dimension d (3–5), how sharply they push s (0.5–4, where 1 is
  1/r), a settling rate, and spin rates ω₁ and ω₂;
- **its start:** points seeded on the sphere from its id;
- **its motion:** each tick, a fixed number of small steps along the push, kept on the sphere. On
  top it turns rigidly, which doesn't disturb the settling, since turning keeps every distance;
- **its shape:** corners are the points, and edges are the pairs within 1% of the closest distance,
  so edges appear as it settles;
- **an honest note:** with many points it can settle in a nearby arrangement that isn't the best
  one. That's a real property of the rule, not a bug.

**Tests:**
- d = 3: 4 → tetrahedron, 6 → octahedron, 12 → icosahedron;
- 8 settles into a square antiprism, not a cube (16 edges, not 12);
- d = 4: 5 → the 5-cell;
- the same id always settles the same way;
- Save as and Load resume it exactly.

### 5. The lab panels

**The contract:**
- `LabEdit` gains `{ kind: 'rule'; id; generator; params }` (`src/shared/lab.ts`);
- `applyEdit` (`labView.ts`) refuses what `ruleProblem` refuses, then calls the existing
  `labChangeKind` (keeping place, velocity, name and size; rebuilding the model, embedding and
  frame; clearing what was learned);
- `docs/PROTOCOL.md` lists it.

**Add** (`lab.ts`): the picker lists the four families after the catalogue objects. Place… drops
one with its default numbers.

**Selected** (`selected.ts`):
- the Kind menu adds the four families;
- a body made by a family gets a **Rule** section (`panel.section`) with one control per number:
  sliders for real numbers, choosers for whole ones, a tick per mirror for "sits off". Each
  applies when you let go and is one Undo step;
- below them, `ruleLabel` and the refusal reason when there is one;
- the panel rebuilds when the rule changes (its key includes the generator and numbers);
- the Truth section's hidden truth shows what perfect instruments read, which is the tool for
  seeing what a rule makes;
- every control has a tip.

**A scenario:** `lab/scenarios/rules.json`, with one body from each family, set apart with G = 0
(also a test: everything stays put).

### 6. The rule map

**`npm run rulemap -- <family>`** (`scripts/rulemap.ts`, new, modelled on `scripts/sweep.ts`):
- it steps through a family's numbers, and for each it places the body alone in a lab world and
  records its perfect readings with `labTruth`:
  - dimension heard;
  - shadow (corners and edges, or a path that repeats or never does);
  - motion (chaotic or regular, λ, rigid);
  - weight;
  - the rules' verdict;
- the default sweeps:
  - **ring:** N 4–8 × F 0–12 in steps of 0.5;
  - **rhythms:** k = 2 and 3 × K across the locking point;
  - **mirrors:** every finite angle choice in 3D and 4D × which mirrors the seed sits off;
  - **settling points:** d 3–5 × P 4–24;
- it writes `lab/rulemaps/<family>.{json,csv,html}`; the HTML is a table, coloured by what the
  rules made of each row, on the dev server at `/lab/rulemaps/<family>.html`;
- `lab/README.md` explains it.

### 7. Records

- `lab/README.md`: a *Rule families* section (each family, its numbers, what to try, the rule map).
- The brainstorm:
  - a new section, *Emergent rules: rule families*, with the operator's vision and its questions:
    the catalogue as families, names only when an outcome has one, the reveal as the rule,
    identity as the same family and numbers, and Geometricans' appraisals shaped by the family that
    made them;
  - what this round found;
  - the pin and to-do.
- The plan pair, with a progress note. Memory.

## Reused, not rewritten

- `labChangeKind` (`world.ts`) for the rule edit;
- `labTruth` (`src/sim/labTruth.ts`) for the readings and the rule map;
- `polytopeEdges` for edges;
- `integrate` (`src/sim/math/integrate.ts`) for the flows;
- `forkRng` for seeded starts;
- `Lorenz96` for the ring;
- `panel.section`, `tip()` and `button()` in the panels;
- `sweep.ts` and `sweepReport.ts` as the rule map's pattern;
- `scenarioFromWorld` and `sightingDef`, unchanged: a family is a generator and its numbers.

## Verification

- **After each part:** `npm run check` (typecheck, all tests, golden unchanged at v24), plus the
  part's own tests.
- **The rule map:** run it for each family and read the tables. Is the ring at rest at small F and
  chaotic at F = 8? Do the rhythms lock where K = Δω? Are the regular shapes where Coxeter puts
  them?
- **In the browser,** through the `verify-in-browser` skill, only on `game-test` (5174), in a tab of
  my own at `http://test.localhost:5174/?lab`:
  1. Load `rules`.
  2. Each family's body shows its Rule section.
  3. Mirrors: {4,3,3} off mirror 1 reads 16 corners; off mirror 4, 8.
  4. Rhythms: slide K past Δω and the hidden truth's dimension falls from 4 to 2 and the path
     repeats.
  5. Ring: F 0.5 reads a point, F 8 chaos.
  6. Settling points: 12 in 3D settle into 12 corners and 30 edges.
  7. Undo, and Save as with Load, resume exactly.
  8. No console errors; a screenshot as proof.
  - Then close my test tab and bring the operator's tab back to the front.

## Sources

- Coxeter, *Regular Polytopes* (Dover, 1973): Wythoff's construction, and the positive-definite test
  for finite reflection groups.
- Kuramoto (1975); Strogatz (2000), *Physica D* 143: coupled rhythms and locking.
- van Kekem & Sterk (2018), *Physica D*, doi 10.1016/j.physd.2017.11.008: Lorenz-96's first change
  is a travelling wave.
- Cohn & Kumar (2007), *J. AMS* 20, 99–148: the most even points on spheres.

## Progress (2026-11-11)

All parts built, each through the pre-commit hook (387 tests, golden unchanged at v24). Nothing
pushed.

| Part | Commit |
|---|---|
| 0. The recorded decisions and this plan | 952317a |
| 1. The family registry, rigid shapes, and Mirrors | b3786b7 |
| 2. Coupled rhythms | 04199b4 |
| 3. Ring, and a body at rest | 82655ec |
| 4. Settling points | b60a0d1 |
| 5. The lab panels | b5f6a59 |
| 6. The rule map | 4cd10cb |
| Fix: a rule change forgets the sighting's hidden truth | a71a3aa |

**Found along the way:**
- **A body at rest needed no guards:** every instrument read a resting ring cleanly (no
  directions, no NaN, and no rule fits). `Lorenz96` got only a floor on its scale.
- **The settling rate's default is 3, not 1:** at 1 some starts took 10 minutes to settle; at 3 all
  settle within about 3 minutes, and stay stable.
- **The square antiprism's two kinds of edge settle at two lengths** (1.171 and 1.288), so 8 edges
  count as equal, not 16; the test checks the two lengths.
- **Two rhythms lock exactly where the maths says** (coupling = the difference in their rates),
  both in the tests and in the rule map.
- **The game's classification names only 4D regular shapes,** so 3D and 5D shapes fit no rule and
  non-regular 4D shapes stay provisional: the main thing to change before families reach the game.
- **Found in the browser:** after a rule change, Show hidden truth kept the old readings; a rule
  edit now sends `labForget` (a71a3aa).

**Checked in the browser** (`game-test`, a tab of my own, closed afterwards; the server stopped; no
console or server errors):
- the `rules` scenario loads; each family's body shows its Rule section;
- Mirrors: ticking mirror 4 and unticking 1 turned the tesseract into 64 corners, then a 16-cell,
  and the hidden truth's perfect readings named it ("Regular 4-polytope · 16-cell");
- Rhythms: coupling 0.08 read 4 directions (quasi-periodic flow); 0.2 read 2 (periodic orbit);
- Ring: drive 1.2 a loop in 4 directions, 0.5 at rest (fits no rule), 8 chaos in 5; Undo put the
  drive back to 0.5;
- Settling points: 12 points read 12 corners and 30 edges.

**Not checked in the browser:** Save as with Load (the tests cover it tick for tick for settling
points; Save as would have written a file into `lab/scenarios/`).
