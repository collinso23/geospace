# Build order step 7: weight from somewhere, and anomalies that change (rules v33, v34)

> **Status (2026-11-13):** built, rules v33 and v34 (see *Progress*). Saved as `~/.claude/plans/step7-weight-and-change.md` and copied
> to `design/done/GAME_01_WEIGHT_AND_CHANGE_PLAN.md` (if the two differ, the newer wins). It refines the build order guide's *Step 7*
> (`design/GAME_01_BUILD_ORDER_PLAN.md`) against measurements. Step 6's plan stays in
> `~/.claude/plans/step6-per-body-steps.md`.

## Context

**Today:** an anomaly's weight is worked out again every tick from the energy of its motion
(`world.ts:687`), so a chaotic flow's weight wanders with nothing paying for it. Nothing in play can
change an anomaly, so the agreed layers 2–4 of honest stale readings were parked.

**The aim** (agreed 2026-11-12, "growth's foundations first"): close the energy book. Weight
changes only when something pays for it, anomalies can change during their life, and readings say
so honestly. It is the foundation growth, and later negative weight, will stand on.

**The operator's choices (2026-11-13):**
1. **One plan, three parts, in order:** steady weight; honest stale readings; tides that change
   anomalies.
2. **The "its weight isn't fixed" clue moves to the Flow Probe,** which reports how much a flow's own
   motion swings.

**Agreed earlier** (*Open › Readings that go stale*, 2026-11-08):
- nothing may use hidden truth: the player learns of a change only through their own ships;
- a change a ship sees brings an event line, a "before the change" mark and a restart of work in
  progress;
- with no ship there, a reading only carries its age;
- the logbook never clears a discovery, only dates it.

## What measuring showed (2026-11-13, throwaway runs)

1. **Today's weights swing far more than recorded** (5th to 95th percentile, over 3 hours):
   - the ring of 5 by ×1.5 and the ring of 6 by ×2.2;
   - the 4D and 5D triad flows by ×39 and ×12.
2. **A steady weight is cheap.** Ten minutes of model time puts a flow's average energy within 2–4%
   of its 3-hour average (30 minutes: within 1–4.5%). It costs 30–70 ms, once per object.
3. **Every model's energy is the mean of ½|v|² over its body, per unit size, per game second
   squared** (`spec.ts:81`).
   - **So its internal energy in game units** is weight × size² × that energy: the kinetic energy
     of its parts.
   - **Its chaos rate is measured in its own model time** (`dynamicsProbe.ts:18`). So speeding up an
     anomaly's motion leaves its dimension, shadow and chaos readings untouched. It changes only its
     weight and how fast it visibly moves.
4. **Tides in the live sector** (12 worlds × 15 minutes, 27 close passes within 600). Heat from
   Spitzer's tidal-shock estimate (1958), softened for passes through a body and reduced for slow
   passes (Weinberg 1994; Gnedin and Ostriker 1999):
   - **9 passes change a weight by more than 1%, and 6 by more than 10%.** All 6 are light shapes or
     clouds grazing a heavy flow within about 40 units. They come out 1.5–2.4× heavier, their motion
     24–54% faster.
   - **Heavy flows barely change:** their own fast motion absorbs a slow pass.
   - **With the energy book closed,** the heat comes out of the pair's motion. Nothing is captured.
5. **Weight isn't used by the classification or the logbook,** so the readings tides can stale are
   weighings.

**Changed from the guide:**
- **A change is a hidden pace, not a motion edit.** Its own motion runs faster, and it keeps its
  rule and numbers, so it is still the same object, of the same kind.
  - Replays rebuild changes because the sim is deterministic.
  - The lab's Save as stores the pace.
- **The heat is real tidal heating, from its size and weight,** so no strength needs choosing.
- **The Gravimeter's "steady" goes:** a weight no longer rises and falls during a weighing.

## Build

### Part 1. Steady weight (rules v33)

**The weight** (a new `src/sim/weight.ts`):
- **`meanEnergy(def)`:** its motion energy averaged over 10 minutes of model time, from its starting
  state (phase 0), so every sighting of one object weighs the same.
  - **Cached** by family and numbers.
  - **Rigid shapes and clouds,** whose energy is constant, take no time.
- **Weight** = mass scale × size³ × `meanEnergy` × pace² (pace is 1 until Part 3).
- **Set when a sighting is made** (`world.ts` `runtime`), and kept on `AnomalyRuntime` (`meanEnergy`,
  `pace`).
- **Worked out again only** when the lab changes it:
  - its size, rates or kind (`labResize`, `labSetMotion`, `labChangeKind`);
  - the laws (a new `World.labSetLaws`, called by `labView`'s `laws` op).
- **`moveSightings`** no longer reweighs every tick.

**The clue moves to the Flow Probe:**
- **The probe** samples its target's motion energy every tick of its watch.
  `DynamicsObservation.swing` and `Evidence.dynamics.swing` are the 95th over the 5th percentile
  (1.00 for anything rigid).
- **The reading's line** gains "its motion swings ×1.5" (`world.ts` probe record, `hud.ts`).
- **The Lens,** on a swing of 1.2 or more: the motion surges and ebbs, yet its weight holds, because
  weight follows its long-run average (`companionLines.ts`, `companion.ts`).
- **The field guide's "A weight" note** loses its "rose and fell" clause, and says weight follows how
  it moves on average.
- **`steady` goes** from `GravimeterObservation` and `Evidence.mass`, and from:
  - `world.ts weighed()`;
  - `hud.ts`;
  - the companion;
  - `shipGuide.ts` (the Gravimeter's page);
  - the agent help;
  - `docs/PROTOCOL.md`.

**Scripts:** the sweep's station check uses `meanEnergy` (it averaged 60 samples), regenerated.

**Tests** (`tests/weight.test.ts`; `tests/gravimeter.test.ts` updated):
- **A chaotic flow's weight never changes tick to tick,** and is mass scale × size³ × its 10-minute
  mean.
- **Two sightings of one object,** at different phases, weigh the same.
- **The lab's resize, rate, kind and law changes** reweigh.
- **The probe:** a triad flow's swing is well above 1, a ring's above 1.1, and a tesseract's exactly
  1.
- **The Gravimeter's "rises and falls" test** becomes: it weighs a chaotic flow within 2%, as it does
  a shape.
- **The golden entry for v33.**

**Commit:** "Weight comes from an anomaly's long-run motion, so it holds steady; the Flow Probe reads
the swing (rules v33)".

### Part 2. Honest stale readings (no rules change)

The machinery, general, though only Part 3's tides use it in play.

**In the sim** (`world.ts`):
- **`noteChange(an, touches, why)`,** where `touches` lists the evidence slots the change makes stale
  (`'mass'` for tides; `'structure'` and the rest for later changes such as growth).
  - **Every change goes in the honest record.**
  - **Seen by a ship** (one within its detection range of the surface, or working on it):
    - an `anomaly_changed` event ("Anomaly α changed: its motion sped up in a close pass. Its
      weighing from before is marked.");
    - each touched slot gets `changedSince` (the tick);
    - a confirmed discovery gets `changedSince` too, and is sent again, dated, never cleared;
    - work in progress whose reading the change would mix restarts, with a line:
      - a weighing goes back to its approach;
      - a scan or probe starts its watch again;
      - a survey starts again.
  - **Unseen:** nothing reaches the player; the readings keep only their age.
- **`better()`:** a reading taken after a change beats a marked one, whatever its confidence.
- **The classification leaves marked slots out.** Tides never mark the slots it uses, so nothing
  changes today, but growth will need it.

**Protocol** (`protocol.ts`):
- `Slot.changedSince?`;
- `Discovery.changedSince?`;
- the event `anomaly_changed`.

**Client:**
- **The Anomaly panel and the logbook** tag a marked reading "before the change", and a dated
  discovery reads "it has changed since".
- **The Chronicle** shows the event, and the Lens says it once per sighting.
- **The agent help** explains `changedSince`.

**Tests** (`tests/change.test.ts`, calling `noteChange` directly):
- a seen change marks only the slots it touches, dates the discovery and says so;
- an unseen one says nothing and marks nothing, though the honest record has it;
- each kind of work in progress restarts;
- a fresh reading replaces a marked one;
- a change touching the structure leaves the classification without that slot.

The golden v33 is unchanged.

**Commit:** "Honest stale readings: a change a ship sees marks what it touched, restarts work and
dates the discovery".

### Part 3. Tides change anomalies (rules v34)

**The heat** (`src/sim/physics.ts`, a new `tidalHeat`):
- ΔE = (4/3)·G²·M²·m·⟨r²⟩ / ((b² + R²)²·V²) × (1 + x²)^(−3/2), where:
  - ⟨r²⟩ = 3/5 · size² (a uniform ball);
  - R is the larger radius;
  - x = ω·√(b² + R²)/V, with ω = √(2·energy) × pace its own rhythm.
- The references are in the comment.

**A pass** (`world.ts`, after the step):
- **Detecting it:** each pair of live sightings keeps its last separations; a minimum within reach
  is a close pass, with b and V from that tick.
- **Each body takes its heat:**
  - its internal energy E = weight × size² × energy × pace² grows by ΔE;
  - so its pace rises by (1 + ΔE/E)^(1/4) and its weight by (1 + ΔE/E)^(1/2).
- **The book closes:**
  - the pair's momentum is kept;
  - its relative speed is set so that motion energy, every pull (all bodies, with the new weights)
    and the internal energies add up to what they were;
  - if the heat would take more than the motion holds, it is cut to fit.
- **A change,** once its weight has moved 1% since its last noted change, goes to Part 2's
  `noteChange(an, ['mass'], …)`. It names the other body only if that one has been found.

**Pace in the world:**
- the model advances by the tick × pace;
- the Spin preview's part speeds scale by pace;
- `Scenario.pace` and `AnomalyDef.pace` let Save as and Undo resume exactly;
- a confirmed reveal adds "its motion sped up ×1.24 since it appeared (tides)".

**Words:**
- a field guide note, "Tides", unlocked by the first change a ship sees;
- the Lens;
- the Ships page: a recurrence weighs the same "unless tides have heated it".

**A scenario,** `lab/scenarios/tidal-pass.json`:
- a light 5-cell skims a heavy flow;
- a new expectation, `heated {anomaly, atLeast}`, on its weight factor;
- `stays` and `separation` checks that it flies on.

**Tests** (`tests/tides.test.ts`):
- **The heat** follows the formula: ×1/16 at twice the softened distance, and less for a slow pass
  than a fast one at the same distance.
- **The book** balances through a pass to 1e-9 (the step's own error aside), and momentum is exact.
- **Its effect:**
  - a heated body's dimension, shadow and chaos readings are what they were;
  - its weight rises by the square root of its energy's rise.
- **Seen and unseen** passes behave as Part 2 says.
- **Save as resumes** a heated body exactly.
- **The golden entry for v34.**

**Checks:**
- **The sweep** counts passes that change a weight by more than 10%.
- **The live sector:** passes measured again against the estimate (about one large change in every
  30 minutes of play).

**Commit:** "Tides heat anomalies in close passes, paid for by their motion (rules v34)".

### Docs (with each part)
- **`docs/INSTRUMENTS.md`:**
  - weight from the long-run average;
  - the probe's swing;
  - marked readings and dated discoveries;
  - tides.
- **`docs/PROTOCOL.md`:**
  - `swing`;
  - `steady` gone;
  - `changedSince`;
  - `anomaly_changed`.
- **`README.md`:** steady weight and tides.
- **`lab/README.md`:** `tidal-pass`, and weight in the lab.

### Records
- **The brainstorm:**
  - its pin;
  - to-do 21 (step 7 done);
  - *Open › Readings that go stale*: layers 2–4 built;
  - *If gravity could break*: the energy book closed.
- **This plan's Progress note,** and its copy.
- **Memory.**

## Reused
- **The weight law:** `anomalyMass` (`physics.ts`); `createModel` (`anomalies/create.ts`).
- **The probe:** its per-tick sampling in `finishProbe` (`world.ts`).
- **Readings:** `better()` and the logbook's pooling (`logbook.ts`).
- **The tick record:** `emit`, `record` and the outbox (`world.ts`).
- **Close passes:** per-pair tracking, as step 6's `pairLevel`; `potentialAt` (`physics.ts`).
- **The lab:** `scenarioFromWorld` and `scenarioSector` (`scenario.ts`), and the expectation kinds
  (`tests/scenarios.test.ts`).

## Risks
- **A modelling choice to flag:** an anomaly takes in tidal heat by speeding up its own motion,
  keeping its rule's shape. The heat itself is real physics, and energy and momentum stay closed.
  It is not a second invented premise, but it is a choice.
- **Bigger changes than intuition suggests:** a light body grazing a heavy flow can come out twice
  as heavy, because the weight law makes motion energy heavy. Measured at about one in every 30
  minutes of play.
- **Determinism:** passes are found from tick-end positions in a fixed order; replays and saves are
  tested.

## Verification
- **Checks:**
  - `npm run check` after each part;
  - Part 1 adds the v33 golden entry, Part 2 leaves it, Part 3 adds v34.
- **Physics:**
  - `npm run probe -- tidal-pass`;
  - the scenarios;
  - the sweep;
  - the live sector's passes.
- **Browser** (`verify-in-browser`, `game-test` on 5174, my own tab):
  - **lab, `sandbox`:** a chaotic flow's weight holds still in the Bodies panel, and the probe's
    reading shows its swing;
  - **lab, `tidal-pass`:**
    - the light body's weight jumps at the pass and its hologram turns faster;
    - a Gravimeter's earlier weighing is marked "before the change", with the event in the
      Chronicle;
  - **game:** a fresh v34 world runs at 8× with no console errors.
  - One screenshot, then close the tab.
- **Commits:**
  1. this plan: "Record step 7's plan: weight from somewhere, and anomalies that change";
  2. Part 1;
  3. Part 2;
  4. Part 3;
  5. the records.

  Nothing is pushed.

## Progress (2026-11-13)

Built in three commits through the pre-commit hook (531 tests, 22 new; golden v33 = c0caeefa, v34 =
bc589355). Nothing pushed.

| Part | Commit |
|---|---|
| This plan | fdac42d |
| Part 1: steady weight, and the probe's swing (rules v33) | e602b5d |
| Part 2: honest stale readings | e970d4d |
| Part 3: tides in close fly-bys (rules v34) | 86bbe52 |

**Changed from the plan:**
1. **Tides heat fly-bys only** (the operator's choice, 2026-11-13, after measuring).
   - **What changed the numbers:** with steady weight the sector is calmer, and nearly every close
     pass is a light body falling to and fro through a heavy flow, not flying past.
   - **Heating fly-bys only:** about 14 heated passes in 3 hours, none changing a weight by 1%.
   - **Heating the falls too:** about 11 big changes in 3 hours, but the weight law makes motion
     energy heavy (it weighs as if light were about 4 units a second), so weight gained deep in a
     pull feeds itself. One test body grew 19-million-fold.
   - **Heating falls waits for step 8,** when light speed sets how much heat weighs (ΔE/c²).
2. **A pace change is kept as a step** (`AnomalyDef.paces`), replayed by `createModel` as the lab's
   rate edits are, as the guide first proposed. Save as and Undo need its exact place in its motion,
   which elapsed ticks alone can't give once its pace has changed.
3. **A pass is found from where things are now:** its closest approach falls in the coming tick. Not
   from a history of separations, so a world picked up again finds the same passes.
4. **Steady weight calmed the sector:**
   - triad flows no longer spike to 39× their weight and fling things;
   - fewer sightings reach the edge (1.1% in 15 minutes, from 3.8%);
   - the median speed fell from 1.38 to 1.25.
5. **The tests take about 20 s instead of 15,** since each drawn flow is weighed over ten minutes of
   its motion, once.

**Checked:**
- **Tests:**
  - steady weight (6);
  - stale readings (5);
  - tides (9), including the energy book to 1e-9 with momentum exact, and Save as picking a heated
    body up exactly;
  - the `tidal-pass` scenario: the light body comes out 1.47× heavier, its motion 21% faster, and
    leaves at 19.5 units a second instead of 25.
- **The sweep:**
  - stations are unchanged (the Flow Probe climbing out 17%, from 16%);
  - big tidal changes: none at the game's arrival speeds, 0.56 an hour across all 256 runs.
- **Browser** (`game-test`, my own tab):
  - **lab, `sandbox`:**
    - the heavy flows' weights held still in the Bodies panel;
    - the probe's reading said "its motion swings ×1.87";
    - the Chronicle said "Anomaly η changed: its motion sped up in a close pass with Anomaly ζ, and
      it weighs more";
    - after a weighing of Anomaly α, a later pass gave "Its weighing from before is marked", and its
      Anomaly panel read "2 min ago · before the change ≈ 218 ± 37,800 · by its fall";
  - **game:** a fresh v34 world ran 3,200 ticks at 8× with no console errors.
- **Not checked:** the `tidal-pass` scenario on screen (the sandbox showed the same in play); the
  operator's own world, which reloaded with each change.
