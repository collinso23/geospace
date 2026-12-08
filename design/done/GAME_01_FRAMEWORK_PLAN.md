# Build order step 11c, Part 1: the framework for kinds of ships and structures (no change in play)

> **Status (2026-12-07): built and closed** (no rules bump; the golden hash unmoved). Approved by the
> operator the day it was drafted; this is the only copy. What was built: the history's entry for step
> 11c, Part 1; choices made while building: the brainstorm's *Decided while building 11c Part 1*.
> Background: step 11's outline ([GAME_01_STEP_11_PLAN.md](../GAME_01_STEP_11_PLAN.md), *11c, Part 1*);
> the brainstorm's *Building and the economy, step 11*, points 13 and 17; the charter in `CLAUDE.md`
> (point 7: unit or structure).

## Context

Today a kind of ship is wired into the game in many places: a stats table, a role table, a names
table, the Ships page, the HUD card, the model and the icon, the lab's list, the agent help, and
about 70 checks of the form `kind === 'tender'` spread over the sim, the HUD, the input and the
renderer. The miner (11b) had to be added to each by hand. Two gaps already show what that costs: the agent
help's ship table has no Mothership or Miner row, and the lab can't add a Miner by hand.

Next come the yard (Part 2), which builds ships by kind, then the research structure (Part 3) and the
buoy (Part 4), the first structures. This part gathers each kind into **one definition on each side**
(the sim's and the page's), so that adding a kind means: its name in the `UnitKind` list, its entry in
the sim's table, its own file on the client, and its own behaviour. It also makes **structures a
category**, so Parts 3 and 4 only add their kinds.

**Nothing changes in play.** The proof is that the golden hash doesn't move, so there's no rules
bump. The demo session, every scenario and the Ships pages also come out identical.

No new kind joins here, so there's no charter check. The structure rules below are the charter's
point 7 turned into code.

## What a kind is, after this part

**On the sim's side,** one table, `KINDS` in a new `src/sim/kinds.ts`, keyed by `UnitKind`, so a
kind left out doesn't compile. Each entry holds:

| Field | What | Moved from |
|---|---|---|
| `name` | its name in a fleet ("Witness Frame") | `UNIT_NAMES` in `scenario.ts` |
| `role` | its card's role line ("Spatial Analyzer") | `ROLE` in `hud.ts` |
| `category` | `'unit'` or `'structure'` | new; all eight are units |
| `stats` | speed, engines, weight, ranges, instrument, radius | `UNIT_STATS` in `units.ts` |
| `orders` | the orders only it takes (`scan`, `tow`, `mine`…) | the kind checks in `validate` |
| `home` | the others dock in it (the Mothership) | `kind === 'mothership'` checks |
| `charge` | it has a charge: with an economy what fills it (form and full amount), and its refill time | `ENERGY.charge`, `ANCHOR`/`TENDER`/`MOTHERSHIP.rechargeSeconds` |
| `carry` | it carries a store, up to this much | `ENERGY.carry` |
| `buildable` | the yard can build it (Part 2); its cost is its weight × c² in heat (point 20) | new; all but the Mothership |

- `UNIT_STATS` stays importable from `units.ts` (derived from `KINDS`), so its ~50 uses don't change.
- `kinds.ts` imports nothing from the rest of the sim except types, so no import loops.
- Helpers:
  - `takes(unit, order)`: the gate every order goes through;
  - `buildCost(kind, c)`: weight × c², in heat. Nothing uses it until the yard.
- The table's order is the Ships page's order today (finding, seeing, probing, holding, powering,
  weighing, mining, home).

**On the client's side,** one file per kind in a new `src/client/kinds/` (`witnessFrame.ts`,
`parallaxScout.ts`… `miner.ts`), gathered in `src/client/kinds/index.ts` as a table keyed by
`UnitKind`. Each file holds:
- its **Ships page** (purpose, facts, how, mind), moved from `shipGuide.ts`;
- its **line in the agent help's ship table**;
- its **hull** (built from primitives, nose along +z), moved from `render/ships.ts`;
- its **map icon**, moved from `render/textures.ts`;
- what a **right-click on a sighting** orders it to do (scan, probe, stabilize, weigh, mine), moved
  from the chain in `controls.ts`;
- its **card controls**, to build them and to light them each frame, moved from `hud.ts`. For example,
  the Tender's beam modes and Transfer, the Anchor's Time, Place and Tow, the Mothership's Dock, Ride
  and Stop.

`shipGuide.ts`, `ships.ts`, `textures.ts` and the HUD's fleet cards become generic: they look a
kind up rather than switching on it.

**Behaviour stays where it is.** The beam, the tow, mining, the instruments and the ride stay in
`world.ts` and their own files. A check may still name a kind inside that kind's own behaviour.
Anything a new kind could share is read from its definition instead:
- a list of kinds (who has a charge, who carries a store, who can be transferred with, who docks);
- a table or switch by kind;
- a kind-by-kind chain.

## Structures, a category

A structure is placed and works over a long time, feeling gravity (the charter, point 7). In code:
- **Flown one way.** A structure that isn't in place yet takes only `undock`, `move` and `stop`.
  Arriving at the end of its `move`, it is **in place**: the chronicle says so, and its engines are
  off for good.
  - This reuses the move order, with no new command.
  - The yard makes a structure docked (Parts 2 and 3); it undocks, then flies to its place.
- **In place:**
  - It takes only the orders its definition lists.
  - With nothing to do it coasts under gravity instead of braking to hold still, so it drifts unless
    something holds it.
  - The coasting is the Gravimeter's engines-off drift (`world.ts`, its sense), pulled out into one
    helper that both use, with the same arithmetic.
- **Never:** `follow` or `dock`. A structure doesn't come home.
- **Refusals say why:** "Buoy is in place: a structure's engines are off for good", and "Buoy is a
  structure: it doesn't follow or dock".
- **Seen alike:**
  - `UnitView.placed`; the card's status says "In place · drifting, engines off";
  - the Ships page and the agent help say "structure";
  - a scenario's unit may start `placed: true`, so the lab can set one down directly.
  - Nothing shows any of this until a structure exists.

Saves: `Unit.placed` is optional and never set for today's kinds, so snapshots and their fingerprints
stay byte for byte the same.

## Parts (one commit each, when asked)

**Part 0: before.** Throwaway scripts write these to the scratchpad, so every part can be compared
against them:
- the demo session (`npm run headless -- scripts/demo-session.json`): its chronicle and log hash;
- `npm run probe -- game --seconds 600`;
- the Ships pages (`shipPages()`) as JSON;
- the agent help text;
- the role and name tables.

**Part 1: the sim's definition.**
- `src/sim/kinds.ts` with the table and helpers.
- `validate` in `world.ts`: every `needUnit(id, kind)` becomes `needUnit(id, order)`, checked
  through `takes`. The refusal keeps its words, for example "Tender cannot do that (needs a witness
  frame)". The common orders (move, stop, follow, dock, undock) go through the gate too.
- Capability reads replace kind lists:
  - in `makeUnit` (charge and stores);
  - the transfer's three cases, with one helper deciding take, unload or top up, in the same order
    as today;
  - the economy tick (refills, docked unloading);
  - `massOf`;
  - docking (`home`);
  - `labView.ts` (the stores edit);
  - `universe.ts` (the crossing ride);
  - `scenario.ts` (names, and checking a kind exists).
- `ENERGY.charge` and `ENERGY.carry` move into the kinds; `ENERGY` keeps the economy-wide numbers
  (limits, start, reactor, converting, transfer rate).
- **Hash care:**
  - object shapes and key order in `makeUnit` stay exactly as now (the save fingerprint hashes them);
  - sums keep their order;
  - every value moves unchanged.

**Part 2: structures.**
- `category`, `placed` and `takes`'s structure rules.
- The idle structure coasts.
- In place on arrival, with its chronicle line.
- `UnitView.placed` (`protocol.ts`, `visibility.ts`); the status words (`hud.ts`).
- Scenarios read and write `placed` (`scenario.ts`, `shared/lab.ts`).

**Part 3: the client's side.**
- `src/client/kinds/` with the eight files and the index.
- Generic `shipGuide.ts` (`SHIP_ORDER` comes from `KINDS`), `render/ships.ts`, `render/textures.ts`,
  the fleet cards in `hud.ts` (a small context gives the cards `controls`, `issue`, `toast`, the latest
  view and the refill words), and the right-click deploy in `controls.ts`.
- `overlays.ts`: the detection sphere and faint ring follow whichever ship hears faint bearings
  (`faintRange > 0`) rather than the Witness Frame by name.
- `economy.ts`: carriers are kinds with `carry`.
- `lab.ts`: the add list is every kind (the Miner joins it).
- `agentApi.ts`: the ship table is built from the kinds (the Mothership and Miner rows join it).

**Part 4: docs and records.**
- `docs/PROTOCOL.md`: `UnitView.placed`, and the structure rules.
- `lab/README.md`: the Miner in the add list.
- `README.md`: only if it names a file that moved.
- **`CLAUDE.md`** (*The code*): where kinds live now, `src/sim/kinds.ts` and `src/client/kinds/`.
  That's a fix to the layout notes.
- **A rule change, for your yes** (Claude's idea): beside the new-command checklist, add **"A new
  kind touches:** its name in `UnitKind`, its entry in `KINDS`, its file in `src/client/kinds/`, its
  own behaviour, and the docs (its Ships page is in its file)."
- **The outline gets one fix:** it calls the buoy "the framework's first new structure", but the
  research structure (Part 3) comes first.
- The `close-step` skill: history, the plan to `done/`, the status, the outline's progress, and the
  brainstorm's *Decided while building 11c Part 1*.

## Decided in this plan (for your approval)

1. **One definition on each side.** The sim can't hold models or HUD code (it runs headless and in the
   worker), so a kind is one entry in `KINDS` plus one client file. `UnitKind` stays spelled out in
   `protocol.ts`, the contract, and both tables are keyed by it, so neither can miss a kind.
2. **Flown one way with the existing `move`,** no new command. The first structure (Part 3) may still
   want the yard to set it down somewhere directly; that is for its plan.
3. **A kind's own numbers live in its definition** (its charge's price and refill time, its carry),
   and the economy's shared numbers stay in `ENERGY`.
4. **Behaviour stays in `world.ts`.** Moving it into per-kind files would risk the golden hash for no
   gain in play; new kinds bring their own behaviour.

## Critical files

- **New:**
  - `src/sim/kinds.ts`;
  - `src/client/kinds/*.ts` (eight kinds plus `index.ts`);
  - `tests/kinds.test.ts`.
- **Sim:** `world.ts`, `units.ts`, `economy.ts`, `scenario.ts`, `labView.ts`, `universe.ts`,
  `visibility.ts`.
- **Shared:** `protocol.ts` (`UnitView.placed`), `shared/lab.ts`.
- **Client:** `ui/hud.ts`, `ui/shipGuide.ts`, `ui/economy.ts`, `render/ships.ts`,
  `render/textures.ts`, `render/overlays.ts`, `input/controls.ts`, `lab/lab.ts`, `agentApi.ts`.
- **Tests that read the moved tables:** `economy.test.ts`, `mining.test.ts`, `anchor.test.ts`,
  `tender.test.ts` (references only).

## Verification

- **Unchanged:**
  - `npm run check` passes, with the golden guard and the golden test, so the hash doesn't move;
  - after each part, the Part 0 dumps compare identical (the demo's chronicle and hash, the probe run,
    the Ships pages);
  - the agent help is identical apart from its two new rows.
- **New tests** (`tests/kinds.test.ts`):
  - the values moved unchanged: names, roles and the page order as before; charges 600, 300 and 3,000
    with refill 240 s; carries 200,000 and 300,000;
  - a kind's order refused for every other kind, in today's words;
  - `buildCost` (a Miner: 40 × 100² = 400,000 heat);
  - the structure rules, with a stand-in made in the test by marking the Gravimeter a structure for
    the test only:
    - before it is in place it refuses follow and dock, and takes undock, move and stop;
    - it arrives in place, says so, and then refuses move;
    - in place and idle, it coasts: its motion changes by the pull alone, where a unit brakes;
    - it still takes its own order (`sense`);
    - `placed` round-trips through a scenario and a save.
- **Browser** (`verify-in-browser`, on `game-test` in a tab of Claude's own):
  - every fleet card has its buttons and they work: the Tender's beam and Transfer, the Anchor's
    holds and Tow, the Mothership's Dock and Ride, the Miner's Mine, the Gravimeter's Sense and Rim;
  - the models and icons as before (a screenshot);
  - a right-click on a sighting deploys each instrument;
  - the lab's add list has the Miner;
  - no console errors.
- **Agents:** `window.geometrica.ships()` gives the same eight pages, and `help()` lists all eight
  kinds.

## Progress

- **2026-12-07, built** the day the plan was approved; committed as dc14ab5. 895 tests pass (8 new in
  `tests/kinds.test.ts`), and the golden guard is ok, with no rules bump.
  - **Nothing changed in play, checked whole.** Before the work, a throwaway script recorded every
    lab scenario run to its end and frozen whole, the `mining` scenario played on (mine, fetch,
    unload, dock, convert), the game with every kind given an order, the demo session, every kind's
    order tried by every kind (the refusal words), and the Ships pages. After the sim's side and again
    after the client's, all of it came out byte for byte the same.
  - **Kind checks:** from about 72 to 16, each one inside that kind's own behaviour (the scouts'
    pairing, the beam, a kind's own key, the ride, the Anchor's and the Mothership's refills without
    an economy).
  - **The pages' titles stay in the client files:** the Ships page calls the scouts "Parallax Scouts"
    while the kind's name is "Parallax Scout"; the role comes from the kind's definition.
  - **The Tender's row in the agent help** gained "carries energy between ships" (stale since 11b),
    beside the two new rows, the Miner's and the Mothership's.
  - **Docking from the HUD** leaves out the home and any structure, through the same gate as the
    sim.
  - **Browser check on `game-test`** (in a tab of Claude's own; the operator's tab left alone), in the
    lab's `game` and `mining` scenarios:
    - every fleet card had its buttons, roles and charge bars, and they worked: the Tender's Wide
      lit and beamed; Sense, Dock and Mine worked or were refused as before (Tow with no sighting,
      Undock all with nothing docked, Transfer asked for a right-click);
    - the Anchor's holds showed with a sighting, lit, and switched;
    - a right-click on a sighting deployed scan, the scouts' survey, probe, stabilize and weigh,
      and refused the Miner until the sighting was confirmed;
    - the lab's add list had the Miner, and a Gravimeter and a Miner added by it took their kinds'
      names;
    - the Tender's hull and every kind's map icon drew as before;
    - `ships()` gave the same eight pages, `help()` listed all eight kinds, and there were no
      console errors.
