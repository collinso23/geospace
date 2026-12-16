import * as THREE from 'three';
import { fmtEnergy } from '../../sim/economy';
import { KIND_NAME, KINDS, buildCost } from '../../sim/kinds';
import { UPGRADES, UPGRADE_IDS } from '../../sim/research';
import { LAWS_01 } from '../../content/rules01';
import { aOrAn, upperFirst, andList } from '../../shared/words';
import { JOB_LIMIT } from '../../shared/queue';
import { ACCENT, DARK, HULL, LENS, cone, facts, pct, type KindClient } from './parts';

const LEVELS = UPGRADES.fleet.levels;
/** "1, 2 or 3". */
const or = (xs: string[]) => `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`;

/** The Research Station (build order step 11c, Part 3): the first structure; it turns research points into upgrades. */
export const researchStation: KindClient = {
  page: {
    title: KIND_NAME.research_station,
    purpose: 'Turns research points into upgrades: each level costs points, rhythm and time. A structure: flown out once to its place, it works there with its engines off for good.',
    facts: facts('research_station', [
      `Built by the ${KIND_NAME.mothership}’s yard for ${fmtEnergy(buildCost('research_station', LAWS_01.c))} heat; it comes out docked, its charge filled from the store`,
      `A charge of ${fmtEnergy(KINDS.research_station.charge!.full)} ${KINDS.research_station.charge!.form}, drawn while it researches; ${aOrAn(KIND_NAME.tender)} tops it up`,
      `Upgrades so far: ${andList(UPGRADE_IDS.map((id) => `${UPGRADES[id].label} (to ${UPGRADES[id].levels.map((l) => fmtEnergy(l.value)).join(', ')})`))}. A level costs ${or(LEVELS.map((l) => fmtEnergy(l.points)))} points, ${or(LEVELS.map((l) => fmtEnergy(l.rhythm)))} rhythm, and ${or(LEVELS.map((l) => String(l.seconds / 60)))} minutes`,
    ]),
    how: [
      `Build it on the ${KIND_NAME.mothership}’s card (Build); it comes out docked in it.`,
      `Undock it (Undock all on the ${KIND_NAME.mothership}’s card, or select its card and press the Dock key), then send it where it will work with a move: there it is in place, its engines off for good.`,
      `All upgrades on its card opens the upgrades window: Research there sends an upgrade to the station with the fewest jobs. The points are paid when it starts, the rhythm as it works; given while the station is busy, it waits its turn in its queue (${JOB_LIMIT} jobs at most, the one at work included).`,
      `Keep its charge up: send ${aOrAn(KIND_NAME.tender)} to Transfer with it. ${upperFirst(aOrAn(KIND_NAME.tender))} takes rhythm from the ${KIND_NAME.mothership}’s store first, with Load on its own card.`,
    ],
    mind: [
      `In place it drifts toward whatever is heavy near it: put it somewhere quiet, away from heavy sightings and the ${KIND_NAME.mothership}, and where ${aOrAn(KIND_NAME.tender)} can reach it.`,
      'Its weight pulls a little: keep it away from a weighing.',
      'Out of charge it waits. Cancelled, it gives its points back, but the rhythm spent stays spent.',
      'Once in place it takes no move, follow or dock, and it never docks again.',
    ],
  },
  brief: `researches upgrades from points, rhythm and time; ${aOrAn(KIND_NAME.tender)} keeps its charge up`,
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
  barTip: (x) => `Charge ${pct(x.latest()?.charge ?? 0)} · drawn while it researches; ${aOrAn(KIND_NAME.tender)} tops it up (Transfer)`,
  // Its orders (step 12, Parts 3 and 5): the upgrades window, where research is given, and cancelling what it researches.
  commands: [
    {
      id: 'allUpgrades',
      label: 'All upgrades',
      tip: 'Every upgrade by kind: what each does, its level, now and next, and its cost; Research there adds one to a station’s queue',
      run: (x) => x.openUpgrades(),
    },
    {
      id: 'cancelResearch',
      label: 'Cancel',
      tip: 'Stop researching: the points come back; the rhythm spent stays spent',
      shown: (x) => x.units.some((u) => u.researching),
      run: (x) => {
        for (const u of x.units) if (u.researching) x.issue({ type: 'cancelResearch', unitId: u.id });
      },
    },
  ],
};
