import { describe, expect, it } from 'vitest';
import { CATALOG_P2 } from '../src/content/catalog';
import type { ProjectionObservation } from '../src/shared/protocol';
import { TICK_DT } from '../src/shared/version';
import { createModel } from '../src/sim/anomalies/create';
import { CLEAR, castShadow, periodicityResidual, readShadow, viewBasis } from '../src/sim/instruments/projection';
import { forkRng } from '../src/sim/rng';
import { FIELD_GUIDE_LAYOUT, unlockNotes, type GuideContext } from '../src/sim/fieldGuide';
import { runSession } from '../src/sim/session';
import { buildSnapshot } from '../src/sim/visibility';

/** Random views of one catalogue object at several moments, read with the game's own instrument. */
function survey(index: number, moments = 8, views = 20) {
  const c = CATALOG_P2[index];
  const model = createModel({ id: 'x', generator: c.generator, params: c.params, pos: [0, 0, 0], radius: c.radius });
  const rng = forkRng('puzzle-test', String(index));
  let clear = 0, total = 0, crowded = 0, misled = 0, goodWrong = 0;
  for (let m = 0; m < moments; m++) {
    for (let t = 0; t < 37; t++) model.advance(TICK_DT);
    const s = model.structure();
    const truth = s.kind === 'continuous' ? periodicityResidual(s.trail, 2 * model.scale) > 0.05 : undefined;
    for (let v = 0; v < views; v++) {
      const view = { azimuth: (rng.next() * 2 - 1) * Math.PI, elevation: (rng.next() * 2 - 1) * 1.4, roll: rng.next() * 2 * Math.PI };
      const r = readShadow(model, castShadow(model, viewBasis(model.n, view)), 1, rng);
      total++;
      const isClear = r.clarity >= CLEAR && r.merged.length === 0;
      if (isClear) clear++;
      if (r.reading.kind !== 'continuous') continue;
      const wrong = r.reading.nonRepeating !== truth;
      if (!isClear) {
        crowded++;
        if (wrong) misled++;
      } else if (wrong) goodWrong++;
    }
  }
  return { clear: clear / total, misled: crowded ? misled / crowded : 0, goodWrong };
}

const FLOWS = CATALOG_P2.map((c, i) => [c, i] as const).filter(([c]) => ['lorenz96', 'torusFlow', 'periodicOrbit'].includes(c.generator));
const label = (i: number) => `${CATALOG_P2[i].generator}${CATALOG_P2[i].params.N ? ` N=${CATALOG_P2[i].params.N}` : ''}${CATALOG_P2[i].params.faint ? ' faint' : ''}`;

describe('the shadow puzzle', () => {
  it.each(FLOWS.map(([, i]) => [label(i), i]))('a clear view never reads a path wrong: %s', (_, i) => {
    expect(survey(i as number).goodWrong).toBe(0);
  });

  it('a crowded view can make a calm flow seem to close', () => {
    for (const [c, i] of FLOWS) if (c.generator === 'torusFlow') expect(survey(i).misled).toBeGreaterThan(0.15);
  });

  it.each(CATALOG_P2.map((_, i) => [label(i), i]))('about one random view in three is clear: %s', (_, i) => {
    const { clear } = survey(i as number);
    expect(clear).toBeGreaterThan(0.18);
    expect(clear).toBeLessThan(0.55);
  });
});

describe('clarity history', () => {
  it('samples twice a second while the pair works, marking each new view', () => {
    const approach = { tick: 0, command: { type: 'move' as const, unitIds: ['wf-1', 'ps-1', 'ps-2', 'fp-1'], target: [300, 25, -180] as [number, number, number] } };
    const pair = (tick: number, azimuth: number) => ({
      tick,
      command: { type: 'positionPair' as const, unitIds: ['ps-1', 'ps-2'] as [string, string], anomalyId: 'an-a', view: { azimuth, elevation: 0.4, roll: 0.9 } },
    });
    const run = runSession({ sectorId: 'fixture-01', untilTick: 700, commands: [approach, pair(150, 0.7), pair(520, 1.9)] });
    const history = buildSnapshot(run.world, 1).anomalies.find((a) => a.id === 'an-a')!.pair!.history!;
    expect(history.length).toBeGreaterThan(20);
    expect(history.every((s) => s.tick % 5 === 0 && s.tick >= 700 - 300 && s.clarity >= 0 && s.clarity <= 1)).toBe(true);
    expect(new Set(history.map((s) => s.view)).size).toBe(2); // the move to a new view shows as a cut
    const json = JSON.stringify(history);
    expect(json).not.toMatch(/polytope|identity/);
  });
});

describe('field guide: folded paths', () => {
  const obs = (id: string, tick: number, nonRepeating: boolean, clarity: number, watchedSeconds: number) =>
    ({ id, tick, anomalyId: 'an-q', instrument: 'projection', clarity, watchedSeconds, structure: { kind: 'continuous', periodicityResidual: 0, nonRepeating } }) as unknown as ProjectionObservation;
  const context = (observations: ProjectionObservation[]): GuideContext => ({
    observations,
    discoveries: [],
    links: [],
    entryOf: () => 'entry-1',
    members: () => ['an-q'],
    designation: () => 'Anomaly κ',
    contradictions: () => [],
    unlockedAt: () => undefined,
  });

  it('a crowded "return" later shown false teaches folded paths, not slow returns', () => {
    const notes = unlockNotes(context([obs('obs-1', 10, false, 0.4, 60), obs('obs-2', 20, true, 0.9, 60)]), 30, (id) => id === 'shadow-1');
    expect(notes.map((n) => n.id)).toEqual(['shadow-4']);
    expect(notes[0].cites).toEqual(['obs-1', 'obs-2']);
    expect(notes[0].text).not.toMatch(/\d+(\.\d+)?\s*(%|s\b|seconds)/); // never a threshold
  });

  it('slow returns needs a short watch first and a long, clear one after', () => {
    const has = (id: string) => id === 'shadow-1';
    expect(unlockNotes(context([obs('obs-1', 10, true, 0.9, 20), obs('obs-2', 20, false, 0.5, 60)]), 30, has)).toEqual([]);
    expect(unlockNotes(context([obs('obs-1', 10, true, 0.9, 20), obs('obs-2', 20, false, 0.9, 60)]), 30, has).map((n) => n.id)).toEqual(['shadow-3']);
    expect(FIELD_GUIDE_LAYOUT.pages.find((p) => p.id === 'shadow')?.notes).toBe(4);
  });
});
