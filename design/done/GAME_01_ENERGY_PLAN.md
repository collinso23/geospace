# Step 11a: energy, the currency (rules v55)

> **Status (2026-12-07): built and closed** (rules v55). Approved by the operator the day it was
> drafted; this is the only copy. What was built: the history's entry for step 11a; choices made
> while building: the brainstorm's *Decided while building 11a*.
> Background:
> - step 11's outline ([GAME_01_STEP_11_PLAN.md](../GAME_01_STEP_11_PLAN.md), *11a*);
> - the brainstorm's *Building and the economy, step 11*, points 10, 18 (D), 19, 21, 26 and 27;
> - *Energy as a resource* (leanings, 2026-11-13).

## Context

Step 11's economy needs a currency before anything can cost something (the operator's order, point
17). 11a makes energy real:
- **three forms** (spin, rhythm, heat), kept in the Mothership's store;
- **the reactor,** a slow source of heat;
- **converting** between the forms, at a loss;
- **the charges** the fleet already has, drawn from the store;
- **research points,** earned by confirmed sightings, counted from now on;
- all of it seen alike by the HUD and by agents, with a lab tool to set amounts for testing.

Nothing is gathered yet: the miner comes in 11b, and building in 11c. So in 11a energy only flows
from the reactor and the starting stock, and it is spent on charges.

**One rules bump (54 to 55)**, since charges stop refilling on their own in the game.

## The numbers (first guesses, tuned in the lab)

| What | Amount |
|---|---|
| Store, at most | spin 1,000,000 · rhythm 1,000,000 · heat 3,000,000 |
| A new game starts with | spin 400,000 · rhythm 400,000 · heat 500,000 |
| The reactor | 50 heat a second (180,000 an hour) |
| A full charge | Anchor 60,000 rhythm · Tender 30,000 rhythm · the Mothership's ride 300,000 spin |
| Converting keeps | spin ↔ rhythm 90% · spin or rhythm → heat 100% · heat → spin or rhythm 40% |
| Research points | the first confirmed of a kind 100 · each later one 20 · each dimension past three +10 |

**What that means in play:**
- The starting rhythm refills the Anchor about 6½ times, or the Tender 13 times.
- The starting spin is about 1⅓ ride charges, so one crossing and change.
- An hour of the reactor's heat, converted, is 72,000 rhythm: about one Anchor charge an hour.
- With 11c's prices, the starting heat would build about eight Witness Frames (60,000 each), and
  the heat store's 3,000,000 holds an Anchor's 2.5 million.

**Stored energy weighs** (E = mc², light speed 100: 10,000 energy a unit of weight). The
starting stock adds 130 to the Mothership's 1,500, and full stores add 500. This is real physics,
so nothing is flagged, and it sets up 11c: building then moves weight from the store into the new
ship, and the books balance exactly. With no light speed (the lab's Newtonian scenarios), stores
weigh nothing.

---

## Part 1. The store and the reactor (the sim; rules v55)

- **Types** (`src/shared/protocol.ts`): `EnergyForm = 'spin' | 'rhythm' | 'heat'`, and
  `Stores = Record<EnergyForm, number>`.
- **Settings** (`src/sim/units.ts`): an `ENERGY` constant with the store's limits, the reactor's
  rate, each full charge, and the loss table, beside `ANCHOR`, `TENDER` and `MOTHERSHIP`.
- **Where it lives:**
  - The Mothership carries `stores`, so they travel with it, across galaxies too.
  - The player's record (`src/sim/record.ts`) gains `economy: boolean`. It is on for a world whose
    sector says so, and spans galaxies.
- **Which worlds have it:**
  - `SectorDef` gains `economy?: { start: Stores }` (`src/sim/world.ts`). `makeUnit` gives each
    Mothership the starting stock.
  - Sector 01 and Galaxy 02 set it (`src/content/sector01.ts`).
  - **Worlds without it** (fixtures, lab scenarios, tests) keep today's free refills, so the lab's
    scenarios and the existing tests stand unchanged.
- **The reactor:** each tick, heat rises by the rate times the tick, up to the limit, docked or
  riding alike. Ships stay outside the sightings' energy book (`src/sim/totals.ts` leaves them
  out: they fly by thrust), so the reactor needs no entry there.
- **The stores' weight:** `massOf` (`world.ts`) adds the stores ÷ c² for a Mothership, so its pull,
  its ride and its charge estimates all count them.
- **Saves:** snapshots write every field, so stores and the flag are kept with no change to
  `snapshot.ts`.
- **The view** (`src/sim/visibility.ts`): a Mothership's `UnitView` gains `stores`. They are the
  player's own, so pillar 5 is untouched.

## Part 2. Charges from the store

- **Today,** the Anchor, the Tender and the Mothership refill on their own in 240 s (`world.ts`:
  the Tender near line 1946, the Anchor and the Mothership near 2210).
- **With an economy** (point 27):
  - The Anchor and the Tender refill **only while docked**, from the rhythm store, at the same
    pace: full in 240 s, which draws 250 rhythm a second for the Anchor.
  - The Mothership's ride charge refills from the spin store while it isn't riding.
  - When a store runs dry, refilling stops there, and the card says so.
- **Words:**
  - The Fleet cards (`src/client/ui/hud.ts`) say where a charge comes from: "refills when docked,
    from rhythm", or "store empty".
  - The Ships pages (`src/client/ui/shipGuide.ts`) for the Anchor, the Tender and the Mothership
    say it too.

## Part 3. Converting (a new command)

- **The command:** `{ type: 'convert'; unitId; from: EnergyForm; to: EnergyForm; amount }`, given
  to a Mothership. It happens at once: what is lost is the cost.
- **Refused when:**
  - the forms are the same;
  - the amount isn't above zero;
  - the store doesn't hold the amount;
  - the world has no economy.

  What comes out stops at the store's limit, and the order's note says so.
- **Where the loss goes:** radiated away as waste heat. It leaves the store, and the store's
  weight drops with it.
- **The checklist:**
  - `protocol.ts`, with its doc comment;
  - `validate` and `apply` in `world.ts` (no `Order`, since it is instant, so nothing in
    `orderView`);
  - the HUD (Part 5);
  - the agent help;
  - `docs/PROTOCOL.md`, README and tests.

  No key is added.

## Part 4. Research points

- **When they are granted** (`world.ts` `evaluate`, where `firstOfKind` is set): once per sighting,
  the moment it is first confirmed. Nothing is granted for a provisional verdict.
- **The record:**
  - `PlayerRecord.research`, a running total;
  - the confirming discovery gains `research` (the points it earned, and why).
- **Words:** a chronicle line, for example "+110 research: the first 24-cell confirmed (4
  dimensions)", under a new event type, `'research'`.
- **The view:** the snapshot gains `research`, the total.
- **Pillar 5:** the points come only from the confirmed discovery's own facts (first of its kind,
  and its dimensions, which confirming reveals), so they hint at nothing not yet found.
- **Nothing to spend them on until 11c** (the research structure).

## Part 5. Seen by all, and the lab's tool

- **An Economy panel** (registered with the panel manager; it moves, folds and resizes; built in
  sections with `panel.section()`):
  - **Energy:** three bars (each form's amount against its limit), the reactor's rate, and the
    stores' weight;
  - **Convert:** from, to, an amount, and *Convert*, each with a tooltip;
  - **Research:** the total, and the last few lines of what earned it.
- **Agents** (`src/client/agentApi.ts`):
  - `getView()` carries the Mothership's `stores` and `research`;
  - `convert` goes through `order()`;
  - the help explains forms, charges, converting and points.
- **The lab** (dev only):
  - a lab edit, `{ kind: 'stores', unitId, stores }` (`src/shared/lab.ts`, `src/sim/labView.ts`
    `applyEdit`), sets a Mothership's stores and turns the economy on for that world;
  - research points can be set the same way;
  - a small *Stores* section in the lab panel (`src/client/lab/`), and the same through
    `window.__lab`.

---

## Docs, records and the rules version

- **Docs:**
  - README: energy, charges, converting, research;
  - PROTOCOL: `EnergyForm`, `stores`, `convert`, `research`, the `'research'` event;
  - lab/README: the *Stores* section;
  - the Ships pages.
- **Rules:** `RULES_VERSION` 54 to 55, and the golden entry last. The demo session runs on a
  fixture with no economy, so its hash may not move, but v55 still gets its entry.
- **At the close:** the `close-step` skill.
- **Commits:** one per part would need a commit after each part. Commits come only on the
  operator's ask, so say "commit as you go" for five commits; otherwise it lands as one.

## Critical files

| Part | Files |
|---|---|
| 1 | `src/shared/protocol.ts`, `src/sim/units.ts`, `src/sim/record.ts`, `src/sim/world.ts` (`SectorDef`, `makeUnit`, the tick, `massOf`), `src/content/sector01.ts`, `src/sim/visibility.ts`, `src/shared/version.ts`, `tests/golden.json` |
| 2 | `src/sim/world.ts` (the refills), `src/client/ui/hud.ts`, `src/client/ui/shipGuide.ts` |
| 3 | `src/shared/protocol.ts`, `src/sim/world.ts` (`validate`, `apply`), `src/client/agentApi.ts` |
| 4 | `src/sim/world.ts` (`evaluate`), `src/sim/record.ts`, `src/sim/visibility.ts`, `src/shared/protocol.ts` |
| 5 | `src/client/ui/hud.ts` (the panel), `src/client/agentApi.ts`, `src/shared/lab.ts`, `src/sim/labView.ts`, `src/client/lab/` |

## Verification

- **Tests** (a new `tests/economy.test.ts`):
  - a game world starts with the stock;
  - the reactor fills heat at its rate, up to the limit;
  - the Anchor and the Tender refill only while docked, by their full charge's rhythm;
  - the ride's charge refills from spin while not riding;
  - refilling stops at an empty store;
  - converting keeps what the table says, and refuses what it should;
  - stored energy adds its weight to the Mothership;
  - points: 100 plus dimensions for the first of a kind, 20 plus for a repeat, nothing provisional,
    once per sighting;
  - a snapshot save keeps stores and points;
  - a world with no economy refills freely, as before;
  - the lab's edit turns it on.
- `npm run check` passes (golden v55).
- **A browser check on `game-test`** (5174), with the test tab in front and closed at the end:
  - the Economy panel shows the stores and the reactor filling heat;
  - convert 100,000 heat to rhythm and see 40,000 arrive;
  - an Anchor that spends its charge in the field doesn't refill until it docks;
  - `geometrica.getView()` carries the same numbers;
  - the lab's *Stores* section sets amounts;
  - no console errors;
  - a screenshot of the panel as proof.

## Progress

- **2026-12-07:** all five parts built and checked the day the plan was approved; committed
  together as 3a1f2b1. 874 tests pass (15 new in `tests/economy.test.ts`), and the golden guard is ok (v55's
  entry `d30faf12`: the demo's hash moved after all, since the honest log records the rules version).
  - **The settings** went in a file of their own, `src/sim/economy.ts` (`ENERGY`, `RESEARCH` and
    their helpers), not `units.ts`.
  - **The lab's `game` scenario** now carries the game's store and economy, so it stays the same
    world as a new game (its test caught the difference: the store's weight bends the paths).
  - **`window.__lab.edit`** was missing, though the plan counted on it: added, for any lab edit.
  - **Browser check on `game-test`:** the Economy panel in a new game (400,000 / 400,000 / 500,000,
    heat rising, "the store weighs 130.0"); *Convert* 100,000 heat gave 40,000 rhythm, said in a toast
    and the chronicle; in the lab, an Anchor drained to 63% stayed there for 64 game seconds in the
    field, then docked refilled to full on 21,950 rhythm (37% of 60,000); the lab's *Stores* section
    set a store (its inputs were widened to fit six-figure amounts). No console errors.
  - The parts share files, so they go in one commit.
