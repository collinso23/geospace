// One source for every game fact (CLAUDE.md; design/GAME_01_SCRUB_UNIFY_PLAN.md, part 2): finds the game
// facts typed by hand into the game's text, for tests/oneSource.test.ts. It reads only strings (TypeScript's
// own parser, so comments don't count) and finds two things in them:
//   - a name the game defines (a kind's name, an upgrade's label), in any case, plural or possessive;
//   - a number with a unit (10 s, 25 units, 3 u/s, 400 rhythm, 15%, ×0.4), a grouped number (3,400), or
//     a number word before a unit ("three minutes").
// A string with no space in it is a key, an id or a style, not a sentence: only a name written as a name
// (capitalised) counts there, and no number does.

import ts from 'typescript';

export interface Copy {
  /** "file:line". */
  at: string;
  kind: 'name' | 'number';
  /** What was typed. */
  found: string;
  /** The whole string it was found in. */
  text: string;
}

/** The literals that define a name: a kind's `name` (and its `role`) in kinds.ts, an upgrade's `label` in research.ts. */
const DEFINITIONS: Record<string, readonly string[]> = { 'src/sim/kinds.ts': ['name', 'role'], 'src/sim/research.ts': ['label'] };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** One pattern for every name, its words apart by any space, with a plural or possessive ending. */
export function namePattern(names: readonly string[], flags: string): RegExp {
  const alts = [...names].sort((a, b) => b.length - a.length).map((n) => n.split(/\s+/).map(escape).join('\\s+'));
  return new RegExp(`(?<![\\p{L}\\d_-])(?:${alts.join('|')})(?:s|’s|'s|s’|s')?(?![\\p{L}\\d_])`, flags);
}

const UNIT = String.raw`(?:s|seconds?|minutes?|hours?|units?|u/s²?|units/s²?|heat|spin|rhythm|points?|ticks?)`;
const WORDS = String.raw`(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|a hundred|half a|a quarter of a)`;
const NUMBER = new RegExp(
  [
    String.raw`(?<![\p{L}\d_.$#-])\d+(?:[.,]\d+)*\s${UNIT}(?![\p{L}\d_])`, // 10 s, 3,400 heat, 2.5 u/s
    String.raw`(?<![\p{L}\d_.$#-])\d+(?:\.\d+)?\s?[%°×](?![\p{L}\d_])`, // 15%, 30°, 2×
    String.raw`×\s?\d+(?:\.\d+)?`, // ×0.4
    String.raw`(?<![\p{L}\d_.$#-])\d{1,3}(?:,\d{3})+(?![\d])`, // 3,400
    String.raw`(?<![\p{L}])${WORDS}\s+(?:seconds?|minutes?|hours?|units?)(?![\p{L}])`, // three minutes, half a unit
    String.raw`(?<![\p{L}])(?:two|three|four|five|ten)\s+times(?![\p{L}])`, // four times as long
  ].join('|'),
  'giu',
);

/** Every piece of string text in a source, with its line: literals and the text parts of templates. */
function strings(file: string, text: string): { line: number; text: string }[] {
  const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const defines = DEFINITIONS[file];
  const out: { line: number; text: string }[] = [];
  const visit = (node: ts.Node): void => {
    // Module paths and string types are code, not text.
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isLiteralTypeNode(node)) return;
    const isText = ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node);
    if (isText) {
      const p = node.parent;
      const key = ts.isPropertyAssignment(p) && p.name === node; // { 'anchor': … }
      const definition = !!defines && ts.isPropertyAssignment(p) && p.initializer === node && ts.isIdentifier(p.name) && defines.includes(p.name.text);
      const element = ts.isElementAccessExpression(p) && p.argumentExpression === node; // KINDS['anchor']
      if (!key && !definition && !element) out.push({ line: src.getLineAndCharacterOfPosition(node.getStart()).line + 1, text: (node as ts.LiteralLikeNode).text });
    }
    ts.forEachChild(node, visit);
  };
  visit(src);
  return out;
}

/** The facts typed by hand in one source file. `names`: every name the game defines. */
export function copiesIn(file: string, text: string, names: readonly string[]): Copy[] {
  const prose = namePattern(names, 'giu'), proper = namePattern(names, 'gu');
  const found: Copy[] = [];
  for (const s of strings(file, text)) {
    const sentence = /\s/.test(s.text);
    for (const m of s.text.matchAll(sentence ? prose : proper)) found.push({ at: `${file}:${s.line}`, kind: 'name', found: m[0], text: s.text });
    if (sentence) for (const m of s.text.matchAll(NUMBER)) found.push({ at: `${file}:${s.line}`, kind: 'number', found: m[0], text: s.text });
  }
  return found;
}
