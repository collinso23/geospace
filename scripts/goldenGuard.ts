// The golden record's guard, run before each commit (npm run check): an entry already committed
// to tests/golden.json never changes, and a new entry comes only with a new rules version.
//   tsx scripts/goldenGuard.ts      compares the staged tests/golden.json with HEAD's

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export interface Golden {
  note?: string;
  /** Rules version → the demo session's log hash under it. */
  versions: Record<string, string>;
}

/** What is wrong with `after` as the next record after `before` (none: an empty list). */
export function checkGolden(before: Golden | null, after: Golden): string[] {
  if (!before) return [];
  const problems: string[] = [];
  const top = Math.max(0, ...Object.keys(before.versions).map(Number));
  for (const [v, hash] of Object.entries(before.versions)) {
    if (!(v in after.versions)) problems.push(`rules v${v}'s entry was removed`);
    else if (after.versions[v] !== hash)
      problems.push(`rules v${v}'s entry changed (${hash} → ${after.versions[v]}): outcomes changed, so bump RULES_VERSION and add an entry instead`);
  }
  for (const v of Object.keys(after.versions))
    if (!(v in before.versions) && Number(v) <= top) problems.push(`rules v${v} is a new entry but not above v${top}, the last one committed`);
  return problems;
}

/** A file as git holds it (`HEAD:path` committed, `:path` staged), or null if it holds none. */
function gitShow(spec: string): string | null {
  try {
    return execFileSync('git', ['show', spec], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const FILE = 'tests/golden.json';
  const head = gitShow(`HEAD:${FILE}`);
  const staged = gitShow(`:${FILE}`);
  const problems =
    staged === null
      ? head === null
        ? []
        : [`${FILE} is committed but no longer staged`]
      : checkGolden(head === null ? null : (JSON.parse(head) as Golden), JSON.parse(staged) as Golden);
  if (problems.length) {
    console.error('golden guard: the record of past outcomes was changed');
    for (const p of problems) console.error('  ' + p);
    process.exit(1);
  }
  console.log('golden guard: ok');
}
