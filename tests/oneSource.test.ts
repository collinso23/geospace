// One source for every game fact (CLAUDE.md; design/GAME_01_SCRUB_UNIFY_PLAN.md, part 2): a fact the game
// defines is written once, in the sim, and the game's text reads it from there. This fails on a name or a
// number typed into that text by hand (scripts/oneSource.ts finds them), and on a pointer in the docs that
// names nothing in the source (scripts/docPointers.mjs).

import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkPointers, pointerProblems } from '../scripts/docPointers.mjs';
import { copiesIn, type Copy } from '../scripts/oneSource';
import { HELP } from '../src/client/agentApi';
import { shipPages } from '../src/client/ui/shipGuide';
import { fmtEnergy } from '../src/sim/economy';
import { SURVEY } from '../src/sim/instruments/survey';
import { RIDE, TOW } from '../src/sim/units';
import { YARD } from '../src/sim/yard';
import { KINDS, KIND_LIST } from '../src/sim/kinds';
import { UPGRADES, UPGRADE_IDS } from '../src/sim/research';

/** The force lab is a tool, not the game: its text is left alone. */
const LAB = /^src\/(client\/lab\/|sim\/labView\.ts|sim\/labSpawn\.ts|sim\/scenario\.ts|shared\/lab\.ts)/;

/**
 * The copies typed by hand on 2026-12-14, file by file: [names, numbers]. A count may only fall. One that
 * rises is a new copy: read it from the source instead. One that falls is lowered here, so it can't rise
 * again. Parts 3 to 6 of the plan bring them all to nothing, and then this list goes.
 */
const TODAY: Record<string, [names: number, numbers: number]> = {
  'src/client/input/controls.ts': [8, 0],
  'src/client/input/keymap.ts': [7, 0],
  'src/client/kinds/anchor.ts': [15, 2],
  'src/client/kinds/flowProbe.ts': [1, 0],
  'src/client/kinds/gravimeter.ts': [1, 1],
  'src/client/kinds/listeningBuoy.ts': [6, 0],
  'src/client/kinds/miner.ts': [8, 0],
  'src/client/kinds/mothership.ts': [2, 7],
  'src/client/kinds/parallaxScout.ts': [1, 0],
  'src/client/kinds/researchStation.ts': [17, 2],
  'src/client/kinds/tender.ts': [12, 0],
  'src/client/kinds/witnessFrame.ts': [2, 0],
  'src/client/ui/clock.ts': [1, 0],
  'src/client/ui/companion.ts': [1, 0],
  'src/client/ui/economy.ts': [31, 3],
  'src/client/ui/framework/settings.ts': [5, 2],
  'src/client/ui/hud.ts': [46, 9],
  'src/client/ui/logbook.ts': [4, 0],
};

/** What looks like a copy and isn't: in `file`, every match in a string that contains `text`. One that matches nothing fails. */
const NOT_COPIES: { file: string; text: string; why: string }[] = [
  { file: 'src/sim/ruleFamilies.ts', text: 'meet at π/m', why: 'the angles between mirrors: geometry, not a setting of the game' },
  { file: 'src/sim/ruleFamilies.ts', text: 'base shape', why: 'an anchor point of a fractal, not the ship' },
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
  it('the game’s text types no new name or number by hand (counts in TODAY may only fall)', () => {
    expect(FILES.length).toBeGreaterThan(100);
    const problems: string[] = [];
    for (const file of new Set([...Object.keys(TODAY), ...COPIES.map(fileOf)])) {
      const mine = COPIES.filter((c) => fileOf(c) === file);
      (['name', 'number'] as const).forEach((kind, i) => {
        const found = mine.filter((c) => c.kind === kind), allowed = TODAY[file]?.[i] ?? 0;
        if (found.length > allowed) problems.push(`${file}: ${found.length} ${kind}s typed by hand, ${allowed} allowed. Read the new one from the source: ${found.map((c) => `${c.at} “${c.found}”`).join(', ')}`);
        if (found.length < allowed) problems.push(`${file}: ${kind}s down to ${found.length}: lower TODAY to match`);
      });
    }
    expect(problems).toEqual([]);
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
      'const b = `the Miner’s store holds 3,400 and two Tenders wait ${x} s`;',
      "const c = 'it takes three minutes at 6 u/s, ×0.4 slower, a 30° cone; an anchored ship';",
    ].join('\n');
    expect(copiesIn('x.ts', sample, NAMES).map((c) => `${c.at} ${c.kind} ${c.found}`)).toEqual([
      'x.ts:5 name Anchor',
      'x.ts:6 name Miner’s store',
      'x.ts:6 name Tenders',
      'x.ts:6 number 3,400',
      'x.ts:7 number three minutes',
      'x.ts:7 number 6 u/s',
      'x.ts:7 number ×0.4',
      'x.ts:7 number 30°',
    ]);
  });
});

describe('the text the game builds from the source', () => {
  it('has no hole where a fact should be: the agent help and every Ships page', () => {
    expect(HELP).not.toMatch(/undefined|NaN|\[object/);
    expect(JSON.stringify(shipPages())).not.toMatch(/undefined|NaN|\[object/);
  });

  it('the agent help shows the source’s values', () => {
    const values = [
      fmtEnergy(YARD.maximum), fmtEnergy(YARD.rate), `${SURVEY.deep.views}`, `${TOW.speed} u/s`, `${RIDE.flipSpeed} u/s`,
      ...UPGRADE_IDS.flatMap((id) => [UPGRADES[id].label, ...UPGRADES[id].levels.map((l) => fmtEnergy(l.value))]),
      ...KIND_LIST.map((k) => KINDS[k].name),
    ];
    expect(values.filter((v) => !HELP.includes(v))).toEqual([]);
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
