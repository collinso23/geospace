import * as THREE from 'three';
import { GRAVIMETER, UNIT_STATS } from '../../sim/units';
import { ACCENT, DARK, HULL, LENS, atSighting, cone, facts, type KindClient } from './parts';
import { KIND_NAME } from '../../sim/kinds';

/** The Gravimeter: weighs a sighting, senses the pull at a point, sounds the rim. */
export const gravimeter: KindClient = {
  page: {
    title: KIND_NAME.gravimeter,
    purpose: 'Weighs a sighting, the way a moon weighs a planet: it falls a little beside it, then times one orbit round it. It also senses the pull at a point, the way gravity is mapped by tracking a spacecraft in free fall, and sounds the galaxy’s rim by throwing itself into it and ranging how high it climbs.',
    facts: facts('gravimeter', [
      `Starts ${GRAVIMETER.standoff} beyond the surface · doesn’t fly an orbit slower than ${GRAVIMETER.maxOrbitSeconds / 60} minutes`,
      `Senses with a ${GRAVIMETER.sense.seconds} s drift · tells apart a pull of ${GRAVIMETER.sense.floor} units/s² from nothing`,
      `Sounds the rim with a throw at ${UNIT_STATS.gravimeter.maxSpeed} units/s: where it begins that way, and the speed that would just leave there, ± ${GRAVIMETER.rim.sigma}`,
    ]),
    how: [
      'Weigh sends it. Its trail shows the orbit; the Mass row in the selection panel, with the sighting selected, shows the result.',
      'Sense on its command card, or the Sense key, has it sense the pull where it is: engines off for a short drift. An amber arrow where it drifted is a pull nothing known accounts for; a pale ring, none.',
      'Rim on its card, or the Rim key: click the way to sound, out from the centre. It flies out until it feels the rim, then throws itself in with its engines off. The logbook’s Unseen tab lists each sounding, and a ring on the map marks where the rim begins, amber at a thin place.',
    ],
    mind: [
      'Other masses nearby spoil a weighing, and so does the galaxy’s rim far out: weigh a sighting away from them.',
      'Something very light takes too long to orbit: it is weighed by its fall alone, and the reading says so.',
      'Something that weighs below zero pushes it away, and nothing orbits a push: it is weighed by its fall alone, below zero, and the reading says so.',
      'A thin place is where the rim is shallower, so something slower can leave there. From the middle of the galaxy a rim sounding takes about 3 minutes (measured).',
      'Two soundings whose arrows’ lines cross fix whatever gives them, and another that fits confirms it: the logbook’s Unseen tab and a sphere on the map. A push from where nothing can be seen is a body in Nullspace, or a sighting of negative weight nobody has found.',
      'A sounding takes away only what you know: weigh the sightings nearby first, or their pull is in it too, and the reading names them. One sounding can’t tell a pull from a push: whatever gives it lies along the arrow’s line, ahead if it pulls, behind if it pushes.',
      'Weighing isn’t needed to classify. It tells you what a sighting will do to your ships, and a recurrence weighs the same, give or take the little that tides’ heat adds (very rarely one weighs below zero: the sign is the sighting’s own).',
    ],
  },
  brief: `weighs: a short fall, then one timed orbit`,
  hull() {
    const g = new THREE.Group();
    // A slim body ringed by a fine circle: it falls and orbits, listening.
    g.add(new THREE.Mesh(new THREE.OctahedronGeometry(1.8, 0), HULL));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.14, 4, 24), LENS);
    ring.rotation.y = Math.PI / 2;
    g.add(ring);
    g.add(cone(0.35, 3, 5, ACCENT, 2.6));
    g.add(cone(1, 2, 5, DARK, -2.4, false));
    return { mesh: g, engine: new THREE.Vector3(0, 0, -3.6) };
  },
  icon(g, { c }) {
    g.beginPath();
    g.arc(c, c, 20, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(c + 20, c, 4, 0, Math.PI * 2);
    g.fill();
  },
  deploy: 'weigh',
  // Its orders (step 12, Part 3): weigh the selected sighting, sense the pull where it is, sound the rim.
  commands: [
    {
      id: 'weigh',
      label: 'Weigh',
      tip: 'Weigh the selected sighting: a short fall beside it, then one timed orbit (Kepler’s third law). Other masses nearby spoil it (or {mouse:order} the sighting)',
      run: (x) => atSighting(x, 'it weighs that one', (unitId, anomalyId) => ({ type: 'weigh', unitId, anomalyId })),
    },
    {
      id: 'sense',
      label: 'Sense',
      action: 'sense',
      tip: `Sense the pull here ({key:sense}): engines off for a ${GRAVIMETER.sense.seconds} s drift. Whatever the known masses don't account for shows as an arrow where it drifted. Weigh the sightings nearby first, or their pull is in it too.`,
    },
    {
      id: 'rim',
      label: 'Rim',
      action: 'soundRim',
      tip: `Sound the galaxy's rim ({key:soundRim}): click the way to go, out from the centre through there. It flies out until it feels the rim, then throws itself outward at ${GRAVIMETER.rim.share < 1 ? 'its top speed' : 'speed'} and measures how far it climbs: where the rim begins that way, and how deep it is there. A shallow place is a thin place.`,
    },
  ],
};
