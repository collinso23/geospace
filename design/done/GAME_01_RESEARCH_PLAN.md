# Build order step 11c, Part 3: research, and the first structure (rules v58)

> **Status (2026-12-07): built and closed** (rules v58). Approved by the operator the day it was
> drafted; this is the only copy. What was built: the history's entry for step 11c, Part 3; choices
> made while building: the brainstorm's *Decided while building 11c Part 3*.
> Background:
> - step 11's outline ([GAME_01_STEP_11_PLAN.md](../GAME_01_STEP_11_PLAN.md), *11c, Part 3*);
> - the brainstorm's *Building and the economy, step 11*: points 3, 21 and 24 (the research structure
>   passes the charter), and *Decided while building 11c Part 2* (the maximum, and Part 0's warning);
> - the yard ([GAME_01_YARD_PLAN.md](GAME_01_YARD_PLAN.md)) and the framework
>   ([GAME_01_FRAMEWORK_PLAN.md](GAME_01_FRAMEWORK_PLAN.md)).

## Context

Confirmations have earned research points since 11a, with nothing to spend them on. This part adds:
- **The Research Station:** a structure, and the game's first. The yard builds it, and it is flown
  out to its place, where it works with its engines off for good.
- **Upgrades:** the station turns research points, rhythm and time into upgrade levels.
- **The first two upgrades:** the fleet limit and the Mothership's maximum (the outline). The rest
  come from 11d.
- **A Tender's load:** it can now take energy from the Mothership's store, so the store's rhythm can
  reach a station or an Anchor out in the field.

## Decided with the operator (2026-12-07, before drafting)

1. **The station runs on its own rhythm charge,** drawn while it researches and topped up by a Tender
   with the existing *Transfer*.
   - The Tender gains a **load**: alongside the Mothership, it takes energy from the store.
   - Why not power beamed from the Mothership: a structure kept near the Mothership has its engines
     off, so the Mothership's weight pulls it in within a minute or two.
2. **The first upgrades:**
   - the fleet limit, +4 a level for three levels (16 → 20 → 24 → 28);
   - the Mothership's maximum, +400 a level for two levels (3,000 → 3,400 → 3,800). That stops below
     where its pull at its docking reach beats a Miner's engines (Part 0 of the yard). Higher levels
     come in 11d, with undocking looked at.
3. **Each level costs** 100, 200 or 400 points, 1,000, 2,000 or 4,000 rhythm, and 1, 2 or 4 minutes.

## The charter, for the Research Station (all seven points)

1. **A new verb:** nothing else turns research points into upgrades.
2. **One job:** research. It isn't an order on the Mothership, because research then would keep the
   Mothership from riding (point 24: "it keeps the Mothership free to ride").
3. **Grounded:** research itself is a game rule. Flag B was declined: it is how the game works, not a
   claim about physics. What is physical is grounded: its weight, built by E = mc² like any build; its
   charge of rhythm, carried to it by a Tender; and its drift under gravity.
4. **A decision with a cost:**
   - its build: 300,000 heat;
   - where it goes: it drifts toward whatever is heavy near it, a Tender has to reach it, and its own
     weight spoils a weighing close by;
   - each level's points, rhythm and time;
   - one level at a time per station.
5. **It never perceives for you:** it raises limits, and reads nothing.
6. **The same for humans and AI:** the `research` and `cancelResearch` orders, the upgrade list in
   the snapshot (only those whose requirements are met), the same in `window.geometrica`.
7. **A structure:** built, flown one way, then in place for good, drifting unless held (the framework's
   category).

## The rules

**The Research Station:** a new kind, `research_station`, a structure.
- Its `KINDS` entry:
  - "Research Station", tag `rs`, role "Research";
  - weight 30, so its build costs 300,000 heat and takes 60 s at the yard's pace;
  - engines 5 and a top speed of 8, enough to fly away from a Mothership at its maximum of 3,800
    (whose pull at its docking reach is 4.2);
  - radius 8, detection 60, no instrument;
  - a charge of 4,000 rhythm (it comes out of the yard full, as every build does);
  - its own orders: `research` and `cancelResearch`.
- Its client file: its Ships page, hull, icon, a card with its charge bar and what it is
  researching, and a line in the agent help.
- It is placed the framework's way: undock it, then move it, and once it arrives it is in place.

**Researching:** `research { unitId, upgrade }`, given to a station.
- **Refused:**
  - with no economy;
  - while the station isn't in place;
  - while it is busy, or has a job already ordered this moment;
  - for an upgrade that isn't known or available (an unmet requirement says the same, word for word,
    as an unknown one: pillar 5);
  - at the upgrade's last level;
  - while another station is researching the same upgrade;
  - short of points.
- **The points are paid when it starts.** The rhythm is drawn from its charge at the level's pace
  (its rhythm over its seconds).
  - Short of charge, it waits and says so once; a Tender's top-up starts it again.
- **Done:** the level is reached and takes effect at once (the player's `fleetLimit` or `maximum`),
  with a `research` event.

**Cancelling:** `cancelResearch { unitId }`. The points come back; the rhythm spent stays spent.

**The upgrades** (`src/sim/research.ts`):
- `UPGRADES`: each has an id, a label, a line saying what it does, its levels (points, rhythm,
  seconds, value), how a level takes effect, and an optional requirement: a kind that must have been
  confirmed first.
  - An upgrade whose requirement isn't met never appears, in the view or in a refusal (pillar 5).
  - Neither of the first two has one.
- `PlayerRecord.upgrades`: the level of each.

**The Tender's load:** `transfer { unitId, targetId, load?: { form, amount } }`.
- Alongside a Mothership, with `load`, it takes that much of that form from the store, up to what it
  has room for.
- Refused when the target isn't a home, or for a form or amount that isn't valid.
- It ends when the amount is taken, or when the store or the Tender's room runs out, and says what it
  took.
- `transfer` without `load` is unchanged.

**The rules version:** 58, and the golden entry last.

## Seen alike

- **`protocol.ts`:**
  - the two new commands, and `load` on `transfer`;
  - `UnitView.researching { upgrade, label, level, done, need, left, waiting? }`;
  - `Snapshot.economy.upgrades`: the available upgrades, each with its level, its last level, and the
    next level's points, rhythm, seconds and value.
- **The Economy panel's *Research* section:**
  - the points;
  - each available upgrade, with its level, what the next costs and gives, and *Research*, which goes
    to a station that is in place and free;
  - the station's job, with its progress, time left and *Cancel*;
  - "Build a Research Station and fly it to its place to research" while there is none in place.
- **The Economy panel's *Energy* section:** "Load the Tender", with a form, an amount and *Load*.
- **The station's card:** "Researching Fleet limit 2 · 40%", or "waiting for rhythm".
- **The agent help:**
  - `research`, `cancelResearch` and `load`;
  - the station;
  - `getView().upgrades` and `unit.researching`.
- **A lab scenario, `research`:** a Mothership with a store, a station already in place, a Tender and
  1,000 research points, to try it at once.
- **The docs:** README, `docs/PROTOCOL.md` and `lab/README.md`. The Ships page comes from the station's
  file.

## Parts (one commit when asked; they share files)

1. **The sim:**
   - `src/sim/research.ts`;
   - the kind in `UnitKind` and `KINDS`;
   - in `world.ts`: validate and apply for `research` and `cancelResearch`, the research tick (in
     `economyTick`), the Tender's load;
   - `record.ts`, `protocol.ts`, `visibility.ts`;
   - the rules bump.
2. **The page:**
   - `src/client/kinds/researchStation.ts`;
   - the Economy panel's *Research* section and the load row;
   - the status words, `agentApi.ts`;
   - the lab scenario and the docs.
3. **Records:** the `close-step` skill.

## Critical files

- **New:**
  - `src/sim/research.ts`;
  - `src/client/kinds/researchStation.ts`;
  - `lab/scenarios/research.json`;
  - `tests/research.test.ts`.
- **Sim:** `kinds.ts`, `world.ts`, `record.ts`, `units.ts`, `visibility.ts`; `shared/protocol.ts`,
  `shared/version.ts`.
- **Client:** `kinds/index.ts`, `ui/economy.ts`, `ui/hud.ts`, `agentApi.ts`.
- **Docs:** README, `docs/PROTOCOL.md`, `lab/README.md`; `tests/golden.json`.

## Verification

- **`npm run check`:** tests, typecheck, and the golden guard with v58's entry.
- **`tests/research.test.ts`:**
  - **the station:**
    - built by the yard (300,000 heat, 60 s), out docked with a full charge;
    - undocked and flown out, it is in place, then coasts, as the framework's structures do.
  - **refusals:**
    - not in place, no economy, busy (also ordered this moment), at the last level, the same upgrade
      at another station, short of points;
    - an unmet requirement refused in an unknown upgrade's words, and missing from the view (with a
      stand-in requirement made in the test).
  - **a level researched:**
    - the points paid at the start, the rhythm drawn over 60 s;
    - the fleet limit then 20, and a 17th ship can be built;
    - the maximum's two levels give 3,400 and 3,800, and its third is refused.
  - **short of charge,** it waits and says so once; a Tender's transfer tops it up, and it goes on.
  - **cancelling** refunds the points.
  - **the Tender's load:** it takes 1,000 rhythm from the store, then tops up the station from it.
  - **a save mid-research** carries on exactly.
- **The `research` lab scenario,** as a test like every scenario.
- **Browser** (`verify-in-browser`, on `game-test` in a tab of Claude's own):
  - in the lab's `research` scenario: research the fleet limit from the Economy panel, see the
    progress on the station's card, and the limit rise to 20;
  - load a Tender and top the station up;
  - in the `game` scenario, build a station, undock it and fly it out to its place;
  - no console errors.
- **Agents:** the same through `window.geometrica`: `order({ type: 'research', … })`,
  `getView().upgrades`, `help()`.

## Progress

- **2026-12-07, built** (rules v58), the day the plan was approved; committed as 629ddf3. 918 tests pass
  (10 new in `tests/research.test.ts`, and the `research` lab scenario as a test), and the golden guard
  is ok (v58's entry `a8fc6c23`).
  - **Built as planned**, with no surprises in the tests. The station's engines (5) fly it away from
    a Mothership at its maximum, as Part 0 of the yard asked.
  - **A Research Station's id and name:** `rs-1`, Research Station 1 (the yard's numbering). In the
    lab, a station with no name given is called Research Station.
  - **The Economy panel has grown long** (Energy, Convert, Yard, Research): each section folds, and
    in a short window it scrolls.
  - **Browser check on `game-test`** (in a tab of Claude's own; the operator's tab left alone):
    - in the lab's `research` scenario: *Research* on the fleet limit took 100 points, the station's
      card read "Researching Fleet limit 1 · 3%" and the section showed the time left; the limit rose
      to 20, and the next level showed 20 → 24 for 200 points;
    - *Load* took 1,000 rhythm from the store, and the Tender's *Transfer* topped the station up to
      100%;
    - in the `game` scenario: a station built in the Yard (300,000 heat, about a minute), undocked
      with *Undock all* and moved: "In place · drifting, engines off" on its card;
    - through `window.geometrica`: the same orders, `getView().upgrades`, and the help's research,
      cancelResearch and load lines;
    - its model drew, and there were no console errors.
