import * as THREE from 'three';
import { UNIT_STATS } from '../../sim/units';
import { KIND_NAME, KIND_LIST } from '../../sim/kinds';
import { PAIR_HALF_BASELINE, WATCH_SECONDS } from '../../sim/instruments/projection';
import { SURVEY } from '../../sim/instruments/survey';
import { pairFor } from '../input/dispatch';
import { ACCENT, DARK, HULL, LENS, facts, sighting, type CommandContext, type KindClient } from './parts';

/** A survey of the selected sighting by the selected pair, or the selected scout with the nearest idle one. */
function survey(x: CommandContext, depth: 'quick' | 'deep'): void {
  const a = sighting(x, 'the pair surveys that one');
  if (!a) return;
  const here = x.all.filter((u) => u.galaxy === x.units[0].galaxy);
  const [s, t] = pairFor(a.pos, here, x.controls.selection).ids;
  if (!s || !t) return x.toast('A survey needs two scouts, and no idle one is free: select two.', 'error');
  x.issue(depth === 'deep' ? { type: 'projectionScan', unitIds: [s, t], anomalyId: a.id, depth: 'deep' } : { type: 'projectionScan', unitIds: [s, t], anomalyId: a.id });
}

/** True while no other kind is as fast, nor has engines as strong. */
const FASTEST = KIND_LIST.every((k) => k === 'parallax_scout' || (UNIT_STATS[k].maxSpeed < UNIT_STATS.parallax_scout.maxSpeed && UNIT_STATS[k].accel < UNIT_STATS.parallax_scout.accel));

/** The Parallax Scouts: a pair that sees an object’s shadow from one view. */
export const parallaxScout: KindClient = {
  page: {
    title: `${KIND_NAME.parallax_scout}s`,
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
      ...(FASTEST ? ['The fastest ships with the strongest engines: gravity rarely troubles them.'] : []),
    ],
  },
  brief: `detects at ${UNIT_STATS.parallax_scout.detectRange} · two hold a view (baseline ${2 * PAIR_HALF_BASELINE})`,
  hull() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(2, 0), HULL);
    body.scale.set(0.75, 0.45, 2.3);
    g.add(body);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.18, 1.5), DARK);
    fin.position.z = -1.3;
    g.add(fin);
    for (const x of [2.8, -2.8]) {
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 1.4), ACCENT);
      tip.position.set(x, 0, -1.3);
      g.add(tip);
    }
    const lens = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), LENS);
    lens.position.z = 4.5;
    g.add(lens);
    return { mesh: g, engine: new THREE.Vector3(0, 0, -4.8) };
  },
  icon(g, { poly }) {
    poly(3, 22, -Math.PI / 2);
  },
  // Its orders (step 12, Part 3): a survey or a deep survey of the selected sighting, by a pair.
  commands: [
    {
      id: 'survey',
      label: 'Survey',
      tip: `Survey the selected sighting: the pair finds a clear view by itself, warmer or colder (up to ${SURVEY.quick.views} views), and captures it (or {mouse:order} the sighting)`,
      run: (x) => survey(x, 'quick'),
    },
    {
      id: 'deepSurvey',
      label: 'Deep survey',
      tip: `Deep survey of the selected sighting: up to ${SURVEY.deep.views} views, and a moving path is watched ${WATCH_SECONDS} s before it is captured`,
      run: (x) => survey(x, 'deep'),
    },
  ],
};
