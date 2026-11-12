// Telling what a flow does from its hidden truth (src/sim/flowJudge.ts): the check at spawn keeps a
// drawn flow only when every instrument reads it cleanly, at every moment it could be watched.

import { describe, expect, it } from 'vitest';
import { TRIAD_BASES } from '../src/content/recipes';
import { createModel } from '../src/sim/anomalies/create';
import { flowProblem, judgeFlow } from '../src/sim/flowJudge';
import { labTruth } from '../src/sim/labTruth';
import { scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';

const model = (generator: string, params: Record<string, number>, radius = 30) =>
  createModel({ id: 'an-j', generator: generator as 'ringFlow', params, pos: [0, 0, 0], radius });

describe('judging a flow', () => {
  it('the ring of 5 is chaos at every moment, and kept', () => {
    const j = judgeFlow(model('ringFlow', { N: 5, F: 8.5 }, 34));
    expect(j.regime).toBe('chaotic');
    expect(j.lambdas.every((l) => l > 0.25)).toBe(true);
    expect(flowProblem(j, 'chaotic')).toBeNull();
  });

  it('the loop closes within the watch, calm at every moment', () => {
    const j = judgeFlow(model('phaseFlow', { paths: 1, period: 40 }));
    expect(j).toMatchObject({ regime: 'calm', closesInWatch: true, slowLoop: false });
    expect(flowProblem(j, 'calm')).toBeNull();
  });

  it('a loop slower than the watch is told from one that never closes, and refused', () => {
    const j = judgeFlow(model('phaseFlow', { paths: 1, period: 80 }));
    expect(j).toMatchObject({ regime: 'calm', closesInWatch: false, slowLoop: true });
    expect(flowProblem(j, 'calm')).toMatch(/slower than the watch/);
  });

  it('the torus never nearly closes', () => {
    const j = judgeFlow(model('phaseFlow', { paths: 2, w1: 0.21, w2: 0.34, faint: 0 }));
    expect(j).toMatchObject({ regime: 'calm', closesInWatch: false, slowLoop: false, nearLine: 0 });
    expect(flowProblem(j, 'calm')).toBeNull();
  });

  it('a ring driven weakly is at rest, judged at a glance', () => {
    const j = judgeFlow(model('ringFlow', { N: 5, F: 0.5 }, 34), 'chaotic');
    expect(j).toMatchObject({ regime: 'rest', lookedAhead: false });
    expect(flowProblem(j, 'chaotic')).toMatch(/at rest/);
  });

  it('a flow plainly not what is wanted is not watched ahead', () => {
    const j = judgeFlow(model('phaseFlow', { paths: 1, period: 40 }), 'chaotic');
    expect(j.lookedAhead).toBe(false);
    expect(flowProblem(j, 'chaotic')).toMatch(/is calm/);
  });
});

describe('the triad flows’ base settings (each entry’s fallback, from npm run rulemap -- triad)', () => {
  it.each(Object.entries(TRIAD_BASES))('%s: kept as chaos, and perfect readings confirm a chaotic attractor in all its parts', (_, params) => {
    const j = judgeFlow(model('triadFlow', params, 32), 'chaotic');
    expect(flowProblem(j, 'chaotic')).toBeNull();
    const w = new World(scenarioSector({ name: 'base', laws: { G: 1, massScale: 0.15, c: null }, units: [], anomalies: [{ id: 'an-j', generator: 'triadFlow', params, radius: 32, pos: [0, 0, 0] }] }));
    w.step();
    const t = labTruth(w, 'an-j')!;
    expect(t.discovery).toMatchObject({ tier: 'confirmed', ruleId: 'chaotic-flow', kind: `flow/chaotic/${params.dims}D` });
  });
});
