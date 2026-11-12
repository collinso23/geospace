# Build order step 3: triad flows, a polynomial-flow family (rules v29)

> **Status (2026-11-12):** approved, building. Saved as
> `~/.claude/plans/step3-triad-flows.md` and copied to `design/GAME_01_TRIAD_FLOWS_PLAN.md` (if the
> two differ, the newer wins). It refines the build order guide's *Step 3*
> (`design/GAME_01_BUILD_ORDER_PLAN.md`) against measurements.

## Context

**The aim:** step 3 brings the agreed rule for motion, polynomial flows (Sprott 1994): each
direction's speed is a sum of simple terms, giving endless different chaotic and calm flows. The
operator wants anomalies to be 4D and up (2026-11-12).

**The operator's choice for the starting sector (2026-11-12):** a chaotic flow in 4D, one in 5D, and
a calm one in 4D. Each is half as likely as the nine, and each world draws its own.

## What measuring showed (2026-11-12, throwaway scripts)

1. **Random polynomial coefficients don't work in 4D and 5D.**
   - **The test:** each coefficient −1, 0 or 1 with chance 0.1 or 0.2 of being non-zero.
   - **4D (12,000 tries):** 2 chaotic. Most flew apart (70–90%), lay flat (spanning fewer
     directions) or came to rest.
   - **5D (8,000 tries):** none chaotic.
   - **So the guide's plan fails here:** search random coefficients, keep the bounded ones.
2. **Triad flows work.** The nonlinear part only trades energy between parts in threes (each triad's
   three terms sum to zero), each part is damped (−xᵢ) and driven (Fᵢ), and turning couplings are
   allowed (wᵢⱼ = −wⱼᵢ). This is the class of fluid and weather models: energy-conserving quadratic
   terms, as in Lorenz 1963 and Obukhov's hydrodynamic-type systems.
   - **Every member is bounded,** by real mathematics: the energy can't grow past the drive.
   - **Lorenz-96 is a member:** each cyclic triad (p, p+1, p+2) with coefficients (0, 1, −1).
   - **Measured on random draws** (triad numbers −2..2, couplings −1..1, drives 0..12):
     - none flew apart;
     - 4D: 17% chaotic and 11% calm (2,000 draws);
     - 5D: 40% chaotic and 6% calm (1,500 draws);
     - the rest came to rest or lay flat.
   - **So each world can draw its own flows on the grid** and let the check at spawn keep the right
     ones. No precomputed library is needed, unlike the guide.
3. **The probe's rule is in model time:** chaotic when λ > 4σ (0.12 at full quality), calm when
   |λ| < 3σ (`instruments/dynamicsProbe.ts`). A drawn flow must sit clearly on one side.
4. **A calm path that closes slower than the 50 s watch would give a good "never repeats" that is
   wrong.** The catalogue avoided it by keeping the loop at 36–44 s. Drawn calm flows need the same
   guard: one that closes over a long run but not within the watch is refused.
5. **A chaotic 5D triad flow is the same kind as the ring of 5.** Both are "flow/chaotic/5D": no
   reading tells them apart. That's honest, but "each kind is exactly one object" stops being true
   for Sector 01, so the doc and the logbook test change.

## Build

### Part 1. The triad-flow family (lab only; no rules change)
- **New `src/sim/anomalies/triad.ts`, `TriadFlow(dims, numbers)`:**
  - **The rule:** dxᵢ/dt = Σ triads (a·xⱼxₖ, b·xᵢxₖ, c·xᵢxⱼ with c = −a−b) + Σⱼ wᵢⱼxⱼ − xᵢ + Fᵢ.
  - **The motion:** it follows `Lorenz96`'s pattern (`anomalies/lorenz96.ts`):
    - RK4 through `integrate` (`math/integrate.ts`, maxH 0.01);
    - a spin-up of 50 model time units, then a 600-point history;
    - `center` and `scale` from the history;
    - energy = mean ½|ẋ|² over the last 64 points × pace² / scale²;
    - `takeMotion` and `clone`.
  - **Replays identically on any machine:** it uses only adding and multiplying.
- **The family `triadFlow`, "Triad flows"** (`src/sim/ruleFamilies.ts`), radius 32:
  - **Numbers:**
    - `dims` (whole, 3–6);
    - `pace` (0.1–2, step 0.05, a rate);
    - per triad i<j<k: `t{i}{j}{k}a` and `t{i}{j}{k}b` (whole, −3..3);
    - per pair: `w{i}{j}` (whole, −2..2);
    - per part: `F{i}` (0–16, step 0.5; drives are rates).
  - **In use:** `numbersInUse` keeps only those for `dims`: 4D has 20 numbers, 5D has 37.
  - **`ruleLabel`:** "a triad flow in 4D, driven at 6, 0, 10, 4 (3 triads, 2 couplings)".
  - **The `rule` text:** the equation above, naming Lorenz-96 as a member.
  - **`buildModel`** (`anomalies/create.ts`) builds it.
- **The lab's Rule section** (`src/client/lab/selected.ts`): **Draw another** for a triad flow picks
  numbers at random on the recipe's grid (seeded by a counter) and sends a `rule` edit. Show hidden
  truth then shows what it makes.
- **Tests (`tests/ruleFamilies.test.ts`):**
  - Lorenz-96 with 5 cells, written as a triad flow, has the same derivative as `ringFlow` at random
    points, and is chaotic (λ > 0.25);
  - 200 random draws in 4D and 5D never fly apart over 10 minutes;
  - the same numbers always give the same flow;
  - Save as and Load resume exactly.
- **Commit:** "Lab: triad flows, a polynomial-flow family that stays bounded".

### Part 2. Telling a flow's motion, and the rule map (lab only)
- **New `src/sim/flowJudge.ts`, `judgeFlow(model, d)`** returns
  `{regime: 'chaotic' | 'calm' | 'rest' | 'flat', lambda, closesInWatch, slowLoop, nearLine}`:
  - **rest:** almost no motion;
  - **flat:** a perfect deep scan hears fewer than d directions. It reuses `runSpatialAnalyzer` at
    full quality, so a "4D" flow truly spans 4;
  - **chaotic:** λ > 0.25, by `lyapunovBenettin` (`instruments/dynamicsProbe.ts`);
  - **calm:** |λ| < 0.03;
  - **closes in the watch:** its last 50 s comes within 0.02 of repeating;
  - **slow loop:** it never repeats within the watch, but does over 600 s;
  - **near the line:** its closest self-repeat is within the close-call band (0.05–0.08).
- **The rule map** (`scripts/rulemap.ts`): `npm run rulemap -- triad` draws 300 seeded flows each in
  4D and 5D over the recipe's ranges. It reports:
  - regimes, λ, clear-view shares and close calls;
  - the weight against the rings' weight.
  - It writes `lab/rulemaps/triad.{json,csv,html}`.
- **Base settings, pinned in tests:** from the map, one good chaotic 4D flow, one chaotic 5D flow and
  one calm 4D flow. These are each entry's fallback.
- **Commit:** "Lab: telling a flow's motion, and the triad rule map".

### Part 3. Three new objects (rules v29)
- **`RecipeEntry`** (`src/sim/recipe.ts`) gains:
  - `want?: 'chaotic' | 'calm'`;
  - `base?` (fallback numbers, in place of the middle of the ranges);
  - `redraws?` (default 8);
  - `clearShare?: [lo, hi]`.
- **A helper,** `triadNumbers(d, ranges)`, writes the many numbers of an entry.
- **`spawnProblem`** (`src/sim/spawnCheck.ts`) takes the entry. When `want` is set, `judgeFlow` must
  agree, and the flow must:
  - not be flat;
  - not be a slow loop;
  - not be near the line at spawn;
  - if calm, close in the watch or never repeat at all.

  With `clearShare` set, the share of clear views among its 24 must fall inside it. `objectTraits`
  uses the entry's `redraws` and `base`.
- **The entries** (`src/content/recipes.ts`), each weight 0.5, pace 0.5, drives 0–12, triads −2..2,
  couplings −1..1, clear share 15–60%, 60 redraws:
  - "triad flow, chaotic, 4D";
  - "triad flow, chaotic, 5D";
  - "triad flow, calm, 4D".
- **Bump `RULES_VERSION` to 29**, and add a golden entry.
- **Tests:**
  - **Spawn:** over 10 seeds, each new entry's object has the wanted motion, and perfect readings
    (`labTruth`) confirm it as a chaotic attractor in 4D or 5D, or a periodic orbit or quasi-periodic
    flow in 4D.
  - **`tests/puzzle.test.ts`:** good-wrong 0 for the new flows, over their drawn objects.
  - **Speed:** drawing all three objects for a world takes under 2 s.
  - **`tests/logbook.test.ts`:** "names exactly one object" allows the one shared kind (chaotic 5D),
    and checks it is the only one.
- **Gravity:** `npm run sweep` compares the new flows' pull at the stations with the rings'. If
  they're heavier, the drive range narrows before committing.
- **Docs:**
  - `docs/INSTRUMENTS.md`: the recipe table; "each kind is one object" becomes "one shared kind";
    the check at spawn;
  - `README.md`: the objects list;
  - `lab/README.md`: Triad flows under *Rule families*, the rule map, Draw another.
- **Rule maps:** regenerated.
- **Commit:** "Three triad flows in the starting sector, each world its own (rules v29)".

### Records
- The brainstorm: its pin, to-do 21 (step 3 done) and the findings.
- This plan's Progress note and its copy.
- Memory.

## Reused
- **Models:** `Lorenz96`'s model pattern; `integrate` (`math/integrate.ts`).
- **Instruments:** `lyapunovBenettin`, `runSpatialAnalyzer`, `periodicityResidual`,
  `viewClarityOf`, `REPEAT_LINE` and `NOISE_BOUND`.
- **The recipe and spawn path:** `spawnProblem`, `objectTraits` and `drawNumbers`; `forkRng`.
- **Lab and readings:** the Rule section; `labTruth`.
- **Scripts:** the rule map and the clarity survey.

## Verification
- **Checks:** `npm run check` after each part. Parts 1–2 leave the golden unchanged; Part 3 adds v29.
- **The rule map:** shares close to the measured 17%/40% chaotic, and the base settings' λ and clear
  shares.
- **The clarity survey:** good-wrong 0, and close calls reported for the new entries.
- **Browser** (`verify-in-browser`, `game-test` on 5174, my own tab):
  - in a fresh world, confirm a triad flow through `window.geometrica`; its reveal shows the triad
    rule and its numbers;
  - in the lab: a triad flow's Rule section and Draw another;
  - no console errors, one screenshot, then close the tab.
