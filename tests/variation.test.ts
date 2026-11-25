// Natural variation: every object in a world draws its own numbers within its recipe's ranges, on
// their grid, and every rule still reads it right.

import { describe, expect, it } from 'vitest';
import { CLASSIC, CLOUDS, SECTOR_01_RECIPE, TRIADS } from '../src/content/recipes';
import { createModel } from '../src/sim/anomalies/create';
import type { AnomalyModel } from '../src/sim/anomalies/spec';
import { flowProblem, judgeFlow } from '../src/sim/flowJudge';
import { lyapunovBenettin } from '../src/sim/instruments/dynamicsProbe';
import { labTruth } from '../src/sim/labTruth';
import { scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';
import { CLEAR, WATCH_SECONDS, castShadow, periodicityResidual, readShadow, viewBasis, viewClarityOf } from '../src/sim/instruments/projection';
import { identity } from '../src/sim/math/linalg';
import { SCAN_MODES, SENSOR_DIM, runSpatialAnalyzer } from '../src/sim/instruments/spatialAnalyzer';
import { SightingSource, objectTraits } from '../src/sim/lifecycle';
import { randomOrthonormalColumns } from '../src/sim/math/linalg';
import type { RecipeEntry } from '../src/sim/recipe';
import { Rng } from '../src/sim/rng';
import { familyOf } from '../src/sim/ruleFamilies';

const SEEDS = Array.from({ length: 10 }, (_, i) => `variation-${i}`);
/** A triad flow is judged over ten minutes of its motion each time it is drawn: fewer worlds for those. */
const seedsFor = (e: RecipeEntry) => (e.want ? SEEDS.slice(0, 4) : SEEDS);
const index = (e: RecipeEntry) => SECTOR_01_RECIPE.indexOf(e);
const model = (i: number, seed: string): AnomalyModel => {
  const t = objectTraits(seed, i, SECTOR_01_RECIPE[i]);
  return createModel({ id: 'an-x', generator: t.generator, params: t.params, pos: [0, 0, 0], radius: t.size });
};
const trail = (m: AnomalyModel) => {
  const s = m.structure();
  if (s.kind !== 'continuous') throw new Error('expected a flow');
  return s.trail;
};

describe('natural variation', () => {
  it('stays inside each range, on its grid, and differs between worlds', () => {
    SECTOR_01_RECIPE.forEach((e, i) => {
      const seen = new Set<string>();
      for (const seed of seedsFor(e)) {
        const t = objectTraits(seed, i, e);
        expect(t.generator).toBe(e.family);
        for (const [k, v] of Object.entries(e.numbers)) {
          if (typeof v === 'number') {
            expect(t.params[k]).toBe(v);
            continue;
          }
          const step = familyOf(e.family)!.numbers.find((x) => x.key === k)!.step;
          expect(t.params[k]).toBeGreaterThanOrEqual(v[0] - 1e-9);
          expect(t.params[k]).toBeLessThanOrEqual(v[1] + 1e-9);
          expect(Math.abs((t.params[k] - v[0]) / step - Math.round((t.params[k] - v[0]) / step))).toBeLessThan(1e-6);
        }
        expect(t.size).toBeGreaterThanOrEqual(e.radius * 0.9 - 0.01);
        expect(t.size).toBeLessThanOrEqual(e.radius * 1.1 + 0.01);
        seen.add(JSON.stringify(t));
      }
      expect(seen.size).toBe(seedsFor(e).length);
    });
  }, 40_000); // about 9 s alone (each world draws and checks its flows); up to 24 s while the whole suite runs

  it('every sighting of one object shares its nature, and its identity is its family and numbers', () => {
    const src = new SightingSource('variation-recur', SECTOR_01_RECIPE);
    const byObject = new Map<string, string>();
    for (let k = 0; k < 40; k++) {
      const s = src.next();
      const nature = JSON.stringify({ params: s.params, size: s.size });
      const before = byObject.get(s.identity!);
      if (before) expect(nature).toBe(before);
      byObject.set(s.identity!, nature);
      expect(s.identity!.startsWith(`${s.generator}:`)).toBe(true);
      expect(s.radius).toBeGreaterThanOrEqual(s.size! * 0.9 - 0.06);
      expect(s.radius).toBeLessThanOrEqual(s.size! * 1.1 + 0.06);
    }
  });

  it('rigid shapes still show every point in a clean view', () => {
    const generic = { azimuth: 0.7, elevation: 0.4, roll: 0.9 };
    for (const [e, V] of [[CLASSIC.cell24, 24], [CLASSIC.tesseract, 16], [CLASSIC.cell16, 8], [CLASSIC.cell5, 5]] as const) {
      for (const seed of SEEDS.slice(0, 4)) {
        const m = model(index(e), seed);
        const r = readShadow(m, castShadow(m, viewBasis(4, generic)), 1, new Rng(1));
        expect(r.reading).toMatchObject({ kind: 'discrete', vertexCount: V, regular: true });
      }
    }
  });

  it('the loop still closes within the watch, and not before 20 s', () => {
    const i = index(CLASSIC.loop);
    for (const seed of SEEDS) {
      const m = model(i, seed);
      const period = objectTraits(seed, i, CLASSIC.loop).params.period;
      expect(period).toBeGreaterThanOrEqual(36 - 1e-6);
      expect(period).toBeLessThanOrEqual(44 + 1e-6);
      const t = trail(m);
      expect(periodicityResidual(t.slice(-WATCH_SECONDS * 10), 2 * m.scale)).toBeLessThan(0.01);
      expect(periodicityResidual(t.slice(-200), 2 * m.scale)).toBeGreaterThan(0.05);
    }
  });

  it('tori never repeat', () => {
    const plain = index(CLASSIC.torus);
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
    SECTOR_01_RECIPE.forEach((e, i) => {
      const t = objectTraits(SEEDS[i % SEEDS.length], i, e);
      const phases = e.family === 'ringFlow' || e.family === 'triadFlow' ? [0, 40, 80] : e.family === 'phaseFlow' && t.params.paths === 2 ? Array.from({ length: 24 }, (_, k) => k * 5) : [0, 50, 100];
      for (const phase of phases)
        for (const s of [4, 9]) {
          const m = createModel({ id: 'an-x', generator: t.generator, params: t.params, pos: [0, 0, 0], radius: t.size, phase });
          const r = runSpatialAnalyzer(m, randomOrthonormalColumns(SENSOR_DIM, m.n, new Rng(21 + s)), q, SCAN_MODES.deep.seconds, new Rng(s));
          const good = r.fullSensitivity && !r.atEdge;
          if (good) expect(r.dimension, `${e.label} at ${phase} s`).toBe(m.n);
          if (good && r.dimension === m.n) heard[i] = (heard[i] ?? 0) + 1;
        }
    });
    // And the faint torus is still heard, often, by a deep scan.
    expect(heard[index(CLASSIC.torusFaint)]).toBeGreaterThan(12);
  });

  it('a quick scan still never hears the faint direction', () => {
    const i = index(CLASSIC.torusFaint);
    const qualityAt = (standoff: number) => 1 - (0.5 * standoff) / 150;
    for (const seed of SEEDS.slice(0, 3)) {
      const t = objectTraits(seed, i, CLASSIC.torusFaint);
      for (const phase of [0, 30, 60, 90]) {
        const m = createModel({ id: 'an-x', generator: t.generator, params: t.params, pos: [0, 0, 0], radius: t.size, phase });
        const r = runSpatialAnalyzer(m, randomOrthonormalColumns(SENSOR_DIM, 6, new Rng(21)), qualityAt(SCAN_MODES.quick.standoff), SCAN_MODES.quick.seconds, new Rng(4));
        expect(r.dimension).toBe(5);
        expect(r.fullSensitivity).toBe(false);
      }
    }
  });

  it('every triad flow a world draws is chaos at every moment, and perfect readings confirm it in all its parts', () => {
    for (const e of [TRIADS.chaos4, TRIADS.chaos5]) {
      const i = index(e);
      for (const seed of seedsFor(e)) {
        const t = objectTraits(seed, i, e);
        expect(flowProblem(judgeFlow(model(i, seed), 'chaotic'), 'chaotic'), `${e.label} in ${seed}`).toBeNull();
        const w = new World(scenarioSector({ name: 'v', laws: { G: 1, massScale: 0.15, c: null }, units: [], anomalies: [{ id: 'an-v', generator: t.generator, params: t.params, radius: t.size, pos: [0, 0, 0] }] }));
        w.step();
        expect(labTruth(w, 'an-v')!.discovery, `${e.label} in ${seed}`).toMatchObject({ tier: 'confirmed', ruleId: 'chaotic-flow', kind: `flow/chaotic/${t.params.dims}D` });
      }
    }
  });

  it('every cloud a world draws shows its parts apart from about 18–55% of views, and perfect readings confirm it with its exact parts and size', () => {
    for (const e of [CLOUDS.cloud4, CLOUDS.cloud5]) {
      const i = index(e);
      const kinds = new Set<string>();
      for (const seed of SEEDS) {
        const t = objectTraits(seed, i, e);
        const m = model(i, seed);
        const rng = new Rng(`clouds-${seed}`);
        // The check at spawn kept it on 24 views of its own, so its true share can stray past the band a little; 96 others.
        let clear = 0;
        for (let k = 0; k < 96; k++) if (viewClarityOf(m, identity(m.n), { azimuth: rng.range(-Math.PI, Math.PI), elevation: rng.range(-1.4, 1.4), roll: rng.range(-Math.PI, Math.PI) }).clarity >= CLEAR) clear++;
        expect(clear / 96, `${e.label} in ${seed}`).toBeGreaterThanOrEqual(0.1);
        expect(clear / 96, `${e.label} in ${seed}`).toBeLessThanOrEqual(0.75);
        const w = new World(scenarioSector({ name: 'v', laws: { G: 1, massScale: 0.15, c: null }, units: [], anomalies: [{ id: 'an-v', generator: t.generator, params: t.params, radius: t.size, pos: [0, 0, 0] }] }));
        w.step();
        const s = m.structure();
        if (s.kind !== 'cloud') throw new Error('expected a cloud');
        const size = t.params.ratio.toFixed(2);
        const d = labTruth(w, 'an-v')!.discovery;
        expect(d, `${e.label} in ${seed}`).toMatchObject({ tier: 'confirmed', ruleId: 'self-similar-cloud', kind: `cloud/${t.params.dims}D/${s.parts}p/${size}` });
        expect(d!.facets.find((f) => f.key === 'fillDimension')!.value).toBe(Math.round((Math.log(s.parts) / Math.log(1 / t.params.ratio)) * 100) / 100);
        kinds.add(d!.kind!);
      }
      // Each world draws its own: more than one kind among ten worlds.
      expect(kinds.size, e.label).toBeGreaterThan(1);
    }
  }, 40_000); // ten worlds each, every draw checked on 96 views and read perfectly: several seconds

  it('a world draws both its clouds in well under 2 s', () => {
    const started = performance.now();
    for (const e of [CLOUDS.cloud4, CLOUDS.cloud5]) objectTraits('variation-speed', index(e), e);
    expect(performance.now() - started).toBeLessThan(2000);
  });

  it('a world draws both its triad flows in well under 2 s', () => {
    const started = performance.now();
    for (const e of [TRIADS.chaos4, TRIADS.chaos5]) objectTraits('variation-speed', index(e), e);
    expect(performance.now() - started).toBeLessThan(2000);
  });

  it('the chaotic flows stay chaotic', () => {
    for (const e of [CLASSIC.ring5, CLASSIC.ring6, TRIADS.chaos4, TRIADS.chaos5]) {
      const i = index(e);
      for (const seed of SEEDS.slice(0, 3)) expect(lyapunovBenettin(model(i, seed))).toBeGreaterThan(0.1);
    }
  });

  it('every drive the ring of 5 can draw is chaos, out of its periodic window below about 7.9', () => {
    const [lo, hi] = CLASSIC.ring5.numbers.F;
    for (let F = lo; F <= hi + 1e-9; F = Math.round((F + 0.05) * 100) / 100) {
      const m = createModel({ id: 'an-x', generator: 'ringFlow', params: { N: 5, F }, pos: [0, 0, 0], radius: 34 });
      expect(lyapunovBenettin(m), `F ${F}`).toBeGreaterThan(0.1);
    }
  });
});
