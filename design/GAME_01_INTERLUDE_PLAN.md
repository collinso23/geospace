# Geometrica game 01 — interlude plan (between Part 2 Steps 5 and 6)

> **Status (2026-10-29):** approved and **done**: Step 1 d956054, Step 2a 482a444, 2b e655243, Step 3a f7c72ad, 3b 5b9fa1b, 3c 9244b87, 3d b8d2686, 3e 3dc2f95, 3f 3785960, 3g 5747837. 3f and 3g were playtested (2026-10-29): **the interlude is done.** Part 2 resumes at Step 6. Copied from
> `~/.claude/plans/save-your-old-plan-zany-gizmo.md`, the approved plan. If they differ, the
> newer one wins. Part 2 resumes at Step 6 of [GAME_01_PART_2_PLAN.md](GAME_01_PART_2_PLAN.md).


## Context

The Step 5 playtest (2026-10-28) turned up three problems:
- **Aiming doesn't matter.** A capture became good by waiting, not by finding a good view.
- **Linking is a chore.** Two confirmed sightings of the same object sit in separate entries, so the counts are inflated (9 of 10 instead of 7 of 8). The link chooser shows no names, and linking only works from the map.
- **The UI is fixed.** Panels can't move or resize, the mouse can't be rebound, and there are no settings. The operator wants a scalable framework now, because more panels are coming.

The operator chose:
- **Puzzle:**
  - A: one fair, stricter clarity bar.
  - B: muddy views can give wrong flow readings.
  - E: a clarity history strip.
  - **Difficulty:** about 1 view in 3 reaches the bar.
- **Linking:** auto-link confirmed sightings of the same object, plus names in the chooser and linking from the logbook.
- **Interface:** the overhaul happens now.
- **Saves:** start a fresh world. Older saves keep being refused.

**What exploring the code showed:**
- **Flow readings ignore the view.** `readShadow` (`src/sim/instruments/projection.ts`) decides "closes / never repeats" from the hidden n-D trail, not from the shadow.
- **The flow survey numbers are wrong.** `scripts/clarity-survey.ts` advances flows in big jumps, so its flow results don't match real play.
- **The meter's colours are hard-coded.** `hud.ts` uses 0.8 and 0.3 for every shape. A flow already graded good still shows amber between 0.5 and 0.8.
- **Panel rebuilds would destroy drag handles.** Fleet, Chronicle and Anomaly rebuild their own title rows. Fleet decides when to rebuild by counting its children.
- **The mouse is hard-coded.** Every mouse behaviour is fixed in `controls.ts`, and the mouse wording in hints, help and Lens lines is too.
- **There's no settings store.** Every tunable is a module constant.

**The old plan is safe.** Part 2 stays in `~/.claude/plans/okay-thank-you-for-cheeky-book.md`, with a copy in the idea home as `GAME_01_PART_2_PLAN.md`. It is paused after Step 5 and resumes at Step 6 once this interlude is done.

**Delivery:** one commit per step in the game repo, nothing pushed. The idea-home docs are updated with each step.

---

## Step 0 · Save the old plan, pin the interlude (idea home, no game code)
- **Pause both copies of the Part 2 plan.** Add one status line at the top of each: "Paused after Step 5 (2026-10-28) for the interlude; resume at Step 6."
- **Copy this plan** into the idea home as `GAME_01_INTERLUDE_PLAN.md`.
- **Update the `GAME_01_BRAINSTORM.md` pin:**
  - "Still to do" becomes: interlude Steps 1–2, the interlude playtest, then Part 2 Step 6 onward.
  - Record the decisions above.
  - Close the open item "how hard the shadow puzzle should be" with A + B + E at 1 in 3.
  - Add the interface principle (Step 2) to the cross-cutting rules.
- **Update the memory file** `game-01-brainstorm.md` with the new status and next step.

## Step 1 · Rules v5: auto-linking and the shadow puzzle (one commit)
**Done (d956054).** Built as planned, with these changes the survey forced:
- **B, how a crowded view misleads:** reading the closure from the shadow (as planned) gave
  misreads unrelated to clarity (correlation ≈ 0), even in clear views. Built instead: from a
  clear view the pair reads the path truly; from a crowded one, strands closer than the typical
  strand gap × (1 − clarity ÷ 0.8) blur together, so a near miss looks like a return. Survey:
  crowded views mislead calm tori 33–52% of the time, chaotic flows about never; no clear
  view reads wrong.
- **A, rigid clarity:** "closest pair ÷ typical spacing" read near-collapsed symmetric views as
  perfectly clear, so the reference is the shadow's spread ÷ √(points seen). One meter bar
  (0.8) for both families; clear shares 25–46% per object (median about 1 in 3).
- **UI:** sightings kept together by two confirmations show link/unlink disabled, with why.
- **Old saves:** a neutral "played under rules vN" message; a dev resume of one says "A new
  world has started."
- **Test helpers:** the view sweeps never advanced a tick after re-aiming (hidden by the old
  lenient bar); fixed.

- `RULES_VERSION` becomes 5 (`src/shared/version.ts`). Older saves are refused, by design.
- Check that the client then starts a fresh world and says why.

### 1a · Auto-linking: confirmed sightings file themselves
The hook goes in `World.evaluate()` (`src/sim/world.ts`), right after a `confirmed` classification.

**Matching**
- "Same object" means the same hidden `identity`. An undefined identity never matches, which protects FIXTURE_01 and FIXTURE_02.
- In the catalogue, confirmed titles map one-to-one to identities (a test guards this). An auto-link therefore tells the player nothing beyond what the two confirmations already say.

**What happens on confirmation**
- **Another sighting is already confirmed as the same object:** merge the newly confirmed sighting's whole entry into that sighting's entry. The player's own guesses come along. Members confirmed as something else stay behind. This needs a new `Logbook.merge(fromEntryId, intoEntryId)` in `src/sim/logbook.ts`.
- **The newly confirmed sighting shares an entry with a sighting confirmed as something else:** the newly confirmed sighting moves out to an entry of its own.

**Determinism and records**
- Auto-links never go through `submit()`, so they stay out of `commandLog` and replays re-derive them.
- They stay out of `this.links`, so field-guide note link-1 "A guess" remains about the player's own guesses.
- They are logged as `auto_linked` / `auto_split` in `this.log`. New `GameEventType`s with the same names go in `src/shared/protocol.ts`.
- Event text uses only the confirmed titles, so no identity strings appear.

**Manual orders a confirmation already rules out are refused with a reason** (in `validate`):
- linking a confirmed sighting into an entry that holds a sighting confirmed as something else;
- unlinking a confirmed sighting from an entry where another member is confirmed as the same thing.

**Text**
- **Lens** (`src/content/companionLines.ts`, triggered in `src/client/ui/companion.ts`):
  - a new `autoLinked` line, said once;
  - `linked` stays for manual links.
- **Existing bug:** `projectionContinuous` always says "never repeats". It should pick its line from the reading.
- **Agent API help** (`src/client/agentApi.ts`): replace "that is your call (link)" with the auto-link rule.

### 1b · Names in the chooser, linking from the logbook (`src/client/ui/logbook.ts`)
**`buildLinkChooser`**
- The header shows this sighting's own verdict: its confirmed title, or its provisional plain name, or "no verdict yet".
- Each candidate shows its verdict above its evidence table. That is the confirmed title from `EntryView.confirmed`, else `pooled`, else "no verdict yet".
- Candidates that a confirmation rules out appear disabled with the reason. This mirrors the server check.

**Entries tab**
- Every sighting row gets a **Link to…** button, which opens the same chooser. It sits next to the existing unlink chip.
- The logbook redraws when the logbook view changes, so an auto-link appears without reopening it.

### 1c · The shadow puzzle
**Survey first** (`scripts/clarity-survey.ts`)
- Advance flows one tick at a time (`TICK_DT`) so the trail matches play.
- Report, for each object:
  - the share of views that reach the bar;
  - for flows, how often the shadow reads wrong, by clarity band.
- This drives the tuning below.

**A · One fair bar**
- **Clarity becomes scale-free:** it is measured against the shadow's own spacing, using only what the shadow shows.
  - Rigid shapes: closest pair ÷ the typical nearest-neighbour spacing in the same shadow. Merged points still count as one.
  - Flows: 5th-percentile strand gap ÷ median strand gap. The existing "truly close" filter stays.
- **Effect:** the same bar means the same difficulty for a 5-point and a 24-point shape. The meter carries nothing about which object it is.
- **Two bars, one place:**
  - There is one bar for rigid shapes and one for flows. Rigid vs flowing is visible in the shadow, so this leaks nothing.
  - Both are exported from `projection.ts` and imported by `world.ts`. This replaces the duplicated `CLEAR_VIEW` / `CLEAR_STRANDS` constants.
- **Target:** tune so that about 1 view in 3 (25–40%) reaches the bar for every catalogue object.
  - If one formula can't bring every object into that band, set the bar on the median object.
  - Record the actual share per object in `docs/INSTRUMENTS.md`.

**B · Muddy views can mislead flows**
- **The change:** `readShadow`'s continuous branch computes `periodicityResidual` on the watched slice of the **shadow** (the projected 3-D trail, unit radius, so diameter 2) instead of the hidden trail.
- **What can go wrong:** a projection only shrinks distances, so a muddy view can only make a path *seem to close*.
  - A calm flow seen edge-on reads as a loop, giving a provisional "periodic orbit".
  - A chaotic flow then fits no rule, giving "measure again".
  - A short watch still hides a real loop, as today.
- **New weak reason:** "strands overlap from this angle — the path may only seem to close".
- **Invariant: a good reading is never wrong.**
  - A seeded test runs many views and moments for every flow, with a full watch. At or above the bar, the shadow reading must equal the true reading.
  - If the survey finds a violation, the flow bar rises above it, with margin, before tuning to 1 in 3. Truth wins over difficulty.
- **Field guide** (`src/sim/fieldGuide.ts`):
  - Tighten shadow-3 "Slow returns" to the watch-time case: the later reading must have been taken from a clear view after a full watch.
  - Add **shadow-4 "Folded paths"**: a flow that read "closes" from a muddy view and later "never repeats" from a clear one. It cites both readings and gives no thresholds.
  - Update the page count in `FIELD_GUIDE_LAYOUT`.

**E · Clarity history strip**
- **Sim:** `AnomalyRuntime.shadowHistory`.
  - It stores `{ tick, clarity, view }` samples, taken every 5 ticks (2 Hz) while a pair is calibrating or live.
  - `view` goes up by one on every new view, so the strip shows where you moved.
  - It keeps the last 30 s. It is not written to the log and is rebuilt by replay.
- **Protocol:** sent as `LivePair.history` (`src/sim/visibility.ts` `livePair()`).
  - Agents get it through `getView` (parity).
  - Add a line to the help text and to `docs/PROTOCOL.md`.
- **HUD** (`renderShadowView` in `src/client/ui/hud.ts`): a small strip under the clarity meter.
  - One bar per sample, with height = clarity.
  - A break where the view changed.
  - No numbers and no threshold line.
- **Meter fix:** the meter and the strip colour "clear" at the same per-family bar the grade uses.

### Step 1 tests (Vitest)
**Linking** (`tests/logbook.test.ts`, FIXTURE_03)
- **Merge:** confirming an-x and an-y produces one entry, the right seen/completed counts and an `auto_linked` event, with no identity leak.
- **Split:** an-z, linked into the tesseract entry and then confirmed, moves out.
- **Refusals:** the refused manual link and unlink.
- **Replay:** a replay with auto-links gives an equal `logHash`.
- **Field guide:** link-1 does not unlock from an auto-link alone.

**Catalogue:** confirmed titles map one-to-one to identities.

**Projection**
- The good-is-never-wrong invariant holds for every flow.
- The torus does read falsely as closing at low clarity, which proves B is live.
- The share of views reaching the bar falls in the target band for each object (seeded sample, loose bounds).

**Visibility:** history samples arrive at 2 Hz, and the view counter steps on `positionPair`.

**Updating existing tests:**
- Update tests that assume today's clarity numbers: the `minClarity` helper in `session.test.ts`, `cleanShadow` in `logbook.test.ts`, `lookalikes.test.ts` and `oracles.test.ts`.
- Re-record the `logHash` golden. It is expected to change, because the rules version and clarity change.

---

## Step 2 · A configurable interface (client only; `RULES_VERSION` unchanged, so the fresh world keeps loading)
**Done (2a 482a444, 2b e655243).** Built as planned, with these choices:
- **Hint line:** a panel like the others (shown or hidden from the Panels menu), so no separate
  "show hint line" setting. It has no frame; a faint grip moves it and clicks pass through.
- **Windows** take their title from their content; the plate fits the window's width. The
  Panels menu also appears in Settings → Interface. On narrow windows the top bar drops the
  clock and wordmark so every button fits.
- **Keys:** the `keys` action became `settings`; saved bindings carry over.
- **Mouse:** eight mouse actions, each bound to a button; actions of one kind can't share a
  button, a click and a drag can. Two mouse modifiers (add to selection, move preview). Back
  and forward can be bound to any key action, and stop navigating the page once used.
- **Checked in the browser** (a separate origin, so the operator's storage was untouched):
  drag, resize, fold, reload persistence, Reset layout, 70% and 150% scale, Esc, defaults for
  turn, pan, box-select, right-click order and Shift + right-drag, rebinding turn to middle and
  pan to right, Mouse forward → Focus, context menu still blocked over panels.
- **Not checked by hand:** a physical back/forward button press, and the camera-pull case with
  real keys and mouse together (its safeguards are unchanged code); double-click focus was
  covered only by code review.

Two commits: 2a panels and settings, 2b mouse bindings.

**Standing principle**, recorded in the brainstorm's cross-cutting rules:
- every panel registers with the panel manager;
- every input goes through the bindings;
- every presentation tunable is a setting.

Adding one is a single declaration, and it shows up in the menus automatically. Layout and settings are interface-only and never enter the sim, saves or replays.

### 2a · Panels, windows and settings
**New files in `src/client/ui/framework/`**
- **`settings.ts`**
  - DOM-free, with storage injected the same way `keymap.ts` and `groups.ts` do it, so Vitest can run it in node.
  - `defineSetting({ id, section, label, kind: 'range' | 'toggle' | 'choice', default, min, max, step, help })`, plus `get`, `set`, `reset` and `onChange`.
  - Saved in `geometrica.settings` (versioned).
  - **First settings:**
    - **Interface:** UI scale (70–150%), lock layout, show hint line.
    - **Lens:** typing speed, hold time, history length. These replace the constants at the top of `companion.ts`.
    - **Camera:** orbit, pan, turn and zoom speed; invert zoom; invert orbit X/Y. These replace the constants in `camera.ts` and `controls.ts`.
    - **Mouse timing:** drag distance, click time, double-tap time. These replace `DRAG_PX`, `CLICK_MS` and `DOUBLE_TAP_MS`.
- **`layout.ts`**
  - DOM-free.
  - Each panel is stored relative to its nearest screen corner, so it stays put when the window resizes.
  - Panels are clamped to the viewport and snap to screen edges and to other panels within about 8 px.
  - Saved in `geometrica.layout` as `{ v: 1, panels: { id: { anchor, dx, dy, w, h, visible, collapsed } } }`.
  - Default positions are computed from the viewport (today's layout) on first run and on Reset.
- **`panels.ts`:** the `PanelManager`.
  - **Registering:** `register({ id, title, kind: 'panel' | 'window', defaults, min, resizable, toggleAction? })` returns `{ frame, head, body }`.
  - **The frame is persistent:**
    - a head with the title, collapse and hide/close buttons;
    - a body that the caller owns and may rebuild freely;
    - resize grips on the edges and the corner.
  - **Interaction:**
    - drag from the head and resize from the grips, using pointer capture, throttled to animation frames;
    - a click brings a panel to the front;
    - double-clicking the head collapses it;
    - the layout saves on release;
    - "lock layout" disables moving.

**Windows replace the modal**
- Logbook, Settings, Help, World, Plate and the link chooser become windows.
- They are movable and resizable, and they don't block the game.
- They close with × or Esc (topmost first) and remember their size and position.

**HUD conversion** (`src/client/ui/hud.ts`, `companion.ts`, `index.html`)
- Fleet, Anomaly, Chronicle, the hint line and Lens become panels.
  - Titles move into the frame head, so rebuilding a body never touches a handle.
  - Fleet's rebuild check counts cards only.
  - Lens mounts into a panel body, and click-to-skip stays on the body.
- The top bar stays a fixed strip. It gets a **Panels** menu (show or hide each panel, Reset layout), and **Settings** replaces Keys.
- Toasts stay at the top centre.

**CSS** (`src/client/style.css`)
- Remove:
  - the corner positions;
  - the widths calculated from other panels' sizes;
  - the panel media queries.
- Add `.gpanel` frame styles.
- **UI scale** is a `--ui-scale` variable applied with CSS `zoom` on the HUD layer. The layout is stored in HUD units, and drag movements are divided by the scale.

**Settings window**
- It is built from the registry, with tabs: Controls (today's keybind list, modifiers, and Mouse from 2b), Interface, Lens and Camera. Each tab has "Reset this tab".
- **Opening it:** K opens it on Controls; the keymap action `keys` becomes `settings`.
- **Panel shortcuts:** each panel gets an optional bindable show/hide action; Logbook keeps L.

**Fixes while in here**
- The speed buttons' tooltips and queued Lens lines use key names at display time. Today they go stale after a rebind.
- The keybind listeners in `keybinds.ts` are removed when the window closes. Today they linger.

### 2b · Mouse bindings
**Mouse actions join `src/client/input/keymap.ts` as their own section.** Each has a fixed gesture and a bindable button plus an optional modifier. The defaults reproduce today's behaviour exactly:

| Action | Default |
|---|---|
| Select | Left click |
| Add to selection | Shift |
| Box select | Left drag |
| Swing scouts | Left drag on a live anomaly |
| Order / move / deploy | Right click |
| Orbit camera | Right drag |
| Pan camera | Middle drag |
| Height move | Shift + Right drag |
| Focus | Double Left click |
| Move preview | Hold Shift |

**Wheel, extra buttons and conflicts**
- **Wheel:** zoom, baseline roll and move height stay tied to their context. Invert and speed are settings.
- **Back and forward buttons:** they can be bound to any keyboard action through the existing key slots, as codes `Mouse3` and `Mouse4`.
  - `BUTTON_BIT` gains 3 → 8 and 4 → 16, so the held-button tracking behind the camera-pull fix stays correct.
- **Conflicts:** each button + gesture + modifier belongs to one mouse action. Binding a taken combination steals it with a message, as keys already do.

**Code changes**
- **`controls.ts`:**
  - The hard-coded `e.button` / `e.shiftKey` branches in `onDown`, `onMove`, `onUp` and `dblclick` become keymap lookups.
  - These stay as they are: pointer capture, the context-menu block, held-key tracking, and the drag and click thresholds (now read from settings).
- **Settings → Controls:** gets a Mouse section. Its slots listen for a pointer press, plus any held modifier.
- **`keymap.fill`:** gets a `{mouse:action}` token, used in:
  - the hints and the help table (`hud.ts`);
  - the shadow hints;
  - the Lens lines (`companionLines.ts`).

  Text then follows the bindings.
- **Storage:** `geometrica.keys` gains `@mouse`. Saved keys from before load unchanged.

---

## Step 3 · Playtest fixes (planned 2026-10-29; `RULES_VERSION` stays 5)
**Done (2026-10-29):** 3a f7c72ad, 3b 5b9fa1b, 3c 9244b87, 3d b8d2686, 3e 3dc2f95. 101 tests pass.

**Built as planned, with these choices:**
- **3a:** the session test holds a 24-cell still in a test-only copy of fixture-01, so the unmixed view stacks its corners reliably; the turning shape rarely stacks within the merge distance.
- **3c:** every HUD button is made with `button(cls, text, tip)`, so the source test can enforce tips by forbidding any other way of making a button. Fleet cards also have a tip, and scene tips end with what a click does there.
- **3d:**
  - Hold view greys out while the scouts already hold a view of this anomaly, unless scouts are selected.
  - Deploy says when a selected scout has no idle partner.
- **3e:** after a look in the browser, the 3D grid is half as bright as first written. The angle arc's radius is about a quarter of the flat leg.

**Checked in the browser:**
- **Where:** a second test address, `http://test.localhost:5173`, which has its own storage. The operator was playing in the `[::1]` test tab.
- **Tooltips:**
  - on top-bar buttons, on ships, and with a real mouse on a disabled button, which shows its reason;
  - no button without a tip, and no console warnings.
- **Panel buttons:** with every ship idle, then with the Witness Frame and the scouts busy, then with a busy scout selected.
- **Aiming:** M aiming, then T ("from above: across"), then G ("from the side: height · +100 · climbs 42°"). The triangle, the arc and the grid show, at ship and at map scale.
- **Keys and settings:** Page Down zooms; Settings lists the mouse gestures read-only and the three new Interface settings.

**Not checked by hand:**
- **Aiming with a physical mouse:** T/G aiming and Shift + right-drag in the side view were driven by synthetic events through the same handlers.
- **The operator's own world loading:** their tab wasn't open. Rules and readings are unchanged and loads don't check the log hash, so it should replay.
- **Panel buttons ignore the selection.** Anomaly-panel buttons send every ship of a kind.
- **Mouse rebinding didn't work.** It is removed, and zoom gets keys.
- **Diagonal moves are hard to judge.**
- **Tooltips become a standing goal,** built now.
- **Agents can read stacked points.** That is the leak found at the end of Step 2.

**Delivery:** five commits, in this order, nothing pushed:
- **3a** is the only sim change.
- **3b, 3d and 3e** all touch `controls.ts`, so they go one after another.
- **3d** uses the tooltips from **3c**.

The brainstorm and this plan are updated with each commit.

### 3a · Send only what can be seen (sim)
**`src/sim/instruments/projection.ts`:** a new `seenShadow(shadow, clusters)`.
- One point per stack, at the stack's middle.
- Edges are re-pointed to the stacks. Edges inside a stack and doubled edges are dropped.
- `stacked` lists the indices of the new points that hide more than one corner.
- It uses the rule `readShadow` already counts by, so the shadow then has exactly `vertexCount` points and `edgeCount` edges.

**Where it is used**
- The live feed: `livePair()` in `src/sim/visibility.ts`.
- Captures: `ProjectionObservation.points` / `edges` in `src/sim/world.ts`.

**Protocol** (`src/shared/protocol.ts`, `docs/PROTOCOL.md`)
- `ProjectionFeed.merged` (indices of hidden corners) becomes `stacked` (indices into the seen points).
- `ProjectionObservation.mergedPoints` (how many corners were hidden) becomes `stackedSpots`: the number of amber dots, which the picture shows anyway.

**Text without counts**
- **Capture reason:** "some points overlap from this angle — parts may be hidden behind others". The Chronicle line changes the same way.
- **Lens:** `projectionDiscrete` says "some of them sat on top of each other".
- **Plate:** the caption says "some points overlapped".
- **Field guide:** the overlap note unlocks on `stackedSpots > 0`, the same condition as before.

**Agent API** (`src/client/agentApi.ts`)
- `shadow.points` and `shadow.edges` now hold what can be seen.
- `overlapping` becomes `stacked`.
- New help line: points that overlap from this view arrive as one.

**Client**
- **`render/anomalies.ts`:** colours `stacked` amber. The shadow geometry already rebuilds when the point count changes.
- **Store:** interpolation already falls back to the newest frame when the counts differ.

**Rules and saves**
- **Rules:** readings and grades don't change, so the rules stay v5.
- **Saves:** the operator's world keeps loading, because a load doesn't check the log hash.
- **Golden:** re-record the `logHash` golden, because the log's text changes.

**Tests** (`tests/puzzle.test.ts`)
- **Rigid shapes:** for every rigid catalogue object, across many views:
  - the live feed and the stored observation have exactly the reading's point and edge counts;
  - no two sent points sit closer than the merge distance;
  - every `stacked` index is in range.
- **Text:** no overlap reason, Chronicle line or Lens line carries a number.

### 3b · Fixed mouse buttons, zoom keys (client)
**`src/client/input/keymap.ts`**
- `MOUSE_ACTIONS` keeps each action with its fixed button: today's defaults.
- `mouseButton()` returns that button, so `controls.ts` and the `{mouse:x}` text tokens keep working unchanged.
- **Removed:**
  - `bindMouse` and `unbindMouse`;
  - the kind and conflict rules;
  - the `@mouse` storage. Saved entries are ignored on load, which also undoes any playtest rebinds.
- **Kept:**
  - `Mouse3` / `Mouse4` as key codes;
  - the two pointer modifiers (`@pointer`);
  - the mouse timings;
  - the camera inversions.

**Settings → Controls** (`src/client/ui/keybinds.ts`)
- The Mouse section becomes a read-only list of what each button does.
- "Mouse modifiers" stays.
- The intro text is updated.

**Zoom keys**
- New held actions `zoomIn` and `zoomOut` in the Camera group, defaulting to Page Up and Page Down.
- `Controls.tick` zooms while they are held, at the zoom-speed setting, per second rather than per frame.
- The wheel is unchanged: it zooms, rolls the view while you swing a pair, and sets height while you aim.

**`controls.ts`:** the back/forward page-navigation guard only needs to check key bindings now.

**Tests** (`tests/interface.test.ts`)
- **Replaced:** the two binding tests become "mouse buttons are the fixed gestures" and "saved `@mouse` entries are ignored".
- **Kept:** the back/forward-as-keys test.
- **New:** zoom keys have their defaults and are held actions.

**Docs:** README controls, and the help table.

### 3c · Tooltips (client framework)
**New `src/client/ui/framework/tooltips.ts`**
- **One tooltip element** on the HUD layer, so it follows the UI scale. It sits beside the pointer and stays on screen.
- **Two ways to attach text:**
  - a `data-tip` attribute, with `{key:x}` / `{mouse:x}` tokens filled when shown, so the text follows the bindings;
  - `tip(el, () => string)`, for text that changes live.
- **Disabled buttons still show their tip,** which says why they're disabled.
- **Settings** (Interface): `ui.tooltips` (on by default) and `ui.tooltipDelay` (default about 350 ms).
- **Hidden** while a button is held, during a drag, a move aim or a view swing, and on a wheel turn.

**Scene tips**
- `Controls` gets a `hover(x, y)` built on its existing `pick()`.
- The HUD builds the text from the frame, so it uses only what the screen already shows:
  - **Ship:** name, instrument, current order ("idle", "moving", "deep scan at β · measuring"), and group numbers.
  - **Anomaly:** designation, state, and the anomaly panel's identity line (unclassified, provisionally …, or the confirmed title), plus "scouts on station" while a pair is live.
- Map icons use the same tips.

**Coverage**
- All 27 native `title` uses become tips, so nothing shows two tooltips.
- Every HUD control without one gets one: the top bar, panel head buttons, logbook rows, Settings tabs and slots, and the window close button.

**Enforcement**
- **Dev builds:** a console warning, once per element, for any visible button without a tip.
- **A test:** it scans the UI source for `<button` written without `data-tip`.
- **Cross-cutting rule:** "every control has a tooltip" joins the rules.

**Parity:** tips add no data. Everything they say is already in the HUD and in `window.geometrica`.

### 3d · Panel buttons use the selection (client)
**New DOM-free `src/client/input/dispatch.ts`, so Vitest can test it.** `shipsFor(kind, anomalyId, units, selection)` picks the ships:
- the selected ships of that kind, even busy ones;
- otherwise, the nearest idle one to the anomaly (`order === null`);
- otherwise, none.

`pairFor(anomalyId, …)` picks scouts:
- the selected scouts first; if more than two are selected, the two nearest the anomaly;
- made up to a pair with the nearest idle scout.

**Anomaly panel** (`hud.ts` `anomalyAction`)
- **Scan, Deep scan, Probe:** `shipsFor`.
- **Hold view:** `pairFor`.
- **Deploy all is renamed Deploy.** It deploys the selection's instruments. With nothing selected, it sends the nearest idle ship of each kind, with the scouts as a pair.
- **Each button's tooltip says who goes** ("Witness Frame · nearest idle") or why nobody does ("No idle Witness Frame. Select one to send it"). The button greys out when nobody would go.

**Right-click on an anomaly:** with one scout selected (`controls.instrumentOrders`), its partner becomes the nearest idle scout, not the first scout in the list.

**Agents are unaffected:** they name the ships in every order.

**Tests**
- A selected busy ship is used.
- The nearest idle ship is chosen.
- A busy ship is never picked unless selected.
- A pair is made up with the nearest idle scout.
- With no ship available, nothing is sent.

### 3e · Moving aids (client)
**T/G while aiming** (`src/client/input/camera.ts`, `controls.ts`)
- **`CameraRig.snapView`:** `'top-down'`, `'side-on'` or `null`. It becomes `null` once you turn away.
- **While aiming** (M, a Shift preview, or a pinned Shift + right-drag):
  - **from above:** the mouse moves the destination across the plane at its current height;
  - **from the side:** the mouse moves its height only, and the destination stays put across the plane;
  - **other views:** aiming works as now.
- Switching views keeps the destination. The wheel still sets height in any view.
- The readout says which mode applies: "from above: across" or "from the side: height".

**The triangle** (`OrderFx` in `src/client/render/overlays.ts`)
- Add the straight line from the ships to the destination: the path they fly.
- Add a small arc at the ships, marking the angle between that line and the flat leg.
- The readout gains "climbs 32°", "dives 15°" or "level": whole degrees, and "level" within 1°.

**3D grid** (`overlays.ts`, a new `SpaceGrid`)
- **The lines:** on the floor grid's 100-unit spacing, fixed in the world.
- **Where:** they fill a block around the camera's target, in front of the camera, fading with distance, fainter than the floor grid.
- **At map scale** the spacing thins to every second or fourth line, so the line count stays bounded.
- **Rebuilt** only when the target crosses into another cell.
- **Switching it off:** the setting `view.spaceGrid` (on by default) in Settings → Interface, plus a bindable "Show or hide the 3D grid" key, unbound by default.

**Help and hints:** the help table and the move hint explain T/G aiming.

**Tests:** the angle text, and `snapView` turning on and off.

### Step 3 verification
**Every commit:** `npm test`, `npm run typecheck` and `npm run build`. The page bundle must contain no hidden-spec names.

**Browser, in a throwaway `[::1]` tab** (the operator's storage untouched):
- **3a:**
  - From a crowded view of a rigid shape, `getView()` lists as many points as the panel's "distinct points".
  - The capture text has no overlap number.
  - The operator's world still loads after the build. Check only; don't touch their storage.
- **3b:**
  - Settings → Controls lists the mouse gestures read-only.
  - Page Up and Page Down zoom.
  - The wheel still zooms, rolls while swinging, and sets height while aiming.
  - Back and forward still bind as keys.
- **3c:**
  - Tips show on HUD buttons, on disabled buttons with their reason, and on ships and anomalies at ship and map scale.
  - The delay and off settings work.
  - Nothing shows while dragging or aiming.
  - The console has no missing-tip warnings.
- **3d:** with one scout busy at another anomaly, Hold view greys out with its reason, unless that scout is selected. The unit tests cover fleets with several of a kind.
- **3e:**
  - Aim with M and with Shift. T moves the destination only across, and G only in height.
  - The triangle and the angle show.
  - The grid shows at ship and map scale and can be turned off.

**Afterwards:** switch the pane back to the operator's tab.

### 3f · Step 3 playtest fixes (3785960)
The decisions are in the brainstorm's *Step 3 playtest* section.

**T/G are camera angles only.** The aiming modes come out: `CameraRig.snapView`, the side and top branches in `controls.ts`, the readout's mode text, and the hints and help that described them.

**Shift-move** (`controls.ts`)
- A Shift preview stays live between presses. A held right button pins the spot (`pinned`), and its drag sets height.
- Releasing after a drag goes back to aiming across. An `offset` carries on from the pinned spot, so the destination doesn't jump to the cursor.
- A right release without a drag sends the move, at any press length.
- **Cancelling:** releasing Shift ends the preview at any point. A press the move took (`Press.consumed`) then does nothing on release, and its drag never turns the camera.
- **Ending a preview:** a missed release (blur, a hidden page, Esc) ends it; the pointer-capture loss that follows a normal release does not.

**Over an anomaly:** a Shift-move's right-press no longer checks for an anomaly under the cursor. A plain right-click still deploys.

**3D grid** (`SpaceGrid` in `overlays.ts`)
- 100-unit cells at every zoom, matching the floor grid.
- A ball reaching `gridReach(distance)` cells: about the camera's distance, from 4 to 7. Only nodes inside the ball are built, with a draw range.
- It dims by 65% at map scale.

**Text:** the hints, the help table, the Lens line, the key labels and the README describe the new Shift-move.

**Tests:** the snapped-view test is gone. 100 tests pass, and typecheck and build are clean.

**Checked in a `test.localhost` tab**, with synthetic pointer and Shift events through the real handlers:
- preview, pin, drag to +54 and release, with the height kept and no jump on a 1 px move;
- aiming across again (the climb went 29° → 22°);
- a right-click sends, a `move` to the aimed point;
- Shift released mid-drag cancels, the right release then does nothing, and the probe got no order;
- the grid at ship, mid and map zoom.

**Not checked by hand:**
- a physical mouse;
- a Shift-move pressed over an anomaly (there was none on screen in the test world).

### 3g · Formations and a preview that follows the ships (5747837; `RULES_VERSION` 6)
The decisions are in the brainstorm's *Formations* section.

**Formations** (new `src/sim/formation.ts`)
- **The interface:** a registry of formations (`FORMATIONS`, `DEFAULT_FORMATION`, `formationSlots`). Each takes the moving ships with their hull radii, the target, the level direction of travel, and every other ship's resting place, and returns one slot per ship.
- **Even spacing:**
  - **The lattice:** a face-centred cubic lattice, `2 × largest hull + 3` apart, facing the travel direction.
  - **Choosing points:** the nearest points come first, and points overlapping another ship's resting place are skipped. The search grows shell by shell until enough are found.
  - **Assignment:** each point, nearest first, takes the nearest ship still without one.
  - **Coordinates** are rounded to 0.01.

**The rules** (`world.ts`)
- **The move command:** `move` gains an optional `formation`, and an absent one means even spacing.
- **Validation:** an unknown formation is refused, and so is a ship named twice.
- **Applying a move:** it places ships with `formationSlots`, keeping clear of `restPoint(u)` for every other ship (a move's slot, an instrument's station, or where it is).
- **Hull radii:** `UNIT_STATS` gains them (7, 4 and 4.5), and the ship renderer now reads them from there.
- **Rules version:** 6, so older saves are refused.

**Protocol and agents**
- **Where ships come to rest:** every `OrderView` carries `restAt`, so the preview and agents see what the formation avoids.
- **Docs:** the agent help, `docs/PROTOCOL.md` and the README describe the formation.

**The move preview** (`controls.ts`, `OrderFx`)
- **Drawn from the selection's live centre** every frame. The destination still only moves with the mouse, and the cursor still aims on the plane where the aim started, so the spot never drifts on its own.
- **The readout** (height difference and climb angle) is measured from the live centre and refreshed every frame.
- **One code path:** the preview runs `formationSlots` on the same view the game uses (snapshot positions, each other ship's `restAt`, the selection in the order the move names it).
- **Markers:** instanced, up to 64, one at each slot, for a group or for a lone ship kept off a taken target.
- **Lines:** faint lines from each ship to its slot, for up to 12 ships, behind the setting `view.slotLines` (on by default).
- **The move order** sends the selection in that same order, with the formation named.

**Tests** (`tests/formation.test.ts`, 6 tests)
- **Single ships:** a lone ship lands on the target, or as close as it can beside a ship already resting there.
- **Groups:** 10 mixed ships pack within one spacing of the target, with no two closer than the spacing, and the result is deterministic.
- **Other ships:** slots keep clear of other ships' resting places.
- **Preview and game agree:** the game's slots match what the preview computes from a snapshot, and the ships come to rest without touching.
- **A second group** sent to the same place keeps clear of the first.
- **Refusals:** an unknown formation and a ship named twice are both refused.
- **Overall:** the log-hash golden is re-recorded, 106 tests pass, and typecheck and build are clean.

**Checked in a `test.localhost` tab**
- **A four-ship group:** markers and lines appear at the target, and the slots sent are 17 to 34 units apart (17 = two Witness Frame hulls plus clearance).
- **The live origin:** aiming while the group climbs with the mouse held still, the readout goes −0 → −20 → −47 → −65, with the dive angle growing. That showed "−0" for a rounding sign, now fixed.

**Not checked by hand:**
- the slot-lines setting switched off;
- more than four ships (there are only four).

---

## Then
- ~~**Interlude playtest**~~ in the fresh world: played 2026-10-29; it led to Step 3.
- ~~**A short playtest of Step 3**~~: played 2026-10-29; it led to 3f, then 3g.
- ~~**Playtest of 3f and 3g**~~: played 2026-10-29, and it felt fine. The interlude is done.
- **Later, its own step: formations** (more formations, choosing one, steering around ships on the way).
- **Resume Part 2 at Step 6:** witnessing, the Anchor, sightings that move and fade. Refreshed in
  [GAME_01_PART_2_PLAN.md](GAME_01_PART_2_PLAN.md), awaiting approval.

## Cross-cutting
- **Agent parity:** `LivePair.history`, the auto-link events and the updated help text all go into `window.geometrica`. Step 3: shadows carry only what can be seen, and tooltips add no data.
- **Every control has a tooltip** (Step 3 onward), checked in dev builds and by a test.
- **Dev workflow:**
  - Apply edits with the batch script so the operator's tab reloads once.
  - Test in throwaway tabs with `geometrica.*` writes blocked. That now includes `geometrica.settings` and `geometrica.layout`.
  - Switch the pane back to the operator's tab afterwards.
- **Docs:**
  - README controls;
  - `docs/PROTOCOL.md`: `LivePair.history` and the new events;
  - `docs/INSTRUMENTS.md`: the clarity definition, "about 1 view in 3", and B;
  - the brainstorm decisions.

## Verification
**Every step:** `npm test`, `npm run typecheck` and `npm run build`. The page bundle must contain no hidden-spec names.

**Step 1**
- Run the tests listed in Step 1, then the survey script, and record the per-object shares.
- **Browser:**
  - The old save is refused with a message, and a fresh world starts.
  - **In a throwaway tab:**
    - sweep a pair and watch the strip rise and fall, with breaks where the view changed;
    - capture a calm flow at low clarity and get a wrong provisional "closes", graded weak;
    - confirm a duplicate and see one entry, the Lens line, and the corrected counts;
    - the chooser shows names, and Link to… works from the logbook.

**Step 2**
- **Node tests:**
  - layout anchoring, clamping and snapping;
  - settings defaults, saving and reset, with injected storage;
  - mouse defaults that match today's gestures, and conflict stealing.
- **Browser (throwaway tab):**
  - **Panels:**
    - drag, resize and collapse every panel and window;
    - a reload keeps the layout;
    - shrinking the window keeps panels on screen;
    - Reset layout works;
    - at UI scale 70% and 150% the panels still drag accurately;
    - windows don't block the game, and Esc closes the topmost.
  - **Mouse:**
    - every default gesture still works: select, Shift-add, box select, swing scouts, wheel roll, right-click move and deploy, orbit, pan, Shift preview with height drag, double-click focus;
    - rebinding orbit to Middle and pan to Right works;
    - Mouse4 can be bound to Focus.
  - **Camera-pull regression:** move with keys and mouse at the same time, then release over a panel. The camera must not drift.
  - Check the operator's tab still has its world afterwards.
