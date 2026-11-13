// Chart what a rule family makes across its numbers, headless: each set of numbers placed alone in a
// lab world and read by perfect instruments (the lab's hidden truth), with what the game's rules make
// of the readings.
//   npm run rulemap -- ring        a ring of 4 to 8 cells, drive F from 0 to 12
//   npm run rulemap -- rhythms     two and three rhythms, coupling across where they lock
//   npm run rulemap -- mirrors     every finite chain of 3 mirrors, and of 4 off one mirror
//   npm run rulemap -- points      settling points, 3 to 5 dimensions, 4 to 24 points
//   npm run rulemap -- triad       triad flows: 300 drawn with 4 parts and 300 with 5 over the lab's
//                                  reach, each judged as the check at spawn judges it (src/sim/flowJudge.ts)
//   npm run rulemap -- maps        shrinking-map clouds: every base, 3 to 6 dimensions, shrink 0.2 to 0.5,
//                                  four twists, with and without edge midpoints; then 200 drawn in 4D and
//                                  in 5D over the sector's reach, checked as the check at spawn checks them
//                                  (parts apart in 18–55% of 96 views)
//   npm run rulemap -- all
// Writes lab/rulemaps/<family>.json, .csv and .html (a table; open it on the dev server at
// /lab/rulemaps/<family>.html).

import { mkdirSync, writeFileSync } from 'node:fs';
import { CLOUD_REACH, CLOUD_SPIN, TRIADS, TRIAD_DRAW } from '../src/content/recipes';
import type { Scenario } from '../src/shared/lab';
import { TICK_DT } from '../src/shared/version';
import { createModel } from '../src/sim/anomalies/create';
import { mirrorNormals } from '../src/sim/anomalies/mirrors';
import type { AnomalyModel } from '../src/sim/anomalies/spec';
import { flowProblem, judgeFlow } from '../src/sim/flowJudge';
import { CLEAR, REPEAT_LINE, castShadow, periodicityResidual, readShadow, viewBasis, viewClarityOf } from '../src/sim/instruments/projection';
import { covariance, identity, symmetricEigen } from '../src/sim/math/linalg';
import { cloudNumbers, drawNumbers, triadNumbers, type RecipeEntry } from '../src/sim/recipe';
import { forkRng, type Rng } from '../src/sim/rng';
import { spawnProblem } from '../src/sim/spawnCheck';
import { labTruth } from '../src/sim/labTruth';
import { familyOf, ruleDefaults, ruleLabel, ruleProblem, type FamilyId } from '../src/sim/ruleFamilies';
import { scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';

interface Row {
  numbers: Record<string, number>;
  rule: string;
  /** Directions the scan hears. */
  dimension: number | null;
  /** Corners and edges, or a path that repeats or never does. */
  shadow: string;
  /** Chaotic, neutral or can't tell, with λ, and whether its parts keep their distances. */
  motion: string;
  weight: number;
  /** What the game's rules make of the perfect readings. */
  verdict: string;
  tier: 'confirmed' | 'provisional' | 'none';
  /** Columns of a family's own (the triad flows' judgement), after the rest. */
  extra?: Record<string, string | number>;
}

interface RuleMap {
  family: FamilyId;
  label: string;
  rule: string;
  /** Seconds each body ran before it was read (time to settle or lock). */
  settleSeconds: number;
  columns: string[];
  extraColumns?: string[];
  /** What the map found, in a few lines above the table. */
  summary?: string[];
  rows: Row[];
}

/** One set of numbers, alone in a lab world, run a while, then read. */
function read(family: FamilyId, numbers: Record<string, number>, seconds: number): Row {
  const f = familyOf(family)!;
  const s: Scenario = { name: 'rulemap', laws: { G: 0, massScale: 0.15, c: null }, anomalies: [{ id: 'an-m', generator: family, params: numbers, radius: f.radius, pos: [0, 0, 0] }], units: [] };
  const w = new World(scenarioSector(s));
  for (let t = 0; t <= seconds * 10; t++) w.step();
  const t = labTruth(w, 'an-m')!;
  const r = t.evidence.structure?.reading;
  const shadow = !r
    ? '—'
    : r.kind === 'discrete'
      ? `${r.vertexCount} corners · ${r.edgeCount} edges · ${r.lengths.length === 1 ? 'one length' : `${r.lengths.length} lengths`}${r.sameCorners ? ' · corners alike' : ''}`
      : r.kind === 'cloud'
        ? `a cloud of ${r.parts} parts${r.apart ? ` at ${(r.partSize ?? 0).toFixed(2)}, filling ${(r.dimension ?? 0).toFixed(2)} dimensions` : ', some meeting'}`
        : r.nonRepeating
          ? 'a path that never repeats'
          : 'a path that repeats';
  const d = t.evidence.dynamics;
  return {
    numbers,
    rule: ruleLabel(family, numbers),
    dimension: t.evidence.dimension?.value ?? null,
    shadow,
    motion: d ? `${d.regime} · λ ${d.lambda} · ${d.rigid ? 'rigid' : 'flowing'}` : '—',
    weight: Math.round(t.mass * 100) / 100,
    verdict: t.discovery ? t.discovery.title : t.shortfall.join('; '),
    tier: t.discovery ? (t.discovery.tier === 'confirmed' ? 'confirmed' : 'provisional') : 'none',
  };
}

/** Every set of numbers a family's map steps through, and how long each runs before it is read. */
function sweep(family: FamilyId): { sets: Record<string, number>[]; seconds: number; columns: string[] } {
  const base = ruleDefaults(family);
  if (family === 'ringFlow') {
    const sets = [4, 5, 6, 7, 8].flatMap((N) => Array.from({ length: 25 }, (_, i) => ({ ...base, N, F: i * 0.5 })));
    return { sets, seconds: 0, columns: ['N', 'F'] };
  }
  if (family === 'coupledRhythms') {
    const two = Array.from({ length: 21 }, (_, i) => ({ ...base, rhythms: 2, w1: 0.2, w2: 0.3, K: Math.round(i * 0.01 * 1000) / 1000 }));
    const three = Array.from({ length: 21 }, (_, i) => ({ ...base, rhythms: 3, w1: 0.2, w2: 0.24, w3: 0.33, K: Math.round(i * 0.02 * 1000) / 1000 }));
    return { sets: [...two, ...three], seconds: 120, columns: ['rhythms', 'w1', 'w2', 'w3', 'K'] };
  }
  if (family === 'mirrorShape') {
    const sets: Record<string, number>[] = [];
    for (let m1 = 2; m1 <= 6; m1++)
      for (let m2 = 2; m2 <= 6; m2++) {
        if (!mirrorNormals([m1, m2])) continue;
        for (let off = 1; off < 8; off++) sets.push({ ...base, mirrors: 3, m1, m2, off });
      }
    for (let m1 = 2; m1 <= 6; m1++)
      for (let m2 = 2; m2 <= 6; m2++)
        for (let m3 = 2; m3 <= 6; m3++) {
          if (!mirrorNormals([m1, m2, m3])) continue;
          for (const off of [1, 2, 4, 8]) sets.push({ ...base, mirrors: 4, m1, m2, m3, off });
        }
    return { sets: sets.filter((p) => ruleProblem(family, p) === null), seconds: 0, columns: ['mirrors', 'm1', 'm2', 'm3', 'off'] };
  }
  const sets = [3, 4, 5].flatMap((dims) => Array.from({ length: 21 }, (_, i) => ({ ...base, dims, points: 4 + i })));
  return { sets, seconds: 300, columns: ['dims', 'points', 's'] };
}

/** How many triad flows the map draws with each number of parts. */
const TRIAD_DRAWS = Number(process.env.DRAWS ?? 300);

/** Share of random views that are clear (the check at spawn tries 24). */
function clearShare(model: AnomalyModel, rng: Rng, views = 24): number {
  let clear = 0;
  for (let k = 0; k < views; k++) {
    const view = { azimuth: rng.range(-Math.PI, Math.PI), elevation: rng.range(-1.4, 1.4), roll: rng.range(-Math.PI, Math.PI) };
    if (viewClarityOf(model, identity(model.n), view).clarity >= CLEAR) clear++;
  }
  return clear / views;
}

/** Shadows read at 4 moments, 10 random views each, as the clarity survey reads them: clear views, close calls among them, and good readings that are wrong. */
function shadowSurvey(model: AnomalyModel, rng: Rng): { clear: number; close: number; goodWrong: number } {
  const m = model.clone();
  let clear = 0, close = 0, goodWrong = 0;
  for (let k = 0; k < 4; k++) {
    for (let t = 0; t < 600; t++) m.advance(TICK_DT); // a fresh trail each time
    const s = m.structure();
    const truth = s.kind === 'continuous' ? periodicityResidual(s.trail, 2 * model.scale) > REPEAT_LINE : undefined;
    for (let v = 0; v < 10; v++) {
      const view = { azimuth: (rng.next() * 2 - 1) * Math.PI, elevation: (rng.next() * 2 - 1) * 1.4, roll: rng.next() * 2 * Math.PI };
      const r = readShadow(m, castShadow(m, viewBasis(m.n, view)), 1, rng);
      if (!(r.clarity >= CLEAR && r.merged.length === 0) || r.reading.kind !== 'continuous') continue;
      clear++;
      if (r.closeCall) close++;
      else if (r.reading.nonRepeating !== truth) goodWrong++;
    }
  }
  return { clear, close, goodWrong };
}

const pc = (x: number) => `${Math.round(x * 100)}%`;
const median = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)] : NaN);

/**
 * Triad flows have too many numbers to step through: draw them over the lab's reach (TRIAD_DRAW),
 * judge each as the check at spawn does, survey its shadows, and read it with perfect instruments.
 * What each weighs is against the ring of 5 at standard sizes (radius 32 against 34).
 */
function triadMap(): RuleMap {
  const f = familyOf('triadFlow')!;
  const ring = createModel({ id: 'an-m', generator: 'ringFlow', params: { N: 5, F: 8.5 }, pos: [0, 0, 0], radius: 34 });
  let ringEnergy = 0;
  for (let k = 0; k < 60; k++) {
    for (let t = 0; t < 5; t++) ring.advance(TICK_DT);
    ringEnergy += ring.energy() / 60;
  }
  const weightRatio = (energy: number) => (f.radius ** 3 * energy) / (34 ** 3 * ringEnergy);
  const rows: Row[] = [];
  const summary: string[] = [];
  const bases: string[] = [];
  for (const d of [4, 5]) {
    const started = Date.now();
    const rng = forkRng('rulemap-triad', String(d));
    const views = forkRng('rulemap-triad-views', String(d));
    const entry: RecipeEntry = { label: 'drawn', family: 'triadFlow', weight: 1, radius: f.radius, numbers: triadNumbers(d, TRIAD_DRAW) };
    const tally: Record<string, number> = {};
    const kept: { want: 'chaotic' | 'calm'; numbers: Record<string, number>; minLambda: number; clear: number; weight: number; goodWrong: number; close: number }[] = [];
    for (let k = 0; k < TRIAD_DRAWS; k++) {
      const numbers = drawNumbers(entry, rng);
      const model = createModel({ id: 'an-m', generator: 'triadFlow', params: numbers, pos: [0, 0, 0], radius: f.radius });
      const j = judgeFlow(model);
      const want = j.regime === 'chaotic' || j.regime === 'calm' ? j.regime : null;
      const problem = want ? flowProblem(j, want) : null;
      tally[j.regime] = (tally[j.regime] ?? 0) + 1;
      const clear = clearShare(model, views);
      const energy = j.energies.reduce((s, e) => s + e, 0) / Math.max(1, j.energies.length);
      const survey = want && !problem ? shadowSurvey(model, views) : null;
      if (want && !problem) {
        tally[`${want} kept`] = (tally[`${want} kept`] ?? 0) + 1;
        kept.push({ want, numbers, minLambda: Math.min(...j.lambdas.map(Math.abs)) * (want === 'calm' ? -1 : 1), clear, weight: weightRatio(energy), goodWrong: survey!.goodWrong, close: survey!.clear ? survey!.close / survey!.clear : 0 });
      }
      const row = read('triadFlow', numbers, 0);
      row.numbers = { dims: d, draw: k + 1 };
      row.extra = {
        judge: want ? (problem ? `${want}: ${problem}` : `${want}: kept`) : j.regime,
        'λ at each probe': j.lambdas.length ? j.lambdas.map((l) => l.toFixed(2)).join(' ') : '—',
        faintest: pc(j.faintest),
        'closest repeat': j.residuals.length ? `${Math.min(...j.residuals).toFixed(3)}–${Math.max(...j.residuals).toFixed(3)}` : '—',
        clear: pc(clear),
        'close calls': survey ? `${survey.close}/${survey.clear}${survey.goodWrong ? ` · ${survey.goodWrong} good and wrong` : ''}` : '—',
        'weight ÷ ring of 5': weightRatio(energy).toFixed(2),
      };
      rows.push(row);
      if ((k + 1) % 25 === 0) console.log(`Triad flows, ${d} parts: ${k + 1}/${TRIAD_DRAWS} · ${Math.round((Date.now() - started) / 1000)} s`);
    }
    const n = TRIAD_DRAWS;
    const share = (key: string) => `${tally[key] ?? 0} (${pc((tally[key] ?? 0) / n)})`;
    const chaos = kept.filter((x) => x.want === 'chaotic');
    summary.push(
      `With ${d} parts, of ${n} drawn: at rest ${share('rest')}, flat ${share('flat')}, chaotic at first look ${share('chaotic')} and kept ${share('chaotic kept')}, calm at first look ${share('calm')} and kept ${share('calm kept')}, neither ${share('unclear')}. ` +
        `The kept chaotic flows: clear views ${pc(median(chaos.map((x) => x.clear)))} (median), ${chaos.filter((x) => x.clear >= 0.15 && x.clear <= 0.6).length} with 15–60%; weight ${median(chaos.map((x) => x.weight)).toFixed(2)}× the ring of 5's (median), ${chaos.filter((x) => x.weight <= 1).length} no heavier; close calls ${pc(median(chaos.map((x) => x.close)))} of clear views (median); good and wrong: ${kept.reduce((s, x) => s + x.goodWrong, 0)}.`,
    );
    // A base setting: of the kept chaotic flows lighter than the ring of 5, clear from 30–45% of 96 views
    // (well inside the entries' 18–55%, which the check at spawn samples with 24) and passing its entry's
    // own check, the one whose motion stays farthest into chaos.
    const entryOf = d === 4 ? TRIADS.chaos4 : TRIADS.chaos5;
    const best = chaos
      .filter((x) => x.weight <= 0.9 && x.goodWrong === 0)
      .map((x) => ({ ...x, clear: clearShare(createModel({ id: 'an-m', generator: 'triadFlow', params: x.numbers, pos: [0, 0, 0], radius: f.radius }), forkRng('pick-views', JSON.stringify(x.numbers)), 96) }))
      .filter((x) => x.clear >= 0.3 && x.clear <= 0.45 && !spawnProblem({ id: 'x', generator: 'triadFlow', params: x.numbers, radius: f.radius }, forkRng('check', entryOf.label), entryOf))
      .sort((a, b) => b.minLambda - a.minLambda)[0];
    if (best) bases.push(`Base for chaos with ${d} parts (least λ ${best.minLambda.toFixed(2)}, clear from ${pc(best.clear)} of 96 views, weight ${best.weight.toFixed(2)}× the ring of 5's): ${JSON.stringify(best.numbers)}`);
  }
  for (const b of bases) console.log(b);
  return {
    family: 'triadFlow',
    label: f.label,
    rule: f.rule,
    settleSeconds: 0,
    columns: ['dims', 'draw'],
    extraColumns: ['judge', 'λ at each probe', 'faintest', 'closest repeat', 'clear', 'close calls', 'weight ÷ ring of 5'],
    summary: [...summary, ...bases],
    rows,
  };
}

/** How many clouds the map draws in each size over the sector's reach. */
const CLOUD_DRAWS = Number(process.env.DRAWS ?? 200);

/** The ring of 5's mean energy over half a minute, at its middle drive: what the heaviest flows are weighed against. */
function ringOf5Energy(): number {
  const ring = createModel({ id: 'an-m', generator: 'ringFlow', params: { N: 5, F: 8.5 }, pos: [0, 0, 0], radius: 34 });
  let e = 0;
  for (let k = 0; k < 60; k++) {
    for (let t = 0; t < 5; t++) ring.advance(TICK_DT);
    e += ring.energy() / 60;
  }
  return e;
}

/** The faintest direction a cloud spreads in, against its strongest (what a deep scan has to hear). */
function faintestOf(model: AnomalyModel): number {
  const v = symmetricEigen(covariance(model.cloud())).values;
  return Math.max(0, v[v.length - 1]) / Math.max(v[0], 1e-300);
}

/**
 * Shrinking maps: a grid over every base shape, 3 to 6 dimensions, shrink 0.2 to 0.5 and four
 * twists (and edge midpoints, untwisted), each with the share of 96 random views whose shadow shows
 * its parts apart (where they can be counted). Then clouds drawn over the sector's reach in 4D and
 * 5D, as the sector draws them, with the share that passes the check at spawn, and a base setting
 * for each: one passing its check, clear from nearest the middle of 30–45% of 96 views.
 * What each weighs is against the tesseract (the same radius and spins) and the ring of 5.
 */
function mapsMap(): RuleMap {
  const f = familyOf('shrinkingMaps')!;
  const spin = { omega1: 0.27, omega2: 0.19 };
  const tesseract = createModel({ id: 'an-m', generator: 'mirrorShape', params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, ...spin }, pos: [0, 0, 0], radius: 24 }).energy();
  const ring = ringOf5Energy();
  const rows: Row[] = [];
  const sets: Record<string, number>[] = [];
  for (const base of [1, 2, 3])
    for (const dims of [3, 4, 5, 6])
      for (let i = 0; i <= 6; i++) {
        const ratio = Math.round((0.2 + 0.05 * i) * 100) / 100;
        const twists = dims >= 4 ? [[0, 0], [30, 0], [45, 45], [90, 30]] : [[0, 0], [30, 0], [45, 0], [90, 0]];
        for (const [twist1, twist2] of twists) sets.push({ base, dims, ratio, twist1, ...(dims >= 4 ? { twist2 } : {}), midpoints: 0, ...spin });
        sets.push({ base, dims, ratio, twist1: 0, ...(dims >= 4 ? { twist2: 0 } : {}), midpoints: 1, ...spin });
      }
  const started = Date.now();
  const apartByShape = new Map<string, number[]>();
  for (const [k, numbers] of sets.entries()) {
    const t0 = performance.now();
    const model = createModel({ id: 'an-m', generator: 'shrinkingMaps', params: numbers, pos: [0, 0, 0], radius: f.radius });
    const built = performance.now() - t0;
    const apart = clearShare(model, forkRng('rulemap-maps-views', JSON.stringify(numbers)), 96);
    const s = model.structure();
    const parts = s.kind === 'cloud' ? s.parts : 0;
    const row = read('shrinkingMaps', numbers, 0);
    row.extra = {
      parts,
      'log parts / log(1/r)': (Math.log(parts) / Math.log(1 / numbers.ratio)).toFixed(2),
      'parts apart': pc(apart),
      faintest: pc(faintestOf(model)),
      'weight ÷ tesseract': (model.energy() / tesseract).toFixed(2),
      'weight ÷ ring of 5': ((f.radius ** 3 * model.energy()) / (34 ** 3 * ring)).toPrecision(2),
      'build ms': Math.round(built),
    };
    rows.push(row);
    if (!numbers.midpoints) {
      const key = `${['simplex', 'cross', 'cube'][numbers.base - 1]} ${numbers.dims}D, shrink ${numbers.ratio}`;
      apartByShape.set(key, [...(apartByShape.get(key) ?? []), apart]);
    }
    if ((k + 1) % 25 === 0 || k + 1 === sets.length) console.log(`Shrinking maps: ${k + 1}/${sets.length} · ${Math.round((Date.now() - started) / 1000)} s`);
  }
  const summary: string[] = [];
  const inBand = [...apartByShape].filter(([, xs]) => xs.every((x) => x >= 0.18 && x <= 0.55)).map(([k]) => k);
  summary.push(`Parts apart in 18–55% of views at every twist on the grid: ${inBand.join('; ') || 'none'}.`);
  // Drawn as the sector draws them.
  const bases: string[] = [];
  for (const d of [4, 5] as const) {
    const entry: RecipeEntry = { label: `self-similar cloud, ${d}D`, family: 'shrinkingMaps', weight: 0.5, radius: f.radius, numbers: cloudNumbers(d, CLOUD_REACH[d], CLOUD_SPIN), clearShare: [0.18, 0.55], clearViews: 96 };
    const rng = forkRng('rulemap-maps-draw', String(d));
    const passed: { numbers: Record<string, number>; weight: number; ring: number }[] = [];
    let slowest = 0, total = 0;
    const weights: number[] = [];
    for (let k = 0; k < CLOUD_DRAWS; k++) {
      const numbers = drawNumbers(entry, rng);
      const t0 = performance.now();
      const problem = spawnProblem({ id: 'x', generator: 'shrinkingMaps', params: numbers, radius: f.radius }, forkRng('check', entry.label), entry);
      const ms = performance.now() - t0;
      slowest = Math.max(slowest, ms);
      total += ms;
      const energy = createModel({ id: 'x', generator: 'shrinkingMaps', params: numbers, pos: [0, 0, 0], radius: f.radius }).energy();
      weights.push(energy / tesseract);
      if (!problem) passed.push({ numbers, weight: energy / tesseract, ring: (f.radius ** 3 * energy) / (34 ** 3 * ring) });
    }
    summary.push(
      `Drawn in ${d}D over the sector's reach (${CLOUD_DRAWS}): ${passed.length} (${pc(passed.length / CLOUD_DRAWS)}) pass the check at spawn, parts apart in 18–55% of 96 views. ` +
        `Weight ${median(weights).toFixed(2)}× the tesseract's at the same spins (median), heaviest ${Math.max(...weights).toFixed(2)}×; the heaviest passing ${Math.max(...passed.map((x) => x.ring)).toPrecision(2)}× the ring of 5's (a rigid shape is far lighter than a flow). ` +
        `The check takes ${(total / CLOUD_DRAWS).toFixed(0)} ms (mean), ${slowest.toFixed(0)} ms at most.`,
    );
    const best = passed
      .map((x) => ({ ...x, clear: clearShare(createModel({ id: 'an-m', generator: 'shrinkingMaps', params: x.numbers, pos: [0, 0, 0], radius: f.radius }), forkRng('pick-views', JSON.stringify(x.numbers)), 96) }))
      .filter((x) => x.clear >= 0.3 && x.clear <= 0.45)
      .sort((a, b) => Math.abs(a.clear - 0.375) - Math.abs(b.clear - 0.375))[0];
    if (best) bases.push(`Base for a cloud in ${d}D (parts apart in ${pc(best.clear)} of 96 views, weight ${best.weight.toFixed(2)}× the tesseract's): ${JSON.stringify(best.numbers)}`);
  }
  for (const b of bases) console.log(b);
  return {
    family: 'shrinkingMaps',
    label: f.label,
    rule: f.rule,
    settleSeconds: 0,
    columns: ['base', 'dims', 'ratio', 'twist1', 'twist2', 'midpoints'],
    extraColumns: ['parts', 'log parts / log(1/r)', 'parts apart', 'faintest', 'weight ÷ tesseract', 'weight ÷ ring of 5', 'build ms'],
    summary: [...summary, ...bases],
    rows,
  };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function report(m: RuleMap): string {
  const extras = m.extraColumns ?? [];
  const head = [...m.columns, 'what the rule makes', 'directions', 'shadow', 'motion', 'weight', 'the rules say', ...extras];
  const rows = m.rows
    .map((r) => `<tr class="${r.tier}">${m.columns.map((c) => `<td>${r.numbers[c] ?? ''}</td>`).join('')}<td class="l">${esc(r.rule)}</td><td>${r.dimension ?? '—'}</td><td class="l">${esc(r.shadow)}</td><td class="l">${esc(r.motion)}</td><td>${r.weight}</td><td class="l">${esc(r.verdict)}</td>${extras.map((c) => `<td class="l">${esc(String(r.extra?.[c] ?? ''))}</td>`).join('')}</tr>`)
    .join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Rule map: ${esc(m.label)}</title>
<style>
:root { color-scheme: light; --surface: #fcfcfb; --ink: #0b0b0b; --ink-2: #52514e; --grid: #e4e3df; --ok: #1baf7a; --maybe: #eda100; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { color-scheme: dark; --surface: #1a1a19; --ink: #f0efec; --ink-2: #c3c2b7; --grid: #383835; --ok: #199e70; --maybe: #c98500; } }
:root[data-theme="dark"] { color-scheme: dark; --surface: #1a1a19; --ink: #f0efec; --ink-2: #c3c2b7; --grid: #383835; --ok: #199e70; --maybe: #c98500; }
body { margin: 0; background: var(--surface); color: var(--ink); font: 14px/1.45 system-ui, sans-serif; }
main { max-width: 1400px; margin: 0 auto; padding: 24px 16px 48px; }
h1 { font-size: 22px; margin: 0 0 4px; } p { color: var(--ink-2); margin: 4px 0 10px; max-width: 90ch; }
.legend { display: flex; gap: 16px; flex-wrap: wrap; color: var(--ink-2); font-size: 13px; margin: 8px 0 12px; }
.legend i { display: inline-block; width: 12px; height: 12px; border-radius: 2px; margin-right: 6px; vertical-align: -1px; }
.scroll { overflow-x: auto; }
table { border-collapse: collapse; font-size: 13px; }
th, td { padding: 4px 8px; border-bottom: 1px solid var(--grid); text-align: right; white-space: nowrap; }
th { color: var(--ink-2); font-weight: 500; position: sticky; top: 0; background: var(--surface); }
td.l, th.l { text-align: left; }
tr.confirmed td:first-child { box-shadow: inset 4px 0 var(--ok); }
tr.provisional td:first-child { box-shadow: inset 4px 0 var(--maybe); }
tr.none td { color: var(--ink-2); }
</style></head>
<body><main>
<h1>Rule map: ${esc(m.label)}</h1>
<p>${esc(m.rule)}.</p>
${(m.summary ?? []).map((s) => `<p>${esc(s)}</p>`).join('\n')}
<p>Each row is one set of numbers, placed alone in a lab world${m.settleSeconds ? `, run ${m.settleSeconds} s to settle` : ''}, then read by perfect instruments: the lab's hidden truth, never a reading a player could take. The last column is what the game's own rules make of those readings.</p>
<div class="legend"><span><i style="background: var(--ok)"></i>confirmed</span><span><i style="background: var(--maybe)"></i>provisional</span><span>grey: no rule fits, or not enough to classify</span></div>
<div class="scroll"><table>
<thead><tr>${head.map((h, i) => `<th class="${i >= m.columns.length && [0, 2, 3, 5].includes(i - m.columns.length) ? 'l' : ''}">${esc(h)}</th>`).join('')}</tr></thead>
<tbody>
${rows}
</tbody></table></div>
</main></body></html>
`;
}

const ALIASES: Record<string, FamilyId> = { ring: 'ringFlow', rhythms: 'coupledRhythms', mirrors: 'mirrorShape', points: 'settlingPoints', triad: 'triadFlow', maps: 'shrinkingMaps' };
const arg = process.argv[2] ?? 'all';
const families: FamilyId[] = arg === 'all' ? Object.values(ALIASES) : [ALIASES[arg] ?? (arg as FamilyId)];
if (families.some((f) => !familyOf(f))) {
  console.error(`Not a rule family: ${arg}. Try ${Object.keys(ALIASES).join(', ')} or all.`);
  process.exit(1);
}
mkdirSync('lab/rulemaps', { recursive: true });
for (const family of families) {
  const started = Date.now();
  const f = familyOf(family)!;
  let map: RuleMap;
  if (family === 'triadFlow') map = triadMap();
  else if (family === 'shrinkingMaps') map = mapsMap();
  else {
    const { sets, seconds, columns } = sweep(family);
    map = { family, label: f.label, rule: f.rule, settleSeconds: seconds, columns, rows: [] };
    for (const [i, numbers] of sets.entries()) {
      map.rows.push(read(family, numbers, seconds));
      if ((i + 1) % 10 === 0 || i + 1 === sets.length) console.log(`${f.label}: ${i + 1}/${sets.length} · ${Math.round((Date.now() - started) / 1000)} s`);
    }
  }
  const columns = map.columns;
  const name = Object.keys(ALIASES).find((k) => ALIASES[k] === family)!;
  writeFileSync(`lab/rulemaps/${name}.json`, JSON.stringify(map, null, 1) + '\n');
  const cols = [...columns, 'rule', 'dimension', 'shadow', 'motion', 'weight', 'verdict', 'tier', ...(map.extraColumns ?? [])];
  const cell = (r: Row, c: string) => {
    const v = c in r.numbers && columns.includes(c) ? r.numbers[c] : r.extra && c in r.extra ? r.extra[c] : (r as unknown as Record<string, unknown>)[c];
    return typeof v === 'string' && /[,"]/.test(v) ? `"${v.replace(/"/g, '""')}"` : String(v ?? '');
  };
  writeFileSync(`lab/rulemaps/${name}.csv`, [cols.join(','), ...map.rows.map((r) => cols.map((c) => cell(r, c)).join(','))].join('\n') + '\n');
  writeFileSync(`lab/rulemaps/${name}.html`, report(map));
  console.log(`Wrote lab/rulemaps/${name}.{json,csv,html} in ${Math.round((Date.now() - started) / 1000)} s`);
}
