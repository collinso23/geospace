# Development tooling for Claude (game 01)

> **Status (2026-11-03):** built, except T7's two files, which wait on the operator (see
> *Progress* at the end). T1 and T2 were done with the move of the design record into this repo. Copied from
> `~/.claude/plans/geometrica-dev-tooling.md`; if they differ, the newer one wins. See also
> `GAME_01_BRAINSTORM.md` › *Development tooling*. Comes before the end-of-Step-7 playtest.

## Context

Claude builds the game, and keeps rediscovering the same things each session: where Node is, the
rules-version habit, how to test in the browser without touching the operator's world, how to
probe the physics. Six tools make that durable and quicker; a seventh (the sim MCP server) comes
at the honest-AI playtest.

## What the research found

1. **The folder a session starts in decides what loads.** Claude Code reads `CLAUDE.md` from the
   starting folder and the folders above it; ones in subfolders load when Claude touches a file
   there. Project settings (permissions, hooks), project skills (`.claude/skills/`) and project
   MCP servers (`.mcp.json`) also come from the starting folder. Sessions started in the idea
   home, and the game repo is a **sibling**, so nothing in the game repo loaded on its own (hence
   the move).
2. **Auto memory is kept per git repository** (`~/.claude/projects/<repo>/memory/`). Memory
   belonged to the idea home, so it was copied to this repo's with the move.
3. **Bridges between the two folders:**
   - a `CLAUDE.md` can import another file with `@path`, including one outside the project (asks
     once for approval; a declined import stays off). Imports load in full at start-up.
   - `permissions.additionalDirectories` gives a session access to another folder, so reads,
     edits and `cd` into the game repo stop prompting.
   - skills in an added folder are **unreliable**: several bug reports say
     `additionalDirectories` doesn't load them, and `--add-dir` loads them in some versions only.
     So skills belong in the starting folder.
4. **Size:** keep each `CLAUDE.md` under about 200 lines; longer ones are followed less well.
   Imports organize but don't save context. Skill bodies under 500 lines, with detail in
   supporting files that load only when read.
5. **Skills:** `.claude/skills/<name>/SKILL.md`, YAML front matter (`description` matters most:
   it decides when the skill loads), Markdown instructions below; supporting files and scripts
   sit beside it (`${CLAUDE_SKILL_DIR}`). Changes take effect without a restart.
6. **Permissions:** rules like `Bash(npm test *)`; a trailing ` *` also matches the bare command.
   In a compound command (`&&`, `|`, `;`) every part must be allowed. PowerShell rules have the
   same shape. Approvals saved with "don't ask again" go to `.claude/settings.local.json`. (In
   auto mode a classifier reviews actions instead of prompting, so the allowlist matters most in
   Manual mode.)
7. **MCP:** the TypeScript SDK is at 1.32.2 (`@modelcontextprotocol/sdk`, with `zod` 3.25+ or 4);
   a v2 is in beta with API changes, so pin 1.x. A stdio server must print nothing but protocol
   messages on stdout (logs go to stderr). On Windows, `npx` in `.mcp.json` fails to start
   (`npx.cmd` isn't spawned directly); call `node.exe` with the script instead, as the preview's
   `launch.json` already does. Test with the MCP Inspector.
8. **Git hooks on Windows:** hooks run in Git's shell, and fail when Node isn't on the PATH it
   sees (common with GUI clients). **Node is now on the PATH** in this machine's shells
   (`C:\Program Files\nodejs`), so a plain hook will find it. Memory's "not on the Bash PATH" note
   is out of date. A versioned hooks folder needs one local git setting (`core.hooksPath`);
   husky or simple-git-hooks set it for you but add a dependency.
9. **The golden replay hash** covers the world's structured log (commands, spawns, detections,
   observations, discoveries) and the rules version itself, **not** the chronicle's wording. So a
   rules bump always changes it, and only a change in outcomes (or in an observation's or
   discovery's recorded text) changes it otherwise. Vitest's `-u` would accept any change
   silently, which is what the guard should stop.

## Layout (decided: the game repo)

The game's design record moved into this repo's `design/`, and chats start here. Every tool lives
with the code, so no bridge between folders is needed, and memory moved too. The idea home keeps
the universe material.

```
geometrica-game-01/
  CLAUDE.md                     the working rules (T1, done)
  design/                       the brainstorm and the plans
  .claude/settings.json         the permissions allowlist (T7)
  .claude/settings.local.json   personal, not committed: e.g. read access to the idea home
  .claude/skills/verify-in-browser/   SKILL.md + helpers.js (T3)
  .githooks/pre-commit          typecheck + tests (T5)
  scripts/probe.ts              npm run probe (T4)
  tests/golden.json             the snapshot guard's record (T6)
  scripts/mcp.ts, .mcp.json     (later) the sim MCP server (T8)
```

## The tools

### T1. `CLAUDE.md` in the game repo (under 200 lines) · **done**
- **Run:** Node's path; `npm test`, `npm run typecheck`, `npm run build`, `npm run sweep`,
  `npm run headless`, `npm run probe`; the dev server via the preview config.
- **Map:** sim (`src/sim`, authoritative, deterministic, seeded; never `Math.random` or clocks),
  server stand-in (`src/server`, a Web Worker), client (`src/client`), the one contract
  (`src/shared/protocol.ts`), the masking layer (`src/sim/visibility.ts`), the agent API
  (`window.geometrica`), the lab (`?lab`, dev only).
- **Pillars:** no maths required; the game never lies; humans and AI play the same game;
  everything derived, not decorated; never give away information.
- **Rules:** every change to sim outcomes bumps `RULES_VERSION` and adds a golden entry (a fresh
  world for the operator, who is asked first); physics stays grounded in real maths and physics,
  anything invented is flagged and invented premises stay at one; scenarios in `lab/scenarios`
  are tests.
- **Checklist for a new command:** protocol type, validation, apply, the view
  (`visibility.ts`), HUD status, agent help (`agentApi.ts`), `docs/PROTOCOL.md`, the help table,
  README, tests.
- **Interface standards:** every panel movable and foldable, every key rebindable, tooltips on
  every control, presentation values as settings.
- **Browser testing:** only on `test.localhost:5173` (its own storage), never the operator's tab;
  use the verify skill.
- **Edits and commits:** apply multi-file edits as one batch (the operator's tab reloads once);
  one part per commit, plain-English messages; never push; never skip hooks.
- **Docs to keep in step:** `README.md`, `docs/PROTOCOL.md`, `docs/INSTRUMENTS.md`, `lab/README.md`.

### T2. Memory and the idea home · **done**
- Memory moved to this repo's memory folder, keeping status and project facts; the working rules
  are in `CLAUDE.md`. The idea home's memory points here.
- An idea-home `CLAUDE.md` for universe work is optional, later.

### T3. The browser-verify skill (`verify-in-browser`) · **done**
`SKILL.md` steps, with a `helpers.js` of snippets:
1. Open `http://test.localhost:5173` (add `?lab` for the lab) in a **new tab**; never navigate or
   front the operator's tab, and switch back to it if a new tab takes the front.
2. Load what the check needs (`__lab.load(name)`, `geometrica.setSpeed`, `geometrica.order`).
3. Check with text first (`geometrica.getView()`, `read_page`), screenshots for proof.
4. Known limits: each script call stops at 45 s (split long waits); a real mouse move over the
   pane cancels a synthetic drag; ships' screen positions come from their labels (shown when
   selected or zoomed out).
5. Close the tab when done; a closed last tab closes the pane, as it was.

`helpers.js`: find a ship's or sighting's screen point, dispatch a press-drag-release, wait for
a condition in game time.

### T4. The probe script (`npm run probe`) · **done**
`tsx scripts/probe.ts <scenario or spec.json> [--seconds 60] [--every 5] [--only id,id]`:
- a scenario name, a scenario file, or a spec file with laws, orders at given seconds and what
  to sample;
- prints JSON lines: tick, and for each body its position, speed, pull, strain and order;
  ships' engines for comparison; a summary at the end;
- runs the real `World`, no browser, no 45 s limit. Replaces the throwaway probe scripts.

### T5. Pre-commit check · **done**
`.githooks/pre-commit`: `npm run typecheck && npm test` (about 5 to 10 seconds). Turned on with
`git config core.hooksPath .githooks` in the game repo (a one-time local setting; needs the
operator's OK). I never bypass it.

### T6. Snapshot guard · **done**
Replace the golden `toMatchSnapshot()` with `tests/golden.json`, a record of rules version →
hash. The test fails unless the current version's entry matches. A changed outcome then needs a
rules bump and a new entry; `-u` can't wave it through, and old entries stay as history.

### T7. Permissions allowlist · **waiting on the operator**
In this repo's `.claude/settings.json` (committed): allow rules for the routine commands (tests,
type-check, build, probe, sweep, read-only git), gathered with the built-in
`fewer-permission-prompts` skill. Read access to the idea home names a personal folder, so it
goes in `settings.local.json`.

### Later: T8. The sim MCP server (at the honest-AI playtest)
`scripts/mcp.ts` on `@modelcontextprotocol/sdk` 1.x and zod, stdio, started with `node.exe`
(not `npx`), registered in `.mcp.json`. Two tool sets kept apart:
- **play:** new world, order, step, view, logbook, field guide, help: the masked player view
  only, the same as `window.geometrica`. The honest-AI playtest uses only these.
- **lab:** load a scenario, the hidden truth, probe, sweep: development only, never offered to
  a playing agent.

## Order of work

1. **Done with the move:** the record into `design/`, T1 (`CLAUDE.md`), T2 (memory).
2. **In a chat started in this repo:** check it loaded `CLAUDE.md` and memory, then T7
   (settings).
3. T6, then T5 (the hook runs the guard).
4. T4 (probe), then T3 (the skill can use the probe).
5. Check: the hook blocks a failing commit; the guard fails on an unbumped change; the skill and
   the probe run.
6. Record in the brainstorm and memory.

## Decisions (operator, 2026-11-03)

- **Pre-commit:** a plain versioned hook, switched on with `core.hooksPath` (no husky).
- **Snapshot guard:** simple and strict; a change in recorded wording also needs a rules bump.
- **Settings:** commit the allowlist (`.claude/settings.json`). Anything naming personal folders
  (such as a path to the idea home) goes in the uncommitted `settings.local.json`.

- **Where the record lives:** in the game repo (`design/`), and chats start here. The other
  option was to keep starting in the idea home with bridges between the folders. The universe
  material, and the brainstorm's leanings about the wider universe, stay in the idea home.

## Progress (2026-11-03)

Built in a chat started in this repo, from the implementation plan
`~/.claude/plans/keep-those-open-questions-stateful-fiddle.md`. The operator took every
recommendation: deny rules, history in the golden record, saves in the probe, the guard freezing
committed entries, and a commit per part once its checks pass. No rules change: still v18, hash
`7ea18ed9`.

- **T6** (ea68e97): `tests/golden.json` holds v1 to v18 from git history. That history shows two
  slips the guard would have caught: v2 (`aa3cfaff` → `bf06f1d4`) and v5 (`303214b9` →
  `a4c9841b`) each changed outcomes without a bump; the later hash is kept.
  `scripts/goldenGuard.ts` compares the staged record with HEAD's. `npm run check` runs the
  type-check, the tests and the guard. Checked: one changed tick in the demo fails with the bump
  message; an edited v18 entry, staged, fails the guard.
- **T5** (1de1ef2): `.githooks/pre-commit` runs `npm run check` (about 7 s), on through
  `core.hooksPath`. Checked: a failing test blocked a commit; every later commit went through it.
- **T4** (1f30ea6): `scripts/probe.ts` and `scripts/probeRun.ts`, tested in
  `tests/probe.test.ts`. A change from the plan: `orderView` isn't exported, and exporting it
  would have reloaded the operator's tab, so the probe makes its own short order label.
  **It found something:** in `gravity-tractor` the Anchor holding the flow's place doesn't hover
  beside it. It swings out to about 430 units, waits at rest, comes back at full speed, and the
  flow speeds up again after a minute (0.004 → 0.36 units/s by 120 s). The scenario's test checks
  only at 90 s, so it passes. Not decided; for the operator.
- **T3** (e744250): `.claude/skills/verify-in-browser/` (SKILL.md and helpers.js), a
  `game-test` preview config that opens on `test.localhost`, and `__geoDebug.screenOf(id)`.
  Checked for real: the server started on the test origin; the lab sandbox loaded; box-select,
  click-select and a move order through `window.geometrica` all worked; no console errors;
  the tab was closed and the server stopped, leaving the pane as it was. Changes from the plan:
  - the helpers send every pointer event to the canvas, because a release elsewhere counts as a
    click on a HUD panel;
  - the skill stops a server it started.

  Not checked: starting `game-test` while the operator's `game` preview is running. The skill
  doesn't start a server when one is already up.
- **T7, waiting on the operator.** The auto-mode safety check won't let a session write its own
  permission files, so the operator saves them. The `.gitignore` line for
  `settings.local.json` is in place. Choices made while preparing them:
  - git's read-only commands need no rules (Claude Code already allows them);
  - `npx vitest` and `npx tsc` are left out, because a package runner can run anything, so use
    `npm test -- <file>` and `npm run typecheck` instead;
  - `npm run sweep` is left out, because it writes into `lab/sweeps/`;
  - the browser pane's read-only tools are in.

  `.claude/settings.json` (committed):
  ```json
  {
    "permissions": {
      "allow": [
        "Bash(npm test *)", "Bash(npm run typecheck)", "Bash(npm run build)", "Bash(npm run check)",
        "Bash(npm run probe *)", "Bash(npm run headless *)",
        "PowerShell(npm test *)", "PowerShell(npm run typecheck)", "PowerShell(npm run build)",
        "PowerShell(npm run check)", "PowerShell(npm run probe *)", "PowerShell(npm run headless *)",
        "mcp__Claude_Browser__tabs_context", "mcp__Claude_Browser__read_console_messages",
        "mcp__Claude_Browser__find", "mcp__Claude_Browser__preview_list",
        "mcp__Claude_Browser__read_page", "mcp__Claude_Browser__get_page_text"
      ],
      "deny": [
        "Bash(git push *)", "Bash(git commit --no-verify *)", "Bash(git commit -n *)",
        "PowerShell(git push *)", "PowerShell(git commit --no-verify *)", "PowerShell(git commit -n *)"
      ]
    }
  }
  ```
  `.claude/settings.local.json` (not committed):
  ```json
  { "permissions": { "allow": ["Read(//c/Users/orion/GAME_DEV/geometrica-idea-home/**)"] } }
  ```
