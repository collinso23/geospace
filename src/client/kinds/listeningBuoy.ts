import * as THREE from 'three';
import { fmtEnergy } from '../../sim/economy';
import { KIND_NAME, buildCost } from '../../sim/kinds';
import { UNIT_STATS } from '../../sim/units';
import { LAWS_01 } from '../../content/rules01';
import { ACCENT, DARK, HULL, LENS, cone, facts, type KindClient } from './parts';

/** The Listening Buoy (build order step 11c, Part 4): a cheap picket, posted once, that hears arrivals by bearing. */
export const listeningBuoy: KindClient = {
  page: {
    title: KIND_NAME.listening_buoy,
    purpose: `A cheap picket. Posted once toward the rim, it listens with its engines off for as long as the game lasts, and hears new sightings arrive by bearing, where the ${KIND_NAME.witness_frame} can’t hear.`,
    facts: facts('listening_buoy', [
      `Hears faint disturbances out to ${UNIT_STATS.listening_buoy.faintRange} of a sighting’s surface: a bearing, never a distance. It resolves nothing and scans nothing`,
      `Built by the ${KIND_NAME.mothership}’s yard for ${fmtEnergy(buildCost('listening_buoy', LAWS_01.c))} heat; a radioisotope source keeps it listening, with no charge to refill`,
    ]),
    how: [
      `Build it in the Economy panel’s Yard; it comes out docked in the ${KIND_NAME.mothership}.`,
      'Undock it, then send it to its post with a move: there it is in place, its engines off for good, listening.',
      `Its bearings show as lines on the map and in the chronicle, as the ${KIND_NAME.witness_frame}’s do. Send a ship along a bearing to find what it heard.`,
      'Selected, its coverage shows: a faint amber sphere as far as it hears. A buoy is a ward: an arrival inside it is heard at once. Settings › View draws every ward’s coverage, or none.',
    ],
    mind: [
      `Post it toward the rim, where sightings arrive and the ${KIND_NAME.witness_frame} can’t hear, and away from heavy sightings: in place it drifts toward whatever is heavy near it, and its post wanders.`,
      'It never moves again, so a buoy that has drifted far is replaced, not moved. It takes a place in the fleet.',
      'It only gives bearings: it resolves nothing, can’t see a sighting change, and doesn’t slow a sighting’s clock.',
    ],
  },
  brief: `hears arrivals to ${UNIT_STATS.listening_buoy.faintRange} by bearing only; resolves and scans nothing`,
  hull() {
    const g = new THREE.Group();
    // A small sphere with three antenna rods and a listening dish: it hears, and nothing more.
    g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.4, 0), HULL));
    for (const a of [0, (2 * Math.PI) / 3, (-2 * Math.PI) / 3]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.4, 4), DARK);
      rod.rotation.z = a;
      rod.position.set(Math.sin(a) * -1.8, Math.cos(a) * 1.8, 0);
      g.add(rod);
    }
    const dish = new THREE.Mesh(new THREE.ConeGeometry(1.6, 0.6, 10, 1, true), ACCENT);
    dish.rotation.x = -Math.PI / 2;
    dish.position.z = 1.6;
    g.add(dish);
    g.add(cone(0.2, 1.2, 4, LENS, 2.4));
    return { mesh: g, engine: new THREE.Vector3(0, 0, -1.8) };
  },
  icon(g, { c }) {
    // A small circle under a listening arc.
    g.beginPath();
    g.arc(c, c + 6, 8, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(c, c + 6, 20, Math.PI * 1.15, Math.PI * 1.85);
    g.stroke();
  },
};
