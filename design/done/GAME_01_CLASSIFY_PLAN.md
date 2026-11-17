# Build order step 1: the faceted classification (rules v25)

> **Status (2026-11-12):** built, rules v25. Saved as
> `~/.claude/plans/step1-faceted-classification.md` and copied to `design/done/GAME_01_CLASSIFY_PLAN.md`
> (if the two differ, the newer wins). It refines the build order guide's *Step 1*
> ([GAME_01_BUILD_ORDER_PLAN.md](../GAME_01_BUILD_ORDER_PLAN.md)) against the code.

## Context

**The problem:** the classification (`src/sim/classify.ts`) is one tree of four rules.
- It names only the six regular 4D shapes (`REGULAR_4_POLYTOPES`).
- It refuses to confirm any other shape: every 3D or 5D shape "fits no rule", and a 4D shape off
  the list stays provisional forever.

**What the operator agreed** (2026-11-11 and 12), before rule families can reach the game:
- describe every shape by what is measured;
- name the regular shapes in every dimension;
- confirm by the evidence, not by a list;
- a filterable, faceted classification, in which each facet earns its own tier;
- names as labels;
- first-finder credit per kind;
- "the same object" means the same family and numbers.

**This step builds the reading side of that.** The catalogue is unchanged: families reach the game
in step 2.

## What the code showed (2026-11-12)

1. **A good shadow already proves nothing hides.**
   - `readShadow` (`src/sim/instruments/projection.ts:256`) counts corners as seen: points closer
     than `MERGE_EPS` in the shadow merge.
   - `captureReasons` (`src/sim/evidence.ts:23`) grades any capture with a merged point weak.
   - So in a good capture every corner is its own cluster, and every true edge between two
     clusters is counted: **V and E are exact.**
   - Confirmation therefore needs no new multi-view machinery. The old gate, "the counts must be in
     the table", was belt and braces.
2. **Lengths are already measured** from the true corners ("the pair's parallax gives depth"), with
   noise `0.01·(2 − quality)` per length.
   - That noise only feeds the "equal edges" flag (`edgeCV < 0.05`), and it can make a good
     reading mislead.
   - Example: the square antiprism's two edge lengths, about 10% apart, blur into "equal" at low
     quality (the CV comes out about 4.7%).
   - **Recommended:** drop the noise. Lengths and corner-to-corner distances become exact for
     corners that are told apart.
   - Doubt then stays where it belongs, in overlap and crowding, which are already graded. Pillar 2
     holds: a good reading never misleads.
3. **Two naming tables exist:** `REGULAR_4_POLYTOPES` (classify) and `REGULAR`
   (`src/sim/ruleFamilies.ts:178`).
4. **Bug:** `src/client/plates/verse.ts:26` keys on `'chaotic-attractor'`, but classify emits
   `'chaotic-flow'`, so that verse never shows.
5. **An ambiguous probe** (`regime: 'ambiguous'`) matches no rule today, so the sighting gets "does
   not fit any known rule". With facets, the motion just reads "too close to call", provisional.
6. **The logbook window** is redrawn whole (`hud.ts` `redrawWindow`). Filter state must live
   outside the redraw.
7. **Weight wanders** (a chaotic flow's, up to ×3), so a weight facet would be stale at once. It
   stays evidence beside the facets until step 7 makes weight steady.

## The design

**Facets.** Each one comes from the evidence slots, and its tier is confirmed only when every slot
it uses is good.

| Facet | Value | From |
|---|---|---|
| `dimensions` | 0–8 | dimension |
| `form` | rigid shape · shifting shape (corners, not rigid) · flow | structure, dynamics |
| `corners`, `edges` | counts | structure (discrete) |
| `edgeLengths` | how many different lengths | structure (discrete) |
| `sameCorners` | every corner has the same edges and lengths | structure (discrete) |
| `distances` | how many different corner-to-corner distances | structure (discrete) |
| `motion` | turns rigidly · closes on itself · never repeats · chaotic · corners shift · too close to call | structure, dynamics |
| `divergence` | λ | dynamics |

**The overall tier:** confirmed iff the dimension, structure and dynamics slots are all good. This
is today's rule minus the table gate.

**Names, only when confirmed:**
- **A regular shape:** the counts, one edge length, every corner alike, and the corner distances
  match a regular shape in that dimension. Examples: "cube {4,3}", "the 6-cube", "tesseract
  {4,3,3}".
- **Flows** keep today's names: periodic orbit, quasi-periodic flow, chaotic attractor, with
  dimensions.
- **Anything else** is a description, e.g. "a rigid 4D shape: 64 corners, 192 edges, one edge
  length, every corner alike".
- **A provisional verdict** keeps today's plain words ("a rigid 16-point shape").

**`inconsistent`** stays only for one reading that contradicts itself or another good reading:
- rigid and chaotic at once: a rigid turn can't make nearby paths part;
- a good shadow that closes on itself, beside a good chaotic probe.

"Fits no rule" is retired.

**The kind**, only when confirmed, is a canonical string of what the instruments can tell apart:
- shapes: `shape/4D/64c/192e/1l/same/` plus a short hash of the exact distance spectrum
  (`hashString`, `src/sim/rng.ts:4`), so two shapes with equal counts but different forms are
  different kinds;
- flows: `flow/chaotic/5D`.

It is used for first-finder credit and for "confirmed as different things".

## Build

### Part 1. Shape names in every dimension (no rules change)
**New `src/sim/shapeNames.ts`:**
- **`regularShapes(k)`** gives, per regular shape in dimension k:
  `{name, alias?, schlafli, V, E, faces?, cells?, vertices: () => number[][]}`.
  - **k = 2:** polygons, 3–12 sides.
  - **k = 3:** the five Platonic solids.
  - **k = 4:** the six regular 4D shapes. Take the facts from `REGULAR_4_POLYTOPES`; vertices from
    `polytopeVertices` (`src/sim/anomalies/polytope24.ts:37`), and from `wythoff`
    (`src/sim/anomalies/mirrors.ts`) for the 600-cell and 120-cell.
  - **k ≥ 5:** the three that exist in every dimension:
    - simplex: k+1 corners, k(k+1)/2 edges;
    - cross: 2k corners, 2k(k−1) edges;
    - cube: 2ᵏ corners, k·2ᵏ⁻¹ edges;
    - each with its Greek alias as a fact (penteract, hexeract and so on).
- **`distanceSpectrum(vertices)`** gives the sorted distinct corner-to-corner distances from one
  corner, over the shortest, rounded to 3 decimals.
- **`nameShape({k, V, E, lengths, sameCorners, spectrum})`** returns the regular shape, or null.
  It requires:
  - the counts to match;
  - exactly one edge length;
  - `sameCorners`;
  - an identical spectrum.
  - Counts alone collide (the truncated tesseract and the 8-8 duoprism are both 64/128), and the
    spectrum keeps a confirmed name never wrong.

**`ruleFamilies.ts`:** `ruleLabel` uses `nameShape`, and the `REGULAR` table is deleted.

**Tests, new `tests/shapeNames.test.ts`:**
- every regular shape in 2–8D names itself from its own vertices;
- its edge count from `polytopeEdges` matches the table;
- non-regular look-alikes give null: mirrors 3·3·3 off 2 (rectified 5-cell, 10/30), the
  cuboctahedron (12/24), the runcinated tesseract (64/192).

**Commit:** "Name regular shapes in every dimension".

### Part 2. Richer readings and classification by facets (rules v25)
**`src/shared/protocol.ts`:**
- **The discrete `StructureReading`** gains `lengths: number[]` (the distinct edge lengths over the
  shortest), `sameCorners: boolean` and `spectrum: number[]`.
- **New types:** `FacetKey`, and `Facet {key, value, text, tier, from: ('dimension'|'structure'|'dynamics')[], reasons}`.
- **`Discovery`** gains `facets`, `kind?`, `firstOfKind?` and `foundAt: Vec3`.
- **`EntryView`** gains `facets?`. These are pooled facets, always provisional, because a link
  can be wrong.

**`src/sim/instruments/projection.ts` `readShadow`:**
- Lengths become exact: drop the `noise · rng.normal()` term.
  - `edgeCV` stays (now exact), and `regular` = one length.
  - Group lengths at 3 decimals of the shortest.
- Compute each cluster's degree and incident lengths, which gives `sameCorners`.
- Measure the spectrum from the first seen cluster's true corner to every other seen cluster.
- Seen clusters only, so a weak capture reports what it saw.

**`src/sim/classify.ts`, rewritten:**
- **`facetsOf(e)`** builds the facets: partial evidence gives partial facets.
- **`classify(e)`** returns:
  - `incomplete`, unchanged;
  - `inconsistent {why}`;
  - `classified {tier, ruleId, name, plainName, title, family, taxonomy, facts, weakReasons, facets, kind?}`.
- **`ruleId` values:** `regular-polytope`, `described-shape`, `shifting-shape`, `periodic-orbit`,
  `quasi-periodic-flow`, `chaotic-flow`.
- **`facts` keep the keys plates and verses read:** `Vertices`, `Edges per vertex`,
  `Ambient dimension`, `Largest Lyapunov exponent`, and so on. Add `Edge lengths`,
  `Every corner alike`, `Faces` and `Cells` where the table has them, and the Greek alias.
- **Delete** `REGULAR_4_POLYTOPES`. `dimWord` stays.

**`src/sim/evidence.ts`:** `discoveryOf` takes `an.pos` for `foundAt` and copies `facets` and
`kind`.

**`src/sim/world.ts`:**
- **`evaluate` (1330):**
  - revises when the tier, `ruleId`, name, title or any facet tier changes;
  - the inconsistent event text uses `why`.
- **A confirmation** sets `firstOfKind` from a new `firstKinds: Set<string>`. It is logged in the
  `classified` entry, so replays agree.
- **`knownDifferent` (1410)** compares `kind`; the auto-link and auto-split texts are unchanged.

**`src/sim/logbook.ts`:**
- `contradictions` also flags good shadows that disagree on lengths or `sameCorners`.
- `pooledVerdict` returns the plain name and the pooled facets.

**`src/sim/visibility.ts:155`:** fills `EntryView.facets`.

**`src/sim/labTruth.ts`:** passes `pos`. It already runs `classify`.

**Minimal client changes so it typechecks:**
- `src/client/ui/logbook.ts` `keptTogether` and `buildLinkChooser` compare `kind`;
- `src/client/plates/verse.ts` keys on `regular-polytope` and `chaotic-flow` (the bug fix).

**Bump `RULES_VERSION` to 25** (`src/shared/version.ts`).

**Tests:**
- **New `tests/facets.test.ts`:**
  - a tier per slot grade;
  - a 3D cube confirmed as "cube {4,3}";
  - the mirror 64-corner shape confirmed by description;
  - the 600-cell provisional (crowded);
  - an ambiguous probe gives provisional "too close to call";
  - rigid with chaotic is `inconsistent`;
  - kind strings;
  - `firstOfKind` (a second confirmation of the same kind is not first).
- **`tests/session.test.ts`:**
  - the demo gives `['an-a','regular-polytope','confirmed']`, `['an-b','chaotic-flow','provisional']`;
  - the direct cases: 'fits no rule' becomes rigid with chaotic; the 8/12 case becomes "described,
    confirmed when every slot is good".
- **The test helpers' discrete readings** gain the new fields, e.g. `shape()` in
  `tests/session.test.ts:192`.
- **Also update:** `tests/logbook.test.ts`, `tests/labTruth.test.ts` and
  `tests/ruleFamilies.test.ts`. In `ruleFamilies`, add perfect readings (via `labTruth`) of a mirror
  cube, a mirror 5-cube, and 64 corners.
- **`tests/oracles.test.ts` and `tests/variation.test.ts`** still expect `regular: true`, which
  exact lengths keep.
- **`tests/golden.json`:** the v25 entry, once everything else passes.

**Commit:** "Classify by facets: shapes in any dimension, named when regular".

### Part 3. Showing facets
- **`src/client/ui/hud.ts`, the Anomaly panel:**
  - a `.facets` row of chips under `.identity` (the template is at 536, the update at 589): each
    shows its value, with a confirmed or provisional style and a tip giving the reasons;
  - `slotText` adds "1 length · corners alike".
- **`src/client/plates/plate.ts`:**
  - facts come from the discovery;
  - the invariant strip's "Shadow" cell shows the lengths;
  - `rule ·` shows the new `ruleId`.
- **`src/client/ui/companion.ts` and `src/content/companionLines.ts`:** a line when a confirmation
  is the first of its kind.

**Commit:** "Show facets in the Anomaly panel, plates and companion".

### Part 4. Filters, agents and docs
- **New `src/shared/facets.ts`:**
  - `FacetFilter {dimensions?, form?, motion?, corners?, edges?, edgeLengths?, sameCorners?, tier?, firstOfKind?}`;
  - `matchFacets(facets, filter, extra)`.
  - It is shared, so humans and agents filter identically.
- **The logbook Entries tab** (`src/client/ui/logbook.ts:190`):
  - **The filter row:**
    - a dimensions chooser;
    - form;
    - motion;
    - corners (a number);
    - "confirmed only";
    - "first of its kind".
  - **Each control has a tip** (`tooltips.ts`).
  - **What it matches:** an entry matches through its confirmed discoveries' facets, or else its
    pooled facets.
  - **Filter state:** it lives in the module, so it survives redraws.
  - **Feedback:** a "showing N of M" line, and a Clear button.
- **`src/client/agentApi.ts`:**
  - `findDiscoveries(filter)`;
  - `getView`'s discovery gains `facets`, `kind` and `firstOfKind`;
  - the HELP text is updated.
- **Docs:**
  - `docs/INSTRUMENTS.md` (125–159): a facets table, names, kind, and the logbook text on "same
    kind";
  - `docs/PROTOCOL.md`: Discovery, EntryView and `findDiscoveries`;
  - `README.md`: the classification paragraph;
  - `lab/README.md` › *Rule families*: what the rules make of them.
- **Rule maps:** `npm run rulemap -- all`, regenerated and committed. Expect every readable mirror
  shape confirmed, and only the regular ones named.

**Commit:** "Logbook filters, findDiscoveries, and the docs".

### Records (end of step)
- The brainstorm: its pin, to-do 21 (step 1 done) and the step's findings.
- This plan's Progress note and its copy.
- Memory.

## Reused, not rewritten
- **Shapes:** `polytopeVertices` and `polytopeEdges` (`anomalies/polytope24.ts`); `wythoff`
  (`anomalies/mirrors.ts`).
- **Evidence:** `better`, `pooledEvidence` and `contradictions` (`src/sim/logbook.ts`);
  `captureReasons` and `discoveryOf` (`src/sim/evidence.ts`).
- **Readings:** `labTruth` (`src/sim/labTruth.ts`) for perfect readings in tests and the rule map;
  `scripts/rulemap.ts`.
- **Interface:** `tip()` and `button()` (`src/client/ui/framework/tooltips.ts`); the logbook's
  `h()` helper.

## Verification
- **Checks:** `npm run check` after each part (typecheck, all tests, and the golden guard with
  v25).
- **Writes:** each part's files land in one write (a scratch replace script), so the operator's tab
  reloads once. Check the dev server's log for files its watcher missed.
- **The census:** a census of all 288 mirror shapes was started on 2026-11-12, measuring how often
  counts alone collide and whether any non-regular shape matches a regular one's counts. Its numbers
  go into the Progress note. The design doesn't depend on them, because names and kinds use the
  exact spectrum.
- **Rule maps:** `npm run rulemap -- mirrors` before and after. The confirmed-and-named rows should
  be exactly the regular shapes; the other readable shapes confirmed by description; crowded ones
  provisional.
- **Browser, lab** (`verify-in-browser`, `game-test` on 5174, my own tab at `?lab`):
  - load `rules`, select the mirror body, and turn on Show hidden truth;
  - mirrors 4·3 (3D): confirmed "cube {4,3}";
  - off both ends: 64 corners, confirmed by description;
  - 5 mirrors at 4·3·3·3: "the 5-cube".
- **Browser, game:**
  - speed up, confirm a sighting through `geometrica.order`, then check `getView()` facets and
    `findDiscoveries({form:'rigid shape'})`;
  - the logbook filter row narrows the entries (`read_page`);
  - no console errors;
  - one screenshot;
  - close my tab and bring the operator's tab back to the front.

## Progress (2026-11-12)

All parts built, each through the pre-commit hook (414 tests, golden v25 = 780101f0). Nothing pushed.

| Part | Commit |
|---|---|
| 0. The design records and this plan | 5df3334 |
| 1. Shape names in every dimension | 5528088 |
| 2. Richer readings and classification by facets (rules v25) | eee5af8 |
| 3. Facets in the Anomaly panel, plates and companion | 3b82378 |
| 4. Logbook filters, findDiscoveries, docs, rule maps | 3b1e741 |

**Found along the way:**
- **Shapes with no name now confirm by description**, read perfectly: the tesseract's mirrors off both
  ends (64 corners, 192 edges), the truncated tesseract (64/128), the rectified tesseract (32/96),
  the cuboctahedron (12/24), the truncated icosahedron (60/90). Each has its own kind.
- **The mirror rule map** (274 rows, 2D to 4D): 265 confirmed and 9 provisional. Named: the
  triangle, square, pentagon and hexagon, all five Platonic solids, and the 5-cell, 16-cell,
  24-cell, tesseract and 120-cell. Provisional, all from crowded shadows (clarity just under 0.8 at
  the best of 96 views): the 600-cell from both its mirror settings, the 120-cell from one, and
  polygons of 8, 10 and 12 sides.
- **A ring at rest** (no directions heard) now reads as "at rest" instead of fitting no rule.
- **An ambiguous probe** now leaves the motion "too close to call" (provisional) instead of fitting
  no rule; "inconsistent" now means readings that contradict each other.
- **The census** of all 288 mirror shapes timed out (15 minutes) and wasn't needed: the rule map
  and the tests cover naming and kinds.

**Checked in the browser** (`game-test`, a tab of my own, closed afterwards; the server stopped; no
console or server errors): a sighting played to confirmation through the agent API read
"Quasi-periodic flow · 5 dimensions", first of its kind (kind `flow/never-repeats/5D`), with four
confirmed facets; `findDiscoveries` matched by form, dimensions, confirmed and first of its kind;
the logbook's filter row narrowed five entries to one (confirmed only), then to none (rigid shape,
"No entry matches these filters"), and the Anomaly panel showed the facet chips.

**Not checked in the browser:** the lab (opening `?lab` in the test tab was refused by the
permission check). The tests read the same shapes with perfect instruments (`tests/facets.test.ts`,
`tests/shapeNames.test.ts`).

**Found, not fixed (not from this step):** sent with the fleet to a bearing that ended 6 units from
a sighting's centre, the Witness Frame sat inside the sighting with no speed, its deep scan stuck in
"travel", for about 8 game minutes, until the sighting faded. Steering and units were not touched
in this step.
