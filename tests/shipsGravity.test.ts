// Ships in a vacuum: they fly and hold by thrust, and gravity stronger than their engines wins.

import { describe, expect, it } from 'vitest';
import type { AnomalyDef } from '../src/sim/anomalies/spec';
import { dist3, len3 } from '../src/sim/math/vec';
import { stepFree, type Body, type Laws } from '../src/sim/physics';
import { UNIT_STATS, steer, type Unit } from '../src/sim/units';
import { World, type SectorDef } from '../src/sim/world';

const probe = (): Unit => ({ id: 'fp-1', kind: 'flow_probe', name: 'Flow Probe', pos: [0, 0, 0], vel: [0, 0, 0], forward: [0, 0, 1], order: null });

describe('flying by thrust', () => {
  it('holds a point against a pull its engines can match, and says how hard they work', () => {
    const u = probe();
    const g: [number, number, number] = [0, -3, 0];
    for (let i = 0; i < 200; i++) steer(u, [0, 0, 0], 0.1, [0, 0, 0], g);
    expect(len3(u.pos)).toBeLessThan(0.6);
    expect(u.strain).toBeCloseTo(3 / UNIT_STATS.flow_probe.accel, 3);
  });

  it('is carried away by a pull stronger than its engines, at full thrust', () => {
    const u = probe();
    const g: [number, number, number] = [0, -12, 0];
    for (let i = 0; i < 50; i++) steer(u, [0, 0, 0], 0.1, [0, 0, 0], g);
    expect(u.pos[1]).toBeLessThan(-10);
    expect(u.strain).toBe(1);
  });

  it('without gravity, flies exactly as before', () => {
    const u = probe();
    let arrived = false;
    for (let i = 0; i < 400 && !arrived; i++) arrived = steer(u, [100, 0, 0], 0.1);
    expect(arrived).toBe(true);
    expect(u.pos).toEqual([100, 0, 0]);
    expect(u.strain).toBe(0);
  });
});

describe('tides', () => {
  it('a pair falling toward a mass stretches along the line to it and squeezes across it', () => {
    const laws: Laws = { G: 1, massScale: 1, c: Infinity };
    const mass: Body = { id: 'm', pos: [0, 0, 0], vel: [0, 0, 0], mass: 50000, radius: 20 };
    const near = (id: string, pos: [number, number, number]): Body => ({ id, pos, vel: [0, 0, 0], mass: 1e-9, radius: 1 });
    const along = [near('a', [200, 0, 0]), near('b', [240, 0, 0])];
    const across = [near('c', [220, 0, -20]), near('d', [220, 0, 20])];
    const d0 = { along: dist3(along[0].pos, along[1].pos), across: dist3(across[0].pos, across[1].pos) };
    for (let i = 0; i < 100; i++) {
      stepFree(along, [mass], laws, 0.1);
      stepFree(across, [mass], laws, 0.1);
    }
    expect(dist3(along[0].pos, along[1].pos)).toBeGreaterThan(d0.along + 1);
    expect(dist3(across[0].pos, across[1].pos)).toBeLessThan(d0.across - 1);
  });
});

describe('work under gravity', () => {
  const heavy: Laws = { G: 1, massScale: 0.5, c: Infinity };
  const def: AnomalyDef = { id: 'an-a', generator: 'lorenz96', params: { N: 5, F: 8, timeScale: 0.5 }, pos: [0, 0, 120], radius: 34 };
  const sector = (laws?: Laws): SectorDef => ({
    id: 'g', name: 'Gravity', seed: 'g', radius: 1400, anomalies: [def], landmarks: [],
    units: [{ id: 'fp-1', kind: 'flow_probe', name: 'Flow Probe', pos: [0, 0, 0] }],
    ...(laws ? { laws } : {}),
  });
  const probeIt = (w: World) => {
    w.step(); // found from here
    expect(w.submit({ type: 'probe', unitId: 'fp-1', anomalyId: 'an-a' }).ok).toBe(true);
    for (let i = 0; i < 1200 && !w.observations.length; i++) w.step();
    return w.anomalies[0].evidence.dynamics!;
  };

  it('a probe pulled off its station says so, and its reading is weaker', () => {
    const w = new World(sector(heavy));
    const slot = probeIt(w);
    expect(slot.grade).toBe('weak');
    expect(slot.reasons.some((r) => r.startsWith('pulled off station by gravity'))).toBe(true);
  });

  it('with no gravity the same probe is good', () => {
    const slot = probeIt(new World(sector()));
    expect(slot.reasons.some((r) => r.startsWith('pulled off station'))).toBe(false);
  });
});
