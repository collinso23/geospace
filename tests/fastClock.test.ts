// A ship's clock runs fast where something pushes it away (build order step 9b): a hill rather than a
// well. Its view says so once it is 1% fast, as it does once 1% slow, and the field guide notes it.

import { describe, expect, it } from 'vitest';
import { LAWS_01 } from '../src/content/sector01';
import type { AnomalyDef } from '../src/sim/anomalies/spec';
import { buildSnapshot } from '../src/sim/visibility';
import { World, type SectorDef } from '../src/sim/world';

const shape: AnomalyDef = { id: 'an-t', generator: 'mirrorShape', params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 }, pos: [0, 0, 0], radius: 24 };
/** A heavy ring flow in Nullspace, 120 units past where the Anchor will keep station. */
const hidden: AnomalyDef = { id: 'null-h', generator: 'ringFlow', params: { N: 5, F: 8.5 }, pos: [0, 0, 184], radius: 34, layer: 'null' };
const sector: SectorDef = {
  id: 'fast', name: 'Fast clock', seed: 'fast', radius: 1400, landmarks: [], laws: LAWS_01, anomalies: [shape, hidden],
  units: [{ id: 'anc-1', kind: 'anchor', name: 'Anchor', pos: [0, 0, 70] }],
};

describe('a fast clock', () => {
  it('beside a heavy hidden body, a ship at work has a clock 1% fast or more: its view carries it, and the field guide notes it once', () => {
    const w = new World(sector);
    w.step();
    w.anomaly('an-t')!.detected = true; // found, as by its own ships
    expect(w.submit({ type: 'stabilize', unitId: 'anc-1', anomalyId: 'an-t', time: false, place: false })).toEqual({ ok: true });
    let clock: number | undefined;
    for (let i = 0; i < 300 && clock === undefined; i++) {
      w.step();
      const u = buildSnapshot(w, 1).units[0];
      if (u.order?.phase === 'following' && u.clock !== undefined) clock = u.clock;
    }
    expect(clock).toBeGreaterThanOrEqual(1.01);
    expect(w.lightMoments.filter((m) => m.kind === 'pushed')).toHaveLength(1);
    expect(w.lightMoments.find((m) => m.kind === 'pushed')).toMatchObject({ who: 'Anchor', anomalyId: 'an-t' });
  });

  it('a clock within 1% either way stays out of the view', () => {
    const w = new World(sector);
    w.step();
    for (const [rate, shown] of [[1.005, false], [0.995, false], [1.01, true], [0.99, true]] as const) {
      w.units[0].clock = rate;
      expect(buildSnapshot(w, 1).units[0].clock !== undefined).toBe(shown);
    }
  });
});
