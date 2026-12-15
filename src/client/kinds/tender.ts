import * as THREE from 'three';
import { ENERGY, fmtEnergy } from '../../sim/economy';
import { KIND_NAME, KINDS, fullEngines } from '../../sim/kinds';
import { UPGRADES } from '../../sim/research';
import { TENDER, UNIT_STATS } from '../../sim/units';
import { LAWS_01 } from '../../content/rules01';
import { carriedWords } from '../ui/economy';
import { button, tip } from '../ui/framework/tooltips';
import { ACCENT, DARK, HULL, LENS, cone, facts, h, pct, type KindClient } from './parts';
import { aOrAn } from '../../shared/words';

/** The Tender: beams power to ships’ engines, and carries energy between ships. */
export const tender: KindClient = {
  page: {
    title: KIND_NAME.tender,
    purpose: 'Beams power so other ships’ engines push harder: their ion drives give more thrust with more power, to hold stations against strong pulls.',
    facts: facts('tender', [
      `Wide: shared among every ship within ${TENDER.wideRange} of it · Narrow: all to one ship up to ${TENDER.narrowRange} away`,
      `A full charge gives about ${Math.round(TENDER.drainSeconds)} s at full output; it refills while nothing draws`,
      `With an economy (a new game): a full charge is ${fmtEnergy(KINDS.tender.charge!.full)} ${KINDS.tender.charge!.form}. It carries up to ${fmtEnergy(KINDS.tender.carry!)} in all, and refills its charge from the ${KINDS.tender.charge!.form} it carries, or docked in the ${KIND_NAME.mothership}`,
      `Built for its load: energy weighs, and a full store weighs ${fmtEnergy(KINDS.tender.carry! / LAWS_01.c ** 2)}, against its hull’s ${UNIT_STATS.tender.mass}, so full its engines give ${fullEngines('tender', LAWS_01.c).toFixed(1)} of their ${UNIT_STATS.tender.accel} units/s²`,
      `Research at ${aOrAn(KIND_NAME.research_station)} gives its store more room (${UPGRADES.tenderStore.levels.map((l) => fmtEnergy(l.value)).join(', then ')}), with engines to move its weight`,
    ]),
    how: [
      'Off, Wide and Narrow are on its card. For Narrow, select the ship to beam to first, or press Narrow and right-click that ship. On Narrow, right-click another ship to switch.',
      `Transfer on its card, or the Transfer key (select the other ship first, or press it and right-click the ship): alongside ${aOrAn(KIND_NAME.miner)} it takes the ${KIND_NAME.miner}’s store; alongside the ${KIND_NAME.mothership} it unloads into its store; alongside ${aOrAn(KIND_NAME.anchor)} or another ${KIND_NAME.tender} it tops up its charge from its ${KINDS.tender.charge!.form}. Energy moves at ${fmtEnergy(ENERGY.transferRate)} a second.`,
      'On Narrow it follows the ship it powers, so that ship never flies out of reach. Wide is a setting, not an order: park it near the ships that need it.',
    ],
    mind: [
      'Ships draw only what their engines need beyond their own, so its charge drains only when the power is used.',
      'A light ship gains more from the same power than a heavy one.',
    ],
  },
  brief: `beams power: wide (${TENDER.wideRange}) or narrow (${TENDER.narrowRange}); carries energy between ships`,
  hull() {
    const g = new THREE.Group();
    // A long body with a wide dish forward: it beams power.
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 7, 6).rotateX(Math.PI / 2), HULL));
    const dish = new THREE.Mesh(new THREE.ConeGeometry(4.2, 1.6, 12, 1, true), ACCENT);
    dish.rotation.x = -Math.PI / 2;
    dish.position.z = 4.2;
    g.add(dish);
    g.add(cone(0.4, 2.6, 5, LENS, 5.6));
    g.add(cone(1.4, 2.2, 6, DARK, -4.4, false));
    return { mesh: g, engine: new THREE.Vector3(0, 0, -5.4) };
  },
  icon(g, { c, poly }) {
    poly(6, 22, 0);
    g.beginPath();
    g.moveTo(c - 10, c);
    g.lineTo(c + 10, c);
    g.moveTo(c, c - 10);
    g.lineTo(c, c + 10);
    g.stroke();
  },
  card(c, u, ctx) {
    const bar = c.querySelector('.bar') as HTMLElement;
    bar.classList.add('charge');
    tip(bar, () => {
      const now = ctx.latest()?.charge ?? 0;
      const s = ctx.latest()?.stores;
      const own = ctx.latest()?.engines;
      const carries = s ? ` · carries ${carriedWords(s)} of ${fmtEnergy(ctx.latest()?.carry ?? KINDS.tender.carry ?? 0)} at most${own !== undefined ? `, which slows it: its engines give ${own.toFixed(1)} of ${UNIT_STATS.tender.accel}` : ''}` : '';
      return `Charge ${pct(now)} · drains as ships draw its power, ${ctx.refillWords('refills while nothing draws')}${carries}`;
    });
    const modes = h('div', 'tender-beam');
    const mode = (m: 'off' | 'wide' | 'narrow', label: string, what: string) => {
      const b = button('hold', label, what);
      b.dataset.mode = m;
      b.onclick = (e) => {
        e.stopPropagation();
        const target = [...ctx.controls.selection].find((id) => id !== u.id);
        ctx.controls.awaitBeamTarget(null);
        if (m === 'narrow' && !target) {
          ctx.controls.awaitBeamTarget(u.id);
          return ctx.toast(`Right-click the ship ${u.name} should beam to (Esc cancels).`);
        }
        ctx.issue({ type: 'beam', unitId: u.id, mode: m, ...(m === 'narrow' ? { targetId: target } : {}) });
      };
      modes.append(b);
    };
    mode('off', 'Off', 'Beam off: nothing draws on its charge (with an economy it refills from the rhythm it carries, or docked).');
    mode('wide', 'Wide', `Share its power among every ship within ${TENDER.wideRange} units of it: their engines push harder against gravity.`);
    mode('narrow', 'Narrow', `All its power to one ship up to ${TENDER.narrowRange} units away, and it keeps with that ship: select the ship first, or press Narrow and right-click it.`);
    // Carrying energy (build order step 11b): take a miner's store, unload into a Mothership, or top up a charge.
    const transfer = button('hold', 'Transfer', `Fly alongside another ship and move energy ({key:transfer}): take ${aOrAn(KIND_NAME.miner)}’s store, unload into the ${KIND_NAME.mothership}, or top up ${aOrAn(KIND_NAME.anchor)}’s or ${aOrAn(KIND_NAME.tender)}’s charge from its rhythm. Select that ship first, or press Transfer and right-click it`);
    transfer.onclick = (e) => {
      e.stopPropagation();
      ctx.controls.startTransfer(u.id);
    };
    modes.append(transfer);
    c.append(modes);
  },
  light(c, u, controls) {
    const beam = c.querySelector('.tender-beam') as HTMLElement | null;
    // Narrow lights while it waits for the ship to beam to.
    const mode = controls.beamPick === u.id ? 'narrow' : (u.beam?.mode ?? 'off');
    if (beam) for (const b of beam.querySelectorAll<HTMLButtonElement>('button')) b.classList.toggle('on', mode === b.dataset.mode);
  },
};
