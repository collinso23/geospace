import * as THREE from 'three';
import { SCAN_MODES } from '../../sim/instruments/spatialAnalyzer';
import { UNIT_STATS } from '../../sim/units';
import { ACCENT, DARK, HULL, LENS, atSighting, cone, facts, type KindClient } from './parts';
import { KIND_NAME } from '../../sim/kinds';

/** The Witness Frame: finds things, and counts how many directions an object moves in. */
export const witnessFrame: KindClient = {
  page: {
    title: KIND_NAME.witness_frame,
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
      `Beside a heavy sighting, gravity can pull it off its station. The ${KIND_NAME.tender} helps.`,
    ],
  },
  brief: `detects at ${UNIT_STATS.witness_frame.detectRange} · faint bearings to ${UNIT_STATS.witness_frame.faintRange} · scans`,
  hull() {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.3, 12, 6), HULL);
    hull.rotation.x = Math.PI / 2;
    g.add(hull);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(6.4, 0.42, 4, 6), ACCENT);
    ring.position.z = -1;
    g.add(ring);
    for (const a of [0, Math.PI / 3, -Math.PI / 3]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.35, 0.6), DARK);
      strut.rotation.z = a;
      strut.position.z = -1;
      g.add(strut);
    }
    g.add(cone(1.7, 3, 6, LENS, 7.4));
    g.add(cone(2.2, 2, 6, DARK, -6.8, false));
    return { mesh: g, engine: new THREE.Vector3(0, 0, -7.8) };
  },
  icon(g, { c, poly }) {
    poly(6, 22, Math.PI / 6);
    g.beginPath();
    g.arc(c, c, 5, 0, Math.PI * 2);
    g.fillStyle = 'white';
    g.fill();
  },
  iconScale: 0.034,
  deploy: 'scan',
  // Its orders (step 12, Part 3): a quick or a deep scan of the selected sighting.
  commands: [
    {
      id: 'scan',
      label: 'Scan',
      tip: `Quick scan of the selected sighting from ${SCAN_MODES.quick.standoff} beyond its surface (${SCAN_MODES.quick.seconds} s): it settles the count unless something faint sits at the edge of hearing (or {mouse:order} the sighting)`,
      run: (x) => atSighting(x, 'it scans that one', (unitId, anomalyId) => ({ type: 'scan', unitId, anomalyId })),
    },
    {
      id: 'deepScan',
      label: 'Deep scan',
      tip: `Deep scan of the selected sighting: closer (${SCAN_MODES.deep.standoff} beyond its surface) and longer (${SCAN_MODES.deep.seconds} s), and it hears the faintest directions`,
      run: (x) => atSighting(x, 'it scans that one', (unitId, anomalyId) => ({ type: 'scan', unitId, anomalyId, depth: 'deep' })),
    },
  ],
};
