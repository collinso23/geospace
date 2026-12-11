// Sweep the laws of gravity over the real sector, headless, and write what happens.
//   npm run sweep                 the full grid (256 fifteen-minute worlds, under a minute)
//   npm run sweep -- quick        one seed, three strengths (a smoke test)
//   npm run sweep -- ride         the ride sweep instead (scripts/rideSweep.ts)
// Writes lab/sweeps/<name>.json, .csv (one row per run) and .html (charts, open it on the dev
// server at /lab/sweeps/<name>.html). Only G × mass scale matters for gravity between sightings
// and ships, so G stays 1 and the mass scale is swept.

import { mkdirSync, writeFileSync } from 'node:fs';
import { SECTOR_01_RECIPE } from '../src/content/recipes';
import { LAWS_01, SECTOR_01 } from '../src/content/sector01';
import { objectTraits } from '../src/sim/lifecycle';
import { meanEnergy } from '../src/sim/weight';
import { len3, sub3 } from '../src/sim/math/vec';
import { anomalyMass, type Laws } from '../src/sim/physics';
import { PAIR_HALF_BASELINE, PAIR_STANDOFF } from '../src/sim/instruments/projection';
import { SCAN_MODES } from '../src/sim/instruments/spatialAnalyzer';
import { ANCHOR, UNIT_STATS } from '../src/sim/units';
import { World } from '../src/sim/world';
import { report, type SweepResult } from './sweepReport';
import { rideSweep } from './rideSweep';

if (process.argv.includes('ride')) {
  rideSweep();
  process.exit(0);
}

const quick = process.argv.includes('quick');
const name = process.argv.slice(2).find((a) => a !== 'quick') ?? (quick ? 'quick' : 'gravity');
const STRENGTHS = quick ? [0.02, 0.083, 0.3] : [0.01, 0.02, 0.04, 0.083, 0.15, 0.3, 0.6, 1];
const ARRIVALS: [number, number][] = quick ? [[0.5, 1], [2, 4]] : [[0.25, 0.5], [0.5, 1], [1, 2], [2, 4]];
const SEEDS = quick ? ['sweep-a'] : Array.from({ length: 8 }, (_, i) => 'sweep-' + String.fromCharCode(97 + i));
const SECONDS = 900;

/** Where each ship works, from an object's centre, and how hard its engines can pull. */
const STATIONS = [
  { id: 'probe', label: 'Flow Probe at work', ship: 'flow_probe', at: (R: number) => R + 15 },
  { id: 'deep', label: 'Witness Frame, deep scan', ship: 'witness_frame', at: (R: number) => R + SCAN_MODES.deep.standoff },
  { id: 'quick', label: 'Witness Frame, quick scan', ship: 'witness_frame', at: (R: number) => R + SCAN_MODES.quick.standoff },
  { id: 'pair', label: 'Scouts holding a view', ship: 'parallax_scout', at: (R: number) => Math.hypot(R + PAIR_STANDOFF, PAIR_HALF_BASELINE) },
  { id: 'anchor', label: 'Anchor beside it', ship: 'anchor', at: (R: number) => R + ANCHOR.standoff },
  { id: 'climb', label: 'Flow Probe climbing out', ship: 'flow_probe', at: (R: number) => R },
] as const;

function quantile(xs: number[], q: number): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}

/** Every object a world could hold, as it varies between worlds: its size and the long-run energy it is weighed by. */
function objects(): { generator: string; size: number; energy: number }[] {
  const out: { generator: string; size: number; energy: number }[] = [];
  for (let s = 0; s < 20; s++)
    SECTOR_01_RECIPE.forEach((e, i) => {
      const t = objectTraits(`stations-${s}`, i, e);
      out.push({ generator: e.label, size: t.size, energy: meanEnergy({ generator: t.generator, params: t.params }) });
    });
  return out;
}

function stations(massScale: number, objs: ReturnType<typeof objects>): SweepResult['stations'] {
  const laws: Laws = { G: 1, massScale, c: Infinity };
  return STATIONS.map((st) => {
    const accel = UNIT_STATS[st.ship].accel;
    const ratios = objs.map((o) => {
      const M = anomalyMass(o.energy, o.size, laws);
      const r = st.at(o.size);
      return { generator: o.generator, ratio: (laws.G * M) / (r * r) / accel };
    });
    const over = ratios.filter((x) => x.ratio > 1);
    return {
      massScale, station: st.id, label: st.label, accel,
      overpowered: over.length / ratios.length,
      worst: Math.max(...ratios.map((x) => x.ratio)),
      kinds: [...new Set(over.map((x) => x.generator))],
    };
  });
}

function run(massScale: number, arrival: [number, number], seed: string): SweepResult['runs'][number] {
  const sector = { ...SECTOR_01, seed, laws: { G: 1, massScale, c: LAWS_01.c }, life: { ...SECTOR_01.life!, arrival } };
  const w = new World(sector);
  const speeds: number[] = [];
  let slowestClock = 1;
  const touching = new Set<string>();
  let passes = 0;
  let deepest = 0;
  for (let t = 0; t < SECONDS * 10; t++) {
    w.step();
    for (const a of w.anomalies) if (!a.faded) deepest = Math.max(deepest, len3(a.pos) - w.edge);
    if (t % 10) continue;
    const live = w.anomalies.filter((a) => !a.faded);
    for (const a of live) speeds.push(len3(a.vel));
    const bodies = live.map((a) => ({ id: a.def.id, pos: a.pos, vel: a.vel, mass: a.mass, radius: a.def.radius }));
    for (const a of live) slowestClock = Math.min(slowestClock, w.properRate(a.pos, a.vel, bodies, a.def.id, a.def.radius));
    for (let i = 0; i < live.length; i++)
      for (let j = i + 1; j < live.length; j++) {
        const key = live[i].def.id + live[j].def.id;
        const near = len3(sub3(live[i].pos, live[j].pos)) < live[i].def.radius + live[j].def.radius;
        if (near && !touching.has(key)) passes++;
        if (near) touching.add(key);
        else touching.delete(key);
      }
  }
  const ends = w.log.filter((l) => l.type === 'faded');
  const sightings = new Set(w.anomalies.map((a) => a.def.id));
  const reached = new Set(w.log.filter((l) => l.type === 'edge').map((l) => (l.data as { body: string }).body).filter((id) => sightings.has(id)));
  return {
    massScale, arrival: `${arrival[0]}–${arrival[1]}`, seed,
    sightings: w.anomalies.length,
    ended: ends.length,
    edgeShare: reached.size / Math.max(1, w.anomalies.length),
    deepest: Math.max(0, deepest),
    changesPerHour: (w.log.filter((l) => l.type === 'changed').length * 3600) / SECONDS,
    medianSpeed: quantile(speeds, 0.5),
    p95Speed: quantile(speeds, 0.95),
    maxSpeed: Math.max(0, ...speeds),
    slowestClock,
    closePassesPerHour: (passes * 3600) / SECONDS,
  };
}

const started = Date.now();
const objs = objects();
const result: SweepResult = {
  name, seconds: SECONDS, seeds: SEEDS, strengths: STRENGTHS, arrivals: ARRIVALS.map((a) => `${a[0]}–${a[1]}`),
  current: LAWS_01.massScale, lightSpeed: LAWS_01.c, runs: [], stations: STRENGTHS.flatMap((s) => stations(s, objs)),
};
const total = STRENGTHS.length * ARRIVALS.length * SEEDS.length;
for (const s of STRENGTHS)
  for (const a of ARRIVALS)
    for (const seed of SEEDS) {
      result.runs.push(run(s, a, seed));
      const done = result.runs.length;
      console.log(`[${done}/${total}] mass scale ${s} · arrival ${a.join('–')} · ${seed} · ${Math.round((Date.now() - started) / 1000)} s`);
    }

mkdirSync('lab/sweeps', { recursive: true });
writeFileSync(`lab/sweeps/${name}.json`, JSON.stringify(result, null, 1) + '\n');
const cols = Object.keys(result.runs[0]) as (keyof SweepResult['runs'][number])[];
writeFileSync(`lab/sweeps/${name}.csv`, [cols.join(','), ...result.runs.map((r) => cols.map((c) => r[c]).join(','))].join('\n') + '\n');
writeFileSync(`lab/sweeps/${name}.html`, report(result));
console.log(`Wrote lab/sweeps/${name}.{json,csv,html} in ${Math.round((Date.now() - started) / 1000)} s`);
