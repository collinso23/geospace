# The force lab, round three: live edits, exact saves, spawning, truth holograms, gravity spheres

> **Status (2026-11-04):** built, no rules change (still v23). Copied to
> `design/done/GAME_01_LAB3_PLAN.md` from `~/.claude/plans/13-ack-14-fine-purrfect-gem.md`; if the two
> differ, the newer wins. Follows `GAME_01_LAB_PLAN.md` (round two). See *Progress* at the end.

## Context

The operator tried the round-two lab and reported seven behaviours. Checking them in the code
confirmed each one. Agreed on 2026-11-04:

| # | Found | Agreed fix |
|---|---|---|
| 1 | Every lab edit rebuilds the world (`reload` → `load` in `lab.ts`). That resets the tick to 1, and loses each sighting's place in its motion and its clock, every order, Anchor charges, observations and discoveries. | Edits act on the running world; only Load starts a new one. |
| 2 | The camera jumps on each edit: the game's own "new world" framing (`main.ts`) fires on every rebuild. | Nothing to change in `main.ts`; fix 1 removes it. |
| 3 | Push and Place pick with a left click. | **Keep M mode's controls** (the operator's call). Only the words change: height is "hold Shift and move the mouse" (or the wheel), not a drag. |
| 4 | No empty scenario. | Add `empty`. |
| 5 | The lab never spawns sightings: a lab sector has no `life`. | A **Sightings come and go** switch, running the game's own spawner. |
| 6 | Hidden truth never changes the 3D view: a sighting stays a blob until a pair captures it. | With Show hidden truth on, every sighting shows a live hologram from its clearest view, in a lab colour. |
| 7 | — | The gravity view becomes a **sphere** of arrows around the selected body (all bodies optional), its own pull left out by default. **The flat and upright planes go** (the operator's call). |
| 8 | The game's limit of 5 alive counts every sighting, so `sandbox` would never spawn. | In a lab world the spawner counts only the sightings it made. |
| 9 | Save as and Undo restart every spin and flow from its beginning. | Saves and Undo keep each sighting's place in its motion. |
| 11 | A truth costs about 50 ms in the worker. | Work truths out in batches and show the holograms as they arrive. |
| 13 | — | Switching spawning on **tops up** to three spawned sightings at once (staggered clocks), then one about every 2 minutes. Three already about: it brings none. So switching off and on again never adds more than the game would. Off: no new arrivals, and the ones there fade on their own clocks. |
| 14 | — | Same scenario, same spawns (the world's seed): fine for testing. |
| 15 | — | Save as keeps spawned sightings' clocks and marks them as spawned, so a reload doesn't bring three more. |

Point 10 (Remove releases ships working with the body): it leaves no chronicle line (the
operator's call).

## What does not change

- **The game:** no rules change (`RULES_VERSION` stays 23), and `tests/golden.json` is
  untouched. Every new world rule below applies only when `sector.lab` is set, which only the dev
  server's lab makes. The golden hash proves the game's path is unchanged.
- **Hidden truth stays lab-only.** It travels in lab messages, and in the snapshots of a lab world
  only while the toggle is on. The agent API leaves out a lab-truth shadow, so an agent driving
  the lab never mistakes it for an earned one (pillar 5).
- **No invented physics.** Edits set starting states. The spawner is the game's own. The sphere
  shows real pulls, and tides are a real effect.

## Build order

Each part is its own commit, through the pre-commit hook, never pushed. Each part's edits land in
one write (the scratch `replace.mjs`), so the operator's tab reloads once. `lab/README.md` is kept
in step in the same commit.

### 1. Edits act on the running world (fixes 1, 2, 10)

**World, a lab section** (`src/sim/world.ts`). Public methods, each documented "lab only: changes
the world outside the command log, so such a world is never saved":
- `labAddSighting(def)`: builds it with `runtime()` (it lasts unless the def gives a life) and
  finds it at once, as a lab sector finds everything.
- `labAddShip(ship)`: built as the constructor builds ships (with charge for an Anchor or Tender).
- `labRemove(id)`:
  - **a sighting:** taken out of `anomalies` and out of the logbook (a new
    `Logbook.remove(anomalyId)`, which drops an entry left empty), and every ship working it is
    released;
  - **a ship:** taken out of `units`, and every ship tied to it is released: one following it, a
    pair partner (`partnerId`), and a Tender's narrow beam on it (`beam.targetId`).
  - No chronicle line.
- `labSetVelocity(id, vel)`; `labResize(id, size, radius)`, which replaces `an.def` with the new
  size and radius (the weight follows on the next tick, as it always does).
- `labClear()`: removes every sighting and ship; the clock keeps running.

**Messages** (`src/shared/lab.ts`, `src/sim/labView.ts`):
- `LabOp { type: 'edit'; edit: LabEdit }`, where `LabEdit` is `addSighting | addShip | remove |
  velocity | resize | clear`. The host applies it and sends a snapshot, so the edit shows even
  while paused.

**The world as it stands comes from the host** (replacing `now()` in `lab.ts`):
- `LabOp { type: 'scenario'; purpose: 'undo' | 'save' }` is answered with
  `{ kind: 'labScenario', purpose, scenario }`, built by a new pure `scenarioFromWorld(world)`
  (`src/sim/scenario.ts`).
- Ops run in order, so an Undo snapshot asked for just before an edit is the world before it.
- The client adds only the name and note.

**The lab** (`lab.ts`):
- Place, Push, Stop, Weight, Orbit, Remove, Scatter and Clear send edits.
- `reload` remains only for Undo.
- Edit code that builds ids, sizes and velocities reads the latest `labState` (bodies gain the
  fields it needs; see part 2).

**Undo:**
- It rebuilds from the kept scenario, with the tick it had (`Scenario.tick`, part 2).
- It puts the camera back where it was: the lab saves the rig's target, distance, yaw and pitch,
  and restores them on the resync after the game's own framing has run.
- The game's framing in `main.ts` is left as it is (agreed).

**Tests** (`tests/labEdits.test.ts`):
- an edit keeps the tick, the observations, orders and charges;
- removing a sighting releases the ships working it, and removing a ship releases its follower,
  partner and beam;
- resize scales the weight by the factor;
- an added sighting is found at once;
- clear keeps the clock running.

### 2. Saves and Undo resume exactly (fix 9, part of 15)

`scenarioFromWorld` writes everything a new world needs to carry on where this one is:
- **Each sighting's place in its motion:** `phase` = its starting phase + the seconds since it was
  made. Models advance one 0.1 s step per tick until faded, and `createModel` replays `phase` in
  0.1 s steps, so a rebuilt model is identical. `AnomalyRuntime` gains `born` (the tick it was
  made): not logged, so the golden hash is unaffected.
- **Its clock:** `life` (seconds left) and a new `lifeMax`, so the clock ring still reads right;
  plus `spawned: true` for the spawner's sightings (part 5).
- **The world's seed:** written explicitly, so Save as under a new name keeps every sighting's
  orientation and sensor mapping (today the seed defaults to `lab-<name>`, so a new name changed
  them).
- **The tick:** a new `Scenario.tick` becomes `SectorDef.startTick` (lab only); the constructor
  starts there.
- **Positions and velocities:** at full precision for Undo; Save as rounds them to 6 places for
  a readable file.

Ships keep their place and motion; orders and charges are not kept (stated in the guide).

**Tests:**
- a ship-free world run 300 ticks, rebuilt from `scenarioFromWorld`, matches the original tick for
  tick for 300 more: every sighting's position, velocity, weight and model state;
- a saved spawned sighting keeps its clock;
- Save as under a new name keeps orientations.

### 3. An empty scenario (fix 4)

- `lab/scenarios/empty.json`: the sector's own laws (G 1, mass scale 0.15), radius 1,400, no ships
  and no anomalies. It runs as a test like the rest.
- The lab still opens on `sandbox`.

### 4. Lab aiming, in plain words (fix 3)

Controls unchanged: M mode's set.
- **Hint line:** "hold {Shift} and move the mouse for height · the wheel raises or lowers the
  spot · Z matches the selected anomaly · left-click to place (or push) · right-click cancels".
- **The game's own M-mode hint and help row** get the same "hold Shift and move the mouse" words,
  in place of "Shift-drag", which read as a button drag.
- `lab/README.md` and `README.md` follow.

### 5. Sightings come and go: the spawning switch (fixes 5, 8, 13, 14, 15)

**World** (lab sectors only; the game's path is unchanged):
- `labSetSpawning(on)`:
  - **on:** sets the sector's `life` to the game's own (`SECTOR_01`'s life: 3–5 alive, a new one
    about every 120 s, about 480 s each, arriving at 0.5–1 u/s, 500 clear of ships, 420 clear of
    other sightings) and starts its `SightingSource` (once per world, so it carries on where it
    left off). It **tops up** to the game's starting three: as many arrive at once as there are
    spawned sightings short of three, with staggered clocks, and then the schedule runs.
    Switching off and on again brings none while three are still alive.
  - **off:** clears `life`. Nothing new arrives, and the spawned ones fade on their own clocks.
- **Counting:** in a lab world the 3–5 counts only sightings marked `spawned` (set in `spawn()`).
  Placement still keeps clear of every sighting and every ship. With no ships, anywhere in the
  ball qualifies.
- **Scenario fields:**
  - `spawning?: boolean` starts a scenario with it on;
  - `spawnedSoFar?: number` lets a reload continue the spawner's sequence: the source is advanced
    that far, so no ids repeat and the same objects come next;
  - saved `spawned` sightings count toward the 3–5, so a reload brings only as many as are
    missing.

**The lab:**
- a **Sightings come and go** checkbox, sending `LabOp { type: 'edit', edit: { kind:
  'spawning', on } }`;
- **Save as** keeps the setting, along with the clocks and marks from part 2.

**Tests** (`tests/labSpawning.test.ts`):
- on with `sandbox`: 3 at once, then more, up to 5 spawned, on top of the 9 hand-placed;
- off and on again while three are alive: none new; with one left: two new;
- no ships: spawns land anywhere in the ball, all at least 420 apart;
- off: none new, and the spawned ones still fade;
- same scenario, same spawns;
- save and reload: no new three, no repeated ids, the sequence carries on.

### 6. Truth holograms (fixes 6, 11)

**World** (lab only):
- `labTruthViews: Map<anomalyId, ViewAngles> | null`, set on by a new
  `LabOp { type: 'truthShadows', on }` and cleared when it is turned off.
- A truth worked out while it is on stores its clearest view.

**Snapshot** (`src/sim/visibility.ts`):
- For a sighting with no earned shadow (no live pair feed and no capture) and a stored truth view,
  `projection` is cast live from that view (`castSeen`), with a new
  `AnomalyView.labTruth: true`.
- An earned shadow always wins.

**Showing it:**
- **Render** (`src/client/render/anomalies.ts`): a lab-truth hologram is drawn in the lab colour
  (the panel's orange, `#e58a5a`).
- **Agent API** (`agentApi.ts`): leaves a lab-truth projection out of `shadow`.

**Batching** (`lab.ts`):
- While the toggle is on, each `labState` (4 a second) asks the truth of up to two sightings that
  don't have one yet. Holograms appear as their truths arrive.
- New spawns are picked up the same way.
- A new world (Load or Undo) sends `truthShadows` again and asks again.

**Tests** (extend `tests/labTruth.test.ts`):
- with truth shadows on, the snapshot carries a projection from the truth view for an uncaptured
  sighting, and a captured one keeps its own;
- turning it off removes them;
- the world still runs tick for tick as without.

### 7. Gravity spheres (fix 7)

**Messages** (`src/shared/lab.ts`):
- The field request becomes `sphere { around: string[], scale, n, own, tides }`. The flat and
  upright planes are removed, along with their `axes` (the operator's call).
- `LabState.field` carries explicit `points` and `vectors`. Each sphere scales to its strongest
  arrow, and the readout gives that value.

**Sim** (`labView.ts`):
- About 160 points spread evenly on each sphere (a Fibonacci spiral), at `scale` × the body's
  radius (default 3×, at least 30 units).
- **The arrows:**
  - **default:** the pull of everything except the body itself;
  - **own:** includes its own pull;
  - **tides:** the pull of everything else minus that pull at the body's centre, which shows the
    stretch along the line to a heavy neighbour and the squeeze across it. Flagged as an
    addition: without it, a far neighbour's pull looks nearly the same all round the sphere, and
    the tide doesn't show.

**Lab panel:**
- **Gravity view:** the sphere, with a size control, **its own pull**, **tides**, and **round
  every body** (default: the selected one only). `FieldView` draws arrows at the given points.
- **Orbit the heaviest** keeps its own plane choice (flat / upright facing the camera), now
  labelled **Orbit plane**, since it no longer shares a control with the field.
- **The tour's "Gravity has no down" stop** shows the sphere round the heavy 24-cell instead of
  the upright plane (`tour.ts`).

**Tests:**
- a lone body's sphere with **own** on points straight in, all the same length;
- with a neighbour and **tides** on, the arrows point outward along the line to it and inward
  across it;
- the points are evenly spread.

### 8. Records

- `design/GAME_01_BRAINSTORM.md`: the pin, the to-do and a short decisions section.
- The plan pair `design/done/GAME_01_LAB3_PLAN.md` ↔ this file, with a progress note.
- `game-01-status.md` in memory.

## Files

| Area | Files |
|---|---|
| World (lab section, spawner counting, `born`, `startTick`, truth views) | `src/sim/world.ts`, `src/sim/logbook.ts` (`remove`) |
| Lab contract | `src/shared/lab.ts` (edits, scenario request, spawning, truth shadows, field shapes, new Scenario fields), `src/shared/protocol.ts` (`labScenario`, `AnomalyView.labTruth`) |
| Lab host side | `src/sim/labView.ts`, `src/sim/scenario.ts` (`scenarioFromWorld`, new fields), `src/sim/labTruth.ts` (stores the view) |
| Snapshot and render | `src/sim/visibility.ts`, `src/client/render/anomalies.ts`, `src/client/agentApi.ts` |
| Lab client | `src/client/lab/lab.ts`, `src/client/lab/fieldView.ts`, `src/client/ui/hud.ts` (hint words) |
| Scenarios and tests | `lab/scenarios/empty.json`; new `tests/labEdits.test.ts`, `tests/labSpawning.test.ts`; `tests/labTruth.test.ts`, `tests/scenarios.test.ts` |
| Docs | `lab/README.md`, `README.md`, `docs/PROTOCOL.md` (lab section) |

**Reused, not rewritten:**
- the world's `runtime()`, `spawn()`, `spawnDue()` and `fade`-style release of ships;
- `SightingSource`, `spawnPlan` and `pointInBall` (`lifecycle.ts`), and `SECTOR_01`'s `life`;
- `castSeen` and `sightingBasis` (`projection.ts`);
- `labTruth`;
- `accelAt` (`physics.ts`);
- the lab's `aimPoint` (M mode) and panel helpers;
- the rig's `set()` (`camera.ts`).

## Verification

- **After each part:** `npm run check`, with the golden entries unchanged, plus the part's own
  tests.
- **In the browser**, through the `verify-in-browser` skill, only on `game-test` (5174) at
  `http://test.localhost:5174/?lab`, never in the operator's tab.
  1. Run `sandbox` to tick 300 with an Anchor holding; Place, Push, Weight and Remove something.
     The tick keeps counting, the Anchor keeps holding, the camera stays put.
  2. Undo: the world goes back, the tick goes back with it, and the camera stays.
  3. Save as, then Load: every spin and flow carries on as it was.
  4. `empty` loads with nothing in it.
  5. The lab aim hint reads right, and Shift + mouse movement sets height.
  6. Spawning on in `empty`: three arrive, then one about every 2 min (at 32×). Off: none new.
     Off and straight back on: none new.
  7. Show hidden truth with a scatter of 20: holograms appear in batches, in lab orange; a
     captured one stays cyan.
  8. A sphere round the selected body; tides beside a heavy neighbour; round every body.
  9. A screenshot of the sphere and the holograms for the operator.
  - Test tabs are closed afterwards.

## Progress (2026-11-04)

All seven parts built, each through the pre-commit hook (314 tests, golden hash unchanged), and
checked in the browser on `game-test`. Nothing pushed.

| Part | Commit |
|---|---|
| 1. Edits act on the running world | 984f64e |
| 2. Saves and Undo resume exactly (and new ids skip gone sightings) | 7bd257c |
| 3. The `empty` scenario | 9afbdd5 |
| 4. Aiming in plain words | c7b2e18 |
| 5. Sightings come and go | a72ba41 |
| 6. Truth holograms (and a paused view shows the newest state) | d9c4e98 |
| 7. Gravity spheres | 74dd112 |

**Found along the way:**
- **New ids hit gone sightings.** Scatter could pick the id of a sighting that had left the
  sector (the world keeps those), and the host rightly refused it. New ids now skip them.
- **A paused view lagged.** While paused, the client's render clock stopped up to two ticks
  behind the newest snapshot, so edits and holograms made while paused didn't show until time
  ran. Paused, the view now shows the newest state. This was older than this round, and also
  touched logbook links made while paused.
- **Spawning while paused.** Switching spawning on finds the new sightings at once, as Place does.
- **The dev server's file watcher missed three of six files** written at once (part 1), so the
  worker ran old code. Touching them fixed it. Check the server log after a multi-file write.
- **Exactness:** a world rebuilt from `scenarioFromWorld` matches the original tick for tick
  (sightings' positions, velocities, weights and model states). A sighting that has left the
  sector isn't saved.

**Not checked in the browser:** a captured (earned) shadow staying cyan beside lab holograms.
It is covered by a test.

## Follow-ups (2026-11-05)

The operator's questions after trying the round-three lab, checked in the code and on
`game-test`, then built on their go-ahead (no rules change, 318 tests):

| Question | Found | Built | Commit |
|---|---|---|---|
| The Orbit plane dropdown does nothing | It worked, but only when Orbit was pressed; "upright, facing the camera" was wrong (an orbit's plane holds the line between the two bodies, so the camera only chose which way round); a ship given an orbit braked to rest under its engines. | **Orbit flat** (sets off sideways: the most level orbit through the line) and **Orbit upright** (sets off upward: the vertical one), neither using the camera; anomalies only, with a note for ships. `circularOrbit` in `orbit.ts`, tested. | a620b2d |
| Several gravity spheres | One (the selected body) or all. | A **Sphere** tick per row in the Bodies panel, kept besides the selected body; **same scale** puts them on one scale; 80 arrows each past four spheres. | c3a02a7 |
| Describe each option | Every control had a tip, but a checkbox's words and the row names had none. | A checkbox and its words are one control (hover shows the tip, a click ticks it); every row's name has a tip; words beside number boxes carry their control's. | ab713af |
