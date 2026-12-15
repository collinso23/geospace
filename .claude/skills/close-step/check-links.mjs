// Checks the docs' links and the status file's cap.
// Run from the repo root: node .claude/skills/close-step/check-links.mjs
//
// In CLAUDE.md, README.md, design/** and .claude/skills/** it lists:
//   1. relative markdown links whose target is missing;
//   2. plain mentions written as design/GAME_01_<NAME>.md (or .html) whose file is missing;
//   3. in the docs kept in step with the game, pointers to the source (`RIDE.swing`) that name
//      nothing there (scripts/docPointers.mjs, which tests/oneSource.test.ts runs too).
// Fenced code blocks are skipped. It also says whether design/GAME_01_STATUS.md is within its cap.
// It exits with 1 if anything is wrong. Plain Node, no packages.
import fs from 'node:fs';
import path from 'node:path';
import { checkPointers } from '../../../scripts/docPointers.mjs';

const root = process.cwd();
const STATUS = 'design/GAME_01_STATUS.md';
const CAP = 60;

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else if (entry.name.endsWith('.md')) out.push(p);
  }
  return out;
}

const files = ['CLAUDE.md', 'README.md', ...walk('design'), ...walk(path.join('.claude', 'skills'))]
  .filter((f) => fs.existsSync(f));

const problems = [];
let links = 0;
let mentions = 0;

for (const file of files) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  let inFence = false;
  lines.forEach((line, i) => {
    if (/^\s*```/.test(line)) { inFence = !inFence; return; }
    if (inFence) return;
    const where = file.split(path.sep).join('/') + ':' + (i + 1);

    for (const m of line.matchAll(/\]\(([^)\s]+)\)/g)) {
      const target = m[1];
      if (/^(https?:|mailto:|#)/.test(target)) continue;
      const clean = decodeURIComponent(target.split('#')[0].replace(/:\d+$/, ''));
      if (!clean) continue;
      links++;
      if (!fs.existsSync(path.resolve(path.dirname(file), clean))) {
        problems.push(where + '  link to a missing file: ' + target);
      }
    }

    for (const m of line.matchAll(/design\/(?:done\/)?GAME_01_[A-Z0-9_]+\.(?:md|html)/g)) {
      mentions++;
      if (!fs.existsSync(path.resolve(root, m[0]))) {
        problems.push(where + '  mention of a missing file: ' + m[0]);
      }
    }
  });
}

if (fs.existsSync(STATUS)) {
  const n = fs.readFileSync(STATUS, 'utf8').replace(/\n+$/, '').split('\n').length;
  if (n > CAP) problems.push(STATUS + '  is ' + n + ' lines; the cap is ' + CAP);
  else console.log(STATUS + ': ' + n + ' lines (cap ' + CAP + ')');
} else {
  problems.push(STATUS + '  is missing');
}

const pointers = checkPointers(root);
problems.push(...pointers.problems);

console.log(files.length + ' files, ' + links + ' links, ' + mentions + ' mentions and ' + pointers.checked + ' pointers checked');
if (problems.length) {
  console.log(problems.length + ' problem(s):');
  for (const p of problems) console.log('  ' + p);
  process.exit(1);
}
console.log('nothing missing');
