// Run a scripted session without a browser and print the player-visible chronicle.
//   npm run headless -- scripts/demo-session.json

import { readFileSync } from 'node:fs';
import { runSession, type SessionScript } from '../src/sim/session';

const file = process.argv[2] ?? 'scripts/demo-session.json';
const script = JSON.parse(readFileSync(file, 'utf8')) as SessionScript;
const started = Date.now();
const { world, rejected } = runSession(script);

for (const e of world.events) console.log(`[t${String(e.tick).padStart(5, ' ')}] ${e.type.padEnd(21)} ${e.text}`);
for (const r of rejected) console.log(`REJECTED at t${r.tick}: ${r.command.type} — ${r.error}`);

console.log('\nDiscoveries:');
for (const d of world.discoveries)
  console.log(`  ${d.designation} [${d.tier}]: ${d.title}  ⇒  ${d.reveal?.label ?? d.weakReasons.join('; ')}`);
if (world.discoveries.length === 0) console.log('  (none)');

console.log(`\nticks ${world.tick} · observations ${world.observations.length} · log hash ${world.logHash()} · ${Date.now() - started} ms`);
