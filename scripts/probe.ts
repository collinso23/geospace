// Run a world headless and print each body's hidden truth over time, one JSON line per sample.
//   npm run probe -- gravity-tractor                        a scenario in lab/scenarios
//   npm run probe -- lab/scenarios/tides.json --seconds 30  a scenario file
//   npm run probe -- my-spec.json                           a spec (see ProbeSpec in probeRun.ts)
//   npm run probe -- my-save.json --seconds 20              a save: replayed, then carried on
// Flags: --seconds N (default 60), --every N (default 5), --only id,id, --events.
// Dev only: it shows masses and pulls, like the force lab.

import { existsSync, readFileSync } from 'node:fs';
import { probe, type ProbeSpec } from './probeRun';

const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : undefined;
};
const source = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && args[i - 1] !== '--events'));
if (!source) {
  console.error('usage: npm run probe -- <scenario name | scenario, spec or save file> [--seconds 60] [--every 5] [--only id,id] [--events]');
  process.exit(1);
}

let spec: ProbeSpec;
if (existsSync(source)) {
  const json = JSON.parse(readFileSync(source, 'utf8'));
  spec = json.format === 'geometrica-save' ? { save: json } : Array.isArray(json.anomalies) && Array.isArray(json.units) ? { scenario: json } : (json as ProbeSpec);
} else spec = { scenario: source };

const seconds = flag('seconds');
const every = flag('every');
const only = flag('only');
if (seconds) spec.seconds = Number(seconds);
if (every) spec.every = Number(every);
if (only) spec.only = only.split(',').map((s) => s.trim()).filter(Boolean);
if (args.includes('--events')) spec.events = true;

try {
  for (const line of probe(spec)) console.log(JSON.stringify(line));
} catch (e) {
  console.error(`probe: ${(e as Error).message}`);
  process.exit(1);
}
