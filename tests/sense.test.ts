// The Gravimeter's sense order (build order step 9b): engines off for a drift, its fall less what the
// known masses give there. What is left points along whatever nothing known accounts for: a hidden
// body's push, or an unfound sighting's pull. It never reads what is really there.

import { describe, expect, it } from 'vitest';
import { LAWS_01 } from '../src/content/sector01';
import type { Sounding } from '../src/shared/protocol';
import type { AnomalyDef } from '../src/sim/anomalies/spec';
import { dot3, len3, norm3, sub3 } from '../src/sim/math/vec';
import { buildSnapshot } from '../src/sim/visibility';
import { GRAVIMETER } from '../src/sim/units';
import { World, type SectorDef } from '../src/sim/world';

const ring = (id: string, pos: [number, number, number], layer?: 'null'): AnomalyDef => ({ id, generator: 'ringFlow', params: { N: 5, F: 8.5 }, pos, radius: 34, ...(layer ? { layer } : {}) });
const shape = (id: string, pos: [number, number, number]): AnomalyDef => ({ id, generator: 'mirrorShape', params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 }, pos, radius: 24 });
const sector = (anomalies: AnomalyDef[]): SectorDef => ({
  id: 'sense', name: 'Sense', seed: 'sense', radius: 1400, landmarks: [], laws: LAWS_01, anomalies,
  units: [
    { id: 'gm-1', kind: 'gravimeter', name: 'Gravimeter', pos: [0, 0, 0] },
    { id: 'wf-1', kind: 'witness_frame', name: 'Witness Frame', pos: [0, 0, -2000] },
  ],
});
/** Found, as by the player's own ships; weighed too if asked, with a good weighing's error (0.5%). */
function found(w: World, id: string, weighed = false): void {
  const an = w.anomaly(id)!;
  an.detected = true;
  if (weighed) an.evidence = { ...an.evidence, mass: { value: an.mass, sigma: 0.005 * an.mass, orbits: 1, observationId: 'obs-test', confidence: 1, grade: 'good', reasons: [] } };
}
function sense(w: World, target?: [number, number, number]): Sounding {
  expect(w.submit({ type: 'sense', unitId: 'gm-1', ...(target ? { target } : {}) })).toEqual({ ok: true });
  for (let i = 0; i < 3000 && !w.soundings.length; i++) w.step();
  return w.soundings.at(-1)!;
}

describe('sensing the pull', () => {
  it('beside a hidden body: an unexplained pull pointing straight away from it, its size what the body pushes there', () => {
    const w = new World(sector([ring('null-h', [800, 0, 0], 'null')]));
    w.step();
    const s = sense(w);
    const h = w.anomaly('null-h')!;
    expect(s.unexplained).toBe(true);
    expect(dot3(norm3(s.residual), norm3(sub3(s.pos, h.pos)))).toBeGreaterThan(0.999);
    const expected = (LAWS_01.G * h.mass) / len3(sub3(s.pos, h.pos)) ** 2;
    expect(Math.abs(s.size - expected) / expected).toBeLessThan(0.02);
    expect(s.sigma).toBeCloseTo(GRAVIMETER.sense.floor, 6);
    expect(JSON.stringify(s)).not.toContain('null-');
    expect(w.events.filter((e) => e.type === 'sounding').at(-1)!.text).toMatch(/^Gravimeter sensed an unexplained pull of 0\.0\d\d units\/s², \d+ times its error/);
  });

  it('beside a weighed heavy flow and nothing else: the known masses explain it', () => {
    const w = new World(sector([ring('an-r', [300, 0, 0])]));
    found(w, 'an-r', true);
    w.step();
    const s = sense(w);
    expect(s.unexplained).toBe(false);
    expect(s.size).toBeLessThan(2 * s.sigma);
    expect(s.weighed).toEqual([{ anomalyId: 'an-r', mass: w.anomaly('an-r')!.evidence.mass!.value }]);
    // The weighing's own ± carries to here, and counts in the error.
    expect(s.sigma).toBeGreaterThan(GRAVIMETER.sense.floor);
    expect(w.events.filter((e) => e.type === 'sounding').at(-1)!.text).toMatch(/^Gravimeter sensed the pull: the known masses explain it/);
  });

  it('a found sighting not yet weighed is named, and its pull is in what is left', () => {
    const w = new World(sector([ring('an-r', [300, 0, 0])]));
    found(w, 'an-r');
    w.anomaly('an-r')!.designation = 'Anomaly α';
    w.step();
    const s = sense(w);
    expect(s.unweighed).toEqual(['an-r']);
    expect(s.unexplained).toBe(true);
    expect(dot3(norm3(s.residual), norm3(sub3(w.anomaly('an-r')!.pos, s.pos)))).toBeGreaterThan(0.999);
    expect(w.events.filter((e) => e.type === 'sounding').at(-1)!.text).toMatch(/Anomaly α isn't weighed, so its pull is in this too\.$/);
  });

  it('a sighting nobody has found leaves its pull too: the arrow points at it, as Uranus pointed at Neptune', () => {
    const w = new World(sector([shape('an-s', [0, 0, 220])]));
    w.step();
    const s = sense(w);
    expect(w.anomaly('an-s')!.detected).toBe(false);
    expect(s.unweighed).toEqual([]);
    expect(s.unexplained).toBe(true);
    expect(dot3(norm3(s.residual), norm3(sub3(w.anomaly('an-s')!.pos, s.pos)))).toBeGreaterThan(0.999);
  });

  it('flies to a point first, comes to rest, then drifts with its engines off for its own 10 seconds', () => {
    const w = new World(sector([]));
    w.step();
    expect(w.submit({ type: 'sense', unitId: 'gm-1', target: [200, 0, 0] })).toEqual({ ok: true });
    let drifting = 0, travel = 0;
    for (let i = 0; i < 3000 && !w.soundings.length; i++) {
      w.step();
      const o = buildSnapshot(w, 1).units[0].order;
      if (o?.phase === 'travel') travel++;
      if (o?.phase === 'drifting') {
        drifting++;
        expect(o.type).toBe('sense');
        expect(w.units[0].strain).toBe(0);
      }
    }
    expect(travel).toBeGreaterThan(0);
    // Its own 10 seconds: a tick or two more where its clock runs a hair slow (the tick it settles shows drifting too).
    expect(drifting).toBeGreaterThanOrEqual(GRAVIMETER.sense.seconds * 10);
    expect(drifting).toBeLessThanOrEqual(GRAVIMETER.sense.seconds * 10 + 2);
    const s = w.soundings[0];
    expect(len3(sub3(s.pos, [200, 0, 0]))).toBeLessThan(1);
    expect(s.seconds).toBeCloseTo(GRAVIMETER.sense.seconds, 0);
    expect(w.units[0].order).toBeNull();
  });

  it('never counts a Nullspace sighting as known, even in the lab, where everything is shown as found', () => {
    const w = new World({ ...sector([ring('null-h', [800, 0, 0], 'null')]), lab: true });
    w.step();
    w.anomaly('null-h')!.detected = true; // as the lab shows it: found
    const s = sense(w);
    expect(s.unweighed).toEqual([]);
    expect(s.weighed).toEqual([]);
    expect(s.unexplained).toBe(true);
  });

  it('refuses what it can’t do, and says why', () => {
    const w = new World(sector([]));
    expect(w.submit({ type: 'sense', unitId: 'wf-1' })).toEqual({ ok: false, error: 'Witness Frame cannot do that (needs a gravimeter)' });
    expect(w.submit({ type: 'sense', unitId: 'gm-9' })).toEqual({ ok: false, error: 'unknown unit gm-9' });
    expect(w.submit({ type: 'sense', unitId: 'gm-1', target: [1, 2] as unknown as [number, number, number] })).toEqual({ ok: false, error: 'target must be three finite numbers' });
    // A point past the rim is accepted: nothing tells a player where it is (build order step 10a).
    expect(w.submit({ type: 'sense', unitId: 'gm-1', target: [5000, 0, 0] }).ok).toBe(true);
  });
});
