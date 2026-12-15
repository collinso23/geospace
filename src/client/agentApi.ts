import { AUTOSAVE_SECONDS, CLARITY_HISTORY, CLOCK_SHOWN, ENERGY_FORMS, SPEEDS, frameOf, type ClientMessage, type Command, type SaveSlot } from '../shared/protocol';
import { TICK_HZ } from '../shared/version';
import { MAX_SEED_LENGTH } from '../shared/seeds';
import { matchDiscovery, type FacetFilter } from '../shared/facets';
import { ANCHOR, GRAVIMETER, LAUNCH, RIDE, TENDER, TOW, UNIT_STATS } from '../sim/units';
import { KINDS, KIND_LIST, KIND_NAME, buildCost } from '../sim/kinds';
import { ENERGY, RESEARCH, fmtEnergy, fmtKeep } from '../sim/economy';
import { UPGRADES, UPGRADE_IDS } from '../sim/research';
import { YARD, buildSeconds } from '../sim/yard';
import { FORMS, MINING } from '../sim/mining';
import { ANCHOR_FACTOR, FEED, LIFE_SPREAD, RATE_FLOOR } from '../sim/lifecycle';
import { SURVEY } from '../sim/instruments/survey';
import { CLEAR, WATCH_SECONDS } from '../sim/instruments/projection';
import { PATH_AHEAD } from '../sim/pathAhead';
import { UNIVERSE } from '../sim/crossingRules';
import { RIM } from '../sim/physics';
import { LAWS_01, LIFE_01 } from '../content/rules01';
import { aOrAn, andList, durationWords, everyWords, shareWord, timesWord, upperFirst } from '../shared/words';
import { KIND_CLIENT } from './kinds';
import { JOB_LIMIT, QUEUE_LIMIT } from '../shared/queue';
import { shipPages } from './ui/shipGuide';
import { pathAheadFor } from './pathAheadView';
import type { ClientStore, StoreEvent } from './store';

// The AI-player surface. It speaks the same protocol as the human UI and sees exactly the
// same masked view — an agent can't learn anything a human player couldn't.

// The help's facts, each read from where the game defines it (CLAUDE.md › One source for every game fact).
const K = KIND_NAME;
/** Light speed in the game's galaxies, and a unit of weight's worth of energy (E = mc²). */
const C = LAWS_01.c;
const C2 = C * C;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const round2 = (x: number) => Math.round(x * 100) / 100;
/** The Anchor's tractor at its strongest on a small sighting: G × its weight ÷ (the sighting's size + how near it hovers)². */
const TRACTOR = (LAWS_01.G * UNIT_STATS.anchor.mass) / (TOW.structureRadius + ANCHOR.closest) ** 2;
/** Which motion gives which form. */
const FORM_WORDS = ENERGY_FORMS.map((f) => `${f} from ${FORMS[f].words}`).join(', ');
/** What the yard asks for a few kinds. */
const COST_EXAMPLES = (['witness_frame', 'miner', 'anchor'] as const).map((k) => `${aOrAn(K[k])} ${fmtEnergy(buildCost(k, C))}`).join(', ');
/** Every upgrade's levels. */
const UPGRADE_LEVELS = UPGRADE_IDS.map((id) => `${UPGRADES[id].label}: ${UPGRADES[id].levels.map((l) => fmtEnergy(l.value)).join(', ')}`).join('; ');

/** The charges that refill only docked in the Mothership, from KINDS (its own ride charge refills while it isn't riding). */
function dockedCharges(): string {
  const docked = KIND_LIST.filter((k) => KINDS[k].charge && !KINDS[k].home);
  return andList(docked.map((k, i) => `the ${KINDS[k].name}'s (${fmtEnergy(KINDS[k].charge!.full)} ${KINDS[k].charge!.form}${i === 0 ? ' a full charge' : ''})`));
}

export const HELP = `GEOMETRICA · prototype 2 — agent interface (window.geometrica)

You command a fleet of ships in a universe of galaxies (galaxies() lists them). Distortions ("anomalies") hide
objects whose true nature is unknown. Gather three kinds of evidence per anomaly; deterministic rules then
classify it and reveal what it is.

Read:
  getView()            → tick, speed, units (id, kind, galaxy, pos, order), anomalies (galaxy,
                         evidence, discovery), signals (bearing-only), recentEvents, edge (the
                         map's edge, from the centre), lightSpeed (units/s: nothing reaches it).
                         Every galaxy's ships and sightings, each in its own galaxy's frame
  getView({galaxy})    → only what is in that galaxy and the gap beyond its rim (one frame)
  galaxies()           → every galaxy: id, name, at (its centre; the first's at the origin, so
                         another's direction is where to aim a crossing), lightSpeed, units (ids
                         of your ships in it), inGap (ids in the gap beyond its rim)
  observations(id?)    → full instrument readings, optionally for one anomaly. Each has a tick:
                         (getView().tick − tick) / ${TICK_HZ} is its age in game seconds, the age the
                         HUD shows in each reading's tooltip
  soundings()          → the ${K.gravimeter}'s soundings of the pull, oldest first (see sense below)
  rimSoundings()       → its rim soundings, oldest first: direction, begins (distance from the
                         centre), at, escape ± sigma (units/s), thin, speed, climbed
  pathAhead(id)        → a sighting's path ahead, a structure's in place, or a riding pair's, from your view
                         alone, as the HUD draws it: kind ('coast': ${durationWords(PATH_AHEAD.seconds)}, a point a
                         second; 'ride': its straight course to the point; 'held': ${aOrAn(K.anchor)} has
                         it), points, notes (what it shows and leaves out), unweighed (found near
                         the way, their pull left out). It counts the sightings you weighed, your
                         ships moving on as they move now, and the rim where it was sounded; else
                         {id, none} saying why there is none
  unseen()             → fixes on something unseen, the rules' deduction from your soundings
                         alone: tier 'fix' (two lines cross), 'confirmed' (another agrees) or
                         'disagree'; pos ± posError, weight ± weightError, pushes (a body in
                         Nullspace, or an unfound sighting below zero) or pulls (a sighting nobody
                         has found), text, soundingIds, unweighed
  discoveries()        → classified anomalies: facets, kind, firstOfKind; a confirmed one
                         reveals its identity
  findDiscoveries(filter) → discoveries holding every facet asked for (see Facets below)
  plate(anomalyId)     → the anomaly's plate as an SVG string
  logbook()            → your logbook: entries (sightings you filed as one thing) with pooled
                         evidence, contradictions, state; counts seen / completed
  fieldGuide()         → field-guide pages (how many notes each) and the notes you unlocked

Act (all orders are high-level and take game time):
  Queues (step 11's playtest): every order that gives a ship something to do takes queue: true,
  which adds it to the end of each named ship's queue (getView().units[].queue: each one's type, and
  its target, anomalyId or targetId); it starts once the ship has nothing left to do, the order
  before it ended for any reason, checked again then: impossible by then, it is skipped with a line
  (event order_cancelled) and the next starts. Without queue, an order replaces what the ship does
  and clears its queue, as stop does. Checked when given, a queued order is refused only for what
  can't change (the ship's state now, such as docked or its charge, waits for its start); its reply
  says where it is in the queue, and whether the order before it ends by itself (a hold, a follow
  don't). A docked or launching ship's queue waits; an order naming two or more ships starts once
  each has it next and nothing to do. Orders that act at once (build, convert, research...) aren't
  queued, nor is a crossing ride. A ship's queue holds at most ${QUEUE_LIMIT} orders. A structure flies
  once: a move queued after its flight is refused (a docked one's queued move is its flight), and in
  flight it senses nothing until it is placed.
  order({type:'move', unitIds:[...], target:[x,y,z], formation:'even'})   formation is optional
                                                 (even spacing is the default): several ships spread
                                                 round the target as close as their hulls allow without
                                                 touching, clear of where every other ship will rest
                                                 (unit.order.restAt); a lone ship lands on the target
                                                 unless another ship rests there
  order({type:'stop', unitIds:[...]})
  order({type:'follow', unitIds:[...], targetId, formation:'even'})   each takes a place beside
                                                 targetId (as a move would place it) and keeps it as
                                                 that ship flies, until given another order
                                                 (unit.order {type:'follow', targetId}); a ship
                                                 can't follow its own follower
  order({type:'scan', unitId:'wf-1', anomalyId, depth:'quick'|'deep'})   ${K.witness_frame} ·
                                                 dimension; deep = closer + longer, hears faint directions.
                                                 A quick scan reads good when nothing sat at the edge
                                                 of hearing (it ruled a missed direction out); else
                                                 weak, saying a deep scan can tell
  order({type:'projectionScan', unitIds:['ps-1','ps-2'], anomalyId, depth:'quick'|'deep'})
                                                 ${K.parallax_scout}s · survey: the pair finds a clear view by itself,
                                                 reading the clarity meter warmer or colder, and
                                                 captures the first good reading, then lets go.
                                                 quick (default): up to ${SURVEY.quick.views} views, a path captured
                                                 as soon as it is clear; deep: up to ${SURVEY.deep.views}, a clear
                                                 path watched ${WATCH_SECONDS} s first. Out of views, it keeps
                                                 the clearest it saw (weak, saying why). A later
                                                 survey here starts from the clearest view so far.
                                                 unit.order.survey: {depth, view, of, clearest,
                                                 watching}. A new projectionScan on the pair starts
                                                 a fresh survey. anomaly.pair shows its clarity and
                                                 watchedSeconds live.
  Shadows arrive as seen: points that overlap from a view are one point (shadow.stacked lists
  those spots), in the live view and in captures alike. A cloud (shadow.kind 'cloud') arrives
  as all its points; shadow.stacked lists the points where its parts meet. Its parts can be
  counted, and their size read, only from a view where they stand apart. Clarity 0..1
  says how cleanly a view separates the parts, measured against the shadow's own spacing;
  ${CLEAR} or more shows as clear on the meter, and about one random view in three gets there.
  A crowded view can mislead: a moving path may seem to close when it doesn't. A path also
  needs a long watch before it can show whether it returns. anomaly.pair.history holds the
  last ${CLARITY_HISTORY.ticks / TICK_HZ} s of clarity there ({tick, clarity, view}; view steps when the view moved).
  Sightings come and go: each lasts a while on its own clock and then fades (the heavier, the
  longer, a little: a heavy flow lasts about 1.3 to 1.7 times a light shape, and each varies ±${pct(LIFE_SPREAD)},
  so how long one lasts only hints at its weight). anomaly.clock.left
  is the share of its life left (0..1) and clock.rate how fast that drains now: 1 unwatched,
  slower while ships work on it from their stations (each one slows it a little, with
  diminishing returns), never below ${RATE_FLOOR}. Holding others in a true orbit slows it too: each
  companion multiplies clock.rate by ${FEED.each} (clock.fed), and with ${FEED.refillAt} or more its clock runs back up, empty to
  full in ${durationWords(FEED.refillSeconds)} (clock.refilling, rate 0; event anomaly_no_longer_fading once a fading one climbs
  back). What circles it may be unfound; a fall through it, a negative weight or a ship never
  counts. clock.held: ${aOrAn(K.anchor)} holds its clock. Space is a vacuum: a sighting coasts in slowly and
  keeps its speed, curved only by gravity (every sighting pulls on the others); watching slows
  its clock, not its motion. Instrument ships follow it. Far out the galaxy has a rim, never shown
  (getView().edge is null in the game; the force lab gives its own): a steep pull, the same for
  every weight, turns back whatever coasts out slower than its escape speed (a found one turning
  back: event edge_bounce) and lets faster leave for good (event anomaly_left, state 'left'). No
  ship's engines climb it. Any move is accepted; a ship that gets no nearer, dragged harder than
  its engines can push (the rim, a deep well, a push), ends its order and says so (event
  cant_hold), as does an idle ship that can't hold its place. A ship flung out faster than the rim
  lets out, or a riding ${K.mothership} with its partner and docked ships, crosses into the gap beyond
  (galaxy '<galaxy>:gap', in that galaxy's frame; nothing pulls there but the travellers): it
  comes back in through the same rim, or, within ${UNIVERSE.cone}° of the line to the other galaxy and as far out
  as it, reaches that galaxy's rim and goes in (events crossing, in words; crossing into another
  galaxy ends every order but a ride).
  Anomalies can change during their life. When one of your ships sees it (event anomaly_changed),
  each evidence slot it touched gets changedSince (the tick): a reading from before the change,
  kept but no longer used by the rules, and replaced by any fresh one; a confirmed discovery gets
  changedSince too (it is never cleared). Work in progress it would mix starts again. A change no
  ship sees leaves no mark: readings carry only their age.
  fading: true near the end; state 'faded' once gone, 'left' if it left the galaxy (instruments are
  refused, the logbook keeps it). New sightings keep appearing, found by bearing as before.
  Gravity: everything with mass pulls everything else; nothing slows for free, so ships brake
  and hold position by thrust. A ship's engines give at most stats.accel units/s² (thrust ÷
  mass), less while it carries a load: energy weighs (${fmtEnergy(C2)} a unit of weight), so a full store
  slows it, and unit.engines says what they give then. unit.strain (0..1) is the share it spent
  last tick, against gravity and to steer. Pulled
  harder than its engines can give, a ship slides off its station: readings taken while off
  station are weaker and say why. Light speed (getView().lightSpeed, ${C} in the game) limits everything: a
  push adds momentum, and speed only nears it; stats.maxSpeed is how fast a ship closes on where it
  is going under its own power, on top of that place's own speed when it moves (a ship it follows,
  say). Deep in a heavy pull, or moving fast, a ship's clock runs slow, and where something pushes
  it away it runs fast: unit.clock (present when ${pct(CLOCK_SHOWN)} off or more) is its rate, and its work takes
  that much longer, or ends that much sooner. Sightings pull far harder than ships, and not all alike.
  Now and then a sighting weighs below zero (about ${pct(LIFE_01.negative!.share)} of arrivals, at most ${LIFE_01.negative!.most} alive at
  once): it pushes everything away and is still pulled by
  everything, so it falls toward what it pushes and chases it off. Most ships are too light to draw
  it; an idle ${K.anchor} (built heavy) beside a heavy one is chased off, and holding its place the ${K.anchor}
  keeps it still. Nothing gives the sign away before a weighing, and the sign is the sighting's own:
  another sighting of the same object may weigh above zero.
  order({type:'probe', unitId:'fp-1', anomalyId})                ${K.flow_probe} · dynamics
                                                 evidence.dynamics.swing: how much its motion's
                                                 energy swung while watched (×; 1: steady). Weight
                                                 follows the long-run average, so it doesn't swing.
  order({type:'stabilize', unitId:'anc-1', anomalyId, time?, place?})   ${K.anchor} · goes beside a
                                                 sighting and holds it while its charge lasts
                                                 (unit.charge 0..1). time (default true): its clock
                                                 ×${ANCHOR_FACTOR}, never below ${RATE_FLOOR} overall; a full charge holds
                                                 the clock about ${durationWords(ANCHOR.drainSeconds)}. place (default true): a
                                                 gravity tractor, hovering where its own mass pulls
                                                 the sighting to rest, then circling far out so its
                                                 pull mostly cancels; drains with the thrust spent
                                                 (a full charge is about ${durationWords(ANCHOR.placeSeconds)} at full thrust).
                                                 Both false: it follows, free (phase 'following').
                                                 Refills over about ${durationWords(KINDS.anchor.charge!.seconds)} while not holding; it
                                                 needs ${shareWord(ANCHOR.minCharge)} to start a hold, and lets go when empty
  order({type:'setAnchor', unitId:'anc-1', time, place})   switch its holds while it is with a
                                                 sighting; its order.holds shows them (ends a tow)
  order({type:'dock', unitIds, mothershipId:'ms-1'})             Ships dock in the ${K.mothership}:
                                                 each flies to it and docks; docked (unit.dockedIn)
                                                 it does nothing, sees nothing, refuses every order
                                                 but undock, and rides as part of its weight
                                                 (${fmtEnergy(UNIT_STATS.mothership.mass)} built heavy, and each docked ship's own;
                                                 its engines push the hull alone at ${UNIT_STATS.mothership.accel} u/s², so a
                                                 fuller hold speeds up and brakes more slowly).
  order({type:'undock', unitIds})                                 docked ships come out beside it,
                                                 moving with it.
                                                 Each then launches (unit.launching): straight out
                                                 until the ${K.mothership}'s pull takes ${shareWord(LAUNCH.share)} of its
                                                 engines or less (step 11's playtest); an order given
                                                 meanwhile waits, and its reply says so.
  order({type:'ride', unitId:'ms-1', anomalyId, target, galaxy?}) The ${K.mothership} rides a sighting
                                                 you have weighed below zero to target: it parks
                                                 beyond it that way (hull ${RIDE.standoff} out from its surface),
                                                 and the two speed up that way together at about
                                                 G × its weight ÷ gap² (a weight below zero falls
                                                 toward one above zero, which it pushes away). Its
                                                 engines hold the gap, spending charge (unit.charge)
                                                 by the thrust; out of charge, the pair parts.
                                                 order.ride: speed, gap, from (along the way since it
                                                 began), toGo (to the point, along the way), flipIn
                                                 (riding: how much farther before it flips by itself,
                                                 a half circle round its partner at up to ${RIDE.flipSpeed} u/s,
                                                 slower round a heavy one; then the pair slows, and it
                                                 lets go at the point and backs away ${RIDE.clear}). Slowing,
                                                 it checks every tick where the pair would come to
                                                 rest, and eases off (lets the gap widen) when it
                                                 would stop short; its last words say how far from
                                                 the point the partner came to rest. A light partner
                                                 is held farther out. The riding ${K.mothership} and every
                                                 ship docked in it count as at work on its partner.
                                                 Refused if its push at the gap passes its engines, or
                                                 the slowest flip couldn't be held (by your weighing:
                                                 the pair could never be brought to rest). Warned
                                                 (its note, and a warning line) if its partner may
                                                 fade first: its clock (the share left, and how fast
                                                 that drains, slower riding and at speed) against the
                                                 ride's time; if holding the gap may take more charge
                                                 than it has; if its push passes ${round2(RIDE.heavyShare * RIDE.most)} of its engines;
                                                 if the pair can be held only below the speed it
                                                 would reach (it flips early and glides); or if the
                                                 flip throws the pair sideways at ${RIDE.throwShare} of its
                                                 speed or more (short rides beside a heavy ${K.mothership}): it may
                                                 come to rest short of the point, or off to one side.
                                                 A move order ends a ride, warned: its partner flies
                                                 on at the pair's speed.
                                                 galaxy (the other one's id): target is a point in
                                                 it, and the ride crosses (order.goal); refused
                                                 outside the ${UNIVERSE.cone}° cone; warned short of charge for the
                                                 way (by your weighing; the order says about how much:
                                                 the steady hold, the half circle at speed and the
                                                 two rims), or too slow to get out where a rim
                                                 sounding within ${UNIVERSE.sounded}° of the way out says.
  order({type:'stopRide', unitId:'ms-1'})                         riding: it flips at once, and the
                                                 pair slows to rest wherever that takes it.
  order({type:'tow', unitId:'anc-1', anomalyId, target, orbit?})   ${K.anchor} · tows a sighting:
                                                 pulls it by gravity toward target at up to ${TOW.speed} u/s
                                                 and holds it there (order.type 'tow' until then).
                                                 orbit (a found sighting you weighed above zero):
                                                 onto a round orbit about it, as far out as target,
                                                 then lets go; refused too near, where it pulls
                                                 harder at your weighing than the ${K.anchor} can (warned
                                                 nearer than where it pulls ${TOW.orbitShare} of that), or for a
                                                 sighting you weighed below zero (it would chase
                                                 what it circles off). Warned when the tow may run
                                                 its charge dry: roughly, by your weighing, or that
                                                 it can't tell, unweighed.
                                                 The tractor pulls about ${TRACTOR.toFixed(1)} u/s² whatever it
                                                 weighs; a heavy one costs far more charge.
  order({type:'tow', unitId:'anc-1', structureId, target, orbit?}) ${K.anchor} · tows a structure in place
                                                 (placed: true) the same way, to bring one that has
                                                 drifted back, and holds it (the order's targetId
                                                 names it). Its weight is stated, so nothing needs
                                                 weighing. Refused for a ship, or a structure still
                                                 docked or on its way to its place.
  order({type:'weigh', unitId:'gm-1', anomalyId})                ${K.gravimeter} · weighs a sighting:
                                                 a short free fall beside it (a rough mass), then one
                                                 timed orbit (Kepler's third law). An orbit slower than
                                                 ${durationWords(GRAVIMETER.maxOrbitSeconds)} isn't flown (the fall's mass, weak); other
                                                 masses pulling there make it weak too (the reason
                                                 says how much of that was your own ships), and so
                                                 does a value within ${timesWord(GRAVIMETER.eitherSide)} its ± of zero (its sign
                                                 isn't sure). Now and
                                                 then a sighting weighs below zero: it pushes, the fall goes
                                                 outward, nothing orbits it, and the value is below
                                                 zero (its fall alone, weak). Result in
                                                 evidence.mass {value, sigma, orbits}: evidence
                                                 to read and compare, not used to classify.
  order({type:'sense', unitId:'gm-1', target?})                ${K.gravimeter} · senses the pull at a
                                                 point (where it is, or target): to rest, then a
                                                 ${GRAVIMETER.sense.seconds} s drift with engines off; its fall less what
                                                 the known masses give there (found sightings at
                                                 their weighed values, every ship, and inside the
                                                 rim its pull without thin places: rim: true).
                                                 soundings(): residual (units/s²), size, sigma,
                                                 unexplained (size ≥ ${GRAVIMETER.sense.unexplained} sigma), pos, weighed, and
                                                 unweighed (their pull is in the residual). Whatever
                                                 gives a residual lies along its line: ahead if it
                                                 pulls, behind if it pushes; one can't tell which.
  order({type:'soundRim', unitId:'gm-1', direction?})            ${K.gravimeter} · sounds the rim:
                                                 out along direction (its bearing out from the
                                                 centre if none) until it feels the rim, to rest
                                                 just inside, then a throw outward at its top speed,
                                                 engines off. rimSoundings(): where the rim begins
                                                 that way and the escape speed there ± ${GRAVIMETER.rim.sigma}; under
                                                 ${round2(GRAVIMETER.rim.thinShare * RIM.escape)} (the usual ${RIM.escape}) is a thin place.
  order({type:'beam', unitId:'tnd-1', mode:'wide'|'narrow'|'off', targetId?})   ${K.tender} · beams
                                                 power (ion drives push harder with more power).
                                                 wide: shared among every ship within ${TENDER.wideRange} of it;
                                                 narrow: all to targetId, up to ${TENDER.narrowRange} away, and the
                                                 ${K.tender} follows targetId so it stays in reach (off or
                                                 wide ends that follow). A setting, not an order: it
                                                 can move while it beams. unit.beam
                                                 {mode, to, drawing}; a receiver's unit.boost is the
                                                 extra acceleration it can give. Ships draw only what
                                                 they need beyond their own engines; that drains the
                                                 ${K.tender}'s charge, which refills while nothing draws.
  order({type:'link', anomalyId, entryId})       logbook: file a sighting under an entry — your
                                                 guess that both are one thing (instant, even paused)
  order({type:'unlink', anomalyId})              give a linked sighting an entry of its own again
  Refused when a confirmation already settles it: two sightings confirmed as the same thing
  stay together, and sightings confirmed as different things can't share an entry.
  → each returns Promise<{ok, error?, note?}>; note: what an accepted order says beyond its
    chronicle line's start (a crossing ride: its charge and the rim, at once; any ride: ships still
    on their way to dock in its ${K.mothership}, not yet aboard, since the ride won't wait for them), and
    what it may fall short of: an order is refused only when the rules make it impossible; one that
    may fall short on charge, life left, time, distance or room goes ahead, and its note says what
    and why, from your own view (a chronicle event of type 'warning' says the same)

Saves (the World window's own: the whole world at a moment, kept by the game's server and never
sent to you; opening the game picks up its autosave, taken every ${everyWords(AUTOSAVE_SECONDS)}, if there is one):
  save(slot?)    → Promise<{ok, tick?, skipped?, error?}>   slot 'browser' (default) or 'auto' (the
                   autosave, skipped before any order); a force-lab world is never saved
  load(slot?)    → Promise<{ok, tick?, error?}>   that save's world, at once
  slots()        → Promise<{browser?, auto?}>     each save's tick and time (savedAt)
  newGame(seed?) → Promise<{ok, tick, error?}>    a new world: with a seed (at most ${MAX_SEED_LENGTH} characters),
                   that seed's world, the same every time, marked custom (getView().customSeed);
                   without, a fresh seed, kept hidden

Energy (build order step 11a; a new game has an economy, the lab's worlds only if set):
  The ${K.mothership}'s store holds energy in three forms (getView: its unit's stores {spin, rhythm,
  heat}): spin up to ${fmtEnergy(ENERGY.capacity.spin)}, rhythm up to ${fmtEnergy(ENERGY.capacity.rhythm)}, heat up to ${fmtEnergy(ENERGY.capacity.heat)}; a new game starts
  with ${fmtEnergy(ENERGY.start.spin)} / ${fmtEnergy(ENERGY.start.rhythm)} / ${fmtEnergy(ENERGY.start.heat)}. Its reactor makes ${ENERGY.reactor} heat a second. Spin and rhythm come
  mainly from mining light sightings (a shape gives hundreds of spin over its life, a torus hundreds
  of rhythm); heat from chaos and the reactor. Stored energy weighs E/c² (${fmtEnergy(C2)} a unit of weight),
  so it counts in the ${K.mothership}'s pull and its ride. The fleet's charges are drawn from it:
  ${dockedCharges()} refill while docked in the
  ${K.mothership}, the ${K.mothership}'s ride charge (${fmtEnergy(KINDS.mothership.charge!.full)} ${KINDS.mothership.charge!.form}) while it isn't riding; an empty store
  refills nothing. Out in the field ${aOrAn(K.tender)} refills its own charge from the ${KINDS.tender.charge!.form} it carries, and
  tops up others (transfer below).
  order({type:'convert', unitId, from, to, amount})   from one form to another, over time, at a loss
                   (unit.converting {from, to, left, done} while under way): it takes in at most ${ENERGY.convertRate.heat}
                   heat, or ${ENERGY.convertRate.spin} spin or rhythm, a second; spin ↔ rhythm keeps ${fmtKeep(ENERGY.keep.spin.rhythm)}, either → heat
                   keeps all, heat → either keeps ${fmtKeep(ENERGY.keep.heat.spin)}; the rest is radiated away; it stops when
                   the store it fills is full; a new one replaces one under way
  order({type:'mine', unitId, anomalyId})   the ${K.miner} (build order step 11b), on a sighting you
                   have confirmed (refused otherwise, and for one you weighed below zero): to its
                   working range (as close as its engines hold against the pull, ${shareWord(1 - MINING.hold)} to
                   spare), tuning (${MINING.tuneSeconds} s),
                   then drawing its motion by tides into its store (unit.stores; at most ${fmtEnergy(KINDS.miner.carry!)} in
                   all): ${FORM_WORDS}. order.mine {form, rate a second, gathered}. The sighting slows, weighs a
                   little less and lasts a little less; readings after a noted change are marked.
                   Stopped (store full, too slow, or stop) beside a sighting whose pull set its
                   range, it first backs out (phase clearing) to where the pull takes ${shareWord(MINING.clear)} of
                   its engines, and lets go once behind the sighting as it goes.
                   It stops when its store is full or the draw is too slow; docked, it unloads
  order({type:'transfer', unitId, targetId})   the ${K.tender}: alongside ${aOrAn(K.miner)} it takes its store,
                   alongside the ${K.mothership} it unloads into it, alongside ${aOrAn(K.anchor)} or ${aOrAn(K.tender)} it
                   tops up its charge from its ${KINDS.tender.charge!.form}; ${fmtEnergy(ENERGY.transferRate)} a second; it carries up to ${fmtEnergy(KINDS.tender.carry!)}
  order({type:'build', unitId, kind})   the ${K.mothership}'s yard (build order step 11c, Part 2): builds a
                   ship of that kind from heat, its weight × c² (${fmtEnergy(C2)} heat a unit of weight: ${COST_EXAMPLES}), at ${fmtEnergy(YARD.rate)} heat a
                   second and at least ${YARD.least} s (unit.yard {job, kind, name, done, need, left,
                   waiting}); done, it is docked in the ${K.mothership} (${KINDS.witness_frame.tag}-2, ${K.witness_frame} 2) with its
                   charge full. Given while the yard works or rides, it waits its turn in the yard's queue
                   (unit.jobs, next first; up to ${JOB_LIMIT} jobs with the one at work), paid and checked again when
                   it starts; short of heat it goes ahead, warned, and waits for heat; refused at the
                   ${UPGRADES.fleet.label.toLowerCase()} (getView().fleetLimit, ${YARD.fleetLimit}: every ship and structure in every
                   galaxy, counting one being built; its refusal, and a chronicle line when a
                   build brings the fleet to it, name the research that raises it). It can't
                   ride while building
  order({type:'ballast', unitId, amount})   above 0 builds that much dead weight into the hold
                   from heat (${fmtEnergy(C2)} a unit, ${shareWord(YARD.rate / C2)} a unit a second), below 0 clears it back to heat
                   (what the store has no room for radiates away, and the order warns how
                   much); clearing what unit.ballast shows clears all of it. unit.ballast. The hull and hold
                   (docked ships, ballast, a build; not the store) weigh at most getView().maximum
                   (${fmtEnergy(YARD.maximum)}), and docking past it is refused. Ballast balances a heavy partner below
                   zero, but its engines push the whole weight
  order({type:'cancelBuild', unitId, job?})   stops the yard: a ship half built gives its heat back;
                   job: 1, 2... takes a job waiting off its queue instead, for nothing
  order({type:'transfer', unitId, targetId, load:{form, amount}})   ${aOrAn(K.tender)} alongside the
                   ${K.mothership} takes that much from its store (build order step 11c, Part 3), to
                   carry to ${aOrAn(K.research_station)} or ${aOrAn(K.anchor)} and top up its charge
  The ${K.listening_buoy} (listening_buoy, a structure; build order step 11c, Part 4): the yard builds it
  (${fmtEnergy(buildCost('listening_buoy', C))} heat, ${Math.round(buildSeconds('listening_buoy', C))} s); undock it and move it once to its post, where it listens forever with its
  engines off, drifting under gravity. It hears a sighting within ${fmtEnergy(UNIT_STATS.listening_buoy.faintRange)} of its surface by bearing
  (signals from it, and a signal_detected event in its name), resolves nothing and scans nothing.
  The ${K.research_station} (research_station, a structure; build order step 11c, Part 3): the yard
  builds it (${fmtEnergy(buildCost('research_station', C))} heat, ${Math.round(buildSeconds('research_station', C))} s); undock it and move it once, and there it is in place (unit.placed),
  engines off for good, drifting under gravity. It has a charge of ${fmtEnergy(KINDS.research_station.charge!.full)} rhythm; a level
  costs ${UPGRADES.fleet.levels.map((l) => l.points).join(', ')} points, ${UPGRADES.fleet.levels.map((l) => l.rhythm).join(', ')} rhythm and ${UPGRADES.fleet.levels.map((l) => l.seconds / 60).join(', ')} minutes, level by level.
  order({type:'research', unitId, upgrade})   a station in place researches an upgrade's next level
                   (getView().upgrades: id, label, level of levels, now, next {points, rhythm,
                   seconds, value}): its points paid now, its rhythm drawn from its charge over its
                   time (unit.researching {upgrade, label, level, done, need, left, waiting}); it
                   waits when its charge is spent. The levels: ${UPGRADE_LEVELS}
                   (unit.carry: a store's limit now; a bigger store comes with engines to move its weight). Given while
                   the station works, it waits its turn in its queue (unit.jobs; up to ${JOB_LIMIT} with the one at work;
                   two levels of one upgrade may follow each other), paid when it starts: short of points it
                   waits (unit.jobWaiting). One upgrade at one station at a time
  order({type:'cancelResearch', unitId, job?})   stops it: the points come back, the rhythm spent doesn't;
                   job: 1, 2... takes research waiting off its queue instead, for nothing
  Research points (getView().research): a confirmed sighting earns them once, the first of its kind
  ${RESEARCH.first}, each later one ${RESEARCH.repeat}, and ${RESEARCH.perDimension} for each dimension past three (its discovery's research says how
  many and why); a provisional verdict earns none. ${upperFirst(aOrAn(K.research_station))} spends them (research above).

Time:
  setSpeed(${SPEEDS.join('|')})   wait(ticks) → Promise<tick>   (${TICK_HZ} ticks = 1 game second)

Ships (ranges are surface distances to an anomaly; units also report these in getView). ships()
returns the logbook's Ships page: what each kind is for, its numbers, how to use it, what to mind.
${shipTable()}
Instrument orders fly the ship(s) into range automatically.

Evidence and verdicts: every evidence slot has grade 'good' or 'weak' plus plain reasons.
Weak evidence can mislead (a bad view hides points; a quick scan misses faint directions;
a short watch can't see a slow loop close). Verdicts from weak evidence are 'provisional'
— plain words, possibly wrong, no reveal. Only all-good evidence gives a 'confirmed'
verdict with the real name; confirmed verdicts are never wrong. Measuring again keeps the
stronger reading: a new observation was kept if its id is now that slot's observationId.

Facets: a discovery lists what was measured, property by property, each with its own tier
(confirmed when every reading behind it is good): dimensions, form ('rigid shape' | 'shifting
shape' | 'flow' | 'cloud'), corners, edges, edgeLengths, sameCorners, distances, parts, partSize
and fillDimension (a cloud's parts, each part's size against the whole's, and the dimension it
fills, log parts / log(1/size), which needn't be whole), motion ('turns rigidly' |
'closes on itself' | 'never repeats' | 'chaotic' | 'corners shift' | 'too close to call'),
divergence. Names are given only to regular shapes (in any dimension) and the kinds of flow;
anything else is described. A confirmed discovery has a kind (what no reading can tell apart)
and firstOfKind (the first confirmation of that kind in this world).
  findDiscoveries({dimensions?, form?, motion?, corners?, edges?, edgeLengths?, sameCorners?,
                   parts?, confirmed?, firstOfKind?})   discoveries that hold every field given — the
                   same rule as the logbook's filter row

Recurrences: one object can be sighted more than once, each time with a new id, place, size
and phase. Nothing in the view says which sightings are one thing. Before confirmation that is
your call (link). Once two sightings are both confirmed as the same thing, the logbook files
them as one entry by itself (event auto_linked); a sighting confirmed as something else than
an entry-mate is given an entry of its own (auto_split). Pooled readings give provisional
verdicts only; a confirmed verdict needs one sighting's own evidence. Good readings that
disagree inside an entry are flagged: that link is wrong.

Hints: anomalies must be resolved (within some ship's detect range) before instruments can
target them. Signals give a bearing from the ${K.witness_frame} or ${aOrAn(K.listening_buoy)}, not a distance.`;

/** The help's ship table, a line a kind, from each kind's own definition (build order step 11c, Part 1). */
function shipTable(): string {
  return KIND_LIST.map((k) => `  ${k.padEnd(16)}${KINDS[k].category === 'structure' ? 'structure · ' : ''}cruise ${UNIT_STATS[k].maxSpeed} · engines ${UNIT_STATS[k].accel} · ${KIND_CLIENT[k].brief}`).join('\n');
}

export interface AgentDeps {
  store: ClientStore;
  send(m: ClientMessage): void;
  issue(cmd: Command): Promise<{ ok: boolean; error?: string; note?: string }>;
  plate(anomalyId: string): string | null;
  /** A watching tab (?watch): it reads, and orders belong to the tab being watched. */
  watching?: boolean;
}

export function installAgentApi(deps: AgentDeps): void {
  const { store } = deps;
  /** The first store event `pick` settles on, within `ms` (else "no answer"): a reply to a message just sent. */
  const when = <T>(pick: (e: StoreEvent, done: (v: T) => void) => unknown, ms = 10_000): Promise<T> =>
    new Promise((resolve) => {
      let off = () => {};
      const timer = setTimeout(() => (off(), resolve({ ok: false, error: 'no answer from the game' } as T)), ms);
      off = store.on((e) =>
        pick(e, (v) => {
          clearTimeout(timer);
          off();
          resolve(v);
        }),
      );
    });
  /** A watching tab's saves, loads and new worlds, refused at once: its transport passes nothing on, so they would wait out their time. */
  const watchingOnly = () => Promise.resolve({ ok: false as const, error: 'Watching: this tab only reads. Saves, loads and new worlds belong to the tab being watched.' });
  const api = {
    version: 'prototype-2',
    help: () => HELP,
    /** The logbook's Ships page, as data. */
    ships: () => shipPages(),
    getView(opts: { galaxy?: string } = {}) {
      const s = store.latest;
      if (!s) return null;
      // One galaxy and the gap beyond its rim, if asked for (build order step 10c): they share a frame.
      const keep = (galaxy?: string) => !opts.galaxy || frameOf(galaxy, store.sectorId) === opts.galaxy;
      const units = s.units.filter((u) => keep(u.galaxy));
      const shown = new Set(units.map((u) => u.id));
      return {
        tick: s.tick,
        time: s.time,
        speed: s.speed,
        units: units.map((u) => {
          const st = UNIT_STATS[u.kind];
          return {
            id: u.id, kind: u.kind, name: u.name, galaxy: u.galaxy, instrument: u.instrument, pos: u.pos, vel: u.vel, order: u.order, strain: u.strain,
            ...(u.engines !== undefined ? { engines: u.engines } : {}),
            ...(u.carry !== undefined ? { carry: u.carry } : {}),
            ...(u.charge !== undefined ? { charge: u.charge } : {}),
            ...(u.stores ? { stores: u.stores } : {}),
            ...(u.boost ? { boost: u.boost } : {}),
            ...(u.beam ? { beam: u.beam } : {}),
            ...(u.dockedIn ? { dockedIn: u.dockedIn } : {}),
            // Launching out of its Mothership, and its queued orders (step 11's playtest).
            ...(u.launching ? { launching: true } : {}),
            ...(u.queue?.length ? { queue: u.queue } : {}),
            ...(u.clock !== undefined ? { clock: u.clock } : {}),
            ...(u.converting ? { converting: u.converting } : {}),
            ...(u.placed ? { placed: u.placed } : {}),
            ...(u.yard ? { yard: u.yard } : {}),
            ...(u.ballast ? { ballast: u.ballast } : {}),
            ...(u.researching ? { researching: u.researching } : {}),
            // Jobs waiting at its yard or station (step 12).
            ...(u.jobs?.length ? { jobs: u.jobs } : {}),
            ...(u.jobWaiting ? { jobWaiting: true } : {}),
            stats: { maxSpeed: st.maxSpeed, accel: st.accel, mass: st.mass, detectRange: st.detectRange, faintRange: st.faintRange, instrumentRange: st.instrumentRange, duration: st.duration },
          };
        }),
        anomalies: s.anomalies.filter((a) => keep(a.galaxy)).map((a) => {
          const d = a.discoveryId ? store.discoveries.get(a.discoveryId) : undefined;
          return {
            id: a.id,
            galaxy: a.galaxy,
            designation: a.designation,
            pos: a.pos,
            vel: a.vel,
            radius: a.radius,
            state: a.state,
            clock: a.clock ?? null,
            fading: !!a.fading,
            entryId: a.entryId,
            evidence: a.evidence,
            discovery: d
              ? {
                  tier: d.tier, name: d.name, title: d.title, family: d.family, identity: d.reveal?.label ?? null, whyProvisional: d.weakReasons,
                  facets: d.facets.map((f) => ({ key: f.key, value: f.value, tier: f.tier })), kind: d.kind ?? null, firstOfKind: !!d.firstOfKind,
                }
              : null,
            pair: a.pair ?? null,
            // Only an earned shadow: the force lab's hidden truth is never passed off as one.
            shadow: a.projection && !a.labTruth
              ? { kind: a.projection.kind, live: !!a.projection.live, points: a.projection.points, edges: a.projection.edges ?? null, stacked: a.projection.stacked ?? [] }
              : null,
          };
        }),
        signals: s.signals.filter((x) => shown.has(x.fromUnitId)),
        recentEvents: store.events.slice(-15).map((e) => `[t${e.tick}] ${e.text}`),
        // The force lab's edge only: the game never sends where its rim is (build order step 10a).
        edge: store.layout?.edge ?? null,
        lightSpeed: store.layout?.lightSpeed ?? null,
        // The economy (build order step 11a): research points so far, and the yard's limits (step 11c), when the world has one.
        ...(s.economy ? { research: s.economy.research, fleetLimit: s.economy.fleetLimit, maximum: s.economy.maximum, upgrades: s.economy.upgrades } : {}),
        // The seed, only when the player chose it (step 11).
        ...(store.welcomed?.customSeed !== undefined ? { customSeed: store.welcomed.customSeed } : {}),
      };
    },
    /** Every galaxy: where it lies (public), and which of your ships are in it or in the gap beyond it. */
    galaxies: () => {
      const units = store.latest?.units ?? [];
      return store.galaxies.map((g) => ({
        id: g.id,
        name: g.name,
        at: g.at,
        lightSpeed: g.layout.lightSpeed ?? null,
        units: units.filter((u) => (u.galaxy ?? store.sectorId) === g.id).map((u) => u.id),
        inGap: units.filter((u) => u.galaxy === `${g.id}:gap`).map((u) => u.id),
      }));
    },
    order: (cmd: Command) => deps.issue(cmd),
    /** A snapshot save into a slot (the step 10 playtest's finding 8: an agent manages its own world). */
    save: (slot: SaveSlot = 'browser') => {
      if (deps.watching) return watchingOnly();
      const r = when<{ ok: boolean; tick?: number; skipped?: boolean; error?: string }>((e, done) => e.type === 'slotSaved' && e.slot === slot && done({ ok: e.ok, ...(e.tick !== undefined ? { tick: e.tick } : {}), ...(e.skipped ? { skipped: true } : {}), ...(e.error ? { error: e.error } : {}) }));
      deps.send({ kind: 'saveSlot', slot });
      return r;
    },
    /** That save's world, at once. */
    load: (slot: SaveSlot = 'browser') => {
      if (deps.watching) return watchingOnly();
      const r = when<{ ok: boolean; tick?: number; error?: string }>((e, done) => (e.type === 'resync' ? done({ ok: true, tick: store.latest?.tick ?? 0 }) : e.type === 'error' && done({ ok: false, error: e.message })));
      deps.send({ kind: 'loadSlot', slot });
      return r;
    },
    /** Each save's tick and time. */
    slots: () => {
      if (deps.watching) return watchingOnly();
      const r = when<typeof store.slots>((e, done) => e.type === 'slots' && done(store.slots));
      deps.send({ kind: 'listSlots' });
      return r;
    },
    /** A new world: a seed's (custom, shown), or a fresh hidden one (step 11). */
    newGame: (seed?: string) => {
      if (deps.watching) return watchingOnly();
      const r = when<{ ok: boolean; tick?: number; error?: string }>((e, done) => (e.type === 'resync' ? done({ ok: true, tick: store.latest?.tick ?? 0 }) : e.type === 'error' && done({ ok: false, error: e.message })));
      deps.send({ kind: 'newGame', ...(typeof seed === 'string' && seed.trim() ? { seed } : {}) });
      return r;
    },
    setSpeed: (speed: number) => deps.send({ kind: 'setSpeed', speed }),
    wait(ticks: number, timeoutMs = 120_000): Promise<number> {
      const goal = (store.latest?.tick ?? 0) + ticks;
      const started = Date.now();
      return new Promise((resolve) => {
        const iv = setInterval(() => {
          const t = store.latest?.tick ?? 0;
          if (t >= goal || Date.now() - started > timeoutMs) {
            clearInterval(iv);
            resolve(t);
          }
        }, 50);
      });
    },
    pathAhead: (id: string) => {
      const r = pathAheadFor(store, id);
      return typeof r === 'string' ? { id, none: r } : r;
    },
    soundings: () => [...store.soundings.values()],
    rimSoundings: () => [...store.rimSoundings.values()],
    unseen: () => store.latest?.unseen ?? [],
    observations: (anomalyId?: string) =>
      anomalyId ? store.observationsFor(anomalyId) : [...store.observations.values()],
    discoveries: () => [...store.discoveries.values()],
    findDiscoveries: (filter: FacetFilter = {}) => [...store.discoveries.values()].filter((d) => matchDiscovery(d, filter)),
    logbook: () => store.latest?.logbook ?? null,
    fieldGuide: () => ({ pages: store.fieldGuide?.pages ?? [], notes: [...store.fieldNotes.values()] }),
    plate: (anomalyId: string) => deps.plate(anomalyId),
  };
  (window as unknown as { geometrica: typeof api }).geometrica = api;
  // Where an agent learns of it from the page alone: the note in index.html (in the page's text and
  // accessibility tree, not drawn) and this line in the console. A watching tab adds that it only reads.
  // Only in a page (a test installs it with no document).
  if (typeof document === 'undefined') return;
  const watching = deps.watching ? ' This tab is watching another: it reads, and orders belong to the tab being watched.' : '';
  const note = document.getElementById('agent-note');
  if (note && watching && !note.textContent?.includes(watching)) note.textContent += watching;
  console.info(`Geometrica: window.geometrica is the interface for AI players; geometrica.help() describes it.${watching}`);
}
