// The Gravimeter weighs by a free fall, then one timed orbit (Kepler's third law).

import { describe, expect, it } from 'vitest';
import type { AnomalyDef } from '../src/sim/anomalies/spec';
import type { Laws } from '../src/sim/physics';
import { World, type SectorDef } from '../src/sim/world';

const heavy: Laws = { G: 1, massScale: 50, c: Infinity };
const tesseract: AnomalyDef = { id: 'an-t', generator: 'mirrorShape', params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 }, pos: [0, 0, 0], radius: 24 };
const sector = (anomalies: AnomalyDef[], laws: Laws): SectorDef => ({
  id: 'gm', name: 'Gravimeter', seed: 'gm', radius: 1400, landmarks: [], laws, anomalies,
  units: [{ id: 'gm-1', kind: 'gravimeter', name: 'Gravimeter', pos: [0, 0, 110] }],
});
const weigh = (w: World, id = 'an-t') => {
  w.step();
  expect(w.submit({ type: 'weigh', unitId: 'gm-1', anomalyId: id }).ok).toBe(true);
  for (let i = 0; i < 6000 && !w.observations.length; i++) w.step();
  return w.anomaly(id)!.evidence.mass!;
};

describe('the Gravimeter', () => {
  it('weighs a lone shape by one orbit, within 2%', () => {
    const w = new World(sector([tesseract], heavy));
    const m = weigh(w);
    expect(m.orbits).toBe(1);
    expect(m.grade).toBe('good');
    expect(Math.abs(m.value - w.anomaly('an-t')!.mass) / w.anomaly('an-t')!.mass).toBeLessThan(0.02);
    expect(w.observations[0]).toMatchObject({ instrument: 'gravimeter', orbits: 1 });
  });

  it('says another mass nearby spoiled the weighing', () => {
    const neighbour: AnomalyDef = { id: 'an-n', generator: 'mirrorShape', params: { mirrors: 4, m1: 3, m2: 4, m3: 3, off: 1, omega1: 0.31, omega2: 0.17 }, pos: [0, 0, 190], radius: 26 };
    const m = weigh(new World(sector([tesseract, neighbour], heavy)));
    expect(m.grade).toBe('weak');
    expect(m.reasons.some((r) => r.startsWith('other masses pulled or pushed there too'))).toBe(true);
  });

  it('weighs a chaotic flow as steadily as a shape: its weight follows its long-run motion', () => {
    const lorenz: AnomalyDef = { id: 'an-t', generator: 'ringFlow', params: { N: 5, F: 8 }, pos: [0, 0, 0], radius: 34 };
    const w = new World(sector([lorenz], { G: 1, massScale: 0.5, c: Infinity }));
    const m = weigh(w);
    expect(Math.abs(m.value - w.anomaly('an-t')!.mass) / w.anomaly('an-t')!.mass).toBeLessThan(0.02);
  });

  it('weighs something too light for an orbit by its fall alone, and says so', () => {
    const m = weigh(new World(sector([tesseract], { G: 1, massScale: 0.15, c: Infinity })));
    expect(m.orbits).toBe(0);
    expect(m.grade).toBe('weak');
    expect(m.reasons[0]).toMatch(/too light to orbit/);
  });

  it('only a Gravimeter weighs', () => {
    const w = new World({ ...sector([tesseract], heavy), units: [{ id: 'fp-1', kind: 'flow_probe', name: 'Flow Probe', pos: [0, 0, 110] }] });
    w.step();
    expect(w.submit({ type: 'weigh', unitId: 'fp-1', anomalyId: 'an-t' }).ok).toBe(false);
  });
});
