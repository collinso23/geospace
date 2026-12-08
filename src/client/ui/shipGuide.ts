import { LAWS_01 } from '../../content/sector01';
import type { UnitKind } from '../../shared/protocol';
import { SCAN_MODES } from '../../sim/instruments/spatialAnalyzer';
import { ENERGY, fmtEnergy } from '../../sim/economy';
import { ANCHOR, GRAVIMETER, MOTHERSHIP, TENDER, TOW, UNIT_STATS } from '../../sim/units';

/**
 * The logbook's Ships page: what each kind of ship is for, how to use it, and what to mind.
 * Plain words; the numbers come from the ships' own stats, so they never drift from the game.
 * Agents read the same page (window.geometrica.ships()).
 */
export interface ShipPage {
  kind: UnitKind;
  title: string;
  role: string;
  purpose: string;
  facts: string[];
  how: string[];
  mind: string[];
}

/** The order ships appear in: finding, seeing, probing, holding, powering, weighing. */
export const SHIP_ORDER: readonly UnitKind[] = ['witness_frame', 'parallax_scout', 'flow_probe', 'anchor', 'tender', 'gravimeter', 'miner', 'mothership'];

function facts(kind: UnitKind, extra: string[] = []): string[] {
  const s = UNIT_STATS[kind];
  return [
    `Engines ${s.accel} units/s²: it can hold against pulls up to that`,
    `Cruises at ${s.maxSpeed} units/s, its top speed under its own power (gravity can carry it faster, never to light speed, ${LAWS_01.c}) · mass ${s.mass}`,
    `Resolves a contact within ${s.detectRange} of its surface`,
    ...extra,
    'Far out, the galaxy’s rim holds it in, like everything else: no engine climbs it. Sent there, it gets no nearer, stops and says so',
  ];
}

export const SHIP_GUIDE: Record<UnitKind, Omit<ShipPage, 'kind'>> = {
  witness_frame: {
    title: 'Witness Frame',
    role: 'Spatial Analyzer',
    purpose: 'Finds things, and counts how many directions an object moves in: its dimension.',
    facts: facts('witness_frame', [
      `Senses faint disturbances out to ${UNIT_STATS.witness_frame.faintRange}: a bearing, never a distance`,
      `Quick scan from ${SCAN_MODES.quick.standoff} beyond the surface, ${SCAN_MODES.quick.seconds} s · deep scan from ${SCAN_MODES.deep.standoff}, ${SCAN_MODES.deep.seconds} s`,
    ]),
    how: [
      'Follow its bearings to new sightings: everything else waits on a contact being resolved.',
      'Scan for a quick count: it settles the count unless something faint sits at the edge of hearing. Deep scan to hear that one too.',
    ],
    mind: [
      'A quick scan can’t count the faintest directions, but it can tell when one might be there: then it says so, and a deep scan settles it.',
      'A deep scan that hears something at the edge of hearing says “scan again”: the count may be one short.',
      'It has the weakest engines in the fleet: beside a heavy sighting, gravity can pull it off its station. The Tender helps.',
    ],
  },
  parallax_scout: {
    title: 'Parallax Scouts',
    role: 'Parallax projection',
    purpose: 'Work as a pair to see an object’s shadow from one view: count its points and edges, count a cloud’s parts, or watch whether a path ever closes.',
    facts: facts('parallax_scout', [`Work from about ${UNIT_STATS.parallax_scout.instrumentRange} beyond the surface, side by side`]),
    how: [
      'Survey sends a pair to find a clear view by itself, warmer or colder, and capture it. A deep survey tries more views and watches a moving path long enough to trust.',
      'A clean view (high clarity) makes good evidence. A path needs a long watch before it can show whether it returns.',
      'A second survey of the same sighting starts from the clearest view the first one found.',
    ],
    mind: [
      'A crowded view can hide points, or make a path seem to close when it doesn’t.',
      'A cloud’s parts can be counted only from a view where they stand apart. Then their size shows too, and with it how fully the cloud fills its space.',
      'The fastest ships with the strongest engines: gravity rarely troubles them.',
    ],
  },
  flow_probe: {
    title: 'Flow Probe',
    role: 'Dynamics probe',
    purpose: 'Measures whether nearby paths drift apart (chaos), whether the object keeps its shape (rigid), and how much its motion surges and ebbs.',
    facts: facts('flow_probe', [`Works 15 beyond the surface for ${UNIT_STATS.flow_probe.duration} s`]),
    how: ['Probe sends it in close and starts the measurement.'],
    mind: [
      'It works closest in, where pulls are strongest: near heavy flows it can be pulled off its station, and its reading says so.',
      'An ambiguous result means drift and noise were too close to call: probe again.',
    ],
  },
  anchor: {
    title: 'Anchor',
    role: 'Stabilizer',
    purpose: 'Holds a sighting. Time slows its clock, so it lasts longer. Place slows its motion as a gravity tractor: the Anchor hovers on the side the sighting should go and lets its own mass pull, then circles it far out, where its pull keeps turning and mostly cancels.',
    facts: facts('anchor', [
      `A full charge holds a clock about ${Math.round(ANCHOR.drainSeconds / 60)} minutes, or about ${Math.round(ANCHOR.placeSeconds / 60)} minute of full thrust holding place; it refills in about ${Math.round(ANCHOR.rechargeSeconds / 60)} minutes`,
      `With an economy (a new game): a full charge is ${fmtEnergy(ENERGY.charge.anchor!.full)} rhythm, refilled while docked in the Mothership, from its store, or topped up by a Tender out in the field`,
    ]),
    how: [
      'Stabilize sends it beside a sighting holding both.',
      'Time and Place on its card switch each hold; with both off it just follows the sighting, free, and recharges.',
      `Tow on its card, or the Tow key, with the Anchor at a sighting: click where to take it, and it pulls it there by gravity at up to ${TOW.speed} units/s and holds it. With another sighting you have weighed selected, it puts it in orbit round that one instead, as far out as you click, and lets go.`,
    ],
    mind: [
      'It can only pull, so a sighting held in place wobbles a little and is pulled back.',
      'It is built heavy, as only it and the Mothership are: that is what pulls, and ships close by feel it slightly too.',
      'A tow costs charge by the thrust it spends: a light sighting goes far on one charge, a heavy one only a short hop. An orbit can’t be too close in, where the core pulls harder than the Anchor can hold.',
      'It lets go when its charge runs out.',
      'Two Anchors on one sighting share the work. Holding one sighting away from another heavy one costs more charge: it must hover close in on the far side.',
      'Beside a sighting that weighs below zero, its weight draws the sighting in: left idle beside a heavy one, it is chased off, the two speeding up together. Holding its place keeps one still while the charge lasts.',
    ],
  },
  tender: {
    title: 'Tender',
    role: 'Power tender',
    purpose: 'Beams power so other ships’ engines push harder: their ion drives give more thrust with more power, to hold stations against strong pulls.',
    facts: facts('tender', [
      `Wide: shared among every ship within ${TENDER.wideRange} of it · Narrow: all to one ship up to ${TENDER.narrowRange} away`,
      `A full charge gives about ${Math.round(TENDER.drainSeconds)} s at full output; it refills while nothing draws`,
      `With an economy (a new game): a full charge is ${fmtEnergy(ENERGY.charge.tender!.full)} rhythm. It carries up to ${fmtEnergy(ENERGY.carry.tender)} in all, and refills its charge from the rhythm it carries, or docked in the Mothership`,
    ]),
    how: [
      'Off, Wide and Narrow are on its card. For Narrow, select the ship to beam to first, or press Narrow and right-click that ship. On Narrow, right-click another ship to switch.',
      `Transfer on its card, or the Transfer key (select the other ship first, or press it and right-click the ship): alongside a miner it takes the miner’s store; alongside the Mothership it unloads into its store; alongside an Anchor or another Tender it tops up its charge from its rhythm. Energy moves at ${fmtEnergy(ENERGY.transferRate)} a second.`,
      'On Narrow it follows the ship it powers, so that ship never flies out of reach. Wide is a setting, not an order: park it near the ships that need it.',
    ],
    mind: [
      'Ships draw only what their engines need beyond their own, so its charge drains only when the power is used.',
      'A light ship gains more from the same power than a heavy one.',
    ],
  },
  miner: {
    title: 'Miner',
    role: 'Miner',
    purpose: 'Drains a confirmed sighting’s motion by tides into its store: the energy the fleet runs on. A turning sighting raises a tide that turns with it, and the miner’s resonator, tuned to that rhythm, takes the energy, as the Moon slowly slows the Earth’s spin.',
    facts: facts('miner', [
      `Carries up to ${fmtEnergy(ENERGY.carry.miner)} in all; docked in the Mothership, it unloads at ${fmtEnergy(ENERGY.transferRate)} a second`,
      'Spin from shapes and clouds, rhythm from tori and the loop, heat from chaos (only part of a chaotic motion’s energy can be kept: the rest is radiated away)',
    ]),
    how: [
      'Select a sighting you have confirmed and press Mine on its card, or right-click the sighting with the miner selected.',
      'It flies to its working range, as close as its engines can hold against the pull, tunes to the motion for a few seconds, then draws.',
      'It stops when its store is full, or when the motion has slowed too far to be worth drawing. Dock it, or send a Tender, to unload.',
    ],
    mind: [
      'Only a confirmed sighting can be mined: the resonator has to be tuned to its motion, and only a confirmed sighting’s motion is known.',
      'Mining spends what you studied: the sighting’s motion slows, it weighs a little less and lasts a little less, and readings taken after the change are marked.',
      'Light sightings hold little and drain over minutes; chaotic ones hold millions, but pull hard, so it works from farther off.',
      'A sighting that weighs below zero has nothing to give: it says so, and stops.',
    ],
  },
  gravimeter: {
    title: 'Gravimeter',
    role: 'Weighing',
    purpose: 'Weighs a sighting, the way a moon weighs a planet: it falls a little beside it, then times one orbit round it. It also senses the pull at a point, the way gravity is mapped by tracking a spacecraft in free fall, and sounds the galaxy’s rim by throwing itself into it and ranging how high it climbs.',
    facts: facts('gravimeter', [
      `Starts ${GRAVIMETER.standoff} beyond the surface · doesn’t fly an orbit slower than ${GRAVIMETER.maxOrbitSeconds / 60} minutes`,
      `Senses with a ${GRAVIMETER.sense.seconds} s drift · tells apart a pull of ${GRAVIMETER.sense.floor} units/s² from nothing`,
      `Sounds the rim with a throw at ${UNIT_STATS.gravimeter.maxSpeed} units/s: where it begins that way, and the speed that would just leave there, ± ${GRAVIMETER.rim.sigma}`,
    ]),
    how: [
      'Weigh sends it. Its trail shows the orbit; the Mass row in the Anomaly panel shows the result.',
      'Sense on its fleet card, or the Sense key, has it sense the pull where it is: engines off for a short drift. An amber arrow where it drifted is a pull nothing known accounts for; a pale ring, none.',
      'Rim on its card, or the Rim key: click the way to sound, out from the centre. It flies out until it feels the rim, then throws itself in with its engines off. The logbook’s Unseen tab lists each sounding, and a ring on the map marks where the rim begins, amber at a thin place.',
    ],
    mind: [
      'Other masses nearby spoil a weighing, and so does the galaxy’s rim far out: weigh a sighting away from them.',
      'Something very light takes too long to orbit: it is weighed by its fall alone, and the reading says so.',
      'Something that weighs below zero pushes it away, and nothing orbits a push: it is weighed by its fall alone, below zero, and the reading says so.',
      'A thin place is where the rim is shallower, so something slower can leave there. From the middle of the galaxy a rim sounding takes about 3 minutes.',
      'Two soundings whose arrows’ lines cross fix whatever gives them, and another that fits confirms it: the logbook’s Unseen tab and a sphere on the map. A push from where nothing can be seen is a body in Nullspace, or a sighting of negative weight nobody has found.',
      'A sounding takes away only what you know: weigh the sightings nearby first, or their pull is in it too, and the reading names them. One sounding can’t tell a pull from a push: whatever gives it lies along the arrow’s line, ahead if it pulls, behind if it pushes.',
      'Weighing isn’t needed to classify. It tells you what a sighting will do to your ships, and a recurrence weighs the same, give or take the little that tides’ heat adds (very rarely one weighs below zero: the sign is the sighting’s own).',
    ],
  },
  mothership: {
    title: 'Mothership',
    role: 'Home',
    purpose: 'The fleet’s home. Ships dock in it and ride as part of its weight; built heavy, it is the one ship that can pair with a sighting that weighs below zero.',
    facts: facts('mothership', [
      `Built heavy: ${UNIT_STATS.mothership.mass}, more with ships docked in it, and with the energy in its store (10,000 weigh one unit)`,
      `A full charge gives ${MOTHERSHIP.rideSeconds / 60} minutes of full thrust holding a ride’s gap; it refills in about ${MOTHERSHIP.rechargeSeconds / 60} minutes`,
      `Its store (a new game): spin, rhythm and heat, up to ${fmtEnergy(ENERGY.capacity.spin)}, ${fmtEnergy(ENERGY.capacity.rhythm)} and ${fmtEnergy(ENERGY.capacity.heat)}; its reactor makes ${ENERGY.reactor} heat a second. Its ride charge is ${fmtEnergy(ENERGY.charge.mothership!.full)} spin, refilled from the store`,
    ]),
    how: [
      'Dock on its card, or the Dock key with ships selected: each flies to it and docks.',
      'Undock all on its card brings every docked ship out beside it; with docked ships selected on their cards, the Dock key undocks them.',
      'Ride a sighting you have weighed below zero (Ride on its card, then click where to go): it parks beyond it, and the two speed up together that way, far faster than its engines alone would take it. It flips by itself, the pair slows, and it lets go at the point.',
      'Stop on its card ends a ride early: it flips at once, and the pair slows to rest wherever that takes it.',
      'Ride across to the other galaxy: press Ride, put that galaxy in view (the tabs at the top, or its key) and click where to go there. It must lie within 30° of the line between the galaxies; the pair takes its docked ships and its partner across the gap, about 12 minutes.',
    ],
    mind: [
      'Docked, a ship does nothing: it sees nothing and takes no orders until it undocks.',
      'A ride doesn’t wait for ships still on their way to dock: when you order it, each one says it isn’t aboard yet, and it is left behind unless it docks before the pair moves off.',
      'Riding, its engines hold the gap, and that spends its charge (the bar): little with a light partner, most of it with a heavy one. Out of charge, the pair parts.',
      'The riding Mothership and every ship docked in it count as at work on its partner, slowing its clock: with the whole fleet aboard, a light partner lasts about four times as long.',
      'It won’t start a ride its partner can’t last: the order says how much of its life the ride would take. A crossing takes most of a fresh light partner’s life; one found late is better ridden somewhere nearer.',
      'Every ship docked in it adds its weight: the pair speeds up faster, but its engines push and turn it more slowly.',
      'A sighting that weighs below zero always falls toward it, ride or not: keep it apart from one you mean to leave alone.',
      'Its weight pulls the ships near it a little, and spoils a weighing close by: park it apart from the work.',
      'To leave a galaxy the pair must meet its rim faster than the rim lets out (40 units/s, less at a thin place): start far enough back. Sound the rim that way first, and the order says whether it will; unsounded, a pair too slow turns back and parts.',
      'Crossing takes charge for the whole way, more with a heavy partner: the order says how much, and refuses one that would run out in the gap.',
    ],
  },
};

/** The Ships page as data, for the logbook and for agents. */
export function shipPages(): ShipPage[] {
  return SHIP_ORDER.map((kind) => ({ kind, ...SHIP_GUIDE[kind] }));
}
