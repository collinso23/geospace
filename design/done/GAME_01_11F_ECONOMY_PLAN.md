# Step 11f: the economy retuned

> **Status (2026-12-09): built (rules v63 to v65); closed.** Approved the day it was drafted. Progress
> notes are in *Progress*, at the end; the numbers in [GAME_01_11F_MEASUREMENTS.md](GAME_01_11F_MEASUREMENTS.md).
>
> **Background:**
> - the brainstorm's *Step 11d session*: points 1, 2, 6, 19 and 22, and *Decided while building 11e*
>   (2 and 5);
> - step 11's outline ([GAME_01_STEP_11_PLAN.md](../GAME_01_STEP_11_PLAN.md), *11e to 11h*);
> - the 11d measurements ([done/GAME_01_11D_MEASUREMENTS.md](GAME_01_11D_MEASUREMENTS.md)).

## Context

11d's numbers showed three problems:
- **Converting beats mining.** Converting heat beats mining every light family, so spin and rhythm
  never have to be mined.
- **Chaos fills too fast.** A Miner filled from a chaotic flow in seconds. 11e found that most of
  this came from a Miner that had fallen inside the flow.
- **Lifetimes.** Sightings fade a little too soon.

The operator also agreed that **energy weighs, and slows whatever holds it**, and that research costs
rise by a **flat step**. 11f sets these numbers together, measured first, so that 11h's upgrades and
the playtest after them are priced on the retuned game.

## Decided with the operator (2026-12-09, while drafting)

1. **Point 1's "ten times more" is reached through prices.**
   - **Why not more yield:** a light sighting's motion can't give ten times more. A shape's whole
     motion holds about 1,060, and the Miner already takes about half before it fades. Taking more
     would make energy from nothing. (Claude made the ten-times recommendation in 11d.)
   - **The change:** every spin and rhythm amount becomes a tenth, so a mined light sighting buys ten
     times what it does now. Converting heat keeps 0.5%, which is the agreed 5% measured against
     today's prices.
   - **What stays:** every duration. Heat amounts stay too, because builds cost weight × c², which is
     physics.
2. **The converter takes heat in more slowly,** at a pace set by measuring. The aim: converting gives
   at most about half of what one Miner earns from light sightings in an hour. At its full pace today
   (500 heat a second), even point 1's balance would let converting mined chaos heat beat mining.
3. **The Tender gets a heavier hull, with engines to match.** Its weight goes from 8 to about 30.
   - Empty, it is as quick as now (7 units/s²). Full (300,000), it keeps about half its push (3.5).
     Today a full one would keep 1.5, too weak to hold beside a Miner at a heavy flow.
   - It costs 300,000 heat to build instead of 80,000.
   - 11h's storage upgrade then becomes a trade of room for speed.

## Part 0: measure first

Throwaway scripts go in the scratchpad, starting from 11d's kept Phase C scripts and 11e's Miner
scripts. Their results go in `design/done/GAME_01_11F_MEASUREMENTS.md`, the design numbers beside 11d's.
`CLAUDE.md` asks for every combination to be measured before a fix is kept.

1. **Lifetimes and places** (point 6). Four settings: lives of 480 s or 600 s, each with five or six
   places.
   - **The runs:** `arrivals.mts` with `SectorLife` overridden, 8 seeds of 4 hours each.
   - **What is reported:**
     - arrivals an hour, and how many are alive at once;
     - lives;
     - the share of time a minable source of each form is alive, and the longest gap. Rhythm's gaps
       ran to 35 minutes.
   - **Going in:** Claude recommends 600 s with six places, which keeps about 30 arrivals an hour
     with about 6 alive.
2. **Loads** (point 22, decision 3). The setup: the game's laws, a chaotic flow at 10,900 and at
   18,200, and a light shape. The candidates:
   - the Tender at 30 weight with its thrust scaled;
   - the Miner unchanged (40, 200,000).

   Measured:
   - the Miner's working range, worked out from the engines its full store leaves (5 → 3.3);
   - whether the Miner holds there, full, and after each way mining ends;
   - whether a Tender holds at its station beside the Miner while it takes a full load. Measured both
     empty to start with and already carrying 300,000.
3. **Chaos's draw** (point 2). How long a Miner's 200,000 takes to fill at the new working range.
   - **Expected:** slower than 11e's 1.3 to 8 minutes, since the range widens by about a fifth and
     the draw falls as r⁻⁶.
   - **The target:** a median of about 4 minutes, and 2 to 10 minutes across the flows.
     `MINING.coupling` is retuned only if the measurement falls outside that.
   - **Light families:** they must be unchanged, since their draw is capped by `perTurn`, not by the
     tide.
4. **Income an hour** (decision 2).
   - **The Miner's hour:** one Miner on light sightings, in 4 fresh worlds, with confirmation forced
     and a perfect Tender. It moves to the nearest minable light sighting when its draw falls below a
     third of its start, or when the sighting fades.
   - **The converter:** compared against that hour, at candidate paces.
   - **The pick:** the fastest pace at which converting gives at most half the Miner's hour. Likely
     near the reactor's 50 a second.

## Part 1: energy weighs, and slows whatever holds it (rules v63)

- **Every ship's load slows it, not only the Mothership's.**
  - The Mothership's load is worked out in `world.ts:1517`. That line now sets `carried` (its weight
    less its hull's) for every ship, each tick.
  - `engines()` (`units.ts:304`) already divides by it.
  - At scale this costs one subtraction a ship. Weights are already worked out every tick for
    gravity.
- **A charge weighs too.** `massOf` (`world.ts:2793`) adds charge × its kind's `full` / c².
- **The Tender's hull** becomes about 30 (`kinds.ts`), with `accel` kept at 7. Thrust is accel × mass,
  so empty it is as quick as now. Its build cost follows from its weight.
- **The Miner's working range:**
  - `workingRange` (`mining.ts`) takes the engines its full store leaves, so the range holds for the
    whole job. The callers pass them: the mine order's apply, and `mineStep`'s station.
  - Backing out (`clearRange`, in `stopMining`) uses the engines it has at that moment.
  - `MINING.coupling` changes only if Part 0's step 3 calls for it.
- **The player and agents see it** (pillar 2):
  - `UnitView` gains `engines`: what its engines give now, with its load and any beam (`visibility.ts`,
    `protocol.ts`). An agent reads it from `getView()`.
  - The Miner's and the Tender's cards show it while loaded ("full: pushes 3.3 of 5").
  - Their Ships pages (`client/kinds/miner.ts`, `tender.ts`) and the agent help say that a load
    slows a ship.
  - `docs/PROTOCOL.md` documents the field.
- **Tests and the lab:**
  - A new `tests/loads.test.ts`:
    - a full Miner's engines are 5 × 40 / 60;
    - a charge's weight is counted;
    - a full Tender holds at its station beside a Miner on a flow at 18,200 while it takes the load;
    - the Mothership's load is unchanged.
  - `mining.test.ts`'s heavy-flow tests are run again with loads slowing the Miner.
  - A new `lab/scenarios/tender-heavy.json`: a Miner on a heavy flow, with a Tender sent to take its
    load. It is also a scenario test.
- `RULES_VERSION` 63; the golden entry goes in last.

## Part 2: spin and rhythm earned by mining; research's flat step (rules v64)

- **A tenth of every spin and rhythm amount:**
  - `ENERGY.capacity` becomes 2,000 each, and `start` becomes 400 each (`economy.ts`).
  - Charges' `full` (`kinds.ts`): the Anchor 60, the Tender 30, the Mothership 300, the Research
    Station 400.
  - **Durations don't move.** Every drain and refill is a share of a full charge over seconds.
- **Converting:**
  - `ENERGY.keep.heat` to spin and to rhythm becomes 0.005.
  - `ENERGY.convertRate.heat` is set from Part 0's step 4.
  - Spin ↔ rhythm (90%) and anything into heat (100%) stay as they are.
- **Research's flat step** (point 19): `COSTS` (`research.ts`) become 100, 200 and 300 points;
  100, 200 and 300 rhythm (a tenth of the agreed 1,000, 2,000 and 3,000); and 60, 120 and 180
  seconds.
- **Every other spin or rhythm figure is checked:**
  - the warnings' estimates (the crossing's charge, `TOW_COST`, research past the charge);
  - the lab's grants (`shared/lab.ts`), and scenarios that set stores (`lab/scenarios/*.json`);
  - amounts written in words: the README, `docs/PROTOCOL.md`, the agent help (`agentApi.ts`), the
    Ships pages (`client/kinds/`) and the economy panel (`client/ui/economy.ts`).
- **Tests:** amounts pinned in `economy` (23 places), `research`, `yard`, `kinds`, `warnings`,
  `crossing` and others, found by search. One new test checks the balance, with two conditions:
  - a shape's mined yield (Part 0's median) buys more than one Mothership charge;
  - an hour of converting at the new pace gives at most half of Part 0's Miner hour.
- `RULES_VERSION` 64; the golden entry goes in last.

## Part 3: lifetimes and places (rules v65)

- `LIFE_01`'s `lifetime` and `maxAlive` (`src/content/sector01.ts`) are set from Part 0's step 1.
  `NULL_LIFE_01` and Galaxy 02 take the same lifetime. Nullspace keeps its own one place.
- Text changes with them:
  - the comment above `LIFE_01`;
  - "about 8 minutes" in the README, the agent help and `docs/PROTOCOL.md`.
- **Tests** that pin 480 or five places: `lifecycle`, `refill`, `labSpawnSettings`, `session`, and
  others, found by search.
- `RULES_VERSION` 65; the golden entry goes in last.

## Part 4: Phase C again (no code)

- Phase C's scripts are run at v65: `mining.mts`, `arrivals.mts`, `charges.mts` and
  `convertRim.mts`, the last for converting only.
- The results go in the 11f measurements file, beside 11d's:
  - spin and rhythm an hour, from mining and from converting;
  - Tender trips per chaotic flow;
  - chaos fill times;
  - how long charges last, which should be unchanged.
- This is the order of the parts' "Phase C's scripts run again before the operator plays it".

## Critical files

| Part | Files |
|---|---|
| 1 | `src/sim/world.ts` (`massOf`, the `carried` line, the mine order and `stopMining`), `mining.ts`, `kinds.ts` (the Tender), `visibility.ts`, `shared/protocol.ts`, `client/kinds/miner.ts` and `tender.ts`, `agentApi.ts`, `tests/loads.test.ts`, `lab/scenarios/tender-heavy.json` |
| 2 | `src/sim/economy.ts`, `kinds.ts` (charges), `research.ts`, `shared/lab.ts`, `lab/scenarios/*.json`, `client/ui/economy.ts`, docs, tests |
| 3 | `src/content/sector01.ts`, docs, tests |
| records | `design/done/GAME_01_11F_MEASUREMENTS.md`; at the close: the brainstorm, step 11's outline, the history and the status |

## Records

- **When the plan is copied in:**
  - the brainstorm's *Step 11d session* gains *Decided while drafting 11f*, with the three decisions
    above;
  - point 1's line notes how its balance is reached;
  - step 11's outline links the 11f plan.
- **At 11f's close** (the `close-step` skill):
  - the history entry;
  - this plan and its measurements moved into `done/`;
  - the status rewritten;
  - *Decided while building 11f* added to the brainstorm.

## Verification

- **Each part:** `npm run check` (941 tests now), then the golden entry last, once nothing else fails.
- **Part 0:** the measurements file, with every candidate measured and the pick explained.
- **Part 1:**
  - `npm run probe -- tender-heavy` and `-- mining-heavy`: the Miner and the Tender stay outside the
    distance where the pull beats their loaded engines, through a full load and a transfer;
  - the scenario tests;
  - on `game-test` (5174) through `verify-in-browser`: a loaded Miner's card shows its slower push,
    and `getView()` carries `engines`.
- **Part 2:**
  - through `window.geometrica` on `game-test`: the store shows 400 spin and 400 rhythm at a fresh
    start;
  - a conversion's note says it keeps 0.5% and how long it takes;
  - research's next level shows 100 points, 100 rhythm and 1 minute.
- **Part 3:** a fresh world's arrivals and lifetimes, from a short headless run.
- **Part 4:** the rerun's tables. Spin and rhythm must come mainly from mining.
- **Not checkable before the playtest:** points per hour, and whether the economy feels right. Those
  are items 1, 2 and 9 of the playtest list.
- Commit only when asked, one part each.

## Progress

- **2026-12-09:** approved and copied here.
- **2026-12-09, Part 0:** measured (the measurements file, sections 1 to 4). Lives of 600 s with six
  places keep about 28 arrivals an hour with 5.75 alive. Chaos's draw from the farther working range took a
  median 10 minutes to fill a Miner, so the tide's coupling went from 439 to 1,200 (a median 4, 1.6 to 10);
  light families draw the same. One Miner on light sightings earns a median 4,600 spin and rhythm an hour,
  so the converter takes in 100 heat a second (1,800 an hour at 0.5%). The Tender at hull 30 still lost its
  hold in two ways, both fixed in Part 1: it took its place on the near side of the Miner (now the far
  side from the sighting), and it stopped dead beside the flow once full (now it moves off out of the
  sighting's path, and warns that its own weight draws the sighting to it).
- **2026-12-09, Part 1 (v63):** every ship's load slows it (`carried` for every ship, `ownEngines`), a
  charge weighs, the Tender's hull is 30, the Miner's working range comes from its engines with a full
  store, coupling 1,200, `UnitView.engines`; the Tender's far-side place and its moving off; a built
  ship's charge is paid from the store (a charge weighs, so it can't come from nothing); the ride's words
  give its engines to one place. The lab's `tender-heavy` scenario; `tests/loads.test.ts`. 948 tests.
- **2026-12-09, Part 2 (v64):** spin and rhythm a tenth (stores 2,000, the start 400, charges 60, 30, 300
  and 400), heat keeps 0.5% at 100 a second (`fmtKeep` says it), research 100, 200 and 300 points and
  rhythm over 1, 2 and 3 minutes. A balance test. 950 tests.
- **2026-12-09, Part 3 (v65):** lives of 600 s, six places. 950 tests.
- **2026-12-09, Part 4:** Phase C again at v65 (the measurements file, section 5). Spin and rhythm come
  mainly from mining: a Miner's hour on light sightings is a median 8,200 at 600 s lives, the converter's at
  most 1,800. A chaotic flow now gives about 0.8 million heat over its life, not 6.7 million. Checked on
  `game-test`: a fresh world's store (400, 400), the conversion note (0.5%, 10 s), research's costs, the
  help text, a loaded Miner's card and `getView().engines`, the Tender's lines in the chronicle.
  **11f is built.** Committed as 1e1e4d5.
