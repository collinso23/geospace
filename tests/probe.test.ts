// The probe (npm run probe): samples come at the asked times, the same spec gives the same
// output, and orders given mid-run are accepted or reported as rejected.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { probe, type ProbeLine } from '../scripts/probeRun';
import { sectorById } from '../src/content/sector01';
import type { SaveFile } from '../src/shared/protocol';
import { RULES_VERSION } from '../src/shared/version';
import type { SessionScript } from '../src/sim/session';

type Sample = Extract<ProbeLine, { bodies: unknown }>;
const samples = (lines: ProbeLine[]) => lines.filter((l): l is Sample => 'bodies' in l);
const summaryOf = (lines: ProbeLine[]) => lines.find((l) => 'summary' in l) as Extract<ProbeLine, { summary: unknown }>;

describe('the probe', () => {
  const spec = { scenario: 'gravity-tractor', seconds: 10, every: 2 };

  it('samples at the start, at each interval and at the end', () => {
    const lines = probe(spec);
    expect(samples(lines).map((s) => s.t)).toEqual([0, 2, 4, 6, 8, 10]);
    const first = samples(lines)[0].bodies;
    expect(first.map((b) => b.id).sort()).toEqual(['an-a', 'anc-1']);
    const anchor = first.find((b) => b.id === 'anc-1')!;
    expect(anchor).toMatchObject({ kind: 'anchor' });
    expect(anchor.engines).toBeGreaterThan(0);
    expect(first.find((b) => b.id === 'an-a')!.mass).toBeGreaterThan(0);
    expect(summaryOf(lines)).toMatchObject({ seconds: 10, ticks: 100, rejected: 0 });
  });

  it('gives the same output for the same spec', () => {
    expect(JSON.stringify(probe(spec))).toBe(JSON.stringify(probe(spec)));
  });

  it('keeps to the bodies asked for', () => {
    const lines = probe({ ...spec, only: ['anc-1'] });
    expect(samples(lines).every((s) => s.bodies.length === 1 && s.bodies[0].id === 'anc-1')).toBe(true);
    expect(Object.keys(summaryOf(lines).summary)).toEqual(['anc-1']);
  });

  it('gives orders at their seconds, and reports the ones refused', () => {
    const lines = probe({
      ...spec,
      orders: [
        { at: 4, command: { type: 'move', unitIds: ['anc-1'], target: [0, 0, -300] } },
        { at: 5, command: { type: 'move', unitIds: ['no-such-ship'], target: [0, 0, 0] } },
      ],
    });
    const at = (t: number) => samples(lines).find((s) => s.t === t)!.bodies.find((b) => b.id === 'anc-1')!;
    expect(at(2).order).toMatch(/^stabilize/);
    expect(at(6).order).toBe('move');
    const refused = lines.filter((l) => 'rejected' in l && typeof l.rejected === 'string');
    expect(refused).toHaveLength(1);
    expect(refused[0]).toMatchObject({ tick: 51 });
    expect(summaryOf(lines).rejected).toBe(1);
  });

  it('starts a scenario after its first tick, so an order at 0 s finds its target', () => {
    const lines = probe({ scenario: 'sandbox', seconds: 2, every: 1, only: ['ps-1'], orders: [{ at: 0, command: { type: 'positionPair', unitIds: ['ps-1', 'ps-2'], anomalyId: 'an-1', view: { azimuth: 0, elevation: 0, roll: 0 } } }] });
    expect(summaryOf(lines).rejected).toBe(0);
    expect(samples(lines)[0].tick).toBe(1);
    expect(samples(lines).at(-1)!.bodies[0].order).toMatch(/^positionPair/);
  });

  it('starts from a real sector, or carries on from a save', () => {
    expect(samples(probe({ sector: 'fixture-01', seconds: 1, every: 1 })).map((s) => s.tick)).toEqual([0, 10]);
    const demo = JSON.parse(readFileSync('scripts/demo-session.json', 'utf8')) as SessionScript;
    const save: SaveFile = {
      format: 'geometrica-save',
      rulesVersion: RULES_VERSION,
      sectorId: 'fixture-01',
      seed: sectorById('fixture-01').seed,
      tick: 200,
      commandLog: demo.commands.filter((c) => c.tick < 200),
    };
    const lines = samples(probe({ save, seconds: 2, every: 1 }));
    expect(lines.map((s) => [s.t, s.tick])).toEqual([[0, 200], [1, 210], [2, 220]]);
  });
});
