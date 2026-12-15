# Protocol and agent interface

The full typed contract is `src/shared/protocol.ts`. Every client uses it: the human HUD,
AI agents, and later remote clients.

## Client → server

| Message | Effect |
|---|---|
| `hello` `{ resume? }` | `welcome` + `resync` (full player-visible state); with `resume`, of the autosave if there is one from these rules (else a new world, and a `commandResult` saying why if there was one): the game opens this way |
| `command` `{ requestId?, command }` | queued for the next tick; answered with `commandResult` (`note`: an accepted crossing ride's whole plan, its charge and the rim; any ride's ships still on their way to dock in its Mothership, not yet aboard, which the chronicle also says as the order is carried out; and what an order may fall short of, below) |
| `setSpeed` `{ speed }` | 0 (pause), 0.5, 1, 2, 4 (max 8); solo worlds only |
| `requestSave` | `save` — a save file: `{ format, rulesVersion, sectorId, seed, customSeed?, tick, commandLog, chain }`. It holds the seed, so whoever opens it can work out what is hidden: the one way a fresh seed reaches the page |
| `load` `{ save }` | rebuilds the world from a save file by replay (refused if its `chain` doesn't match), then `resync` |
| `saveSlot` `{ slot }` | a snapshot save the server keeps (`'browser'` or `'auto'`); answered with `slotSaved` |
| `loadSlot` `{ slot }` | the world from that snapshot save, at once: `welcome` + `resync`, or a `commandResult` saying why not |
| `listSlots` | `slots`: the tick and time of each snapshot save kept |
| `newGame` `{ seed? }` | a new world, then `welcome` + `resync` (the galaxies' places come from the seed). With `seed` (trimmed; at most 64 characters, else a `commandResult` refusing it), that seed's world, the same every time, marked custom: `welcome.customSeed` states it, and saves of both kinds keep the mark. Without, a fresh seed the server picks and never sends (step 11) |

## Commands (high-level orders; all take game time)

**Refuse the impossible, warn the uncertain** (build order step 11e; `CLAUDE.md` › *Rules*). An order
is refused (`commandResult` `ok: false`, `error`) only when the rules make it impossible whatever
happens: a ship following itself, a hold past its maximum, no charge to begin, a weight below zero
held in orbit. One that may fall short on amounts goes ahead, and its `note` says what may fall short
and why, from the player's own view (where that view can't tell, a sighting not weighed, it says
so); as the order is carried out, a `warning` event in the chronicle gives the same words. Warned:
a ride whose partner may fade first, whose charge may run out, or whose push is near what its
engines hold; a crossing short of charge or too slow for a sounded rim; a tow that may run the
Anchor dry, or into an orbit nearer than is safe; a miner sent with its store full; a build or
ballast short of heat (the yard waits for it); converting more than the store holds; research past
the station's charge (it waits for a Tender); a transfer larger than the room, or than what there
is (it moves what it can).

```ts
{ type: 'move', unitIds, target: [x, y, z], formation? } // formation: 'even' (default), see src/sim/formation.ts
{ type: 'stop', unitIds }
{ type: 'follow', unitIds, targetId, formation? }      // keep a place beside another ship as it flies
{ type: 'scan', unitId, anomalyId, depth? }           // witness_frame; depth 'quick' (default) | 'deep'
{ type: 'projectionScan', unitIds: [a, b], anomalyId, depth? } // two parallax_scouts survey for a clear view (see below)
{ type: 'probe', unitId, anomalyId }                   // flow_probe
{ type: 'stabilize', unitId, anomalyId, time?, place? } // anchor: time (its clock), place (a gravity tractor); both false: follow
{ type: 'tow', unitId, anomalyId, target, orbit? }     // anchor: pull it to target and hold it there; orbit: onto a round orbit about a weighed sighting, then let go (not for one weighed below zero)
{ type: 'tow', unitId, structureId, target, orbit? }   // anchor: the same for a structure in place (placed: true), to bring one adrift back
{ type: 'dock', unitIds, mothershipId }                // ships dock in the Mothership: docked (unit.dockedIn) they do nothing and add their weight
{ type: 'undock', unitIds }                            // docked ships come out beside it, and launch: straight out until clear of its pull (UnitView.launching), an order given meanwhile waiting
{ type: 'ride', unitId, anomalyId, target, galaxy? }   // mothership: ride a sighting weighed below zero to target (in galaxy, if another: a crossing): the pair speeds up, it flips by itself, and it lets go there; order.ride: speed, gap, from, toGo, flipIn
{ type: 'stopRide', unitId }                           // mothership, riding: flip at once, and the pair slows to rest wherever that takes it
{ type: 'convert', unitId, from, to, amount }           // mothership, with an economy (step 11a): energy from one form to another, over time, at a loss
{ type: 'mine', unitId, anomalyId }                     // miner, with an economy (step 11b): drain a confirmed sighting's motion by tides into its store
{ type: 'transfer', unitId, targetId, load? }           // tender, with an economy (step 11b): take a miner's store, unload into a Mothership, or top up a charge; load { form, amount } (step 11c): take from a Mothership's store
{ type: 'build', unitId, kind }                         // mothership, with an economy (step 11c): build a ship of that kind from heat, docked in it when done
{ type: 'ballast', unitId, amount }                     // mothership, with an economy (step 11c): build ballast into its hold from heat (above 0), or clear it back to heat (below 0)
{ type: 'cancelBuild', unitId, job? }                   // mothership (step 11c): stop its yard; a ship half built gives its heat back; job 1, 2...: a waiting job off its queue (step 12)
{ type: 'research', unitId, upgrade }                   // research station in place, with an economy (step 11c): research an upgrade's next level
{ type: 'cancelResearch', unitId, job? }                // research station (step 11c): stop; the points come back, the rhythm spent doesn't; job 1, 2...: waiting research off its queue (step 12)
{ type: 'setAnchor', unitId, time, place }             // anchor: switch its holds while with a sighting
{ type: 'beam', unitId, mode: 'wide'|'narrow'|'off', targetId? } // tender: beam power (a setting); narrow also follows targetId
{ type: 'weigh', unitId, anomalyId }                   // gravimeter: a short fall, then one timed orbit
{ type: 'sense', unitId, target? }                     // gravimeter: to rest, a 10 s drift; a sounding of the pull nothing known accounts for
{ type: 'soundRim', unitId, direction? }               // gravimeter: out until it feels the rim, then a throw outward; a rimSounding (where the rim begins, its escape speed)
{ type: 'link', anomalyId, entryId }                   // logbook — instant, even paused
{ type: 'unlink', anomalyId }                          // logbook — instant, even paused
```

Instrument orders need a **resolved** anomaly: some ship must have come within its detect
range. Commands are validated when submitted and applied at the start of the next tick.

**Queues** (step 11's playtest; `src/shared/queue.ts`): every order that gives a ship something to do
(`move`, `follow`, `scan`, `projectionScan`, `probe`, `stabilize`, `tow`, `weigh`, `sense`, `soundRim`,
`dock`, `ride`, `mine`, `transfer`) takes `queue?: boolean`. True adds it to the end of each named
ship's queue (`UnitView.queue`: `{ type, target?, anomalyId?, targetId? }`, next first), to start once
the ship has nothing left to do, checked again then (impossible by then, it is skipped with an
`order_cancelled` line, and the next starts); a ship with nothing to do starts it at once. Without it,
an order replaces what the ship does and clears its queue, as `stop` does. Queued, it is refused only
for what can't change; what the ship's state now says (docked, its charge, the yard busy) waits for its
start. Its note says where it waits, and when the order before it never ends by itself (a hold, a
follow). A docked or launching ship's queue waits; an order naming two or more ships starts once each has
it next and nothing to do. The others act at once and aren't queued (refused), nor is a crossing ride.
A ship's queue holds at most `QUEUE_LIMIT` orders (`src/shared/queue.ts`, step 12); past that, refused.
A structure flies once: a move queued after its flight is refused when given (a docked structure's queued
move is its flight).
The HUD queues an order given holding Shift (rebindable; in Firefox, Shift with the right button opens
the browser's own menu).

**`projectionScan` is a survey:** the pair finds a clear view by itself, reading the clarity
meter warmer or colder (`src/sim/instruments/survey.ts`), and captures the first good reading,
then lets the scouts go. `quick` (default) tries up to `SURVEY.quick.views` views and captures a clear path at once
(weak: watched too briefly); `deep` tries up to `SURVEY.deep.views` and watches a clear path `WATCH_SECONDS` s first. Out of
views, it captures the clearest it saw, weak with its reason. It starts from the clearest view an
earlier survey of that sighting read, else from where the scouts come in. Its order carries
`survey {depth, view, of, clearest, watching}`; a new `projectionScan` on the same pair starts a
fresh survey.
The command log, together with the seed, is the save file.

**Saves** (build order step 10c, Part 6). The game's own saves are **snapshots**, kept by the server
(in the browser, the worker's IndexedDB, one per origin): the universe whole at one tick, read back
exactly (`src/sim/snapshot.ts`), plus the orders given since; loading picks the world up at once.
A save within `SNAPSHOTS.every` ticks of play of the last snapshot reuses it, so loading replays at most
those. A snapshot holds every hidden fact, so it never crosses the protocol: the client names a
slot, and `slotSaved` and `slots` say only ticks and times (pillar 5). The **fingerprint chain**
(decision 36, `ChainLink { tick, orders, fingerprint }`): every `CHAIN.every` ticks a link, the hash of the
link before (the seed before the first), the orders given since it, and the honest record of every
galaxy as it stands; a snapshot is sealed with the fingerprint of everything before it and its own
hash. A snapshot changed since it was made, or a past changed under its links (in a snapshot save's
orders since, or in a save file's command log), is refused, from the first link that no longer
matches. A save file (`requestSave`) is still the seed and every order, now with its chain.

**Energy** (build order step 11a; `src/sim/economy.ts`). A world whose sector has `economy` (a new
game does; the fixtures and the lab's scenarios don't, unless set) gives each Mothership a store:
`UnitView.stores` `{ spin, rhythm, heat }` (`EnergyForm`), the player's own; a miner and a Tender carry
one too (step 11b). The limits are `ENERGY.capacity` (re-tuned at step 11b: spin and rhythm
pay for charges, heat for building; spin and rhythm a tenth since step 11f, earned mainly by mining), a
new game starts with `ENERGY.start`, and the reactor makes `ENERGY.reactor` heat a second. Stored energy weighs E/c² (light speed
`LAWS_01.c`) and counts in the Mothership's weight. The fleet's charges are drawn from it: the Anchor's,
the Tender's and the Research Station's (rhythm; how much each holds is its kind's `charge` in
`KINDS`) refill while docked in a Mothership, its own ride charge (spin) while it isn't riding; an empty store refills nothing. Out in the field
a Tender refills its own charge from the rhythm it carries. Without an economy charges refill on
their own, as before. `convert` runs over time (`UnitView.converting` `{ from, to, left, done }`):
the converter takes in at most `ENERGY.convertRate` of its form a second, and keeps
`ENERGY.keep[from][to]`, the rest radiated
away; it stops when the store it fills is full; a new one replaces one under way; `converted`
events say when it starts and ends. **The miner** (`mine`, step 11b; `src/sim/mining.ts`): refused
unless the sighting is confirmed, and for one weighed below zero. It flies to its working range (as
close as its engines hold against the pull, using at most `MINING.hold` of them, step 11e),
circles the sighting there so its pull turns and mostly cancels (the circle speeds up by at
most `MINING.spinUp` u/s², so its engines keep it on its station), tunes for `MINING.tuneSeconds` s, then draws by the tidal torque P = (3/2)·(k₂/Q)·G·m²·R⁵·Ω/r⁶, at
most `MINING.perTurn` of the motion's energy each turn of it, into its store (at most `KINDS.miner.carry` in all):
spin from shapes and clouds, rhythm from tori and the loop, heat from chaos (`FORMS`), each keeping
`MINING.share` of what it draws. `OrderView.mine` `{ form, rate, gathered }`. The sighting's motion slows by √(1 − ΔE/E) and it
weighs ΔE/c² less (tidal heat in reverse), in steps of `MINING.step` of its motion's energy; a change past the
tides' notice is noted, so readings after it are marked. It stops when its store is full, its draw
falls under `MINING.least` a second, or it is told to `stop`; beside a sighting whose pull set its range it
first backs out (phase `clearing`) to where the pull takes `MINING.clear` of its engines,
and lets go once behind the sighting as it goes (step 11e). Docked, it unloads at
`ENERGY.transferRate` a second. **The Tender's `transfer`**:
alongside a miner it takes its store (it carries up to `KINDS.tender.carry`), alongside a Mothership it unloads,
alongside an Anchor or a Tender it tops up its charge from its rhythm; `ENERGY.transferRate` a second. **Research
points:** a confirmation earns them once (`Discovery.research` `{ points, why }`: `RESEARCH.first` for the first of a
kind, `RESEARCH.repeat` for later ones, plus `RESEARCH.perDimension` for each dimension past three; none while provisional), with a `research`
event; `Snapshot.economy` `{ research }` is the total, present only with an economy. **The yard** (step 11c, Part 2;
`src/sim/yard.ts`; a world rule, `CLAUDE.md`): `build` turns heat into a ship, its weight × c² in heat, at
`YARD.rate` heat a second and at least `YARD.least` s; the heat taken so far weighs what it did in the store,
so the Mothership weighs the same before and after. Done, the ship is docked in it, its charge full, named by its
kind's tag and the next number (`wf-2`, Witness Frame 2). Refused with no economy or light speed, for the home's
own kind, or at the fleet limit (the refusal,
and a `yard` line when a build brings the fleet to its limit, name the research that raises it; step 11's playtest); short of
heat it goes ahead, warned (step 11e), and waits for heat as it builds, and a `ride` is refused while the yard works. `ballast` builds dead
weight into the hold at `YARD.rate` heat a second, or clears it back to heat (what the store has no room for radiates
away, and the order warns how much; clearing the ballast shown clears all of it, step 11's playtest). `UnitView.yard` `{ job: 'ship' | 'ballast' | 'clear', kind?, name?, done, need, left, waiting? }` (heat, and
seconds left); `UnitView.ballast`; `yard` events. `Snapshot.economy` also carries `fleetLimit` (`YARD.fleetLimit` to start: every ship and
structure in every galaxy, counting one being built) and `maximum` (`YARD.maximum` to start: the hull and hold, meaning docked ships,
ballast and a build under way, not the store); docking past the maximum is refused. **Research** (step 11c,
Part 3; `src/sim/research.ts`): the Research Station (`research_station`, a structure, built by the yard for
its weight × c² in heat) researches once it is in place. `research` pays the next level's points at once and draws its
rhythm from the station's charge (`KINDS.research_station.charge`) over its seconds; short of charge it waits, and a Tender's
`transfer` tops it up. Refused with no economy, while it isn't in place, while it is busy or has research
ordered this moment, at the last level, while another station researches the same upgrade, or short of points;
an upgrade not yet available is refused in an unknown one's words (pillar 5). Done, the level takes effect at
once, with a `research` event. `Snapshot.economy.upgrades` lists the available ones (`UpgradeView`: `id`,
`label`, `what`, `level` of `levels`, `now`, `next { points, rhythm, seconds, value }`): the fleet limit, the
Mothership's maximum, and since step 11h `minerStore` and `tenderStore`, each with engines to move the room's
weight (`UnitView.carry`: a store's limit now), and `anchorCharge` (the holds and tows spend the standard
charge's amounts, so they last longer in step). Their levels and what each costs are `UPGRADES` (a flat step,
step 11f). `UnitView.researching` `{ upgrade, label, level, done, need, left, waiting? }`.
**Job queues** (step 12; `src/shared/queue.ts`, `src/sim/orders/jobs.ts`): a `build` or `ballast` given while
the yard works or rides, or `research` given while the station works, waits its turn in that one's queue
(`UnitView.jobs`: `JobView`s, next first; at most `JOB_LIMIT` jobs, the one at work included), checked
when given only for what can't change, and paid and checked again when it starts (impossible by then, it
is skipped with an `order_cancelled` line). Research short of points waits (`UnitView.jobWaiting`, said
once). Two levels of one upgrade may follow each other at one station; one upgrade at two stations at once
is refused. `cancelBuild`/`cancelResearch` with `job` 1, 2... take a waiting job off for nothing. A
Tender's `transfer` with `load` takes that much of a form from a Mothership's store, up to its room.
**The listening buoy** (step 11c, Part 4): `listening_buoy`, a structure the yard builds from heat. It
hears by its faint range alone (`KINDS.listening_buoy.stats.faintRange`, step 11e; its detection range is 0): a sighting within that of its surface, as the
Witness Frame does (a `signal_detected` event in its name, and `Signal`s from it in the snapshot), but a kind with no
detection range resolves nothing and sees no change, even with a sighting over it. It takes no orders of its own
and has no charge; in place it listens forever, drifting under gravity, and slows no clock (only work does).
Flying to its place it hears nothing: a structure senses only once placed (`senses` in `src/sim/kinds.ts`,
step 12), and the coverage drawing follows the same rule.

## Server → client

Besides the world's own messages: `slotSaved { slot, ok, tick?, skipped?, error? }` (an autosave
before any order is given is skipped) and `slots { slots: { browser?, auto? } }`, each `{ tick,
savedAt }`.

- **Every tick that advances:** a `snapshot` (units, resolved anomalies with evidence and
  live projection feed with the pair's clarity, watch time and the last `CLARITY_HISTORY.ticks` ticks of clarity
  history, bearing-only signals).
- **Orders say where each ship comes to rest** (`order.restAt`: a move's slot, an instrument's
  station). A group move spreads its ships evenly round the target, as close as their hulls
  allow without touching, and clear of every other ship's resting place.
- **Sightings come and go** (sectors with a `life`): each has `clock { left, rate }` (the share of
  its life left, and how fast it drains now: 1 unwatched, slower while ships work on it, never
  below 0.25; never seconds), drifts on that clock, sets `fading` near the end, and becomes
  `state: 'faded'` when gone. Events `anomaly_fading` and `anomaly_faded` (found sightings only;
  one nobody found fades without a trace). Its life is drawn (± `LIFE_SPREAD`) and stretched by its weight
  (build order step 10a): a heavy flow lasts 1.3 to 1.7 times a light shape (measured), so a ring that empties
  slowly hints at a weight and never measures it. One that holds others in a true orbit drains more
  slowly (the refill, rules v43, a game rule on top of fading): each companion multiplies `clock.rate`
  by `FEED.each` (`clock.fed`), and with `FEED.refillAt` or more its clock runs back up, empty to full in `FEED.refillSeconds` s
  (`clock.refilling`, `rate` 0); event `anomaly_no_longer_fading` when a fading one climbs back,
  saying no why. What circles it may be unfound, so a slowed ring is a clue; a fall through it, a
  negative weight or a ship never counts. `clock.held`: an Anchor holds its clock. One that coasts
  out of the galaxy becomes
  `state: 'left'` (event `anomaly_left`, found ones only). Instrument orders on a faded sighting or
  one that left are refused ("has faded", "has left the galaxy"); the logbook keeps both.
- **Forces (real vacuum gravity, `src/sim/physics.ts`):** every unit has `strain` (0..1, how
  much of its engines' thrust it spent last tick) and, when a Tender beams to it, `boost`
  (extra units/s²). Energy weighs (E/c²; build order step 11f), so what a
  ship carries (a store, a charge, a Mothership's docked ships and ballast) slows its engines; while
  that is 1% or more, it has `engines` (what its own engines give now, units/s²). A Tender has `beam {mode, to, drawing}`; an Anchor's order has
  `holds {time, place}`. Sightings carry `vel`. Never sent: masses (only a Gravimeter's
  weighing, as evidence `mass {value, sigma, orbits}`). Now and then a sighting weighs below zero (build
  order step 10a): it pushes the Gravimeter away, nothing orbits a push, and it is weighed by its fall
  alone, a `value` below zero, weak, with that reason; nothing else a player is sent tells the sign,
  and the sign is the sighting's, not its object's. A weight follows the long-run average of
  its motion, so it holds steady; a Flow Probe's reading carries `swing` (in the observation and
  `evidence.dynamics`): how much the energy of its motion swung while it watched (1: steady).
- **Soundings (build order step 9b):** `sense` sends a Gravimeter to rest at a point (where it is,
  or `target`) for a drift of `GRAVIMETER.sense.seconds` s on its own clock, engines off; its order shows phase `drifting`.
  A `sounding` message follows (`Sounding`: `pos`, `seconds`, `residual` in units/s², `size`,
  `sigma`, `unexplained` when the size is at least twice the error, `weighed` and `unweighed`): its
  fall less what the known masses give there (found sightings at their weighed values, below zero
  for one weighed so, every ship, and inside the rim its pull without the thin places: `rim: true`).
  What is left points along whatever nothing known accounts for, ahead if it pulls,
  behind if it pushes; one sounding can't tell which. Built only from what the player knows, plus
  the ship's own fall, so it names nothing hidden. An event `sounding` says it in words; `resync`
  carries every sounding so far.
- **Fixes on something unseen:** `snapshot.unseen` (`UnseenView[]`), the rules' deduction from the
  player's own soundings alone (`src/sim/unseen.ts`), never from the world. Soundings within
  `UNSEEN.window` s of a group's first are read together. Two unexplained ones whose lines cross give tier
  `fix`: `pos ± posError` (as of its newest sounding, allowing for `UNSEEN.drift` units/s of motion), `weight ±
  weightError`, `pushes`. Every sounding in the group must read what it predicts; one more makes it
  `confirmed`; otherwise `disagree` (more than one unseen mass, or it moved). A push is a body in
  Nullspace or a sighting of negative weight nobody has found (a ship sent there finds it if it is in
  our space); a pull is a sighting nobody has found. Its ids
  (`unseen-1`, …) are the player's own, never a hidden one. Event `unseen` when one appears or
  changes tier; agents read `geometrica.unseen()`.
- **The rim** (build order step 10a): far out, a steep pull, the same for every weight, turns back
  whatever coasts out slower than its escape speed (`RIM.escape` units/s, a little less at a few
  hidden thin places) and lets anything faster leave for good. It is never sent: a game's
  `welcome.layout` has no `edge`, and `getView().edge` is null (the force lab sends its own). Ships
  find it by going there. Event `edge_bounce` when a found sighting turns back from it ("turned back
  sharply, as if pulled from outside"), once until it is back inside; `anomaly_left` when one leaves.
  No order is refused for where it points, and no ship's engines climb it.
- **Rim soundings** (build order step 10b): `soundRim` sends a Gravimeter out along a way (its own
  bearing from the centre if none) until it feels the rim, back to rest just inside, then a throw
  outward with its engines off; its order shows phases `travel` and `measuring`. A `rimSounding`
  message follows (`RimSounding`: `direction`; `begins` and `at`, where the rim begins that way;
  `escape` ± `sigma`, the speed that would just leave there, units/s; `thin`, under 0.975 of the
  usual; `speed` and `climbed`, the throw). An event `sounding` says it in words; `resync` carries
  every one (`rimSoundings`); agents read `geometrica.rimSoundings()`. Only what the climb
  measured: never the rim's width or depth, nor where its thin places are.
- **The tow** (build order step 10b): an Anchor's `tow` is its Place with a destination, so its
  charge, crews and stalls are Place's. Its order shows `type: 'tow'` with `target`, and
  `orbitOf` when into orbit. Into orbit needs the core weighed above zero, and is refused nearer
  than where the core's pull, by that weighing, passes the tractor's strongest, and warned nearer
  than where it passes 0.45 of it (step 11e); the orbit's speed comes from the weighing too, so
  nothing reads a hidden weight. A tow warns when it may run the Anchor's charge dry (counting, since step 11's
  playtest, where its target will be when the Anchor reaches it, and its motion off the way, taken off first): roughly, from
  the weighing (`TOW_COST`: it holds against the pull about as near as it may, plus `TOW_COST.extra` of its
  engines (and never under `TOW_COST.least` of them in all), for `TOW_COST.seconds` plus the distance at `TOW.speed`; measured, it errs high), or, unweighed, that it
  can't tell. With `structureId` in place of `anomalyId` (step 11's playtest) it tows a structure in
  place the same way, by the weight its kind states; the order names it as `targetId`. It is refused
  for a ship, and for a structure docked or still flying to its place. It hovers no nearer than it
  would beside a sighting of 24 (`TOW.structureRadius`), so its pull on a small hull stays as gentle.
  The structure's path ahead says the Anchor takes or holds it.
- **Kinds, and structures** (build order step 11c, Part 1): each kind of ship is one definition in
  `src/sim/kinds.ts`: its stats, the orders it takes, and whether it is a unit or a structure. An
  order a kind doesn't take is refused ("Tender cannot do that (needs a gravimeter)"). A
  **structure** is flown one way: until it is in place it takes only `undock`, `move` and `stop`;
  at the end of its `move` it is in place (`UnitView.placed: true`, and an `order_completed` event
  says so). From then on its engines are off for good, it drifts under gravity unless something
  holds it, and it takes only its own orders. It never takes `follow` or `dock`. Refusals: "… is in
  place: a structure's engines are off for good", "… is a structure: it doesn't follow or dock". A
  scenario's unit may start `placed: true`. None of today's kinds is a structure; the research
  structure (step 11c, Part 3) is the first.
- **The Mothership** (build order steps 10b and 10c): built heavy (`KINDS.mothership.stats.mass`, and each docked
  ship's weight; its engines push the hull alone at `KINDS.mothership.stats.accel` u/s², so a fuller hold speeds up more slowly), it
  pulls as every ship does.
  `UnitView.dockedIn`: docked in that Mothership, so out of space (not drawn, sees nothing), its
  weight added to the Mothership's, every order but `undock` refused. Its `charge` (0..1) is
  spent by the thrust holding a ride's gap. A ride's order (`type: 'ride'`, `anomalyId`, `target`
  the target) has phases `travel`, `riding`, `flipping` (by itself when `flipIn` reaches nothing, or
  at once on `stopRide`; `progress` round the half circle), `slowing` and `leaving`, and
  `ride { speed, gap, from, toGo, flipIn }`. The riding Mothership and every ship docked in it count
  as at work on its partner (its `clock.rate` × `WITNESS_FACTOR` each). Events of type `ride`: the pair moving
  off, the flip, round the other side, letting go, out of charge; `cant_hold` if the gap
  can't be held (off its place by more than `RIDE.lost` of the gap, and not closing, for `RIDE.lostSeconds` s); `order_completed`
  once clear, saying how far from the point the partner came to rest. Slowing, it checks every tick
  where the pair would come to rest and eases off by letting the gap widen when it would stop short
  (step 11's playtest; `RIDE` in units.ts, measured in the ride sweep, `npm run sweep -- ride`); the
  flip goes as fast as its engines hold round the partner; a light partner is held farther out. A ride
  needs the player's own weighing below zero, and is refused if its push at the gap, by that weighing,
  passes its engines, or if even its slowest flip couldn't be held (the pair could never be brought to
  rest). It warns (step 11e) when the push passes 0.72 of them, when the pair can be held only below
  the speed it would reach (it flips early and glides the rest), when the flip throws the pair sideways
  at more than half its speed (it may come to rest short, or off to one side), when a move would end
  it (its partner flies on at speed),
  when holding the gap may take more charge than it has, and when its partner may fade before the
  pair comes to rest: by its clock (what `clock.left` shows, and how fast
  it drains), getting round to it at its rate now, then riding at the rate the Mothership and its
  docked ships give and slower still at speed (rules v53). While far from rest the ride steers back
  onto its line gently, and its place never swings round the sighting faster than `RIDE.swing` u/s.
  A crossing ride's order carries `goal { galaxy, target }`, the point chosen in the other galaxy;
  its `target` is the point in this frame the pair rides for, on the straight line the crossing
  carries to the goal.
- **Galaxies** (build order step 10c): the game is a universe of two galaxies on one clock, Sector
  01 and a second from its own seed (`galaxy-02`, its ids beginning `g2-`), `UNIVERSE.gap` beyond
  Sector 01's rim. Every `UnitView`, `AnomalyView`, event, `Sounding`, `RimSounding` and `UnseenView`
  carries its `galaxy`; the snapshot carries every galaxy's ships and sightings. A galaxy with none
  of the player's ships sleeps and catches up, exactly as live, when one arrives. Orders go to the
  galaxy holding the unit they name. The player's record (readings, events, the logbook, the field
  guide, designations) is one across galaxies. `welcome.galaxies` lists every galaxy, the first the
  player's start: `{ id, name, at, layout }`, `at` its centre (the first's at the origin), public as
  the landmarks are, so a crossing can be aimed; `layout` its own landmarks and light speed, never a
  rim's edge. Each galaxy, and the gap beyond its rim, is a frame of its own: a position means
  something only in its galaxy's (`frameOf(galaxy, home)` strips `:gap`). The HUD draws, picks and
  orders in the galaxy in view only; agents read `galaxies()` and `getView({ galaxy })`.
- **The path ahead** (build order step 10c, Part 5; `src/sim/pathAhead.ts`, read by the client, no
  rules change): where a sighting, or a structure in place (`UnitView.placed`, engines off; step 11g),
  will coast over the next `PATH_AHEAD.seconds` s (stepped as the sim steps sightings), or a riding pair's course
  to the point chosen, or that an Anchor holds or tows it, worked out from the player's view alone:
  weighed sightings at their weighing, every ship at its stated weight with what it carries (its store
  and charge over c², ballast, docked ships; step 11g) moving on as it moves now, the rim only where it
  was sounded (`welcome.layout.gravity` is the game's G). Notes in words name what it leaves out:
  sightings found near the way but not weighed, a rim not sounded where the way goes far out. The HUD
  draws it off, for the selected, or for everything that drifts (a setting); agents call
  `pathAhead(id)` for any sighting or ship (a ship under its own orders, or docked, has none).
- **Crossing** (build order step 10c): a ship past a galaxy's rim (its shell: `edge` + 10) moving
  out goes into the gap beyond it, tagged `<galaxy>:gap` (`sector-01:gap`) and in that galaxy's
  frame, where nothing pulls but the travellers. A ship's rim stops it unless it is flung faster
  than the speed that leaves there (40, a thin place's centre 31.8). A riding Mothership goes with
  every ship docked in it and its partner, once both are past. Sightings that leave by themselves
  still leave for good (`anomaly_left`). From the gap a traveller comes back in through the rim it
  left by, or, once as far out as the other galaxy and within `UNIVERSE.cone`° of the line to it, reaches that
  galaxy's rim on its near side, as far off its middle as it was off the line, and goes in at the
  speed it has, gaining what the rim's climb gives. Coming straight out of one galaxy's middle along
  the line reaches the other's middle; the cone spans its whole width. Elsewhere it carries on into
  empty space, unless a ride turns it back. Events of type `crossing`, in words: who left, and
  whether its line reaches a galaxy; who came back in; who reached a galaxy. Crossing into another
  galaxy ends every order but a ride (`order_cancelled`); into the gap and back, a move carries on.
  A crossing ride (`ride` with `galaxy`) is refused if the point can't be reached within the
  cone. It warns (step 11e) if holding the gap all the way would take more charge than the
  Mothership has (by the player's weighing: the steady hold, the half circle at the top speed, and
  `RIDE.perRim` of a charge for each rim), or if a rim sounding within `UNIVERSE.sounded`° of the way out says the
  pair would meet the rim slower than `UNIVERSE.margin` above the speed that leaves there. Its words say about how much charge it takes, and, with no
  sounding near the way out, that none is (naming the nearest sounding's angle off, if any).
- **Stalls:** a ship that gets no nearer its goal for `STALL.seconds` s, having been dragged against it by at
  least `STALL.against` of what its engines give (the rim, a deep well, a push), ends its order, event `cant_hold`. An
  idle ship overpowered for `STALL.holdSeconds` s says so once (`cant_hold`), and again only after `STALL.calmSeconds` s calm. Neither
  says whether it was a pull or a push.
- **Light speed** (`welcome.layout.lightSpeed`, units a second; `LAWS_01.c` in Sector 01; absent: none):
  nothing with weight reaches it; a push adds momentum, and speed only nears it. Agents read it as
  `getView().lightSpeed`. `UnitView.clock`: how fast a ship's clock runs against one far away at
  rest, present when `CLOCK_SHOWN` off or more: slow deep in a heavy pull or moving fast, fast where something
  pushes it away; its work takes that much longer, or ends that much sooner (travel runs on the world's clock, so a ship in flight loses nothing, though at 26
  units a second its clock runs 3% slow). It is the ship's own, so nothing hidden is told.
- **Changes** (an anomaly can change during its life; today, tides in a close pass make its motion
  run faster, and add a little weight): when one of your ships sees one (within its
  detection range of the surface, or at work on it), event `anomaly_changed`; every evidence slot
  it touched gets `changedSince` (the tick): kept, no longer used by the rules, replaced by any fresh
  reading; a confirmed discovery gets `changedSince` too, dated, never cleared; work in progress it
  would mix starts again. A change no ship sees sends nothing: readings carry only their age.
- **Shadows carry only what can be seen,** live and captured alike: points that overlap from
  the view arrive as one point (listed in `stacked`), with edges re-pointed and doubles
  dropped. A cloud (`kind: 'cloud'`) arrives as all its points, with `stacked` listing those
  where its parts meet; never which part a point is in. Nothing the view hides leaves the sim.
- **Every snapshot also carries the logbook:** entries (sightings the player filed as one
  thing) with pooled evidence, contradictions and state, plus counts seen / completed. Never
  how many sightings or objects exist.
- **Logbook events:** `linked` / `unlinked` (the player's guesses), `link_contradicted`, and
  `auto_linked` / `auto_split` when a confirmation files a sighting by itself.
- **Discoveries carry facets** (`Discovery.facets`): each measured property (dimensions, form,
  corners, edges, edge lengths, whether every corner is alike, distances between corners, motion,
  divergence) with its own tier, confirmed when every reading behind it is good. A confirmed
  discovery also has `kind` (what no reading can tell apart, as one string; confirmations of
  different kinds file apart) and `firstOfKind`, plus `foundAt`. A logbook entry carries
  `facets` from its pooled readings, always provisional. A discrete shadow reading carries
  `lengths`, `sameCorners` and `spectrum` (every distance between the corners seen). A cloud's
  reading carries `parts` (as seen), `apart`, and, only when its parts stand apart, `partSize`
  and `dimension` (the dimension it fills); its facets add `parts`, `partSize` and
  `fillDimension`.
- **As things happen:** `event`, `observation`, `sounding`, `discovery` and `fieldNote` messages. The
  `welcome` says how many notes each field-guide page has; note text arrives only as notes
  unlock. Locked notes never leave the server.
- **Never sent:** hidden anomaly specs. This is enforced by
  `tests/session.test.ts › never leaks a hidden spec`.

## The force lab (dev server only)

`{ kind: 'lab', op }` asks the host to load a scenario, change the laws, step, edit the running
world (`edit`: add, remove, set a position or a velocity, put a sighting on a circular orbit about
what it orbits (`orbit`, worked out from the world as the edit applies), set a sighting's clock, resize, set
its rate numbers, keeping its place in its motion (`motion`: only numbers a family marks as rates, `src/sim/labRates.ts`), make it a body of a rule family with given numbers (`rule`, `src/sim/ruleFamilies.ts`), clear;
the clock runs on; a body that isn't there or a number that isn't one is refused), give the world as
it stands as a scenario (`{ kind: 'labScenario', purpose, scenario }`, for Undo and Save as), or
forget what was learned about a sighting changed in itself (`{ kind: 'labForget', anomalyId }`,
after a resize, new rates or a new rule: the client drops its observations and discovery), or
report the truth (`{ kind: 'labState', state }`: masses, pulls, clock rates, a field of pulls, free-fall
paths), or one sighting's hidden truth (`{ kind: 'labTruth', anomalyId, truth }`: what perfect
instruments would record now, graded by the game's own bars, and what the rules would make of
it; the lab shows it marked as hidden truth, never as a discovery). With `truthShadows` on, a lab
world's snapshots draw each sighting whose truth is known from its clearest view
(`AnomalyView.labTruth`), and the agent API leaves those out of `shadow`. Build order step 9 adds
two edits, `layer` (move a sighting into Nullspace or back; ships at work on it are released) and
`sign` (make its weight negative or positive; a weighing or a Place in progress on it is released),
and a view op, `layerView` (`'real'`, `'null'` or
`'both'`): which sightings a lab world's snapshots carry. In a lab world, outside the Realspace
view, a sighting's view is marked `labLayer: 'null'` or `labNegative: true`; a game world never
sets either. `labState` carries each body's `layer` and `negative`, the layer view, and `totals`
(momentum and energy for each layer and together, with their drift). Two more edits make and
stop runaway pairs: `partner` (`{ id, newId, offset }`: a copy of a sighting as Save as writes it,
its weight's sign turned so the two weights match exactly, placed `offset` from it in its layer,
moving as it moves) and `swap` (`{ a, b }`: two sightings trade places, each keeping how it moves).
The spawn settings may carry `nullspace` (`on`, `minAlive`, `maxAlive`, `spawnEvery`, `radius`):
Nullspace's own spawner, whose sightings are named `null-…` and which runs only in a lab world,
while spawning is on and the push between layers isn't 0. Build order step 10a adds `lifeWeight`
(how much its weight stretches a sighting's life; absent: 0) and `negative` (`on`, `share`,
`most`: the share of Realspace's arrivals that weigh below zero, and the most alive; absent: none),
and the edits `edge` (where the rim begins; bodies already past it stay) and `rim` (`escape`,
`width`, `thin`). A lab world's `welcome.layout.edge` says where its rim begins, and `totals`
keep what sightings that left carried off. The host answers only on the dev server (`import.meta.env.DEV`), and a built game
contains none of it. See `lab/README.md`.

## `window.geometrica` (AI players)

`help()` (which describes the rest), `ships()`, `getView({galaxy?})`, `galaxies()`, `order(cmd)`,
`setSpeed(x)`, `wait(ticks)`, `save(slot?)`, `load(slot?)`, `slots()`, `newGame(seed?)`,
`pathAhead(id)`, `soundings()`, `rimSoundings()`, `unseen()`, `observations(id?)`, `discoveries()`,
`findDiscoveries(filter)`, `plate(id)`, `logbook()`, `fieldGuide()`, and `version`.

**Found from the page alone,** for an agent that reads only the browser: a line in the page's text
(`#agent-note`, read by screen readers and page readers, not drawn on screen) and the same line in
the console at startup name `window.geometrica` and `help()`; the Help window says so too. A script
reaches it only in the page's own context: a browser tool that runs scripts in a sandbox, as
extensions do, shares the page's text but not its variables, and finds `window.geometrica`
undefined (it can still play through the HUD). In a watching tab (`?watch`) it reads: orders,
saves, loads and new worlds are refused at once.

`findDiscoveries({dimensions?, form?, motion?, corners?, edges?, edgeLengths?, sameCorners?, parts?,
confirmed?, firstOfKind?})` returns the discoveries holding every field given: the same rule as the
logbook's filter row (`src/shared/facets.ts`).

It's the same protocol and the same masked view as the HUD. Every observation carries its `tick`:
(`getView().tick` − `tick`) ÷ 10 is its age in game seconds, the age the HUD shows in each
reading's tooltip. A minimal agent:

```js
const g = window.geometrica;
g.setSpeed(4);
const v = g.getView();
const s = v.signals[0];                     // a bearing, no distance
const wf = v.units.find(u => u.id === 'wf-1');
await g.order({ type: 'move', unitIds: v.units.map(u => u.id),
                target: wf.pos.map((x, i) => x + s.bearing[i] * 250) });
await g.wait(100);                          // until something resolves, then deploy instruments
```
