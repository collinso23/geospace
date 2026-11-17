# The force lab, round four: three panels, foldable sections, and new anomaly edits

> **Status (2026-11-05):** built, no rules change (still v23). Copied to `design/done/GAME_01_LAB4_PLAN.md`
> from `~/.claude/plans/yes-both-and-please-wiggly-turtle.md`; if the two differ, the newer wins.
> See *Progress* at the end. Follows `GAME_01_LAB3_PLAN.md`. The agreed design is in the brainstorm's
> *Force lab, round four*; the approved look is `design/done/GAME_01_LAB4_MOCKUP.html`.

## Context

The operator found the Force lab panel crowded: it mixes controls for one body, controls for the
whole sim, and information. A clickable mockup was approved ("perfect"). Agreed on 2026-11-05:

- **Three panels.** **Force lab** keeps its name, id and saved place: everything sim-wide.
  **Selected** is new: the selected body's numbers above its controls. **Bodies** stays as it is.
- **Foldable sections** become an inherited feature of the panel framework. Any panel or window,
  new or old, can use them, and each remembers its folds.
- **16× and 32× move to the top bar** while in the lab.
- **New anomaly edits:**
  - Weight becomes **Size**, with the weight it gives shown beside it;
  - **motion rates per kind**: radians a second, the turn time beside them, the catalogue's natural
    range shaded;
  - **exact position and velocity** as numbers;
  - **its clock**;
  - **Change kind**, which keeps the place, velocity, name and size.
- **Changing size, rates or kind clears what was learned about that sighting.**
- **Dropped from this round:** another sighting of the same object, and a fresh orientation.

## What does not change

- **The game.** `RULES_VERSION` stays 23 and `tests/golden.json` is untouched. Every new world
  method is lab-only. The golden hash proves the game's path is the same, including model
  building when a sighting has no motion edits.
- **Pillar 4: weight stays derived.** It is mass scale × size³ × the energy of its motion, and is
  never set on its own. Changing rates or kind changes the weight only through the motion.
- **Pillar 5.** Hidden truth stays in lab messages. The agent API is unchanged.
- **Panel ids.** `lab` and `labBodies` keep their ids, so the places you saved stay. Selected is the
  new id `labSelected`.

## Build order

Each part is one commit through the pre-commit hook, never pushed. Each part's edits land in one
write (the scratch `replace.mjs`), so an open tab reloads once. `lab/README.md` and
`docs/PROTOCOL.md` are kept in step in the same commit.

### 1. Foldable sections in the panel framework

**Panel** (`src/client/ui/framework/panels.ts`):
- **`panel.section(key, title, { folded?, tip?, summary? })`** returns `{ el, body, setSummary }`.
  - The header is a `button()`, so it has a tooltip ("Fold or open this section"), showing ▾ or ▸
    and the title.
  - Folded, the header shows a one-line summary (Laws: "G 1.00 · mass 0.150 · c ∞").
  - Sections can nest (Scatter's fields inside Add).
- **Fold state** is a new optional `PanelLayout.folds: Record<string, boolean>` (`layout.ts`),
  saved with the panel's layout through `saveLayout`. Reset layout forgets it.
  - Moving and resizing rebuild the layout with `anchorRect`, so both carry `folds` across. A small
    helper keeps the fields that aren't geometry.
- **`PanelSpec.tip`:** a tooltip on the title, used for Force lab's "Dev only" note.

**Styles** (`style.css`): `.gp-section`, its header, and `.folded > .gp-section-body { display:
none }`. These don't touch the body's own `display`, so whole-panel folding keeps working.

**Standing rule:** `CLAUDE.md`'s interface standards gain a line: "a panel with sections uses
`panel.section()`: foldable, remembered".

**Tests** (`tests/interface.test.ts`):
- folds survive a move, a resize and a storage round trip;
- Reset layout forgets them;
- the button-tooltip check still passes.

### 2. Force lab, in sections; 16× and 32× in the top bar

**Force lab** (`src/client/lab/lab.ts`), top to bottom, following the mockup:
- **Status, not foldable:**
  - the tour caption;
  - the speed warning ("asked 32×, running 9×");
  - tick · bodies · laws;
  - the gravity-sphere line;
  - Guided tour, Frame all, Selected, Bodies.
- **Scenario:** pick, Load, the note, Save as, Undo, Clear.
- **Time:** Step 1 tick, Step 1 s. Pause and the speeds are in the top bar.
- **Laws:** folded at first, with the summary line.
- **Add:**
  - the catalogue picker and Place…;
  - a nested **Scatter** section, folded at first, whose summary is "12 · ×0.5 to ×4 · scatter-1";
  - the Spawning switch.
- **View:** sphere of pull, free-fall paths, sphere ×, own pull, tides, every body, same scale,
  hidden truth.

**Top bar** (`src/client/ui/hud.ts`): with `deps.lab`, the speed buttons run `[...SPEEDS,
...LAB_SPEEDS]`. The tooltip reads "Lab only: 16× · [ and ] step through". The lab panel's own 16×
and 32× buttons go.

**Defaults** (they matter only on a first run or after Reset layout): Force lab on the left,
below Fleet.

### 3. The Selected panel

**`src/client/lab/selected.ts`** (new), a `SelectedPanel` class like `BodiesPanel`. Its
dependencies: `edit()`, `latest()`, `controls`, `hud`, `focus`, and the sphere tick callbacks.

**What it shows:**
- **Header:**
  - name and kind;
  - **Focus**;
  - "1 of 3" when several ships are selected;
  - "Nothing selected…" otherwise.
- **Truth:** the readout lines that leave Force lab (`describe()` and `orbitLine`), plus this
  body's sphere strength.
- **Place and velocity:** Push…, speed, Stop, and Orbit flat / upright, moved here.
- **Size and motion:** the Weight slider, renamed **Size**. It shows its size, with "weighs 54.7
  (×1.0 its kind at catalogue size)" beside it. The reach is the same: weight ×0.1 to ×10.
- **Footer:** sphere round this body (the Bodies tick, kept in step), and Remove (all selected,
  as now).
- **A ship:** Truth, its place, and the note "Kind, size, motion, velocity and clock are for
  anomalies: a ship with no orders uses its engines to hold still".

**How it updates:**
- The panel is rebuilt only when the selection changes. Numbers update four times a second.
- An input you're typing in is never overwritten.
- **Defaults:** Selected on the right under the Anomaly panel; Bodies beside it, to its left.

### 4. Exact place, velocity and the clock

**World** (`src/sim/world.ts`, lab section):
- `labSetPosition(id, pos)`, for a sighting or a ship;
- `labSetClock(id, seconds | null)`, which sets `life` and `lifeMax` (null lasts forever) and
  resets the fading warning. A clock that runs out fades the sighting as in the game: ships are
  released and it stays in the logbook.

**Lab contract** (`src/shared/lab.ts`):
- `LabEdit` gains `position {id, pos}` and `clock {id, seconds | null}`;
- `LabBody` gains `life?` and `lifeMax?` (when finite).

`applyEdit` (`src/sim/labView.ts`) refuses unknown ids and numbers that aren't finite.

**Selected:**
- position x, y, z (velocity x, y, z for anomalies), applied on Enter or leaving the box;
- **Clock:** a "lasts forever" tick, or minutes left.

**Tests** (`tests/labEdits.test.ts`):
- the tick keeps running;
- a moved ship keeps its order;
- a clock set to 30 s fades the sighting at 30 s and releases its ships;
- null makes it last;
- Save as keeps the clock.

### 5. Changing a sighting clears what was learned

**World:** a private `labForgetReadings(an)`, used by size, rate and kind changes:
- **its learned state:** evidence, discovery, the inconsistency flag, views, shadow history,
  survey best, basis and projection link are all reset;
- **its records:** its observations and discovery come out of `world.observations` and
  `world.discoveries`;
- **its logbook entry:** it gets a fresh one of its own (`logbook.unlink`), keeping its designation;
- **its hidden identity is dropped:** it's no longer the same object as its repeats, so it never
  auto-links with them;
- **its hologram view:** dropped from `labTruthViews`, so its truth is asked for again;
- **ships working it are released,** so no reading mixes the old object with the new.

**Messages and client:**
- a new lab-only `ServerMessage` `labForget {anomalyId}` (`src/shared/protocol.ts`), sent by the
  host after a clearing edit;
- the client store (`src/client/store.ts`) drops that sighting's observations and discovery;
- the lab drops its cached truth.

**Size** (`labResize`) now clears, as agreed. The Size section says "changing these clears its
readings".

**Tests:**
- after a quick scan and a resize: no observations for it, a fresh empty logbook entry, the same
  designation, no identity, and its ships released;
- other sightings' readings untouched.

### 6. Motion rates

**Rate table** (`src/sim/labRates.ts`, new, pure, shared by the lab client and the host):
- `catalogEntryFor(generator, params)`: the matching catalogue entry. Lorenz-96 is matched by N
  and tori by whether they have a faint direction.
- `rateSpecs(…)`: per kind, each rate's key, label, unit, reach and natural range (the entry's
  value × its `vary` range).

| Kind | Rates | Unit | Reach |
|---|---|---|---|
| 4D shapes | spin rate 1 (xy-plane), spin rate 2 (zw-plane) | rad/s | ×0.2 to ×4 |
| Lorenz-96 | forcing F | none | ×0.2 to ×4 |
| torus | rate 1, rate 2 | rad/s | ×0.2 to ×4 |
| 6-torus | faint direction | none | 0.01 to 1 |
| loop | loop rate | rad/s | ×0.2 to ×4 |

- **No faint at 0:** it stops just above 0, because at 0 the 6-torus becomes a 5-torus (its
  dimension changes), which is a change of kind.
- **Lorenz-96's N and timeScale aren't sliders.**
- **Caps** are wherever the tests show the 0.1 s step stops being accurate (see Tests).

**Keeping its place in its motion:**
- The models gain `takeMotion(from)`, which copies the state and the trail. These are `PhaseFlow`
  (torus and loop), `Lorenz96` and `RegularPolytope` (state only, since it has no trail).
- A rate change builds the model afresh with the new rates (`create.ts` `buildModel`, so its
  normalisation suits them), then takes the old model's motion. The weight follows from the new
  motion energy.

**Exact saves** (agreed: replaying with the new rates would rewrite its past):
- `AnomalyDef.motion?: { start: params; edits: { step, params }[] }` (`spec.ts`). `def.params`
  stays the current rates, which is what the reveal, evidence and lab truth read.
- `createModel` builds from `start` and replays its phase in 0.1 s steps. At each edit's step it
  makes the same change the live edit made, so a rebuilt sighting is identical.
- `scenarioFromWorld` and `sightingDef` (`src/sim/scenario.ts`) carry `motion`. Without it,
  nothing changes.

**World:** `labSetMotion(id, params)`:
- rates outside the reach are refused;
- it records the edit at its current step (`round(phase × 10) + tick − born`);
- it swaps the model and recomputes the weight;
- it clears what was learned (part 5).

**Lab contract:** `LabEdit` `motion {id, params}`.

**Selected:** one slider per rate under Size, as in the mockup:
- the natural range is a shaded band under the slider;
- the value shows beside it, with "one turn every 27 s" for rad/s rates;
- notes per kind: the faint threshold, the loop's 50 s watch, "Dimension: use Kind";
- changes apply when you let go, and each is one Undo step.

**Tests** (`tests/labMotion.test.ts`):
- **Place in motion and weight:** a 16-cell's change keeps its angles. Doubling both spin rates
  gives four times the weight; doubling one gives (ω₁′² + ω₂²) ÷ (ω₁² + ω₂²) times.
- **Exact saves:** a world with two rate edits, rebuilt from `scenarioFromWorld`, matches the
  original tick for tick for 300 ticks (positions, velocities, weights, model states).
- **Every catalogue kind at both ends of every slider** runs 10 minutes with a finite state and
  weight.
- **Ranges:** the faint slider never reaches 0, and out-of-reach rates are refused.

### 7. Change kind

**World:** `labChangeKind(id, entryIndex)`, which turns the sighting into that catalogue entry at
its base rates:
- **kept:** id, designation, place, velocity, size and radius;
- **rebuilt:** model, weight, and embedding and frame for its new dimension (the same seeded
  draws by id);
- **reset:** spin orientation; its motion is counted afresh (`born` = now, phase 0, no `motion`);
- **cleared:** what was learned (part 5).

**Lab contract:** `LabEdit` `kind {id, entry}`.

**Selected:** a **Kind** menu under the name, with the catalogue in plain labels ("16-cell",
"Lorenz-96 (N = 5)", "6-torus, faint"), then **Change**. The note says what's kept. The Place…
picker uses the same labels.

**Tests:**
- a 6-torus turned into a 16-cell keeps its place, velocity and size;
- its weight is the 16-cell's at that size;
- its dimension is 4 and its shadow casts;
- Save as and Load give the same 16-cell;
- a 16-cell turned into Lorenz-96 (N = 6) runs clean.

### 8. Records

- `design/GAME_01_BRAINSTORM.md`: the pin, the to-do and the round-four section's status.
- The plan pair `design/done/GAME_01_LAB4_PLAN.md` ↔ this file, with a progress note.
- `game-01-status.md` in memory.
- The mockup is kept as is.

## Files

| Area | Files |
|---|---|
| Framework | `src/client/ui/framework/panels.ts`, `layout.ts`, `src/client/style.css`, `CLAUDE.md` |
| Top bar | `src/client/ui/hud.ts` |
| Lab client | `src/client/lab/lab.ts`, new `selected.ts`, `bodies.ts` (defaults, sphere tick sync), `src/client/store.ts` (`labForget`) |
| Contract | `src/shared/lab.ts` (new edits, `LabBody` clock), `src/shared/protocol.ts` (`labForget`) |
| Sim | `src/sim/world.ts` (lab section), `src/sim/labView.ts`, `src/sim/scenario.ts`, new `src/sim/labRates.ts`, `src/sim/anomalies/{spec,create,flows,lorenz96,polytope24}.ts` |
| Tests | `tests/interface.test.ts`, `tests/labEdits.test.ts`, new `tests/labMotion.test.ts` |
| Docs | `lab/README.md` (rewritten for the three panels), `docs/PROTOCOL.md` |

**Reused, not rewritten:**
- `button()` and `tip()` (`tooltips.ts`);
- `saveLayout`, `LayoutStore` and `anchorRect`;
- `BodiesPanel`'s pattern;
- `describe()`, `orbitLine` and `circularOrbit` (`orbit.ts`);
- `weightFactor` (`weight.ts`);
- `controls.aimPoint` for Push;
- the edit and Undo machinery in `lab.ts` (`edit`, `remember`, `labScenario`);
- `logbook.unlink`;
- `runtime()`'s seeded embedding and frame;
- `buildModel` and `createModel`, and `anomalyMass`;
- `CATALOG_P2` and its `vary` ranges;
- the existing `labSaves` tick-for-tick test pattern.

## Verification

- **After each part:** `npm run check` (typecheck, all tests, golden guard unchanged), plus the
  part's own tests.
- **In the browser,** through the `verify-in-browser` skill, only on `game-test` (5174), in a tab
  of my own at `http://test.localhost:5174/?lab`, never in the operator's tab:
  1. Sections fold. A reload keeps the folds, and Reset layout restores them.
  2. 16× and 32× are in the top bar, and Force lab's sections match the mockup.
  3. Selected follows the selection: an anomaly, a ship (the note), nothing, three ships ("1 of
     3").
  4. Typing a position moves the body. A clock of 0.3 min fades the sighting.
  5. A quick scan, then a Size or rate change: the reading and logbook entry go, and the ship is
     released.
  6. Rate sliders: the weight follows, the turn time reads right, and the band shows the natural
     range. Undo puts the rates back.
  7. Change kind: 6-torus to 16-cell keeps its place, and the hologram is asked for again.
  8. A screenshot of the three panels for the operator.
  - Close my test tab and bring the operator's tab back to the front.

## Progress (2026-11-05)

All seven parts built, each through the pre-commit hook (330 tests, golden hash unchanged), and
checked in the browser on `game-test` in a tab of my own. Nothing pushed.

| Part | Commit |
|---|---|
| 1. Foldable sections in the panel framework | 6c52d8e |
| 2. Force lab in sections; 16× and 32× in the top bar | c6882d9 |
| 3. The Selected panel | f124e17 |
| 4. Exact place, velocity and the clock | 22e4b76 |
| 5. Changing a sighting clears what was learned | c26bff2 |
| 6. Motion rates, with exact saves | 13ae2f8 |
| 7. Change kind | fe4cbc7 |
| Fix: the Force lab panel starts beside Fleet, not under it | d69f025 |

**Checked in the browser:**
- sections fold, a fold survives a reload, and Reset layout restores the defaults;
- 16× and 32× are in the top bar and run;
- Selected follows an anomaly, a ship (with its note), nothing, and several ships ("1 of 5");
- a typed position moves the body, and a 0.05 min clock fades it;
- after a quick scan, a rate change clears the reading and the logbook entry and releases the
  ship in the middle of a deep scan;
- doubling one spin rate of a 16-cell takes its weight from 54.70 to 118.18 (×2.16, as the formula
  says), and Undo puts it back;
- a faint 6-torus changed into a 16-cell keeps its place, takes the 16-cell's rates, and its
  hidden truth is worked out again.

**Found along the way:**
- **Faint direction at 0** would make a 6-torus a 5-torus (its dimension changes), so the faint
  slider stops at 0.01: a 5-torus is a change of kind.
- **Sections rebuilt under one key** (the Selected panel rebuilds on each new selection) now
  replace their old selves, instead of piling up.
- **First-run places:** Force lab under a tall Fleet panel was hidden; it now starts beside it.
  On a narrow screen Bodies can still overlap it after Reset layout; places you save stay.

**Not checked in the browser:** the exact replay of rate changes and kind changes after Save as
and Load (covered by tests, tick for tick).
