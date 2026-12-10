# Step 11h: upgrades

> **Status (2026-12-09): built (rules v66); closed.** Approved the day it was drafted. Progress notes are in
> *Progress*, at the end; the numbers in [GAME_01_11H_MEASUREMENTS.md](GAME_01_11H_MEASUREMENTS.md).
>
> **Background:**
> - the brainstorm's *Step 11d session*, points 2 and 15;
> - *Decided while building 11e*, 5 (the tow of a heavy flow runs dry);
> - *Decided while building 11f*, 7;
> - step 11's outline ([GAME_01_STEP_11_PLAN.md](GAME_01_STEP_11_PLAN.md), *11e to 11h*).

## Context

11h is the last part before step 11 closes and the playtest. It adds three upgrades to research:
- **the Miner's and the Tender's storage** (point 2): heat stays the bulk resource, and Tender trips are
  its cost;
- **the Anchor's bigger charge** (point 15): its clock hold lasts two minutes, and a tow of a chaotic
  flow of 10,000 or more runs dry within 95 to 135 s.

They are researched at 11f's flat step.

Today research has two upgrades, the fleet limit and the Mothership's maximum (`src/sim/research.ts`). They
keep their values on the player's record (`src/sim/record.ts`).

**Charges are drawn as shares of a full charge** (`world.ts`):
- the Anchor's clock hold is `dt / ANCHOR.drainSeconds`;
- its place hold is `strain × dt / ANCHOR.placeSeconds`.

So a bigger `full` alone would cost more to refill, and last no longer. The drains must be measured
against the standard charge.

## Decided with the operator (2026-12-09, while drafting)

1. **The storage upgrades add room with engines to match.** Each level adds room, and engines able to
   move its weight.
   - Full, a Miner works where it does now, and a Tender keeps about half its push. Empty, both are a
     little quicker.
   - The cost is the research. Engines stay free in step 11 (point 26).
   - Room alone was the other choice: a Miner at 400,000 would keep half its push and work farther out,
     filling from a heavy flow in about 19 minutes instead of 4.
2. **Two levels each, at the flat step** (100 then 200 points and rhythm; 1 then 2 minutes):

   | Upgrade | Level 1 | Level 2 | Notes |
   |---|---|---|---|
   | The Miner's store | 300,000 | 400,000 | |
   | The Tender's store | 450,000 | 600,000 | |
   | The Anchor's charge | 120 rhythm | 180 rhythm | The clock hold lasts 4, then 6 minutes. Level 2 should tow the heaviest flow about 1,000 units, to be confirmed by measuring |

## Part 0: measure first

Throwaway scripts go in the scratchpad: 11f's `loads.mts` and 11e's `towCost.mts`, with the upgrades
applied by hand. Results go in `design/done/GAME_01_11H_MEASUREMENTS.md`. (Built after Part 1's code, which the measuring needs: the upgrades are set by hand on the player's record.)

1. **Storage** (the 12 chaotic flows of 11f, with engines to match):
   - the Miner at 300,000 and 400,000: fill times, whether it holds, and backing out;
   - the Tender at 450,000 and 600,000, on the Miner's far side: whether it holds while filling, and
     after it moves off;
   - Tender trips per chaotic flow, at each level.
2. **The Anchor's charge** at 60, 120 and 180:
   - the clock hold's length;
   - the place hold over 15 minutes;
   - tows of chaotic flows of 10,900 and 18,200 over 600 and 1,000 units: whether each arrives, and what
     it spends;
   - whether `TOW_COST` still errs high, and by how much, at each size.
   - If level 2 can't tow the heaviest flow 1,000 units, its value goes up until it can. That is said in
     the measurements file.

## Part 1: the three upgrades (rules v66)

- **In `research.ts`:**
  - `UpgradeId` gains `minerStore`, `tenderStore` and `anchorCharge`, two levels each from `COSTS`.
  - **Labels:** "Miner's store", "Tender's store", "Anchor's charge".
  - **Lines:** "More room in every Miner's store, with engines to move its weight"; the same for the
    Tender; "A bigger charge for every Anchor: its holds and tows last longer".
  - None needs a kind confirmed first. They name ships, not sightings, so pillar 5 holds.
- **In `record.ts`:** `PlayerRecord` gains `carry` and `chargeFull`, values by kind that the upgrades
  set, as `fleetLimit` and `maximum` are set today.
  - A snapshot keeps them, since the player's record is written whole. A test proves it.
- **`world.ts` reads the upgraded values through two helpers:**
  - `carryOf(u)`: the player's value, else `KINDS[kind].carry`.
  - `chargeOf(u)`: the kind's charge, with the player's `full`.
  - They replace every read of `KINDS[...].carry` and `charge.full` there: the mine step's room, the
    transfers (`exchange`), the warnings (`warnOf`, `transferWarning`), the charge's spending, top-up and
    refill, and `massOf`. They also replace the Miner's progress in `visibility.ts`.
- **Engines to match:**
  - Each tick, beside `carried`, the world sets `u.thrustMass`: the hull's weight plus the room the
    upgrade added, over c².
  - `ownEngines` (`units.ts`) gives `accel × thrustMass / (mass + carried)`.
  - `fullEngines` (`kinds.ts`) takes the carry and charge it is given. The mine order passes the
    upgraded ones, so the working range stays where it is.
- **The Anchor's charge lasts longer:**
  - The clock and place drains (`world.ts`, the holding step) are multiplied by the standard `full` over
    the upgraded one.
  - So is `towCost`'s share of a charge, which keeps the tow warning true.
  - Refills still take 240 s, drawing the bigger amount from the store.
- **The view says it:**
  - `UnitView.carry`: a carrier's store limit now (`protocol.ts`, `visibility.ts`).
  - The Miner's and the Tender's cards say "... at most" from it.
  - The Economy panel's Research section lists the new upgrades, since it is drawn from `upgradeViews`.
- **Tests:** a new `tests/upgrades.test.ts`.
  - The new upgrades are in the view, with the flat step's costs.
  - With the Miner's store at level 1, a Miner fills to 300,000, and its full engines and working range
    are as before (within 1%).
  - A Tender at level 2 takes 600,000.
  - The Anchor at level 1: its clock hold lasts 240 s; a refill draws 120 rhythm; the tow estimate halves.
  - A save taken after research carries every value.
  - Tests that pin the list of upgrades (`research.test.ts`, the view) are updated.
- **Docs:**
  - the README's research list;
  - `docs/PROTOCOL.md` (the upgrades, `UnitView.carry`);
  - the agent help (`agentApi.ts`: the station's upgrades);
  - the Ships pages (`client/kinds/miner.ts`, `tender.ts`, `anchor.ts`, `researchStation.ts`).
- `RULES_VERSION` 66; the golden entry goes in last.

## Critical files

| Part | Files |
|---|---|
| 1 | `src/sim/research.ts`, `record.ts`, `world.ts` (`carryOf`, `chargeOf`, `thrustMass`, the Anchor's drains, `towCost`), `units.ts` (`ownEngines`, `Unit.thrustMass`), `kinds.ts` (`fullEngines`), `visibility.ts`, `shared/protocol.ts`, `client/kinds/*`, `agentApi.ts`, docs, `tests/upgrades.test.ts` |
| records | `design/done/GAME_01_11H_MEASUREMENTS.md`; at the close: the brainstorm, step 11's outline, the history and the status |

## Verification

- **Each part:** `npm run check` (959 tests now), then the golden entry last.
- **Part 0:** the measurements file, each level measured, and level 2 of the Anchor's charge confirmed.
- **The browser** (`game-test`, through `verify-in-browser`): in the lab's `research` scenario (1,000
  points), research the Miner's store.
  - The Economy panel's Research section shows the three new upgrades and their costs.
  - The level finishes.
  - A Miner's card says "300,000 at most".
  - `getView()` gives `carry` 300,000.
  - No console errors.
- **Not checkable here:** whether the upgrades are worth their price in play. That is playtest items 10
  and 11.
- **At 11h's close:** the `close-step` skill. Step 11's own close and its playtest follow. Commit only when
  asked.

## Progress

- **2026-12-09:** approved and copied here.
- **2026-12-09, Part 1 (v66):** the three upgrades (`research.ts`), the player's `carry` and `chargeFull`
  (`record.ts`), `carryOf`, `chargeOf` and `chargeScale` (`world.ts`), `thrustMass` (`kinds.ts`, set each
  tick; `ownEngines` reads it), the Anchor's drains and `towCost` scaled, `UnitView.carry`, the cards and
  pages. `tests/upgrades.test.ts`. 967 tests.
  - **Engines to match, sized exactly:** at first the added thrust moved the room at the hull's own push,
    which left a full Miner a little quicker than before (3.57 against 3.33 at 300,000), so working closer
    in. It is now sized so a full ship keeps exactly the push it had; empty, it is quicker.
- **2026-12-09, Part 0** (the measurements file): storage fills in proportion to the room and every Miner
  held; the Anchor at 180 tows the heaviest flow 1,000 units (92% of its charge), so level 2 stays 180.
  **Found:** a full Tender moving off square to the flow's path was dragged in 9 of 36 transfers (300,000
  included); moving off straight out, in none. It now moves off straight out.
- **2026-12-09, checked on `game-test`:** in the lab's `research` scenario the Economy panel lists the three
  upgrades at the flat step; the Miner's store researched to level 1; a Miner added after it says "300,000
  at most" and `getView()` gives `carry` 300,000; no console errors. **Found and fixed:** a level finished
  said "the Mothership's hull and hold may weigh 300,000" for every upgrade but the fleet limit; each now
  says its own (a test pins the Miner's store's). **11h is built.** Committed as c2c59a1.
