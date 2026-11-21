// The pair maker (build order step 9a, Part 3; the force lab only): Add partner makes a sighting's
// exact opposite, so the two run away together; Flip pair swaps their places, turning the drive
// round; the Selected panel's readout names the partner and how well the weights match.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { pairDirection, pairText, partnerOf } from '../src/client/lab/selected';
import type { Scenario } from '../src/shared/lab';
import type { Vec3 } from '../src/shared/protocol';
import { applyEdit, buildLabState } from '../src/sim/labView';
import { add3, dist3, len3 } from '../src/sim/math/vec';
import { scenarioFromWorld, scenarioSector } from '../src/sim/scenario';
import { worldTotals } from '../src/sim/totals';
import { World } from '../src/sim/world';

const file = (name: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../lab/scenarios/${name}.json`), 'utf8')) as Scenario;
const run = (w: World, ticks: number, each?: () => void) => {
  for (let i = 0; i < ticks; i++) {
    w.step();
    each?.();
  }
};
/** One ring of 5 (runaway-pair's), at rest where asked, in a world of the runaway pair's laws and edge. */
function single(at: Vec3 = [0, 0, 0], extra: Partial<Scenario> = {}): World {
  const base = file('runaway-pair');
  const { negative: _n, ...one } = base.anomalies[0];
  return new World(scenarioSector({ ...base, anomalies: [{ ...one, id: 'an-a', pos: at, vel: [0, 0, 0] }], expect: [], ...extra }));
}
const finite = (w: World) => w.anomalies.every((a) => [...a.pos, ...a.vel, a.mass].every(Number.isFinite));

describe('the pair maker: Add partner', () => {
  it('makes an exact opposite: the same object, size and clock, in its layer, moving as it moves, at the offset, its weight exactly minus', () => {
    const w = single();
    w.labSetVelocity('an-a', [3, 1, -2]);
    run(w, 50);
    const a = w.anomaly('an-a')!;
    expect(applyEdit(w, { kind: 'partner', id: 'an-a', newId: 'an-p', offset: [-136, 0, 0] })).toBeNull();
    const p = w.anomaly('an-p')!;
    expect(p.mass).toBe(-a.mass);
    expect(p.def.negative).toBe(true);
    expect(p.def.layer).toBeUndefined();
    expect(p.def.generator).toBe(a.def.generator);
    expect(p.def.params).toEqual(a.def.params);
    expect(p.def.radius).toBe(a.def.radius);
    expect(p.vel).toEqual(a.vel);
    expect(p.pos).toEqual(add3(a.pos, [-136, 0, 0]));
    expect(p.spawned).toBeFalsy();
    expect(p.detected).toBe(true);
    // A negative weight's partner is positive; a Nullspace sighting's partner is in Nullspace.
    expect(applyEdit(w, { kind: 'layer', id: 'an-p', layer: 'null' })).toBeNull();
    expect(applyEdit(w, { kind: 'partner', id: 'an-p', newId: 'an-q', offset: [0, 80, 0] })).toBeNull();
    const q = w.anomaly('an-q')!;
    expect(q.def.negative).toBeUndefined();
    expect(q.def.layer).toBe('null');
    expect(q.mass).toBe(a.mass);
  });

  it('matches a heated sighting’s weight exactly too, heat and all', () => {
    const s = file('layers-tide');
    const w = new World(scenarioSector(s));
    run(w, s.ticks ?? 300);
    const hot = w.anomalies.find((x) => x.def.paces?.length)!;
    expect(hot).toBeDefined();
    expect(hot.mass).not.toBe(hot.restMass);
    expect(applyEdit(w, { kind: 'partner', id: hot.def.id, newId: 'an-cold', offset: [0, 0, 200] })).toBeNull();
    expect(w.anomaly('an-cold')!.mass).toBe(-hot.mass);
  });

  it('refuses what it can’t make, and Undo takes the partner out', () => {
    const w = single();
    expect(applyEdit(w, { kind: 'partner', id: 'an-none', newId: 'an-p', offset: [1, 0, 0] })).toMatch(/not a sighting/);
    expect(applyEdit(w, { kind: 'partner', id: 'an-a', newId: 'an-a', offset: [1, 0, 0] })).toMatch(/already in this world/);
    expect(applyEdit(w, { kind: 'partner', id: 'an-a', newId: 'an-p', offset: [1, Number.NaN, 0] })).toMatch(/three numbers/);
    expect(applyEdit(w, { kind: 'partner', id: 'an-a', newId: '', offset: [1, 0, 0] })).toMatch(/needs an id/);
    // Undo is the world as it stood before the edit, picked up again.
    const before = scenarioFromWorld(w);
    expect(applyEdit(w, { kind: 'partner', id: 'an-a', newId: 'an-p', offset: [-136, 0, 0] })).toBeNull();
    expect(new World(scenarioSector(before)).anomaly('an-p')).toBeUndefined();
    // Save as keeps the pair, exactly opposite.
    const again = new World(scenarioSector(scenarioFromWorld(w)));
    expect(again.anomaly('an-p')!.mass).toBe(-again.anomaly('an-a')!.mass);
  });
});

describe('a made pair', () => {
  it('runs: both speed up together, the gap holds, and the totals stay where they were', () => {
    const w = single();
    applyEdit(w, { kind: 'partner', id: 'an-a', newId: 'an-p', offset: [-136, 0, 0] });
    const a = w.anomaly('an-a')!, p = w.anomaly('an-p')!;
    const t0 = worldTotals(w);
    let worstGap = 0, worstEnergy = 0, scale = 0;
    run(w, 600, () => {
      worstGap = Math.max(worstGap, Math.abs(dist3(a.pos, p.pos) - 136));
      const t = worldTotals(w);
      worstEnergy = Math.max(worstEnergy, Math.abs(t.energy - t0.energy));
      scale = Math.max(scale, t.energyScale);
    });
    // Measured: 38.9 u/s after 60 s, the gap 136 to rounding, the energy kept to parts in 10¹⁵.
    expect(len3(a.vel)).toBeGreaterThan(35);
    expect(a.vel[0]).toBeGreaterThan(0);
    expect(p.vel).toEqual(a.vel);
    expect(worstGap).toBeLessThan(1e-6);
    expect(worstEnergy).toBeLessThan(1e-9 * scale);
  });

  it('Flip pair swaps their places, keeping how each moves: it slows to rest in as long as it sped up, then runs back; Undo goes back', () => {
    const w = single();
    applyEdit(w, { kind: 'partner', id: 'an-a', newId: 'an-p', offset: [-136, 0, 0] });
    const a = w.anomaly('an-a')!, p = w.anomaly('an-p')!;
    run(w, 600);
    const [pa, pp, va, vp] = [[...a.pos], [...p.pos], [...a.vel], [...p.vel]];
    const before = scenarioFromWorld(w);
    expect(applyEdit(w, { kind: 'swap', a: 'an-a', b: 'an-p' })).toBeNull();
    expect(a.pos).toEqual(pp);
    expect(p.pos).toEqual(pa);
    expect(a.vel).toEqual(va);
    expect(p.vel).toEqual(vp);
    const back = new World(scenarioSector(before));
    expect(back.anomaly('an-a')!.pos).toEqual(pa);
    run(w, 600);
    expect(len3(a.vel)).toBeLessThan(0.05);
    run(w, 300);
    expect(a.vel[0]).toBeLessThan(-15);
    // Two moving differently: each keeps its own motion, only their places change.
    w.labSetVelocity('an-p', [0, 5, 0]);
    const [ma, mp] = [[...a.vel], [...p.vel]];
    expect(applyEdit(w, { kind: 'swap', a: 'an-a', b: 'an-p' })).toBeNull();
    expect(a.vel).toEqual(ma);
    expect(p.vel).toEqual(mp);
    expect(applyEdit(w, { kind: 'swap', a: 'an-a', b: 'an-a' })).toMatch(/two different/);
    expect(applyEdit(w, { kind: 'swap', a: 'an-a', b: 'an-none' })).toMatch(/not a sighting/);
  });

  it('at the edge, bounces there: the edge turns it back, its drive turns it out again; the heavier it is, the deeper it sinks first; every number stays finite', () => {
    const deepest = (size: number) => {
      const w = single([600, 0, 0], { edge: 1500 });
      if (size !== 34) expect(applyEdit(w, { kind: 'resize', id: 'an-a', size, radius: size })).toBeNull();
      const r = w.anomaly('an-a')!.def.radius;
      applyEdit(w, { kind: 'partner', id: 'an-a', newId: 'an-p', offset: [-4 * r, 0, 0] });
      const a = w.anomaly('an-a')!;
      let deep = 0, out = false, backIn = false;
      run(w, 6000, () => {
        const past = len3(a.pos) - w.edge;
        deep = Math.max(deep, past);
        if (past > 0) out = true;
        else if (out) backIn = true;
      });
      expect(finite(w)).toBe(true);
      expect(out && backIn).toBe(true);
      return deep;
    };
    // Measured over 10 minutes: 202 units past the edge for a ring of size 6, 2,722 for size 17.
    const light = deepest(6), mid = deepest(17);
    expect(light).toBeGreaterThan(50);
    expect(mid).toBeGreaterThan(5 * light);
  });
});

describe('the Pair section’s helpers', () => {
  it('a partner is the nearest sighting whose weight has the opposite sign; the readout says how they match', () => {
    const w = single();
    applyEdit(w, { kind: 'partner', id: 'an-a', newId: 'an-p', offset: [-136, 0, 0] });
    applyEdit(w, { kind: 'partner', id: 'an-a', newId: 'an-far', offset: [900, 0, 0] });
    w.step();
    const s = buildLabState(w, { type: 'state' });
    expect(partnerOf(s, 'an-a')!.id).toBe('an-p');
    expect(partnerOf(s, 'an-p')!.id).toBe('an-a');
    expect(pairText(s, s.bodies.find((b) => b.id === 'an-a')!)).toMatch(/gap 136[\s\S]*weights match exactly/);
    const lone = single();
    lone.step();
    const ls = buildLabState(lone, { type: 'state' });
    expect(partnerOf(ls, 'an-a')).toBeNull();
    expect(pairText(ls, ls.bodies[0])).toMatch(/no partner/);
  });

  it('the way a pair runs: along or against its motion (+x at rest), or an axis', () => {
    expect(pairDirection('along', [0, 3, 4])).toEqual([0, 0.6, 0.8]);
    expect(pairDirection('against', [0, 3, 4])).toEqual([-0, -0.6, -0.8]);
    expect(pairDirection('along', [0, 0, 0])).toEqual([1, 0, 0]);
    expect(pairDirection('-y', [5, 0, 0])).toEqual([0, -1, 0]);
    expect(pairDirection('+z', [5, 0, 0])).toEqual([0, 0, 1]);
    // The panel places a positive body's partner behind the way, a negative one's ahead: either way the pair runs that way.
    for (const negative of [false, true]) {
      const w = single();
      if (negative) applyEdit(w, { kind: 'sign', id: 'an-a', negative: true });
      const d = pairDirection('+y', [0, 0, 0]);
      const k = negative ? 120 : -120;
      applyEdit(w, { kind: 'partner', id: 'an-a', newId: 'an-p', offset: [d[0] * k, d[1] * k, d[2] * k] });
      run(w, 100);
      const v = w.anomaly('an-a')!.vel;
      expect(v[1]).toBeGreaterThan(0);
      expect(Math.abs(v[0]) + Math.abs(v[2])).toBeLessThan(1e-9);
    }
  });
});
