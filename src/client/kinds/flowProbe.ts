import * as THREE from 'three';
import { UNIT_STATS } from '../../sim/units';
import { PROBE } from '../../sim/instruments/dynamicsProbe';
import { ACCENT, DARK, HULL, LENS, atSighting, cone, facts, type KindClient } from './parts';
import { KIND_NAME } from '../../sim/kinds';

/** The Flow Probe: measures chaos, rigidity and surge up close. */
export const flowProbe: KindClient = {
  page: {
    title: KIND_NAME.flow_probe,
    purpose: 'Measures whether nearby paths drift apart (chaos), whether the object keeps its shape (rigid), and how much its motion surges and ebbs.',
    facts: facts('flow_probe', [`Works ${PROBE.standoff} beyond the surface for ${UNIT_STATS.flow_probe.duration} s`]),
    how: ['Probe sends it in close and starts the measurement.'],
    mind: [
      'It works closest in, where pulls are strongest: near heavy flows it can be pulled off its station, and its reading says so.',
      'An ambiguous result means drift and noise were too close to call: probe again.',
    ],
  },
  brief: `detects at ${UNIT_STATS.flow_probe.detectRange} · probes from ${PROBE.standoff}, ${UNIT_STATS.flow_probe.duration} s`,
  hull() {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(2.1, 0), HULL));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.22, 4, 10), ACCENT);
    ring.rotation.x = 0.35;
    g.add(ring);
    g.add(cone(0.5, 4, 5, LENS, 3.7));
    g.add(cone(1.2, 2.6, 5, DARK, -2.9, false));
    return { mesh: g, engine: new THREE.Vector3(0, 0, -4.3) };
  },
  icon(g, { poly }) {
    poly(4, 22, 0);
  },
  deploy: 'probe',
  // Its order (step 12, Part 3): probe the selected sighting.
  commands: [
    {
      id: 'probe',
      label: 'Probe',
      tip: `Probe the selected sighting from ${PROBE.standoff} beyond its surface for ${UNIT_STATS.flow_probe.duration} s: do nearby paths drift apart, and does it keep its shape? (or {mouse:order} the sighting)`,
      run: (x) => atSighting(x, 'it probes that one', (unitId, anomalyId) => ({ type: 'probe', unitId, anomalyId })),
    },
  ],
};
