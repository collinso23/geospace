import * as THREE from 'three';
import { ENERGY, convertResult, fmtDuration, fmtEnergy, fmtKeep } from '../../sim/economy';
import { KIND_LIST, KIND_NAME, KINDS, buildCost } from '../../sim/kinds';
import { MOTHERSHIP, UNIT_STATS } from '../../sim/units';
import { YARD, buildSeconds } from '../../sim/yard';
import { ENERGY_FORMS, type UnitView } from '../../shared/protocol';
import { UNIVERSE } from '../../sim/crossingRules';
import { RIM } from '../../sim/physics';
import { RATE_FLOOR } from '../../sim/lifecycle';
import { LAWS_01 } from '../../content/rules01';
import { aOrAn, shareWord, timesWord, upperFirst } from '../../shared/words';
import { JOB_LIMIT } from '../../shared/queue';
import { ACCENT, DARK, HULL, LENS, cone, facts, pct, type CardCommand, type CommandContext, type KindClient } from './parts';

/** Its hull and hold: docked ships, ballast and a ship being built, not its store (as its panel's Hull and hold adds them). */
function holdWeight(m: UnitView, all: UnitView[]): number {
  let hold = UNIT_STATS[m.kind].mass + (m.ballast ?? 0);
  for (const d of all) if (d.dockedIn === m.id) hold += UNIT_STATS[d.kind].mass;
  if (m.yard?.kind) hold += UNIT_STATS[m.yard.kind].mass;
  return hold;
}

/** Its yard and converter work only with an economy, from its store. */
const stocked = (x: CommandContext) => !!x.economy && !!x.units[0]?.stores;

/** The Mothership (build order step 10b): the fleet’s home. */
export const mothership: KindClient = {
  page: {
    title: KIND_NAME.mothership,
    purpose: 'The fleet’s home. Ships dock in it and ride as part of its weight; built heavy, it is the one ship that can pair with a sighting that weighs below zero.',
    facts: facts('mothership', [
      `Built heavy: ${UNIT_STATS.mothership.mass}, more with ships docked in it, and with the energy in its store (${fmtEnergy(LAWS_01.c ** 2)} a unit of weight)`,
      `A full charge gives ${MOTHERSHIP.rideSeconds / 60} minutes of full thrust holding a ride’s gap; it refills in about ${KINDS.mothership.charge!.seconds / 60} minutes`,
      `Its store (a new game): spin, rhythm and heat, up to ${fmtEnergy(ENERGY.capacity.spin)}, ${fmtEnergy(ENERGY.capacity.rhythm)} and ${fmtEnergy(ENERGY.capacity.heat)}; its reactor makes ${ENERGY.reactor} heat a second. Its ride charge is ${fmtEnergy(KINDS.mothership.charge!.full)} spin, refilled from the store`,
      `Its yard builds every other kind from heat, for its weight × c² (${fmtEnergy(LAWS_01.c ** 2)} heat a unit of weight), at ${fmtEnergy(YARD.rate)} heat a second and at least ${YARD.least} s; the fleet holds at most ${YARD.fleetLimit} ships and structures, and its hull and hold weigh at most ${fmtEnergy(YARD.maximum)} (research will raise both)`,
    ]),
    how: [
      'Dock on a ship’s command card, or the Dock key with ships selected: each flies to it and docks.',
      'Undock all on its card brings every docked ship out beside it; with docked ships selected on their cards, the Dock key undocks them. Each flies straight out until clear of its pull (Launching on its card), then turns to its order: heavy with ballast, its pull would trap a ship whose way crossed it.',
      'Ride a sighting you have weighed below zero (Ride on its card, then click where to go): it parks beyond it, and the two speed up together that way, far faster than its engines alone would take it. It flips by itself, the pair slows, and it lets go at the point: slowing, it checks every moment where the pair would come to rest, and eases off when it would stop short. Its last words say how far from the point it came to rest.',
      'Stop ride on its card ends a ride early: it flips at once, and the pair slows to rest wherever that takes it.',
      `Build on its card: pick a kind. It builds in its hold, one at a time; a build given while it is busy waits its turn in its queue (${JOB_LIMIT} jobs at most, the one at work included). The new ship comes out docked, its charge full.`,
      'Ballast on its card: Add builds dead weight into its hold from heat, to balance a partner that weighs well below zero; Clear turns it back into heat. Cancel build stops the yard: a ship half built gives its heat back.',
      `Ride across to the other galaxy: press Ride, put that galaxy in view (the tabs at the top, or its key) and click where to go there. It must lie within ${UNIVERSE.cone}° of the line between the galaxies; the pair takes its docked ships and its partner across the gap, ${fmtEnergy(UNIVERSE.gap)} units.`,
    ],
    mind: [
      'Docked, a ship does nothing: it sees nothing and takes no orders until it undocks.',
      'A ride doesn’t wait for ships still on their way to dock: when you order it, each one says it isn’t aboard yet, and it is left behind unless it docks before the pair moves off.',
      'Riding, its engines hold the gap, and that spends its charge (the bar): little with a light partner, most of it with a heavy one. Out of charge, the pair parts.',
      'Heavy with ballast, it is slow to go round its partner, and the half circle throws the pair sideways: on a short ride it may come to rest short of the point, or off to one side, and its order says so. Round a heavy partner, and near light speed, the gap can be held only so fast, so it flips early and glides the rest of the way. A partner lighter than itself it holds farther out, where its fall toward it is easy to hold.',
      'A move ends a ride: its partner flies on at the pair’s speed. Stop the ride instead to bring the pair to rest.',
      `The riding ${KIND_NAME.mothership} and every ship docked in it count as at work on its partner, slowing its clock: with the whole fleet aboard, a light partner lasts about ${timesWord(1 / RATE_FLOOR)} as long.`,
      'It won’t start a ride its partner can’t last: the order says how much of its life the ride would take. A crossing takes most of a fresh light partner’s life; one found late is better ridden somewhere nearer.',
      'Every ship docked in it adds its weight: the pair speeds up faster, but its engines push and turn it more slowly.',
      'A sighting that weighs below zero always falls toward it, ride or not: keep it apart from one you mean to leave alone.',
      'Its weight pulls the ships near it a little, and spoils a weighing close by: park it apart from the work.',
      `To leave a galaxy the pair must meet its rim faster than the rim lets out (${RIM.escape} units/s, less at a thin place): start far enough back. Sound the rim that way first, and the order says whether it will; unsounded, a pair too slow turns back and parts.`,
      'Crossing takes charge for the whole way, more with a heavy partner: the order says how much, and warns when it may run out in the gap.',
      'It can’t ride while its yard works, and its yard waits for a ride to end.',
      'Ballast pays only near a match: its engines push the whole weight, so halfway to a heavy partner’s weight they can be too weak to hold the gap, and the ride is refused. Heavier, it steers slower and pulls the ships near it harder; a ship can’t dock once its hull and hold would pass the maximum.',
    ],
  },
  brief: `mass ${UNIT_STATS.mothership.mass} · the home: ships dock in it; keeps the store, converts, builds ships and ballast, rides a sighting weighed below zero`,
  hull() {
    const g = new THREE.Group();
    // The fleet's home: a long, heavy hull with a hangar ring amidships. Drawn for a hull of 6,
    // then scaled to its own.
    const k = UNIT_STATS.mothership.radius / 6;
    g.scale.setScalar(k);
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.4, 9, 8).rotateX(Math.PI / 2), HULL));
    const hangar = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.6, 6, 16), DARK);
    g.add(hangar);
    for (const a of [0, (2 * Math.PI) / 3, (-2 * Math.PI) / 3]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.6, 2.4), ACCENT);
      fin.position.set(Math.cos(a) * 2.6, Math.sin(a) * 2.6, -3);
      fin.rotation.z = a;
      g.add(fin);
    }
    g.add(cone(1.1, 2, 8, LENS, 5.4));
    g.add(cone(2, 2.4, 8, DARK, -5.6, false));
    return { mesh: g, engine: new THREE.Vector3(0, 0, -6.6 * k) };
  },
  icon(g, { poly }) {
    // The fleet's home: a square within a square.
    poly(4, 26, Math.PI / 4);
    poly(4, 12, Math.PI / 4);
  },
  barTip: (x) => `Charge ${pct(x.latest()?.charge ?? 0)} · spent holding a ride's gap, ${x.refillWords('refills while not riding')}`,
  // Its orders (step 12, Part 3): the ride, the yard and the converter; Build, Ballast and Convert open a submenu.
  commands: [
    {
      id: 'undockAll',
      label: 'Undock all',
      tip: 'Every ship docked in it comes out beside it, moving with it',
      run: (x) => {
        const m = x.units[0];
        const ids = x.all.filter((u) => u.dockedIn === m.id).map((u) => u.id);
        if (!ids.length) return x.toast('Nothing is docked in it.', 'error');
        x.issue({ type: 'undock', unitIds: ids });
      },
    },
    {
      id: 'ride',
      label: 'Ride',
      action: 'ride',
      tip: 'Ride the selected sighting ({key:ride}), one you have weighed below zero: click where to go. It parks beyond it, the two speed up together that way, it flips by itself and comes to rest there. Its engines hold the gap, spending charge (the bar); every ship docked in it helps keep its partner alive. It can’t ride while its yard is building',
    },
    {
      id: 'stopRide',
      label: 'Stop ride',
      action: 'stopRide',
      tip: 'Stop the ride ({key:stopRide}): it flips at once, and the pair slows to rest wherever that takes it, then it lets go and backs away',
    },
    {
      id: 'build',
      label: 'Build',
      tip: `Build in its hold, from heat: pick a kind. Each costs its weight × c² (${fmtEnergy(LAWS_01.c ** 2)} heat a unit of weight), at ${fmtEnergy(YARD.rate)} heat a second and at least ${YARD.least} s, and comes out docked, its charge full. It can’t ride while its yard works`,
      shown: stocked,
      menu: () =>
        KIND_LIST.filter((k) => KINDS[k].buildable).map((k): CardCommand => ({
          id: k,
          label: KINDS[k].name,
          tip: (x) => {
            const cost = buildCost(k, x.c), heat = x.units[0]?.stores?.heat ?? 0;
            return `Build ${aOrAn(KINDS[k].name)}: ${fmtEnergy(cost)} heat, about ${fmtDuration(buildSeconds(k, x.c))}${heat < cost ? ` · the store holds only ${fmtEnergy(heat)}: the yard waits for the rest` : ''}`;
          },
          run: (x) => x.issue({ type: 'build', unitId: x.units[0].id, kind: k }, true),
        })),
    },
    {
      id: 'ballast',
      label: 'Ballast',
      tip: `Dead weight built into its hold from heat (${fmtEnergy(LAWS_01.c ** 2)} heat a unit of weight), to balance a partner that weighs well below zero; cleared, it comes back as heat`,
      shown: stocked,
      menu: () => [
        {
          id: 'add',
          label: 'Add',
          tip: (x) => `Build dead weight into the hold from heat, ${shareWord(YARD.rate / LAWS_01.c ** 2)} a unit a second, up to its maximum: hull and hold together at most ${fmtEnergy(x.economy?.maximum ?? YARD.maximum)}. Then pick how much`,
          run: (x) => {
            const m = x.units[0];
            const most = Math.max(0, (x.economy?.maximum ?? YARD.maximum) - holdWeight(m, x.all));
            x.askAmount({ title: 'Add ballast', most, send: (n) => x.issue({ type: 'ballast', unitId: m.id, amount: n }, true) });
          },
        },
        {
          id: 'clear',
          label: 'Clear',
          tip: 'Turn ballast back into heat in the store, at the same pace; what the store has no room for radiates away. Then pick how much',
          shown: (x) => (x.units[0]?.ballast ?? 0) > 0,
          run: (x) => {
            const m = x.units[0];
            x.askAmount({ title: 'Clear ballast', most: m.ballast ?? 0, send: (n) => x.issue({ type: 'ballast', unitId: m.id, amount: -n }, true) });
          },
        },
      ],
    },
    {
      id: 'convert',
      label: 'Convert',
      tip: `Turn one form of its store into another, over time and at a loss: pick which, then how much. The converter takes in at most ${fmtEnergy(ENERGY.convertRate.heat)} heat, or ${ENERGY.convertRate.spin} spin or rhythm, a second, and a new conversion replaces one under way`,
      shown: stocked,
      menu: () =>
        ENERGY_FORMS.flatMap((from) =>
          ENERGY_FORMS.filter((to) => to !== from).map((to): CardCommand => ({
            id: `${from}-${to}`,
            label: `${upperFirst(from)} → ${to}`,
            tip: `Convert ${from} to ${to}, keeping ${fmtKeep(ENERGY.keep[from][to])}: then pick how much`,
            run: (x) => {
              const m = x.units[0], have = m.stores?.[from] ?? 0;
              x.askAmount({
                title: `Convert ${from} → ${to}`,
                most: have,
                note: (n) => {
                  if (!m.stores || !(n > 0)) return '';
                  const r = convertResult(m.stores, from, to, Math.min(n, have));
                  const short = n > have ? ` The store holds only ${fmtEnergy(have)} ${from}.` : '';
                  return `Keeps ${fmtKeep(ENERGY.keep[from][to])}: ${fmtEnergy(r.taken)} ${from} → ${fmtEnergy(r.added)} ${to}${r.capped ? ` (the ${to} store fills)` : ''}, about ${fmtDuration(r.taken / ENERGY.convertRate[from])}.${short}`;
                },
                send: (n) => x.issue({ type: 'convert', unitId: m.id, from, to, amount: n }, true),
              });
            },
          })),
        ),
    },
    {
      id: 'cancelBuild',
      label: 'Cancel build',
      tip: 'Stop the yard: a ship half built gives its heat back (what the store has no room for radiates away); ballast stays as it is',
      shown: (x) => !!x.units[0]?.yard,
      run: (x) => x.issue({ type: 'cancelBuild', unitId: x.units[0].id }),
    },
  ],
};
