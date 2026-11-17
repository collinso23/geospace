# Build order step 8: relativistic motion (rules v35, v36)

> **Status (2026-11-13):** built, rules v35 and v36 (see *Progress*). Saved as `~/.claude/plans/step8-relativistic-motion.md`
> and copied to `design/done/GAME_01_RELATIVISTIC_MOTION_PLAN.md` (if the two differ, the newer wins). It
> refines the build order guide's *Step 8* (`design/GAME_01_BUILD_ORDER_PLAN.md`) against
> measurements. Step 7's plan stays in `~/.claude/plans/step7-weight-and-change.md`.

## Context

**Today:** the game runs at c = ∞ (`LAWS_01`, `src/content/sector01.ts:30`). Nothing stops a body or
a ship from going ever faster. Light speed exists only in the force lab's preview: clocks slowing
(`clockRate`) and the Spin pull (`spinPull`).

**The aim:**
- **Agreed 2026-11-12 (round three):** a top speed below light for everything, by real relativistic
  motion. Momentum grows without limit while speed only nears c, so the limit arrives smoothly and
  no energy is deleted. Each ship class's engines top out well below it.
- **From step 7:** the chosen c also sets how much heat weighs (ΔE/c²). Then tides can heat bodies
  falling to and fro through each other, which the old weight law made run away.

**First, as asked:** commit the brainstorm note (energy as a resource), before anything else.

## What measuring showed (2026-11-13, in memory only, nothing written)

1. **Speeds in the sector** (4 worlds × 15 minutes):
   - sightings: median 1.1 units/s, 90th percentile 4.3, 99th 9.8, fastest 31;
   - ships cruise at 14 to 26.
2. **The deepest wells are the ring flows** (weights 10,900–12,800, radius 32–36):
   - the depth at a centre reaches 910;
   - a light body falling through one moves at about 43 units/s;
   - triad flows reach 190–450; light shapes and clouds 9 at most.
3. **Step 7's runaway, explained:**
   - **The cause:** the weight law turns heat into weight as if light moved at only 3.5–9 units/s for
     light shapes and clouds (an exchange rate of 12–83). That is far below a ring flow's depth (910),
     so weight gained deep in its pull gave back more energy than the heat cost.
   - **What c must do:** keep c² well above the deepest well. With 2·depth/c² at most about 0.2, the
     weak-field formulas also stay sound. That needs c ≥ 95.
4. **c = 100, tried on the game's sector:**
   - **Clocks:** sightings' median 0.9989, 1st percentile 0.977, slowest 0.88 (a body falling through
     a ring flow). At a station 40 beyond a ring flow's surface, about 1.6% slow.
   - **Spin:** at most 0.035% of the pull on a Gravimeter's orbit round a spinning shape: real, but
     too small to notice.
   - **The Anchor:** its own pull slows a clock by 0.25%, so its Time hold stays borrowed (the
     Zeno ×0.4).
   - **Cost:** none measurable (0.7 s per 15-minute world, against 0.9 s).
5. **Heating falls, with heat weighing ΔE/c²** (6 worlds × 30 minutes):
   - **Heated passes:** 161, of them 140 falls, against almost none today.
   - **Light sightings:** of 75, 14 sped up more than 10%, 8 more than doubled; the most ran ×6.
   - **Weight:** at most ×1.07 at c = 100 (×1.23 at c = 60). No runaway.
   - **Capture:** none was caught inside a heavy flow. Those that entered one spent 6.6% of their
     lives inside, against 0.4% today.
6. **The Gravimeter:**
   - it times orbits in world time, so a slow clock doesn't bias it;
   - but with relativistic motion Kepler's law gains a factor γ (GM = γ·v²·r for a circle), about
     0.8% at a ring flow's station, so the reading corrects for it.
7. **Laws never reach the client** (`protocol.ts`). Light speed will: it is a law of the world, not a
   hidden spec (pillar 5).

## Choices in this plan (recommended; say if you'd rather otherwise)

1. **c = 100 units a second.**
   - ships at cruise reach at most 26% of it (they feel it by 3.5%);
   - a fall through a ring flow reaches 43% of it;
   - light would cross the sector in 70 s, if light's delay ever comes.
2. **Heat weighs ΔE/c²,** and tides heat falls as well as fly-bys:
   - a heated body's own motion runs faster (×√(1 + heat/its energy));
   - its weight barely moves.
3. **A tidal change is said** when its motion runs 5% faster, or its weight moves 1%, since the last
   one. Only a weight change marks a reading "before the change"; no other reading depends on its
   pace.
4. **Light's delay in what ships see stays out,** as agreed (to decide later).
5. **The weight law stays as it is,** reworded as what it is:
   - **What it is:** the game's rule for how much an anomaly weighs, from how fast its parts move and
     its size. It has the same form as astronomers' virial mass for a star cluster, scaled down
     (about 1/22 of what would hold it together by its own gravity, since its rule holds it).
   - **Why reword it:** with a finite c, "E = mc²" would mislead, because E/c² can't set it (that
     would be circular).
   - **No new premise:** only energy added later (heat) weighs ΔE/c².

## Build

### Part 1. Relativistic motion, and c = 100 (rules v35)

**The motion** (`src/sim/physics.ts`):
- **A new `kickVelocity(v, a, h, c)`:**
  - u = γv; u += a·h; v = u / √(1 + |u|²/c²);
  - with c = ∞ it returns v + a·h, exactly as today, so the lab's Newtonian scenarios don't change.
- **`stepFree`'s kicks use it.** The drift stays x += v·dt.
  - **Still symplectic:** kick–drift–kick on (x, m·u), since the motion energy depends on momentum
    alone.
  - **Momentum Σ m·u stays exact,** each kick equal and opposite.
- **The energy that's kept:** Σ m·u²/(1 + γ) + U, the stable form of (γ − 1)·m·c², which becomes
  ½mv² at c = ∞. A new `kineticEnergy(m, v, c)`.
- **Flag (physics):** this is special relativity's motion in Newton's gravity, not general
  relativity. It is sound while v²/c² and 2·depth/c² are small (at most 0.19 and 0.18 here).
  - Orbits precess at a sixth of general relativity's rate (the relativistic Kepler problem).
  - Moving bodies still pull by their rest weight.

**Ships** (`src/sim/units.ts`):
- **`thrust`:** the engines change u, not v, so the same thrust gains less speed near c; gravity
  likewise. In a straight line, a steady push in u is a constant proper acceleration (hyperbolic
  motion).
- **`steer`, `brake` and `thrust`** take `c` (6 call sites in `world.ts`).
- **Each class's `maxSpeed`** is its top speed under its own power, as today; gravity can carry it
  faster, never to c.
- **The Gravimeter's free fall** (`world.ts`, the weighing step) kicks by `kickVelocity`.

**The world** (`src/sim/world.ts`):
- **`properRate`** takes the tick's bodies instead of rebuilding both arrays on every call (the
  guide's fix). `ageSightings` builds them once; `updateUnit` already has them.
- **Clocks go live:**
  - a sighting's life drains at its proper rate (its own pull aside, as today);
  - a ship's work takes longer deep in a pull (`o.ticks += tick`, already written).
- **Spin goes live** (`spinOf` each tick for rigid shapes, already written).
  - **Flag:** its pull is the one-way form used in satellite geodesy, so with c finite, momentum is
    exact only up to it (at most 0.035% of the pull near a spinning shape).
- **The Gravimeter's weighing** corrects Kepler's law by its orbit's γ (M = γ·4π²a³/(G·T²)), and
  sets its circular speed from γv² = GM/r.
- **`tidalPass`'s energy book** uses `kineticEnergy`. After the pass:
  - momentum is kept as Σ m·u, by u_a = P/M + q·n/m_a and u_b = P/M − q·n/m_b;
  - q is found by bisection, the motion energy rising with q;
  - heat beyond what the motion holds is cut to fit, as now.
  - Weight still follows step 7's law in this part.

**c:** `LAWS_01.c = 100`.
- **The sweep** (`scripts/sweep.ts`) uses `LAWS_01.c` and reports the fastest speed as a share of c,
  and the slowest clock; regenerated.
- **The lab's finite-c scenarios** now move relativistically too: `clock-in-a-well` (c 60) and
  `lense-thirring` (c 40). They are measured, and their expectations kept or re-set with the reason
  written in the scenario's note.

**A scenario,** `lab/scenarios/light-limit.json` (c 100):
- a Parallax Scout dropped from far into a ring flow's pull;
- a light shape falling through the ring flow's centre;
- a new expectation, `under {body, share}`: speed stays below the share of c, through the run.

**Tests** (a new `tests/relativity.test.ts`):
- pushing forever (a = 1000 for 10,000 steps) never reaches c, and nears it smoothly;
- at c = 10⁶ a two-body orbit matches c = ∞ to 1e-6;
- a two-body run at c = 50 keeps Σ kinetic energy + U within the step's error (bounded, not
  drifting), and Σ m·u exactly;
- a Scout under full thrust at c = 30 stays below 30;
- `properRate` with the tick's bodies equals `clockRate` with every body;
- the Gravimeter weighs a ring flow within 2% at c = 100 (the γ correction);
- `tidalPass` balances to 1e-9 with relativistic motion energy, and momentum Σ m·u is exact.

The golden entry for v35.

**Commit:** "Relativistic motion: nothing reaches light speed, now 100 units a second (rules v35)".

### Part 2. Heat weighs ΔE/c², and tides heat falls (rules v36)

**Weight** (`world.ts`, `physics.ts`):
- **The weight law gives its weight at its own pace:** m₀ = mass scale × size³ × long-run energy. It
  stays on `AnomalyRuntime`.
- **Its inner energy** is E = m₀ × size² × energy × pace².
- **Its weight** is m₀ + (E − E₀)/c² = m₀ × (1 + size² × energy × (pace² − 1)/c²): only the heat
  weighs, by ΔE/c². That is 0 at c = ∞, so in the lab's Newtonian scenarios heat adds no weight.
  - It is a function of pace, so `paces` replays still rebuild it exactly (Save as, Undo).
- **`reweigh`** (lab law, size, rate and kind changes) uses the same.
- **The comment on `anomalyMass`** is reworded (choice 5).

**Tides** (`physics.ts` `tidalPass`, `world.ts` `tides`):
- **Falls too:** the `bound` refusal goes; every close pass within reach is heated.
- **A heated body's pace** rises by √(1 + heat/E), and its weight by heat/c². The book still closes:
  momentum Σ m·u, and motion energy, every pull and both inner energies add up to what they were.
- **The slow-pass reduction already limits itself:** a body whose own motion runs faster takes less
  heat from a slow pass.
- **A change is noted** when its pace has moved 5% or its weight 1% since its last noted change
  (`TIDES.notice` becomes `{ pace: 0.05, weight: 0.01 }`).
  - It touches `['mass']` only if the weight moved 1%; otherwise there is an event and no mark.
  - The event says "its motion sped up ×1.3 in a close pass with Anomaly α".
- **The reveal** keeps "its motion sped up ×N since it appeared (tides)".

**Scenarios:**
- **`tidal-pass`** takes the game's laws (c 100). The `heated` expectation now reads the pace factor,
  with a weight check close to 1.
- **A new `deep-fall.json`:** a light 5-cell falling to and fro through a ring flow. Over 10 minutes:
  - its pace climbs (at least ×1.3);
  - its weight stays within ×1.1;
  - it is never caught (`stays` and `separation` checks).

**Tests** (`tests/tides.test.ts` updated):
- heat weighs exactly heat/c², and at c = ∞ not at all;
- a falling pair is heated and the book balances to 1e-9;
- `deep-fall` runs 30 minutes with no runaway;
- Save as resumes a heated body exactly;
- a 5% pace change is said without a mark, and a 1% weight change marks the weighing.

**Checks:**
- **The sweep** counts noticed changes per hour.
- **The live sector:** if it says too much, raise the pace threshold, and say so in Progress.

The golden entry for v36.

**Commit:** "Heat weighs E/c², so tides can heat bodies falling through each other (rules v36)".

### Part 3. Light speed and slow clocks, shown honestly (no rules change)

**Protocol** (`protocol.ts`):
- `SectorLayout.lightSpeed`;
- `UnitView.clock?`, present when a ship's clock runs 1% slow or more (its own ship, so pillar 5
  holds).
- Filled in `visibility.ts`.

**HUD** (`hud.ts`): the ship's status adds "its clock runs 2% slow here (deep in a pull)", so slower
work is explained (pillar 2).

**Words:**
- **The field guide** (`fieldGuide.ts`) gets a note, "Light speed". It is unlocked by a found sighting
  or one of the player's ships passing a third of light speed, or a ship's clock running 1% slow.
- **The Lens:** one line, once.
- **`shipGuide.ts`:** each class's cruise speed is its top speed under its own power, and gravity can
  carry it faster, never to light speed.
- **The agent help** (`agentApi.ts`): `getView().lightSpeed`, and a unit's `clock`.

**Lab:**
- the Selected and Bodies panels show speed as a share of c when c is finite;
- the Laws line already shows c.

**Docs:**
- `README.md`;
- `docs/PROTOCOL.md`;
- `docs/INSTRUMENTS.md`: the Gravimeter's γ correction; tides heating falls, weight by ΔE/c²;
- `lab/README.md`: the new scenarios; the old *Known limits* note "Tides heat fly-bys only" goes;
- `CLAUDE.md`'s physics line: Newtonian gravity with relativistic motion.

**Commit:** "Show light speed and slow clocks: the ship's status, the field guide and the agent view".

### Records
- **The brainstorm:**
  - its pin;
  - to-do 21 (step 8 done);
  - the *Forces* rows: Speed of light and Top speed;
  - *Energy as a resource*'s background: heat now weighs ΔE/c², and moving bodies still pull by
    their rest weight (the remaining gap, for the Relativity session).
- **This plan's Progress,** and its copies.
- **Memory:** status, plus a note that a multi-line `npx tsx -e` hangs on Windows (the `.cmd`
  wrapper drops the lines), so call `./node_modules/.bin/tsx`.

## Reused
- **The force lab's relativity preview:** `clockRate`, `potentialAt`, `spinPull`, `spinOf`, the c
  slider (`physics.ts`, `world.ts`, `lab.ts`).
- **The tides:** `tidalHeat` and `tidalPass`'s cut-to-fit bisection; the `paces` replay
  (`anomalies/create.ts`).
- **Changes:** `noteChange` and the stale-reading marks (step 7).
- **Tests:** the scenario expectation kinds (`tests/scenarios.test.ts`); `scenarioFromWorld` for Save
  as.

## Risks
- **Not general relativity:** special relativity's motion in Newton's gravity, flagged above. Fine
  for a top speed, and honest about what it leaves out.
- **Changes become common** in Part 2 (about 1 in 5 light sightings over 3 hours). They are counted
  in the sweep, and the threshold is tuned if needed.
- **The lab's finite-c scenarios** may need new expectations; each reason is written in its note.
- **Determinism:** only `Math.sqrt` is added, in a fixed order; replays and Save as are tested.

## Verification
- **Checks:**
  - `npm run check` after each part;
  - goldens v35 (Part 1) and v36 (Part 2); Part 3 leaves them.
- **Physics:**
  - `npm run probe -- light-limit` and `-- deep-fall`;
  - the scenarios;
  - `npm run sweep`.
- **Browser** (`verify-in-browser`, `game-test` on 5174, my own tab):
  - **lab, `light-limit`:** the falling Scout's speed nears but stays under c in the Bodies panel,
    with the speed shown as a share of c;
  - **lab, `deep-fall`:** the light body's hologram turns faster with each pass, and its weight barely
    moves;
  - **game:** a fresh v36 world at 8× with no console errors; a ship sent to a ring flow's station
    shows its clock line.
  - One screenshot, then close the tab and bring the operator's tab back to the front.
- **Commits:**
  1. the brainstorm note;
  2. this plan: "Record step 8's plan: relativistic motion";
  3. Part 1;
  4. Part 2;
  5. Part 3;
  6. the records.

  Nothing is pushed.

## Progress (2026-11-13)

Built through the pre-commit hook (547 tests; golden v35 = 7ba41d6c, v36 = f08f0467). Nothing pushed.

| Part | Commit |
|---|---|
| The brainstorm note (energy as a resource) | 4e64602 |
| This plan | 9755ec7 |
| Part 1: relativistic motion, light speed 100 (rules v35) | 775d80e |
| Part 2: heat weighs ΔE/c², and falls heated (rules v36) | 77d5bad |
| Part 3: light speed and slow clocks shown | de13304 |
| A slow clock spoken of only for a ship at work | a2e37e6 |

**Changed from the plan:**
1. **Falls are caught (tidal capture).** The plan said a falling body is never caught.
   - **In the sector it is rare:** 1 of 75 light sightings in 3 hours.
   - **Dropped at rest beside a ring flow, it always is** (`deep-fall`): its swing shrinks pass by pass
     (300, 165, 99, 64, 45 units out, minute by minute), and after about 10 minutes it swings 14
     units out, inside the ring flow, its motion 5.7× as fast and its weight ×1.053.
   - **Real physics:** tidal capture (Fabian, Pringle and Rees 1975).
2. **A swing wholly inside the larger body isn't heated.** Found by the above: inside a uniform ball
   the tide is the same everywhere, so a swing that stays inside feels no change. Without this the
   model kept heating it, and stopped it dead at the centre.
3. **Tides can be switched off in a lab scenario** (`"tides": false`, lab only). `falls-from-above`
   and `dense-pass` use it to check the stepping alone: with tides on, a falling body no longer climbs
   all the way back.
4. **`lense-thirring` launches at the circular speed relativistic motion needs** (11.0 units/s, not
   Newton's 11.2): Newton's speed widened the orbit and slowed its turn by 17%.
5. **A ship's slow clock is spoken of only while it works** (found in the browser check). Cruising
   already slows a clock by 2–3% (a Scout at 26 units/s: 3.4%), but travel runs on the world's clock.
   - The status line, the Lens and the field guide's note speak only of a ship at work.
   - `unit.clock` stays the raw rate for agents.
6. **The tide docs moved into Part 2** (the plan had put every doc in Part 3).
7. **`light-limit` has the flung shape only** (no Scout); ships are tested in
   `tests/relativity.test.ts`.
8. **The sweep counts changes per hour,** in place of big weight changes, which heat no longer makes.

**Checked:**
- **Tests (547):**
  - **relativistic motion:** never reaching c; Newton's to 1e-6 at low speed; momentum exact and
    energy bounded at half light speed; a circle needs γv²r = GM; a Scout told to pass light speed
    only nears it;
  - **the Gravimeter:** within 1% at c = 100;
  - **tides:** the book at two thirds of light speed to 1e-9; heat weighing exactly ΔE/c²; capture
    with no runaway;
  - **the view:** the slow clock and its note.
- **Scenarios:**
  - `light-limit`: reaches 0.9515 of light speed, where Newton's motion would pass it;
  - `deep-fall`: caught; motion ×5.7, weight ×1.053;
  - `tidal-pass` at c 100: motion ×1.51, weight ×1.002; it leaves at 22.9 units/s.
- **The sweep, at the game's laws:**
  - stations unchanged (the Flow Probe climbing out 17%);
  - the slowest sighting clock 0.86–0.89; the fastest sighting 31–35 units/s;
  - 15.5 tidal changes an hour in the honest record;
  - no sighting reached the edge (1.1% before);
  - at 6.7× the game's gravity the fastest body moved at 69 units/s, where Newton's motion gave 88.
- **Browser** (`game-test`, my own tab):
  - **lab, `light-limit`:** the Bodies panel read "94.99 · 0.95 c"; Selected "(0.95 of light)";
  - **lab, `deep-fall`:** weight 49.98 → 52.62, then held, the body still swinging;
  - **game:** a fresh v36 world; `getView().lightSpeed` 100;
    - the Flow Probe at work on a heavy flow read "Probing Anomaly δ · 13% · clock 4% slow (deep in
      a pull)";
    - the Light speed note unlocked;
    - no console errors.
- **Not checked:** the operator's own world, which reloaded with each change and starts fresh at v36.
