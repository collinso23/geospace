# Build order step 3: triad flows, a polynomial-flow family (rules v29)

> **Status (2026-11-12):** built, rules v29: two of the three objects (the calm one left out; see *Progress*). Saved as
> `~/.claude/plans/step3-triad-flows.md` and copied to `design/done/GAME_01_TRIAD_FLOWS_PLAN.md` (if the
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

## Progress (2026-11-12)

Built in four commits through the pre-commit hook (456 tests, 26 new; golden v29 = 736dffbc). Nothing
pushed.

| Part | Commit |
|---|---|
| This plan | 4186bda |
| Part 1: the triad-flow family, and Draw another in the lab | 994633e |
| Part 2: the judge, and the triad rule map | d42e239 |
| Part 3: two triad flows in Sector 01 (rules v29) | 92e3fc9 |

**Changed from the plan, by measurement:**
1. **The calm 4D flow is left out.**
   - **Calm triad flows are genuine loops** (closest self-repeat 0.001–0.01).
   - **But the probe's λ wanders on them.** Over its 40 units of model time it ranged from about
     −0.08 to +0.12 from moment to moment. The probe measures how far a nudge along the loop
     stretches, and that follows the loop's changing speed.
   - **So a probe could read a loop as chaos,** and "closes beside a chaotic probe" then confirms
     chaos: a lie.
   - **The numbers:** none of about 40 calm candidates stayed within ±0.03 at every probe; 1 in 300
     draws passed in each size. So two entries, not three.
   - **Ready for later:** the judge and the check at spawn support `want: 'calm'`, so a calm one is
     one recipe entry once the probe can read a loop of uneven speed (tabled by the operator,
     2026-11-13: see the brainstorm's *Tabled 2026-11-13*).
2. **Pace 0.3, not 0.5, and a weight cap.**
   - **At 0.5** the kept chaotic flows weighed 2 to 2.6 times the ring of 5 (median).
   - **At 0.3,** a flow is kept only if its mean energy over the ten-minute look is at most 2.5, which
     is no heavier than the ring of 5 at standard sizes.
   - **Result over the sweep's 20 worlds:** the heaviest drawn is 0.82× (4D) and 0.92× (5D) the
     heaviest ring of 5; the ring of 6 stays the heaviest object (1.21×).
   - **Why pace:** the plan had the drive range narrowing; pace changes how fast a flow moves, not what
     it does.
3. **The judge watches ahead ten minutes,** judging at 11 moments and probing at 6. A flow is kept if:
   - it is chaos at every probe (λ > 0.25);
   - every direction is at least 2.5% of the strongest (a deep scan hears 1%);
   - it has settled (its spread within 0.8–1.25 of its first);
   - its path comes within 0.1 of repeating at no more than one moment.

   That last is the chief reason chaotic 4D draws are refused: a slow flow barely moves in the closing
   test's shortest lag (1 s), so it can seem to close.
4. **Clear share and redraws.**
   - **Clear share 18–55%:** step 2's band, which the puzzle test uses, instead of 15–60%.
   - **100 redraws, not 60:** only 4% of 4D draws pass, and with 60 about 7% of worlds fell back to
     the base.
5. **The logbook tells one kind apart by the revealed rule.** Chaos in 5D is now the ring of 5 or the
   5D triad flow. If a player links two such confirmations, they are split (`auto_split` names both
   rules), since each reveal shows its rule.
6. **A faster derivative** (flat arrays):
   - a full judge takes 28 ms in 4D and 35 ms in 5D;
   - a world draws both flows in about 0.25 s (median of 40 worlds; the slowest 0.8 s).
7. **The bases** are the rule map's picks:
   - kept chaos, at most 0.9 of the ring of 5's weight;
   - clear from 30–45% of 96 views;
   - passing their entry's own check;
   - of those, the one farthest into chaos (least λ 1.68 in 4D, 2.24 in 5D).

   The family's default in the lab is the 4D base.

**Checked:**
- **The rule map** (`lab/rulemaps/triad.*`, 300 draws each):
  - **4 parts:** at rest 32%, flat 44%, chaotic at first look 16% and kept 7%, calm kept 0.3%;
  - **5 parts:** at rest 17%, flat 41%, chaotic 35% and kept 23%, calm kept 0.3%;
  - **readings of every kept flow's shadows:** good and wrong 0; close calls 0% (median).
- **The clarity survey:** triad flow 4D clear 34%, 5D 28%, close calls 0%, good-wrong 0; the rest
  unchanged.
- **The gravity sweep:** at mass scale 0.15 every working station holds. Only the Flow Probe climbing
  out is overpowered, 18% of the time, as with the rings alone; the worst case is the ring of 6.
- **New tests:**
  - Lorenz-96 written as a triad flow;
  - every flow stays bounded across the whole reach;
  - the judge on the ring, the loop, a slow loop and the torus;
  - the bases;
  - every triad flow a world draws is chaos at every moment and confirmed by perfect readings;
  - good-wrong 0 for drawn flows;
  - the drawing speed;
  - the logbook's shared kind.
- **Browser** (`game-test`, my own tab):
  - **Game:** a fresh v29 world runs at 8× with no console errors.
  - **Lab, the 5D triad flow's Rule section:** 37 numbers, its drives shaded with the sector's reach.
  - **Lab, hidden truth:** the rule, its numbers, "perfect readings: 5 dimensions · a path · chaotic"
    and "the rules name it: Chaotic attractor · 5 dimensions".
  - **Lab, Draw another:** works; that draw came to rest.
  - **Not checked:** confirming a triad flow in a fresh world through `window.geometrica`, which would
    be a long playthrough. The tests confirm drawn flows with perfect readings instead.
