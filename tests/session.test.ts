import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Golden } from '../scripts/goldenGuard';
import { sectorById } from '../src/content/sector01';
import type { Command, Evidence, ServerMessage } from '../src/shared/protocol';
import { RULES_VERSION } from '../src/shared/version';
import { classify } from '../src/sim/classify';
import { CLEAR } from '../src/sim/instruments/projection';
import { replay, runSession, type SessionScript } from '../src/sim/session';
import { buildSnapshot } from '../src/sim/visibility';
import { World } from '../src/sim/world';

const demo = JSON.parse(readFileSync('scripts/demo-session.json', 'utf8')) as SessionScript;
const golden = JSON.parse(readFileSync('tests/golden.json', 'utf8')) as Golden;
const HIDDEN = ['polytope24', 'tesseract', 'periodicOrbit', 'torusFlow', 'lorenz96', 'Lorenz', '24-cell', 'omega1', 'timeScale', '"generator"', '"params"', '"faint"'];

describe('demo session (rushed: quick scans, quick surveys)', () => {
  const run = runSession(demo, undefined, 10);

  it('accepts every command', () => {
    expect(run.rejected).toEqual([]);
  });

  it('quick evidence settles a clean rigid shape; a flow, watched only briefly, stays provisional', () => {
    expect(run.world.discoveries.map((d) => [d.anomalyId, d.ruleId, d.tier])).toEqual([
      ['an-a', 'regular-4-polytope', 'confirmed'],
      ['an-b', 'chaotic-flow', 'provisional'],
    ]);
    const flow = run.world.discoveries[1];
    expect(flow.reveal).toBeUndefined();
    expect(flow.weakReasons.join(' ')).toMatch(/watched for only/);
  });

  it('is deterministic: same script, same honest record', () => {
    const again = runSession(demo);
    expect(again.world.logHash()).toBe(run.world.logHash());
  });

  it('matches the golden record for this rules version (tests/golden.json)', () => {
    const hash = run.world.logHash();
    const recorded = golden.versions[String(RULES_VERSION)];
    expect(recorded, `no golden entry for rules v${RULES_VERSION}: add "${RULES_VERSION}": "${hash}" to tests/golden.json`).toBeDefined();
    expect(hash, `outcomes changed under rules v${RULES_VERSION}: bump RULES_VERSION and add an entry; never edit an old one`).toBe(recorded);
  });

  it('never leaks a hidden spec before a confirmation reveals it', () => {
    const first = run.outbound.findIndex((m) => m.kind === 'discovery' && m.discovery.tier === 'confirmed');
    expect(first).toBeGreaterThan(0);
    const before = JSON.stringify(run.outbound.slice(0, first));
    for (const word of HIDDEN) expect(before).not.toContain(word);
  });
});

// ---------------------------------------------------------------- an agent that only reads the masked view

/** Plays like an AI client: every decision comes from snapshots, never from the hidden world. */
class Agent {
  readonly world: World;
  readonly outbound: ServerMessage[] = [];
  constructor(sectorId: string) {
    this.world = new World(sectorById(sectorId));
  }
  order(command: Command): void {
    const r = this.world.submit(command);
    if (!r.ok) throw new Error(`${command.type}: ${r.error}`);
  }
  run(ticks: number): void {
    for (let i = 0; i < ticks; i++) {
      this.world.step();
      this.outbound.push(...this.world.drainOutbox());
    }
  }
  view() {
    return buildSnapshot(this.world, 1);
  }
  anomaly(id: string) {
    return this.view().anomalies.find((a) => a.id === id)!;
  }
  /** Swing the pair through candidate views, reading only the reported clarity, until one reads clear. */
  findCleanView(id: string): void {
    const candidates = [0.3, 1.1, 1.9, 2.7, 3.5, 4.3, 5.1, 5.9].flatMap((az) =>
      [-0.9, -0.3, 0.4, 1.0].flatMap((el) => [az * 0.7, az * 0.7 + 1.6].map((roll) => ({ azimuth: az, elevation: el, roll }))),
    );
    for (const view of candidates) {
      this.order({ type: 'positionPair', unitIds: ['ps-1', 'ps-2'], anomalyId: id, view });
      this.run(1); // the new view takes over on the next tick
      for (let t = 0; t < 400 && this.anomaly(id).pair?.phase !== 'live'; t += 10) this.run(10);
      if ((this.anomaly(id).pair?.clarity ?? 0) >= CLEAR) return;
    }
    throw new Error('no clean view found');
  }
  /** Run until any live discovery update for the anomaly arrives (or time runs out). */
  until(pred: () => boolean, maxTicks: number): void {
    for (let t = 0; t < maxTicks && !pred(); t += 10) this.run(10);
  }
  discovery(id: string) {
    return this.world.discoveries.find((d) => d.anomalyId === id);
  }
}

function rushed(agent: Agent, id: string): void {
  agent.run(5);
  agent.order({ type: 'scan', unitId: 'wf-1', anomalyId: id });
  agent.order({ type: 'projectionScan', unitIds: ['ps-1', 'ps-2'], anomalyId: id });
  agent.order({ type: 'probe', unitId: 'fp-1', anomalyId: id });
  agent.until(() => !!agent.discovery(id), 1500);
}

/** Deep scans until the count is sure: a direction at the edge of hearing says "scan again, as it moves". */
function deepScan(agent: Agent, id: string): void {
  for (let i = 0; i < 3; i++) {
    agent.order({ type: 'scan', unitId: 'wf-1', anomalyId: id, depth: 'deep' });
    agent.run(1);
    agent.until(() => !agent.world.unit('wf-1')!.order, 900);
    if (agent.world.anomaly(id)!.evidence.dimension?.grade === 'good') return;
  }
}

function careful(agent: Agent, id: string, kind: 'discrete' | 'continuous'): void {
  agent.order({ type: 'probe', unitId: 'fp-1', anomalyId: id });
  deepScan(agent, id);
  agent.findCleanView(id);
  // Watch a continuous object for longer than any loop could take, then capture on a clear moment.
  // A view that crowds as the path fills in is swapped for a cleaner one, watched again.
  const clear = () => (agent.anomaly(id).pair?.clarity ?? 0) >= CLEAR;
  for (let i = 0; kind === 'continuous' && i < 3; i++) {
    agent.run(560);
    agent.until(clear, 600);
    if (clear()) break;
    agent.findCleanView(id);
  }
  agent.order({ type: 'capture', anomalyId: id });
  agent.until(() => agent.discovery(id)?.tier === 'confirmed', 1500);
}

describe('look-alikes: rushed evidence can mislead, careful evidence confirms', () => {
  it('a briefly watched loop passes for a flow that never repeats — until watched longer', () => {
    const a = new Agent('fixture-02');
    rushed(a, 'an-o');
    const first = a.discovery('an-o')!;
    expect(first.tier).toBe('provisional');
    expect(first.ruleId).toBe('quasi-periodic-flow'); // wrong, and honestly marked provisional
    expect(first.weakReasons.join(' ')).toMatch(/watched for only/);
    careful(a, 'an-o', 'continuous');
    const final = a.discovery('an-o')!;
    expect(final.tier).toBe('confirmed');
    expect(final.ruleId).toBe('periodic-orbit');
    expect(final.revisedFrom).toBe('a calm flow that never repeats');
    expect(final.reveal?.generator).toBe('periodicOrbit');
  });

  it('a quick scan misses the faint sixth direction; a deep scan confirms six', () => {
    const a = new Agent('fixture-02');
    rushed(a, 'an-f');
    expect(a.world.anomaly('an-f')!.evidence.dimension).toMatchObject({ value: 5, grade: 'weak' });
    careful(a, 'an-f', 'continuous');
    const d = a.discovery('an-f')!;
    expect(d.tier).toBe('confirmed');
    expect(d.name).toBe('six-dimensional quasi-periodic flow');
  });

  it('a clean view of the tesseract confirms it; nothing is revealed before that', () => {
    const a = new Agent('fixture-02');
    a.run(5);
    careful(a, 'an-t', 'discrete');
    const d = a.discovery('an-t')!;
    expect(d.tier).toBe('confirmed');
    expect(d.name).toBe('tesseract');
    const firstReveal = a.outbound.findIndex((m) => m.kind === 'discovery' && m.discovery.tier === 'confirmed');
    const before = JSON.stringify(a.outbound.slice(0, firstReveal));
    for (const word of HIDDEN) expect(before).not.toContain(word);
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
  const good = { grade: 'good' as const, reasons: [] as string[] };
  const weak = (why: string) => ({ grade: 'weak' as const, reasons: [why] });
  const dim = (value: number) => ({ value, confidence: 0.9, observationId: 'o1', ...good });
  const rigidCalm = { regime: 'neutral' as const, lambda: 0, rigid: true, rigidity: 0, confidence: 0.9, observationId: 'o3', ...good };
  const shape = (V: number, E: number, g: { grade: 'good' | 'weak'; reasons: string[] } = good): Evidence['structure'] => ({
    reading: { kind: 'discrete', vertexCount: V, edgeCount: E, edgeCV: 0.01, regular: true },
    confidence: 0.9,
    observationId: 'o2',
    ...g,
  });

  it('needs all three kinds of evidence', () => {
    expect(classify({ dimension: dim(4) })).toEqual({ status: 'incomplete', have: 1 });
  });

  it('flags evidence that fits no rule', () => {
    const r = classify({
      dimension: dim(4),
      structure: shape(16, 32),
      dynamics: { regime: 'chaotic', lambda: 0.6, rigid: false, rigidity: 0.4, confidence: 0.9, observationId: 'o3', ...good },
    });
    expect(r.status).toBe('inconsistent');
  });

  it('confirms a regular polytope from clean counts and gives its real name', () => {
    expect(classify({ dimension: dim(4), structure: shape(16, 32), dynamics: rigidCalm })).toMatchObject({
      status: 'classified',
      tier: 'confirmed',
      name: 'tesseract',
    });
  });

  it('weak evidence keeps it provisional and in plain words', () => {
    const r = classify({ dimension: dim(4), structure: shape(16, 32, weak('parts nearly overlap')), dynamics: rigidCalm });
    expect(r).toMatchObject({ status: 'classified', tier: 'provisional', name: 'a rigid 16-point shape' });
  });

  it('counts that fit no regular solid can never be confirmed, even from good slots', () => {
    const r = classify({ dimension: dim(4), structure: shape(8, 12), dynamics: rigidCalm });
    expect(r).toMatchObject({ status: 'classified', tier: 'provisional' });
    if (r.status === 'classified') expect(r.weakReasons.join(' ')).toMatch(/fit no regular shape/);
  });
});
