# Tidy the agent docs (game 01), revised after reading geo

> **Status (2026-11-16):** approved and carried out the same day (see *Progress* at the end).
> This file is the only copy. It replaced a first draft written earlier that day, before the
> operator had Claude read the `geo` repo.

## Context

The docs Claude reads at the start of a session have grown heavy, and the status in them has
gone stale:

- The brainstorm's *Resume here* pin is 39 KB. It opens with October's status; "Next" is on
  line 270; it still says "rules are now version 24" (it is v36).
- Every plan is kept twice (25 in `design/`, copies in `~/.claude/plans/`), by rule.
- The status memory (16.5 KB) repeats the pin.

The operator then had Claude read the `geo` repo as a model. What that showed:

- Geo's split is right: a short **current-state** file read at the start, and a long record that
  is searched, not read. Its README gives the test: *start-of-session reading stays the same
  size however long the project runs.*
- The split alone is not enough: geo's own current-state grew to 12.9 KB, because it is
  refreshed rarely and nothing limits what goes in it.
- Geo's rule that the AI never drafts or argues for a change was more brake than help. Its
  change classes (fix, tidy, rule change) are the useful part.

**Outcome:** a status file of at most 60 lines that is rewritten at every step's close; history
and decisions in their own files; one copy of each plan; end-of-step chores as a checklist read
at the moment of use; and a plain rule for what Claude may change without asking.

## What changed from the first draft

1. Status moves out of the brainstorm into its own file, with a content rule and a size cap.
2. History gets its own file, added to at each step's close.
3. End-of-step chores become a `close-step` skill, with a link checker.
4. Each session opens by naming the next priority and whether today advances it.
5. Three change classes replace "ask about everything".

Unchanged: finished plans to `design/done/`, one copy per plan, the memory trim, the README
fixes, deleting only outside files that git already holds.

## Rule changes in this plan, and whose idea each is

Everything else here is a tidy. These five change how we work, so they need your yes:

| | Rule | Whose idea |
|---|---|---|
| R1 | One copy per plan: the `design/` file, once a plan is approved | Claude |
| R2 | Status in its own capped file, rewritten at each step's close | geo's, adapted by Claude |
| R3 | Each session opens with the objective, the one next priority, and whether today advances it | geo's |
| R4 | Change classes: fix, tidy, rule change | geo's classes, cut down after your point 7.2 |
| R5 | End-of-step chores as a `close-step` skill | Claude |

## The layout afterwards

```
design/
  GAME_01_STATUS.md            new: where we are, what is next (60 lines at most)
  GAME_01_BRAINSTORM.md        decisions, by dated section (about 117 KB, was 151 KB)
  GAME_01_HISTORY.md           new: what was built, oldest first, added to at each close
  GAME_01_BUILD_ORDER_PLAN.md  live plan
  GAME_01_NULLSPACE_PLAN.md    live plan (draft)
  GAME_01_DOCS_TIDY_PLAN.md    this plan
  done/                        23 finished plans and the round-four mockup
.claude/skills/
  verify-in-browser/           as now, plus four known limits
  close-step/                  new: SKILL.md and check-links.mjs
```

`CLAUDE.md` describes this layout once, so a second game can copy it. No template files until
there is a second game.

## The work, in order

### Part A: finished plans into `design/done/`

- `git mv` every `design/GAME_01_*_PLAN.md` except `BUILD_ORDER`, `NULLSPACE` and `DOCS_TIDY`
  (23 plans), plus `GAME_01_LAB4_MOCKUP.html`.
- Fix about 145 links with one scratch script of exact-match replacements: links from top-level
  files to moved files gain `done/`; links from moved files to top-level files gain `../`;
  `design/GAME_01_X` mentions of moved files become `design/done/GAME_01_X`.
- Finished plans' "saved as … and copied to …" header lines stay: they are history.
- In the two live plans' headers, replace the pair sentence with "this file is the only copy".

### Part B: split the brainstorm's pin three ways

From `design/GAME_01_BRAINSTORM.md` › *Resume here*:

1. **`GAME_01_HISTORY.md`** (new) takes the whole pin, word for word, except *Build order*:
   what was built step by step, the to-do list with items 1 to 18 struck through, the plans
   index, *Run it* and *State*. It sits under one heading, "Through build order step 8b (the
   brainstorm's pin, retired 2026-11-16)". Later closes add one dated entry each below it.
2. **`GAME_01_BRAINSTORM.md`** keeps its title (status line corrected), a two-line *Resume here*
   stub that points at the status and history files (old references still land), a new
   `## Build order` section holding the pin's *Build order* and *Reshaped 2026-11-14* word for
   word, and every dated section untouched.
3. **`GAME_01_STATUS.md`** (new) is the only fresh writing. Proposed text:

```markdown
# Game 01: status

> Rewritten at each step's close, never added to. 60 lines at most. It says where we are and
> what is next. What was built goes in GAME_01_HISTORY.md; decisions go in GAME_01_BRAINSTORM.md.

**Objective:** work through the build order (brainstorm › *Build order*, reshaped 2026-11-14).

**The one next priority:** build order step 9, Nullspace. Its lab stage (9a) is drafted in
[GAME_01_NULLSPACE_PLAN.md](GAME_01_NULLSPACE_PLAN.md): not yet reviewed or approved, nothing built.

**Where we are:** rules v36 (last rules change 77d5bad). Build order steps 1 to 8b are built.
Nothing is pushed.

**Waiting on you:**
- A review of the Nullspace lab plan (9a).
- The questions in the brainstorm's *Open — must be decided together*.

**After that, in order** (details in the brainstorm's *Build order*):
- 10. Two galaxies and one crossing (physics, ships, the second galaxy), then a playtest.
- 11. Building and the economy (a design round first).
- 12. Multiplayer elements.
- 13. The wider universe.
- 14. Technology to discover (tabled).

**Tabled or parked:** the End-of-Part-2 and Honest-AI playtests; calm triad flows; energy as a
resource (after the build order); AI players, hand-off and co-op. See the brainstorm's *Tabled*
and each topic's own section.

**Live plans:** [GAME_01_BUILD_ORDER_PLAN.md](GAME_01_BUILD_ORDER_PLAN.md) (the technical
guide), [GAME_01_NULLSPACE_PLAN.md](GAME_01_NULLSPACE_PLAN.md) (draft). Finished plans are in
`done/`, listed in [GAME_01_HISTORY.md](GAME_01_HISTORY.md).

**Known, left alone:** from a near-level side view, a right-click or Shift aim lands nowhere or
very far.

**Check back:** after step 10, look at whether this file stayed short and right (the docs tidy
of 2026-11-16).
```

### Part C: `CLAUDE.md`

- *Where things are*, replacing the first two bullets:
  - **Start here:** read `design/GAME_01_STATUS.md` whole. Before any work, say the objective
    and the one next priority as it carries them, and whether this session advances that or
    sets it aside. If it looks stale, say so.
  - **The record:** the brainstorm holds decisions (read the section you need); the history
    file holds what was built (search it; don't read it at the start).
  - **Plans:** plan mode drafts under `~/.claude/plans/`; an approved plan is copied to
    `design/GAME_01_<NAME>_PLAN.md`, the only copy from then on; a finished plan moves to
    `design/done/`. Pair notes in older plans are history.
- *Working with the operator*:
  - **What Claude may change:** a *fix* (a wrong fact, a broken link, a stale number): do it and
    say so. A *tidy* (moving or reshaping docs without changing what they say): do it and
    report. A *rule change* (how we work or what the game promises: this file, the pillars, the
    charter, the close checklist): propose it, say when it is Claude's own idea, and do it on
    the operator's yes. Claude may draft it fully, argue for it, and raise it again when there
    is new evidence. An idea outside today's job gets one or two lines in the brainstorm's
    *Tabled* or *Open*.
  - **At the end of a step:** use the `close-step` skill (replaces today's one-sentence list).
- Working notes from memory: two Windows notes under *Run* (`./node_modules/.bin/tsx -e`;
  write scripts with the Write tool, since Bash heredocs mangle backslashes); "measure every
  combination with throwaway scripts before keeping a fix" in the physics rule; "a scratch
  script of exact-match replacements" beside the one-write rule.

### Part D: the skills

- **New `.claude/skills/close-step/SKILL.md`**, about 40 lines, in this order:
  1. Rewrite `GAME_01_STATUS.md` inside its rule and cap.
  2. Add one dated entry to `GAME_01_HISTORY.md`: step, rules version, commits, what was built,
     the plan.
  3. Update the plan's progress note; if its step is built, `git mv` it to `done/` and fix links.
  4. Record new decisions in the brainstorm's dated section.
  5. Check the docs kept in step: `README.md`, `docs/PROTOCOL.md`, `docs/INSTRUMENTS.md`,
     `lab/README.md`, `ui/shipGuide.ts`.
  6. If sim outcomes changed: `RULES_VERSION` and the golden entry, as `CLAUDE.md` says.
  7. Run `check-links.mjs`.
  8. Memory: only if a working rule or a fact about the setup changed, plus the one status line.
  9. Report what changed and what was not checked. Commit only when asked.
- **New `.claude/skills/close-step/check-links.mjs`**: plain Node, no packages. It walks every
  relative markdown link and every `design/GAME_01_…` mention in `CLAUDE.md`, `README.md`,
  `design/**` and `.claude/skills/**`, and lists any whose target is missing. It sits beside the
  skill, as `helpers.js` does for `verify-in-browser`, and stays out of `npm run check`.
- **`verify-in-browser/SKILL.md` › *Known limits***, four notes from memory: test tabs can
  vanish between turns (check `tabs_context`); scale a point by frame width ÷ `innerWidth` for a
  real hover; pause before reading positions, and holograms are not in `getView`; check the
  server log after a multi-file write (a stale worker).

### Part E: memory and README

- `memory/game-01-status.md`: about a dozen lines: status lives in `GAME_01_STATUS.md`, the
  current step, the operator's focus. Fix its frontmatter; shorten its `MEMORY.md` line.
- One note becomes its own small memory: edits to `.claude/settings*.json` are refused unless
  the operator asks in so many words. Notes that repeat `CLAUDE.md` are dropped.
- Geo keeps its memory out of the auto-loaded folder to protect its blind audits. The game has
  none, so working notes stay in the auto-loaded memory.
- `README.md`: title "prototype 2 (part 1)" → "Geometrica · game 01"; "Forces (Step 7)" →
  "Forces"; the design-record line points at the status file, the brainstorm and `done/`.

### Part F: this plan and the outside folder

- Overwrite the first draft (`GAME_01_DOCS_TIDY_PLAN.md`) with this text and update its line in
  the plans index. Once the work is done, the `close-step` skill closes this plan like any other (a
  history entry, the plan to `done/`): its first real use.
- In `~/.claude/plans/`, delete the 26 files that are byte-identical to a committed design file,
  checking each against `git show HEAD:…` at the moment of deleting: the 23 partners (two of
  them the live plans' copies) and the 3 doubles. This is the only step that can't be undone,
  and it removes nothing git doesn't hold.
- Left alone: the four that differ (`save-your-old-plan-zany-gizmo.md`,
  `lets-go-with-a-wobbly-hanrahan.md`, `keep-those-open-questions-stateful-fiddle.md`,
  `yes-lab-first-please-sparkling-blanket.md`) and this session's two plan files.

## Not in this plan

- Routing by kind of session, roles, the experiment and audit lifecycle, the journal: geo's
  machinery for a different kind of work.
- Checking `README.md`, `docs/` and `lab/README.md` against the code.
- Geo's own stale current-state (it doesn't know game 01 exists, and points at
  `GAME_DEV/geometrica/`, now `geometrica-idea-home`). Refreshing it is your call, by geo's rule.
- `.claude/settings.json`: if you want `check-links.mjs` to run without a prompt, ask and one
  allow line is added.

## Checks

1. **Links:** `check-links.mjs` reports nothing missing.
2. **Nothing lost in the split:** every non-blank line of the old brainstorm is in exactly one of
   the three files (ignoring the `done/` added to links), except a short list shown to you: the
   title's status line and the old pin heading.
3. **The cap holds:** `GAME_01_STATUS.md` is 60 lines or fewer.
4. **Moves are moves:** `git status` shows 24 renames; `git diff -M --stat` shows only link
   edits inside them.
5. **Deletes are safe:** the hash check, with the list of what went and what stayed.
6. `npm run check` passes (no game code is touched).
7. **A cold start:** in the next session, Claude's opening statement matches the status file.

Doc and skill edits don't reload the operator's tab: none of these files is in the game's
module graph.

## Commits

Nothing is committed until asked. Suggested, one part each:
1. Move finished plans to `design/done/` (Part A).
2. Split the brainstorm's pin into status and history (Part B).
3. Working rules, the `close-step` skill, known limits and README (Parts C to F).

## Progress

**Carried out on 2026-11-16, all parts.** Committed as f2f7726 (the layout) and 7969090 (the
working rules and the skill).

- **Links:** `check-links.mjs` finds nothing missing. 101 links were fixed after the move (the
  estimate of 145 counted links between finished plans, which needed no change).
- **Nothing lost in the split:** of the old brainstorm's 1,446 non-blank lines, 6 were not
  carried over: its status line, the old pin heading, and the four-line bullet about this plan's
  first draft. The brainstorm went from 151 KB to 121 KB (with its new dated section); the history
  file is 35 KB.
- **The cap:** the status file is 37 lines.
- **Moves:** git sees 24 renames.
- **Outside folder:** 26 copies deleted, each matched to a committed file at the moment of
  deleting; 6 left (the four that differ and this session's two plan files).
- **`npm run check`:** passed (566 tests, the golden guard ok).
- **Still open:** check 7 (a cold start in the next session) and the look-back after step 10.

Three things beyond the letter of the plan:
- The build-order guide's line "save it as a pair" was brought in line with rule R1.
- The brainstorm gained a dated section, *Docs tidy and working rules*, recording what was
  agreed and the comparison with geo.
- Paths inside finished plans' old pair notes now point at `design/done/`, so every path in the
  docs leads to a file. The sentences themselves were left as they were.
