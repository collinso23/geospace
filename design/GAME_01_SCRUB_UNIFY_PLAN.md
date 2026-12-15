# Game 01: scrub-unify, one source for every game fact (plan)

## Context

On 2026-12-14 we agreed a rule (`CLAUDE.md` › *One source for every game fact*): a fact the game
defines is written once, in `src/sim/` or `src/shared/`, and everything that shows it reads it. The
audit ([GAME_01_SCRUB_UNIFY_AUDIT.md](GAME_01_SCRUB_UNIFY_AUDIT.md), line numbers as of `de906d3`)
found about 160 facts typed by hand in the game's text, over 100 in the docs, and ship and upgrade
names typed about 270 times. Seven statements have already gone wrong (Lens's first line among them).

When done: the game's text reads every fact and name from the source, a test refuses a new copy, and
the docs point to the source rather than copy it. While it runs, step 12 waits; the main session's
design round (docs and an artifact only) can carry on.

**Decided (2026-12-14):** game text reads names too, not only numbers; docs keep names typed; the
HUD panels are fixed now, not left for step 12.

## Ground rules

- Nothing the sim does changes, so no rules bump. The replay log holds commands and events, not
  chronicle lines (though a few entries carry text, such as observations). The golden test is the
  check: if its hash moves, stop and find out why before going on.
- The words the player reads stay the same, except where they were wrong.
- Each part lands in one write (the operator's tab reloads once), passes `npm run check`, and is one
  commit, made when you say.
- Leave `CLAUDE.md`, the brainstorm and the status file alone: the main session is editing them.
- The parts run in order: 4 to 6 use part 3's helpers, and every part lowers counts in part 2's test.

## Part 1: fix what is wrong

| Where | Fix |
|---|---|
| `src/content/companionLines.ts:10` | the count from `START_FLEET.length`; drop the breakdown |
| `src/client/kinds/witnessFrame.ts:22` | drop "the weakest engines in the fleet" |
| `src/client/ui/economy.ts:18`, `src/client/agentApi.ts:320` | list the charges from every kind with a `charge` in `KINDS` |
| `docs/PROTOCOL.md:112`, `README.md:177` | add the Research Station |
| `docs/INSTRUMENTS.md:338`, `docs/PROTOCOL.md:252, 295` | point to `LIFE_01.lifetime`, `TOW_COST`, `RIDE.swing` |
| `README.md:107` | drop "ten" |
| `src/sim/units.ts:375–377` (a comment) | the tow is refused at 1.0, warned at `TOW.orbitShare` |
| `docs/PROTOCOL.md:419` | list all of `window.geometrica` |

## Part 2: the guard, `tests/oneSource.test.ts`

- Reads every string and template text in `src/client`, `src/sim` and `src/content` with TypeScript's
  parser, as `tests/strictMath.test.ts` does, so comments don't count. The lab is skipped.
- Fails on a kind name or upgrade label in prose, in any case, plural or possessive. The names come
  from `KINDS` and `UPGRADES` as it runs. The definitions themselves and bare ids (`'miner'`) don't count.
- Fails on a number with a unit (s, units, u/s, heat, spin, rhythm, points, ×, %, °), a grouped
  number (3,400), or a number word before one ("three minutes").
- **A ratchet while the work goes on:** today's count per file. A count that rises fails; one that
  falls asks to be lowered. At the end the counts are gone, and only named exceptions remain (file,
  text, why). An exception that matches nothing fails.
- Proves itself on a sample, as the strict-maths guard does.
- **Doc pointers:** a small module, `scripts/docPointers.mjs`, checks that every pointer such as
  `RIDE.swing` in the docs names a real export and field. `check-links.mjs` runs it (docs-only
  commits) and so does the test (code commits), so a rename in code can't leave a dead pointer.

## Part 3: the sim's own words (`src/sim`, `src/shared`, `src/content`)

- `src/shared/words.ts`: a kind's name, plural and possessive, and "a"/"an" (moved from
  `world.ts:1117`, and replacing the copy at `ui/economy.ts:296`).
- `upgradeWords` (`world.ts:4994`) becomes a `done(value)` sentence on each entry of `UPGRADES`
  (`research.ts`). The upgrades' `label` and `what` build the names they mention from `KINDS`.
- Names in the sim's messages from `KINDS`: `world.ts` (the lines in audit §5), `pathAhead.ts`,
  `fieldGuide.ts`, `companionLines.ts` and the unit names in `START_FLEET`.
- Name the numbers that have none, and export what the client copies: the Flow Probe's reach
  (bare `15`, `world.ts:1376`), "unexplained" at 2 × the error (`world.ts:4156, 4273`), the clarity
  history (`world.ts:112–113`), and the Miner's motion-to-form words (from `formOf`).

## Part 4: the agent help (`src/client/agentApi.ts`)

Template every fact and name from its source, as lines 316–328 and 373–374 already do (the topics
and sources are in audit §2). The layout stays; some lines wrap a little differently.

## Part 5: the Ships pages and cards (`src/client/kinds/`)

The same, per audit §4. Claims that can't be read ("fastest, strongest", "as much as its hull",
"two and three times") are worked out from `KINDS` and `UPGRADES`, or dropped.

## Part 6: the HUD and panels (`src/client/ui/`)

Per audit §3: `SCAN_MODES`, `TOW`, `TENDER`, `PATH_AHEAD.seconds` (also `framework/settings.ts:43`),
`TICK_HZ`, the clarity history, `YARD.rate`, `RESEARCH`, `KINDS` names, `SLOTS`, `SENSOR_DIM`.
Light speed comes from the world's own laws where the panel has them (`this.lightSpeed`), else
`LAWS_01.c`. Delete the tooltips that never show (`hud.ts:691–699`).

## Part 7: the docs

`docs/PROTOCOL.md` first (agents read it), then `README.md`, `docs/INSTRUMENTS.md`,
`lab/README.md`. A number the game defines becomes a pointer to its constant, or to
`geometrica.help()`, which now shows the live value. Names stay typed. A measurement with no source
("about 12 minutes" to cross) stays, marked as measured, or goes.

## Close

- The ratchet's counts are gone; the exceptions left are few, each with its why.
- `close-step`: the status file and history; this plan and the audit to `design/done/`. The status
  file is the main session's while its round is open, so close once its edits are committed.

## Verification

- Every part: `npm run check`. The golden hash unchanged shows the sim unchanged.
- Part 2: the guard's own sample (a typed name and a number with a unit fail; comments, ids and
  template parts pass); the pointer check fails on a made-up pointer in a sample.
- Parts 4 to 6: a test that the help and every Ships page show no `undefined` or `NaN`, and show a
  few source values (`YARD.maximum`, an upgrade's levels). Then `verify-in-browser` on the game-test
  server (5174): read `geometrica.help()`, the Mothership and Research Station pages, the Economy
  panel and a ship's card against the source.
- Part 7: `check-links.mjs` passes, pointers included.

## Progress

- **Part 1** (2026-12-14): done, not committed. Lens counts the fleet from the player's own view
  (`sector01.ts` can't be imported by the client: it holds hidden specs). Also fixed: the same stale
  charge list in `protocol.ts`'s comment and `lab/README.md:104`. New: `src/shared/words.ts`
  (`andList`, `upperFirst`). For part 2: `LIFE_01` isn't exported, so a doc pointer may name any
  top-level `const`. Committed as `4354da5`.
- **Part 2** (2026-12-14): done, not committed. `tests/oneSource.test.ts` holds today's counts:
  282 names and 75 numbers. The scanner itself is `scripts/oneSource.ts`. It sees only numbers with a
  unit, so "light speed 100" slips past: parts 4 to 6 work from the audit's lists, not only the counts.
  Two exceptions so far, both geometry in `ruleFamilies.ts`. The pointer check finds 17 pointers,
  all good. Committed as `9c78222`.
- **Part 3** (2026-12-14): done, not committed. The sim and content now type no names and no
  numbers (223 names and 74 numbers left, all in the page). Names come from `KIND_NAME` (`kinds.ts`); `words.ts`
  has `aOrAn` and `timesWord` (plurals and possessives are written inline, `${KIND_NAME.miner}s`).
  Each upgrade has `done(value)`. New names: `CLARITY_HISTORY` in `protocol.ts` (not in `world.ts`,
  which would pull the hidden content into the page), `PROBE.standoff`, `GRAVIMETER.sense.unexplained`
  and `eitherSide`, and `FORMS` in `mining.ts`. Visible change: "miner" and "parallax scouts" in
  four sim messages are now capitalised like the other names. The golden hash is unchanged.
  Committed as `bd86952`.
- **Part 4** (2026-12-14): done, not committed. The agent help reads all its facts and names (168
  names and 26 numbers left, none in the help). Sector 01's public rules (`LAWS_01`, `LIFE_01`
  without its recipe) moved to `src/content/rules01.ts`. This also fixed a leak: `kinds/parts.ts`
  imported `sector01.ts`, so the page's own script carried the hidden catalog (a build had
  "tesseract" 7 times in it; now none, only the server's worker). Named: `LIFE_SPREAD`,
  `CLOCK_SHOWN`, `AUTOSAVE_SECONDS`. `HELP` is exported for a test that checks it shows the source's
  values. Fixed on the way: the help said a ride warns past "half" its speed (the rule is
  `RIDE.throwShare`, 0.55), and named only the Witness Frame for signals. Committed as `5db7f95`.
- **The audit's timing** (the operator, 2026-12-14): it runs at the end of a session and at a step's
  close (`npm run sources`; `close-step` step 7), not on every commit; `npm test` and the hook skip it.
  The help's own checks moved to `tests/interface.test.ts`, and still run every time. The two slow
  game-world tests now have 40 s (`3ca6262`), so a busy machine no longer stops commits.
  Committed as `e5eedf8`.
- **Part 5** (2026-12-14): done, not committed. The Ships pages and cards read every fact and name
  (103 names and 14 numbers left, all in `ui/` and `input/`). Names went through a pass on
  TypeScript's parser that writes `KIND_NAME` and `aOrAn` into strings; part 6 can reuse it. Claims
  now worked out: the scouts are "fastest, strongest" only while `KINDS` says so; the Tender's store
  is set against its hull's weight; the Anchor's upgrades last "2 and 3 times as long". The crossing
  now gives its distance (`UNIVERSE.gap`) for "about 12 minutes"; the rim sounding's "about 3 minutes"
  is marked as measured, and is the audit's third exception. Committed as `e75b200`.
- **Part 6** (2026-12-14): done, not committed. The HUD, panels, settings and input read every fact
  and name; the audit finds no copies, so its ratchet list is gone (three named exceptions remain).
  The seven unused button tooltips were kept, reading the source, as the interface test wants a
  tooltip on every button. New: `HEIGHT_TICK` in `settings.ts`. Committed as `f377981`.
- **Part 7** (2026-12-14): `docs/PROTOCOL.md`, `README.md` and `docs/INSTRUMENTS.md` point to the source
  for the settings they copied (128 pointers, all checked); measurements stay, marked "(measured)" where
  they weren't. Left as they are: `INSTRUMENTS.md`'s classification thresholds and measured tables, and
  `lab/README.md` (dev only; most of its figures are lab measurements). Not committed.
