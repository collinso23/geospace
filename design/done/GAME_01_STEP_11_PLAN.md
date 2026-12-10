# Build order step 11: building and the economy, the outline (rules v54 onward)

> **Status (2026-12-10): step 11 is built (rules v54 to v66) and closed.** Approved on 2026-12-07, the
> day it was drafted. Each part had its own plan, now in `done/`; progress notes for every part are in
> *Progress*, at the end. Step 11's playtest follows with a plan of its own.
> Background: the brainstorm's *Building and the economy, step 11* (points 1 to 27, agreed
> 2026-12-06 to 07), *Energy as a resource* (leanings, 2026-11-13), and the charter in `CLAUDE.md`.

## Context

Step 11 gives the game an economy that **buys reach and never reads anything for you** (point 1).
The design round closed on 2026-12-07. This outline turns its 27 agreed points into an order of
small plans, so each can be drafted, built and checked on its own.

**The loop it builds:**
1. Confirm a sighting. That earns research points, and the right to mine it.
2. A miner drains it by tides, which gives energy in the form its family holds.
3. The Tender carries the energy to the Mothership's store.
4. The store pays for charges and builds; research unlocks upgrades.
5. More reach finds more sightings.

**The order** (the operator's, point 17):
- three small pieces first;
- 11a, energy, the currency;
- 11b, the miner and what gathers, carries and stores energy;
- 11c, a framework for new units and structures, then building, research and the buoy;
- 11d, a session to play what's built and plan the upgrades, the launcher and the foundation;
- 11e, fixes; 11f, the economy retuned; 11g, vision; 11h, upgrades (set by 11d, 2026-12-09);
- step 11 closes with a playtest.

## What every part works from (settled; brainstorm point numbers)

- **Three forms of energy** (10):
  - spin, from shapes and clouds;
  - rhythm, from tori and the loop;
  - heat, from chaos;
  - nothing from weight below zero.
- **Uses, a first guess to tune** (19): spin for bursts (the launcher, the ride), rhythm for steady
  running (charges, the Tender's beam, the buoy), heat for building. The Mothership's reactor makes
  heat.
- **Converting** (18, D, a game rule): spin and rhythm swap cheaply, anything becomes heat easily,
  and heat becomes the others worst.
- **Energy is weight** (E = mc², light speed 100): 10,000 energy per unit of weight. Builds cost
  energy equal to their weight × c² (20). The yard that does it is a world rule (18, A).
- **Mining** (18, E and point 23):
  - only a confirmed sighting can be mined;
  - by tides, with a resonator tuned to its rhythm, up close;
  - the drained sighting gets lighter and fades sooner, and readings taken during or after are
    marked "before the change";
  - the miner reports only what it has stored.
- **Gravity does all holding, throwing and mining** (23): the launcher throws only built things;
  anomalies move by gravity (the Anchor, the ride).
- **Research points** (21, 24): each newly confirmed sighting grants some. They are spent at the
  research structure to unlock upgrades, and energy pays to build them.
- **Engines stay free through step 11** (26).
- **Until the Tender's overhaul (11b), charges refill from the Mothership's store only while
  docked** (27).
- **Structures** (13; charter point 7): placed, working over a long time, feeling gravity and
  drifting unless held. The buoy touches nothing.
- **Agents** (9): everything new is an order, in `window.geometrica` too (pillar 3).
- **Pillar 5 throughout:**
  - the forms are shown openly because only confirmed sightings are mined;
  - research never hints at kinds not yet found;
  - a fresh seed never reaches the page.

## How each part runs

Everything in `CLAUDE.md` and the technical guide's *How every step runs*
([GAME_01_BUILD_ORDER_PLAN.md](../GAME_01_BUILD_ORDER_PLAN.md)) applies. For step 11 in particular:

1. **A small plan per part,** drafted in plan mode from its section below, with its own *Part 0*
   where numbers must be measured first. Once approved, it is copied to `design/` under the name
   given below.
2. **The charter check is written into the plan** of every new unit or structure (all seven
   points), and the new-command checklist is followed for every new order.
3. **Rules version:** a part that changes sim outcomes bumps `RULES_VERSION` and adds the
   golden entry last. A part that changes nothing in play (the framework) must leave the golden hash
   alone; that is its proof.
4. **Checks:**
   - `npm run check`;
   - a lab scenario for anything physical;
   - `npm run probe` where motion changes;
   - a browser check on `game-test` (5174) through `verify-in-browser`;
   - a run through `window.geometrica`.
5. **At each part's close:** the `close-step` skill. That means a history entry, the plan moved to
   `done/`, the status rewritten, and choices made while building recorded in the brainstorm under
   *Decided while building 11x*. Commit only when asked.

---

## Before 11a: three small pieces

**Plan:** `GAME_01_SMALL_PIECES_PLAN.md`. One plan, three parts, one commit each.

**1. A system takes one of a sector's five places** (point 7; a rules change).
- Where:
  - the spawner's count of its own sightings against `minAlive` and `maxAlive`
    (`src/sim/lifecycle.ts`);
  - the refill's systems, already found every tick (`companionsOf` in `src/sim/orbits.ts`, used in
    `world.ts` near the feed).
- A core and its companions in true orbit count as one place, wild systems included. The five
  places stay.
- Check: a scenario with a fed core and three companions still gets new arrivals; the lab's spawner
  counts agree.
- For the plan: whether Nullspace's spawner counts the same way.

**2. Seeds** (points 22, 25; likely no rules bump).
- `newGame` takes an optional seed: `{ kind: 'newGame'; seed?: string }` in `protocol.ts`.
- With no seed, the host picks a fresh one (crypto, in `src/server/host.ts`, never in the sim).
  `universeFor(sector, seed)` (`src/sim/session.ts`) already derives galaxy 02's seed from it.
- A custom seed is shown in the World window and stated as such. The world carries a "custom seed"
  mark through saves, which matters for step 12.
- The HUD's *New game* gets a seed field, and the agent API gets `newGame(seed?)`.
- Tests, scenarios and the golden keep their fixed seeds.
- For the plan: a fresh seed must stay hidden, but the page receives a `SaveFile` holding the seed
  in two places. One is *Download save file* (`hud.ts`). The other is the dev server's resume,
  which asks for one every 2 s (`main.ts`). Recommendation: the download's tooltip and the file say
  it holds the world's seed; the dev resume is dev only.

**3. A ride that sets off with a ship still on its way to dock says who isn't aboard** (*Step 10
playtest* › *Answered*, 2).
- The ride's accepted note (`commandResult.note`) and its chronicle line name each ship whose
  `dock` order is still under way.
- Where: the ride's validate and apply in `world.ts`.
- For the plan: confirm the words leave the log hash alone (then no rules bump).

---

## 11a: energy, the currency

**Plan:** `GAME_01_ENERGY_PLAN.md`. Medium to large; a rules bump.

1. **The store and the book.**
   - The Mothership holds a store for each form, with a capacity; a new game starts with some of
     each.
   - Its reactor makes heat slowly.
   - Stores are part of the player's record and the universe's snapshot (`snapshot.ts`,
     `saves.ts`).
2. **Charges from the store** (point 27).
   - Today the Anchor, the Tender and the Mothership refill on their own (`world.ts`: the Tender
     near line 1946, the Anchor and the Mothership near 2210).
   - In 11a, the Anchor and the Tender refill from the rhythm store only while docked. The
     Mothership's ride charge refills from the spin store while it isn't riding.
3. **Converting:** a Mothership order, `convert`, from one form to another at the loss table (a
   first guess, tuned in the lab).
4. **Research points** (point 21) count from now on, granted where a discovery is confirmed
   (`world.ts`, where `firstOfKind` is set; the player's record in `src/sim/record.ts`).
   - First guess: the first of a kind earns most, repeats less but never nothing, provisional
     nothing.
   - Nothing to spend them on until 11c.
5. **Seen by humans and agents alike:**
   - an Economy panel (registered, with sections for energy and research);
   - ship cards saying where their charge comes from and "refills when docked";
   - stores and points in the view, and `convert` in the agent help.
6. **The lab grants set amounts for testing** (the operator's ask), as a lab operation
   (`src/shared/lab.ts`, `src/client/lab/`).

- **Docs:** README, PROTOCOL, lab/README, and the Ships pages for the Mothership, the Anchor and the
  Tender.
- **Tests:** the store's maths, refills only while docked, converting losses, points per
  confirmation, a save round trip, the golden entry.
- **For the plan:**
  - store sizes and starting amounts;
  - the reactor's rate, and how it balances the energy book (recommended: counted like the engines'
    energy, as a known amount);
  - the loss table;
  - the research-point table.

---

## 11b: the miner, and gathering, carrying and storing

**Plan:** `GAME_01_MINER_PLAN.md`. Large; a rules bump.

- **Part 0, measure first** (throwaway scripts):
  - a tidal draw formula, in the way `tidalHeat` already is in `physics.ts`: power from the
    sighting's weight and family, the miner's resonator weight, and distance;
  - checked against today's sighting weights: how fast each family drains, how much shorter a
    drained sighting's life gets, and what working range follows.
  - The numbers come back to the operator before they are fixed.
- **Part 1, the drained sighting** (sim and lab):
  - each sighting carries what has been drained from it, so its weight falls (today weight comes
    from `meanEnergy` in `weight.ts`, cached by kind and numbers);
  - its life shortens through its lighter weight (the existing life-by-weight rule);
  - readings marked "before the change", reusing the stale-reading mark in `evidence.ts`;
  - a lab scenario: mining a spinning shape.
- **Part 2, the miner** (a new unit; charter check in its plan):
  - an order, `mine { unitId, anomalyId }`, refused unless the sighting is confirmed;
  - it flies to working range, holds there, tunes, and draws into its own store by form;
  - it reports only what it stored;
  - one miner joins the starting fleet (`src/content/sector01.ts`), since building comes in 11c.
- **Part 3, the Tender's overhaul** (point 14):
  - it fetches from miners and delivers to the Mothership's store, or tops up ships in the field,
    which brings field refills back;
  - it carries a store of its own (its size is an upgrade later);
  - its beam stays.
- **Part 4:**
  - the HUD and the Ships pages for the miner and the Tender;
  - the agent help; PROTOCOL and README;
  - a model for the miner (`render/ships.ts`, `textures.ts`), added the way kinds are added today,
    which 11c then gathers into the framework.
- **For the plan:**
  - a confirmed sighting not yet weighed that turns out to weigh below zero: the miner gets nothing
    and says so honestly (it's a measurement made at a cost);
  - the miner's weight and speed;
  - store sizes.

---

## 11c: the framework, then building, research and the buoy

Four small plans, in this order.

**11c, Part 1: the framework.** `GAME_01_FRAMEWORK_PLAN.md`. No change in play, so the golden hash
must not move.
- Today a kind of ship is wired through seven tables keyed by kind and about 35 checks of the form
  `kind === '…'`, spread over:
  - `src/sim/units.ts` and `src/sim/world.ts`;
  - `src/client/ui/hud.ts` and `src/client/ui/shipGuide.ts`;
  - `src/client/input/controls.ts`;
  - `src/client/render/ships.ts`, `textures.ts` and `overlays.ts`.
- After this part, each kind is one definition holding:
  - its stats, role line and Ships page;
  - its HUD card and model;
  - the orders it takes;
  - its build cost;
  - whether it is a unit or a structure.

  Adding a kind becomes one entry plus its own behaviour.
- Structures become a category: placed (or flown one way), then engines off, feeling gravity, and
  taking only the few orders their definition lists.
- Today's eight kinds move in first.

**11c, Part 2: the yard.** `GAME_01_YARD_PLAN.md`. A rules bump.
- **Building** (points 2, 20):
  - the Mothership builds today's ships through the framework, one at a time, in its hold;
  - it can't ride while building, and the new ship comes out docked;
  - a build costs heat equal to its weight × c², plus time;
  - the fleet limit is about 16.
- **Ballast** (point 8): built into the hold and cleared, up to the maximum, which is now a value
  research can raise.
- **The yard rule goes into `CLAUDE.md`** beside the rim (18, A).
- **For the plan:**
  - build times;
  - whether clearing ballast gives energy back (and as what);
  - whether the fleet limit counts structures.

**11c, Part 3: research.** `GAME_01_RESEARCH_PLAN.md`. A rules bump.
- **The research structure** (point 24):
  - built by the yard and placed;
  - drifts unless held;
  - runs on energy;
  - turns research points and energy into upgrade levels over time.
- **First unlocks:** the fleet limit and the Mothership's maximum. The rest come from 11d.
- **Pillar 5:** the list of upgrades never names kinds not yet found.

**11c, Part 4: the listening buoy.** `GAME_01_BUOY_PLAN.md`. A rules bump; the framework's second new
structure, after the research structure (Part 3).
- Built, then flown one way to its place; after that, engines off for good.
- Hears arrivals: bearings only, about half the Witness Frame's faint range (950).
- No analyzer, and it doesn't slow a sighting's clock. Gravity is the only thing that moves it.
- Counts toward the fleet limit.
- Its upgrade paths (a gravity-wave ear among them) are planned in 11d.
- **For the plan:** its power (runs on rhythm and needs Tender visits, or a lifetime), and its range.

---

## 11d: play it, then plan the upgrades

**A session, not a build.** Its record goes in the brainstorm, and its plans follow.

1. **Play what 11a to 11c built**, as the step 10 playtest was played: Claude through the agent API,
   the operator watching, both able to grant amounts in the lab. Measure what things cost and how
   fast energy comes in.
2. **Plan, each as its own later part (11e onward):**
   - **upgrades by ship kind** (point 3): the Witness Frame's hearing, the Anchor's and the Tender's
     charge, the Tender's beam range and storage;
   - **the buoy's paths,** including the gravity-wave ear, with care for pillar 5;
   - **the launcher** (15): built things only; each throw pushes it back; several in a line add
     speed; run backwards it catches;
   - **quiet places and the foundation** (16): the points beside a heavy pair at least about 25
     times its partner's weight; a station-keeping upgrade for the points where things slide away;
   - **research costs, retuned.**

## 11e to 11h: the parts 11d set (2026-12-09)

From the brainstorm's *Step 11d session* (its point numbers):
- **11e, fixes:** the Miner keeps clear of a heavy flow (5); refuse the impossible, warn the
  uncertain, through every order (13); the buoy hears to 1,000 (14); the starting scouts become 1 and
  2 (7). Built: [done/GAME_01_11E_FIXES_PLAN.md](GAME_01_11E_FIXES_PLAN.md).
- **11f, the economy retuned:** converting heat keeps 5%, and light families give about ten times more
  (1); chaos's draw slowed (2); lifetimes and places, chosen from headless runs (6); research's flat
  step (19); energy weighs and slows whatever holds it, with store sizes, hull weights and engines
  (22). Built: [done/GAME_01_11F_ECONOMY_PLAN.md](GAME_01_11F_ECONOMY_PLAN.md).
- **11g, vision** (the client only): coverage and the path ahead drawn off, for the selected body, or
  for everything, each with a key (12, 17); every visual aid switchable in Settings; a ward's coverage
  drawn (20). Built: [done/GAME_01_11G_VISION_PLAN.md](GAME_01_11G_VISION_PLAN.md).
- **11h, upgrades:** the Miner's and the Tender's storage (2), and the Anchor's bigger charge (15).
  Built: [done/GAME_01_11H_UPGRADES_PLAN.md](GAME_01_11H_UPGRADES_PLAN.md).

## Step 11's close

The `close-step` skill for the whole step, then a playtest of step 11, as after step 10. It takes the
lab run 11d left for it, and the checks in the brainstorm's *Step 11d session* › *To test in the
playtest after 11h*.

## Records kept in step across step 11

- **When this plan is copied in:** the technical guide's *Step 11: The shared world* gets a
  "replaced by" note pointing here, kept for history as step 10's was.
- **When each part closes:** the status rewritten, a history entry, its plan in `done/`, and this
  outline's progress note.
- **The rules in `CLAUDE.md`** change only for the yard (11c, Part 2). The charter already covers
  structures (point 7).

## Critical files, by part

| Part | Main files |
|---|---|
| Small pieces | `lifecycle.ts`, `orbits.ts`, `world.ts`, `session.ts`, `server/host.ts`, `protocol.ts`, `hud.ts`, `agentApi.ts` |
| 11a | `world.ts` (refills, a new order), `record.ts`, `snapshot.ts`, `saves.ts`, `protocol.ts`, `visibility.ts`, `hud.ts`, `agentApi.ts`, `shared/lab.ts` |
| 11b | `physics.ts` (the tidal draw), `weight.ts`, `lifecycle.ts`, `evidence.ts`, `units.ts`, `world.ts`, `sector01.ts`, render files, `shipGuide.ts` |
| 11c | the new kinds registry, plus everything now keyed by kind (see Part 1), `CLAUDE.md` (the yard) |
| 11e | `world.ts` (`warnOf`, the miner's stop and backing out), `mining.ts`, `units.ts` (`TOW_COST`), `universe.ts`, `kinds.ts`, `sector01.ts`, `protocol.ts` (the `warning` event) |
| 11h | `research.ts` (three upgrades), `record.ts` (`carry`, `chargeFull`), `world.ts` (`carryOf`, `chargeOf`, `chargeScale`, the Tender's moving off), `kinds.ts` (`thrustMass`), `units.ts`, `visibility.ts` and `protocol.ts` (`carry`) |
| 11g | the client only: `ui/framework/settings.ts` (the View tab), `input/keymap.ts` and `controls.ts`, `client/coverage.ts` and `render/coverage.ts`, `pathAheadView.ts`, `render/pathLine.ts`, `render/scene.ts`; and `sim/pathAhead.ts`, presentation only |
| 11f | `world.ts` (`massOf`, `carried`, the Tender's place and moving off, a built ship's charge), `units.ts` (`ownEngines`), `kinds.ts` (`fullEngines`, the Tender, charges), `mining.ts`, `economy.ts`, `research.ts`, `sector01.ts`, `visibility.ts` and `protocol.ts` (`engines`) |

## Verification (the whole step)

- **Each part:**
  - `npm run check` passes, and the part's own tests and lab scenario pass;
  - the golden hash moves only in parts that bump the rules;
  - a browser check on `game-test` and a run through `window.geometrica` prove humans and agents see
    and do the same.
- **The framework part** is proven by an unchanged golden hash and an unchanged demo session.
- **At the end:** the 11d session and step 11's playtest test the whole loop in play: confirm,
  mine, carry, store, build, research, reach farther.

## Progress

- **2026-12-07:** the outline approved and copied here.
- **2026-12-07:** the small pieces built (rules v54), commit c3a2b80; their plan is in `done/`
  ([done/GAME_01_SMALL_PIECES_PLAN.md](GAME_01_SMALL_PIECES_PLAN.md)).
- **2026-12-07:** 11a, energy, built (rules v55), commit 3a1f2b1; its plan is in `done/`
  ([done/GAME_01_ENERGY_PLAN.md](GAME_01_ENERGY_PLAN.md)).
- **2026-12-07:** 11b, the miner and the Tender's overhaul, built (rules v56), commit 0f98c7a; its
  plan is in `done/` ([done/GAME_01_MINER_PLAN.md](GAME_01_MINER_PLAN.md)). 11a was re-tuned
  with it (amounts by what each form buys; no instant conversions).
- **2026-12-07:** 11c Part 1, the framework, built with no rules bump, commit dc14ab5; its plan is
  in `done/` ([done/GAME_01_FRAMEWORK_PLAN.md](GAME_01_FRAMEWORK_PLAN.md)).
- **2026-12-07:** 11c Part 2, the yard, built (rules v57), commit 7080fa0; its plan is in `done/`
  ([done/GAME_01_YARD_PLAN.md](GAME_01_YARD_PLAN.md)). The maximum is 3,000, after Part 0's
  measurements.
- **2026-12-07:** 11c Part 3, research and the Research Station (the first structure), built (rules
  v58), commit 629ddf3; its plan is in `done/` ([done/GAME_01_RESEARCH_PLAN.md](GAME_01_RESEARCH_PLAN.md)).
  A Tender now loads from the Mothership's store.
- **2026-12-07:** 11c Part 4, the listening buoy, built (rules v59), commit b1e5c63; its plan is in
  `done/` ([done/GAME_01_BUOY_PLAN.md](GAME_01_BUOY_PLAN.md)). **11c is complete.** Next: 11d, a
  session to play what 11a to 11c built and plan the upgrades.
- **2026-12-09:** 11d, the playtest session, closed (rules v59, unchanged); its plan and measurements
  are in `done/` ([done/GAME_01_11D_SESSION_PLAN.md](GAME_01_11D_SESSION_PLAN.md)). Phases A and
  C were played; the discussion after agreed 22 points and four more parts (11e to 11h, above), and
  the lab run moved into step 11's playtest. Next: 11e, the fixes.
- **2026-12-09:** 11e, the fixes, built (rules v60 to v62), commit 7157c22; its plan is in `done/`
  ([done/GAME_01_11E_FIXES_PLAN.md](GAME_01_11E_FIXES_PLAN.md)). The buoy hears to 1,000 and the
  starting scouts are 1 and 2; the Miner keeps clear of a heavy flow (it fell in while working, not
  when it stopped); orders refuse only the impossible and warn of the uncertain. Next: 11f, the economy
  retuned.
- **2026-12-09:** 11f, the economy retuned, built (rules v63 to v65), commit 1e1e4d5; its plan and
  measurements are in `done/` ([done/GAME_01_11F_ECONOMY_PLAN.md](GAME_01_11F_ECONOMY_PLAN.md)).
  Loads slow every ship and the Tender is built for its load; spin and rhythm are a tenth, so mining earns
  them (converting heat keeps 0.5%, at 100 a second); research rises by a flat step; lives are 600 s with
  six places. A chaotic flow now gives about 0.8 million heat over its life. Next: 11g, vision.
- **2026-12-09:** 11g, vision, built (no rules bump), commit 09189d7; its plan is in `done/`
  ([done/GAME_01_11G_VISION_PLAN.md](GAME_01_11G_VISION_PLAN.md)). Coverage and the path ahead are
  drawn off, for the selected or for everything (structures in place drift on it), and every visual aid
  is a switch in Settings › View. Next: 11h, upgrades.
- **2026-12-09:** 11h, upgrades, built (rules v66), commit c2c59a1; its plan and measurements are in
  `done/` ([done/GAME_01_11H_UPGRADES_PLAN.md](GAME_01_11H_UPGRADES_PLAN.md)). The Miner's and the
  Tender's stores, with engines to match, and the Anchor's bigger charge, two levels each at the flat step;
  a Tender now moves off straight out from a sighting. **The parts of step 11 are all built.** Next: step
  11's close, then its playtest.
- **2026-12-10:** step 11 closed (the `close-step` skill for the whole step), and this outline moved to
  `done/`. Built in eight parts and three small pieces, rules v54 to v66, 967 tests: energy and the
  store, the miner and the Tender's carrying, the framework of kinds, the yard, research and the Research
  Station, the listening buoy; then, after the 11d session, the fixes, the economy retuned, vision and
  the upgrades. The playtest after it carries 11d's lab run and the brainstorm's list of checks.
