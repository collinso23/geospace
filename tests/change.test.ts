// Honest stale readings: a change one of your ships sees marks what it touched "before the change",
// dates the discovery and restarts work in progress; a change no ship sees leaves no mark.

import { describe, expect, it } from 'vitest';
import type { AnomalyDef } from '../src/sim/anomalies/spec';
import { classify } from '../src/sim/classify';
import { freshEvidence } from '../src/sim/evidence';
import { labTruth } from '../src/sim/labTruth';
import { better } from '../src/sim/logbook';
import type { Vec3 } from '../src/shared/protocol';
import { World, type SectorDef } from '../src/sim/world';

const ring: AnomalyDef = { id: 'an-a', generator: 'ringFlow', params: { N: 5, F: 8.5 }, pos: [0, 0, 0], radius: 34 };
const sector = (units: SectorDef['units']): SectorDef => ({
  id: 'change', name: 'Change', seed: 'change', radius: 1400, units, anomalies: [ring], landmarks: [], laws: { G: 0, massScale: 0.15, c: Infinity }, lab: true, revealAll: true,
});
const ship = (id: string, kind: SectorDef['units'][number]['kind'], pos: Vec3) => ({ id, kind, name: id, pos });

/** A world whose ring of 5 has every reading perfect instruments would give it, a confirmed discovery and a weighing included. */
function known(units: SectorDef['units']) {
  const w = new World(sector(units));
  w.step();
  const an = w.anomaly('an-a')!;
  const t = labTruth(w, 'an-a')!;
  expect(t.discovery?.tier).toBe('confirmed');
  an.evidence = { ...t.evidence, mass: { value: an.mass, sigma: 1, orbits: 1, confidence: 0.9, observationId: 'obs-m', grade: 'good', reasons: [] } };
  an.discovery = t.discovery!;
  w.discoveries.push(t.discovery!);
  w.drainOutbox();
  return { w, an };
}
const changed = (w: World) => w.events.filter((e) => e.type === 'anomaly_changed');

describe('a change a ship sees', () => {
  it('marks only the readings it touched, dates the discovery, and says so', () => {
    const { w, an } = known([ship('wf-1', 'witness_frame', [0, 0, 200])]);
    w.noteChange(an, ['mass'], 'its motion sped up in a close pass');
    expect(an.evidence.mass?.changedSince).toBe(w.tick);
    expect([an.evidence.dimension?.changedSince, an.evidence.structure?.changedSince, an.evidence.dynamics?.changedSince]).toEqual([undefined, undefined, undefined]);
    expect(an.discovery?.changedSince).toBe(w.tick);
    expect(w.discoveries.find((d) => d.id === an.discovery!.id)?.changedSince).toBe(w.tick);
    expect(w.drainOutbox().some((m) => m.kind === 'discovery' && m.discovery.changedSince === w.tick)).toBe(true);
    expect(changed(w)).toHaveLength(1);
    expect(changed(w)[0].text).toMatch(/changed: its motion sped up in a close pass\. Its weighing from before is marked\./);
    expect(w.log.some((l) => l.type === 'changed')).toBe(true);
  });

  it('a change no ship sees says nothing and marks nothing, though the honest record has it', () => {
    const { w, an } = known([ship('wf-1', 'witness_frame', [0, 0, 1200])]);
    const before = JSON.stringify(an.evidence);
    w.noteChange(an, ['mass', 'structure'], 'its motion sped up in a close pass');
    expect(JSON.stringify(an.evidence)).toBe(before);
    expect(an.discovery?.changedSince).toBeUndefined();
    expect(changed(w)).toHaveLength(0);
    expect(w.log.filter((l) => l.type === 'changed')).toHaveLength(1);
  });

  it('work in progress whose reading it would mix starts again: a weighing, a scan, a probe and a survey', () => {
    const w = new World(sector([
      ship('wf-1', 'witness_frame', [0, 0, 160]),
      ship('ps-1', 'parallax_scout', [100, 0, 100]),
      ship('ps-2', 'parallax_scout', [-100, 0, 100]),
      ship('fp-1', 'flow_probe', [0, 80, 0]),
      ship('gm-1', 'gravimeter', [0, -110, 0]),
    ]));
    w.step();
    for (const cmd of [
      { type: 'scan', unitId: 'wf-1', anomalyId: 'an-a', depth: 'deep' },
      { type: 'projectionScan', unitIds: ['ps-1', 'ps-2'], anomalyId: 'an-a', depth: 'deep' },
      { type: 'probe', unitId: 'fp-1', anomalyId: 'an-a' },
      { type: 'weigh', unitId: 'gm-1', anomalyId: 'an-a' },
    ] as const)
      expect(w.submit(cmd as never).ok).toBe(true);
    const order = (id: string) => w.unit(id)!.order as { phase?: string; survey?: unknown } | null;
    const working = () =>
      order('wf-1')?.phase === 'measuring' && order('fp-1')?.phase === 'measuring' && order('gm-1')?.phase !== 'travel' && order('gm-1') !== null &&
      ['calibrating', 'live'].includes(order('ps-1')?.phase ?? '');
    for (let t = 0; t < 900 && !working(); t++) w.step();
    expect(working()).toBe(true);
    for (let t = 0; t < 5; t++) w.step();
    const survey = order('ps-1')?.survey;
    w.noteChange(w.anomaly('an-a')!, ['dimension', 'structure', 'dynamics', 'mass'], 'it changed');
    const o = (id: string) => order(id) as Record<string, unknown>;
    expect(o('wf-1')).toMatchObject({ phase: 'measuring', ticks: 0 });
    expect(o('fp-1')).toMatchObject({ phase: 'measuring', ticks: 0, series: [], energies: [] });
    expect(o('gm-1')).toMatchObject({ phase: 'travel' });
    expect(o('gm-1').w).toBeUndefined();
    expect(o('ps-1')).toMatchObject({ phase: 'travel' });
    expect(o('ps-1').survey).not.toBe(survey);
    expect(o('ps-1').survey).toBe(o('ps-2').survey);
    expect(changed(w)[0].refs.unitIds?.sort()).toEqual(['fp-1', 'gm-1', 'ps-1', 'ps-2', 'wf-1']);
  });
});

describe('readings from before a change', () => {
  it('any fresh reading replaces a marked one, whatever its confidence; a marked one never replaces a fresh one', () => {
    expect(better({ grade: 'weak', confidence: 0.1 }, { grade: 'good', confidence: 0.9, changedSince: 5 })).toBe(true);
    expect(better({ grade: 'good', confidence: 0.9, changedSince: 5 }, { grade: 'weak', confidence: 0.1 })).toBe(false);
    expect(better({ grade: 'good', confidence: 0.5 }, { grade: 'good', confidence: 0.9 })).toBe(false);
  });

  it('the rules leave them out: a marked shadow leaves the classification without its structure', () => {
    const { w, an } = known([]);
    expect(classify(an.evidence).status).toBe('classified');
    const marked = { ...an.evidence, structure: { ...an.evidence.structure!, changedSince: w.tick } };
    expect(freshEvidence(marked).structure).toBeUndefined();
    expect(freshEvidence(marked).dimension).toBe(an.evidence.dimension);
    expect(classify(freshEvidence(marked)).status).toBe('incomplete');
  });
});
