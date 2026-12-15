// The docs point to where a fact lives (`RIDE.swing`) rather than copy it (CLAUDE.md › One source for every
// game fact; design/GAME_01_SCRUB_UNIFY_PLAN.md, part 2). This checks that each pointer names something
// real: a top-level declaration in src/sim, src/shared or src/content (exported or not), and each field after
// it a property written in that declaration. A file name in backticks (`CLAUDE.md`) is not a pointer.
// Plain Node, no packages: check-links.mjs runs it on a docs-only commit and at a step's close, and the
// one-source audit (npm run sources) at the end of a session.
import fs from 'node:fs';
import path from 'node:path';

/** The docs kept in step with the game (CLAUDE.md › Docs to keep in step). */
export const DOCS = ['README.md', 'docs/PROTOCOL.md', 'docs/INSTRUMENTS.md', 'lab/README.md'];
const SOURCES = ['src/sim', 'src/shared', 'src/content'];

const POINTER = /`([A-Z][A-Z0-9_]+)((?:\.[A-Za-z_]\w*)*)`/g;
const FILE = /\.(md|ts|mjs|js|json|html|csv)$/;

/** The text of a top-level declaration of `name`: from it to the next line that starts something new. */
function declaration(source, name) {
  const at = source.search(new RegExp(`^(?:export\\s+)?(?:const|let|function|enum|class|type|interface)\\s+${name}\\b`, 'm'));
  if (at < 0) return null;
  const rest = source.slice(at + 1);
  const end = rest.search(/\n(?![\s}\])])/);
  return end < 0 ? source.slice(at) : source.slice(at, at + 1 + end);
}

/** What is wrong with the pointers in `docs` ({file, text}), against the source texts given. */
export function pointerProblems(docs, sources) {
  const all = sources.join('\n');
  const problems = [];
  let checked = 0;
  for (const { file, text } of docs) {
    for (const m of text.matchAll(POINTER)) {
      if (FILE.test(m[0].slice(1, -1))) continue;
      checked++;
      const line = text.slice(0, m.index).split('\n').length;
      const decl = declaration(all, m[1]);
      if (!decl) {
        problems.push(`${file}:${line}  ${m[0]}: nothing in the source is called ${m[1]}`);
        continue;
      }
      const missing = m[2].split('.').filter(Boolean).filter((field) => !new RegExp(`(?<![\\w.])${field}\\??\\s*:`).test(decl));
      if (missing.length) problems.push(`${file}:${line}  ${m[0]}: ${m[1]} has no ${missing.join(', ')}`);
    }
  }
  return { checked, problems };
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : e.name.endsWith('.ts') ? [p] : [];
  });
}

/** The docs' pointers, checked against the source in `root`. */
export function checkPointers(root) {
  const docs = DOCS.filter((f) => fs.existsSync(path.join(root, f))).map((file) => ({ file, text: fs.readFileSync(path.join(root, file), 'utf8') }));
  const sources = SOURCES.flatMap((d) => walk(path.join(root, d))).map((f) => fs.readFileSync(f, 'utf8'));
  return pointerProblems(docs, sources);
}
