// The Tender: power beamed to ships lets their ion drives push harder against gravity.

import { describe, expect, it } from 'vitest';
import { add3 } from '../src/sim/math/vec';
import { TENDER, UNIT_STATS } from '../src/sim/units';
import { KINDS } from '../src/sim/kinds';
import { buildSnapshot } from '../src/sim/visibility';
import { World, type SectorDef } from '../src/sim/world';

const sector = (): SectorDef => ({
  id: 'tender', name: 'Tender', seed: 'tender', radius: 1400, anomalies: [], landmarks: [],
  units: [
    { id: 'tnd-1', kind: 'tender', name: 'Tender', pos: [0, 0, 0] },
    { id: 'fp-1', kind: 'flow_probe', name: 'Flow Probe', pos: [30, 0, 0] },
    { id: 'ps-1', kind: 'parallax_scout', name: 'Scout', pos: [0, 0, 40] },
    { id: 'wf-1', kind: 'witness_frame', name: 'Witness Frame', pos: [200, 0, 0] },
  ],
});

describe('the Tender', () => {
  it('a wide beam shares its power among every ship in reach; light ships gain more', () => {
    const w = new World(sector());
    expect(w.submit({ type: 'beam', unitId: 'tnd-1', mode: 'wide' }).ok).toBe(true);
    w.step();
    w.step();
    const share = TENDER.thrust / 2;
    expect(w.unit('fp-1')!.boost).toBeCloseTo(share / UNIT_STATS.flow_probe.mass, 9);
    expect(w.unit('ps-1')!.boost).toBeCloseTo(share / UNIT_STATS.parallax_scout.mass, 9);
    expect(w.unit('wf-1')!.boost).toBe(0); // out of reach
    const view = buildSnapshot(w, 1).units.find((u) => u.id === 'tnd-1')!;
    expect(view.beam).toMatchObject({ mode: 'wide', to: ['fp-1', 'ps-1'] });
  });

  it('a narrow beam gives one ship everything, within its range', () => {
    const w = new World(sector());
    expect(w.submit({ type: 'beam', unitId: 'tnd-1', mode: 'narrow', targetId: 'wf-1' }).ok).toBe(true);
    w.step();
    w.step();
    expect(w.unit('wf-1')!.boost).toBeCloseTo(TENDER.thrust / UNIT_STATS.witness_frame.mass, 9);
    w.unit('wf-1')!.pos = [TENDER.narrowRange + 10, 0, 0];
    w.step();
    expect(w.unit('wf-1')!.boost).toBe(0);
    expect(w.submit({ type: 'beam', unitId: 'tnd-1', mode: 'narrow' }).ok).toBe(false);
    expect(w.submit({ type: 'beam', unitId: 'fp-1', mode: 'wide' }).ok).toBe(false);
  });

  it('drains only while its power is drawn, refills otherwise, and switches off when spent', () => {
    const w = new World(sector());
    w.submit({ type: 'beam', unitId: 'tnd-1', mode: 'narrow', targetId: 'fp-1' });
    w.step();
    const t = w.unit('tnd-1')!;
    t.charge = 0.5;
    for (let i = 0; i < 50; i++) w.step(); // the probe sits still: it draws nothing
    expect(t.charge).toBeCloseTo(0.5 + (50 * 0.1) / KINDS.tender.charge!.seconds, 6);
    // Send the probe far off at full speed: its engines want more than their own, and draw.
    w.submit({ type: 'move', unitIds: ['fp-1'], target: add3(w.unit('fp-1')!.pos, [0, 0, 200]) });
    w.step();
    const before = t.charge!;
    w.step();
    expect(buildSnapshot(w, 1).units.find((u) => u.id === 'tnd-1')!.beam!.drawing).toBeGreaterThan(0);
    for (let i = 0; i < 10; i++) w.step();
    expect(t.charge!).toBeLessThan(before);
    // Spent while drawing (turning the probe round takes its full thrust): the beam switches off.
    t.charge = 0.0001;
    w.submit({ type: 'move', unitIds: ['fp-1'], target: [30, 0, -300] });
    for (let i = 0; i < 5; i++) w.step();
    expect(t.beam).toBeUndefined();
    expect(w.events.some((e) => e.text.includes('charge spent; beam off'))).toBe(true);
  });
});
