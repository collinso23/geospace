# Step 11, the small pieces: one place per system, seeds, and ships still on their way (rules v54)

> **Status (2026-12-07): built and closed** (rules v54). Approved by the operator the day it was
> drafted (Part 3 changed by them before approval); this is the only copy. What was built: the
> history's entry for step 11's small pieces; choices made while building: the brainstorm's
> *Decided while building the small pieces*.
> Background:
> - step 11's outline ([GAME_01_STEP_11_PLAN.md](../GAME_01_STEP_11_PLAN.md), *Before 11a*);
> - the brainstorm's *Building and the economy, step 11*, points 7, 22 and 25;
> - *Step 10 playtest* › *Answered*, point 2.

## Context

Three decided pieces come before step 11's energy part, each small and each its own part and
commit:
1. **A system takes one of a sector's five places** (point 7). Today every sighting counts toward
   the five, so a fed core holding three companions leaves room for only one new arrival. A system
   should count once.
2. **Seeds** (points 22, 25). Today every new game is the same world (the sector's fixed seed,
   `'geometrica-p2'`). From now on, a new game gets a hidden fresh seed, or a custom one the player
   types, which is shown and stated as such.
3. **Ships still on their way to dock say so when a ride is ordered** (*Step 10 playtest* ›
   *Answered*, 2, changed by the operator on 2026-12-07). Today a ride leaves such a ship behind
   without a word. Instead of a line when the pair sets off, the moment the ride order is carried
   out, each ship still on its way tells the player it is on its way and not yet docked.

**Only Part 1 changes what happens in a world,** so only it bumps the rules (53 to 54). Parts 2
and 3 leave every world exactly as it was for a given seed, and the golden hash doesn't move.

---

## Part 1. A system takes one place (rules v54)

**The rule:** a spawner counts **places**. A place is a live sighting of its own layer that is no
one's companion. A core and everything it holds in a true orbit count once, wild systems included.
The five places stay, and so do the three at the least.

**How:**
- `world.ts` `ageSightings` already works out `held` (`companionsOf`, `src/sim/orbits.ts`) just
  before it calls `spawnDue` for both spawners. Pass the set of companion ids into `spawnDue`.
- `spawnDue` (`world.ts`, near line 2025) leaves those ids out of its count of the living.
- When `held` is null (no refill rule, or no clock running), the count is as before.
- A companion's own companion is skipped too, so a chain counts with its root.
- Weights below zero are never companions, so `arrivesNegative`'s "at most two" is unchanged.
- **Both layers alike** (the outline's question). Nullspace's spawner counts its own systems the
  same way: one rule, and `companionsOf` already keeps the layers apart.
- **The lab:** a lab world still counts only what its spawner made (`a.spawned`), with this rule on
  top.
- **Words:**
  - `SectorLife.minAlive` and `maxAlive` (`src/sim/lifecycle.ts`) say they count places;
  - the lab's "fewest alive" and "most alive" tooltips (`src/sim/labSpawn.ts`) add "a system held
    in orbit counts once".

**Rules:** `RULES_VERSION` 53 to 54, and the golden entry last.

**Tests** (in `tests/refill.test.ts`, reusing its held core):
- a core holding three companions in true orbit, with the most at 5: arrivals keep coming until
  five places, so up to eight sightings live;
- the same sightings not in orbit stop at five;
- Nullspace counts the same way;
- a lab world counts only its spawner's own (`tests/labSpawning.test.ts`).

**Measure and report** (a throwaway script): arrivals per hour in a normal world before and after,
and how often a system holds two or more companions, so the operator knows how much it changes.

**Docs:**
- README, line 34: "three to five at a time" becomes "three to five places at a time; a system held
  in orbit takes one";
- lab/README's spawner lines;
- the brainstorm: point 7 marked built.

---

## Part 2. Seeds: hidden and fresh, or custom and shown (no rules bump)

**The protocol** (`src/shared/protocol.ts`):
- `{ kind: 'newGame'; seed?: string }`;
- the welcome gains `customSeed?: string`, present only for a custom seed;
- `SaveFile` gains `customSeed?: true`.

**The host** (`src/server/host.ts`):
- The constructor gains `freshSeed: () => string`. Its default is the sector's own seed, so tests,
  headless runs and scenarios stay fixed. `src/server/worker.ts` passes one made from
  `crypto.getRandomValues`, for example `geometrica-` and 16 hex digits.
- The opening world (a `hello` with no autosave) uses a fresh seed, and so does `newGame` with no
  seed.
- `newGame` with a seed (trimmed, not empty, at most 64 characters) uses it, marked custom.
- **`newGame` now sends a welcome before its resync.** Galaxy 02's place comes from the seed, and
  the welcome lists every galaxy and where it lies. Today the seed never changed, so it didn't have
  to.
- The seed stays out of the sim: `universeFor(sector, seed)` (`src/sim/session.ts`) already derives
  galaxy 02's seed from it (`Universe.of`, `src/sim/universe.ts`).

**The mark:**
- `Universe` carries `customSeed`, through `Universe.of`'s options and `universeFor`.
- Snapshot saves (`src/sim/saves.ts`) and save files (`toSave`, `replayUniverse`) carry it, so a
  custom world stays marked across loads. Saves without it load as not custom.
- This matters once discoveries are shared (step 12).

**Keeping a fresh seed hidden (pillar 5):**
- The welcome, snapshots and resyncs never carry it.
- The one way it reaches the page is a save file (`requestSave`). That happens through the World
  window's *Download save file*, and through the dev server's resume, which asks for one every 2 s
  (`src/client/main.ts`; dev only).
- *Download save file*'s tooltip, and the World window's line about save files, say so: "the file
  holds this world's seed, so whoever opens it can work out what is hidden". Any file that can
  replay a world must hold its secrets, its seed or a snapshot. Agents' saves are snapshots, kept by
  the server and never sent.

**The HUD** (`src/client/ui/hud.ts` `openWorld`):
- a "Seed (optional)" field beside *New game*, with a tooltip: left blank, a fresh hidden seed;
- the window says "Custom seed: …" when the world has one;
- *New game*'s two-click confirm is unchanged.

**Agents** (`src/client/agentApi.ts`): `newGame(seed?)`; `getView()` gains `customSeed` when the
world has one (from the welcome the store keeps); the help says both.

**Tests:**
- a host with a stubbed `freshSeed`: two new games give different seeds and galaxy positions, and
  no message carries the seed;
- a custom seed: the welcome carries it, and the same seed gives the same world (galaxies' places,
  first sightings);
- a snapshot save and load keeps the mark; an old save loads unmarked;
- `tests/opening.test.ts`, the golden and the scenarios stay on fixed seeds, unchanged.

**Docs:**
- README: new games and seeds;
- PROTOCOL: `newGame`, the welcome, save files;
- the agent help.

---

## Part 3. Ships on their way to dock say so when a ride is ordered (no rules bump)

- **Who:** a helper in `world.ts` lists the ships whose order is `dock` to this Mothership and that
  aren't docked yet.
- **When the ride order is carried out** (`world.ts` `apply`, `case 'ride'`, near line 999), each
  such ship tells the player, as a chronicle line naming it: "Witness Frame 1: still on its way to
  dock in Mothership 1, not yet aboard." With several, it is one line naming them all (the `names()`
  helper). Nothing goes into `this.log`, so the log hash doesn't move.
- **At once, for agents:** the accepted note (`Universe.submit`, `src/sim/universe.ts`, for
  crossing and in-galaxy rides alike) carries the same words. An agent gets them in `order()`'s
  result without waiting for a tick, and the HUD shows the note as it shows notes today.
- **No line when the pair sets off:** the operator's change replaces it.
- **What happens is unchanged** (finding 3, "fine as it is"): no ship is stopped or waited for.
- **Tests** (`tests/ride.test.ts`):
  - a ship ordered to dock, then a ride before it docks: the note and the chronicle line name it;
  - a ship already docked, or with no dock order, isn't named;
  - the golden hash is unchanged.
- **Docs and records:**
  - PROTOCOL's line on the ride's note;
  - the Mothership's Ships page (`src/client/ui/shipGuide.ts`);
  - the brainstorm's *Step 10 playtest* › *Answered*, point 2, gets "**Changed 2026-12-07:** said
    when the ride is ordered, by each ship still on its way".

---

## Order, commits and records

- Parts 1, 2 and 3, in that order, each its own commit when the operator asks.
- At the close, the `close-step` skill for "the small pieces":
  - a history entry;
  - this plan to `design/done/`;
  - the status rewritten;
  - step 11's outline gets a progress note;
  - choices made while building go in the brainstorm.

## Critical files

| Part | Files |
|---|---|
| 1 | `src/sim/world.ts` (`ageSightings`, `spawnDue`), `src/sim/lifecycle.ts`, `src/sim/labSpawn.ts`, `src/shared/version.ts`, `tests/golden.json`, `tests/refill.test.ts` |
| 2 | `src/shared/protocol.ts`, `src/server/host.ts`, `src/server/worker.ts`, `src/sim/universe.ts`, `src/sim/session.ts`, `src/sim/saves.ts`, `src/client/ui/hud.ts`, `src/client/agentApi.ts`, `src/client/store.ts` |
| 3 | `src/sim/world.ts` (the ride), `src/sim/universe.ts` (`submit`), `tests/ride.test.ts` |

## Verification

- **After each part:** `npm run check`.
- **Part 1:**
  - the tests above;
  - the arrival count, before and after, from the throwaway script, reported to the operator;
  - no browser check (a sim-only change; the `verify-in-browser` skill says tests and probes are
    the better check).
- **Part 2, a browser check on `game-test`** (5174), with the test tab in front and closed at the
  end:
  - the World window: *New game* with the field blank shows no seed;
  - with "test-seed", it shows "Custom seed: test-seed", and the galaxies' places change from the
    blank game's;
  - `geometrica.newGame('x')`, then `getView().customSeed`;
  - the console has no errors;
  - a screenshot of the World window as proof.
- **Part 3:** the tests, then on `game-test`, through `window.geometrica`: order a ship to dock,
  order the ride at once, and read the note and the chronicle line as the order is carried out.

## Progress

- **2026-12-07:** all three parts built and checked the day the plan was approved; committed
  together as c3a2b80. 859 tests pass, and the golden guard is ok (v54's entry `0df555b7`).
  - **Part 1 measured** (four worlds of four hours, no player): arrivals 33 an hour before, 36
    after; on average 4.4 sightings alive before, 4.9 after; at most 5 before, 8 or 9 after. A
    system breaking up may take more than five places for a while, with no arrival then, so the
    tests check that no arrival comes while the places are full. The lab's Nullspace tests were
    changed to check the same.
  - **Part 2** checked on `game-test`: a fresh seed each new game (galaxy 02 elsewhere each time),
    "Custom seed: my-world" in the World window after typing it, `newGame('test-seed')` twice the
    same world, a seed of 65 characters refused. No console errors.
  - **Part 3:** the browser check found that a dock order given in the same tick as the ride was
    missed by the note (both are carried out on the next tick). Fixed: queued dock orders count.
    Checked in the lab's `ride` scenario: "Gravimeter: still on its way to dock in Mothership, not
    yet aboard." in the note and the chronicle.
  - The parts share files (`world.ts`, `universe.ts`, README), and the hook checks whole files,
    so they go in one commit rather than three.
