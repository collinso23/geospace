import * as THREE from 'three';
import { ENERGY, fmtEnergy } from '../../sim/economy';
import { KIND_NAME, KINDS } from '../../sim/kinds';
import { MOTHERSHIP, UNIT_STATS } from '../../sim/units';
import { YARD } from '../../sim/yard';
import { UNIVERSE } from '../../sim/crossingRules';
import { RIM } from '../../sim/physics';
import { RATE_FLOOR } from '../../sim/lifecycle';
import { LAWS_01 } from '../../content/rules01';
import { timesWord } from '../../shared/words';
import { button, tip } from '../ui/framework/tooltips';
import { ACCENT, DARK, HULL, LENS, cone, facts, h, pct, type KindClient } from './parts';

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
      'Dock on its card, or the Dock key with ships selected: each flies to it and docks.',
      'Undock all on its card brings every docked ship out beside it; with docked ships selected on their cards, the Dock key undocks them. Each flies straight out until clear of its pull (Launching on its card), then turns to its order: heavy with ballast, its pull would trap a ship whose way crossed it.',
      'Ride a sighting you have weighed below zero (Ride on its card, then click where to go): it parks beyond it, and the two speed up together that way, far faster than its engines alone would take it. It flips by itself, the pair slows, and it lets go at the point: slowing, it checks every moment where the pair would come to rest, and eases off when it would stop short. Its last words say how far from the point it came to rest.',
      'Stop on its card ends a ride early: it flips at once, and the pair slows to rest wherever that takes it.',
      'Build in the Economy panel’s Yard: pick a kind and press Build. It builds in its hold, one at a time, and the new ship comes out docked, its charge full.',
      'Ballast, in the same place: Add ballast builds dead weight into its hold from heat, to balance a partner that weighs well below zero; Clear ballast turns it back into heat. Cancel stops the yard: a ship half built gives its heat back.',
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
  card(c, u, ctx) {
    // Docking (build order step 10b): the fleet's home.
    const row = h('div', 'mothership-dock');
    const dock = button('hold', 'Dock', 'Dock the selected ships ({key:dock}): each flies to it and docks. Docked, a ship does nothing and rides as part of its weight');
    dock.onclick = (e) => {
      e.stopPropagation();
      ctx.controls.dockSelected(u.id);
    };
    const out = button('hold', 'Undock all', 'Every ship docked in it comes out beside it, moving with it');
    out.onclick = (e) => {
      e.stopPropagation();
      const ids = ctx.units().filter((x) => x.dockedIn === u.id).map((x) => x.id);
      if (!ids.length) return ctx.toast('Nothing is docked in it.', 'error');
      ctx.issue({ type: 'undock', unitIds: ids });
    };
    row.append(dock, out);
    // The ride (build order step 10b).
    const rideRow = h('div', 'mothership-ride');
    const ride = button('hold', 'Ride', 'Ride the selected sighting ({key:ride}), one you have weighed below zero: click where to go. It parks beyond it, the two speed up together that way, it flips by itself and comes to rest there. Its engines hold the gap, spending charge (the bar); every ship docked in it helps keep its partner alive. It can’t ride while its yard is building');
    ride.onclick = (e) => {
      e.stopPropagation();
      ctx.controls.startRide(u.id);
    };
    const stop = button('hold', 'Stop', 'Stop the ride ({key:stopRide}): it flips at once, and the pair slows to rest wherever that takes it, then it lets go and backs away');
    stop.onclick = (e) => {
      e.stopPropagation();
      ctx.issue({ type: 'stopRide', unitId: u.id });
    };
    rideRow.append(ride, stop);
    c.append(row, rideRow);
    // Its charge (the bar), and with an economy where it refills from (build order step 11a).
    const bar = c.querySelector('.bar') as HTMLElement;
    bar.classList.add('charge');
    tip(bar, () => {
      const now = ctx.latest()?.charge ?? 0;
      return `Charge ${pct(now)} · spent holding a ride's gap, ${ctx.refillWords('refills while not riding')}`;
    });
  },
};
