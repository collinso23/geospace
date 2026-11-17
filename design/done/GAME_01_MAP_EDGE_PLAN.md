# Build order step 5: the map edge (rules v31)

> **Status (2026-11-13):** built, rules v31 (see *Progress*). Saved as `~/.claude/plans/step5-map-edge.md` and copied to
> `design/done/GAME_01_MAP_EDGE_PLAN.md` (if the two differ, the newer wins). It refines the build order guide's *Step 5*
> (`design/GAME_01_BUILD_ORDER_PLAN.md`) against measurements. Step 4's plan stays in
> `~/.claude/plans/step4-shrinking-maps.md`.

## Context

**Today:** a sighting that coasts past 1,400 from the centre (the sector's radius, where sightings
spawn) is simply gone: `world.ts:676` fades it as "left". Ships can fly anywhere within 5,000 on
each axis (`BOUNDS`, `world.ts:153`).

**The aim:** a soft wall at the map's edge turns everything back, in place of losing what leaves.
It bounds the world (the later chunked world needs a root anyway), and the parallel layer's pushes
(step 9) need it.

**Agreed with the operator (2026-11-11 and 12):**
1. **A spring wall.** Energy is kept; stopping things at the edge would pile them up there.
2. **The bounce comes from the object:** heavier things sink deeper and take longer to turn round
   (contact time π√(m/k)).
3. **A sphere now, growable later:** its radius is a world setting.
4. **Ships are warned and told when they bounce** (pillar 2).

**The guide's proposal, kept:** the edge at **3,500** (2.5 × the spawn radius), beyond the
landmarks (1.7–2.3 × 1,400). Sightings still spawn within 1,400.

## What measuring showed (2026-11-13, throwaway runs)

1. **What things weigh under the game's laws** (12 worlds' draws):
   - clouds 13–38;
   - shapes and tori 39–125 (the loop up to 264);
   - chaotic flows mostly 6,000–26,000.
2. **Who reaches the edge** (12 worlds × 15 minutes, 122 sightings):
   - **today,** 16 coast past 1,400 and are lost;
   - **at 3,500,** 5 (4%) would get there before their clocks end. Two are heavy rings, flung at 9
     and 27 units a second by each other.
3. **A plain spring at the 0.1 s step loses energy** at the point where the wall starts (its push
   jumps from no stiffness to full stiffness):
   - about 0.1% a bounce for the lightest cloud, 0.015% for a shape, 2% for a mass-1 ship.
   - **A wall that stiffens over its first 10 units** keeps every sighting within 0.01% (most
     within 0.0001%) at 1–30 units a second. Deep bounces still follow the formulas.
4. **The bounce, at stiffness 9** (the guide's value, from the lightest ship):

   | Body | Weight | Time in the wall (a deep bounce) | Depth at 1 u/s | Depth at 30 u/s |
   |---|---|---|---|---|
   | a cloud | 27 | 5.5 s | 5 | 57 |
   | a shape | 60 | 8 s | 6 | 82 |
   | the Anchor | 250 | 17 s | 9 | 163 |
   | a heavy ring | 13,000 | 2 minutes | 43 | 1,145 |

   A heavy ring flung at 9 units a second sinks about 350 past the edge.
5. **A ship whose station lies past the edge would bob against it forever.** Its engines push out,
   the wall pushes in, nothing damps it, and the order never arrives. So stations past the edge need
   a rule (below).

**Changed from the guide:**
- **The wall stiffens over its first 10 units** (point 3), so the energy test holds for every
  sighting, not only the heavy ones.
- **A floor for very light bodies:** anything lighter than 1 meets the wall as if it weighed 1, so
  no bounce is quicker than a tick can follow. Every ship and sighting in the game weighs more; only
  the lab's extreme mass scales and the weightless test fixtures reach it. It is a limit of the
  0.1 s step, not a physics premise.
- **Rules for ships near the edge** (Part 1, *Ships*), beyond refusing moves past it.

## Build

### Part 1. The wall, in the lab (no rules change)

The game keeps no edge (Infinity) until Part 2, so nothing in it changes and the golden v30 holds.

**Physics** (`src/sim/physics.ts`):
- **The wall,** with `WALL = { stiffness: 9, onset: 10, lightest: 1 }`. With d = r − R, the depth
  past the edge:
  - **its push:** none inside; k·d²/(2w) over the first w units; k·(d − w/2) beyond;
  - **its energy:** k·d³/(6w) over the first w units, then (k/2)(d − w/2)² + k·w²/24, so energy
    adds up;
  - **`wallPush(pos, mass, edge)`** gives the acceleration, toward the centre: the push over
    max(mass, 1);
  - **`wallEnergy(pos, edge)`** gives the energy, for the tests and the lab.
- **`stepFree(bodies, sources, laws, dt, edge = Infinity)`** adds the wall to both kicks.
- **The header** ("a sector's edge is the sector's own rule") now describes the wall.

**The world** (`src/sim/world.ts`):
- **`SectorDef.edge`** (optional) and **`World.edge`**. A lab world without one gets 2.5 × its
  radius; a game world gets Infinity until Part 2.
- **`moveSightings`** passes the edge to `stepFree`. Lab worlds skip the "left" fade (the game
  keeps it until Part 2).
- **Everything else that adds up pulls** counts the wall too:
  - each ship's `g` in `updateUnit`, and the pull ahead (`there`);
  - the Gravimeter's disturbance check in `weighStep`;
  - the Anchor's tractor, which answers the pulls on its sighting (`tractor`).
- **An event, `edge_bounce`,** when a found sighting or a ship enters the wall, once per contact:
  "α reached the edge of the sector and is turning back." An unfound sighting says nothing
  (pillar 5). A world picked up again starts with what is already in the wall, so loading says
  nothing.

**Ships near the edge** (only where the edge is finite):
1. **Move:** a target past the edge is refused ("that point is past the sector's edge, 3,500 from
   the centre"). Formation slots are pulled in to stay inside it, in `formationSlots` (a new
   `FormationInput.edge`), so the HUD's move preview shows the same.
2. **Follow:** the follower's place is pulled inside each tick.
3. **The Anchor:** its hovering place is pulled inside. It pulls from wherever it hovers, and nothing
   is measured from there.
4. **Work at a station** (scan, probe, a weighing on its way, a pair's view): if a station is past
   the edge, the work stops with an honest line: "Flow Probe: stopped work beside α: it is too near
   the edge, and the station is past it." Readings already taken stay.
5. **A ship with no orders past the edge** heads back to just inside it. Holding position there, a
   heavy Anchor's engines would keep it up to 200 units deep.
6. **A weighing in free fall near the edge:** the wall's push counts against the sighting's own
   pull. A reading it disturbed is weak and says why: "the edge pushed on it too (x% of this one's
   pull): weigh it farther from the edge".

**The lab:**
- **`Scenario.edge`** (default 2.5 × `radius`). `radius` now means where the spawner and Scatter
  place things.
- **A new `LabEdit {kind: 'edge', radius}`,** and `LabState.edge`.
- **An Edge slider in the Laws section,** 200–20,000 on a log scale. Its tip: bodies already past a
  new edge are pushed back hard. The section's summary line gains the edge.
- **Save as and Undo keep the edge** (`scenarioFromWorld`).
- **The Bodies readout's pull includes the wall's push,** and the free-fall paths bounce.
- **The map draws the edge:** `SectorLayout.edge` (optional). The overlay's boundary sphere
  (`overlays.ts:94`) sits at the edge when there is one, and at the radius otherwise.
- **The tour:** "Coasting out" becomes "The edge".

**The scenario** `lab/scenarios/edge-bounce.json` replaces `escape.json`:
- **The world:** gravity off, so only the wall acts. Radius 200, edge 500.
- **The bodies:** a light 5-cell and a heavy tesseract (size 120, weighing about 7,700), thrown
  outward at 10 units a second from 100 units in.
- **The expectations:** both `returns` to where they began, the light one after about 90 s, the
  heavy one after about 3 minutes.
- **The `left` expectation type goes.**

**Tests:**
- **The push:** none inside, toward the centre past the edge, smooth at both joins.
- **Energy through a bounce** (`stepFree`) within 1e-4, for weights from a cloud's (13) to a heavy
  flow's (20,000), at 1, 5 and 30 units a second.
- **Heavier sinks deeper and stays longer.** For a deep bounce, the time in the wall is π√(m/k)
  and the depth v·√(m/k) + w/2, each within 5%.
- **A weightless body** bounces as the floor says, and nothing becomes infinite.
- **In a lab world:**
  - a sighting thrown outward turns back and is never lost;
  - `edge_bounce` comes once per contact for a found one, and never for an unfound one.
- **Each ship rule above,** one test each.
- **Save as and Undo keep the edge** (`tests/labSaves.test.ts`), and the edit applies.
- **The `edge-bounce` scenario** (`tests/scenarios.test.ts`).
- **`tests/labSpawning.test.ts`:** hand-placed sightings are never lost.
- **The golden v30** is unchanged.

**Commit:** "Lab: a soft wall at the sector's edge, each body's bounce from its weight".

### Part 2. The edge in the game (rules v31)

**Switching it on:**
- **`SECTOR_01.edge = 3500`.** `generateSector` passes `edge` through (`SectorSpec.edge`).
- **Every sector without one gets 2.5 × its radius,** so the test fixtures' edge is 3,500.
- **`BOUNDS` goes;** the edge refuses moves.
- **The "left" rule goes:**
  - the fade in `moveSightings` and `fade()`'s `why`;
  - the `anomaly_left` event;
  - `fadedSightings.why` and the field guide's `faded.why`.
- **The host's welcome** sends `layout.edge`.

**Wording:**
- **The Lens:** `companionLines.ts`'s `left` becomes `edge`, said on a found sighting's first
  bounce: "α has reached the edge of the sector. Nothing slows it out here, but the edge turns
  everything back: the heavier it is, the deeper it sinks first."
- **The field guide:** the Forces note "Nothing slows" (`coast-1`) becomes "The edge" (`edge-1`),
  unlocked by a found sighting's first bounce and citing its readings. It gives no number.
- **The agent help** (`agentApi.ts:75`).
- **The Ships page** (`ui/shipGuide.ts`): every ship turns back at the edge; orders past it are
  refused.
- **The client:** the edge sphere replaces the 1,400 one on the map, and the HUD's move preview
  passes the edge to `formationSlots`.

**The sweep** (`scripts/sweep.ts`, `sweepReport.ts`):
- "left the sector" and "clock left when they went" become "reached the edge" and "deepest past it";
- `lab/sweeps/gravity.*` regenerated.

**A long-run check** (throwaway, not kept):
- **The question:** does a sealed sector settle, with heavy bodies sinking to the middle and light
  ones flung to the edge (the guide's concern)?
- **The run:** 20 scattered objects in the lab, spawning off, gravity on, two hours of world time.
  It records the mean distance from the centre of the light half and the heavy half, and how many
  sit within 200 of the edge.
- **In the game,** sightings last about 8 minutes, so it can only show in the lab. The finding goes
  in the Progress note.

**`RULES_VERSION` 31,** then the golden entry once everything else passes.

**Tests:**
- **The game world:**
  - "One that coasts out of the sector is gone" becomes "one that reaches the edge turns back and
    stays", with its event;
  - a move past 3,500 is refused.
- **The field guide's** `edge-1` unlocks from a bounce.
- **No `anomaly_left`** is left in the protocol or the help.
- **The golden v31.**

**Docs:**
- **`README.md`:** the edge, in place of coasting out.
- **`docs/PROTOCOL.md`:**
  - `edge_bounce` replaces `anomaly_left`;
  - `layout.edge`;
  - the move refusal.
- **`docs/INSTRUMENTS.md`:** the Forces page note.
- **`lab/README.md`:**
  - the wall and its numbers;
  - the Edge slider;
  - `edge-bounce` in place of `escape`;
  - the sweep's new columns.

**Commit:** "The sector's edge turns things back instead of losing them (rules v31)".

### Records
- **The brainstorm:**
  - its pin;
  - to-do 21 (step 5 done);
  - the findings.

  The calm triad flows stay the operator's open call.
- **This plan's Progress note,** and its copy.
- **Memory.**

## Reused
- **Physics:** `stepFree`'s kick–drift–kick, and `accelAt`'s pattern for a pull (`physics.ts`).
- **Ships:** `steer`, `brake` and `thrust`'s handling of `g` (`units.ts`); the order cancel path
  (`cancel`, `order_cancelled`); `formationSlots` (`formation.ts`).
- **The Gravimeter's disturbance check** (`weighStep`'s `worst`) and the Anchor's `tractor`.
- **The lab:** the Laws section's `slider()`, `LabEdit` and `applyEdit` (`labView.ts`),
  `scenarioFromWorld` and `scenarioSector` (`scenario.ts`), and `returns` expectations.
- **The map's boundary sphere** (`overlays.ts`).

## Risks
- **Heavy flows can sink far past the edge:** about 350 units at 9 units a second, out of reach for
  about 2 minutes. The operator asked for "heavier sinks deeper". A stiffer wall would halve the
  depth at 4× the stiffness. The stiffness is one constant, to tune after play.
- **The bounce reveals weight:** how deep and how long something sinks. That is real physics a
  player earns by watching, not a leak.
- **In the lab,** placing a body deep past the edge, or shrinking the edge round bodies, flings them
  back hard. The slider's tip says so.
- **The Anchor tows a little differently** when its hovering place is pulled in at the edge.

## Verification
- **Checks:** `npm run check` after each part. Part 1 leaves the golden unchanged; Part 2 adds v31.
- **Physics:** `npm run probe -- edge-bounce`, the scenarios, the sweep, and the long-run check.
- **Browser** (`verify-in-browser`, `game-test` on 5174, my own tab):
  - **Lab** (`?lab`):
    - the `edge-bounce` scenario: the light body turns quickly, the heavy one slowly and deeper;
      the edge is drawn; the Chronicle has the events;
    - the Edge slider moves the edge live; Save as keeps it;
    - the tour's "The edge" stop.
  - **Game,** a fresh v31 world:
    - the edge sphere shows when zoomed out;
    - through `window.geometrica`, a move to 3,400 is accepted and one to 3,600 refused with its
      message;
    - 8× with no console errors.
  - One screenshot, then close the tab.
- **Commits:**
  1. this plan: "Record step 5's plan: the map edge";
  2. Part 1;
  3. Part 2;
  4. the records.

  Nothing is pushed.

## Progress (2026-11-13)

Built in three commits through the pre-commit hook (496 tests, 16 new; golden v31 = 3a95ed9b).
Nothing pushed.

| Part | Commit |
|---|---|
| This plan | 2931a4c |
| Part 1: the wall, in the lab | 9a02ac9 |
| Part 2: the edge in the game (rules v31) | 7fc408d |

**Changed from the plan:**
1. **The edge is drawn brighter, and the camera can pull back to see all of it.**
   - **Why:** the browser check found the old boundary's 7% opacity invisible at 3,500.
   - **Now:** 20%, with a new **Map edge brightness** setting (0–3×; 0 hides it).
   - **The camera's farthest zoom** is 2.4 × the edge's radius: 8,400 in Sector 01, where it was a
     fixed 4,200.
2. **Agents read the edge** as `getView().edge` (pillar 3: the HUD draws it).
3. **Formation slots past the edge are skipped,** like slots where another ship rests, rather than
   pulled in, so a formation near the edge packs inward without overlapping.
4. **The honest record notes every body that reaches the edge,** found or not (`edge` log
   entries). The sweep counts them.
5. **A found sighting's bounce runs the field guide's check,** so "The edge" unlocks at once.

**Checked:**
- **The wall (tests):**
  - energy within 1e-4 through a bounce, for weights 13 to 20,000 at 1–30 units a second;
  - heavier sinks deeper and stays longer;
  - a deep bounce's time and depth within 5% of π√(m/k) and v·√(m/k) + 5;
  - a weightless body bounces as the floor says.
- **The `edge-bounce` scenario:**
  - **the light 5-cell** (weight 50) sinks 28 and turns in about 8 s;
  - **the tesseract** (7,063) sinks 285 and takes 89 s;
  - each comes back through its start, at 88 s and 169 s.
- **Ships** (a test for each rule):
  - moves past the edge are refused, and formation slots stay inside;
  - a follower stays inside;
  - a ship that drifts past is told and comes back;
  - a probe and a pair stop, with their line;
  - the Anchor's place stays inside;
  - a weighing whose orbit reaches the wall says so.
- **The gravity sweep,** at the game's laws (mass scale 0.15, arrivals 0.5–1):
  - 3.8% of sightings reach the edge in 15 minutes;
  - the deepest went 992 past it (a heavy flow flung fast);
  - no station changed (the Flow Probe climbing out stays at 16%).
- **The long-run check** (two hours, the `scatter` and `sandbox` worlds, spawning off): no settling.
  - The light and heavy halves both spread through the whole ball: their mean distance from the
    centre is about 2,000–2,800, what an even spread gives.
  - About as many sit near the edge as an even spread puts there.
  - Each body meets the edge about once every 10 minutes.
- **Browser** (`game-test`, my own tab):
  - **lab, `edge-bounce`:**
    - both are announced at the edge in the Chronicle;
    - at 100 s the light one is back through the centre, and the heavy one 243 past the edge
      heading back;
    - the Edge slider moves it live (the status and the Laws summary follow), and Undo puts it back;
    - the edge is drawn round the bodies;
  - **game, a fresh v31 world:**
    - `getView().edge` is 3,500;
    - a move to 3,600 is refused ("that point is past the sector's edge, 3,500 from the centre"),
      and one to 3,400 accepted;
    - the whole edge shows zoomed out;
    - 3,200 ticks at 8× with no console errors.
- **Not checked:**
  - the tour's "The edge" stop was not played through (its scenario was);
  - a pair survey near the edge in a real world (the tests cover it).
