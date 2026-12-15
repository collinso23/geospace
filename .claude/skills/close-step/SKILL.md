---
name: close-step
description: Close a finished step or plan in game 01. Rewrites the status file, adds the history entry, moves the finished plan to design/done/, and checks the docs and their links. Use when a step is built and checked, or when the operator says to close or record a step.
---

# Close a step

A step is closed once it is built and its checks pass. Do these in order. The aim: the next
session starts from a status that is right, and reads no more at its start than this one did.

1. **Status.** Rewrite `design/GAME_01_STATUS.md` (rewrite it, don't add to it): the objective,
   the one next priority, where we are in a line or two, what is waiting on the operator, the
   steps after that, the live plans. It never lists what was built, and it stays at 60 lines or
   fewer.
2. **History.** Add one dated entry at the end of `design/GAME_01_HISTORY.md`:
   `## YYYY-MM-DD: <the step>`, then the rules version, the commits, what was built in a few
   lines, and a link to the plan. Never edit an older entry.
3. **The plan.** Update its progress note. If its step is built, `git mv` it into
   `design/done/` and fix the links: in `design/` files, links to it gain `done/`; inside it,
   links to files left in `design/` gain `../`; mentions written as `design/GAME_01_…` become
   `design/done/GAME_01_…`.
4. **Decisions.** Record what was decided in `design/GAME_01_BRAINSTORM.md`, in the dated section
   it belongs to, or in a new dated section for a new topic. If the order of the steps changed,
   update its *Build order*.
5. **Docs kept in step.** Check each against the change: `README.md`, `docs/PROTOCOL.md`,
   `docs/INSTRUMENTS.md`, `lab/README.md`, the logbook's Ships page
   (each kind's file in `src/client/kinds/`).
6. **Rules version.** If sim outcomes changed: `RULES_VERSION` is bumped and `tests/golden.json`
   has the new entry (see `CLAUDE.md` › *Rules*).
7. **Links and the cap.** From the repo root, run
   `node .claude/skills/close-step/check-links.mjs`. It lists links whose target is missing and
   says whether the status file is within its cap. Then `npm run sources`, the one-source audit
   (`CLAUDE.md` › *One source for every game fact*): a new copy typed by hand is read from the source
   instead, and a count that fell is lowered in `tests/oneSource.test.ts`.
8. **Memory.** Only if a working rule or a fact about the setup changed. The status line in the
   memory index gets the new step.
9. **Report.** Tell the operator what changed and what was not checked. Commit only when asked;
   once the commits exist, add them to the history entry.
