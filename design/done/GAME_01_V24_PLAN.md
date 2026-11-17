# Rules v24: no manual aiming, and reading ages

> **Status (2026-11-08):** built, rules v24. Saved as
> `~/.claude/plans/v24-no-manual-aiming.md` and copied to `design/done/GAME_01_V24_PLAN.md`; if the two
> differ, the newer wins.

## Context

After the v23 playtest (it went well: quick scans stay), the operator decided on 2026-11-08:

- **Remove manual aiming and Capture (C)**, for humans and agents alike (pillar 3: one game).
  The survey becomes the only way to take a shadow. **Just delete their tests**; don't repurpose
  them. Tests that only used hand-aiming as a step to get a reading switch that step to a survey,
  because they test other things.
- **Reading ages:** every reading shows how long ago it was taken. Display only: no rules change.
  (Layer 1 of *Readings that go stale*; layers 2 to 4 wait for the emergent ruleset discussion.)
- **Not in v24:** the fast-pass energy fix. It moved into the *gravity at scale* design.
- Removing two orders changes what a save can replay, so it is **rules v24** (a fresh world on the
  next load; expected at this stage).

The decisions are already written into the brainstorm, `CLAUDE.md` and `lab/README.md`
(uncommitted); part 0 commits them.

## What changes for the player

- **Gone:** the Anomaly panel's **Hold view** button, the six nudge buttons and **Capture** under
  the live shadow; the **C** key; **left-drag on a sighting** swinging its pair (it box-selects,
  as everywhere else); the cyan ghost stations shown while swinging; the wheel rolling the
  baseline mid-swing.
- **Stays:** Survey and Deep survey, the live shadow box (state, clarity meter, 30 s history strip)
  while a survey works, and everything a survey records.
- **New:** a quiet age beside each reading ("just now", "40 s ago", "4 min ago", "1 h 5 min ago"),
  in the Anomaly panel and in the logbook. Ages run on game time, the world's own clock.

## Build order

Each part is one commit through the pre-commit hook, never pushed. Part 1 lands in one write (the
scratch apply script), so an open tab reloads once.

### 0. Commit the recorded decisions

`CLAUDE.md` (no fresh-world warning), `design/GAME_01_BRAINSTORM.md` (pin, to-do, the new *Gravity
at scale and the long-form world* section, the four stale-reading layers),
`lab/README.md` (*Known limits*). No code.

### 1. Remove hand-aiming and Capture (rules v24)

**The contract** (`src/shared/protocol.ts`): drop the `positionPair` and `capture` commands. An
order view of a pair is always `projectionScan`. `RULES_VERSION` 24 (`src/shared/version.ts`).

**The sim:**
- `src/sim/world.ts`:
  - `validate` and `apply` lose both cases. They fall through to the existing `'unknown command'`
    refusal.
  - The pair branch keeps only the survey. It always starts from the clearest earlier survey view,
    or from where the scouts come in.
  - The "take up a view of" wording goes, and so does the "shadow is live" event, which only a
    hand-held view raised.
  - `pairAt`'s live-only option goes if nothing else uses it.
- `src/sim/units.ts`: the pair `Order` loses `issuedAs`, and `survey` becomes required (every pair
  surveys).
- `src/sim/visibility.ts`: `orderView` sends `type: 'projectionScan'`. A pair's progress is always
  the survey's.

**The client:**
- `src/client/ui/hud.ts`:
  - remove the Hold view button and its dispatch case, the `.nudges` buttons and Capture, and
    `positionPair` in `SLOT_OF_ORDER`;
  - `renderShadowView` and `activity` keep only the survey wording;
  - the hints lose the swing and capture lines;
  - the help table loses the swing row, and the Parallax Scouts line loses "Hold view: you aim them
    yourself".
- `src/client/input/controls.ts`: remove `viewDrag` (press, move, release and the wheel's roll),
  `viewGhost`, `nudgeView`, `capture` and the `capture` key case. The class comment's mouse list
  is updated.
- `src/client/input/keymap.ts`: remove the `capture` action (C is free) and the `swingView` mouse
  action. A saved binding for `capture` is simply ignored (`load()` reads only known actions).
- `src/client/render/overlays.ts` and `src/client/main.ts`: remove the ghost stations (`ViewGhost`,
  `ghostMarks`, `ghostLines`, the `ghost` argument).
- `src/content/companionLines.ts` and `src/client/ui/companion.ts`:
  - remove `pairLive` and its trigger;
  - `surveyMissed` drops "Or aim the pair yourself";
  - the stacked-points line says to survey again instead of "Swing the pair".
- `src/client/ui/shipGuide.ts` (the logbook's Ships page): the Hold view line goes.
- `src/client/agentApi.ts`: the help loses both orders. "positionPair on the pair takes over"
  becomes "a new projectionScan on the pair starts a fresh survey".

**Docs:**
- `docs/PROTOCOL.md`: the survey note.
- `docs/INSTRUMENTS.md`: the Positioning bullet now describes the survey's own positioning.
- `README.md`: the Parallax Scouts bullet. Hold view, the drag and C go.

**Tests:**
- **Deleted** (they test hand-aiming or Capture):
  - `session.test.ts` › *shadow puzzle orders* (both tests);
  - `puzzle.test.ts` › *the live shadow and its capture list only the points the view shows*, and
    *clarity history* (two hand-held views);
  - `visibility.test.ts` › *the live watch clock matches what a capture records…*;
  - `survey.test.ts` › the takeover half of *shows where it is to the player, and a hand on the
    view takes over* (the first half stays, retitled *shows where it is to the player*).
- **Switched to a survey** (they test other things):
  - `session.test.ts`: `findCleanView` and Capture in `careful()` become deep surveys (up to 3)
    until the shadow reads good;
  - `logbook.test.ts`: `cleanShadow` becomes deep surveys in the same way;
  - `probe.test.ts` › *starts a scenario after its first tick…*: its example order at 0 s becomes a
    `projectionScan`.
  - If a survey can't earn what a test needs (the loop's long watch, the tesseract's clean view),
    I'll say so rather than bend the test.
- **Updated:** `interface.test.ts` › the fixed mouse buttons, without `swingView`.
- **New:** one check that both orders are refused as unknown, for the HUD and agents alike.
- **Golden:** add the v24 entry to `tests/golden.json`, only once everything else passes. The demo
  session uses neither order, so its hash should match v23's.

### 2. Reading ages (display only)

- **The words:** a helper `ageWords(seconds)` in `src/client/ui/readingNotes.ts`: under 10 s "just
  now", then "N s ago", "N min ago", "N h M min ago". The age is (the latest snapshot's tick − the
  reading's observation tick) ÷ 10 Hz, from `store.observations` (the slot's `observationId`). With
  no observation in the store, no age is shown, never a guess.
- **Anomaly panel** (`hud.ts`): each earned row's label gets an age, with a tip ("How long ago this
  reading was taken, in game time. Things can change after they are measured."). The pooled
  "logbook: … from β" line gets its reading's age too.
- **Logbook** (`src/client/ui/logbook.ts`): `evidenceTable` shows each reading's age, through a
  small age lookup passed in from the store.
- **Style** (`style.css`): `.ev-age`, muted and small.
- **Agents** (pillar 3): the help says each observation has a `tick`, and `getView().tick` is now,
  so its age is the difference ÷ 10. That's the same age the HUD shows. No protocol change.
- **Docs:** README (the Anomaly panel and logbook show each reading's age), `docs/PROTOCOL.md`'s
  agent section.
- **Tests:** a new `tests/readingAge.test.ts` for `ageWords` (0, 9.9, 10, 59, 60, 3599, 3600,
  3900 s).

### 3. Records

- The brainstorm: the pin, to-do item 16 done, the commits.
- The plan pair: this plan to `design/done/GAME_01_V24_PLAN.md` and
  `~/.claude/plans/v24-no-manual-aiming.md`, with a progress note.
- Memory: `game-01-status.md`.

## Reused, not rewritten

- the survey (`src/sim/instruments/survey.ts`, `startSurvey`, `surveyStep`) and `capture()` in
  `world.ts`, which the survey still calls;
- `surveyWords` and `historyStrip` in `hud.ts`;
- the deep-survey helper pattern in `survey.test.ts` (submit, then step until the scouts are let
  go);
- `keymap.load()`, which already ignores unknown actions;
- `store.observations` for reading ticks.

## Verification

- **After each part:** `npm run check` (typecheck, all tests, golden guard). Before part 1's golden
  entry, `npm run headless` on the demo session to compare its log hash with v23's.
- **In the browser,** through the `verify-in-browser` skill, only on `game-test` (5174), in a tab
  of my own at `http://test.localhost:5174` (its world starts fresh on v24):
  1. The Anomaly panel has Survey and Deep survey, and no Hold view, nudges or Capture. The
     help and the Ships page say nothing about aiming by hand.
  2. C does nothing, and a left-drag over a sighting box-selects.
  3. A survey runs: the live shadow box shows its state, meter and strip, and records a reading.
  4. Ages appear beside readings, grow with game time (faster at 8×), and show in the logbook.
  5. `geometrica.order({type:'positionPair',…})` and `{type:'capture',…}` are refused.
  6. No console errors, plus one screenshot of the Anomaly panel as proof.
  - Then close my test tab and bring the operator's tab back to the front.

## Progress (2026-11-08)

All parts built, each through the pre-commit hook (347 tests, golden guard ok). Nothing pushed.

| Part | Commit |
|---|---|
| 0. The recorded decisions and this plan | ee947ae |
| 1. Remove hand-aiming and Capture (rules v24) | 343464c |
| 2. Reading ages | 5dd51ff |

**Found along the way:**
- **The demo's log hash did change** (57642f0f to ab1333e6), against this plan's guess: the log records the rules version. With that number put back to 23 the hash is v23's exactly, and the chronicle is identical, so the demo plays out the same.
- `scripts/probeRun.ts` also read `issuedAs`; a pair's order now reads `projectionScan` there.
- **Every switched test passed on deep surveys,** the loop's long watch and the tesseract's clean view included, so none was bent.
- **Deleted with the hand-aiming tests:** the end-to-end check that the live shadow lists only the points a view shows. The unit check of the same rule stays (`puzzle.test.ts` › *stacked corners arrive as one point*).
- **The logbook's ages tick in place** (`refreshAges`): it redraws only when its entries change, so an open window would otherwise have shown stale ages.

**Checked in the browser** (`game-test`, a tab of my own, closed afterwards; no console or server errors):
- the Anomaly panel has Survey and Deep survey, and no Hold view, nudges or Capture; Help and the Ships page say nothing about aiming by hand;
- `positionPair` and `capture` are refused as unknown commands, and the agent help has neither;
- with a pair at a sighting, a left-drag from the sighting drew the selection box, sent no command, and left the view and survey alone; C sent nothing;
- a survey runs with its state, clarity meter and strip, and records its reading;
- ages read right against the ticks (1,049 ticks: "1 min ago"), grow with game time, and tick on in an open logbook;
- the game itself (no `?lab`) starts a fresh world on v24.

**Not checked:** the operator's own world, which starts fresh on their next load.
