// The parallax pair's survey (projectionScan): the warmer/colder search on its own, then whole
// surveys in a world. It decides from clarity readings alone, and grades as a capture always has.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Scenario } from '../src/shared/lab';
import type { ProjectionObservation, ViewAngles } from '../src/shared/protocol';
import { SURVEY, nextView, noteClarity, startSurvey } from '../src/sim/instruments/survey';
import { WATCH_SECONDS } from '../src/sim/instruments/projection';
import { scenarioSector } from '../src/sim/scenario';
import { buildSnapshot } from '../src/sim/visibility';
import { World } from '../src/sim/world';

const START: ViewAngles = { azimuth: 1, elevation: 0.2, roll: 0.5 };

describe('the search, warmer or colder', () => {
  it('first tries a roll step from where it started', () => {
    const s = startSurvey('deep', START);
    noteClarity(s, START, 0.4);
    expect(nextView(s, START)).toEqual({ ...START, roll: 0.5 + SURVEY.step });
    expect(s.views).toBe(2);
  });

  it('keeps going the way that got warmer', () => {
    const s = startSurvey('deep', START);
    noteClarity(s, START, 0.4);
    const v2 = nextView(s, START);
    noteClarity(s, v2, 0.6);
    expect(nextView(s, v2)).toEqual({ ...v2, roll: 0.5 + 2 * SURVEY.step });
  });

  it('tries every neighbour of a warm view, never straight back, then takes smaller steps, then jumps', () => {
    const s = startSurvey('deep', START);
    noteClarity(s, START, 0.6);
    let v = nextView(s, START);
    const seen: ViewAngles[] = [];
    for (let i = 0; i < 30 && s.step === SURVEY.step; i++) {
      seen.push(v);
      noteClarity(s, v, 0.1); // always colder
      v = nextView(s, v);
    }
    expect(seen).toHaveLength(6); // the six neighbours at the first step
    expect(s.step).toBe(SURVEY.step / 2);
    for (let i = 0; i < 30 && s.move !== 'jump'; i++) {
      noteClarity(s, v, 0.1);
      v = nextView(s, v);
    }
    expect(s.move).toBe('jump');
    expect(v.azimuth).toBeCloseTo(START.azimuth + (2 * Math.PI) / 3, 3);
  });

  it('the same readings always give the same views', () => {
    const run = () => {
      const s = startSurvey('deep', START);
      const views: ViewAngles[] = [];
      let v = START;
      for (const c of [0.3, 0.5, 0.2, 0.7, 0.1, 0.1, 0.65]) {
        noteClarity(s, v, c);
        v = nextView(s, v);
        views.push(v);
      }
      return views;
    };
    expect(run()).toEqual(run());
  });
});

// ---------------------------------------------------------------- whole surveys

const sandbox = JSON.parse(readFileSync('lab/scenarios/sandbox.json', 'utf8')) as Scenario;

/** One sandbox object at the centre and two scouts 150 out, as tests/probe measurements did. */
function world(generator: string, seed?: string): World {
  const a = sandbox.anomalies.find((x) => x.generator === generator && !x.params.faint)!;
  const w = new World(
    scenarioSector({
      ...sandbox,
      ...(seed ? { seed } : {}),
      anomalies: [{ ...a, pos: [0, 0, 0] }],
      units: [
        { id: 'ps-1', kind: 'parallax_scout', pos: [20, 2, 150] },
        { id: 'ps-2', kind: 'parallax_scout', pos: [-20, 2, 150] },
      ],
    }),
  );
  w.step();
  return w;
}

function survey(w: World, depth: 'quick' | 'deep', seconds = 300): { done: string; obs: ProjectionObservation[] } {
  const id = w.anomalies[0].def.id;
  expect(w.submit({ type: 'projectionScan', unitIds: ['ps-1', 'ps-2'], anomalyId: id, depth })).toEqual({ ok: true });
  const from = w.events.length;
  w.step(); // the order applies on the next tick
  for (let i = 0; i < seconds * 10 && w.unit('ps-1')!.order; i++) w.step();
  const done = w.events.slice(from).find((e) => e.type === 'order_completed')?.text ?? '';
  return { done, obs: w.observations.filter((o): o is ProjectionObservation => o.instrument === 'projection') };
}

describe('a survey in the world', () => {
  it('deep, on a rigid shape: tries views until one is clear, records a good reading, lets the scouts go', () => {
    const w = world('polytope16cell');
    const { done, obs } = survey(w, 'deep');
    expect(done).toMatch(/a clear view in \d+ views?\./);
    expect(w.anomalies[0].evidence.structure?.grade).toBe('good');
    expect(obs).toHaveLength(1);
    expect(w.unit('ps-1')!.order).toBeNull();
    expect(w.unit('ps-2')!.order).toBeNull();
  });

  it('deep, on a path: watches a clear view long enough before capturing it', () => {
    const w = world('torusFlow');
    const { done, obs } = survey(w, 'deep');
    expect(done).toMatch(/a clear view/);
    expect(obs.at(-1)!.watchedSeconds).toBeGreaterThanOrEqual(WATCH_SECONDS);
    expect(w.anomalies[0].evidence.structure?.grade).toBe('good');
  });

  it('quick, on a path: captures at once and says the watch was short', () => {
    const w = world('torusFlow');
    const { done } = survey(w, 'quick');
    expect(done).toMatch(/survey of .* done/);
    const slot = w.anomalies[0].evidence.structure!;
    expect(slot.grade).toBe('weak');
    expect(slot.reasons.join(' ')).toMatch(/watched for only/);
  });

  it('out of views, keeps the clearest it saw, weak and saying why; a second survey starts there', () => {
    // Each sighting is turned its own way; this torus flow (seed miss-1) shows no clear view in four.
    const w = world('torusFlow', 'miss-1');
    const { done, obs } = survey(w, 'quick');
    expect(done).toMatch(/no clear view .* in 4 views; kept the clearest/);
    const an = w.anomalies[0];
    expect(an.evidence.structure?.grade).toBe('weak');
    expect(obs.at(-1)!.view).toEqual(an.surveyBest!.view);
    expect(w.submit({ type: 'projectionScan', unitIds: ['ps-1', 'ps-2'], anomalyId: an.def.id })).toEqual({ ok: true });
    w.step();
    const o = w.unit('ps-1')!.order!;
    expect(o.type === 'pair' && o.view).toEqual(an.surveyBest!.view);
  });

  it('shows where it is to the player, and a hand on the view takes over', () => {
    const w = world('tesseract');
    const id = w.anomalies[0].def.id;
    w.submit({ type: 'projectionScan', unitIds: ['ps-1', 'ps-2'], anomalyId: id, depth: 'deep' });
    for (let i = 0; i < 40; i++) w.step();
    const seen = buildSnapshot(w, 1).units.find((u) => u.id === 'ps-1')!.order!;
    expect(seen.type).toBe('projectionScan');
    expect(seen.survey).toMatchObject({ depth: 'deep', of: SURVEY.deep.views });
    expect(seen.survey!.view).toBeGreaterThanOrEqual(1);
    w.submit({ type: 'positionPair', unitIds: ['ps-1', 'ps-2'], anomalyId: id, view: START });
    w.step();
    const o = w.unit('ps-1')!.order!;
    expect(o.type === 'pair' && o.issuedAs).toBe('positionPair');
    expect(o.type === 'pair' && o.survey).toBeUndefined();
  });
});
