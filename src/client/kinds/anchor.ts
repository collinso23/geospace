import * as THREE from 'three';
import { fmtEnergy } from '../../sim/economy';
import { KIND_NAME, KINDS } from '../../sim/kinds';
import { UPGRADES } from '../../sim/research';
import { ANCHOR, TOW, UNIT_STATS } from '../../sim/units';
import { ANCHOR_FACTOR } from '../../sim/lifecycle';
import { aOrAn, andList, durationWords } from '../../shared/words';
import { button, tip } from '../ui/framework/tooltips';
import { ACCENT, DARK, HULL, cone, facts, h, pct, type KindClient } from './parts';

/** The Anchor: holds a sighting’s clock and place, and tows it, by gravity. */
export const anchor: KindClient = {
  page: {
    title: KIND_NAME.anchor,
    purpose: `Holds a sighting. Time slows its clock, so it lasts longer. Place slows its motion as a gravity tractor: the ${KIND_NAME.anchor} hovers on the side the sighting should go and lets its own mass pull, then circles it far out, where its pull keeps turning and mostly cancels. It tows structures in place too, to bring back one that has drifted.`,
    facts: facts('anchor', [
      `A full charge holds a clock about ${durationWords(ANCHOR.drainSeconds)}, or about ${durationWords(ANCHOR.placeSeconds)} of full thrust holding place; it refills in about ${durationWords(KINDS.anchor.charge!.seconds)}`,
      `With an economy (a new game): a full charge is ${fmtEnergy(KINDS.anchor.charge!.full)} ${KINDS.anchor.charge!.form}, refilled while docked in the ${KIND_NAME.mothership}, from its store, or topped up by ${aOrAn(KIND_NAME.tender)} out in the field`,
      `Research at ${aOrAn(KIND_NAME.research_station)} gives every ${KIND_NAME.anchor} a bigger charge (${UPGRADES.anchorCharge.levels.map((l) => l.value).join(', then ')} ${KINDS.anchor.charge!.form}): its holds and tows spend the same, so they last ${andList(UPGRADES.anchorCharge.levels.map((l) => String(l.value / KINDS.anchor.charge!.full)))} times as long, and a heavy flow can be towed farther`,
    ]),
    how: [
      'Stabilize sends it beside a sighting holding both.',
      'Time and Place on its card switch each hold; with both off it just follows the sighting, free, and recharges.',
      `Tow on its card, or the Tow key, with the ${KIND_NAME.anchor} at a sighting: click where to take it, and it pulls it there by gravity at up to ${TOW.speed} units/s and holds it. With another sighting you have weighed selected, it puts it in orbit round that one instead, as far out as you click, and lets go.`,
      `A structure in place (${aOrAn(KIND_NAME.research_station)}, a buoy) drifts under every pull. Select it with the ${KIND_NAME.anchor} and Tow: click where to take it, and the ${KIND_NAME.anchor} brings it there by gravity and holds it. Its weight is stated, so nothing needs weighing, and a light structure costs little charge. Time does nothing for a structure: it has no clock to hold.`,
    ],
    mind: [
      'It can only pull, so a sighting held in place wobbles a little and is pulled back.',
      `It is built heavy, as only it and the ${KIND_NAME.mothership} are: that is what pulls, and ships close by feel it slightly too.`,
      `A tow costs charge by the thrust it spends: a light sighting goes far on one charge, a heavy one only a short hop. An orbit can’t be too close in, where the core pulls harder than the ${KIND_NAME.anchor} can hold.`,
      'It lets go when its charge runs out.',
      `Two ${KIND_NAME.anchor}s on one sighting share the work. Holding one sighting away from another heavy one costs more charge: it must hover close in on the far side.`,
      'Beside a sighting that weighs below zero, its weight draws the sighting in: left idle beside a heavy one, it is chased off, the two speeding up together. Holding its place keeps one still while the charge lasts.',
    ],
  },
  brief: `mass ${UNIT_STATS.anchor.mass} · holds a sighting's clock and/or place`,
  hull() {
    const g = new THREE.Group();
    // A heavy ring round a dense core, with four claws: it holds things still. Drawn for a hull
    // of 6, then scaled to its own.
    const k = UNIT_STATS.anchor.radius / 6;
    g.scale.setScalar(k);
    g.add(new THREE.Mesh(new THREE.OctahedronGeometry(2.6, 1), HULL));
    g.add(new THREE.Mesh(new THREE.TorusGeometry(5, 0.7, 6, 18), DARK));
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const claw = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 2.6), ACCENT);
      claw.position.set(Math.cos(a) * 5, Math.sin(a) * 5, 0.9);
      g.add(claw);
    }
    g.add(cone(1.5, 2.4, 6, DARK, -3.4, false));
    return { mesh: g, engine: new THREE.Vector3(0, 0, -4.6 * k) };
  },
  icon(g, { c, poly }) {
    poly(8, 22, Math.PI / 8);
    g.beginPath();
    g.arc(c, c, 8, 0, Math.PI * 2);
    g.stroke();
  },
  deploy: 'stabilize',
  card(c, u, ctx) {
    const bar = c.querySelector('.bar') as HTMLElement;
    bar.classList.add('charge');
    tip(bar, () => {
      const now = ctx.latest()?.charge ?? 0;
      return `Charge ${pct(now)} · drains while holding a sighting, ${ctx.refillWords('refills otherwise')}`;
    });
    // Its orders: Tow always (the sighting it is with, or a sighting or structure selected with it), and
    // its two holds, shown and switchable while it is with a sighting.
    const toggles = h('div', 'anchor-holds');
    // The tow (build order step 10b): aim where to take the sighting it is with.
    const tow = button('hold', 'Tow', `Tow the sighting it is with ({key:tow}): click where to take it, and it pulls it there by gravity and holds it. Select a structure in place with the ${KIND_NAME.anchor}, and it tows that instead. Select another sighting you have weighed first, and it puts it in orbit round that one instead, as far out as you click. Drains with the thrust it spends: a heavy one costs far more.`);
    tow.onclick = (e) => {
      e.stopPropagation();
      ctx.controls.startTow(u.id);
    };
    toggles.append(tow);
    const hold = (key: 'time' | 'place', label: string, what: string) => {
      const b = button('hold', label, what);
      b.dataset.hold = key;
      b.onclick = (e) => {
        e.stopPropagation();
        const o = ctx.latest()?.order;
        if ((o?.type !== 'stabilize' && o?.type !== 'tow') || !o.holds) return;
        const next = { ...o.holds, [key]: !o.holds[key] };
        ctx.issue({ type: 'setAnchor', unitId: u.id, ...next });
      };
      toggles.append(b);
    };
    hold('time', 'Time', `Hold its clock: it runs slower while held (×${ANCHOR_FACTOR}). Drains the charge steadily.`);
    hold('place', 'Place', `Hold it in place: the ${KIND_NAME.anchor} hovers where its own pull brings the sighting to rest (a gravity tractor), then circles it far out. Drains with the thrust it spends.`);
    c.append(toggles);
  },
  light(c, u) {
    // Its holds show while it is with a sighting; Tow always shows.
    const holds = c.querySelector('.anchor-holds') as HTMLElement | null;
    if (holds) {
      const h0 = u.order?.type === 'stabilize' || u.order?.type === 'tow' ? u.order.holds : undefined;
      for (const b of holds.querySelectorAll<HTMLButtonElement>('button[data-hold]')) {
        b.hidden = !h0;
        b.classList.toggle('on', !!h0?.[b.dataset.hold as 'time' | 'place']);
      }
    }
  },
};
