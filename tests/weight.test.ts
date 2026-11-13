// Weight from somewhere: an anomaly weighs what its long-run motion gives it, steady from tick to
// tick, and the Flow Probe reads how much the motion itself surges and ebbs.

import { describe, expect, it } from 'vitest';
import { LAWS_01 } from '../src/content/sector01';
import { SECTOR_01_RECIPE } from '../src/content/recipes';
import type { DynamicsObservation } from '../src/shared/protocol';
import { createModel } from '../src/sim/anomalies/create';
import type { AnomalyDef } from '../src/sim/anomalies/spec';
import { energySwing } from '../src/sim/instruments/dynamicsProbe';
import { objectTraits } from '../src/sim/lifecycle';
import { anomalyMass, type Laws } from '../src/sim/physics';
import { World, type SectorDef } from '../src/sim/world';
import { WEIGHT_WINDOW, meanEnergy } from '../src/sim/weight';

const ring = (id: string, phase = 0): AnomalyDef => ({ id, generator: 'ringFlow', params: { N: 5, F: 8.5 }, pos: [id === 'an-a' ? 0 : 600, 0, 0], radius: 34, phase });
const tesseract: AnomalyDef = { id: 'an-t', generator: 'mirrorShape', params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 }, pos: [0, 0, 600], radius: 24 };
const sector = (anomalies: AnomalyDef[], laws: Laws = LAWS_01, units: SectorDef['units'] = []): SectorDef => ({
  id: 'weight', name: 'Weight', seed: 'weight', radius: 1400, units, anomalies, landmarks: [], laws, lab: true, revealAll: true,
});
/** An object the sector draws (its first entry of a family), as a world would draw it. */
const drawn = (family: string, seed = 'weight-1'): AnomalyDef => {
  const i = SECTOR_01_RECIPE.findIndex((e) => e.family === family);
  const t = objectTraits(seed, i, SECTOR_01_RECIPE[i]);
  return { id: 'an-d', generator: t.generator, params: t.params, pos: [0, 0, 0], radius: t.size, size: t.size };
};

describe('steady weight', () => {
  it('a chaotic flow weighs mass scale × size³ × its long-run motion, and that never changes from tick to tick', () => {
    const w = new World(sector([ring('an-a')]));
    const an = w.anomaly('an-a')!;
    expect(an.mass).toBeCloseTo(anomalyMass(meanEnergy(an.def), 34, LAWS_01), 9);
    const energies: number[] = [];
    for (let t = 0; t < 600; t++) {
      w.step();
      expect(an.mass).toBe(w.anomaly('an-a')!.mass);
      energies.push(an.model.energy());
    }
    // …while the energy of its motion itself surges and ebbs.
    expect(Math.max(...energies) / Math.min(...energies)).toBeGreaterThan(1.2);
  });

  it('two sightings of one object weigh the same, whatever their place in their motion', () => {
    const w = new World(sector([ring('an-a', 0), ring('an-b', 37.4)]));
    expect(w.anomaly('an-b')!.mass).toBe(w.anomaly('an-a')!.mass);
  });

  it('the average is over the first ten minutes of its own motion; motion that never changes is found at once', () => {
    expect(WEIGHT_WINDOW).toBe(600);
    const m = createModel({ ...tesseract, pos: [0, 0, 0] });
    expect(meanEnergy(tesseract)).toBe(m.energy());
    // A drawn triad flow, whose motion surges hard: its weight is the average, near its long-run value.
    const triad = drawn('triadFlow');
    const model = createModel(triad);
    let sum = 0;
    for (let t = 0; t < 18000; t++) {
      model.advance(0.1);
      sum += model.energy();
    }
    expect(Math.abs(meanEnergy(triad) / (sum / 18000) - 1)).toBeLessThan(0.08);
  });

  it('the lab reweighs when it changes the size, the rates, the kind or the laws', () => {
    const w = new World(sector([ring('an-a'), tesseract]));
    const before = w.anomaly('an-a')!.mass;
    w.labResize('an-a', 68, 68);
    expect(w.anomaly('an-a')!.mass).toBeCloseTo(before * 8, 6);
    w.labSetMotion('an-t', { omega1: 0.54 });
    expect(w.anomaly('an-t')!.mass).toBeCloseTo(anomalyMass(meanEnergy(w.anomaly('an-t')!.def), 24, LAWS_01), 9);
    w.labChangeKind('an-t', 'ringFlow', { N: 5, F: 8.5 });
    expect(w.anomaly('an-t')!.mass).toBeCloseTo(anomalyMass(meanEnergy({ generator: 'ringFlow', params: { N: 5, F: 8.5 } }), 24, LAWS_01), 6);
    const now = w.anomaly('an-a')!.mass;
    w.labSetLaws({ ...LAWS_01, massScale: LAWS_01.massScale * 2 });
    expect(w.anomaly('an-a')!.mass).toBeCloseTo(now * 2, 6);
  });
});

describe('the Flow Probe reads the swing', () => {
  const swingOf = (def: AnomalyDef) => {
    const m = createModel(def);
    const e: number[] = [];
    for (let t = 0; t < 200; t++) {
      m.advance(0.1);
      e.push(m.energy());
    }
    return energySwing(e);
  };

  it('a triad flow swings hard, a ring less, a rigid shape not at all', () => {
    expect(swingOf(drawn('triadFlow'))).toBeGreaterThan(2);
    expect(swingOf(ring('an-a'))).toBeGreaterThan(1.1);
    expect(swingOf(tesseract)).toBe(1);
    expect(energySwing([])).toBe(1);
  });

  it('a probe in the world reports it, in its reading and its evidence', () => {
    const w = new World(sector([ring('an-a')], { G: 0, massScale: 0.15, c: Infinity }, [{ id: 'fp-1', kind: 'flow_probe', name: 'Flow Probe', pos: [0, 0, 70] }]));
    w.step();
    expect(w.submit({ type: 'probe', unitId: 'fp-1', anomalyId: 'an-a' }).ok).toBe(true);
    for (let i = 0; i < 1200 && !w.observations.length; i++) w.step();
    const o = w.observations[0] as DynamicsObservation;
    expect(o.instrument).toBe('dynamics_probe');
    expect(o.swing).toBeGreaterThan(1.05);
    expect(w.anomaly('an-a')!.evidence.dynamics?.swing).toBe(o.swing);
    expect(w.events.some((e) => /its motion swings ×/.test(e.text))).toBe(true);
  });
});
