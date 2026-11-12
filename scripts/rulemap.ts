// Chart what a rule family makes across its numbers, headless: each set of numbers placed alone in a
// lab world and read by perfect instruments (the lab's hidden truth), with what the game's rules make
// of the readings.
//   npm run rulemap -- ring        a ring of 4 to 8 cells, drive F from 0 to 12
//   npm run rulemap -- rhythms     two and three rhythms, coupling across where they lock
//   npm run rulemap -- mirrors     every finite chain of 3 mirrors, and of 4 off one mirror
//   npm run rulemap -- points      settling points, 3 to 5 dimensions, 4 to 24 points
//   npm run rulemap -- all
// Writes lab/rulemaps/<family>.json, .csv and .html (a table; open it on the dev server at
// /lab/rulemaps/<family>.html).

import { mkdirSync, writeFileSync } from 'node:fs';
import type { Scenario } from '../src/shared/lab';
import { mirrorNormals } from '../src/sim/anomalies/mirrors';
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
}

interface RuleMap {
  family: FamilyId;
  label: string;
  rule: string;
  /** Seconds each body ran before it was read (time to settle or lock). */
  settleSeconds: number;
  columns: string[];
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
  const shadow = !r ? '—' : r.kind === 'discrete' ? `${r.vertexCount} corners · ${r.edgeCount} edges · ${r.lengths.length === 1 ? 'one length' : `${r.lengths.length} lengths`}${r.sameCorners ? ' · corners alike' : ''}` : r.nonRepeating ? 'a path that never repeats' : 'a path that repeats';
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

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function report(m: RuleMap): string {
  const head = [...m.columns, 'what the rule makes', 'directions', 'shadow', 'motion', 'weight', 'the rules say'];
  const rows = m.rows
    .map((r) => `<tr class="${r.tier}">${m.columns.map((c) => `<td>${r.numbers[c] ?? ''}</td>`).join('')}<td class="l">${esc(r.rule)}</td><td>${r.dimension ?? '—'}</td><td class="l">${esc(r.shadow)}</td><td class="l">${esc(r.motion)}</td><td>${r.weight}</td><td class="l">${esc(r.verdict)}</td></tr>`)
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

const ALIASES: Record<string, FamilyId> = { ring: 'ringFlow', rhythms: 'coupledRhythms', mirrors: 'mirrorShape', points: 'settlingPoints' };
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
  const { sets, seconds, columns } = sweep(family);
  const map: RuleMap = { family, label: f.label, rule: f.rule, settleSeconds: seconds, columns, rows: [] };
  for (const [i, numbers] of sets.entries()) {
    map.rows.push(read(family, numbers, seconds));
    if ((i + 1) % 10 === 0 || i + 1 === sets.length) console.log(`${f.label}: ${i + 1}/${sets.length} · ${Math.round((Date.now() - started) / 1000)} s`);
  }
  const name = Object.keys(ALIASES).find((k) => ALIASES[k] === family)!;
  writeFileSync(`lab/rulemaps/${name}.json`, JSON.stringify(map, null, 1) + '\n');
  const cols = [...columns, 'rule', 'dimension', 'shadow', 'motion', 'weight', 'verdict', 'tier'];
  const cell = (r: Row, c: string) => {
    const v = c in r.numbers && columns.includes(c) ? r.numbers[c] : (r as unknown as Record<string, unknown>)[c];
    return typeof v === 'string' && /[,"]/.test(v) ? `"${v.replace(/"/g, '""')}"` : String(v ?? '');
  };
  writeFileSync(`lab/rulemaps/${name}.csv`, [cols.join(','), ...map.rows.map((r) => cols.map((c) => cell(r, c)).join(','))].join('\n') + '\n');
  writeFileSync(`lab/rulemaps/${name}.html`, report(map));
  console.log(`Wrote lab/rulemaps/${name}.{json,csv,html} in ${Math.round((Date.now() - started) / 1000)} s`);
}
