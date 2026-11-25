// The sim's own maths functions (build order step 10a, decision 35): built from + − × ÷ and √ only,
// so every machine computes the same world. The sim must never use the approximated Math functions,
// `**`, locale formatting or the clock; each function stays within an ulp or so of Math, keeps
// Math's special values, and gives exactly the outputs in the table below (a change to any of them
// is a change to every world, and needs a rules bump).

import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { fmtMass, fmtWhole } from '../src/shared/format';
import * as S from '../src/sim/math/strict';
import { onGrid } from '../src/sim/recipe';
import { Rng } from '../src/sim/rng';

/** Math members that IEEE 754 or the language fixes exactly. */
const EXACT_MATH = new Set(['sqrt', 'abs', 'floor', 'ceil', 'round', 'min', 'max', 'sign', 'trunc', 'imul', 'fround', 'clz32', 'PI', 'E', 'LN2', 'LN10', 'LOG2E', 'LOG10E', 'SQRT1_2', 'SQRT2']);
/** Names the sim must never touch: locale data, the clock, timers. */
const FORBIDDEN_NAMES = new Set(['Intl', 'Date', 'performance']);

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sources(full);
    return /\.ts$/.test(name) ? [full] : [];
  });
}

/** What in one source could compute differently on another machine, as "file:line what". */
function problemsIn(name: string, text: string): string[] {
  const src = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const at = (node: ts.Node) => `${name}:${src.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
  const visit = (node: ts.Node) => {
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'Math' && !EXACT_MATH.has(node.name.text)) found.push(`${at(node)} Math.${node.name.text}`);
    if (ts.isElementAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'Math') found.push(`${at(node)} Math[…]`);
    if (ts.isBinaryExpression(node) && (node.operatorToken.kind === ts.SyntaxKind.AsteriskAsteriskToken || node.operatorToken.kind === ts.SyntaxKind.AsteriskAsteriskEqualsToken)) found.push(`${at(node)} **`);
    if (ts.isPropertyAccessExpression(node) && /^toLocale/.test(node.name.text)) found.push(`${at(node)} .${node.name.text}`);
    if (ts.isIdentifier(node) && FORBIDDEN_NAMES.has(node.text)) {
      // A property or key of that name is someone else's; only the global itself counts.
      const p = node.parent;
      const named = (ts.isPropertyAccessExpression(p) || ts.isPropertyAssignment(p) || ts.isPropertySignature(p) || ts.isPropertyDeclaration(p)) && p.name === node;
      if (!named && !ts.isTypeReferenceNode(p)) found.push(`${at(node)} ${node.text}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(src);
  return found;
}
const problems = (file: string) => problemsIn(path.relative(process.cwd(), file), readFileSync(file, 'utf8'));

const view = new DataView(new ArrayBuffer(8));
const hex = (x: number) => {
  view.setFloat64(0, x);
  return view.getBigUint64(0).toString(16).padStart(16, '0');
};
/** Doubles ordered as integers, so ulps between two are a subtraction. */
const ordered = (x: number) => {
  view.setFloat64(0, x);
  const b = view.getBigInt64(0);
  return b < 0n ? -(b & 0x7fffffffffffffffn) : b;
};
const ulps = (a: number, b: number) => {
  if ((Number.isNaN(a) && Number.isNaN(b)) || Object.is(a, b)) return 0;
  const d = ordered(a) - ordered(b);
  return Number(d < 0n ? -d : d);
};
const rng = new Rng('strict-math');
const logUniform = (lo: number, hi: number) => Math.exp(Math.log(lo) + (Math.log(hi) - Math.log(lo)) * rng.next());
const signed = (x: number) => (rng.next() < 0.5 ? -x : x);
/** The worst distance from Math over n draws. */
function worst(n: number, draw: () => [number, number], mine: (a: number, b: number) => number, theirs: (a: number, b: number) => number): number {
  let most = 0;
  for (let i = 0; i < n; i++) {
    const [a, b] = draw();
    most = Math.max(most, ulps(mine(a, b), theirs(a, b)));
  }
  return most;
}

/** Exact outputs, as bits (made with the functions as first written, 2026-11-25). */
const BITS: [string, number, number | null, string][] = [
  ['sin', 0.5, null, '3fdeaee8744b05f0'],
  ['sin', 1, null, '3feaed548f090cee'],
  ['sin', 2, null, '3fed18f6ead1b446'],
  ['sin', 3, null, '3fc210386db6d55b'],
  ['sin', 4.875, null, 'bfef93ee3c6a751b'],
  ['sin', 100, null, 'bfe03425b78c4db8'],
  ['sin', 100000, null, '3fa24daa9c527e96'],
  ['sin', 1700000, null, '3fe2468b4fe40abc'],
  ['sin', 1e+22, null, 'bfeb453ab76bf397'],
  ['sin', -7.5e+300, null, 'bfd91dacf7367bb9'],
  ['cos', 0.5, null, '3fec1528065b7d50'],
  ['cos', 1, null, '3fe14a280fb5068c'],
  ['cos', 2, null, 'bfdaa22657537205'],
  ['cos', 3, null, 'bfefae04be85e5d2'],
  ['cos', 7.0133, null, '3fe7d7d793b2905e'],
  ['cos', 100, null, '3feb981dbf665fdf'],
  ['cos', 100000, null, 'bfeffac3841b3da7'],
  ['cos', 883000000000000, null, 'bfebe598a8453eae'],
  ['cos', -1e+22, null, '3fe0be2cef01c8f4'],
  ['atan', 0.1, null, '3fb983e282e2cc4d'],
  ['atan', 0.5, null, '3fddac670561bb4f'],
  ['atan', 1, null, '3fe921fb54442d18'],
  ['atan', 2, null, '3ff1b6e192ebbe44'],
  ['atan', 10, null, '3ff789bd2c160054'],
  ['atan', -10000000000, null, 'bff921fb543d4de0'],
  ['asin', 0.1, null, '3fb9a49276037884'],
  ['asin', 0.5, null, '3fe0c152382d7366'],
  ['asin', 0.75, null, '3feb235315c680dc'],
  ['asin', 0.99, null, '3ff6de3c6f33d51d'],
  ['asin', -0.3, null, 'bfd380159e14f6ff'],
  ['acos', 0.1, null, '3ff787b22ce3f590'],
  ['acos', 0.5, null, '3ff0c152382d7366'],
  ['acos', 0.75, null, '3fe720a392c1d955'],
  ['acos', 0.99, null, '3fc21df72882bfd8'],
  ['acos', -0.3, null, '3ffe0200bbc96ad8'],
  ['acos', -0.9, null, '400586476251e745'],
  ['exp', -700, null, '00d14f2b0fb9307f'],
  ['exp', -3.5, null, '3f9eec1018e4ff66'],
  ['exp', -0.2, null, '3fea330ad6166159'],
  ['exp', 0.2, null, '3ff38add9e58ac8d'],
  ['exp', 1, null, '4005bf0a8b14576a'],
  ['exp', 3.5, null, '40408ec721396bdb'],
  ['exp', 700, null, '7f0d945df4f8ec8e'],
  ['log', 1e-300, null, 'c085963447f87fb5'],
  ['log', 0.001, null, 'c01ba18a998fffa0'],
  ['log', 0.5, null, 'bfe62e42fefa39ef'],
  ['log', 0.9999, null, 'bf1a3738d2cf1cc2'],
  ['log', 1.0001, null, '3f1a368d0657fcd4'],
  ['log', 2, null, '3fe62e42fefa39ef'],
  ['log', 10, null, '40026bb1bbb55516'],
  ['log', 1e+300, null, '4085963447f87fb5'],
  ['cbrt', -27.5, null, 'c00825b1b6bac03b'],
  ['cbrt', 1e-310, null, '2a7a9d1b0b5d7427'],
  ['cbrt', 0.001, null, '3fb999999999999a'],
  ['cbrt', 2, null, '3ff428a2f98d728b'],
  ['cbrt', 1000, null, '4024000000000000'],
  ['cbrt', Infinity, null, '7ff0000000000000'],
  ['atan2', 1, 2, '3fddac670561bb4f'],
  ['atan2', -1, 2, 'bfddac670561bb4f'],
  ['atan2', 1, -2, '40056c6e7397f5ae'],
  ['atan2', -1, -2, 'c0056c6e7397f5ae'],
  ['atan2', 3e-200, 1e+200, '0000000000000000'],
  ['pow', 0.0240913, 2.9783, '3eefcadf36885ba5'],
  ['pow', 4.44346, 2.77795, '404f7ff0a12f4c9d'],
  ['pow', 2, 0.5, '3ff6a09e667f3bcc'],
  ['pow', 10, -1.25, '3faccab8602d2696'],
  ['pow', 0.75, 3.5, '3fd761f7b40a80b0'],
];

describe('the sim’s own maths', () => {
  it('nothing in the sim computes differently on another machine: no approximated Math, no **, no locale, no clock', () => {
    const files = [...sources(path.resolve(__dirname, '../src/sim')), ...sources(path.resolve(__dirname, '../src/shared'))];
    expect(files.length).toBeGreaterThan(40);
    expect(files.flatMap(problems)).toEqual([]);
  });

  it('the guard sees what it should, and nothing in comments or strings', () => {
    const sample = [
      '// Math.sin(x) and 2 ** 3 in a comment',
      'const s = "Math.cos and Date.now()";',
      'const a = Math.sin(1) + 2 ** 3;',
      'const b = Math.sqrt(2) * Math.PI + Math.floor(b);',
      'const c = (1).toLocaleString() + Date.now() + Math.random();',
      'const d = { Date: 1 }.Date;',
    ].join('\n');
    expect(problemsIn('x.ts', sample)).toEqual(['x.ts:3 Math.sin', 'x.ts:3 **', 'x.ts:5 .toLocaleString', 'x.ts:5 Date', 'x.ts:5 Math.random']);
  });

  it('stays within an ulp of Math: sin, cos (at every size of angle), atan, atan2, asin, acos, exp, log, cbrt', () => {
    const n = 20000;
    expect(worst(n, () => [rng.range(-10, 10), 0], S.sin, Math.sin)).toBeLessThanOrEqual(1);
    expect(worst(n, () => [rng.range(-2e6, 2e6), 0], S.sin, Math.sin)).toBeLessThanOrEqual(1);
    expect(worst(n, () => [signed(logUniform(2e6, 1e300)), 0], S.sin, Math.sin)).toBeLessThanOrEqual(1);
    expect(worst(n, () => [rng.range(-10, 10), 0], S.cos, Math.cos)).toBeLessThanOrEqual(1);
    expect(worst(n, () => [signed(logUniform(2e6, 1e300)), 0], S.cos, Math.cos)).toBeLessThanOrEqual(1);
    expect(worst(n, () => [signed(logUniform(1e-12, 1e12)), 0], S.atan, Math.atan)).toBeLessThanOrEqual(1);
    expect(worst(n, () => [rng.range(-100, 100), rng.range(-100, 100)], (x, y) => S.atan2(y, x), (x, y) => Math.atan2(y, x))).toBeLessThanOrEqual(1);
    expect(worst(n, () => [rng.range(-1, 1), 0], S.asin, Math.asin)).toBeLessThanOrEqual(1);
    expect(worst(n, () => [rng.range(-1, 1), 0], S.acos, Math.acos)).toBeLessThanOrEqual(1);
    expect(worst(n, () => [rng.range(-740, 709), 0], S.exp, Math.exp)).toBeLessThanOrEqual(1);
    expect(worst(n, () => [logUniform(5e-324, 1e300), 0], S.log, Math.log)).toBeLessThanOrEqual(1);
    expect(worst(n, () => [1 + rng.range(-1e-3, 1e-3), 0], S.log, Math.log)).toBeLessThanOrEqual(1);
    expect(worst(n, () => [signed(logUniform(5e-324, 1e300)), 0], S.cbrt, Math.cbrt)).toBeLessThanOrEqual(1);
  });

  it('pow stays within a few ulps of Math over the normal range (about |y| ulps for a huge power; bases below 2^-1022, never met in play, are looser)', () => {
    expect(worst(20000, () => [logUniform(1e-3, 1e3), rng.range(-4, 4)], S.pow, Math.pow)).toBeLessThanOrEqual(8);
    expect(worst(20000, () => [logUniform(1e-2, 1e2), rng.range(1.25, 3)], S.pow, Math.pow)).toBeLessThanOrEqual(8);
    // Whole powers are multiplied: exact where the product is.
    expect(S.pow(3, 4)).toBe(81);
    expect(S.pow(2, -3)).toBe(0.125);
  });

  it('keeps Math’s special values: NaN, ±0, ±∞, ±1 and the edges of each domain', () => {
    const specials = [NaN, 0, -0, Infinity, -Infinity, 1, -1, 0.5, -0.5, 2, -2, 3, 1e-310, Math.PI, -Math.PI, 1e300, -1e300, 710, -746];
    const one: [string, (x: number) => number, (x: number) => number][] = [
      ['sin', S.sin, Math.sin], ['cos', S.cos, Math.cos], ['atan', S.atan, Math.atan], ['asin', S.asin, Math.asin],
      ['acos', S.acos, Math.acos], ['exp', S.exp, Math.exp], ['log', S.log, Math.log], ['cbrt', S.cbrt, Math.cbrt],
    ];
    for (const [name, mine, theirs] of one) for (const x of specials) expect(ulps(mine(x), theirs(x)), `${name}(${x})`).toBeLessThanOrEqual(1);
    for (const x of specials) {
      for (const y of specials) {
        expect(ulps(S.atan2(y, x), Math.atan2(y, x)), `atan2(${y}, ${x})`).toBeLessThanOrEqual(1);
        if (Math.abs(x) >= 2.2250738585072014e-308 || x === 0 || !Number.isFinite(x)) expect(ulps(S.pow(x, y), Math.pow(x, y)), `pow(${x}, ${y})`).toBeLessThanOrEqual(8 + (Number.isFinite(y) ? Math.abs(y) : 0));
      }
    }
    // Zero's sign kept where Math keeps it.
    expect(Object.is(S.sin(-0), -0)).toBe(true);
    expect(Object.is(S.atan2(-0, 1), -0)).toBe(true);
    expect(Object.is(S.cbrt(-0), -0)).toBe(true);
  });

  it('gives exactly these outputs, bit for bit (a change here changes every world)', () => {
    const fns = S as unknown as Record<string, (a: number, b?: number) => number>;
    const got = BITS.map(([name, a, b]) => [name, a, b, hex(b === null ? fns[name](a) : fns[name](a, b))]);
    expect(got).toEqual(BITS);
  });

  it('its bits of 2/π are fdlibm’s: recomputed by Machin’s formula (π = 16 atan 1/5 − 4 atan 1/239) in exact integers', () => {
    const W = BigInt(S.TWO_OVER_PI_BITS) + 256n;
    const atanInv = (k: bigint) => {
      const k2 = k * k;
      let power = (1n << W) / k;
      let sum = power;
      for (let n = 1n; power > 0n; n++) {
        power /= k2;
        const t = power / (2n * n + 1n);
        sum += n % 2n ? -t : t;
      }
      return sum;
    };
    const pi = 16n * atanInv(5n) - 4n * atanInv(239n);
    expect((2n << (BigInt(S.TWO_OVER_PI_BITS) + W)) / pi).toBe(S.TWO_OVER_PI);
    expect(S.TWO_OVER_PI.toString(16).slice(0, 12)).toBe('a2f9836e4e44'); // fdlibm's ipio2 begins 0xA2F983, 0x6E4E44
  });

  it('the exact helpers: squares, whole powers, lengths, powers of two and of ten', () => {
    expect(S.sq(1.5)).toBe(2.25);
    expect(S.powInt(2, 10)).toBe(1024);
    expect(S.powInt(0.85, 3)).toBe(0.85 * 0.85 * 0.85);
    expect(S.powInt(10, -2)).toBe(1 / 100);
    expect(S.hypot(3, 4)).toBe(5);
    expect(S.hypot(1, 2, 2)).toBe(3);
    expect(S.pow2(-3)).toBe(0.125);
    expect(S.pow2(1023)).toBe(2 ** 1023);
    S.POW10.forEach((p, k) => expect(p).toBe(Number(`1e${k}`)));
  });

  it('numbers in the sim’s words as before, without locale data: grouped, three figures, no −0', () => {
    expect([0, 1, 9.99, 99.95, 999.5, 56.5, 11134, 18183.4, 0.0123, -11134, 1234567].map(fmtMass)).toEqual(['0', '1', '9.99', '100', '1,000', '56.5', '11,100', '18,200', '0.0123', '-11,100', '1,230,000']);
    expect([3500, 1234567.4, -0.2, -1500, 0].map(fmtWhole)).toEqual(['3,500', '1,234,567', '0', '-1,500', '0']);
    // A grid's decimals from exact powers of ten, as before (0.005 → 3, 0.05 → 2, 0.5 → 1, 1 → 0).
    expect([onGrid(0.1234, 0.005), onGrid(0.1234, 0.05), onGrid(7.26, 0.5), onGrid(7.6, 1)]).toEqual([0.125, 0.1, 7.5, 8]);
  });
});
