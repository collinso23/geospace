# Geometrica · game 01

The first playable piece of the Geometrica universe. Fly instrument ships through a 3D
sector, find distortions, and gather three kinds of evidence. Deterministic rules then
decide what you found. A second galaxy lies across the gap beyond the rim, reached by riding a
sighting that weighs below zero.
- **Evidence can mislead:** a bad viewing angle hides points, a quick scan misses faint
  directions, and a short watch can't see a slow loop close.
- **Provisional verdicts** are plain words and can be wrong.
- **Confirmed verdicts** reveal the hidden object and draw a field-guide plate from your own
  measurements. They are never wrong.

This repo is the **game plane (C)**: it reads Geometrica canon but never writes to it.
Where the work stands: [design/GAME_01_STATUS.md](design/GAME_01_STATUS.md). Decisions and open
questions: [design/GAME_01_BRAINSTORM.md](design/GAME_01_BRAINSTORM.md). What was built:
[design/GAME_01_HISTORY.md](design/GAME_01_HISTORY.md). Live plans sit beside them, finished
ones in `design/done/`. Working rules for Claude are in [CLAUDE.md](CLAUDE.md).

## Run

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # determinism, math oracles, masking, replay, rules
npm run headless -- scripts/demo-session.json   # scripted session, no browser
npm run probe -- gravity-tractor   # one world's bodies over time, as JSON lines (dev)
npm run check        # type-check, tests and the golden guard (the pre-commit hook)
npm run build
```

## What's in it

- **A seeded 3D sector.** The hidden objects of its recipe (`SECTOR_01_RECIPE`) in a ball of radius `SECTOR_01.radius`, plus distant landmarks for
  orientation. Sightings come and go: three to six places taken at a time (a sighting and all it
  holds in a true orbit take one place, so a system leaves room for arrivals), each lasting a while (`LIFE_01.lifetime` s)
  unwatched (the heavy ones up to about half as long again) and drifting slowly; ships at work on
  one slow its clock, and so does each sighting it holds in a true orbit (with three, its clock runs
  back up), and when it runs out it
  fades (the logbook keeps it). A ring round each shows the time it has left, coloured by how
  fast it drains, and Lens warns when one is fading. The Anchor holds one steady (its clock slows a lot) while its
  charge lasts (`ANCHOR.drainSeconds` s), and recharges while idle. The map orbits freely: WASD pans, R and F rise and sink, Q and E
  turn, and T and G snap the view (press again to go back). A move's preview draws its path and
  climb in degrees, and a faint 3D grid in front of the camera helps judge depth. Number keys
  recall control groups (Ctrl + number sets one, Shift + number adds, Alt + number removes).
  Holding Shift queues an order (step 11's playtest): it waits its turn after what the ships are
  doing (a ship's queue has a limit, `QUEUE_LIMIT`), and the map draws each leg; an order without it replaces what they do. Holding Ctrl previews
  a move: right-drag sets its height (release to aim again), or the wheel raises or lowers the spot in
  place until you move the mouse on, and a right-click sends it (with Shift too, queued). In Firefox,
  Shift with the right button opens the browser's own menu: rebind Queue in Settings › Keys. A group move spreads the ships evenly round the point, as close as their
  hulls allow without touching, and the preview marks each ship's place. Right-click a ship and
  the selected ships follow it (a Tender on Narrow beams to it instead, and keeps with it). Tab
  selects the next ship and leaves the camera where it is; double-click a fleet card to bring the
  camera to that ship. The wheel or Page Up /
  Page Down zoom. Two galaxies: the tabs in the top bar (or J) put either in view, or your ships in
  the gap between them; each is its own space, so what you select and order is in the galaxy in
  view, and the fleet panel groups ships by where they are (click one elsewhere to go to it). The
  other galaxy shows in the sky as a lit smudge with its name, and a ship in the gap says the galaxy
  it is closing on, how far its middle is and how long at that speed. A selected sighting, structure
  in place or riding pair shows its path ahead as a dashed line (where it will coast or drift over the
  next `PATH_AHEAD.seconds` s, or where a riding pair is going), worked out from what you know; the selection
  panel names what it leaves out. A selected ship or structure shows its coverage (build
  order step 11g): its resolving reach as a faint violet sphere, and for the Witness Frame and the
  listening buoys (the wards) its hearing reach, fainter, in amber. Each of the two can be drawn off, for
  the selected, or for everything (Settings › View, or a key you bind there), and every other visual aid
  (the grids, order lines, tethers and beams, trails, bearings, soundings, clock rings, names) can be
  switched off there too. Every key can be rebound and the mouse's back and forward buttons can stand in
  for keys (Settings, or K); the other mouse buttons are fixed.
- **A configurable interface.** Every panel and window can be dragged by its title bar, resized
  from any edge or corner and folded (double-click the title); the layout is remembered in this
  browser. The Panels menu shows or hides panels, locks the layout or resets it. Settings holds
  the key bindings plus interface scale, Lens speed, camera and mouse feel, drawn from one
  registry (`src/client/ui/framework/`). Every control, ship and anomaly has a tooltip; its
  delay, or turning them off, is under Settings → Interface.
- **The frame** (step 12): along the bottom, the minimap, the selection panel and the command card; down
  the left, the chronicle, the Fleet roster and Lens (its portrait beside its lines, about three by
  default: resize it to see more, scroll back for earlier ones); the store, research points and the
  fleet against its limit in the top bar. The minimap draws the galaxy in view from above, turning with
  the camera: ships by their map icon, sightings tinted by their clock, bearings, rim soundings, what the
  camera sees, and an arrow toward the other galaxy; click or drag it to look somewhere, right-click to
  send the selected ships there at their height. The selection panel shows one ship (its portrait, bars,
  stats, queue and upgrade badges), several (a tile each, above the card of the one in focus: Tab or a tile
  moves the focus, and the command card shows its orders), or a sighting; with ships and a sighting
  selected, Tab steps on from the last ship to the sighting. The command card holds the orders, each with its key. Control groups
  and an Idle button sit above the selection panel.
- **Objects made by rules** (details in [docs/INSTRUMENTS.md](docs/INSTRUMENTS.md)): every anomaly
  is a body of a rule family, drawn by the sector's recipe (`src/content/recipes.ts`) with its
  numbers varied on a grid; a confirmed discovery reveals the rule and its numbers. The look-alikes:
  - four regular 4-polytopes made by mirrors, told apart by counting a clean shadow;
  - Lorenz-96 rings of 5 and 6 cells, chaotic;
  - a calm torus in 5D and in 6D with a faint direction;
  - a loop that passes for "never repeats" if you don't watch long enough;
  - and, less often, a rectified tesseract (a 4D shape with no name, confirmed by description) and
    two triad flows, chaos in 4D and in 5D, whose numbers each world draws for itself (the one in 5D
    reads exactly like the ring of 5 until a confirmed discovery reveals its rule).
- **Three instruments, each a different sense:**
  - **Witness Frame / Spatial Analyzer:** how many directions the object spans. A *quick*
    scan can't hear faint directions; a *deep* one can. It also senses bearing-only signals.
  - **Parallax Scouts (a pair):** the shadow puzzle. **Survey** sends the pair to find a clear
    view by itself, reading the clarity meter warmer or colder, and capture it (a **deep
    survey** tries more views and watches a moving path long enough to trust). Its live clarity
    and history strip (`CLARITY_HISTORY`) show on the sighting's panel. About one view in three is clear (measured).
    Points that overlap from a view count as one; a crowded view can make a moving path seem to
    close.
  - **Flow Probe:** the Lyapunov exponent and rigidity.
- **Provisional vs confirmed:** every evidence slot is graded good or weak, with a
  plain-language reason. Hover a reading in the selection panel or the logbook to see how long ago
  it was taken, in game time.
- **Rules decide, the companion narrates.**
  - Classification is a pure function of the evidence (`src/sim/classify.ts`). Every measured
    property is a facet with its own tier (dimensions, form, corners, edges, edge lengths, alike
    corners, distances, motion). Regular shapes are named in any dimension and the kinds of flow
    by what they do; anything else is confirmed by description. The logbook's filter row (and
    `geometrica.findDiscoveries`) looks for entries by facet, and the first confirmation of a
    kind is marked.
  - The companion ("Lens") only speaks about data the player has earned, and cites it.
- **Plates are procedural.** Each is an SVG built from observations plus the revealed discovery (`src/client/plates/`).
- **Humans and AI play the same game.** Agents use `window.geometrica` (the page names it in its text and console, for an agent that reads only the browser) and see exactly the HUD's masked view ([docs/PROTOCOL.md](docs/PROTOCOL.md)).
- **Recurrences and the logbook:** each kind of object is met more than once in a long game. Some things are met more
  than once, each time with a new id, place, size and phase; nothing says which. Link sightings
  you believe are one thing (L, or Link to… in the logbook). Their readings pool, good
  readings that disagree are flagged, and a confirmed verdict is still earned on one sighting.
  Sightings confirmed as the same thing file themselves into one entry. Progress shows as completed of seen,
  never how many exist. Sightings are named in the order you find them.
- **Field guide:** a blacked-out section of the logbook that writes itself from experience,
  mostly from being misled and then finding out. Notes quote your own data, never thresholds.
- **Saves are snapshots:** the World window's browser save and the autosave (every minute) are the
  world whole at a moment plus the orders since, kept by the game's worker in the browser's
  IndexedDB, so a long game loads at once. Opening the game picks up the autosave, so a reload or a
  crash loses nothing; opened in a second tab while another plays it, the game offers to watch that
  tab instead (or plays a separate world there, not autosaved). Agents save, load and start worlds
  through `window.geometrica` (`save`, `load`, `slots`, `newGame`). **Seeds** (step 11): each new game
  gets a fresh seed, kept hidden, so each world is new; or type a seed beside *New game* (`newGame(seed)`
  for agents) for that seed's world, the same every time, shown as a custom seed. A fingerprint chain runs through the orders: a save
  changed since it was made, or one whose past was changed, is refused. A downloaded save file is
  still `{seed, rulesVersion, commandLog, chain}`, replayed on loading; it holds the world's seed, so
  whoever opens it can work out what is hidden. Saves from before snapshots
  stay loadable from the World window while the browser still has them.
- **Orders warn, and rarely refuse** (step 11e): an order is refused only when the rules make it
  impossible (a ship following itself, a hold past its maximum, no charge to begin). One that may
  fall short on charge, life left, time, distance or room goes ahead, and says what and why, from
  what your own ships know, in a warning line in the chronicle (and to agents in its reply).
- **Watching:** another tab of the same browser at the same address with `?watch` shows the game
  live and read-only, following that tab's camera and selection; its badge in the top bar switches
  to a camera of your own.
- **Camera diagnostics (dev):** press **B** the moment the camera misbehaves. The last 20 s of
  camera motion (with what caused it) and input, plus the next 3 s, are saved to localStorage.
  Read them with `__geoDebug.incidents()`; live history is `__geoDebug.camera()` and `.input()`.

## Forces

Real vacuum gravity (`src/sim/physics.ts`): every body has mass and pulls every other; bodies
coast and nothing slows for free. Light speed is `LAWS_01.c` units a second, and nothing with weight
reaches it: a push adds momentum, and the speed only nears light's (special relativity's motion).
A ship's cruise speed is how fast it closes on where it is going under its own power, on top of that
place's own speed when it moves (a ship it follows, say). Deep in a heavy pull, or moving fast,
clocks run slow, a little: a ship at work says so in its status, and its work takes that much longer. An anomaly's mass comes from the energy of its own motion,
averaged over the long run, × its size³ (energy has weight), so it holds steady; the chaotic flows
are the heavyweights, and the Flow Probe reads how much their motion surges and ebbs. A close
pass heats both bodies through tides, paid for by their motion (an orbit that stays round takes
almost none): a heated one's own motion runs
faster, and the heat weighs a little (its energy over light speed squared). Something falling to and
fro through a heavier body is caught by its tides in time. A ship that sees a change hears of it,
and one big enough to move a weight marks earlier weighings "before the change". Ships fly, brake and hold
by thrust: a pull stronger than their engines carries them off station, and readings say so.
Sightings coast in slowly and are curved by each other's gravity. Far out the galaxy has a rim,
never drawn and never sent to players: a steep pull, the same for every weight, that turns back
whatever coasts out slower than its escape speed (`RIM.escape` units a second, a little less at a few hidden
thin places) and lets anything faster leave for good. No ship's engines climb it: any move is
accepted, and a ship that gets no nearer, dragged harder than its engines can push (the rim, a deep
well, a push), ends its order and says so, as does an idle ship that can't hold its place. Now and
then (one arrival in four for now, at most two alive), a sighting weighs below zero: it pushes everything away and is still
pulled by everything, so it falls toward whatever it pushes. Nothing gives its sign away before a
weighing.
- **Mothership:** the fleet's home, built heavy (`KINDS.mothership.stats.mass`, and each docked ship's weight). Ships dock in it (O, or its card) and ride as
  part of its weight, doing nothing until they undock; coming out, each flies straight out until clear of
  its pull, then turns to its order. It rides a sighting weighed below zero (I, or
  its card, then click where to go): the two speed up together, its engines holding the gap on its
  charge, and it flips by itself and comes to rest there, checking its stop as it slows (P stops a
  ride early). Its order warns when the weights make the stop uncertain. The riding
  Mothership and every ship docked in it keep its partner's clock slow. A ride fast enough at the
  rim crosses it with its partner and docked fleet, and one aimed within `UNIVERSE.cone`° of the second galaxy
  (`UNIVERSE.gap` beyond the rim) arrives there: press Ride, put the other galaxy in view
  (J) and click where to go there.
- **Energy** (build order steps 11a and 11b): the Mothership's store holds energy in three forms,
  spin, rhythm and heat (the top bar and the Mothership's panel; `getView()` for agents). Spin and rhythm pay for the
  fleet's charges and are counted in tens and hundreds, earned mainly by mining light sightings; heat
  pays for building and is counted in millions. A new game starts with `ENERGY.start` (at most
  `ENERGY.capacity`); its reactor makes `ENERGY.reactor` heat a second. The Anchor's, the
  Tender's and the Research Station's charges (rhythm) refill docked, and the Mothership's ride charge
  (spin) while it isn't riding. Converting changes one form into another over time, at a loss: its converter takes in at
  most `ENERGY.convertRate` a second; spin and rhythm keep most either way, either becomes heat whole,
  and heat becomes either keeping very little (`ENERGY.keep`; step 11f: an hour of it gives under half
  what a Miner earns from light sightings). Stored
  energy weighs E/c², in a store or a charge: it counts in a ship's pull, and
  its engines move it too, so a full store slows a ship (step 11f; a ship's card says so, and
  `getView()` gives `engines`). A confirmed sighting earns research
  points (100 for the first of a kind, 20 after, and 10 for each dimension past three), to be spent
  on upgrades later in step 11. The lab's worlds have no economy unless set (its *Stores* section).
- **Miner** (build order step 11b): drains a sighting you have confirmed by tides into its store
  (right-click the sighting, or Mine on its card): spin from shapes and clouds, rhythm from tori and
  the loop, heat from chaos. It works up close, as close as its engines, slowed by a full store (3.3 of
  their 5), hold with a quarter to spare, circling the sighting so its own pull doesn't tow it away,
  tunes to the motion, then draws: a light sighting gives a few spin a second, falling as its motion
  slows; a chaotic one fills its store in 1.6 to 10 minutes (a median 4, measured; step 11f). The sighting slows, weighs a little less and lasts a little less, and readings after the
  change are marked. Stopping beside a heavy flow, it backs out clear of the pull before it lets go
  (step 11e). Docked, it unloads.
- **The yard** (build order step 11c, Part 2): the Mothership builds ships from heat (Build on its
  card), one at a time, more waiting their turn in its queue (`JOB_LIMIT` jobs, the one at work
  included; step 12), for each one's weight × c² (each kind's Ships page gives its cost), at
  `YARD.rate` heat a second and at least `YARD.least` s; the new ship comes out docked, its charge filled from the store. Ballast is dead weight built into its hold the same
  way, to balance a partner weighing well below zero, and cleared back to heat. The fleet holds at most
  `YARD.fleetLimit` ships and structures; the hull and hold weigh at most `YARD.maximum`. It can't ride while building.
- **Listening Buoy** (build order step 11c, Part 4): a cheap picket, the second structure. The
  yard builds it; undocked and moved once to its post, it listens forever with its
  engines off, and hears a sighting arrive within `KINDS.listening_buoy.stats.faintRange` of its surface by bearing, as the Witness Frame
  does within 950. It resolves nothing, scans nothing and slows no clock; in place it drifts toward heavy things.
- **Research** (build order step 11c, Part 3): the Research Station, the first structure, is built
  by the yard, undocked and flown once to its place, where its engines are off for
  good and it drifts under gravity. There it turns research points, rhythm from its charge and time
  into upgrades (its All upgrades window; given while it is busy, one waits in its queue): the fleet limit, the
  Mothership's maximum, the Miner's storage capacity and the Tender's, each with engines to move its weight so a
  full ship keeps its push, and the Anchor's charge (its holds and tows last longer in step); the levels
  and what each costs are `UPGRADES`. Its charge is `KINDS.research_station.charge`. A Tender keeps its charge up: Load on its card takes
  rhythm from the Mothership's store, and Transfer carries it to the station.
- **Anchor:** holds a sighting's clock (Time) and/or its place (Place: a gravity tractor), and tows
  one (Y): pulled by gravity to a point and held there, or into orbit round a sighting you have
  weighed, where it feeds that one. It tows a structure in place the same way (select both, then Y),
  to bring back one that has drifted, or to set it in orbit round a heavy sighting.
- **Tender:** beams power, so ships' ion drives push harder (wide or narrow). It carries energy
  (build order step 11b): Transfer on its card (C) takes a miner's store, unloads into the Mothership,
  or tops up an Anchor's or a Tender's charge out in the field; it refills its own charge from the
  rhythm it carries. Built for its load (step 11f): its hull weighs 30, as much as a full store, so full
  it keeps half its push. Beside a ship at work at a sighting (a miner) it takes its place on the far
  side from the sighting, where the pull is weakest, and once it has the load it moves off straight out
  from the sighting; held still there, its own weight draws a slow sighting to it, so send it on.
- **Gravimeter:** sounds the galaxy's rim (U: out until it feels it, then a throw outward: where it
  begins that way and how deep, a thin place shallower), weighs a sighting by a short fall and one
  timed orbit (one that weighs below zero
  pushes it away, nothing orbits a push, and it is weighed by its fall), and senses the pull at a
  point: a `GRAVIMETER.sense.seconds` s drift with its engines off, less what the known masses give there. What is left
  shows as an arrow: something nothing known accounts for pulls or pushes along its line. Soundings
  whose lines cross fix whatever gives them (the logbook's Unseen tab, and a sphere on the map); a
  push is a body in Nullspace, the hidden layer beside ours, or a sighting of negative weight nobody
  has found.
- **Force lab:** `?lab` on the dev server: scenarios, laws (the rim's escape speed, thickness and
  thin places among them), a gravity view, a guided tour, and Nullspace and negative weight (build
  order step 9: layers, signs, runaway pairs, Nullspace's own spawner and the game's rare negative
  arrivals); every scenario is also a test. `npm run sweep` runs the sector over many laws and charts it, and `npm run probe` follows one world's bodies over time.
  See `lab/README.md`.

## Architecture

```
src/shared/   protocol.ts (the only client↔server contract), version.ts (RULES_VERSION, 10 Hz tick)
src/sim/      pure TypeScript, no DOM: universe (galaxies on one clock, crossing), world, units, anomalies,
              instruments, classify, visibility (masking), pathAhead, snapshot + saves
src/server/   host.ts (transport-agnostic), worker.ts (prototype 1's stand-in server), saveStore.ts
src/content/  sector01.ts (hidden specs — sim side only), companionLines.ts
src/client/   store + interpolation, three.js render layers, input, HUD, plates, agent API
```

- **Server-authoritative, fixed tick.** The simulation runs at 10 Hz inside a Web Worker.
  The page only sends commands and receives masked snapshots, so moving the sim to a Node
  WebSocket server later means swapping the transport, not rewriting it.
- **The worker boundary isn't security.** It separates the code, but devtools can inspect the
  worker. Real enforcement arrives with the server.
- **Patterns carried over from `../emergence-world`:** the phased tick (observers never
  mutate), an honest record versus masked views, "transitions, not ticks" events, and a
  golden determinism harness.
