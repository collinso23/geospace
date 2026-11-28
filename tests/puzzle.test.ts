import { describe, expect, it } from 'vitest';
import { CLOUDS, SECTOR_01_RECIPE, TRIADS } from '../src/content/recipes';
import { settingOf } from '../src/sim/recipe';
import type { ProjectionObservation } from '../src/shared/protocol';
import { TICK_DT } from '../src/shared/version';
import { createModel } from '../src/sim/anomalies/create';
import { Polytope24 } from '../src/sim/anomalies/polytope24';
import { CLEAR, NOISE_BOUND, REPEAT_LINE, castShadow, periodicityResidual, readShadow, seenShadow, viewBasis } from '../src/sim/instruments/projection';
import type { AnomalyModel } from '../src/sim/anomalies/spec';
import { Rng, forkRng } from '../src/sim/rng';
import { FIELD_GUIDE_LAYOUT, unlockNotes, type GuideContext } from '../src/sim/fieldGuide';
import { objectTraits } from '../src/sim/lifecycle';

/** The sector's objects, each as placed by hand (the middle of its ranges). */
const OBJECTS = SECTOR_01_RECIPE.map((e) => ({ ...settingOf(e), label: e.label }));

/** Random views of one of the sector's objects at several moments, read with the game's own instrument. */
function survey(index: number, moments = 8, views = 20) {
  const c = OBJECTS[index];
  return surveyOf(createModel({ id: 'x', generator: c.generator, params: c.params, pos: [0, 0, 0], radius: c.radius }), String(index), moments, views);
}

/** Random views of a model at several moments: how often clear, how often a crowded view misleads, and any good reading that is wrong (a path's return, or a cloud's parts and their size). */
function surveyOf(model: AnomalyModel, seed: string, moments = 8, views = 20, quality = 1) {
  const rng = forkRng('puzzle-test', seed);
  let clear = 0, total = 0, crowded = 0, misled = 0, goodWrong = 0;
  for (let m = 0; m < moments; m++) {
    for (let t = 0; t < 37; t++) model.advance(TICK_DT);
    const s = model.structure();
    const truth = s.kind === 'continuous' ? periodicityResidual(s.trail, 2 * model.scale) > REPEAT_LINE : undefined;
    for (let v = 0; v < views; v++) {
      const view = { azimuth: (rng.next() * 2 - 1) * Math.PI, elevation: (rng.next() * 2 - 1) * 1.4, roll: rng.next() * 2 * Math.PI };
      const r = readShadow(model, castShadow(model, viewBasis(model.n, view)), quality, rng);
      total++;
      const isClear = r.clarity >= CLEAR && r.merged.length === 0;
      if (isClear) clear++;
      if (r.reading.kind === 'discrete') continue;
      const wrong =
        r.reading.kind === 'cloud'
          ? s.kind === 'cloud' && (r.reading.parts !== s.parts || (r.reading.apart && (r.reading.partSize !== s.ratio || r.reading.dimension !== Math.round((Math.log(s.parts) / Math.log(1 / s.ratio)) * 100) / 100)))
          : r.reading.nonRepeating !== truth;
      if (!isClear) {
        crowded++;
        if (wrong) misled++;
      } else if (wrong && !r.closeCall) goodWrong++; // a close call is graded weak: it may read either way
    }
  }
  return { clear: clear / total, misled: crowded ? misled / crowded : 0, goodWrong };
}

const FLOWS = OBJECTS.map((c, i) => [c, i] as const).filter(([c]) => ['ringFlow', 'phaseFlow', 'triadFlow'].includes(c.generator));
const label = (i: number) => OBJECTS[i].label;

describe('the shadow puzzle', () => {
  it.each(FLOWS.map(([, i]) => [label(i), i]))('a good reading never reads a path wrong: %s', (_, i) => {
    expect(survey(i as number).goodWrong).toBe(0);
  });

  it('two rhythms falling into step: near the line their readings are close calls, never good and wrong', () => {
    // The lab's case that misread (2026-11-12): its trail still held its falling into step.
    const m = createModel({ id: 'x', generator: 'coupledRhythms', params: { rhythms: 2, w1: 0.2, w2: 0.3, K: 0.215 }, pos: [0, 0, 0], radius: 30 });
    expect(surveyOf(m, 'rhythms', 20, 30).goodWrong).toBe(0);
  });

  it('the pair’s error is bounded: a loop never reads as never repeating, at any quality down to a half', () => {
    for (const quality of [1, 0.75, 0.5]) {
      const m = createModel({ id: 'x', generator: 'phaseFlow', params: { paths: 1, period: 40 }, pos: [0, 0, 0], radius: 30 });
      const rng = forkRng('puzzle-test', `loop-${quality}`);
      for (let k = 0; k < 400; k++) {
        if (k % 20 === 0) for (let t = 0; t < 37; t++) m.advance(TICK_DT);
        const s = m.structure();
        const truth = s.kind === 'continuous' ? periodicityResidual(s.trail, 2 * m.scale) : 0;
        const view = { azimuth: (rng.next() * 2 - 1) * Math.PI, elevation: (rng.next() * 2 - 1) * 1.4, roll: rng.next() * 2 * Math.PI };
        const r = readShadow(m, castShadow(m, viewBasis(m.n, view)), quality, rng);
        if (r.clarity < CLEAR || r.reading.kind !== 'continuous') continue;
        expect(r.reading.periodicityResidual).toBeLessThanOrEqual(truth + NOISE_BOUND * 0.01 * (2 - quality) + 1e-4);
        expect(r.reading.nonRepeating && !r.closeCall).toBe(false);
      }
    }
  }, 20_000); // about 3 s alone (1,200 shadows read); more while the whole suite runs

  it('a good reading never reads a path wrong, for the triad flows two worlds drew', () => {
    for (const e of [TRIADS.chaos4, TRIADS.chaos5])
      for (const seed of ['puzzle-0', 'puzzle-1']) {
        const t = objectTraits(seed, SECTOR_01_RECIPE.indexOf(e), e);
        const m = createModel({ id: 'x', generator: t.generator, params: t.params, pos: [0, 0, 0], radius: t.size });
        expect(surveyOf(m, `${e.label}-${seed}`).goodWrong, `${e.label} in ${seed}`).toBe(0);
      }
  });

  it('a good reading never miscounts a cloud’s parts nor misreads their size, for the clouds two worlds drew; a crowded one can', () => {
    let misled = 0;
    for (const e of [CLOUDS.cloud4, CLOUDS.cloud5])
      for (const seed of ['puzzle-0', 'puzzle-1']) {
        const t = objectTraits(seed, SECTOR_01_RECIPE.indexOf(e), e);
        const m = createModel({ id: 'x', generator: t.generator, params: t.params, pos: [0, 0, 0], radius: t.size });
        const s = surveyOf(m, `${e.label}-${seed}`);
        expect(s.goodWrong, `${e.label} in ${seed}`).toBe(0);
        misled += s.misled;
      }
    expect(misled).toBeGreaterThan(0);
  });

  it('a crowded view can make a calm flow seem to close', () => {
    for (const [c, i] of FLOWS) if (c.generator === 'phaseFlow' && c.params.paths === 2) expect(survey(i).misled).toBeGreaterThan(0.15);
  });

  it.each(OBJECTS.map((_, i) => [label(i), i]))('about one random view in three is clear: %s', (_, i) => {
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
    edgeBounces: [],
    light: [],
    fed: [],
    changes: [],
    pulledOff: [],
    soundings: [],
    unseen: [],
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
    expect(FIELD_GUIDE_LAYOUT.pages.find((p) => p.id === 'shadow')?.notes).toBe(5);
  });
});
