import * as THREE from 'three';
import { fmtEnergy } from '../../sim/economy';
import { KINDS, buildCost } from '../../sim/kinds';
import { UPGRADES } from '../../sim/research';
import { tip } from '../ui/framework/tooltips';
import { ACCENT, DARK, HULL, LENS, cone, facts, pct, type KindClient } from './parts';

const LEVELS = UPGRADES.fleet.levels;
/** "1, 2 or 3". */
const or = (xs: string[]) => `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`;

/** The Research Station (build order step 11c, Part 3): the first structure; it turns research points into upgrades. */
export const researchStation: KindClient = {
  page: {
    title: 'Research Station',
    purpose: 'Turns research points into upgrades: each level costs points, rhythm and time. A structure: flown out once to its place, it works there with its engines off for good.',
    facts: facts('research_station', [
      `Built by the Mothership’s yard for ${fmtEnergy(buildCost('research_station', 100))} heat; it comes out docked, its charge filled from the store`,
      `A charge of ${fmtEnergy(KINDS.research_station.charge!.full)} rhythm, drawn while it researches; a Tender tops it up`,
      `Upgrades so far: the fleet limit (to 20, 24, 28), the Mothership’s maximum (to 3,400, 3,800), the Miner’s and the Tender’s stores (to ${UPGRADES.minerStore.levels.map((l) => fmtEnergy(l.value)).join(', ')}; ${UPGRADES.tenderStore.levels.map((l) => fmtEnergy(l.value)).join(', ')}) and the Anchor’s charge (to ${UPGRADES.anchorCharge.levels.map((l) => l.value).join(', ')} rhythm). A level costs ${or(LEVELS.map((l) => fmtEnergy(l.points)))} points, ${or(LEVELS.map((l) => fmtEnergy(l.rhythm)))} rhythm, and ${or(LEVELS.map((l) => String(l.seconds / 60)))} minutes`,
    ]),
    how: [
      'Build it in the Economy panel’s Yard; it comes out docked in the Mothership.',
      'Undock it (Undock all on the Mothership’s card, or select its card and press the Dock key), then send it where it will work with a move: there it is in place, its engines off for good.',
      'Research in the Economy panel’s Research section: pick an upgrade and press Research. The points are paid at once, the rhythm as it works.',
      'Keep its charge up: send a Tender to Transfer with it. A Tender takes rhythm from the Mothership’s store first, with Load in the Economy panel.',
    ],
    mind: [
      'In place it drifts toward whatever is heavy near it: put it somewhere quiet, away from heavy sightings and the Mothership, and where a Tender can reach it.',
      'Its weight pulls a little: keep it away from a weighing.',
      'Out of charge it waits. Cancelled, it gives its points back, but the rhythm spent stays spent.',
      'Once in place it takes no move, follow or dock, and it never docks again.',
    ],
  },
  brief: 'researches upgrades from points, rhythm and time; a Tender keeps its charge up',
  hull() {
    const g = new THREE.Group();
    // A squat core in a wide ring, with a panel either side: it works where it is set down.
    g.add(new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4), HULL));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(6.5, 0.5, 6, 20), DARK);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    for (const x of [7.6, -7.6]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(4, 0.2, 2.6), ACCENT);
      panel.position.set(x, 0, 0);
      g.add(panel);
    }
    g.add(cone(0.8, 2, 6, LENS, 3));
    g.add(cone(1.2, 1.6, 6, DARK, -2.8, false));
    return { mesh: g, engine: new THREE.Vector3(0, 0, -3.6) };
  },
  icon(g, { c, poly }) {
    // A square round a ring: set down, at work.
    poly(4, 20, 0);
    g.beginPath();
    g.arc(c, c, 7, 0, Math.PI * 2);
    g.stroke();
  },
  card(c, u, ctx) {
    const bar = c.querySelector('.bar') as HTMLElement;
    bar.classList.add('charge');
    tip(bar, () => `Charge ${pct(ctx.latest()?.charge ?? 0)} · drawn while it researches; a Tender tops it up (Transfer)`);
  },
};
