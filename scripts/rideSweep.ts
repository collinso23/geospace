// The ride sweep (step 11's playtest, Part 3): partners of several weights below zero, the Mothership
// with several ballasts, rides of several lengths, each run headless to its end.
//   npm run sweep -- ride
// Writes lab/sweeps/ride.json, .csv (one row per ride) and .html (a table). A ride passes when the order
// refused it, or it held together and, unless the order warned that it may fall short, the partner came
// to rest within 1% of the way or 50 units of the point.

import { mkdirSync, writeFileSync } from 'node:fs';
import { nearEnough, rideCase, type RideCase } from './rideCase';

export const RIDE_GRID = { weights: [600, 1500, 3900, 8000], ballasts: [0, 1000, 2260], distances: [1000, 2500, 8000] };

export const passes = (c: RideCase): boolean => !!c.refused || (!c.parted && (c.warned || nearEnough(c)));

export function rideSweep(): void {
  const runs: RideCase[] = [];
  const total = RIDE_GRID.weights.length * RIDE_GRID.ballasts.length * RIDE_GRID.distances.length;
  for (const w of RIDE_GRID.weights)
    for (const b of RIDE_GRID.ballasts)
      for (const d of RIDE_GRID.distances) {
        const c = rideCase(w, b, d);
        runs.push(c);
        console.log(`[${runs.length}/${total}] −${w} with ${b} ballast, ${d} away: ${c.refused ? `refused (${c.refused})` : `${c.rest >= 0 ? '+' : ''}${c.rest} at ${c.drift} u/s${c.parted ? ', PARTED' : ''}${c.warned ? ', warned' : ''}`} ${passes(c) ? '' : '  ← FAILS'}`);
      }
  mkdirSync('lab/sweeps', { recursive: true });
  writeFileSync('lab/sweeps/ride.json', JSON.stringify({ grid: RIDE_GRID, runs }, null, 1) + '\n');
  const cols = ['weight', 'ballast', 'distance', 'refused', 'warned', 'rest', 'drift', 'parted', 'spent', 'said', 'seconds', 'top'] as const;
  writeFileSync('lab/sweeps/ride.csv', [cols.join(','), ...runs.map((r) => cols.map((k) => JSON.stringify(r[k] ?? '')).join(','))].join('\n') + '\n');
  const row = (r: RideCase) => `<tr class="${passes(r) ? '' : 'fail'}"><td>−${r.weight}</td><td>${r.ballast}</td><td>${r.distance}</td><td>${r.refused ? 'refused' : r.warned ? 'warned' : ''}</td><td>${r.refused ? '' : r.rest}</td><td>${r.refused ? '' : r.drift}</td><td>${r.parted ? 'yes' : ''}</td><td>${r.refused ? '' : r.spent}</td><td>${r.refused ? '' : r.said}</td><td>${r.refused ? '' : r.seconds}</td><td>${r.refused ? '' : r.top}</td></tr>`;
  writeFileSync(
    'lab/sweeps/ride.html',
    `<!doctype html><meta charset="utf-8"><title>Ride sweep</title><style>body{font:14px system-ui;margin:2em}td,th{padding:2px 10px;text-align:right}tr.fail{background:#fdd}</style>
<h1>Ride sweep</h1><p>Each ride run headless to its end. Rest: where the partner came to rest against the point, along the way (above zero: past it). A ride passes when refused, or held together and, unless warned, within 1% of the way or 50 units. ${runs.filter(passes).length} of ${runs.length} pass.</p>
<table><tr><th>partner</th><th>ballast</th><th>way</th><th>order</th><th>rest</th><th>drift u/s</th><th>parted</th><th>spent %</th><th>said %</th><th>seconds</th><th>top u/s</th></tr>${runs.map(row).join('')}</table>\n`,
  );
  console.log(`${runs.filter(passes).length} of ${runs.length} pass. Written to lab/sweeps/ride.{json,csv,html}.`);
}
