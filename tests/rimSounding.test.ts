// The Gravimeter's rim sounding (build order step 10b): out until it feels the galaxy's rim, to rest
// just inside, then a throw outward at its top speed, engines off. Its highest point and the pull it
// feels there give where the rim begins that way and how deep it is, as an escape speed ± 0.05; under
// 39 (the usual 40) is a thin place. Only what the climb measured is sent.

import { describe, expect, it } from 'vitest';
import type { RimSounding, ServerMessage, Vec3 } from '../src/shared/protocol';
import { rimPotential } from '../src/sim/physics';
import { scenarioSector } from '../src/sim/scenario';
import { GRAVIMETER } from '../src/sim/units';
import { buildSnapshot } from '../src/sim/visibility';
import { World } from '../src/sim/world';

const EDGE = 500;
const c = 100;
const vOf = (D: number) => {
  const g = 1 + D / (c * c);
  return c * Math.sqrt(1 - 1 / (g * g));
};
function world(units = [{ id: 'gm-1', kind: 'gravimeter' as const, pos: [0, 0, 0] as Vec3 }]): World {
  const w = new World(scenarioSector({ name: 'rim', laws: { G: 1, massScale: 0.15, c }, edge: EDGE, anomalies: [], units }));
  w.step();
  return w;
}
/** One sounding that way, run to its end: what it read, and every message sent meanwhile. */
function sound(direction?: Vec3): { s: RimSounding; sent: ServerMessage[]; w: World; seconds: number } {
  const w = world();
  w.drainOutbox();
  expect(w.submit({ type: 'soundRim', unitId: 'gm-1', ...(direction ? { direction } : {}) })).toEqual({ ok: true });
  const sent: ServerMessage[] = [];
  w.step();
  let t = 0;
  for (; t < 6000 && w.unit('gm-1')!.order; t++) {
    w.step();
    sent.push(...w.drainOutbox());
  }
  expect(w.rimSoundings).toHaveLength(1);
  return { s: w.rimSoundings[0], sent, w, seconds: t / 10 };
}
/** Of the six axes, the way farthest from every thin place's centre: the rim at full depth there. */
function clear(): Vec3 {
  const lobes = world().rim()!.lobes;
  const axes: Vec3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const nearest = (a: Vec3) => Math.max(...lobes.map((l) => a[0] * l.dir[0] + a[1] * l.dir[1] + a[2] * l.dir[2]));
  return axes.reduce((best, a) => (nearest(a) < nearest(best) ? a : best));
}
const truth = (w: World, dir: Vec3) => {
  const n = Math.hypot(...dir);
  return vOf(rimPotential(dir.map((x) => (x / n) * (EDGE + w.rim()!.width + 5)) as Vec3, w.rim()));
};

describe('the Gravimeter’s rim sounding', () => {
  it('reads where the rim begins and its escape speed, within its error, at full depth and at a thin place', () => {
    const lobes = world().rim()!.lobes;
    expect(lobes.length).toBe(3);
    for (const dir of [lobes[0].dir, clear()]) {
      const { s, w } = sound(dir);
      const v = truth(w, dir);
      expect(Math.abs(s.begins - EDGE)).toBeLessThan(0.5);
      expect(Math.abs(s.escape - v)).toBeLessThanOrEqual(GRAVIMETER.rim.sigma);
      expect(s.thin).toBe(v < 39);
      expect(s.speed).toBe(20);
      expect(s.climbed).toBeGreaterThan(0);
    }
    expect(sound(lobes[0].dir).s.thin).toBe(true);
    expect(sound(clear()).s.escape).toBeCloseTo(40, 1);
  });

  it('with no way given, sounds its own bearing out from the centre', () => {
    const w = world([{ id: 'gm-1', kind: 'gravimeter', pos: [0, 120, 0] }]);
    w.submit({ type: 'soundRim', unitId: 'gm-1' });
    w.step();
    for (let t = 0; t < 6000 && w.unit('gm-1')!.order; t++) w.step();
    expect(w.rimSoundings[0].direction).toEqual([0, 1, 0]);
    expect(Math.abs(w.rimSoundings[0].begins - EDGE)).toBeLessThan(0.5);
  });

  it('sends only what the climb measured, says it in words, and shows as a sounding of the rim', () => {
    const { s, sent, w } = sound(clear());
    expect(Object.keys(s).sort()).toEqual(['at', 'begins', 'climbed', 'direction', 'escape', 'galaxy', 'id', 'sigma', 'speed', 'thin', 'tick', 'unitId']);
    expect(sent.filter((m) => m.kind === 'rimSounding')).toEqual([{ kind: 'rimSounding', rimSounding: s }]);
    const said = w.events.filter((e) => e.type === 'sounding').map((e) => e.text);
    expect(said).toEqual([`Gravimeter sounded the rim: it begins 500 from the centre that way, where the speed that would just leave is about 40.0 ± 0.05 units/s.`]);
    // No hidden setting rides along: not the rim's width, depth or its thin places' directions.
    expect(JSON.stringify(sent.filter((m) => m.kind === 'rimSounding' || m.kind === 'event'))).not.toMatch(/width|depth|lobe|kappa|cut/);
  });

  it('shows as a rim sounding while under way', () => {
    const w = world();
    w.submit({ type: 'soundRim', unitId: 'gm-1', direction: [0, 0, 1] });
    w.step();
    w.step();
    expect(buildSnapshot(w, 1).units[0].order).toMatchObject({ type: 'soundRim', phase: 'travel' });
  });

  it('refuses what it can’t do, saying why', () => {
    const w = new World(scenarioSector({ name: 'rim', laws: { G: 1, massScale: 0.15, c }, edge: EDGE, anomalies: [], units: [{ id: 'gm-1', kind: 'gravimeter', pos: [0, 0, 0] }, { id: 'wf-1', kind: 'witness_frame', pos: [10, 0, 0] }] }));
    w.step();
    expect(w.submit({ type: 'soundRim', unitId: 'wf-1' })).toMatchObject({ ok: false, error: expect.stringMatching(/needs a gravimeter/) });
    expect(w.submit({ type: 'soundRim', unitId: 'gm-1', direction: [0, 0, 0] })).toEqual({ ok: false, error: 'direction must point somewhere' });
    expect(w.submit({ type: 'soundRim', unitId: 'gm-1', direction: [1, Number.NaN, 0] as Vec3 })).toEqual({ ok: false, error: 'direction must be three finite numbers' });
    w.edge = Infinity;
    expect(w.submit({ type: 'soundRim', unitId: 'gm-1' })).toEqual({ ok: false, error: 'this galaxy has no rim to sound' });
  });
});
