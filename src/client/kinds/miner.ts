import * as THREE from 'three';
import { ENERGY, fmtEnergy } from '../../sim/economy';
import { KIND_NAME, KINDS, fullEngines } from '../../sim/kinds';
import { UPGRADES } from '../../sim/research';
import { UNIT_STATS } from '../../sim/units';
import { FORMS, MINING } from '../../sim/mining';
import { ENERGY_FORMS } from '../../shared/protocol';
import { LAWS_01 } from '../../content/rules01';
import { aOrAn, shareWord, upperFirst } from '../../shared/words';
import { carriedWords } from '../ui/economy';
import { button, tip } from '../ui/framework/tooltips';
import { ACCENT, DARK, HULL, LENS, cone, facts, h, type KindClient } from './parts';

/** The Miner (build order step 11b): drains a confirmed sighting’s motion by tides into its store. */
export const miner: KindClient = {
  page: {
    title: KIND_NAME.miner,
    purpose: `Drains a confirmed sighting’s motion by tides into its store: the energy the fleet runs on. A turning sighting raises a tide that turns with it, and the ${KIND_NAME.miner}’s resonator, tuned to that rhythm, takes the energy, as the Moon slowly slows the Earth’s spin.`,
    facts: facts('miner', [
      `Carries up to ${fmtEnergy(KINDS.miner.carry!)} in all; docked in the ${KIND_NAME.mothership}, it unloads at ${fmtEnergy(ENERGY.transferRate)} a second`,
      `Energy weighs: full, its store weighs ${fmtEnergy(KINDS.miner.carry! / LAWS_01.c ** 2)}, and its engines give ${fullEngines('miner', LAWS_01.c).toFixed(1)} of their ${UNIT_STATS.miner.accel} units/s²`,
      `Research at ${aOrAn(KIND_NAME.research_station)} gives its store more room (${UPGRADES.minerStore.levels.map((l) => fmtEnergy(l.value)).join(', then ')}), with engines to move its weight: full, it works where it did`,
      `${upperFirst(ENERGY_FORMS.map((f) => `${f} from ${FORMS[f].words}`).join(', '))} (only part of a chaotic motion’s energy can be kept: the rest is radiated away)`,
    ]),
    how: [
      `Select a sighting you have confirmed and press Mine on its card, or right-click the sighting with the ${KIND_NAME.miner} selected.`,
      `It flies to its working range, as close as its engines, slowed by a full store, can hold against the pull with ${shareWord(1 - MINING.hold)} to spare, tunes to the motion for a few seconds, then draws. Its circle there speeds up gently, so it keeps its place.`,
      `It stops when its store is full, when the motion has slowed too far to be worth drawing, or when you stop it. Beside a heavy sighting it first backs out clear of its pull, and lets go behind it as it goes. Dock it, or send ${aOrAn(KIND_NAME.tender)}, to unload.`,
    ],
    mind: [
      'Only a confirmed sighting can be mined: the resonator has to be tuned to its motion, and only a confirmed sighting’s motion is known.',
      'Mining spends what you studied: the sighting’s motion slows, it weighs a little less and lasts a little less, and readings taken after the change are marked.',
      'Light sightings hold little and drain over minutes; chaotic ones hold millions, but pull hard, so it works from farther off.',
      'A sighting that weighs below zero has nothing to give: it says so, and stops.',
    ],
  },
  brief: `mass ${UNIT_STATS.miner.mass} · mines a confirmed sighting by tides into its store: spin, rhythm or heat`,
  hull() {
    const g = new THREE.Group();
    // A squat body hung with a heavy ring: the resonator that raises its tide (build order step 11b).
    g.add(new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 0), HULL));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.8, 6, 12), ACCENT);
    g.add(ring);
    g.add(cone(0.6, 2.4, 6, LENS, 3));
    g.add(cone(1.3, 2, 6, DARK, -2.8, false));
    return { mesh: g, engine: new THREE.Vector3(0, 0, -4) };
  },
  icon(g, { c }) {
    // A ring round a filled heart: the resonator (build order step 11b).
    g.beginPath();
    g.arc(c, c, 20, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(c, c, 7, 0, Math.PI * 2);
    g.fill();
  },
  deploy: 'mine',
  card(c, u, ctx) {
    // The miner (build order step 11b): its bar is its order's progress, its store in the tip.
    const bar = c.querySelector('.bar') as HTMLElement;
    tip(bar, () => {
      const s = ctx.latest()?.stores;
      const own = ctx.latest()?.engines;
      const slowed = own !== undefined ? ` · its load slows it: its engines give ${own.toFixed(1)} of ${UNIT_STATS.miner.accel}` : '';
      return `Its store: ${s ? carriedWords(s) : 'empty'} · ${fmtEnergy(ctx.latest()?.carry ?? KINDS.miner.carry ?? 0)} at most${slowed} · dock it, or send ${aOrAn(KIND_NAME.tender)}, to unload`;
    });
    const row = h('div', 'miner-mine');
    const mine = button('hold', 'Mine', `Mine the selected sighting (or right-click a sighting with the ${KIND_NAME.miner} selected): one you have confirmed. It works up close and drains its motion by tides into its store: spin from shapes and clouds, rhythm from tori and the loop, heat from chaos. The sighting slows, and lasts a little less`);
    mine.onclick = (e) => {
      e.stopPropagation();
      const an = ctx.controls.selectedAnomaly;
      if (!an) return ctx.toast('Select a confirmed sighting first.', 'error');
      ctx.issue({ type: 'mine', unitId: u.id, anomalyId: an });
    };
    row.append(mine);
    c.append(row);
  },
};
