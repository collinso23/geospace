# Geometrica game 01: working rules for Claude

A Homeworld-feel 3D observation game in the browser. Instrument ships find n-dimensional
objects (sightings) in a vacuum under real gravity, gather evidence, and deterministic rules
classify what was found. Humans play through the HUD; AI agents play the same game through
`window.geometrica`.

## Where things are

- **Start here:** read [design/GAME_01_STATUS.md](design/GAME_01_STATUS.md) whole. Before any
  work, say the objective and the one next priority as it carries them, and whether this session
  advances that or sets it aside. If it looks stale, say so.
- **The record:** [design/GAME_01_BRAINSTORM.md](design/GAME_01_BRAINSTORM.md) holds the
  decisions, by dated section (read the section you need);
  [design/GAME_01_HISTORY.md](design/GAME_01_HISTORY.md) holds what was built (search it; don't
  read it at the start).
- **Plans:** plan mode drafts a plan under `~/.claude/plans/`. Once approved it is copied to
  `design/GAME_01_<NAME>_PLAN.md`, the only copy from then on, and takes the progress notes. A
  finished plan moves to `design/done/`. Notes in older plans about keeping a pair are history.
- **The same layout for a later game:** a status file, a decision record, a history, plans with a
  `done/` folder, and the `close-step` skill.
- **The idea home** (`../geometrica-idea-home`) holds the wider Geometrica universe material
  (not canon; canon lives in its own repo). Never copy its transcripts, art or universe notes
  into this repo; leanings about the universe beyond this game stay in its
  `GAME_01_UNIVERSE_TIES.md`.

## Run

Node is at `C:\Program Files\nodejs` and on the PATH.

| Command | What |
|---|---|
| `npm test` | Vitest, all tests (about 20 s); `npm test -- tests/x.test.ts` for one file |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run check` | typecheck, tests and the golden guard: what the pre-commit hook runs when anything but documents has changed |
| `npm run sources` | the one-source audit (`tests/oneSource.test.ts`): game facts typed by hand, and the docs' pointers. Not in `npm test` or the hook: run it at the end of a session that changed code or docs, and at a step's close |
| `npm run probe -- <scenario>` | one world headless, each body's truth over time as JSON lines (a name, a scenario, spec or save file; `--seconds`, `--every`, `--only`, `--events`) |
| `npm run build` | typecheck, then a Vite build (the lab is left out) |
| `npm run dev` | dev server on 5173; in the desktop app use the preview config "game" (`.claude/launch.json`) |
| `npm run sweep` | 256 headless worlds over the gravity laws → `lab/sweeps/gravity.{json,csv,html}`; `-- ride`: 36 rides to their points → `lab/sweeps/ride.*` |
| `npm run headless -- <script.json>` | a scripted session, printing the chronicle and the log hash |

On Windows:
- Run a throwaway TypeScript snippet with `./node_modules/.bin/tsx -e '...'`; a multi-line
  `npx tsx -e` hangs.
- Write scripts with the Write tool, not a Bash heredoc: heredocs mangle backslashes.

## The code

- `src/sim/`: the authoritative simulation. Fixed 10 Hz ticks, deterministic and seeded
  (`rng.ts`); it never calls `Math.random` or reads a clock, and its maths comes from
  `math/strict.ts` (the same digits on every machine; `tests/strictMath.test.ts` refuses `Math`'s
  approximated functions in `src/sim` and `src/shared`). `world.ts` is the `World` core: it takes
  commands and runs the tick, and its switches hand each order to that order's file in `orders/`
  (its check, warning and application, and its step each tick); `world/` holds `World`'s other parts
  (sightings over time, evidence, the logbook, the lab, shared types). Each part's methods are
  installed on `World`'s prototype, so `this` is the world (step 12); `physics.ts` is Newtonian gravity with relativistic motion (light
  speed 100: nothing reaches it, clocks slow deep in a pull), tides and the galaxy's rim, in two
  layers, Realspace and the hidden Nullspace, which push each other where bodies in one layer pull
  (`layerFactor`; in the game since step 9b, rare and hidden); `unseen.ts` turns soundings into fixes; `kinds.ts`
  holds each kind of ship and structure, one definition each (its stats, the orders it takes, unit or
  structure; step 11c); `units.ts` holds orders and steering; `visibility.ts` is the masking layer. `universe.ts` holds the
  galaxies (each a `World`) on one clock, the gap beyond each rim and crossing (step 10c);
  `snapshot.ts` and `saves.ts` write the universe whole and read it back exactly, with the
  fingerprint chain; `pathAhead.ts` works out the path ahead from the player's own view (the client
  reads it).
- `src/server/`: the host, running the universe in a Web Worker as a stand-in server. It keeps the
  snapshot saves in IndexedDB (`saveStore.ts`) and never sends one to the page: they hold every
  hidden fact.
- `src/shared/protocol.ts`: **the only contract** between any client (the HUD or an agent) and
  the sim. `version.ts` holds `RULES_VERSION`.
- `src/client/`: rendering (three.js), input, the HUD, `agentApi.ts` (`window.geometrica`);
  `kinds/`, each kind's own file (its Ships page, hull, map icon and card controls).
- `src/content/`: the sector, the catalog of objects, the companion's lines.
- `src/client/lab/`, `src/sim/labView.ts`, `src/sim/scenario.ts`: the force lab, dev only
  (`?lab` on the dev server, `window.__lab`). Keep it out of the build (behind
  `import.meta.env.DEV`).
- `lab/scenarios/*.json`: hand-placed scenarios; each one is also a test
  (`tests/scenarios.test.ts`).

## Pillars (never trade these away)

1. **No maths required** to play.
2. **The game never lies:** a reading can be weak or wrong only if it says so.
3. **Humans and AI play the same game:** the same orders, the same view.
4. **Everything derived, not decorated:** plates, masses and motion come from the objects' data.
5. **Never give away information:** snapshots carry only what the player's ships can sense; no
   hidden spec reaches a `ServerMessage` or the agent API until a discovery reveals it.

## Rules

- **Physics stays grounded in real maths and physics.** Flag anything invented, and keep the
  invented premises to these two:
  1. **some ships are built heavy** (the Anchor and the Mothership);
  2. **negative weight**, in two forms: a hidden layer whose pull on ours is reversed (Nullspace),
     and, rarely, a body in our own layer whose weight is negative (from build order step 9; the
     lab has both; the game has Nullspace since step 9b, and rare negative weight since 10a). The layer's
     push is equal and opposite, with no runaways; a negative weight beside a positive one runs
     away with it.

  The map's edge is a world rule, not physics: a stand-in for a galaxy's pull (since step 10a a
  galaxy's rim: a steep pull, the same for every weight, with an escape speed), and inside it bodies
  coast with no galaxy-wide pull, a chosen simplification. World rules too (step 10c): orders and views
  reach units at once in any galaxy, as they already did across one (the player has no place in the
  sim; light delay is for what passes between players), and the gap between galaxies is a journey,
  simulated only for what travels. And the yard (step 11c): the Mothership turns stored energy into a
  built thing's weight, and ballast back into energy, exactly by E = mc². Matter from light is real
  (the Breit–Wheeler process, seen at Brookhaven in 2021), only not a ship at a time; no law is
  broken, and the books balance. Check physics changes with the lab scenarios, `npm run probe` and
  `npm run sweep` before asking the operator to judge them in play. When debugging physics,
  measure every combination with throwaway scripts before keeping a fix.
- **Rules version:** any change that alters sim outcomes bumps `RULES_VERSION`. Saves are
  command-log replays, so a bump means the operator's next load starts a fresh world; that is
  expected at this stage, so don't warn about it. `tests/golden.json` records the demo session's log hash per version: after a
  bump, and only once nothing else fails, add the new version's entry (the failing test gives
  it). Never edit an entry already committed; the guard refuses it.
- **The pre-commit hook** (`.githooks/pre-commit`, on through `core.hooksPath`) runs
  `npm run check`. It checks the working folder, not only what is staged, so commit whole files.
  When only documents differ from the last commit (`*.md`, and anything under `design/`, `docs/`,
  `.claude/` or `.githooks/`), it skips the tests and checks the docs' links instead
  (`.claude/skills/close-step/check-links.mjs`).
- **Refuse the impossible, warn the uncertain** (agreed 2026-12-08). An order is refused only when
  the rules make it impossible whatever happens: a ship following itself, a weight below zero held
  in orbit, a hold past its maximum, no charge to begin. An order that may fall short on amounts
  (charge, life left, time, distance, room in a store) goes ahead, with an honest warning in its
  reply's note and the chronicle, worked out from the player's own view; where that view can't
  tell (a sighting not weighed), the warning says so. Players learn from their mistakes, and agents
  read the same notes.
- **One source for every game fact** (agreed 2026-12-14): a fact the game defines (a name, a number, a
  level, a cost) is written once, in the sim (`src/sim/` or `src/shared/`), and everything that shows
  it (the HUD, the Ships pages, the agent help) reads it from there; an audit fails on a copy written by
  hand (`npm run sources`, at the end of a session and at a step's close, not on every commit). Docs point to where a fact lives rather than copy it, where they can. A copy that goes stale
  makes the game say something false (pillar 2).
- **A new command** touches: its type and doc comment in `protocol.ts`; its check, warning and
  application in its order's file under `src/sim/orders/`, each with a case in `world.ts`'s
  switches (refusing only the impossible, warning of the uncertain); an `Order` in `units.ts` if ships carry it; `orderView` in `visibility.ts`;
  the ship status and help table in `hud.ts`; input in `controls.ts`; the agent help in
  `agentApi.ts`; `docs/PROTOCOL.md`; README; tests.
- **A new kind** of ship or structure touches:
  - its name in `UnitKind` (`protocol.ts`);
  - its entry in `KINDS` (`src/sim/kinds.ts`);
  - its file in `src/client/kinds/`, listed in that folder's `index.ts` (its Ships page, hull,
    icon and card);
  - its own behaviour;
  - README, `docs/PROTOCOL.md` and tests.

  Each of its orders also takes the new-command checklist, and a structure's own orders never fly
  it.
- **Interface standards:** every panel and window is registered with the panel manager
  (movable, resizable, foldable; a panel that sets its own body's `display` does it only under
  `:not(.collapsed)`); a panel or window with sections uses `panel.section()` (they fold, and
  the fold is remembered with its layout); every key is rebindable in `keymap.ts` (mouse buttons
  are fixed); every control has a tooltip (`tip()` or `button(cls, text, tip)`); presentation
  values are settings (`ui/framework/settings.ts`).
- **Docs to keep in step:** `README.md`, `docs/PROTOCOL.md`, `docs/INSTRUMENTS.md`,
  `lab/README.md`, the logbook's Ships page (each kind's file in `client/kinds/`).

## New units and structures (the charter, agreed 2026-11-14)

Before proposing or building a new unit or structure, check it against all of these:
1. **A new verb:** it does something no existing unit or structure can. "More of" something is an
   upgrade (a booster for a signal tower), not a new one.
2. **One job:** if the job fits an existing unit's role, make it an order there instead (any heavy
   ship pulls by gravity, but placing a sighting that way is the Anchor's; sounding the rim is the
   Gravimeter's).
3. **Grounded:** it works by real physics or a real way of measuring, and takes its limits from
   that. Anything invented counts against the invented premises (see *Rules*).
4. **A decision with a cost:** where to put it, when to use it, what it spends (charge, lifetime,
   weight, slowness). No free power.
5. **It never perceives for you:** upgrades extend reach; the reading stays the player's.
6. **The same for humans and AI:** the same orders and `window.geometrica`, honest in what it
   reports, sensing only what it can (pillars 2, 3 and 5).
7. **Unit or structure:** a unit moves under its own power and takes orders; a structure is placed
   and works over a long time. Both feel gravity: a structure drifts unless held (in orbit round a
   system, say).

A unit or structure that passes still takes the new-command checklist (*Rules*) for each order.

## Testing in the browser

The operator plays in the desktop app's browser pane while Claude works, and their world is in
that origin's storage: the autosave, a snapshot the game's worker keeps in IndexedDB (saves from
before step 10c are in localStorage). So:
- Use the **`verify-in-browser` skill** (`.claude/skills/verify-in-browser/`): it follows these
  rules step by step, with helpers for screen points, clicks, drags and waits.
- Test only on the **`game-test` server (port 5174)**, in a tab at `http://test.localhost:5174`
  (add `?lab` for the lab), which has storage of its own. It runs beside the operator's `game`
  server (5173); never start, stop or restart theirs. Never navigate, reload or write storage in
  the operator's tab, and never copy storage values into it.
- The operator starts their server from the Browser pane's **Dev servers** menu (the pane must
  be open: Ctrl+Shift+B). Closing a pane's last tab closes the pane.
- **The operator watches** (agreed 2026-12-03, changed 2026-12-10): open the test tab behind
  whatever is in front, and leave their tab there. They watch from a tab at
  `http://test.localhost:5174/?watch`: it shows the test tab's world live and read-only, with a
  camera of its own or following the test tab's, and their clicks there give no orders. Behind,
  the test tab runs as it does in front (the world, timers, waits, the HUD, screenshots) and only
  draws slower: about 21 frames a second against 60 (measured 2026-12-10). Bring it to the front
  only to measure the frame rate, over their tab, then put theirs back; with no other tab open it
  is in front anyway. Leave a watching tab alone: it is theirs, and never ask them to close it or
  any tab of theirs. When the work is done, close the test tab.
- Drive checks through `window.geometrica` and `window.__lab`; read text before taking
  screenshots. Each script call stops at 45 s, so split long waits. A real mouse move over the
  pane cancels a synthetic drag.
- Code edits hot-reload the operator's tab: land a multi-file change in one write, so it reloads
  once (a scratch script of exact-match replacements does it).

## Working with the operator

- When asked to discuss first ("no code changes until we agree"), answer and wait. They reply to
  numbered points; give recommendations, not surveys.
- Plain language in everything they read. Ask before anything hard to undo.
- Commit only when asked; never push. One part per commit, plain-English messages. Never skip
  hooks. The git identity here is set locally ("Orion Collins").
- **What Claude may change without asking:** a *fix* (a wrong fact, a broken link, a stale
  number): do it and say so. A *tidy* (moving or reshaping docs without changing what they say):
  do it and report. A *rule change* (how we work or what the game promises: this file, the
  pillars, the charter, the `close-step` checklist) is different: propose it, say when it is
  Claude's own idea, and make it on the operator's yes. Claude may draft it fully, argue for it,
  and raise it again when there is new evidence. An idea outside today's job gets a line or two
  in the brainstorm's *Tabled* or *Open*, so it isn't lost.
- At the end of a step, use the **`close-step` skill** (`.claude/skills/close-step/`).
