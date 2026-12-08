# Step 11b: the miner, and what gathers, carries and stores energy (rules v56)

> **Status (2026-12-07): built and closed** (rules v56). Approved by the operator the day it was
> drafted; this is the only copy. What was built: the history's entry for step 11b; choices made
> while building: the brainstorm's *Decided while building 11b*.
> Background:
> - step 11's outline ([GAME_01_STEP_11_PLAN.md](../GAME_01_STEP_11_PLAN.md), *11b*);
> - the brainstorm's *Building and the economy, step 11*, points 10, 14, 18 (E), 23 and 27;
> - 11a's plan ([GAME_01_ENERGY_PLAN.md](GAME_01_ENERGY_PLAN.md)).

## Context

11a gave the game a currency, but nothing gathers it yet. 11b brings:
- **the miner,** which drains a confirmed sighting by tides;
- **the Tender's overhaul,** which carries energy;
- **storage** in the miner and the Tender.

Field refills come back with the Tender (point 27).

**A finding while drafting (2026-12-07), and the operator's call:** by the game's own count, a
shape's or a torus's own motion holds only about 1,000 units of energy, a cloud's about 300, while
chaotic flows hold 14 to 60 million. The weight law makes a light sighting weigh far more than its
motion's energy over c². Two ways a miner could draw:
- **its motion energy, as counted:** honest to the game's physics, but shapes and tori give almost
  nothing;
- **its weight, at E = mc²:** a shape holds about 600,000, a torus 740,000, a ring 180 million. A
  flagged rules change.

**The operator chose to decide after measuring.** So Part 0 measures both, and how fast each family
drains. Parts 1 to 4 keep the draw in one function, so the choice changes only that function and
its numbers.

---

## Part 0. Measure first (throwaway scripts in the scratchpad; nothing kept)

1. **What each family holds,** both ways, over several worlds of an hour: shapes, tori, clouds, the
   rings and the triad flows.

   | Family | Weight (median) | Motion energy | Weight × c² |
   |---|---|---|---|
   | Shapes | 60 | about 1,000 | about 600,000 |
   | Tori | 74 | about 1,200 | about 740,000 |
   | Clouds | 34 | about 300 | about 340,000 |
   | Rings | 18,000 | about 60 million | about 180 million |
   | Triads | 8,200 | about 14 million | about 82 million |

   These are a first look, from one world of an hour.
2. **How fast each can be drawn.** The draw follows the tidal torque on a spinning body from a mass
   beside it, the formula for the Moon slowing Earth's spin:

   P = (3/2) · (k₂/Q) · G · m² · R⁵ · Ω / r⁶

   - m is the miner's resonator weight, R the sighting's radius, Ω how fast its motion runs, and r
     the distance;
   - k₂/Q is how strongly the body answers a tide (one chosen constant, as the weight law's scale
     is);
   - the form's share is taken: spin 0.9, rhythm 0.75, heat 0.3, the rest radiated away.

   Measured at the closest the miner can hold, which is where the sighting's pull matches its
   engines. A heavy chaotic flow is worked from farther off, and so more slowly. As a body slows,
   Ω falls, so the draw slows with it: it never quite empties a sighting.
3. **What it does to the sighting** under each choice: how its motion slows, its weight and its
   life, and how long draining a tenth takes.
4. **Brought back to the operator:**
   - a table per family, for both choices: what it holds, the rate at its working range, minutes to
     fill a miner's store, and minutes to drain a tenth;
   - proposed numbers: the miner's weight and store, k₂/Q, and any re-tuning of 11a's charges and
     loss table.

   **The operator chooses the draw then, before Part 1.**

## Part 1. The drained sighting (the sim, and a lab scenario)

- **One function,** `drawFrom` in a new `src/sim/mining.ts`: what a miner draws this tick, and in
  which form (spin from shapes and clouds, rhythm from tori and the loop, heat from chaos), by the
  operator's choice.
- **What draining does to the sighting** (the reverse of tidal heat, reusing `world.ts` `tides`'s
  pattern):
  - its motion slows (`pace` falls by √(1 − ΔE/E)), and its weight falls by ΔE/c² (`heatedMass`);
  - with the weight choice, its weight-law weight also falls with its motion (flagged);
  - its pace changes are recorded in steps of 1% in `def.paces`, so a world picked up again replays
    them;
  - past `TIDES.notice`, a change is noted (`noteChange`), so readings taken after are marked
    "before the change".
- **The energy book** (`src/sim/totals.ts`): energy drawn leaves the sightings' book, counted as
  what leaves through the rim is (`world.carriedOff`), so the lab's book still closes.
- **Its life:** as its weight falls, its clock shortens by the life-by-weight rule. The miner isn't
  watching, so it doesn't slow the sighting's clock.
- **Below zero:** nothing to draw.
- **A lab scenario,** `lab/scenarios/mining.json`: a miner on a spinning shape. It is also a test.

## Part 2. The miner (a new unit)

- **The charter:**
  1. A new verb: draining a sighting's energy; nothing else does.
  2. One job: carrying is the Tender's.
  3. Grounded: a tidal coupling by gravity alone (point 23), up close because tides fall with the
     cube of distance.
  4. A cost: it spends what you studied (the sighting slows, lightens and fades sooner), it is slow
     close work beside a heavy body, and it has a small store to empty.
  5. Never perceives for you: confirmed sightings only (E), and it reports only what it stored.
  6. The same for humans and agents: an order, in `window.geometrica` too.
  7. A unit: it moves under its own power and takes orders.
- **Stats** (first guesses, tuned by Part 0): weight 40, mostly its resonator; speed 10; engines 5;
  sees 120; radius 6; a store of 200,000 in all.
- **The order,** `mine { unitId, anomalyId }`:
  - refused unless the sighting is confirmed, live and in Realspace, or if the player weighed it
    below zero;
  - it flies to its working range: as close as its engines can hold against the pull, outside the
    sighting;
  - it rides along, tunes (5 s), then draws into its store, in the sighting's form;
  - it stops when the store is full, the draw is too slow to be worth it, or the sighting fades,
    and says which;
  - on a sighting nobody weighed that turns out to weigh below zero, it draws nothing and says so
    (a measurement made at a cost).
- **Docked in a Mothership,** its store empties into the Mothership's at 5,000 a second
  (`economyTick`).
- **One miner joins the starting fleet** (`src/content/sector01.ts`). The lab's `game` scenario gets
  it too, so it stays the same world as a new game.
- **Wiring:**
  - kind `'miner'` is added through today's tables keyed by kind (`units.ts`, `hud.ts`,
    `shipGuide.ts`, `controls.ts`, `render/ships.ts`, `textures.ts`), the old way; 11c gathers every
    kind into the framework;
  - `OrderView` `'mine'`, with its progress as the store fills;
  - right-click a confirmed sighting with the miner selected (`instrumentOrders`), a button on its
    card, and the agent order.

## Part 3. The Tender's overhaul (point 14)

- **It carries a store:** 300,000 in all.
- **The order,** `transfer { unitId, targetId }`: it flies alongside, then, by what the target is:
  - **a miner:** it takes the miner's store;
  - **a Mothership:** it gives its store, up to the Mothership's limits;
  - **an Anchor or another Tender:** it tops up that ship's charge from its own rhythm.

  At 5,000 a second, and it ends when done.
- **Its own charge** refills from its own store's rhythm, wherever it is. With this, field refills
  are back.
- **Docked,** it gives its store to the Mothership.
- **The beam stays as it is.**
- **Controls:** *Transfer* on its card, then right-click the ship (as *Narrow* picks its target);
  a rebindable key in `keymap.ts`; the agent order.

## Part 4. Seen by humans and agents alike

- **Fleet cards:** the miner's store bar, form and rate; the Tender's store bar.
- **The Economy panel:** a line for each miner's and Tender's store.
- **Ships pages:** a new one for the miner; the Tender's updated.
- **The view:** `getView()` carries the miner's and the Tender's `stores`.
- **Docs:** the agent help, PROTOCOL, README, lab/README.
- **The interface test's list of kinds** gains the miner.

---

## Rules, records and commits

- **Rules:** `RULES_VERSION` 55 to 56, and the golden entry last.
- **`CLAUDE.md`:** unchanged with the motion-energy choice, which is real physics. If the operator
  chooses the weight, that flagged rule goes beside the rim.
- **At the close:** the `close-step` skill.
- **Commits:** one at the end (the parts share files), unless the operator says "commit as you go".

## Critical files

| Part | Files |
|---|---|
| 0 | scratchpad scripts only |
| 1 | new `src/sim/mining.ts`, `src/sim/world.ts` (the drain, as `tides` does it), `src/sim/totals.ts`, `src/sim/physics.ts` (`heatedMass`, `internalEnergy` reused), `lab/scenarios/mining.json` |
| 2 | `src/shared/protocol.ts`, `src/sim/units.ts`, `src/sim/world.ts` (`validate`, `apply`, the order's steering, `economyTick`), `src/sim/visibility.ts`, `src/sim/economy.ts`, `src/content/sector01.ts`, `lab/scenarios/game.json`, `src/client/input/controls.ts`, `src/client/render/ships.ts`, `src/client/render/textures.ts` |
| 3 | `src/sim/world.ts`, `src/shared/protocol.ts`, `src/client/input/controls.ts`, `src/client/input/keymap.ts`, `src/client/ui/hud.ts` |
| 4 | `src/client/ui/hud.ts`, `src/client/ui/economy.ts`, `src/client/ui/shipGuide.ts`, `src/client/agentApi.ts`, docs |

## Verification

- **Part 0's report** goes to the operator before Part 1 starts.
- **Tests** (a new `tests/mining.test.ts`):
  - the order is refused for a provisional, faded or Nullspace sighting, and for one weighed below
    zero;
  - draining slows the sighting and lightens it as chosen;
  - readings after a noted change are marked;
  - the lab's energy book still closes with what was drawn counted;
  - the store fills and the miner stops full;
  - docked, it unloads;
  - the Tender's transfer works all three ways, and its own charge refills from its store;
  - the starting fleet has a miner, and the lab's `game` scenario is still the same world.
- `npm run check` passes (golden v56).
- **A browser check on `game-test`,** with the test tab in front and closed at the end. In the lab's
  `mining` scenario, with the economy set through *Stores*:
  - mine, and watch the store fill and the sighting slow;
  - the Tender fetches from the miner and delivers to the Mothership;
  - it tops up an Anchor out in the field;
  - the Economy panel's lines and `getView()` agree;
  - no console errors;
  - a screenshot as proof.

## Progress

- **2026-12-07, Part 0 measured** (four worlds of an hour, 106 sightings; the draw's coupling k₂/Q
  set to 439, so a median shape gives 1,000 a second into a miner's store of 200,000). Medians:

  | Family | Weight | Holds: motion energy | Holds: weight × c² | Into the store a second | Store fills in | A tenth drained: motion | A tenth: weight |
  |---|---|---|---|---|---|---|---|
  | Shapes | 61 | 1,000 | 608,000 | 1,000 | 3 min | under 1 s | 55 s |
  | Tori and the loop | 95 | 2,000 | 948,000 | 900 | 4 min | under 1 s | 79 s |
  | Clouds | 34 | 350 | 343,000 | 700 | 5 min | under 1 s | 44 s |
  | Rings (chaos) | 14,400 | 39 million | 144 million | 2,000 | 2 min | 12 min | 44 min |
  | Triads (chaos) | 9,700 | 18 million | 97 million | 2,000 | 80 s | 4 min | 19 min |

  - Heavy chaos is worked from farther off (57 and 46 units, where its pull matches the miner's
    engines), yet still draws fastest: its motion runs about eight times as fast.
  - **With the motion energy,** a light sighting holds too little for 11a's numbers: a shape is
    spent in about a second for 900 spin. Only chaos is worth mining at today's amounts.
  - **With the weight,** every family is worth mining at today's amounts, but a tidal coupling can't
    turn rest weight into energy: the miner would need an invented mechanism (a world rule, like the
    yard in reverse), and the lab's energy book would need it counted as created.
  - **The operator chose the motion energy, re-tuned (2026-12-07).** Re-tuning before Part 1: the
    spin and rhythm amounts (charges and stores), how heat converts, and a cap on how much a
    resonator takes each turn.
- **2026-12-07, built** (rules v56), the day the plan was approved; committed with the Transfer key
  as 0f98c7a. 887 tests pass (11 new in `tests/mining.test.ts`, one for the key), and the golden
  guard is ok (v56's entry `7a691545`).
  - **11a re-tuned** as the operator chose: spin and rhythm in hundreds and thousands (store limits
    20,000; a new game 4,000 each; the Anchor's charge 600 rhythm, the Tender's 300, the ride 3,000
    spin), heat in millions. **No conversion is instant** (the operator, 2026-12-07): the converter
    takes in at most 500 heat, or 20 spin or rhythm, a second.
  - **The draw is the motion energy** with a cap: a resonator takes at most a twentieth of the
    motion's energy each turn, so the lab's 24-cell (weight 82) gives about 2.8 spin a second at
    first, about 1,000 in twelve minutes, its turning slowed to 0.59 of its pace.
  - **The miner circles the sighting it mines,** at the speed of an orbit there: held still beside a
    light sighting it towed it away (40 of weight at 37 units pulled the 24-cell at 0.03 u/s²), as
    the Anchor's gravity tractor does. Circling, its pull turns and the sighting only wobbles (tested:
    its motion changes by under 1.5 u/s in five minutes, against 9 held still).
  - **A Tender's transfer ends** once less than half a unit moves in a tick: a miner still at work
    keeps a trickle coming.
  - **The rebindable key for *Transfer*** (C) was left out at first and added the same day, at the
    operator's ask. It does what the card's button does: with another ship selected it transfers with
    it, otherwise the next ship right-clicked. An action added since a player saved their keys takes
    its default key only if they haven't given that key to another action.
  - **Found in the browser check:** the Economy panel's default place covered the last Fleet cards
    in a short window (now the fleet has nine ships); it now opens at the top, beside the Fleet
    panel. The miner's Ships page wasn't listed (`SHIP_ORDER`); now it is. A layout already stored
    in a browser keeps its own place.
  - **Browser check on `game-test`** (in a tab of Claude's own; the operator's two tabs left alone):
    in the lab's `mining` scenario, the 24-cell confirmed (+110 research), right-click mining
    ("tuned to Anomaly α's motion", "slowed ×0.95" notes, the card's "Mining Anomaly α · 2.1 spin a
    second", the Economy panel's "Carried: Miner 342 spin"), *Transfer* with its right-click pick
    ("Tender took 345 spin from Miner"), then unloading ("Tender unloaded 345 spin into Mothership",
    the panel's spin 4,345). No console errors.
