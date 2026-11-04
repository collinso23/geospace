import { describe, expect, it } from 'vitest';
import { CATALOG_P2 } from '../src/content/catalog';
import type { ProjectionObservation } from '../src/shared/protocol';
import { TICK_DT } from '../src/shared/version';
import { sectorById } from '../src/content/sector01';
import { createModel } from '../src/sim/anomalies/create';
import { Polytope24 } from '../src/sim/anomalies/polytope24';
import { CLEAR, castShadow, periodicityResidual, readShadow, seenShadow, viewBasis } from '../src/sim/instruments/projection';
import { identity } from '../src/sim/math/linalg';
import { Rng, forkRng } from '../src/sim/rng';
import { FIELD_GUIDE_LAYOUT, unlockNotes, type GuideContext } from '../src/sim/fieldGuide';
import { runSession } from '../src/sim/session';
import { buildSnapshot } from '../src/sim/visibility';
import { World } from '../src/sim/world';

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

describe('only what can be seen leaves the sim', () => {
  it('stacked corners arrive as one point, with their edges re-pointed', () => {
    // The unmixed view of the 24-cell: its 12 corners with w = ±1 stack onto 6.
    const m = new Polytope24(0.31, 0.17);
    const shadow = castShadow(m, viewBasis(4, { azimuth: 0, elevation: 0, roll: 0 }));
    const r = readShadow(m, shadow, 1, new Rng(1));
    const seen = seenShadow(shadow, r.clusters);
    expect(seen.points.length / 3).toBe(18);
    expect(r.reading).toMatchObject({ kind: 'discrete', vertexCount: 18 });
    expect(seen.edges!.length / 2).toBe(r.reading.kind === 'discrete' ? r.reading.edgeCount : -1);
    expect(seen.stacked).toHaveLength(6);
    const e = seen.edges!;
    for (let k = 0; k < e.length; k += 2) {
      expect(e[k]).not.toBe(e[k + 1]);
      expect(Math.max(e[k], e[k + 1])).toBeLessThan(18);
    }
  });

  it('the live shadow and its capture list only the points the view shows', () => {
    // A 24-cell held still and turned to its plain pose (each sighting is turned its own way), so the
    // unmixed view stacks its corners whenever the pair gets there.
    const fixture = sectorById('fixture-01');
    const still = { ...fixture, anomalies: fixture.anomalies.map((a) => (a.id === 'an-a' ? { ...a, params: { omega1: 0, omega2: 0 } } : a)) };
    const w = new World(still);
    w.anomaly('an-a')!.frame = identity(4);
    w.submit({ type: 'move', unitIds: ['wf-1', 'ps-1', 'ps-2', 'fp-1'], target: [300, 25, -180] });
    for (let i = 0; i < 150; i++) w.step();
    const at = () => buildSnapshot(w, 1).anomalies.find((a) => a.id === 'an-a')!;
    let captured = false;
    for (const view of [{ azimuth: 0.7, elevation: 0.4, roll: 0.9 }, { azimuth: 0, elevation: 0, roll: 0 }, { azimuth: 2.1, elevation: -0.6, roll: 0.3 }]) {
      w.submit({ type: 'positionPair', unitIds: ['ps-1', 'ps-2'], anomalyId: 'an-a', view });
      w.step();
      for (let t = 0; t < 400 && at().pair?.phase !== 'live'; t++) w.step();
      const a = at();
      const p = a.projection!;
      expect(p.kind).toBe('discrete');
      expect(p.points.length / 3).toBe(a.pair!.apparentPoints);
      expect((p.stacked ?? []).every((i) => i < p.points.length / 3)).toBe(true);
      if (!captured && (p.stacked?.length ?? 0) > 0) {
        captured = true;
        w.drainOutbox();
        w.submit({ type: 'capture', anomalyId: 'an-a' });
        w.step();
        const obs = w.observations[w.observations.length - 1];
        expect(obs.instrument).toBe('projection');
        if (obs.instrument !== 'projection' || obs.structure.kind !== 'discrete') throw new Error('expected a rigid capture');
        expect(obs.points.length / 3).toBe(obs.structure.vertexCount);
        expect((obs.edges?.length ?? 0) / 2).toBe(obs.structure.edgeCount);
        expect(obs.stackedSpots).toBeGreaterThan(0);
        const text = JSON.stringify(at().evidence.structure?.reasons ?? []) + JSON.stringify(w.drainOutbox());
        expect(text).toMatch(/some points overlap/);
        expect(text).not.toMatch(/\d+ points overlap/);
      }
    }
    expect(captured).toBe(true); // the unmixed view stacks the corners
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
    faded: [],
    pulledOff: [],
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
