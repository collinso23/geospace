// The golden record (tests/golden.json): one replay hash per rules version, kept as history.
// tests/session.test.ts checks the current version's entry; this checks the record itself and
// the guard that keeps committed entries from changing.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkGolden, type Golden } from '../scripts/goldenGuard';
import { RULES_VERSION } from '../src/shared/version';

const golden = JSON.parse(readFileSync('tests/golden.json', 'utf8')) as Golden;

describe('the golden record', () => {
  it('holds an 8-digit hex hash per rules version, none newer than this build', () => {
    for (const [v, hash] of Object.entries(golden.versions)) {
      expect(v, 'a version is a whole number').toMatch(/^[1-9]\d*$/);
      expect(hash, `rules v${v}`).toMatch(/^[0-9a-f]{8}$/);
      expect(Number(v), `rules v${v} is newer than RULES_VERSION`).toBeLessThanOrEqual(RULES_VERSION);
    }
  });
});

describe('the golden guard', () => {
  const before: Golden = { versions: { '17': '534e1442', '18': '7ea18ed9' } };

  it('passes an unchanged record, and the first one', () => {
    expect(checkGolden(before, before)).toEqual([]);
    expect(checkGolden(null, before)).toEqual([]);
  });

  it('passes a new entry for a newer version', () => {
    expect(checkGolden(before, { versions: { ...before.versions, '19': '0123abcd' } })).toEqual([]);
  });

  it('fails a committed entry that changed', () => {
    const problems = checkGolden(before, { versions: { ...before.versions, '18': '0123abcd' } });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('bump RULES_VERSION');
  });

  it('fails a committed entry that was removed', () => {
    expect(checkGolden(before, { versions: { '18': '7ea18ed9' } })).toEqual(["rules v17's entry was removed"]);
  });

  it('fails a new entry that is not above the last one committed', () => {
    expect(checkGolden(before, { versions: { ...before.versions, '16': '0123abcd' } })).toHaveLength(1);
  });
});
