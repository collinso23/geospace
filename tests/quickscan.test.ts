// A quick scan can't count a faint direction, but it can rule one out: with nothing at the edge of
// hearing, and that edge fine enough, the count is settled (a good reading). This checks that it
// never claims so wrongly, then quick scans in a world.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Scenario } from '../src/shared/lab';
import { runSpatialAnalyzer } from '../src/sim/instruments/spatialAnalyzer';
import { randomOrthonormalColumns } from '../src/sim/math/linalg';
import { Rng, forkRng } from '../src/sim/rng';
import { scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';
import type { AnomalyModel } from '../src/sim/anomalies/spec';

/** A stand-in object: a cloud with these shares of the strongest direction's variance. */
function cloud(shares: number[], seed: number): AnomalyModel {
  const r = new Rng(seed);
  const points = Array.from({ length: 400 }, () => shares.map((s) => Math.sqrt(s) * r.normal()));
  return { cloud: () => points, center: shares.map(() => 0) } as unknown as AnomalyModel;
}

describe('ruling out a faint direction', () => {
  it('a direction of 1% or more never slips under the edge of a scan that claims to rule it out', () => {
    let claims = 0;
    for (const quality of [1, 0.8, 0.6, 0.5])
      for (const faint of [0.01, 0.015, 0.02])
        for (let s = 0; s < 60; s++) {
          const embedding = randomOrthonormalColumns(8, 5, forkRng('rule-out', String(s)));
          const r = runSpatialAnalyzer(cloud([1, 0.9, 0.8, 0.7, faint], s), embedding, quality, 10, new Rng(1000 + s));
          if (!r.rulesOut || r.atEdge) continue;
          claims++;
          expect(r.dimension, `quality ${quality}, faint ${faint}, seed ${s}`).toBe(5);
        }
    expect(claims).toBeGreaterThan(0); // the strongest faint directions are counted outright
  });

  it('a scan too noisy to rule anything out does not claim to', () => {
    const r = runSpatialAnalyzer(cloud([1, 0.9, 0.8, 0.7], 1), randomOrthonormalColumns(8, 4, forkRng('rule-out', 'noisy')), 0.3, 10, new Rng(1));
    expect(r.fullSensitivity).toBe(false);
    expect(r.rulesOut).toBe(false);
  });
});

const sandbox = JSON.parse(readFileSync('lab/scenarios/sandbox.json', 'utf8')) as Scenario;

/** One sandbox body alone with a Witness Frame: an-3 is the 16-cell, an-8 the faint torus. */
function quickScan(id: string): World {
  const a = sandbox.anomalies.find((x) => x.id === id)!;
  const w = new World(scenarioSector({ ...sandbox, anomalies: [{ ...a, pos: [0, 0, 0] }], units: [{ id: 'wf-1', kind: 'witness_frame', pos: [0, 0, 150] }] }));
  w.step();
  w.submit({ type: 'scan', unitId: 'wf-1', anomalyId: a.id, depth: 'quick' });
  w.step();
  for (let i = 0; i < 1200 && w.unit('wf-1')!.order; i++) w.step();
  return w;
}

describe('quick scans in the world', () => {
  it("settle a rigid shape's count", () => {
    const w = quickScan('an-3');
    expect(w.anomalies[0].evidence.dimension).toMatchObject({ value: 4, grade: 'good', reasons: [] });
    expect(w.events.some((e) => /nothing fainter stood out/.test(e.text))).toBe(true);
  });

  it('say so when something faint sits at the edge of hearing, and send you for a deep scan', () => {
    const w = quickScan('an-8');
    const slot = w.anomalies[0].evidence.dimension!;
    expect(slot.grade).toBe('weak');
    expect(slot.reasons.join(' ')).toMatch(/edge of hearing.*deep scan/);
  });
});
