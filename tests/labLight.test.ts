// The force lab and light speed (build order step 8b): nothing can be set moving at or above light
// speed, and switching light speed on (or lowering it) past something already faster slows it to
// 0.99 of light speed, saying so. Lab only: the game's light speed never changes.

import { describe, expect, it } from 'vitest';
import type { Scenario } from '../src/shared/lab';
import type { ServerMessage, Vec3 } from '../src/shared/protocol';
import { len3 } from '../src/sim/math/vec';
import { applyEdit, runLabOp, type LabHost } from '../src/sim/labView';
import { lightProblem, scenarioSector } from '../src/sim/scenario';
import { LAB_LIGHT_CAP, World } from '../src/sim/world';

const cell5 = { mirrors: 4, m1: 3, m2: 3, m3: 3, off: 1, omega1: 0.35, omega2: 0.21 };
const scenario = (c: number | null, vel: Vec3 = [0, 0, 0], massScale = 0.15): Scenario => ({
  name: 'light',
  // So far out that nothing here reaches the rim (a body at 205,000 units/s would leave in a tick).
  edge: 1e9,
  laws: { G: 1, massScale, c },
  anomalies: [
    { id: 'an-a', generator: 'mirrorShape', params: cell5, radius: 20, pos: [0, 0, 0], vel },
    { id: 'an-b', generator: 'mirrorShape', params: cell5, radius: 20, pos: [600, 0, 0], vel: [50, 0, 0] },
  ],
  units: [{ id: 'u-1', kind: 'parallax_scout', pos: [0, 300, 0] }],
});
const world = (s: Scenario) => {
  const w = new World(scenarioSector(s));
  w.step();
  return w;
};

describe('light speed switched on or lowered in the lab', () => {
  it('slows anything faster than it to 0.99 of it, keeping its direction, and says who', () => {
    const w = world(scenario(null, [205000, 0, 0]));
    const slowed = w.labSetLaws({ G: 1, massScale: 0.15, c: 1000 });
    const a = w.anomaly('an-a')!;
    expect(len3(a.vel)).toBeCloseTo(LAB_LIGHT_CAP * 1000, 6);
    expect(a.vel[0] / len3(a.vel)).toBeCloseTo(1, 9);
    // Slower than light speed: untouched.
    expect(len3(w.anomaly('an-b')!.vel)).toBeCloseTo(50, 3);
    expect(slowed).toEqual([a.designation]);
  });

  it('lowering it below something’s speed slows that too', () => {
    const w = world(scenario(100));
    const slowed = w.labSetLaws({ G: 1, massScale: 0.15, c: 40 });
    expect(len3(w.anomaly('an-b')!.vel)).toBeCloseTo(LAB_LIGHT_CAP * 40, 6);
    expect(slowed).toHaveLength(1);
  });

  it('the lab tells the client who was slowed', () => {
    let w = world(scenario(null, [205000, 0, 0]));
    const sent: ServerMessage[] = [];
    const host: LabHost = { world: () => w, setWorld: (x) => (w = x), send: (m) => sent.push(m), restart: () => {}, snapshot: () => {} };
    runLabOp({ type: 'laws', laws: { c: 1000 } }, host);
    const said = sent.find((m) => m.kind === 'commandResult');
    expect(said && said.kind === 'commandResult' && said.error).toMatch(/was faster than the new light speed: slowed to 0\.99 of it/);
  });
});

describe('nothing set moving at or above light speed', () => {
  it('refuses a velocity, or a body placed moving, at or above it; accepts one below', () => {
    const w = world(scenario(100));
    expect(applyEdit(w, { kind: 'velocity', id: 'an-a', vel: [100, 0, 0] })).toMatch(/light speed/);
    expect(applyEdit(w, { kind: 'velocity', id: 'an-a', vel: [60, 60, 60] })).toMatch(/light speed/);
    expect(applyEdit(w, { kind: 'velocity', id: 'an-a', vel: [99, 0, 0] })).toBeNull();
    expect(applyEdit(w, { kind: 'add', sightings: [{ id: 'an-c', generator: 'mirrorShape', params: cell5, radius: 20, pos: [0, 0, 900], vel: [0, 150, 0] }] })).toMatch(/an-c would move at or above light speed/);
    expect(applyEdit(w, { kind: 'add', ships: [{ id: 'u-2', kind: 'gravimeter', pos: [0, 0, -900], vel: [0, 0, 120] }] })).toMatch(/u-2 would move at or above light speed/);
    expect(applyEdit(w, { kind: 'add', ships: [{ id: 'u-3', kind: 'gravimeter', pos: [0, 0, -900], vel: [0, 0, 20] }] })).toBeNull();
  });

  it('with light speed off, any speed is allowed', () => {
    const w = world(scenario(null));
    expect(applyEdit(w, { kind: 'velocity', id: 'an-a', vel: [205000, 0, 0] })).toBeNull();
  });

  it('refuses an orbit whose circle would need light speed or more', () => {
    // Enormously heavy shapes: a circle 600 out would need about 235 u/s.
    const w = world(scenario(100, [0, 0, 0], 1e5));
    w.labSetVelocity('an-b', [0, 0, 0]);
    expect(applyEdit(w, { kind: 'orbit', id: 'an-b', plane: 'flat' })).toMatch(/would need light speed or more/);
  });

  it('a scenario starting a body at or above its light speed won’t load', () => {
    expect(lightProblem(scenario(100, [100, 0, 0]))).toMatch(/an-a/);
    expect(lightProblem(scenario(100, [99, 0, 0]))).toBeNull();
    expect(lightProblem(scenario(null, [1e6, 0, 0]))).toBeNull();
    let w = world(scenario(100));
    const sent: ServerMessage[] = [];
    let replaced = false;
    const host: LabHost = { world: () => w, setWorld: (x) => ((w = x), (replaced = true)), send: (m) => sent.push(m), restart: () => {}, snapshot: () => {} };
    runLabOp({ type: 'load', scenario: scenario(100, [150, 0, 0]) }, host);
    expect(replaced).toBe(false);
    expect(sent.some((m) => m.kind === 'commandResult' && !m.ok && /an-a would move at or above light speed/.test(m.error ?? ''))).toBe(true);
  });
});
