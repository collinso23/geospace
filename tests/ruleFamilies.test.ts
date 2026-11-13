// The force lab's rule families: a rule and a few numbers, and whatever shape the rule makes.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TRIAD_BASES } from '../src/content/recipes';
import type { LabOp, Scenario } from '../src/shared/lab';
import type { ServerMessage } from '../src/shared/protocol';
import { createModel } from '../src/sim/anomalies/create';
import { mirrorNormals, wythoff } from '../src/sim/anomalies/mirrors';
import { RegularPolytope } from '../src/sim/anomalies/polytope24';
import type { CoupledRhythms } from '../src/sim/anomalies/rhythms';
import type { SettlingPoints } from '../src/sim/anomalies/settle';
import { PeriodicOrbit, TorusFlow } from '../src/sim/anomalies/flows';
import { lorenz96Deriv } from '../src/sim/anomalies/lorenz96';
import { driveKey, pairKey, pairsOf, triadDeriv, triadKey, triadRule, triadsOf } from '../src/sim/anomalies/triad';
import { lyapunovBenettin } from '../src/sim/instruments/dynamicsProbe';
import { CLEAR, MERGE_EPS, castSeen, castShadow, cloudGap, readShadow, seenShadow, shadowClarity, sightingBasis, viewClarityOf, viewIsClear } from '../src/sim/instruments/projection';
import { captureReasons } from '../src/sim/evidence';
import { identity } from '../src/sim/math/linalg';
import { CLOUD_POINTS, chaosGame } from '../src/sim/anomalies/shrinkingMaps';
import { identityOf } from '../src/sim/recipe';
import { Rng } from '../src/sim/rng';
import type { AnomalyDef, AnomalyModel } from '../src/sim/anomalies/spec';
import { labTruth } from '../src/sim/labTruth';
import { runLabOp } from '../src/sim/labView';
import { familyOf, numbersInUse, ruleDefaults, ruleLabel, ruleProblem } from '../src/sim/ruleFamilies';
import { scenarioFromWorld, scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';

/** A body of one family alone in a lab world, run one tick, so `labTruth` can read it. */
function alone(generator: string, params: Record<string, number>, radius = 24): World {
  const s: Scenario = { name: 'rule-alone', laws: { G: 1, massScale: 0.15, c: null }, anomalies: [{ id: 'an-r', generator, params, radius, pos: [0, 0, 0] }], units: [] };
  const w = new World(scenarioSector(s));
  w.step();
  return w;
}

const def = (generator: string, params: Record<string, number>): AnomalyDef => ({ id: 'an-r', generator: generator as AnomalyDef['generator'], params, pos: [0, 0, 0], radius: 24 });

describe('rule families: mirrors (Wythoff’s construction)', () => {
  const counts = (angles: number[], off: number[]) => {
    const r = wythoff(angles, [...angles, 0].map((_, i) => off.includes(i + 1)));
    if ('problem' in r) throw new Error(r.problem);
    return [r.corners.length, r.edges.length];
  };

  it.each([
    [[4, 3, 3], [1], 16, 32, 'tesseract'],
    [[4, 3, 3], [4], 8, 24, '16-cell'],
    [[3, 4, 3], [1], 24, 96, '24-cell'],
    [[3, 3, 3], [1], 5, 10, '5-cell'],
    [[3, 3, 5], [1], 120, 720, '600-cell'],
    [[4, 3], [1], 8, 12, 'cube'],
    [[3, 5], [1], 12, 30, 'icosahedron'],
  ] as const)('%j off %j: %i corners and %i edges (a %s)', (angles, off, V, E, _name) => {
    expect(counts([...angles], [...off])).toEqual([V, E]);
  });

  it('off the middle mirror of 3·3·3: the rectified 5-cell, 10 corners and 30 edges', () => {
    expect(counts([3, 3, 3], [2])).toEqual([10, 30]);
  });

  it('3·2·4 off mirrors 1 and 4: a triangle-by-square duoprism, 12 corners and 24 edges', () => {
    expect(counts([3, 2, 4], [1, 4])).toEqual([12, 24]);
  });

  it('mirrors whose images tile space forever make no finite shape, and are refused', () => {
    expect(mirrorNormals([3, 3, 6])).toBeNull();
    expect(mirrorNormals([4, 4])).toBeNull(); // the square tiling, flat and endless
    expect(ruleProblem('mirrorShape', { ...ruleDefaults('mirrorShape'), m1: 3, m2: 3, m3: 6 })).toMatch(/no finite shape/);
  });

  it('a shape with more corners than can be drawn is refused; the 120-cell’s 600 is the most allowed', () => {
    const d = ruleDefaults('mirrorShape');
    expect(ruleProblem('mirrorShape', { ...d, m1: 5, m2: 3, m3: 3, off: 1 })).toBeNull();
    expect(ruleProblem('mirrorShape', { ...d, mirrors: 5, m1: 4, m2: 3, m3: 3, m4: 3, off: 31 })).toMatch(/too many/);
  });

  it('numbers out of reach, or not whole, are refused', () => {
    const d = ruleDefaults('mirrorShape');
    expect(ruleProblem('mirrorShape', { ...d, m1: 7 })).toMatch(/reaches 2 to 6/);
    expect(ruleProblem('mirrorShape', { ...d, mirrors: 3.5 })).toMatch(/whole/);
    expect(ruleProblem('mirrorShape', { ...d, mirrors: 3, off: 8 })).toMatch(/sits off/);
    expect(ruleProblem('mirrorShape', { ...d, off: 0 })).toMatch(/reaches/);
  });

  it('names a shape only when it has a name', () => {
    const d = ruleDefaults('mirrorShape');
    expect(ruleLabel('mirrorShape', d)).toBe('mirrors 4·3·3, off 1: a tesseract');
    expect(ruleLabel('mirrorShape', { ...d, m1: 3, off: 2 })).toBe('mirrors 3·3·3, off 2: 10 corners, 30 edges');
  });

  it('a mirror tesseract is today’s tesseract: the same distances between corners, the same weight', () => {
    const m = createModel(def('mirrorShape', ruleDefaults('mirrorShape')));
    const t = new RegularPolytope('tesseract', 0.27, 0.19);
    const shapeOf = (model: { structure(): { kind: string; vertices?: number[][] }; scale: number }) => {
      const v = (model.structure() as { vertices: number[][] }).vertices.map((p) => p.map((x) => x / model.scale));
      const d: number[] = [];
      for (let a = 0; a < v.length; a++) for (let b = a + 1; b < v.length; b++) d.push(Math.round(Math.hypot(...v[a].map((x, k) => x - v[b][k])) * 1e6));
      return d.sort((x, y) => x - y);
    };
    expect(shapeOf(m)).toEqual(shapeOf(t));
    expect(m.energy()).toBeCloseTo(t.energy(), 12);
  });

  it('read with perfect instruments, a mirror tesseract is confirmed as a tesseract', () => {
    const w = alone('mirrorShape', ruleDefaults('mirrorShape'));
    const truth = labTruth(w, 'an-r')!;
    expect(truth.evidence.structure?.reading).toMatchObject({ kind: 'discrete', vertexCount: 16, edgeCount: 32 });
    expect(truth.evidence.dimension?.value).toBe(4);
    expect(truth.discovery?.tier).toBe('confirmed');
    expect(truth.discovery?.title).toMatch(/tesseract/);
  });

  it('a 3D shape turns in one plane and spans three directions', () => {
    const w = alone('mirrorShape', { ...ruleDefaults('mirrorShape'), mirrors: 3, m1: 3, m2: 5 });
    const truth = labTruth(w, 'an-r')!;
    expect(truth.evidence.structure?.reading).toMatchObject({ kind: 'discrete', vertexCount: 12, edgeCount: 30 });
    expect(truth.evidence.dimension?.value).toBe(3);
  });
});

describe('rule families: coupled rhythms (the Kuramoto model)', () => {
  /** How a pair's phase gap moves: over its last minute, and in all, after running `seconds`. */
  const gap = (params: Record<string, number>, seconds: number, pair: [number, number] = [0, 1]) => {
    const m = createModel(def('coupledRhythms', params)) as CoupledRhythms;
    const g: number[] = [];
    for (let t = 0; t < seconds * 10; t++) {
      m.advance(0.1);
      g.push(m.phases()[pair[1]] - m.phases()[pair[0]]);
    }
    const last = g.slice(-600);
    return { lastMinute: Math.max(...last) - Math.min(...last), total: Math.abs(g[g.length - 1] - g[0]) };
  };
  const two = { rhythms: 2, w1: 0.2, w2: 0.3 };

  it('two rhythms 0.1 apart lock once the coupling passes 0.1, and drift apart below it', () => {
    expect(gap({ ...two, K: 0.12 }, 300).lastMinute).toBeLessThan(1e-6);
    expect(gap({ ...two, K: 0.08 }, 300).total).toBeGreaterThan(4 * Math.PI);
  });

  it('read with perfect instruments: locked, one loop in 2 directions; free, a torus in 4 that never repeats', () => {
    const locked = labTruth(alone('coupledRhythms', { ...two, K: 0.2 }, 30), 'an-r')!;
    expect(locked.evidence.dimension?.value).toBe(2);
    expect(locked.evidence.structure?.reading).toMatchObject({ kind: 'continuous', nonRepeating: false });
    const free = labTruth(alone('coupledRhythms', { ...two, K: 0.05 }, 30), 'an-r')!;
    expect(free.evidence.dimension?.value).toBe(4);
    expect(free.evidence.structure?.reading).toMatchObject({ kind: 'continuous', nonRepeating: true });
  });

  it('of three rhythms, the two that are close lock while the third keeps its own: 4 directions, not 6', () => {
    const three = { rhythms: 3, w1: 0.2, w2: 0.22, w3: 0.5, K: 0.1 };
    expect(gap(three, 300, [0, 1]).lastMinute).toBeLessThan(0.2);
    expect(gap(three, 300, [0, 2]).total).toBeGreaterThan(4 * Math.PI);
    expect(labTruth(alone('coupledRhythms', three, 30), 'an-r')!.evidence.dimension?.value).toBe(4);
    expect(labTruth(alone('coupledRhythms', { ...three, K: 0 }, 30), 'an-r')!.evidence.dimension?.value).toBe(6);
  });

  it('only the rates it has are checked, and each is in reach', () => {
    expect(ruleProblem('coupledRhythms', { ...ruleDefaults('coupledRhythms'), w3: 9 })).toBeNull(); // two rhythms: no third
    expect(ruleProblem('coupledRhythms', { ...ruleDefaults('coupledRhythms'), rhythms: 3, w3: 9 })).toMatch(/rate 3 reaches/);
    expect(ruleLabel('coupledRhythms', { ...two, K: 0.12 })).toBe('2 rhythms at 0.2, 0.3 rad/s, coupling 0.12');
  });
});

describe('rule families: a ring (the Lorenz-96 rule at any drive)', () => {
  const read = (F: number) => labTruth(alone('ringFlow', { N: 5, F }, 34), 'an-r')!;

  it('a weak drive lets it come to rest: no directions, almost no weight, read as at rest', () => {
    const t = read(0.5);
    expect(t.evidence.dimension?.value).toBe(0);
    expect(t.mass).toBeLessThan(0.1);
    expect(t.discovery).toMatchObject({ ruleId: 'at-rest' });
    expect(t.discovery?.facets.find((f) => f.key === 'dimensions')?.value).toBe(0);
  });

  it('a little stronger, the first change is a travelling wave: a path that repeats', () => {
    const t = read(1.2);
    expect(t.evidence.structure?.reading).toMatchObject({ kind: 'continuous', nonRepeating: false });
    expect(t.evidence.dynamics?.regime).toBe('neutral');
  });

  it('at a drive of 8 it is today’s Lorenz-96: chaos in 5 directions', () => {
    const t = read(8);
    expect(t.evidence.dimension?.value).toBe(5);
    expect(t.evidence.dynamics?.regime).toBe('chaotic');
    expect(t.evidence.structure?.reading).toMatchObject({ kind: 'continuous', nonRepeating: true });
  });

  it('a ring at rest reads without a single number that isn’t one', () => {
    const bad: string[] = [];
    const walk = (x: unknown, at: string): void => {
      if (typeof x === 'number' && !Number.isFinite(x)) bad.push(at);
      else if (Array.isArray(x)) x.forEach((v, i) => walk(v, `${at}[${i}]`));
      else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) walk(v, `${at}.${k}`);
    };
    walk(read(0), 'truth');
    expect(bad).toEqual([]);
  });
});

describe('rule families: settling points (the Thomson problem)', () => {
  /** Points of a sphere left to settle for `seconds`: how many edges join its closest pairs. */
  const settled = (dims: number, points: number, seconds: number) => {
    const m = createModel(def('settlingPoints', { ...ruleDefaults('settlingPoints'), dims, points })) as SettlingPoints;
    for (let t = 0; t < seconds * 10; t++) m.advance(0.1);
    return { corners: (m.structure() as { vertices: number[][] }).vertices.length, edges: (m.structure() as { edges: unknown[] }).edges.length, model: m };
  };

  it.each([
    [3, 4, 60, 6, 'a tetrahedron'],
    [3, 6, 120, 12, 'an octahedron'],
    [3, 12, 180, 30, 'an icosahedron'],
    [4, 5, 120, 10, 'the 5-cell'],
    [4, 8, 180, 24, 'the 16-cell'],
  ] as const)('%iD, %i points, after %i s: %i equal edges (%s)', (dims, points, seconds, edges, _name) => {
    expect(settled(dims, points, seconds).edges).toBe(edges);
  });

  it('some counts settle into no regular shape: 5 points make a bipyramid, 8 a square antiprism, never a cube', () => {
    expect(settled(3, 5, 180).edges).toBe(6); // its 6 pole-to-waist edges are the shortest; the waist is longer
    // A square antiprism: its square sides (8) and slanting sides (8) settle at two lengths. A cube would have 12 equal edges.
    const eight = settled(3, 8, 180);
    expect(eight.edges).toBe(8);
    const v = (eight.model.structure() as { vertices: number[][] }).vertices;
    const d: number[] = [];
    for (let a = 0; a < v.length; a++) for (let c = a + 1; c < v.length; c++) d.push(Math.hypot(...v[a].map((x, k) => x - v[c][k])));
    d.sort((x, y) => x - y);
    expect(d[7] / d[0]).toBeLessThan(1.001);
    expect(d[15] / d[8]).toBeLessThan(1.001);
    expect(d[8] / d[7]).toBeGreaterThan(1.05);
  });

  it('the same sighting always settles the same way', () => {
    expect(settled(3, 12, 30).model.state()).toEqual(settled(3, 12, 30).model.state());
  });

  it('a lab world saved while it settles picks up exactly where it was', () => {
    const s: Scenario = {
      name: 'settling', laws: { G: 1, massScale: 0.15, c: null }, units: [],
      anomalies: [{ id: 'an-s', generator: 'settlingPoints', params: ruleDefaults('settlingPoints'), radius: 24, pos: [0, 0, 0] }],
    };
    const a = new World(scenarioSector(s));
    for (let t = 0; t < 200; t++) a.step();
    const b = new World(scenarioSector(JSON.parse(JSON.stringify(scenarioFromWorld(a))) as Scenario));
    b.labFindAll();
    const state = (w: World) => w.anomalies.map((x) => ({ pos: x.pos, mass: x.mass, model: x.model.state() }));
    expect(state(b)).toEqual(state(a));
    for (let t = 0; t < 100; t++) {
      a.step();
      b.step();
    }
    expect(state(b)).toEqual(state(a));
  });
});

describe('rule families: winding paths (steady phases on a torus or a knotted loop)', () => {
  const same = (a: AnomalyDef, y: AnomalyModel) => {
    const x = createModel(a);
    expect(x.n).toBe(y.n);
    expect(x.energy()).toBeCloseTo(y.energy(), 12);
    expect(x.observable()).toEqual(y.observable());
  };

  it('two phases are today’s torus, with or without its faint direction, exactly', () => {
    same(def('phaseFlow', { paths: 2, w1: 0.21, w2: 0.34, faint: 0 }), new TorusFlow(0.21, 0.34));
    same(def('phaseFlow', { paths: 2, w1: 0.19, w2: 0.31, faint: 0.37 }), new TorusFlow(0.19, 0.31, 0.37));
    expect(createModel(def('phaseFlow', { paths: 2, w1: 0.19, w2: 0.31, faint: 0.37 })).n).toBe(6);
  });

  it('one phase is today’s loop, its period in seconds', () => {
    same(def('phaseFlow', { paths: 1, period: 40 }), new PeriodicOrbit((2 * Math.PI) / 40));
  });

  it('only the numbers in use count, and its label says what it is', () => {
    expect(ruleProblem('phaseFlow', { paths: 1, period: 40, w1: 99 })).toBeNull(); // a loop has no torus rates
    expect(ruleLabel('phaseFlow', { paths: 1, period: 40 })).toBe('a loop closing every 40 s');
    expect(ruleLabel('phaseFlow', { paths: 2, w1: 0.19, w2: 0.31, faint: 0.37 })).toBe('a torus winding at 0.19 and 0.31 rad/s, faint direction 0.37');
  });
});

describe('rule families: triad flows (energy traded three at a time)', () => {
  /** Lorenz-96 round a ring of N cells, written as a triad flow: every cyclic triad (p, p+1, p+2) with numbers 0, 1, −1. */
  const ring96 = (N: number, F: number) => {
    const p: Record<string, number> = { dims: N, pace: 0.5 };
    for (const t of triadsOf(N)) p[triadKey(t, 'a')] = p[triadKey(t, 'b')] = 0;
    for (const q of pairsOf(N)) p[pairKey(q)] = 0;
    for (let i = 1; i <= N; i++) p[driveKey(i)] = F;
    for (let q = 0; q < N; q++) {
      const roles = [q, q + 1, q + 2].map((i) => (i % N) + 1);
      const coef = new Map([[roles[0], 0], [roles[1], 1], [roles[2], -1]]);
      const t = [...roles].sort((a, b) => a - b);
      p[triadKey(t, 'a')] = coef.get(t[0])!;
      p[triadKey(t, 'b')] = coef.get(t[1])!;
    }
    return p;
  };

  it('Lorenz-96 is one: every cyclic triad with numbers 0, 1, −1 makes the ring’s own rule, and its chaos', () => {
    const p = ring96(5, 8.5);
    const f = triadDeriv(triadRule(p));
    const g = lorenz96Deriv(8.5);
    const rng = new Rng(7);
    for (let k = 0; k < 20; k++) {
      const x = Array.from({ length: 5 }, () => rng.range(-10, 10));
      const want = g(x);
      f(x).forEach((v, i) => expect(v).toBeCloseTo(want[i], 9));
    }
    expect(ruleProblem('triadFlow', p)).toBeNull();
    expect(lyapunovBenettin(createModel(def('triadFlow', p)))).toBeGreaterThan(0.25);
  });

  it('every one stays bounded: drawn across the whole reach in 4 and 5 parts, none leaves its energy bound in ten minutes', () => {
    // d½|x|²/dt = −|x|² + F·x, so once inside the ball |x| ≤ |F| a flow never leaves it.
    const f = familyOf('triadFlow')!;
    const rng = new Rng(11);
    for (const d of [4, 5])
      for (let k = 0; k < 12; k++) {
        const p: Record<string, number> = { dims: d, pace: 0.5 };
        for (const x of numbersInUse(f, p)) if (x.key !== 'dims' && x.key !== 'pace') p[x.key] = x.min + x.step * Math.floor(rng.next() * (Math.round((x.max - x.min) / x.step) + 1));
        const m = createModel(def('triadFlow', p));
        for (let t = 0; t < 6000; t++) m.advance(0.1);
        expect(m.state().every(Number.isFinite)).toBe(true);
        expect(Math.hypot(...m.state())).toBeLessThanOrEqual(Math.hypot(...triadRule(p).drive) + 1e-6);
      }
  });

  it('the same numbers always make the same flow', () => {
    const run = () => {
      const m = createModel(def('triadFlow', ruleDefaults('triadFlow')));
      for (let t = 0; t < 50; t++) m.advance(0.1);
      return [m.state(), m.energy()];
    };
    expect(run()).toEqual(run());
  });

  it('only the numbers of the parts it has count, and its label says what it is', () => {
    const f = familyOf('triadFlow')!;
    expect(numbersInUse(f, { dims: 4 })).toHaveLength(20);
    expect(numbersInUse(f, { dims: 5 })).toHaveLength(37);
    const p = ruleDefaults('triadFlow');
    expect(ruleProblem('triadFlow', p)).toBeNull();
    expect(identityOf('triadFlow', p)).toBe(identityOf('triadFlow', { ...p, t125a: 3, F6: 9 }));
    expect(ruleLabel('triadFlow', p)).toBe('a triad flow in 4D, driven at 6.5, 7.5, 11.5, 1.5 (4 triads, 4 turning pairs)');
    // The family's default is the sector's 4D base.
    expect(p).toMatchObject(TRIAD_BASES.chaos4);
  });

  it('its default numbers, read with perfect instruments: chaos in 4 directions', () => {
    const t = labTruth(alone('triadFlow', ruleDefaults('triadFlow'), 32), 'an-r')!;
    expect(t.evidence.dimension?.value).toBe(4);
    expect(t.evidence.dynamics?.regime).toBe('chaotic');
    expect(t.discovery).toMatchObject({ ruleId: 'chaotic-flow', kind: 'flow/chaotic/4D' });
  });

  it('a lab world saved mid-flow picks up exactly where it was', () => {
    const s: Scenario = {
      name: 'triad', laws: { G: 1, massScale: 0.15, c: null }, units: [],
      anomalies: [{ id: 'an-t', generator: 'triadFlow', params: ruleDefaults('triadFlow'), radius: 32, pos: [0, 0, 0] }],
    };
    const a = new World(scenarioSector(s));
    for (let t = 0; t < 200; t++) a.step();
    const b = new World(scenarioSector(JSON.parse(JSON.stringify(scenarioFromWorld(a))) as Scenario));
    b.labFindAll();
    const state = (w: World) => w.anomalies.map((x) => ({ pos: x.pos, mass: x.mass, model: x.model.state() }));
    expect(state(b)).toEqual(state(a));
    for (let t = 0; t < 100; t++) {
      a.step();
      b.step();
    }
    expect(state(b)).toEqual(state(a));
  });
});

describe('rule families: shrinking maps (clouds of copies of themselves)', () => {
  /** A cloud of 5 parts at 0.4 toward a 5-cell's corners, untwisted (not the family's default, which may change), with changes. */
  const cloud = (p: Record<string, number>) => ({ ...ruleDefaults('shrinkingMaps'), base: 1, dims: 4, ratio: 0.4, twist1: 0, twist2: 0, midpoints: 0, ...p });
  /** Random views of a cloud, each with its shadow and what the pair reads from it. */
  const views = (p: Record<string, number>, count = 48) => {
    const m = createModel(def('shrinkingMaps', cloud(p)));
    const rng = new Rng('cloud-views');
    return Array.from({ length: count }, () => {
      const view = { azimuth: rng.range(-Math.PI, Math.PI), elevation: rng.range(-1.4, 1.4), roll: rng.range(-Math.PI, Math.PI) };
      const shadow = castShadow(m, sightingBasis(identity(m.n), view));
      return { shadow, read: readShadow(m, shadow, 1, new Rng(1)) };
    });
  };

  it('the same numbers always make the same cloud; another twist makes another, with the same parts and size', () => {
    const a = chaosGame(cloud({}));
    expect(chaosGame(cloud({}))).toEqual(a);
    expect(a.points).toHaveLength(CLOUD_POINTS);
    expect(a.maps).toBe(5);
    const b = chaosGame(cloud({ twist1: 30 }));
    expect(b.points).not.toEqual(a.points);
    expect(b.maps).toBe(a.maps);
    // Spins only turn it: the cloud itself stays.
    expect(chaosGame(cloud({ omega1: 0.5 }))).toEqual(a);
    // Every map makes some of its points, and the anchors are its base shape's corners (and edge midpoints).
    expect(new Set(a.part).size).toBe(5);
    expect(chaosGame(cloud({ base: 2 })).maps).toBe(8);
    expect(chaosGame(cloud({ base: 3, dims: 3, midpoints: 1 })).maps).toBe(8 + 12);
    expect(chaosGame(cloud({ base: 1, dims: 6 })).maps).toBe(7);
  });

  it('its numbers in use, its label, and the Sierpinski shapes named only when they are exactly theirs', () => {
    const f = familyOf('shrinkingMaps')!;
    expect(numbersInUse(f, cloud({ dims: 3 })).map((x) => x.key)).not.toContain('twist2');
    expect(numbersInUse(f, cloud({ dims: 4 })).map((x) => x.key)).toContain('twist2');
    expect(ruleLabel('shrinkingMaps', cloud({ ratio: 0.35, twist1: 30 }))).toBe('5 maps shrinking to 0.35 toward the corners of a 5-cell, twisted 30° and 0°');
    expect(ruleLabel('shrinkingMaps', cloud({ dims: 3, ratio: 0.5 }))).toBe('the Sierpinski tetrahedron: 4 maps shrinking to 0.5 toward the corners of a tetrahedron');
    expect(ruleLabel('shrinkingMaps', cloud({ dims: 2, ratio: 0.5, twist1: 15 }))).not.toContain('Sierpinski');
    expect(ruleLabel('shrinkingMaps', cloud({ base: 3, dims: 3, midpoints: 1, ratio: 0.35 }))).toBe('20 maps shrinking to 0.35 toward the corners and edge midpoints of a cube');
    expect(ruleProblem('shrinkingMaps', cloud({ twist1: 20 }))).toBe('twist 1 moves in steps of 15');
  });

  it('turns rigidly, so it has weight, and its parts keep their distances', () => {
    const m = createModel(def('shrinkingMaps', cloud({})));
    expect(m.energy()).toBeGreaterThan(0.005);
    const before = m.parts().map((p) => [...p]);
    for (let i = 0; i < 37; i++) m.advance(0.1);
    const after = m.parts();
    expect(after).toHaveLength(64);
    const d = (a: number[], b: number[]) => Math.hypot(...a.map((x, i) => x - b[i]));
    for (const [i, j] of [[0, 1], [5, 40], [17, 63]]) expect(d(after[i], after[j])).toBeCloseTo(d(before[i], before[j]), 10);
    expect(lyapunovBenettin(m)).toBeLessThan(0.01);
  });

  it('finds where parts meet on a grid exactly as comparing every pair does', () => {
    const rng = new Rng('gap');
    for (let trial = 0; trial < 6; trial++) {
      const n = 300, labels = 4;
      const points = Array.from({ length: n * 3 }, () => rng.range(-0.6, 0.6));
      const part = Array.from({ length: n }, (_, i) => (i * 7 + trial) % labels);
      const got = cloudGap(points, part);
      let gap = 2 * MERGE_EPS;
      const near = new Set<number>();
      const parent = Array.from({ length: labels }, (_, i) => i);
      const find = (a: number): number => (parent[a] === a ? a : (parent[a] = find(parent[a])));
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          if (part[i] === part[j]) continue;
          const dist = Math.hypot(points[i * 3] - points[j * 3], points[i * 3 + 1] - points[j * 3 + 1], points[i * 3 + 2] - points[j * 3 + 2]);
          gap = Math.min(gap, dist);
          if (dist < MERGE_EPS) {
            near.add(i);
            near.add(j);
            parent[find(part[i])] = find(part[j]);
          }
        }
      expect(got.gap).toBeCloseTo(gap, 12);
      expect(got.stacked).toEqual([...near].sort((a, b) => a - b));
      expect(got.partsSeen).toBe(new Set(part.map(find)).size);
    }
  });

  it('whether a view is clear, asked of many views at spawn, is the meter’s answer, found faster', () => {
    const settings: Record<string, number>[] = [{ ratio: 0.35 }, { ratio: 0.4, twist1: 30 }, { base: 2, dims: 5, ratio: 0.25, twist1: 60, twist2: 60 }, { base: 3, ratio: 0.3 }];
    for (const p of settings) {
      const m = createModel(def('shrinkingMaps', cloud(p)));
      const rng = new Rng('clear-views');
      for (let k = 0; k < 40; k++) {
        const view = { azimuth: rng.range(-Math.PI, Math.PI), elevation: rng.range(-1.4, 1.4), roll: rng.range(-Math.PI, Math.PI) };
        expect(viewIsClear(m, identity(m.n), view)).toBe(viewClarityOf(m, identity(m.n), view).clarity >= CLEAR);
      }
    }
  });

  it('a view with its parts apart reads them exactly: how many, their size, and the dimension it fills', () => {
    const apart = views({ ratio: 0.35 }).filter((v) => v.read.clarity >= CLEAR);
    expect(apart.length).toBeGreaterThan(5);
    for (const v of apart) {
      expect(v.read.reading).toEqual({ kind: 'cloud', parts: 5, apart: true, partSize: 0.35, dimension: 1.53 });
      expect(captureReasons('cloud', v.read.merged.length, v.read.clarity, 0)).toEqual([]);
    }
  });

  it('a view where its parts meet is weak: it marks where they meet, and counts fewer parts', () => {
    const meeting = views({ ratio: 0.4, twist1: 30 }).filter((v) => v.read.clarity < CLEAR);
    expect(meeting.length).toBeGreaterThan(5);
    for (const v of meeting) {
      const r = v.read.reading;
      if (r.kind !== 'cloud') throw new Error('expected a cloud');
      expect(r).toMatchObject({ apart: false, partSize: null, dimension: null });
      expect(r.parts).toBeLessThan(5);
      expect(v.read.merged.length).toBeGreaterThan(0);
      const seen = seenShadow(v.shadow, v.read.clusters, v.read.merged);
      expect(seen.stacked).toEqual(v.read.merged);
      expect(captureReasons('cloud', seen.stacked.length, v.read.clarity, 0)[0]).toContain('its parts meet');
    }
    // The meter still warms and cools while parts meet: fewer points where they meet reads clearer.
    const sorted = [...meeting].sort((a, b) => a.read.merged.length - b.read.merged.length);
    expect(sorted[0].read.clarity).toBeGreaterThan(sorted[sorted.length - 1].read.clarity);
  });

  it('only what a view shows leaves the sim: never which part a point is in', () => {
    const m = createModel(def('shrinkingMaps', cloud({})));
    const basis = sightingBasis(identity(4), { azimuth: 0.3, elevation: 0.2, roll: 0 });
    const shadow = castShadow(m, basis);
    expect(shadow.part).toHaveLength(CLOUD_POINTS);
    const live = seenShadow(shadow, [], shadowClarity(shadow).merged);
    const kept = castSeen(m, basis);
    for (const s of [live, kept]) {
      expect(s.kind).toBe('cloud');
      expect(Object.keys(s).sort()).toEqual(['kind', 'points', 'stacked']);
      expect(s.points).toHaveLength(CLOUD_POINTS * 3);
    }
  });

  it('perfect readings confirm a cloud whose parts can stand apart, with its exact dimension; a cube’s crowded parts never can', () => {
    const t = labTruth(alone('shrinkingMaps', cloud({ ratio: 0.35 })), 'an-r')!;
    expect(t.discovery).toMatchObject({
      tier: 'confirmed',
      ruleId: 'self-similar-cloud',
      title: 'Self-similar cloud · 4 dimensions · 5 parts at 0.35 · fills 1.53 dimensions',
      kind: 'cloud/4D/5p/0.35',
    });
    expect(t.discovery!.facets.filter((f) => ['form', 'parts', 'partSize', 'fillDimension', 'motion'].includes(f.key)).map((f) => [f.key, f.value, f.tier])).toEqual([
      ['form', 'cloud', 'confirmed'],
      ['parts', 5, 'confirmed'],
      ['partSize', 0.35, 'confirmed'],
      ['fillDimension', 1.53, 'confirmed'],
      ['motion', 'turns rigidly', 'confirmed'],
    ]);
    const cube = labTruth(alone('shrinkingMaps', cloud({ base: 3, ratio: 0.3 })), 'an-r')!;
    expect(cube.discovery).toMatchObject({ tier: 'provisional', ruleId: 'self-similar-cloud', name: 'a cloud in 4D' });
    expect(cube.discovery!.kind).toBeUndefined();
  });

  it('a lab world saved while it turns picks up exactly where it was', () => {
    const s: Scenario = {
      name: 'cloud', laws: { G: 1, massScale: 0.15, c: null }, units: [],
      anomalies: [{ id: 'an-c', generator: 'shrinkingMaps', params: cloud({ twist1: 45, twist2: 15 }), radius: 24, pos: [0, 0, 0] }],
    };
    const a = new World(scenarioSector(s));
    for (let t = 0; t < 200; t++) a.step();
    const b = new World(scenarioSector(JSON.parse(JSON.stringify(scenarioFromWorld(a))) as Scenario));
    b.labFindAll();
    const state = (w: World) => w.anomalies.map((x) => ({ pos: x.pos, mass: x.mass, model: x.model.state(), first: x.model.observable() }));
    expect(state(b)).toEqual(state(a));
    for (let t = 0; t < 100; t++) {
      a.step();
      b.step();
    }
    expect(state(b)).toEqual(state(a));
  });
});

describe('rule families in the lab: the rule edit', () => {
  /** The `rules` scenario behind the lab's own message path, as the dev server runs it. */
  const lab = () => {
    const s = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../lab/scenarios/rules.json'), 'utf8')) as Scenario;
    let world = new World(scenarioSector(s));
    world.step();
    const sent: ServerMessage[] = [];
    const host = { world: () => world, setWorld: (w: World) => (world = w), send: (m: ServerMessage) => void sent.push(m), restart: () => {}, snapshot: () => {} };
    return { get world() { return world; }, sent, op: (op: LabOp) => runLabOp(op, host) };
  };
  const refusals = (sent: ServerMessage[]) => sent.flatMap((m) => (m.kind === 'commandResult' && !m.ok ? [m.error] : []));

  it('new numbers rebuild it in place: the same place, name and size, the new shape', () => {
    const l = lab();
    const before = l.world.anomaly('an-mirrors')!;
    const { pos, designation, radius } = { pos: before.pos, designation: before.designation, radius: before.def.radius };
    l.op({ type: 'edit', edit: { kind: 'rule', id: 'an-mirrors', generator: 'mirrorShape', params: { ...ruleDefaults('mirrorShape'), off: 8 } } });
    const after = l.world.anomaly('an-mirrors')!;
    expect(refusals(l.sent)).toEqual([]);
    expect([after.pos, after.designation, after.def.radius]).toEqual([pos, designation, radius]);
    expect((after.model.structure() as { vertices: unknown[] }).vertices).toHaveLength(8); // now a 16-cell
    // It is another object: the client is told to forget what it learned, and its hidden truth.
    expect(l.sent).toContainEqual({ kind: 'labForget', anomalyId: 'an-mirrors' });
  });

  it('numbers a family can’t use are refused, and the body is left as it was', () => {
    const l = lab();
    l.op({ type: 'edit', edit: { kind: 'rule', id: 'an-mirrors', generator: 'mirrorShape', params: { ...ruleDefaults('mirrorShape'), m3: 6, m2: 3, m1: 3 } } });
    expect(refusals(l.sent).join(' ')).toMatch(/lab: these mirrors make no finite shape/);
    expect((l.world.anomaly('an-mirrors')!.model.structure() as { vertices: unknown[] }).vertices).toHaveLength(16);
  });

  it('a rate keeps its place in its motion: a ring driven harder carries on from where it was', () => {
    const l = lab();
    const before = l.world.anomaly('an-ring')!.model.state();
    l.op({ type: 'edit', edit: { kind: 'motion', id: 'an-ring', rates: { F: 9 } } });
    const after = l.world.anomaly('an-ring')!;
    expect(refusals(l.sent)).toEqual([]);
    expect(after.def.params.F).toBe(9);
    expect(after.model.state()).toEqual(before);
    expect(l.sent).toContainEqual({ kind: 'labForget', anomalyId: 'an-ring' });
  });

  it('a number that isn’t a rate can’t be changed as one: it makes another object', () => {
    const l = lab();
    l.op({ type: 'edit', edit: { kind: 'motion', id: 'an-ring', rates: { N: 6 } } });
    expect(refusals(l.sent).join(' ')).toMatch(/cells N is not one of its motion's rates/);
    l.op({ type: 'edit', edit: { kind: 'motion', id: 'an-ring', rates: { F: 99 } } });
    expect(refusals(l.sent).join(' ')).toMatch(/drive F reaches 0 to 16/);
  });

  it('a triad flow’s drives and pace are rates: changing one keeps its place in its motion', () => {
    const l = lab();
    l.op({ type: 'edit', edit: { kind: 'rule', id: 'an-ring', generator: 'triadFlow', params: ruleDefaults('triadFlow') } });
    const before = l.world.anomaly('an-ring')!.model.state();
    l.op({ type: 'edit', edit: { kind: 'motion', id: 'an-ring', rates: { F2: 9, pace: 0.6 } } });
    expect(refusals(l.sent)).toEqual([]);
    expect(l.world.anomaly('an-ring')!.model.state()).toEqual(before);
    l.op({ type: 'edit', edit: { kind: 'motion', id: 'an-ring', rates: { t123a: 2 } } });
    expect(refusals(l.sent).join(' ')).toMatch(/triad 1·2·3 a is not one of its motion's rates/);
  });

  it('a body of one family can become another family’s, and back', () => {
    const l = lab();
    l.op({ type: 'edit', edit: { kind: 'rule', id: 'an-ring', generator: 'coupledRhythms', params: ruleDefaults('coupledRhythms') } });
    expect(l.world.anomaly('an-ring')!.def.generator).toBe('coupledRhythms');
    l.op({ type: 'edit', edit: { kind: 'rule', id: 'an-ring', generator: 'phaseFlow', params: ruleDefaults('phaseFlow') } });
    expect(l.world.anomaly('an-ring')!.def.generator).toBe('phaseFlow');
    expect(refusals(l.sent)).toEqual([]);
  });
});
