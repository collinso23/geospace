# The force lab, round two: placing, pushing, weighing, 3D gravity, scatter, truth; and the wheel

> **Status (2026-11-04):** built, no rules change (still v23). Copied to
> `design/done/GAME_01_LAB_PLAN.md` from `~/.claude/plans/happy-doodling-token.md`; if the two
> differ, the newer wins. See also `GAME_01_BRAINSTORM.md` › *Force lab, round two*, and
> *Progress* at the end.

## Context

After the v23 playtest the operator asked for more from the force lab and reported one control
bug. Agreed on 2026-11-04, point by point:

1. **Placing objects:** aim them like a ship move instead of dropping them at the view centre.
2. **Controls for each anomaly:**
   - its own weight, set through its hidden size;
   - a **Push** (aim a direction, choose a speed, it coasts from there) and a **Stop**.
3. **Unlock everything present:** each sighting's panel and plate show its hidden truth,
   **behind a toggle**.
4. **Gravity in 3D:**
   - an upright gravity field and orbits in the plane facing the camera;
   - three scenarios: one object above another, an orbit on its edge, a vertical stack.
5. **Scatter:** random objects of varied weights placed through the whole sector, from a seed.
6. **The wheel during a move** should raise the spot in place, as Shift + right-drag does, not
   slide it along the line of sight. (The operator confirmed this reading.)
7. **More lab tools:**
   - a **Bodies** list as a full HUD panel;
   - **16× and 32×** time;
   - **Undo**;
   - an **orbit readout**, built now.
   - Height marks stay as they are.

## What does not change

- **No change to how the game plays.** Ticks stay 0.1 s, and nothing here alters a world's
  outcome, so `RULES_VERSION` stays 23. `tests/golden.json` is untouched, and the operator's
  world is kept.
- **The lab stays dev-only.** It loads only behind `import.meta.env.DEV` with `?lab`, and the host
  answers lab requests only on the dev server.
- **Hidden truth travels only in lab messages** (`labState`, and the new `labTruth`). The game's
  snapshots and the agent API never carry it (pillar 5).
- **No invented physics.** Push, Stop, Place and Weight set a starting state by hand (where a body
  is, how it moves, how big it is). After that, Newtonian gravity alone moves it.

## Build order

Each part is its own commit, made through the pre-commit hook once its checks pass, never pushed.
Each part's edits land in one write, so the operator's tab reloads once per part.
`lab/README.md` is updated in the same commit as each lab part.

### 1. The wheel raises the move's spot in place (game and lab)

**Today:** during a move (Shift held, or M mode), the wheel changes the height and slides the
marker along the line of sight to stay under the cursor (`controls.ts` wheel handler, from F3), so
the spot across moves away.

**After:**
- **A wheel turn keeps the spot across where it is** and raises or lowers it straight up or
  down, as a Shift + right-drag does. The marker then sits above or below the cursor.
- **The spot holds** while the cursor stays within the drag threshold (`mouse.dragPx`, a
  setting) of where the wheel was turned. Small hand jitter doesn't move it.
- **Moving the mouse past that** aims again across the new height, as after a drag: the marker
  comes back under the cursor.
- **Sending is unchanged:** a right-click (Shift-move) or a left-click (M mode) sends the ships
  to the held spot. A right-drag after scrolling still sets height on the same vertical line.
- **Z (match the anomaly's height)** gets the same treatment, since it is the same kind of height
  change. Strike this line if Z should stay as it is.

**How:**
- `MoveMode` gains `held?: { x, y }`, the pointer position at the wheel turn or Z press.
- The wheel and `snapMoveHeight` set `dy` and `held`, and no longer call `updateMoveGround`.
- `onMove` skips re-aiming while held and within the threshold, then clears `held`.
- A press clears `held`.

**Words:**
- the move hints in `hud.ts` ("wheel: raise or lower the spot");
- the help table row for 3D move;
- the `Controls` doc comment;
- `README.md` controls.

**Check:** in the test tab, with synthetic Shift + wheel events sent as Chromium sends them
(`deltaX`), in both Shift-move and M mode:
- `gizmo.final`'s x and z stay fixed while its height changes;
- a 2 px move keeps the spot;
- a 20 px move aims again;
- a right-click sends the order to the held spot (read through `window.geometrica`).

### 2. Undo, Clear and the Bodies panel (lab)

**Undo and Clear** (`lab.ts`):
- `reload(edit)` keeps the scenario as it stood before each edit, the last 20, and a Load counts
  as an edit too.
- **Undo** restores the latest kept one.
- **Clear** removes every anomaly and ship, and can be undone.
- Law sliders act live and are not edits; the README says so.

**Bodies panel** (new `src/client/lab/bodies.ts`):
- **A panel of its own:** registered with the panel manager (`id: 'labBodies'`, title Bodies),
  so it can be moved, resized and folded, and is remembered. It sits beside the Force lab panel.
- **One row per body:** its name, its kind, its weight and its speed. Anomalies come first,
  heaviest first, then ships. Rows refresh with the lab's truth four times a second; they are
  rebuilt only when the set of bodies changes, so a click never lands on a row being replaced.
- **Clicking a row** selects the body and brings the camera to it, as Focus does. The selected
  row is highlighted and follows selections made in the view.
- **Tooltips** on the rows and headers. The list sets its own `display` only under
  `:not(.collapsed)`.
- **No new keys,** like the Force lab panel. A **Bodies** button on the Force lab panel shows or
  hides it.

### 3. 16× and 32× (lab only)

- **Lab worlds marked:** `SectorDef` gains `lab?: true`, set by `scenarioSector`
  (`src/sim/scenario.ts`).
- **Host** (`src/server/host.ts`):
  - `setSpeed` allows up to 32 in a lab world, 8 elsewhere;
  - `MAX_STEPS_PER_ADVANCE` grows with speed (at least 8; about speed × 0.4, so 32× has room for
    a late interval). Nothing changes for the game at 4× and below.
- **Buttons:** the lab's Time row gets **16×** and **32×**, with tooltips. In the lab, the `[` and
  `]` keys step through them too (`stepSpeed` in `main.ts`).
- **Honest speed:** when the speed actually reached falls more than 10% short, the readout's first
  line says so: "asked 32×, running 24×: the computer can't keep up". It is measured from the
  ticks in `labState`.

### 4. Place, Push and Stop (lab)

**An aim mode the lab can borrow** (`controls.ts`):
- `aimPoint({ from, label, onPick })` is M mode with its own starting point and a callback in
  place of a move order.
- The disc follows the cursor at the start's height. Shift-drag or the wheel (part 1) sets
  height, and Z matches the selected anomaly's height. A left-click picks; a right-click or Esc
  cancels.
- With no ships involved, the gizmo shows no ship slots, and the readout measures from `from`.
- The hint line shows the label, e.g. "Place 24-cell: aim · wheel or Shift-drag for height ·
  click to drop · right-click cancels".

**Lab buttons:**
- **Place…** replaces "Add at view centre". It aims from the camera's focus. On a pick, the chosen
  object or ship is added there and selected; ships are still nudged clear of other ships.
- **Push…**, for the selected anomaly:
  - a speed field, in units/s (default 2);
  - an aim from the anomaly;
  - on a pick, its velocity points at that spot at that speed, and from then on it coasts.
- **Stop:** sets the selected anomaly's velocity to zero.
- All three rebuild through `reload`, so each can be undone.

### 5. Weight for each anomaly (lab)

- **The slider:** **Weight** for the selected anomaly runs from ×0.1 to ×10 on a log scale. The
  factor is against its kind at catalogue size: the first `CATALOG_P2` entry with its generator,
  or its own size if there is none.
- **The game's own rule:** weight = mass scale × size³ × motion energy. So the factor scales the
  hidden `size` and the apparent `radius` by ∛factor; the game keeps the two together. The radius
  also sets the inside-ball law, so a heavier object is also a wider ball.
- **While dragging,** the slider shows the weight it will give (exact, since weight ∝ size³). It
  is applied on release, as one rebuild that can be undone.
- **The readout** shows the weight both as a factor (×2.0) and as a number.

### 6. Orbit readout (lab)

- **The calculation:** a pure function in new `src/client/lab/orbit.ts`, a two-body estimate
  from relative position and velocity with μ = G(M + m). It gives whether the body is held or
  escaping, how long one turn takes, the closest and farthest distance, and the tilt from flat.
- **Around what:** the body that pulls on the selected one hardest, named in the readout.
- **What the readout says:**
  - held: "orbit about AN-12 (as if only these two): held · one turn 412 s · closest 180 ·
    farthest 260 · tilted 90°";
  - escaping: "escaping AN-12 · closest pass 120";
  - inside the other body: "inside AN-12: no orbit estimate".
  The readout says "as if only these two" so it never claims more than it is.
- **Tests** (`tests/orbit.test.ts`):
  - a circular orbit gives equal closest and farthest distances and Kepler's period;
  - an orbit over the top reads tilted 90°;
  - a fast pass reads escaping, with the right closest pass;
  - the estimate agrees with the period `two-body-orbit.json` measures.

### 7. Gravity in 3D: upright tools and three scenarios (lab)

**Upright field:**
- The field request in `LabOp` (`src/shared/lab.ts`) gains `axes?: [Vec3, Vec3]`; the default is
  flat, along x and z.
- `buildLabState` lays the grid along those axes, and `FieldView` draws on the same axes, which
  come back in `LabState.field`.
- Panel choice: **flat**, or **upright, facing the camera** (the camera's horizontal right and
  straight up).

**Orbits in any plane:** next to **Orbit the heaviest**, the same choice of plane.
- Velocity direction = normalize(n × r), where n is the plane's normal (up, or the camera's
  horizontal facing). The speed stays √(G·M/|r|).
- It gives the same result as today when the body is level with the heavy one.
- If r points along n, a toast says to turn the camera.

**New checks** (`src/shared/lab.ts`, `tests/scenarios.test.ts`):
- `staysOnLine { body, within }`: on every tick, it is never more than `within` sideways from the
  vertical line through its start.
- `returns { body, after, within }`: some tick after `after` seconds brings it back within
  `within` of where it began.
- `orbitPlane { body, around, normal, within }`: through the run, its orbit's plane (its angular
  momentum about `around`) stays within `within` degrees of `normal`.

**Scenarios:** numbers tuned with `npm run probe` first, each with a note saying what to watch.
- **`falls-from-above`:**
  - **setup:** a heavy, steady rigid shape at the centre (its weight doesn't wobble as a flow's
    does), and a light one 300 straight above, at rest;
  - **what happens:** it falls, slides through the middle, rises as far below, and falls back;
  - **checks:** `staysOnLine` for both, `returns` for the light one, and `stays` (small) for
    the heavy one.
- **`tilted-orbit`:**
  - **setup:** `two-body-orbit` stood on its edge: the same bodies and speeds, moving up and
    down instead of across;
  - **checks:** `kepler` within 2%, and `orbitPlane` with normal [0, 0, 1] within 1°.
- **`stack`:**
  - **setup:** three bodies in a vertical line, the outer two equal in weight and gap;
  - **what happens:** the middle one is pulled equally up and down and holds still, while the
    outer two fall in;
  - **checks:** `stays` for the middle one, `separation` shrinking for the outer pair, and
    `staysOnLine` for all three.

**Tour:** one new stop, "Gravity has no down", on `falls-from-above`, with the upright field on
(`tour.ts`).

### 8. Scatter (lab)

**The scatter itself:** a pure function in new `src/client/lab/scatter.ts`.
- **Count, lightest ×, heaviest ×, seed, drift** are its inputs.
- **Its own stream for each object,** `forkRng(seed, 'scatter/' + i)` (`src/sim/rng.ts`), never
  the browser's random numbers. So a seed always gives the same scatter, and raising the count
  keeps the first ones.
- **Kind:** a random `CATALOG_P2` entry, with its numbers varied the way the game varies them
  (reuses `objectTraits` from `src/sim/lifecycle.ts`).
- **Weight:** log-uniform between lightest and heaviest, times its catalogue weight, set through
  size as in part 5.
- **Place:** a point in the whole sector ball (`pointInBall`, `src/sim/lifecycle.ts`), clear of
  ships and of each other by twice the larger radius, with up to 400 tries each, as the game's
  spawner does.
- **Drift** (optional): a random direction at 0.5–1 u/s, the game's arrival speed.

**Panel row:** the five inputs and a **Scatter** button. Scatter adds to the world, so Clear
first to start empty; it can be undone.

**Saved:** `lab/scenarios/scatter.json` (seed `scatter-1`, 12 objects, no drift). It is held to
the standard checks every scenario passes: deterministic and finite.

**Tests** (`tests/scatter.test.ts`):
- the same seed gives the same scatter;
- every object is inside the sector and clear of the others;
- every weight falls within the range;
- one more object keeps the first ones unchanged.

### 9. Show hidden truth: a toggle (lab)

**A Show hidden truth checkbox** on the Force lab panel, off by default.

**What perfect instruments would record** (new `src/sim/labTruth.ts`):
- `labTruth(world, anomalyId)` works on `an.model.clone()`, with its own random streams
  (`forkRng(seed, 'lab-truth/' + id)`). The world, its sightings and its random draws are never
  touched, so a lab world still matches its test.
- It records:
  - **dimension:** a deep scan at quality 1;
  - **shadow:** the clearest of a seeded sweep of views, watched a full `WATCH_SECONDS` on the
    clone;
  - **dynamics:** a full probe at quality 1.
- **Grading:** the readings are graded by the same bars the world uses, then `classify()` gives
  the name the rules would reach, along with the label, equation, numbers, dimension and weight.
  To share the world's logic rather than copy it, `viewClarity` and the grading move out of
  `world.ts` into small pure helpers. That move changes no behaviour; the golden hash proves it.
- **Honest when short:** if even perfect readings leave it provisional, the truth says so and
  gives the reason.

**Messages:**
- `LabOp { type: 'truth', anomalyId }` is answered with
  `ServerMessage { kind: 'labTruth', anomalyId, truth }`, dev only, like `labState`.
- Documented in `docs/PROTOCOL.md`'s lab section.

**Showing it:**
- `lab.ts` asks once per sighting per lab world and keeps the answer until a new world loads.
- The HUD gets one hook, `setLabTruth(lookup | null)`.
- **Sighting panel:** a **Lab · hidden truth** block at its top: what it is, its equation and
  numbers, its dimension, its weight, and the name the rules give on perfect evidence.
- **The earned rows stay as earned;** the truth never fills them in.
- **Open plate:** drawn from the perfect readings, with a stamp across it, "LAB · HIDDEN TRUTH —
  NOT A DISCOVERY" (`PlateInput.stamp`, `plates/plate.ts`). The stamp is on downloads too.
- **Turning the toggle off** removes both.

**Tests** (`tests/labTruth.test.ts`):
- every catalogue kind's truth comes out confirmed, under its real label;
- a lab world stepped 600 ticks is identical, tick for tick, whether or not its truth was asked
  for;
- a plate given a stamp shows it.

### 10. Records (with the last part)

- **Brainstorm:**
  - the pin, status and to-do;
  - a short section on this round's decisions: the wheel reading, truth behind a toggle, height
    marks unchanged, 16×/32×.
- **Plan pair:** `design/done/GAME_01_LAB_PLAN.md` ↔ this file, with a progress note.
- **Memory:** `game-01-status.md`.

## Files

| Area | Files |
|---|---|
| Wheel, aim mode | `src/client/input/controls.ts`, `src/client/ui/hud.ts` (hints, help), `README.md` |
| Lab panel and tools | `src/client/lab/lab.ts`, new `bodies.ts`, `orbit.ts`, `scatter.ts`; `fieldView.ts`, `tour.ts`; `src/client/style.css` |
| Lab contract | `src/shared/lab.ts` (ops, checks, field axes), `src/shared/protocol.ts` (`labTruth`) |
| Sim side (dev only) | `src/sim/labView.ts`, `src/sim/scenario.ts`, new `src/sim/labTruth.ts`; small pure helpers out of `src/sim/world.ts` |
| Host | `src/server/host.ts` (lab speeds), `src/client/main.ts` (speed keys in the lab) |
| Plate | `src/client/plates/plate.ts` (stamp) |
| Scenarios | `lab/scenarios/falls-from-above.json`, `tilted-orbit.json`, `stack.json`, `scatter.json` |
| Tests | `tests/scenarios.test.ts`, new `tests/orbit.test.ts`, `scatter.test.ts`, `labTruth.test.ts` |
| Docs | `lab/README.md`, `docs/PROTOCOL.md`, `README.md` |

**Reused, not rewritten:**
- `closestOnVertical` and `climbLabel` (`aim.ts`);
- `pointInBall`, `objectTraits` (`lifecycle.ts`) and `forkRng` (`rng.ts`);
- `runSpatialAnalyzer`, `castShadow`, `readShadow`, `measureDynamics`, `sightingBasis`
  (instruments);
- `classify` and `revealFor`;
- `accelAt` (`physics.ts`);
- the panel manager's `register`, `tip()`, and the lab's `reload` / `now()` / `select`.

## Verification

- **After each part:**
  - `npm run check` (types, all tests, the golden guard); the golden entries must not change;
  - the part's own tests.
- **3D scenarios:** `npm run probe -- falls-from-above` (then `tilted-orbit`, `stack`) before the
  numbers are fixed, to read each body's path. Once saved, each runs as a test.
- **In the browser**, through the `verify-in-browser` skill, only on `game-test` (5174) at
  `http://test.localhost:5174/?lab`. Never in the operator's tab or on their server.
  1. Wheel: the gizmo check in part 1, in the game and the lab.
  2. Bodies panel: it moves, resizes and folds; a row click selects and focuses; Undo and Clear
     work.
  3. 32×: the tick count rises by about 320 a second, and the honest-speed line appears under load.
  4. Place, Push and Stop with height: the body lands at the aimed point and moves toward the
     aimed direction (read from `labState`).
  5. Weight: the readout's mass moves by the factor.
  6. Orbit readout on `two-body-orbit` and `tilted-orbit`.
  7. Upright field and orbit facing the camera.
  8. Scatter of 20, then Save as and Load gives the same world.
  9. Truth toggle: the panel block, a stamped plate, then off again.
  10. A screenshot of the upright field on `falls-from-above` to show the operator.
  - Test tabs are closed afterwards, and the pane is switched back to the operator's tab.

## Progress (2026-11-04)

All ten parts built, each through the pre-commit hook (289 tests; the golden hash unchanged), and
checked in the browser on `game-test`. Nothing pushed.

| Part | Commit |
|---|---|
| 1. The wheel raises the spot in place (Z too) | b0e6caf |
| 2. Undo, Clear, the Bodies panel (and tooltips on every lab control) | a0312f6 |
| 3. 16× and 32× | 28a6782 |
| 4. Place, Push, Stop (edits no longer reframe the camera) | 843db88 |
| 5. Weight for each anomaly | 09a592f |
| 6. Orbit readout | d8559f1 |
| 7. Upright field, orbits in any plane, three 3D scenarios, three checks, a tour stop | c9b977c |
| 8. Scatter, `scatter.json` (and edits keep the laws as they are) | 1ba623a |
| 9. Show hidden truth (grading moved into `src/sim/evidence.ts`, no behaviour change) | 45befd6, 2afbd6f |

**Found along the way:**
- **Fast passes gain energy at 10 ticks a second.** A body falling fast through another's middle
  gains a little energy each pass: about 2% over four swings in `falls-from-above`, +70% for a
  small dense ball, 0.02% at a tenth of the step. It's the fixed step, not the gravity law.
  **Left for now,** by the operator's call: a fix would change outcomes.
- **Older lab slips, fixed:** every edit rebuilt the world from the law sliders' rounded values
  (the laws drifted slightly), and **Orbit the heaviest** used only the heavy body's mass (so its
  orbits came out oval).
- **Perfect readings and the faint torus:** a perfect deep scan can still hear its faint direction
  at the edge. The truth then scans again 10 s on, up to five times, as the game advises.

**Not checked in the browser:** the honest-speed line. Even 45 bodies with free-fall paths ran
at the full 32×, so the worker never fell behind.
