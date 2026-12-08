# Build order step 11c, Part 2: the yard (rules v57)

> **Status (2026-12-07): built and closed** (rules v57). Approved by the operator the day it was
> drafted; this is the only copy. What was built: the history's entry for step 11c, Part 2; choices
> made while building: the brainstorm's *Decided while building 11c Part 2*.
> Background:
> - step 11's outline ([GAME_01_STEP_11_PLAN.md](../GAME_01_STEP_11_PLAN.md), *11c, Part 2*);
> - the brainstorm's *Building and the economy, step 11*: points 2, 3, 8, 18 (flag A, the yard as a
>   world rule) and 20 (costs);
> - the brainstorm's *Agreed after 10b*, points 3 and 8 (the Mothership's weight and its maximum);
> - the framework ([GAME_01_FRAMEWORK_PLAN.md](GAME_01_FRAMEWORK_PLAN.md)).

## Context

The economy gathers energy (11a, 11b), but nothing spends it except charges. The yard is the first
thing to spend heat on:
- **Ships.** The Mothership builds today's ships, one at a time, in its hold. That answers the step 10
  playtest's first finding: a second Witness Frame can patrol farther out.
- **Ballast.** It builds weight into its hold, and clears it again, up to a maximum. A heavier
  Mothership balances a heavier partner, and a balanced pair rides free, so ballast and the maximum
  together are the speed upgrade (*Agreed after 10b*, 8).

**The yard is a world rule** (flag A, approved): stored energy becomes a built thing's weight
exactly by E = mc², 10,000 heat a unit of weight. Matter from light is real (the Breit–Wheeler
process, seen at Brookhaven in 2021), only not a ship at a time. No law is broken and the books
balance. It goes into `CLAUDE.md` beside the rim with this part.

This isn't a new unit: building is the Mothership's job (the operator's point 2), so it takes the
new-command checklist, not the charter.

## Decided with the operator (2026-12-07, before drafting)

1. **The pace:** the yard works at **5,000 heat a second**, and no build takes less than **30 s**.
   - Gravimeter, Parallax Scout, Flow Probe, Witness Frame and Tender: 30 s each.
   - Miner: 80 s.
   - Anchor: about 8 minutes (it costs 2.5 million).
   - Ballast grows half a unit of weight a second.
2. **Cleared ballast comes back as heat, in full,** at the yard's pace. Whatever the store has no
   room for radiates away. (E = mc² both ways: ballast can hold heat past the store's limit, but it
   takes time both ways.)
3. **The starting maximum is measured first** (Part 0), then fixed with the operator.
4. **A new ship comes out with its charge full.** Its charge's energy comes with the build (for an
   Anchor, 600 rhythm).

## Part 0: measure, for the maximum

A throwaway script and the lab's `ride` scenario, for a Mothership weighing 1,860 (today's fleet
docked, a new game's store), 2,500, 3,000, 4,000, 6,000 and 10,000. For each weight:
- its own engines (4 × 1,500 ÷ its weight, so a fuller hold steers slower);
- its pull on a ship at its docking reach and 50 out, against the weakest engines (the Miner's 5,
  the Witness Frame's 6), so ships near it aren't dragged in;
- a balanced ride with a partner weighing as much below zero: how fast the pair speeds up, a
  5,000-unit ride's time, and a crossing's time;
- the ballast it takes from today's weight, and that ballast's heat.

The numbers come back to the operator, who picks the starting maximum. The rest of the part is built
around `YARD.maximum`, whatever it turns out to be.

## The rules

**Building a ship:** `build { unitId, kind }`, given to a Mothership.
- **Refused:**
  - with no economy, or no light speed;
  - for a kind the yard doesn't build (`buildable` in `src/sim/kinds.ts`: everything but the
    Mothership);
  - while the yard is busy (one job at a time);
  - while it has a ride order, in any phase;
  - at the fleet limit;
  - while its store holds less heat than the build costs.
- **The cost:** its weight × c², from `buildCost` (`src/sim/kinds.ts`).
- **Paid at the yard's pace,** into the build. The heat taken so far weighs what it did in the store,
  so the Mothership's weight never jumps while it builds.
  - If heat runs short (converted away meanwhile), it waits, and says so once.
- **Done:** the new ship is docked in it.
  - The heat that went in is now the ship's weight, so the Mothership weighs the same before and
    after.
  - Its charge is full; a Miner's or a Tender's store is empty.
  - Its id is its kind's tag and the next number among the player's ships in every galaxy (`wf-2`),
    and its name the same (Witness Frame 2). The tag is a new `KINDS` field: wf, ps, fp, anc, tnd,
    gm, mn, ms.
- **It can't ride while building:** `ride` is refused while the yard is busy. Crossing rides check
  the same way, through the world.

**Ballast:** `ballast { unitId, amount }`, in units of weight.
- More than 0 builds it, from heat at the yard's pace (10,000 heat a unit). It is refused past the
  maximum, or with less heat than it needs; it stops if heat runs short.
- Less than 0 clears it. The heat comes back at the same pace, and what the store has no room for
  radiates away.
- Ballast is cargo, not a unit or a structure (the operator asked, 2026-12-07): dead weight inside
  the hold that never leaves the ship. Its only job is making the Mothership heavier, to balance a
  heavy partner below zero. In code it is `Unit.ballast`, a weight. It counts in the Mothership's
  weight and in its engines' load.
- Clearing it makes the Mothership lighter again: for a lighter partner, to steer faster, or to pull
  the ships near it less.

**Cancelling:** `cancelBuild { unitId }` stops whatever the yard is doing.
- A ship half built: its heat comes back to the store, as far as there is room, and the rest
  radiates away.
- Ballast half built or half cleared: what is done stays done.

**The maximum** caps the hull plus its hold: docked ships, ballast, and a build under way. The store
doesn't count toward it, so the reactor filling the store never pushes the Mothership over.
- Docking a ship that would take it over is refused: "Mothership's hold is full (… of …): clear some
  ballast first".
- Building a ship never changes the Mothership's weight, so the maximum never refuses a build.

**The fleet limit, 16:**
- It counts every ship and structure the player has, docked or not, in every galaxy, plus a build
  under way.
- The universe gives the player's record a way to count them, as it already does for finding a
  sighting (`PlayerRecord.find`). A world on its own counts its own.

**Raising them later:** the fleet limit and the maximum live on the player's record
(`PlayerRecord.fleetLimit`, `.maximum`), starting from `YARD`. Research raises them in Part 3.

**The numbers:** `YARD = { rate: 5_000, least: 30, fleetLimit: 16, maximum: 3_000 }` (the maximum from Part 0), with
`buildSeconds(kind, c)`, in a new `src/sim/yard.ts`.

**The world's code:**
- `economyTick` runs each Mothership's yard after its converter;
- `massOf` adds the ballast and the build's heat over c².

**Events of type `yard`:** a build or ballast started, done, cancelled, or waiting for heat.

## Seen alike

- **`protocol.ts`:**
  - the three commands;
  - `UnitView.yard { job: 'ship' | 'ballast' | 'clear', kind?, name?, done, need, left }` (left in
    seconds);
  - `UnitView.ballast`;
  - `Snapshot.economy` gains `fleetLimit` and `maximum`;
  - the `yard` event type.
- **`visibility.ts`:** those fields.
- **The Economy panel gets a *Yard* section** (it already holds the store and the converter):
  - a kind list showing each kind's cost and time, and *Build*;
  - an amount box with *Add ballast* and *Clear ballast*;
  - the job under way with its progress, time left and *Cancel*;
  - "Fleet 9 of 16";
  - "Hold … of … (ballast …)".
  - Every control has a tooltip; the section folds.
- **The Mothership's card:** its status says what the yard is doing when it has no order, and Ride's
  tooltip says it can't ride while building.
- **The agent help:** `build`, `ballast` and `cancelBuild`, the costs, the pace, the limits; and the
  new fields in `getView()`.
- **The Ships page** (`src/client/kinds/mothership.ts`): building and ballast in its facts, how and
  mind.
- **`docs/PROTOCOL.md`** and **`README.md`.**
- **`CLAUDE.md`:** the yard as a world rule, beside the rim.
- **The lab:** builds are tried with the *Stores* section's heat. No new lab edits; tests set the
  limits directly.

## Parts (one commit when asked; the parts share files)

- **Part 0:** the measurements above, back to the operator; the maximum fixed.
- **Part 1, the sim:**
  - `src/sim/yard.ts`;
  - `KINDS` gains `tag`;
  - in `world.ts`: validate and apply for the three commands, the yard each tick, `massOf`, the dock
    and ride refusals, making the new ship;
  - `record.ts`: the fleet limit, the maximum, the count;
  - `universe.ts`: wiring the count;
  - `protocol.ts` and `visibility.ts`;
  - `RULES_VERSION` 57, and the golden entry last.
- **Part 2, the page:**
  - the Economy panel's *Yard*;
  - the Mothership's card and Ships page;
  - `agentApi.ts`, `docs/PROTOCOL.md`, README, and the `CLAUDE.md` world rule.
- **Part 3, records:** the `close-step` skill.

## Critical files

- **New:**
  - `src/sim/yard.ts`;
  - `tests/yard.test.ts`.
- **Sim:** `world.ts`, `kinds.ts`, `record.ts`, `universe.ts`, `visibility.ts`; `shared/protocol.ts`,
  `shared/version.ts`.
- **Client:** `ui/economy.ts`, `ui/hud.ts` (status words), `kinds/mothership.ts`, `agentApi.ts`,
  `style.css`.
- **Docs:** `CLAUDE.md`, `README.md`, `docs/PROTOCOL.md`; `tests/golden.json`.

## Verification

- **`npm run check`:** tests, typecheck and the golden guard, with v57's entry added last.
- **`tests/yard.test.ts`:**
  - **refusals:** no economy; not a Mothership; the Mothership itself; busy; riding; the fleet limit
    (counting a ship in another galaxy, a docked one and the build under way); short of heat.
  - **a ship built:**
    - it takes `buildSeconds`: a Witness Frame 30 s, a Miner 80 s;
    - the Mothership's weight stays the same through the build, to rounding;
    - the ship comes out docked, with a full charge and an empty store, as wf-2 / Witness Frame 2;
    - it undocks and takes orders;
    - the save replays it exactly.
  - **ballast:**
    - it builds at half a unit a second and stops at the maximum;
    - docking over the maximum is refused;
    - clearing it returns its heat, the overflow radiated away;
    - the engines' load follows it.
  - **cancelling** returns a half-built ship's heat.
  - **one job at a time,** and no ride while building, either way.
- **Part 0's numbers** recorded in the plan's progress.
- **Browser** (`verify-in-browser`, on `game-test` in a tab of Claude's own):
  - in the lab's `game` scenario, build a Gravimeter from the *Yard* section, watch the progress and
    the time left, and see Gravimeter 2 docked on its card;
  - add and clear ballast, watching the hold line and the store;
  - cancel a build;
  - no console errors.
- **Agents:** the same through `window.geometrica.order({ type: 'build', … })`, `getView()` showing
  the job, and `help()`.

## Progress

- **2026-12-07, Part 0 measured** (throwaway scripts on the ride's own check and estimate, a
  partner of radius 34). The Mothership weighs 1,860 with today's fleet docked and a new game's store
  (hull and hold 1,809).

  | Weight | Own engines | Pull at docking reach (28) | Balanced pair speeds up | 5,000 ride | 60,000 crossing | Ballast heat |
  |---|---|---|---|---|---|---|
  | 1,860 | 3.23 u/s² | 2.37 u/s² | 0.45 u/s² | 4.3 min | 16.4 min | 0 |
  | 3,000 | 2.00 | 3.83 | 0.73 | 3.5 min | 14.5 min | 11 million |
  | 4,000 | 1.50 | 5.10 | 0.98 | 3.2 min | 13.6 min | 21 million |
  | 10,000 | 0.60 | 12.76 | 2.44 | 2.4 min | 12.0 min | 81 million |

  - Weight buys little speed: light speed caps a long ride.
  - Ballast pays only near a match. Its engines push the whole weight, so a heavy partner (−9,700) is
    refused from about 3,200 to 6,500 and ridable either side; the heaviest ring (−14,400) is refused
    from about 1,750 to 12,650, today's weight included. Even balanced, a heavy pair pays for its
    flip: 45% of a charge at 14,400.
  - Past about 3,900 its pull at its docking reach beats a Miner's engines.
  - **The operator chose 3,000.**
- **2026-12-07, built** (rules v57), committed as 7080fa0. 908 tests pass (13 new in `tests/yard.test.ts`),
  and the golden guard is ok (v57's entry `76a81cc0`).
  - **Orders given in the same moment count each other.** Two yard orders at once both passed the
    check (the first isn't applied until the next tick), so the second would have replaced the
    first; now the second is refused. Ballast and docks ordered in the same moment count against the
    maximum together, as the ride counts docks still waiting (step 11's small pieces).
  - **Found in the browser check:** the yard's job row stayed after the job was done. Its CSS
    (`display: flex`) beat the `hidden` attribute; `.econ-job[hidden]` now hides it.
  - **Fixed in passing:** `getView()` left out a unit's `converting` (since 11a) and `placed` (since
    11c Part 1); both are passed on now, with `yard` and `ballast`.
  - **Browser check on `game-test`** (in a tab of Claude's own; the operator's tab left alone), in the
    lab's `game` scenario:
    - a Gravimeter built from the Yard section: "Building Gravimeter 2 · 4%" on the card, the
      section's job line and time left, "Fleet: 10 of 16", then Gravimeter 2 docked on its own card;
    - 10 of ballast built and cleared, with the hold line following it and 100,000 heat back in the
      store;
    - a Miner cancelled part way, with 50,000 heat back;
    - through `window.geometrica`: a build accepted, an Anchor refused for heat, the job in
      `getView()`, and the three orders in `help()`;
    - no console errors.
