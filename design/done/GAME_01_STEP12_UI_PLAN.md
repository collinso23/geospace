# Step 12: the UI overhaul

> **Status (2026-12-16): built and closed** (rules v70 and v71; Parts 0 to 7). The operator's playtest
> is next.
> **Background:** brainstorm › *The UI overhaul, step 12* (every decision below is there); the mockup
> canvas <https://claude.ai/artifact/VRRJH2o6egM28ggDzof6Pd> (four boards).

## Context

The HUD grew panel by panel, so information sits where it was added, not with what it belongs to: a
Tender's energy, building and research all live in the Economy panel. The operator wants the layout
players know from StarCraft II, Dawn of War 4 and Age of Empires (none of their looks): a bottom bar
with the minimap, the selection panel and the command card. They annotated the mockup and agreed every
point on 2026-12-14. Three small rule changes came out of the round too. The hand-written copies of game
facts are the scrub-unify session's, not this plan's.

## Choices made in drafting (for the operator to check)

1. **The `world.ts` split goes first.** The scrub-unify session's changes to `src/sim/` are committed
   (4354da5 to 5b1f57c), so nothing else is writing there.
2. **Jobs queue without a flag:** a build or research given to a busy yard or station joins its queue.
   Cancelling names the job (`job?: number`; none means the running one).
3. **Amounts on the command card** (Convert, Ballast, Load): a submenu picks what, then an amount row
   appears above the card (part 10) with a few presets and a number field; Enter or a click sends it.
4. **The portrait** is a second small three.js renderer, drawing only while its panel is shown.
5. **Command card buttons are data:** each kind's file lists its commands (label, keymap action, tip,
   what it does, lit or not); this replaces the hand-built `card()` and `light()`.
6. **The saved panel layout is reset once** (new panels, old ones gone); the operator's other settings
   stay.

## Part 0: records

The plan into `design/`, the status pointing at it, the memory line.

## Part 1: split `world.ts` by kind of order (no rules change)

- `World` keeps the core: construction, `submit`, `step`, the queue pass, `validate`/`apply` as thin
  switches. Each kind of order moves to its own module under `src/sim/orders/` with its validation,
  application, tick step and warning: tow, ride, dock and launch, yard, research, convert and transfer,
  mining, survey, weigh/sense/rim, stabilize. Lifecycle and spawning move to `src/sim/lifecycle.ts`
  (it exists).
- Moved code is moved, not rewritten: functions take the world (`w: World`), and the members they need
  lose `private` (marked internal).
- **Proof:** the golden hash for v69 unchanged, every test passing, `world.ts` (5,048 lines now) under
  about 1,000.

## Part 2a: structures flown once, and a limit on order queues (rules v70)

- **A structure works only once placed:** one helper `senses(u)` (not docked; a structure only once
  placed) used by `World.detect()` and the signals in `visibility.ts`.
- **A queued move behind a structure's flight is refused when given** (validate, queued mode).
- **A ship's order queue holds 16;** past that, refused with a note.
- Tests: a buoy in flight hears nothing and hears once placed; the refusal; the 17th order.

## Part 2b: job queues for the yard and Research Stations (rules v71)

- `Unit.jobs` (at most 5) on a Mothership and on each station; the running job stays where it is
  (`yard`, `researching`). A job is paid when it starts; short of heat or points it waits, as the yard
  waits for heat now. Two levels of one upgrade may queue back to back; one upgrade at two stations at
  once stays refused.
- `cancelBuild`/`cancelResearch` take `job?`; a queued job cancels for free.
- `UnitView.jobs`; the agent help, `docs/PROTOCOL.md`, README; tests (queue, pay at start, wait,
  cancel, save mid-queue).

## Part 3: the frame and the command card

- **The bottom bar's defaults:** the selection panel in the middle, the command card on the right, the
  hint above the card, control groups above the panel. All are registered panels (movable, resizable,
  foldable).
- **The command card** (`src/client/ui/commandCard.ts`): a 5 × 3 grid. Move, Hold, Follow and Dock for
  every ship, then the selected kind's own commands from its file. Each button shows its key from
  `keymap.ts` and its tip; submenus (Build, Ballast, Convert, Load) with Back (Esc).
- Each kind's card buttons move into its `commands` list (`src/client/kinds/*.ts`).

## Part 4: the selection panel, the roster and control groups

- **One selected** (`src/client/ui/selection.ts`): the portrait (`render/portrait.ts`, its kind's
  `hull()`), name, status, bars (charge, carried, engines), stats, the queue as chips (four, then "+N
  more"), upgrade badges with level pips, and a badge's card of that kind's upgrades (display only).
- **Several:** a tile each, with kind tabs; Tab cycles which kind's commands the card shows.
- **A sighting:** the Anomaly panel's content (`renderAnomaly` in `hud.ts`) moves here; its card
  sends ships (the existing `dispatchPlan`).
- **The Fleet panel becomes the roster** (one line a ship, by galaxy). Control groups become buttons
  (`ControlGroups`, `input/groups.ts`), with an Idle button that cycles idle ships.

## Part 5: the Economy panel dissolved

- **The top bar:** spin, rhythm, heat, research points, fleet and its limit.
- **The Mothership's panel:** its store, hold, ballast, docked ships, the yard's queue; Build, Ballast
  and Convert on its card. Tenders and Miners show what they carry; Load is on the Tender's card.
- **The Research Station:** its queue in its panel; "All upgrades" opens the upgrades window (board 4).
- The Miner's and Tender's upgrades renamed "Storage capacity" at the root (`UPGRADES`).
- `src/client/ui/economy.ts` removed.

## Part 6: the minimap

- `src/client/ui/minimap.ts`: a 2D canvas from the masked view, redrawn each frame. It shows the rim,
  each kind's `icon()`, sightings tinted by their clock, signal bearings, the camera's view and an arrow
  toward the other galaxy, with a stalk under each icon for its height. It turns with `CameraRig`.
- Click moves the camera, dragging the view pans, and right-click sends the selected ships.

## Part 7: Lens, the chronicle, docs, and the close

- Lens: a portrait and its latest lines, 3 by default, resizable, scrolling back (it already keeps a
  history, `ui/companion.ts`). The chronicle sits top left.
- Docs: README, `docs/PROTOCOL.md`, the help table (`hud.ts`), the agent help, the Ships pages.
- The close: the `close-step` skill; then a playtest, played by the operator.

## Critical files

`src/sim/world.ts` and a new `src/sim/orders/`; `src/sim/visibility.ts`, `units.ts`, `yard.ts`,
`research.ts`; `src/shared/protocol.ts`; `src/client/ui/hud.ts`, `economy.ts` (removed),
`companion.ts`; new `ui/commandCard.ts`, `ui/selection.ts`, `ui/minimap.ts`, `render/portrait.ts`;
`src/client/kinds/*.ts`; `input/controls.ts`, `input/groups.ts`, `input/camera.ts`; `ui/framework/layout.ts`.

## Verification

- **Every part:** `npm run check`; the golden hash unchanged in Part 1 and 3 to 7, and a new entry,
  added last, in 2a and 2b. `npm run sources` (the scrub-unify check for facts typed by hand) at the
  end of each part, since the new panels show many facts.
- **In the browser,** each UI part on `game-test` through `verify-in-browser`, in a test tab behind the
  operator's:
  - the command card for every kind, keys shown as bound;
  - one ship, several, and a sighting selected;
  - the Economy's jobs done from the new places;
  - the minimap turning with the camera;
  - no console errors; a screenshot each.
- **The frame rate** with the minimap and portrait drawn, like for like with 11g.
- **Commits:** one part each, only when asked.

## Progress

- **2026-12-14:** drafted.
- **2026-12-15:** approved by the operator (after the scrub-unify session committed its seven parts,
  4354da5 to 5b1f57c). Part 0 done. Part 3 offered as a session of its own (client files only), to run
  beside Part 1 if the operator starts it.
- **2026-12-15, Part 1 built** (no rules change):
  - `world.ts` is 746 lines, from 5,048.
  - Its parts live in `src/sim/orders/` (checks, instruments, moves, tow, ride, dock, energy, yard,
    research, mining, survey, gravimeter) and `src/sim/world/` (shared types and helpers, sightings,
    evidence, logbook, lab).
  - Each part is an object of methods with `this: World`, installed on `World`'s prototype, not
    enumerable, so snapshots see nothing new. Method bodies moved unchanged. The three order switches
    (`validate`, `warnOf`, `applyOrder`) are thin: each case calls its order's function. Only
    `validate`'s shared checks were rewritten, from closures into methods (`needUnit` and the rest).
  - The parts import `World` as a type only, so nothing loads in a loop.
  - A choice made while building: one folder per kind of part, `orders/` and `world/`, where the plan
    named `orders/` alone; lifecycle stayed together in `world/sightings.ts`, not `lifecycle.ts`.
  - Checked: the golden hash for v69 unchanged; all 993 tests and the one-source check pass; in the
    browser the world ticks, a tow runs and a move is taken, with no console errors.
  - `CLAUDE.md`'s code map and new-command checklist now name the part files.
  - Committed: b775793 (Part 0), bab6d45 (Part 1).
- **2026-12-15, Part 3 built** in its own session (local, beside Part 1):
  - The command card is `ui/commandCard.ts`: a 5 × 3 grid, each kind's `commands` list in its file
    (replacing `card()` and `light()`), keys read from `keymap.ts`, and Build, Ballast, Convert and Load
    as submenus. The amount row sits in the hint: ¼, ½, All or a number.
  - Each instrument ship gained its own order on the card (Scan, Deep scan, Survey, Deep survey, Probe,
    Weigh, Stabilize), and the Research Station a Cancel.
  - The saved layout resets once (format 1 to 2).
  - Checked in the browser for every kind; full check passing.
  - Not checked: Ride, Stop ride, Tow, Sense and Rim clicked from the card; sending a ballast amount;
    several kinds selected (until Part 4). Until Part 5, the Economy panel covers the screen's middle.
  - Committed: 6094ee8.
- **2026-12-15, Part 2a built** (rules v70):
  - `senses(u)` in `src/sim/kinds.ts` is the one rule: nothing senses docked, and a structure only once
    placed. Detection and hearing (`world/evidence.ts`), signals (`visibility.ts`), seeing a change
    (`world/sightings.ts`) and the coverage drawing (`client/coverage.ts`) all read it.
  - `QUEUE_LIMIT` (16, `src/shared/queue.ts`): a queued order past it is refused ("queue is full").
  - A move queued after a structure's flight is refused when given (`validateMove`); a docked
    structure's queued move is its flight, and a new move, not queued, still redirects one in flight.
  - The agent help reads `QUEUE_LIMIT`; `docs/PROTOCOL.md` and README point to the sources.
  - Tests: the 17th order; the structure's refusal; a buoy flying past a sighting hears nothing, and
    hears the tick it is placed.
  - Checked: 996 tests, the golden guard with v70 (b8f8ffcd), the one-source check; in the browser the
    coverage of a flying buoy isn't drawn, the help names the limit, and there are no console errors.
  - Committed: fef8854.
- **2026-12-15, Part 2b built** (rules v71):
  - A new part, `src/sim/orders/jobs.ts`: a `build`, `ballast` or `research` given while its yard or
    station works (a yard also while it rides, or with jobs waiting) goes to `Unit.jobs`, checked then only
    for what can't change (the queued mode of `yardProblem`, `validateBuild`, `validateBallast`,
    `validateResearch`), and is paid and checked again when it starts (`startJobs`, each tick after
    `startQueued`); impossible by then, it is skipped with a line.
  - Research short of points waits at the head of the queue, said once (`jobWaiting`).
  - `JOB_LIMIT` (5, the one at work included) and `JobCommand` are in `src/shared/queue.ts`. Two levels of
    one upgrade follow each other at one station; one upgrade at two stations, at work or waiting, stays
    refused.
  - `cancelBuild`/`cancelResearch` take `job` (1, 2...: a waiting job off the queue, for nothing).
  - `UnitView.jobs` (`JobView`s) and `jobWaiting`; the agent view passes both on. The Economy panel picks
    the station with the fewest jobs and says "then N more" (until Part 5 replaces it).
  - The help, PROTOCOL and the yard and research tests changed where a busy refusal now queues.
    `tests/jobs.test.ts` is new (8 tests, a save mid-queue among them).
  - Also: the blank lines Part 1 left above the parts' bodies are tidied.
  - Checked: 1,004 tests, the golden guard with v71 (84159bfc), the one-source check; in the browser a
    second research and a second build queue with their notes, `getView()` shows both queues, a waiting
    build cancels, and there are no console errors.
  - Committed: c5e135a.
- **2026-12-15, Part 4 built** (no rules change):
  - `ui/selection.ts`: the selection panel, bottom middle, a little taller than the command card. With
    one ship it shows:
    - its portrait (`render/portrait.ts`: its kind's own `hull()`, turning, in a small second
      renderer made the first time it shows);
    - its name, status, and bars (charge, carried, the yard's or research's work, thrust in use);
    - its stats (Storage capacity among them);
    - its queue as chips (four, then "+N more") and the jobs waiting;
    - a badge per upgrade of its kind with level pips, whose card says what it does.
  - Several ships: a tab per kind and a tile each; a tab, or Tab, sets the command card's kind
    (`CommandCard.setKind`, `nextKind`; `ControlHooks.cycleKind`).
  - A sighting: `renderAnomaly` draws into the panel, as it drew into the Anomaly panel, which is gone.
    With both selected, a tab each; the one picked last shows.
  - The groups bar above it: an Idle button that steps through ships with nothing to do, and a button
    per control group (`Controls.recallGroup`).
  - The Fleet panel is a roster: one line a ship, by galaxy (in the gap, where it is heading).
  - Each upgrade names the kind it applies to (`Upgrade.kind` in `src/sim/research.ts`, data only).
  - Lens ends above the groups bar, as the mockup has it. The saved layout resets once more (format 3).
    The panel toggles: Selection and Groups in place of Anomaly.
  - Checked in the browser:
    - one Tender, a Research Station (its research, "Then Fleet limit 2"), and a Witness Frame;
    - three kinds selected, Tab switching the card; a sighting;
    - no console errors; screenshots of each.
    - The pane was hidden, so the page drew only for screenshots. The panel's code was also run on its
      own, with the real view.
  - Checked: 1,004 tests, the golden hash unchanged, the one-source check (it caught a typed kind
    name), the interface test (it caught a button made without its helper).
  - Not checked: a sighting and ships both selected, switching by their tabs; the badge's card in the
    live HUD (checked on its own). README and the help still name the Anomaly panel (Part 7).
  - Committed: cc6c6ff.
- **2026-12-16, Part 5 built** (no rules change):
  - The Economy panel is gone (`ui/economy.ts` removed); its words for energy are in `ui/energyWords.ts`.
  - **The top bar** (`ui/topResources.ts`) shows spin, rhythm and heat (short, "500K / 3M"; exact in each
    tip), research points, and the fleet against its limit; hidden with no economy. Below 1,280 px wide the
    clock line goes, and below 1,100 the wordmark, so the menus keep their room.
  - **The Mothership's panel** adds its store in three bars, the converter at work, "Hull and hold" against
    its maximum, ballast, the reactor, and its docked ships as chips. Build, Ballast and Convert were
    already on its card (Part 3).
  - **The upgrades window** (`ui/upgrades.ts`, the mockup's board 4) opens from the Research Station's card
    (All upgrades). It shows every upgrade by kind, with what each does, its level, now and next, and the
    cost, and its state: at work with Cancel, waiting in a queue with Cancel, or Research, which goes to
    the station with the fewest jobs.
  - **Storage capacity:** the Miner's and Tender's store upgrades are named so at the root (`UPGRADES`),
    and each upgrade has a `badge` word for ships' badges ("Storage"). The one-source audit's sample and
    `tests/upgrades.test.ts` follow; README's line is fixed.
  - Checked: 1,004 tests, the golden hash unchanged, the one-source audit. In the browser:
    - the top bar's figures;
    - the Mothership's panel while building and converting;
    - the station's card opening the window, and Research there queuing the Tender's storage capacity
      ("first in its queue", with Cancel);
    - no console errors.
  - Committed: a5e7a8e.
- **2026-12-16, Part 6 built** (no rules change):
  - `ui/minimap.ts`: a panel at the bottom left, beside the selection panel and as tall, drawing the galaxy
    in view on a disc each frame, from the player's own view only. It shows:
    - ships by their kind's map icon (`iconCanvas`, now shared with the 3D map), the selected in gold;
    - sightings tinted by their clock state (the clock ring's colours), with the time left as an arc;
    - signals' bearings, rim soundings, the lab's rim where it falls inside, and what the camera sees;
    - an arrow toward each other galaxy, in its smudge's colour (`galaxyColor`);
    - a stalk from each icon to its place on the plane, at the map's own scale.
  - It turns with the camera, its forward up (`ui/minimapFrame.ts`, tested in `tests/minimap.test.ts`). It
    reaches a little past where sightings arrive, and grows in steps of 1.5 to keep in anything further out.
  - A click or a drag moves where the camera looks (`CameraRig.lookAcross`); a right-click sends the selected
    ships there at their height (`Controls.orderAcross`). Hovering names what is under the pointer. A Panels key, unbound, shows or hides it.
  - The 3D map's colours and icon size are exported once and read by both (`render/overlays.ts`,
    `soundings.ts`, `anomalies.ts`).
  - Checked: 1,007 tests, the golden hash unchanged, the one-source audit. In the browser, in the lab and the
    game: a click centring the camera on the sighting clicked; a drag ending on a scout; a right-click moving
    the selected scout and the Mothership; the map turning with the camera; tints, arcs and stalks; the arrow
    toward Galaxy 02; tooltips; no console errors.
  - Not checked: a real mouse drag (the drags were scripted); a right-click on the map with the queue key
    held; the frame rate with the minimap drawn (with the step's close).
  - Committed: a5ee195.
- **2026-12-16, Part 7 built** (no rules change), and the step closed:
  - **Lens** has a portrait beside its lines: an iris of six blades in a gold ring (`ui/companion.ts`),
    turning while Lens speaks and still while it is quiet (still for anyone who asks for less motion).
    About three lines of text show by default; the panel resizes to show more, and the log scrolls back
    (`lens.history` lines). The chronicle was already top left (Part 3).
  - **The groups bar** sat 26 px too high from Part 4 and overlapped Lens's corner: a panel as tall as its
    content, kept against the bottom, is placed by its bottom edge. Its default now sits just above the
    selection panel. A layout saved before keeps the old place until Panels › Reset.
  - **Docs:** README (a new *The frame* bullet; the yard's and research's queues; Load on the Tender's
    card), `lab/README.md`, the help table (the minimap, the selection panel and command card, Lens; Tab's
    second use; Thrust in use), the scene tip, a setting's help, and the Ships pages of the Mothership,
    Research Station, Listening Buoy and Gravimeter no longer name the Anomaly or Economy panels. The
    pages give `JOB_LIMIT` from its source. `docs/PROTOCOL.md` and the agent help name no panels (Part 2b
    brought PROTOCOL up to date).
  - **The frame rate:** the pane was hidden, so the browser held it to about 10 frames a second and a
    like-for-like count with 11g wasn't possible. Instead the minimap's drawing was timed on its own:
    0.09 ms a frame with 9 ships, 30 sightings with clocks and 10 signals, about 0.5% of a 60 fps frame.
    The portrait draws only while a ship is selected (Part 4).
  - Checked: 1,007 tests, the golden hash unchanged, the one-source audit, the link check; in the browser
    the portrait, the groups bar's place, the help rows with their keys filled in, and no console errors.
  - Not checked: a frame-rate count with the pane in front; the playtest, which is the operator's.
