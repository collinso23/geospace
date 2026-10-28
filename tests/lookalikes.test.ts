// Look-alikes: each pair can only be told apart by careful observation, and every
// misleading reading has a cause the player can learn.

import { describe, expect, it } from 'vitest';
import { PeriodicOrbit, TorusFlow } from '../src/sim/anomalies/flows';
import { RegularPolytope, polytopeEdges, polytopeVertices } from '../src/sim/anomalies/polytope24';
import { lyapunovBenettin } from '../src/sim/instruments/dynamicsProbe';
import { castShadow, periodicityResidual, readShadow, viewBasis } from '../src/sim/instruments/projection';
import { SCAN_MODES, SENSOR_DIM, runSpatialAnalyzer } from '../src/sim/instruments/spatialAnalyzer';
import { randomOrthonormalColumns } from '../src/sim/math/linalg';
import { Rng } from '../src/sim/rng';

describe('regular 4-polytopes', () => {
  it.each([
    ['5-cell', 5, 10],
    ['16-cell', 8, 24],
    ['tesseract', 16, 32],
    ['24-cell', 24, 96],
  ] as const)('%s has %i vertices and %i equal edges', (kind, V, E) => {
    const v = polytopeVertices(kind);
    expect(v).toHaveLength(V);
    expect(polytopeEdges(v)).toHaveLength(E);
  });

  it('a tesseract seen unmixed looks like a cube: 8 points, 12 edges', () => {
    const m = new RegularPolytope('tesseract', 0.27, 0.19);
    const r = readShadow(m, castShadow(m, viewBasis(4, { azimuth: 0, elevation: 0, roll: 0 })), 1, new Rng(1));
    expect(r.reading).toMatchObject({ kind: 'discrete', vertexCount: 8, edgeCount: 12 });
    const clean = readShadow(m, castShadow(m, viewBasis(4, { azimuth: 0.7, elevation: 0.4, roll: 0.9 })), 1, new Rng(1));
    expect(clean.reading).toMatchObject({ vertexCount: 16, edgeCount: 32 });
  });
});

describe('a faint sixth direction', () => {
  const faint = () => new TorusFlow(0.19, 0.31, 0.37);
  const embed = randomOrthonormalColumns(SENSOR_DIM, 6, new Rng(21));
  const qualityAt = (standoff: number) => 1 - (0.5 * standoff) / 150;

  it('a deep scan hears all six directions at full sensitivity', () => {
    const r = runSpatialAnalyzer(faint(), embed, qualityAt(SCAN_MODES.deep.standoff), SCAN_MODES.deep.seconds, new Rng(4));
    expect(r.dimension).toBe(6);
    expect(r.fullSensitivity).toBe(true);
  });

  it('a quick scan misses it — and says it could not hear that faintly', () => {
    const r = runSpatialAnalyzer(faint(), embed, qualityAt(SCAN_MODES.quick.standoff), SCAN_MODES.quick.seconds, new Rng(4));
    expect(r.dimension).toBe(5);
    expect(r.fullSensitivity).toBe(false);
  });

  it('never overcounts: empty sensor directions stay below the threshold', () => {
    const plain = new TorusFlow(0.21, 0.34);
    const e = randomOrthonormalColumns(SENSOR_DIM, 5, new Rng(22));
    for (const mode of ['quick', 'deep'] as const) {
      const r = runSpatialAnalyzer(plain, e, qualityAt(SCAN_MODES[mode].standoff), SCAN_MODES[mode].seconds, new Rng(5));
      expect(r.dimension).toBe(5);
    }
  });
});

describe('calm flows', () => {
  const trailOf = (m: { structure(): { kind: string; trail?: number[][] }; scale: number }) => {
    const s = m.structure();
    if (s.kind !== 'continuous' || !s.trail) throw new Error('expected a trail');
    return s.trail;
  };

  it('the torus flow never repeats and nothing diverges', () => {
    const m = new TorusFlow(0.21, 0.34);
    expect(periodicityResidual(trailOf(m), 2 * m.scale)).toBeGreaterThan(0.05);
    expect(Math.abs(lyapunovBenettin(m))).toBeLessThan(1e-6);
  });

  it('the periodic orbit closes — but only to a watch longer than its 40 s period', () => {
    const m = new PeriodicOrbit((2 * Math.PI) / 40);
    const trail = trailOf(m);
    expect(periodicityResidual(trail.slice(-550), 2 * m.scale)).toBeLessThan(0.01);
    expect(periodicityResidual(trail.slice(-200), 2 * m.scale)).toBeGreaterThan(0.05);
    expect(Math.abs(lyapunovBenettin(m))).toBeLessThan(1e-6);
  });
});
