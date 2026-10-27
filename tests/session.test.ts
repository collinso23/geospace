import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { classify } from '../src/sim/classify';
import { replay, runSession, type SessionScript } from '../src/sim/session';
import { buildSnapshot } from '../src/sim/visibility';

const demo = JSON.parse(readFileSync('scripts/demo-session.json', 'utf8')) as SessionScript;

describe('demo session', () => {
  const run = runSession(demo, undefined, 10);

  it('accepts every command', () => {
    expect(run.rejected).toEqual([]);
  });

  it('classifies both anomalies by rule', () => {
    expect(run.world.discoveries.map((d) => [d.anomalyId, d.ruleId, d.name])).toEqual([
      ['an-a', 'regular-4-polytope', '24-cell'],
      ['an-b', 'chaotic-attractor', 'five-dimensional chaotic attractor'],
    ]);
  });

  it('is deterministic: same script, same honest record', () => {
    const again = runSession(demo);
    expect(again.world.logHash()).toBe(run.world.logHash());
    expect(run.world.logHash()).toMatchSnapshot();
  });

  it('never leaks a hidden spec before classification', () => {
    const hidden = ['polytope24', 'lorenz96', 'Lorenz', '24-cell', 'omega1', 'timeScale', '"generator"', '"params"'];
    const firstDiscovery = run.outbound.findIndex((m) => m.kind === 'discovery');
    expect(firstDiscovery).toBeGreaterThan(0);
    const before = JSON.stringify(run.outbound.slice(0, firstDiscovery));
    for (const word of hidden) expect(before).not.toContain(word);
    // Anomaly β stays masked until its own classification, even after α is revealed.
    const secondDiscovery = run.outbound.findIndex((m, i) => i > firstDiscovery && m.kind === 'discovery');
    const between = JSON.stringify(run.outbound.slice(firstDiscovery + 1, secondDiscovery));
    for (const word of ['lorenz96', 'Lorenz', '"F"']) expect(between).not.toContain(word);
  });

  it('reveals the generator in the discovery', () => {
    const d = run.world.discoveries.find((x) => x.anomalyId === 'an-b')!;
    expect(d.reveal).toMatchObject({ generator: 'lorenz96', dimension: 5, params: { N: 5, F: 8 } });
  });
});

describe('shadow puzzle orders', () => {
  const approach = { tick: 0, command: { type: 'move' as const, unitIds: ['wf-1', 'ps-1', 'ps-2', 'fp-1'], target: [300, 25, -180] as [number, number, number] } };

  it('capture is refused until a pair is live, then records the view it was taken from', () => {
    const view = { azimuth: 0.7, elevation: 0.4, roll: 0.9 };
    const run = runSession({
      sectorId: 'fixture-01',
      untilTick: 600,
      commands: [
        approach,
        { tick: 150, command: { type: 'capture', anomalyId: 'an-a' } },
        { tick: 150, command: { type: 'positionPair', unitIds: ['ps-1', 'ps-2'], anomalyId: 'an-a', view } },
        { tick: 550, command: { type: 'capture', anomalyId: 'an-a' } },
      ],
    });
    expect(run.rejected.map((r) => r.error)).toEqual(['no parallax pair is live at that anomaly yet']);
    const obs = run.world.observations.find((o) => o.instrument === 'projection');
    expect(obs).toBeDefined();
    if (obs?.instrument !== 'projection') return;
    expect(obs.view).toEqual(view);
    expect(obs.structure).toMatchObject({ kind: 'discrete', vertexCount: 24 });
    // The pair stays on station after a capture, ready for another view.
    const pair = run.world.pairAt('an-a', true);
    expect(pair?.order.phase).toBe('live');
  });

  it('snapshots carry the live shadow and its clarity while the pair holds a view', () => {
    const run = runSession(
      {
        sectorId: 'fixture-01',
        untilTick: 520,
        commands: [approach, { tick: 150, command: { type: 'positionPair', unitIds: ['ps-1', 'ps-2'], anomalyId: 'an-a', view: { azimuth: 0.7, elevation: 0.4, roll: 0.9 } } }],
      },
      undefined,
      10,
    );
    const last = [...run.outbound].reverse().find((m) => m.kind === 'snapshot');
    if (last?.kind !== 'snapshot') throw new Error('no snapshot');
    const a = last.snapshot.anomalies.find((x) => x.id === 'an-a')!;
    expect(a.pair?.phase).toBe('live');
    expect(a.pair?.clarity).toBeGreaterThan(0);
    expect(a.projection?.live).toBe(true);
  });
});

describe('save and replay', () => {
  it('replaying a save reproduces the world exactly', () => {
    const partial = runSession({ ...demo, untilTick: 1200 });
    const save = partial.world.toSave();
    const restored = replay(JSON.parse(JSON.stringify(save)));
    expect(restored.tick).toBe(1200);
    expect(restored.logHash()).toBe(partial.world.logHash());
    expect(buildSnapshot(restored, 1)).toEqual(buildSnapshot(partial.world, 1));
  });

  it('rejects saves from other rule versions', () => {
    const save = runSession({ ...demo, untilTick: 10 }).world.toSave();
    expect(() => replay({ ...save, rulesVersion: 999 })).toThrow(/rules v999/);
  });
});

describe('classification rules', () => {
  it('needs all three kinds of evidence', () => {
    expect(classify({ dimension: { value: 4, confidence: 0.9, observationId: 'o1' } })).toEqual({ status: 'incomplete', have: 1 });
  });

  it('flags evidence that fits no rule', () => {
    const r = classify({
      dimension: { value: 4, confidence: 0.9, observationId: 'o1' },
      structure: { reading: { kind: 'continuous', periodicityResidual: 0.2, nonRepeating: true }, confidence: 0.9, observationId: 'o2' },
      dynamics: { regime: 'neutral', lambda: 0, rigid: true, rigidity: 0, confidence: 0.9, observationId: 'o3' },
    });
    expect(r.status).toBe('inconsistent');
  });

  it('identifies a regular polytope from vertex and edge counts', () => {
    const r = classify({
      dimension: { value: 4, confidence: 0.9, observationId: 'o1' },
      structure: { reading: { kind: 'discrete', vertexCount: 16, edgeCount: 32, edgeCV: 0.01, regular: true }, confidence: 0.9, observationId: 'o2' },
      dynamics: { regime: 'neutral', lambda: 0, rigid: true, rigidity: 0, confidence: 0.9, observationId: 'o3' },
    });
    expect(r).toMatchObject({ status: 'classified', name: 'tesseract' });
  });
});
