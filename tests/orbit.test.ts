// The force lab's orbit readout: Kepler's two-body orbits from position and velocity, about the body
// whose sphere of influence it is in.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { circularOrbit, orbitCentre, orbitLine, twoBody, type OrbitBody } from '../src/client/lab/orbit';
import type { LabBody, Scenario } from '../src/shared/lab';
import type { Vec3 } from '../src/shared/protocol';
import { buildLabState } from '../src/sim/labView';
import { cross3, dot3, len3, sub3 } from '../src/sim/math/vec';
import { scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';

const heavy: OrbitBody = { pos: [0, 0, 0], vel: [0, 0, 0], mass: 1000, radius: 10 };
const light = (pos: Vec3, vel: Vec3): OrbitBody => ({ pos, vel, mass: 1, radius: 5 });
const mu = 1001;

describe('orbit estimate', () => {
  it('a circular orbit: closest and farthest are equal, one turn takes Kepler’s period, and it lies flat', () => {
    const v = Math.sqrt(mu / 100);
    const e = twoBody(light([100, 0, 0], [0, 0, v]), heavy, 1);
    expect(e?.kind).toBe('held');
    if (e?.kind !== 'held') return;
    expect(e.closest).toBeCloseTo(100, 6);
    expect(e.farthest).toBeCloseTo(100, 6);
    expect(e.period).toBeCloseTo(2 * Math.PI * Math.sqrt(100 ** 3 / mu), 6);
    expect(e.tilt).toBeCloseTo(0, 6);
  });

  it('an orbit over the top reads tilted 90°, and an elliptical one has the right ends', () => {
    const v = Math.sqrt(mu / 100) * 1.2; // faster than circular: 100 is the closest point
    const e = twoBody(light([100, 0, 0], [0, v, 0]), heavy, 1);
    expect(e?.kind).toBe('held');
    if (e?.kind !== 'held') return;
    expect(e.tilt).toBeCloseTo(90, 6);
    expect(e.closest).toBeCloseTo(100, 6);
    // Vis-viva: a = 1/(2/r − v²/μ); farthest = 2a − closest.
    const a = 1 / (2 / 100 - (v * v) / mu);
    expect(e.farthest).toBeCloseTo(2 * a - 100, 6);
  });

  it('a fast pass is escaping, with its closest pass and the speed it leaves at', () => {
    const v = 2 * Math.sqrt((2 * mu) / 100);
    const e = twoBody(light([100, 0, 0], [0, 0, v]), heavy, 1);
    expect(e?.kind).toBe('escaping');
    if (e?.kind !== 'escaping') return;
    expect(e.closest).toBeCloseTo(100, 6);
    expect(e.leaving).toBeCloseTo(Math.sqrt(v * v - (2 * mu) / 100), 6);
  });

  it('inside the other body there is no estimate; at rest above it, it falls straight through and back', () => {
    expect(twoBody(light([5, 0, 0], [0, 1, 0]), heavy, 1)?.kind).toBe('inside');
    const e = twoBody(light([0, 300, 0], [0, 0, 0]), heavy, 1);
    expect(e).toMatchObject({ kind: 'straight', bound: true });
    if (e?.kind === 'straight') expect(e.farthest).toBeCloseTo(300, 6);
  });

  it('agrees with the period two-body-orbit.json measures', () => {
    const s = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../lab/scenarios/two-body-orbit.json'), 'utf8')) as Scenario;
    const w = new World(scenarioSector(s));
    const body = (id: string): OrbitBody => {
      const a = w.anomaly(id)!;
      return { pos: [...a.pos] as Vec3, vel: [...a.vel] as Vec3, mass: a.mass, radius: a.def.radius };
    };
    const e = twoBody(body('an-s'), body('an-t'), w.laws.G);
    expect(e?.kind).toBe('held');
    // The time to sweep a full turn, measured as the scenario test does.
    const rel = () => sub3(w.anomaly('an-s')!.pos, w.anomaly('an-t')!.pos);
    const n = cross3(rel(), sub3(w.anomaly('an-s')!.vel, w.anomaly('an-t')!.vel));
    let swept = 0, ticks = 0, prev = rel();
    while (swept < 2 * Math.PI && ticks < 5000) {
      w.step();
      ticks++;
      const now = rel();
      const c = cross3(prev, now);
      swept += Math.sign(dot3(c, n)) * Math.atan2(len3(c), dot3(prev, now));
      prev = now;
    }
    if (e?.kind === 'held') expect(Math.abs(ticks * 0.1 - e.period) / e.period).toBeLessThan(0.02);
  });
});

describe('the Orbit buttons', () => {
  const circular = (b: OrbitBody, o: OrbitBody) => {
    const e = twoBody(b, o, 1);
    expect(e?.kind).toBe('held');
    if (e?.kind !== 'held') throw new Error('not held');
    expect(e.closest).toBeCloseTo(len3(sub3(b.pos, o.pos)), 6);
    expect(e.farthest).toBeCloseTo(len3(sub3(b.pos, o.pos)), 6);
    return e;
  };
  const orbiting = (pos: Vec3, plane: 'flat' | 'upright', o: OrbitBody = heavy) => {
    const vel = circularOrbit(light(pos, [0, 0, 0]), o, 1, plane);
    if (typeof vel === 'string') throw new Error(vel);
    return light(pos, vel);
  };

  it('level with it: flat gives a level circle, upright a vertical one, whichever way the line runs', () => {
    for (const pos of [[100, 0, 0], [0, 0, -100], [70, 0, 70]] as Vec3[]) {
      expect(circular(orbiting(pos, 'flat'), heavy).tilt).toBeCloseTo(0, 6);
      const up = orbiting(pos, 'upright');
      expect(up.vel[1]).toBeGreaterThan(0);
      expect(circular(up, heavy).tilt).toBeCloseTo(90, 6);
    }
  });

  it('higher than it: flat is as level as an orbit through that line can be, upright stays vertical', () => {
    // 30° above: the plane must hold the line, so the most level one is tilted 30°.
    const pos: Vec3 = [100 * Math.cos(Math.PI / 6), 100 * Math.sin(Math.PI / 6), 0];
    expect(circular(orbiting(pos, 'flat'), heavy).tilt).toBeCloseTo(30, 6);
    expect(circular(orbiting(pos, 'upright'), heavy).tilt).toBeCloseTo(90, 6);
  });

  it('straight above: flat says why not, upright still circles', () => {
    expect(typeof circularOrbit(light([0, 100, 0], [0, 0, 0]), heavy, 1, 'flat')).toBe('string');
    expect(circular(orbiting([0, 100, 0], 'upright'), heavy).tilt).toBeCloseTo(90, 6);
  });

  it('about a moving body: the circle is relative to it', () => {
    const mover: OrbitBody = { ...heavy, pos: [10, 20, 30], vel: [1, -2, 3] };
    const b = orbiting([110, 20, 30], 'flat', mover);
    expect(len3(sub3(b.vel, mover.vel))).toBeCloseTo(Math.sqrt(mu / 100), 9);
    circular(b, mover);
  });
});

describe('what a body orbits: the sphere of influence', () => {
  const body = (id: string, kind: string, mass: number, pos: Vec3, vel: Vec3 = [0, 0, 0]): LabBody => ({ id, kind, label: id, mass, radius: 0.01, pos, vel, pull: [0, 0, 0], clockRate: 1 });
  // The real proportions, G = 1: the Sun 333 000 Earths, the Moon 0.0123 of one; Earth 389
  // Earth–Moon distances from the Sun, going round it, and the Moon going round Earth.
  const sun = body('Sun', 'anomaly', 333_000, [0, 0, 0]);
  const vEarth = Math.sqrt(333_001 / 389);
  const earth = body('Earth', 'anomaly', 1, [389, 0, 0], [0, 0, vEarth]);
  const moon = body('Moon', 'anomaly', 0.0123, [390, 0, 0], [0, 0, vEarth + Math.sqrt(1.0123)]);

  it('the Moon orbits Earth, though the Sun pulls on it about 2.2 times harder, and the line says so', () => {
    expect(333_000 / 390 ** 2 / 1).toBeCloseTo(2.19, 2);
    const found = orbitCentre(moon, [sun, earth, moon], 1);
    expect(found?.centre.id).toBe('Earth');
    expect(found?.hardest.id).toBe('Sun');
    expect(orbitLine(moon, [sun, earth, moon], 1)).toMatch(/^orbit about Earth \(as if only these two\): held .* · in Earth’s sphere of influence \(Sun pulls harder\)$/);
  });

  it('half-way to the Sun it would orbit the Sun, and the line needs no note', () => {
    const far = { ...moon, pos: [194.5, 0, 0] as Vec3 };
    expect(orbitCentre(far, [sun, earth, far], 1)).toMatchObject({ centre: { id: 'Sun' }, hardest: { id: 'Sun' } });
    expect(orbitLine(far, [sun, earth, far], 1)).not.toMatch(/sphere of influence/);
  });

  it('a body never orbits a lighter one: with nothing heavier about, the Sun’s line is about the one pulling hardest', () => {
    expect(orbitCentre(sun, [sun, earth, moon], 1)).toMatchObject({ centre: { id: 'Earth' }, hardest: { id: 'Earth' }, held: false });
    expect(orbitCentre(earth, [sun, earth, moon], 1)).toMatchObject({ centre: { id: 'Sun' }, held: true });
  });

  it('near a close heavy pair no single body holds it, so the line is about the one pulling hardest, with no note', () => {
    const a = body('A', 'anomaly', 1000, [-25, 0, 0]);
    const c = body('C', 'anomaly', 1000, [25, 0, 0]);
    const speck = body('speck', 'anomaly', 0.01, [500, 0, 0], [0, 0, 1]);
    expect(orbitCentre(speck, [a, c, speck], 1)).toMatchObject({ centre: { id: 'C' }, hardest: { id: 'C' }, held: false });
    expect(orbitLine(speck, [a, c, speck], 1)).not.toMatch(/sphere of influence/);
  });

  it('in the sandbox and the scatter, every sighting’s line is about the body pulling hardest, as before', () => {
    for (const name of ['sandbox', 'scatter']) {
      const s = JSON.parse(fs.readFileSync(path.resolve(__dirname, `../lab/scenarios/${name}.json`), 'utf8')) as Scenario;
      const w = new World(scenarioSector(s));
      const { bodies } = buildLabState(w, { type: 'state' });
      for (const b of bodies.filter((x) => x.kind === 'anomaly')) {
        const found = orbitCentre(b, bodies, w.laws.G)!;
        expect(found.centre.id, `${name} ${b.id}`).toBe(found.hardest.id);
      }
    }
  });

  it('two bodies alone: the other one; a ship is never a centre, but reads its own orbit; no gravity, no centre', () => {
    expect(orbitCentre(earth, [sun, earth], 1)?.centre.id).toBe('Sun');
    const ship = body('scout', 'scout', 250, [389.5, 0, 0]);
    expect(orbitCentre(ship, [sun, earth, ship], 1)?.centre.id).toBe('Earth');
    expect(orbitCentre(earth, [sun, earth, ship], 1)).toMatchObject({ centre: { id: 'Sun' }, hardest: { id: 'Sun' } });
    expect(orbitCentre(earth, [earth, ship], 1)).toBeNull();
    expect(orbitCentre(moon, [sun, earth, moon], 0)).toBeNull();
  });

  it('the moon scenario at its start: the tiny 5-cell orbits its neighbour though the 24-cell pulls harder; Orbit about that neighbour is a circle', () => {
    const s = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../lab/scenarios/moon.json'), 'utf8')) as Scenario;
    const w = new World(scenarioSector(s));
    const { bodies } = buildLabState(w, { type: 'state' });
    const get = (id: string) => bodies.find((b) => b.id === id)!;
    const [star, planet, tiny] = [get('an-star'), get('an-planet'), get('an-moon')];
    expect(star.mass / len3(sub3(star.pos, tiny.pos)) ** 2).toBeGreaterThan(1.5 * (planet.mass / len3(sub3(planet.pos, tiny.pos)) ** 2));
    expect(orbitCentre(tiny, bodies, w.laws.G)).toMatchObject({ centre: { id: 'an-planet' }, hardest: { id: 'an-star' } });
    expect(orbitLine(tiny, bodies, w.laws.G)).toContain(`in ${planet.label}’s sphere of influence (${star.label} pulls harder)`);
    const vel = circularOrbit(tiny, planet, w.laws.G, 'flat');
    if (typeof vel === 'string') throw new Error(vel);
    const e = twoBody({ ...tiny, vel }, planet, w.laws.G);
    expect(e?.kind).toBe('held');
    if (e?.kind === 'held') expect(e.farthest / e.closest).toBeCloseTo(1, 9);
  });
});
