// Natural variation: every object in a world gets its own rates, and every rule still reads it right.

import { describe, expect, it } from 'vitest';
import { CATALOG_P2 } from '../src/content/catalog';
import { createModel } from '../src/sim/anomalies/create';
import type { AnomalyModel } from '../src/sim/anomalies/spec';
import { lyapunovBenettin } from '../src/sim/instruments/dynamicsProbe';
import { WATCH_SECONDS, castShadow, periodicityResidual, readShadow, viewBasis } from '../src/sim/instruments/projection';
import { SCAN_MODES, SENSOR_DIM, runSpatialAnalyzer } from '../src/sim/instruments/spatialAnalyzer';
import { SightingSource, objectTraits } from '../src/sim/lifecycle';
import { randomOrthonormalColumns } from '../src/sim/math/linalg';
import { Rng } from '../src/sim/rng';

const SEEDS = Array.from({ length: 10 }, (_, i) => `variation-${i}`);
const model = (i: number, seed: string): AnomalyModel => {
  const e = CATALOG_P2[i];
  const t = objectTraits(seed, i, e);
  return createModel({ id: 'an-x', generator: e.generator, params: t.params, pos: [0, 0, 0], radius: t.size });
};
const trail = (m: AnomalyModel) => {
  const s = m.structure();
  if (s.kind !== 'continuous') throw new Error('expected a flow');
  return s.trail;
};
const index = (generator: string, test: (p: Record<string, number>) => boolean = () => true) =>
  CATALOG_P2.findIndex((e) => e.generator === generator && test(e.params));

describe('natural variation', () => {
  it('stays inside each range and differs between worlds', () => {
    CATALOG_P2.forEach((e, i) => {
      const seen = new Set<string>();
      for (const seed of SEEDS) {
        const t = objectTraits(seed, i, e);
        for (const [k, [lo, hi]] of Object.entries(e.vary ?? {})) {
          expect(t.params[k]).toBeGreaterThanOrEqual(e.params[k] * lo - 1e-9);
          expect(t.params[k]).toBeLessThanOrEqual(e.params[k] * hi + 1e-9);
        }
        expect(t.size).toBeGreaterThanOrEqual(e.radius * 0.9 - 0.01);
        expect(t.size).toBeLessThanOrEqual(e.radius * 1.1 + 0.01);
        seen.add(JSON.stringify(t));
      }
      expect(seen.size).toBe(SEEDS.length);
    });
  });

  it('every sighting of one object shares its nature', () => {
    const src = new SightingSource('variation-recur', CATALOG_P2);
    const byObject = new Map<string, string>();
    for (let k = 0; k < 40; k++) {
      const s = src.next();
      const nature = JSON.stringify({ params: s.params, size: s.size });
      const before = byObject.get(s.identity!);
      if (before) expect(nature).toBe(before);
      byObject.set(s.identity!, nature);
      expect(s.radius).toBeGreaterThanOrEqual(s.size! * 0.9 - 0.06);
      expect(s.radius).toBeLessThanOrEqual(s.size! * 1.1 + 0.06);
    }
  });

  it('rigid shapes still show every point in a clean view', () => {
    const generic = { azimuth: 0.7, elevation: 0.4, roll: 0.9 };
    for (const [generator, V] of [['polytope24', 24], ['tesseract', 16], ['polytope16cell', 8], ['simplex5', 5]] as const) {
      for (const seed of SEEDS.slice(0, 4)) {
        const m = model(index(generator), seed);
        const r = readShadow(m, castShadow(m, viewBasis(4, generic)), 1, new Rng(1));
        expect(r.reading).toMatchObject({ kind: 'discrete', vertexCount: V, regular: true });
      }
    }
  });

  it('the loop still closes within the watch, and not before 20 s', () => {
    const i = index('periodicOrbit');
    for (const seed of SEEDS) {
      const m = model(i, seed);
      const period = (2 * Math.PI) / objectTraits(seed, i, CATALOG_P2[i]).params.omega;
      expect(period).toBeGreaterThanOrEqual(36 - 1e-6);
      expect(period).toBeLessThanOrEqual(44 + 1e-6);
      const t = trail(m);
      expect(periodicityResidual(t.slice(-WATCH_SECONDS * 10), 2 * m.scale)).toBeLessThan(0.01);
      expect(periodicityResidual(t.slice(-200), 2 * m.scale)).toBeGreaterThan(0.05);
    }
  });

  it('tori never repeat', () => {
    const plain = index('torusFlow', (p) => !p.faint);
    for (const seed of SEEDS.slice(0, 3)) {
      const m = model(plain, seed);
      expect(periodicityResidual(trail(m), 2 * m.scale)).toBeGreaterThan(0.05);
    }
  });

  it('a deep scan is never confidently wrong, at any point in an object\'s motion', () => {
    // A good (full-sensitivity, not at the edge) reading must give the true dimension; anything
    // else must be graded weak. Checked across starting phases, which move the listening window.
    const qualityAt = (standoff: number) => 1 - (0.5 * standoff) / 150;
    const q = qualityAt(SCAN_MODES.deep.standoff);
    const heard: Record<string, number> = {};
    CATALOG_P2.forEach((e, i) => {
      const t = objectTraits(SEEDS[i % SEEDS.length], i, e);
      const phases = e.generator === 'lorenz96' ? [0, 40, 80] : e.generator === 'torusFlow' ? Array.from({ length: 24 }, (_, k) => k * 5) : [0, 50, 100];
      for (const phase of phases)
        for (const s of [4, 9]) {
          const m = createModel({ id: 'an-x', generator: e.generator, params: t.params, pos: [0, 0, 0], radius: t.size, phase });
          const r = runSpatialAnalyzer(m, randomOrthonormalColumns(SENSOR_DIM, m.n, new Rng(21 + s)), q, SCAN_MODES.deep.seconds, new Rng(s));
          const good = r.fullSensitivity && !r.atEdge;
          if (good) expect(r.dimension, `${e.generator} ${JSON.stringify(e.params)} at ${phase} s`).toBe(m.n);
          if (good && r.dimension === m.n) heard[i] = (heard[i] ?? 0) + 1;
        }
    });
    // And the faint torus is still heard, often, by a deep scan.
    expect(heard[index('torusFlow', (p) => !!p.faint)]).toBeGreaterThan(12);
  });

  it('a quick scan still never hears the faint direction', () => {
    const i = index('torusFlow', (p) => !!p.faint);
    const qualityAt = (standoff: number) => 1 - (0.5 * standoff) / 150;
    for (const seed of SEEDS.slice(0, 3)) {
      const t = objectTraits(seed, i, CATALOG_P2[i]);
      for (const phase of [0, 30, 60, 90]) {
        const m = createModel({ id: 'an-x', generator: 'torusFlow', params: t.params, pos: [0, 0, 0], radius: t.size, phase });
        const r = runSpatialAnalyzer(m, randomOrthonormalColumns(SENSOR_DIM, 6, new Rng(21)), qualityAt(SCAN_MODES.quick.standoff), SCAN_MODES.quick.seconds, new Rng(4));
        expect(r.dimension).toBe(5);
        expect(r.fullSensitivity).toBe(false);
      }
    }
  });

  it('the chaotic flows stay chaotic', () => {
    for (const N of [5, 6]) {
      const i = index('lorenz96', (p) => p.N === N);
      for (const seed of SEEDS.slice(0, 3)) expect(lyapunovBenettin(model(i, seed))).toBeGreaterThan(0.1);
    }
  });
});
