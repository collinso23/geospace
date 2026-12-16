// One source for every game fact (CLAUDE.md; design/GAME_01_SCRUB_UNIFY_PLAN.md, part 2): a fact the game
// defines is written once, in the sim, and the game's text reads it from there. This fails on a name or a
// number typed into that text by hand (scripts/oneSource.ts finds them), and on a pointer in the docs that
// names nothing in the source (scripts/docPointers.mjs). It is an audit, run by `npm run sources` at the end
// of a session and at a step's close, not on every commit (the operator, 2026-12-14).

import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkPointers, pointerProblems } from '../scripts/docPointers.mjs';
import { copiesIn, type Copy } from '../scripts/oneSource';
import { KINDS, KIND_LIST } from '../src/sim/kinds';
import { UPGRADES, UPGRADE_IDS } from '../src/sim/research';

/** The force lab is a tool, not the game: its text is left alone. */
const LAB = /^src\/(client\/lab\/|sim\/labView\.ts|sim\/labSpawn\.ts|sim\/scenario\.ts|shared\/lab\.ts)/;

/** What looks like a copy and isn't: in `file`, every match in a string that contains `text`. One that matches nothing fails. */
const NOT_COPIES: { file: string; text: string; why: string }[] = [
  { file: 'src/sim/ruleFamilies.ts', text: 'meet at π/m', why: 'the angles between mirrors: geometry, not a setting of the game' },
  { file: 'src/sim/ruleFamilies.ts', text: 'base shape', why: 'an anchor point of a fractal, not the ship' },
  { file: 'src/client/kinds/gravimeter.ts', text: 'rim sounding takes about', why: 'a measurement, said to be one: no setting gives it' },
];

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? sources(full) : /\.ts$/.test(name) ? [full] : [];
  });
}

const NAMES = [...KIND_LIST.map((k) => KINDS[k].name), ...UPGRADE_IDS.map((id) => UPGRADES[id].label)];
const FILES = ['src/client', 'src/sim', 'src/content', 'src/shared']
  .flatMap((d) => sources(path.resolve(__dirname, '..', d)))
  .map((f) => path.relative(path.resolve(__dirname, '..'), f).split(path.sep).join('/'))
  .filter((f) => !LAB.test(f));
const fileOf = (c: Copy) => c.at.replace(/:\d+$/, '');
const excused = (c: Copy) => NOT_COPIES.find((x) => x.file === fileOf(c) && c.text.includes(x.text));
const ALL = FILES.flatMap((f) => copiesIn(f, readFileSync(path.resolve(__dirname, '..', f), 'utf8'), NAMES));
const COPIES = ALL.filter((c) => !excused(c));

describe('one source for every game fact', () => {
  it('the game’s text types no name or number by hand: each is read from where the game defines it', () => {
    expect(FILES.length).toBeGreaterThan(100);
    expect(COPIES.map((c) => `${c.at} “${c.found}”: read it from the source`)).toEqual([]);
  });

  it('every exception still matches something', () => {
    expect(NOT_COPIES.filter((x) => !ALL.some((c) => excused(c) === x))).toEqual([]);
  });

  it('the guard sees what it should, and nothing in comments, ids, keys or styles', () => {
    const sample = [
      '// the Anchor holds for 10 s, in a comment',
      "const id = 'anchor', css = 'transition: opacity 0.5s', w = '100%';",
      "const keyed = { 'miner': 1 }, k = KINDS['tender'];",
      "type T = 'Mothership';",
      "const a = 'Anchor';",
      'const b = `the Miner’s storage capacity holds 3,400 and two Tenders wait ${x} s`;',
      "const c = 'it takes three minutes at 6 u/s, ×0.4 slower, a 30° cone; an anchored ship';",
    ].join('\n');
    expect(copiesIn('x.ts', sample, NAMES).map((c) => `${c.at} ${c.kind} ${c.found}`)).toEqual([
      'x.ts:5 name Anchor',
      'x.ts:6 name Miner’s storage capacity',
      'x.ts:6 name Tenders',
      'x.ts:6 number 3,400',
      'x.ts:7 number three minutes',
      'x.ts:7 number 6 u/s',
      'x.ts:7 number ×0.4',
      'x.ts:7 number 30°',
    ]);
  });
});

describe('the docs point to the source', () => {
  it('every pointer in the docs (`RIDE.swing`) names something in the source', () => {
    const { checked, problems } = checkPointers(path.resolve(__dirname, '..'));
    expect(checked).toBeGreaterThan(10);
    expect(problems).toEqual([]);
  });

  it('the pointer check sees what it should', () => {
    const docs = [{ file: 'x.md', text: 'a `RIDE.swing`, b `RIDE.nope`,\nc `NOTHING_HERE`, d `CLAUDE.md`, e `LIFE_01.lifetime`' }];
    const source = ['export const RIDE = { swing: 6, lag: 2 } as const;\n\nconst LIFE_01: SectorLife = {\n  lifetime: 600,\n};\n'];
    expect(pointerProblems(docs, source)).toEqual({
      checked: 4,
      problems: ['x.md:1  `RIDE.nope`: RIDE has no nope', 'x.md:2  `NOTHING_HERE`: nothing in the source is called NOTHING_HERE'],
    });
  });
});
