# Build order step 6: per-body steps, the fast-pass fix (rules v32)

> **Status (2026-11-13):** approved. Saved as `~/.claude/plans/step6-per-body-steps.md` and copied
> to `design/GAME_01_PER_BODY_STEPS_PLAN.md` (if the two differ, the newer wins). It refines the build order guide's *Step 6*
> (`design/GAME_01_BUILD_ORDER_PLAN.md`) against measurements.

## Context

**Today:** every sighting moves in one velocity-Verlet step per 0.1 s tick (`stepFree`,
`src/sim/physics.ts:123`). A fast pass through a heavy body's middle comes out a little too fast or
too slow:
- **`falls-from-above`:** its swings run 2% high after 3 minutes;
- **a small, dense heavy body:** it flings the light one away (+30% energy in 3 minutes);
- **the live sector:** each pass is off by up to 0.25%.

The fixed step is the cause, not the gravity law (`lab/README.md` › *Known limits*).

**Agreed with the operator (2026-11-08, *Gravity at scale*):** not a split for everyone, which pays
on every body to fix the few in a close pass. Instead, **per-body steps**:
- a body in open space keeps 0.1 s;
- only bodies in a close pass take smaller steps;
- the server's tick stays 0.1 s.

It is the cheap option at the larger world's scale (step 10).

## What measuring showed (2026-11-13, throwaway runs)

1. **The error comes from crossing a body's surface.** Inside a body its pull grows with distance
   from the centre; outside it falls off. The pull's slope jumps at the surface.
   - **The size of the error:** each crossing costs about (ω·dt)²/2 of the energy, where
     ω = √(G·M / R³) is the body's own inner rhythm. That gives 0.2% a crossing in
     `falls-from-above`.
   - **So the guide's rule is too lax:** a step of 0.1–0.2 of the pair's free-fall time never
     refines this case. It takes 0.005.
2. **A pair's level, from its own free-fall time** τ = √(r³ / (G·(m₁ + m₂))), with r at least the
   larger radius. Its step is the largest half, quarter, … of a tick under 0.005·τ.

   | Run | Today | Per-pair, 0.005 |
   |---|---|---|
   | `falls-from-above`, energy after 3 minutes | 2% | 0.0005% |
   | the same after 30 minutes | 1.2% | 0.0006% |
   | the dense heavy body (radius 10), after 30 minutes | 29% (340% at worst) | 0.007% (0.05% at worst) |

3. **Levels must be chosen from both ends of the tick.** The finer of the start and the end
   predicted by drifting is the time-symmetric choice (Hut, Makino and McMillan 1995). Choosing
   from the start alone leaves the dense case 4.4e-3 off after 30 minutes; both ends, 6.8e-5.
   - **Run forward 2 minutes, reversed and run back,** it returns to within 1e-9 units of where it
     began (today's step does too).
4. **By pairs, not by bodies,** each kick is equal and opposite, so momentum stays exact (1e-14).
   It is a split of the pull into pair groups, each stepped at its own rate (r-RESPA: Tuckerman,
   Berne and Martyna 1992; Pelupessy, Jänes and Portegies Zwart 2012). With no pair close, a tick is
   exactly today's step.
5. **In the live sector** (8 worlds × 15 minutes):
   - a pair is refined in 4.3% of ticks;
   - never deeper than 32 steps a tick;
   - on average, a fifth of one extra pair-pull a tick.
6. **Cost:** 1.4× today's at 12 bodies, within the guide's 2×. The prototype's 4–6× at 100–400
   bodies came from rebuilding every body's list whenever any pair was close. The build only does
   that for the bodies in a close pass, and skips the level test for far pairs by distance alone.

**Changed from the guide:**
- **By pairs, not by bodies,** so momentum stays exact and only the close pair's pull is
  sub-stepped.
- **A factor of 0.005, not 0.1–0.2** (point 1).
- **Down to 1/256 of a tick, not 1/16.** The dense case needs 64; the sector never goes past 32.
- **Only the free-fall time,** not the crossing time r/v as well. A fast pass past something light
  barely bends, so refining it would only cost.

## Build

### Part 1. Per-pair steps (rules v32)

**Physics** (`src/sim/physics.ts`):
- **`CLOSE_PASS = { share: 0.005, finest: 8 }`.** A pair's step is at most `share` × its free-fall
  time, in halves of the tick, never finer than 2^-`finest` of it.
- **`pairLevel(a, b, laws, dt)`:**
  - 0 when G or the weights are zero;
  - a quick distance test first: a pair can only need refining within (dt/share)^(2/3)·(G·M)^(1/3),
    so far pairs skip the square root;
  - the finer of the levels at the start and at the drifted end.
- **`stepFree` becomes a nested kick–drift–kick** (same signature):
  - **Group the pairs:** every pair of moving bodies gets its level. Level 0 holds every far pair,
    plus the pulls of `sources` (ships, which keep their own 0.1 s steps), the edge's wall and the
    Spin preview's drag.
  - **Step the groups:** `advance(ℓ, h)` kicks group ℓ by h/2, then either runs `advance(ℓ+1, h/2)`
    twice or, at the deepest level present, drifts every body by h; then kicks group ℓ by h/2 again.
  - **The level-0 kick** is today's `accelAt` over everything for a body in no close pair. A body in
    one leaves its close partners out of that list.
  - **A pair's kick:** `accelAt` on each body from the other alone, so it is equal and opposite and
    keeps the inside-ball rule.
  - **Each body's `steps`** (2^its finest level this tick) goes on `Body.steps`.
- **The header and `stepFree`'s comment** say what it does, and cite r-RESPA and the time-symmetric
  choice.

**The world** (`src/sim/world.ts`): `moveSightings` copies each body's `steps` onto its runtime
(`AnomalyRuntime.steps`, hidden), for the lab. Ships are unchanged: they steer by engines at 0.1 s.
The Gravimeter's orbits stay as `tests/gravimeter.test.ts` checks them.

**Scenarios:**
- **`falls-from-above`:**
  - its note loses the 2% caveat;
  - its `returns` tightens from 8 units to what the build measures (about 1);
  - its heavy body's `stays` stays.
- **A new `dense-pass`:** the same fall, its heavy body shrunk to radius 10 at the same weight (the
  old fling case). Its light body comes back to within a few units of its start after each swing,
  and its heavy body stays put.

**Tests** (a new `tests/steps.test.ts`):
- **With no pair close, a tick is exactly today's step,** checked against a copy of today's Verlet
  step kept in the test.
- **`falls-from-above`** keeps its energy within 1e-4 after 3 and 30 minutes.
- **The dense pass** keeps it within 1e-3 over 30 minutes.
- **Momentum is exact** to 1e-12 through close passes.
- **Reversible:** forward 2 minutes, reversed, back to within 1e-6 units.
- **Levels:**
  - far pairs are 0;
  - a pair's level follows the rule and never passes `finest`;
  - ships are never refined;
  - the drifted end counts as well as the start.
- **`steps`:** a body in a close pass reports more than 1, a body in open space 1.
- **The existing physics, gravimeter, orbit and scenario tests** pass as they stand (the Kepler
  checks should only improve).
- **The golden entry for v32.**

**Checks:**
- `npm run probe -- falls-from-above` and `dense-pass`;
- `npm run sweep` (regenerated): its runtime against today's, and sightings' speeds;
- the live sector's passes, measured again: each pass's error, today up to 0.25%.

**Docs:**
- **`lab/README.md`:**
  - *Known limits*: the fast-pass entry becomes what the steps do, what remains (ships at 0.1 s,
    the 1/256 floor) and the numbers;
  - the scenario table: `falls-from-above` and `dense-pass`.
- **`docs/INSTRUMENTS.md`,** if it mentions the fixed step.

**Commit:** "Bodies in a close pass take smaller steps, so fast passes keep their energy (rules
v32)".

### Part 2. Steps in the lab (no rules change)

- **`LabBody.steps`** (`src/shared/lab.ts`), filled from the runtime in `buildLabState`
  (`labView.ts`).
- **A Steps column in the Bodies panel** (`src/client/lab/bodies.ts`): 1 in open space, 2–256 in a
  close pass. Its tip: how many steps this body took last tick, the finest of its pairs.
- **The Selected panel's readout** gains the same.
- **`lab/README.md`:** the column.

**Commit:** "Lab: how many steps each body takes a tick".

### Records
- **The tabled calm triad flows,** already written into the brainstorm and the triad-flow plan pair
  but not committed: their own commit, "Record calm triad flows as tabled", before this plan's.
- **The brainstorm:**
  - its pin;
  - to-do 21 (step 6 done);
  - *Gravity at scale*: the energy fix built;
  - the findings.
- **This plan's Progress note,** and its copy.
- **Memory.**

## Reused
- **The pull:** `accelAt`, with its inside-ball rule and its Spin preview drag; `wallPush`
  (`physics.ts`).
- **Scenarios:** `falls-from-above` and its expectation kinds (`returns`, `stays`, `staysOnLine`);
  `scenarioSector`.
- **The lab:** the Bodies panel's columns (`bodies.ts`) and the Selected panel's truth readout.
- **Scripts:** the probe and the sweep.

## Risks
- **Outcomes change wherever a pair comes close** (4% of ticks in the sector), so it is a rules
  bump and a fresh world. With nothing close, a tick is identical.
- **Cost at scale:** the level test is one more pass over every pair. Far pairs skip it by
  distance, and step 10's tree replaces every-pair loops anyway.
- **Bodies whose weight changes within a tick** (chaotic flows) keep this tick's weight throughout,
  as today.

## Verification
- **Checks:** `npm run check` after each part. Part 1 adds the v32 golden entry; Part 2 leaves it.
- **Physics:** the probes, the scenarios, the sweep, and the live sector's passes, as above.
- **Browser** (`verify-in-browser`, `game-test` on 5174, my own tab):
  - **lab, `falls-from-above`:** the light body's Steps rises while it passes through and falls
    back to 1 out in the open;
  - **lab, `dense-pass`:** the light body swings back as far as it began, no longer flung;
  - **game:** a fresh v32 world runs at 8× with no console errors.
  - One screenshot, then close the tab.
- **Commits:**
  1. "Record calm triad flows as tabled";
  2. this plan: "Record step 6's plan: per-body steps";
  3. Part 1;
  4. Part 2;
  5. the records.

  Nothing is pushed.
