# Step 11g: vision

> **Status (2026-12-09): built (no rules bump: v65 stays); closed.** Approved the day it was drafted.
> Progress notes are in *Progress*, at the end.
>
> **Background:**
> - the brainstorm's *Step 11d session*, points 12, 17 and 20;
> - step 11's outline ([GAME_01_STEP_11_PLAN.md](../GAME_01_STEP_11_PLAN.md), *11e to 11h*).

## Context

**What is drawn today:**
- Coverage: only the Witness Frame's resolving sphere, and only when zoomed out
  (`MapOverlay.detection`, `src/client/render/overlays.ts:101-108`).
- The path ahead: only a selected sighting's, or a riding Mothership's (`PathAheadTracker`,
  `src/client/pathAheadView.ts`).
- Settings switch only three of the visual aids: the 3D grid, the path ahead and the slot lines.

**What the operator agreed (2026-12-08 to 09):**
- **Coverage can be shown or hidden** (point 12). What each ship and structure senses is always in
  effect; only its drawing is switched.
- **The path ahead for anything drifting** (point 17), a station being carried off included, with the
  same three choices as coverage (off, the selected, everything).
- **Every visual aid can be switched off in Settings** (point 17).
- **Buoys are this game's wards** (point 20). Their coverage is drawn. Arrivals inside it are already
  heard at once: signals are worked out every snapshot within `faintRange`.

11g changes only what the client draws. The path ahead lives in `src/sim/pathAhead.ts`, but it is
presentation only (nothing in the sim calls it). So there is **no rules bump**, and an unchanged golden
hash is the proof.

## Decided with the operator (2026-12-09, while drafting)

1. **Both choices start at "the selected".** Selecting a ship, structure or sighting shows its
   coverage or path, and nothing else crowds the view. The always-on Witness Frame sphere goes.
2. **The two keys that cycle the choices have no default** (every letter is taken). They are bound in
   Settings, as the 3D grid's key is today. Settings switches either way.

## Part 1: settings and keys

- **A new Settings tab, *View***, with every visual aid in one place (`ui/framework/settings.ts`). The
  existing view settings move into it; their ids are unchanged, so saved values keep.
- **Two choices**, each offering off, the selected, or everything, both starting at the selected:
  - `view.coverage`;
  - `view.pathAhead`. This one was a toggle, so a saved `true` or `false` is ignored by the `choice`
    check and falls back to the default.
- **New toggles, all on by default:**

  | Setting | Covers (in code) |
  |---|---|
  | `view.mapGrid` | the floor grid, height stalks and their ticks, zoomed out (`MapOverlay`) |
  | `view.orderLines` | the selected ships' lines to their orders (`OrderFx.orderLines`) |
  | `view.tethers` | ships to the sighting they work on, and a Tender's power beams (`OrderFx.tethers`) |
  | `view.trails` | ship trails (`ShipLayer`) |
  | `view.bearings` | bearing lines to what is heard (`SignalLayer`) |
  | `view.soundings` | the Gravimeter's soundings, fixes and rim marks (`SoundingLayer`) |
  | `view.clockRings` | a sighting's clock ring |
  | `view.labels` | ship and sighting labels (`Labels`) |

  Each tooltip says what still shows elsewhere. For example, a bearing is also in the chronicle as
  `signal_detected`.
- **Not switchable, and why:**
  - the selection ring and the move preview: they are how input answers;
  - the map icons: they are the ships when zoomed out;
  - the landmarks and the galaxies in the sky: they are scenery, and the galaxies are needed to aim a
    crossing.
- **Two new actions,** with no default keys (`input/keymap.ts`):
  - `cycleCoverage` and `cyclePathAhead`, in the Camera group beside `toggleGrid`;
  - each steps off, then the selected, then everything, and says so in a toast
    (`input/controls.ts`, as `toggleGrid` does);
  - the key window lists them, since it is drawn from `ACTIONS`.

## Part 2: coverage drawn

- **A new `CoverageLayer`** (`render/coverage.ts`) takes over from `MapOverlay.detection`. For each ship
  or structure it covers, out of space (not docked) and in the galaxy in view:
  - **its resolving reach:** a faint wire sphere of `detectRange`, in the violet used today. A
    sighting is resolved once any part of it comes inside.
  - **its hearing reach,** where it has one: a fainter, larger sphere of `faintRange` in amber. That
    means the Witness Frame (950) and the buoys, the wards (1,000). It hears bearings only.
- **Which ships:**
  - under *the selected*: the selected ships and structures;
  - under *everything*: all of them.
- **Drawn at every zoom,** brightest zoomed out. The work of choosing what to draw goes in a pure
  function, `coverageOf(units, selection, mode)`, so a test can check it.
- Wired through `scene.ts`'s render state and `main.ts`, as the grid's setting is.

## Part 3: the path ahead for anything drifting

- **In `pathAhead.ts`:**
  - A structure in place (`UnitView.placed`) coasts: `coastPath` takes any body (a sighting or a
    structure), stepped as the sim steps it, among the weighed sightings and the ships. A ship under its
    own orders still has none.
  - The path's words name the structure: "drifting, engines off".
  - **Ships' weights in the path count their loads** (step 11f): `shipWeight` adds what the view states,
    that is, the store and charge over c², ballast, and every docked ship's whole weight. Then the
    path still agrees with the sim near a loaded ship.
- **In `pathAheadView.ts`, `PathAheadTracker` becomes many paths:**
  - **the targets:** off gives none. *The selected* gives the selected sighting in view, each selected
    structure in place, and a selected riding Mothership. *Everything* gives every sighting in view
    that hasn't left space, every structure in place, and every riding pair.
  - **duplicates:** results are merged by the path's own id, since a riding Mothership's path is its
    partner's.
  - **refreshing:** each path is worked out again every half second of game time, as now, one body a
    frame in turn, so *everything* doesn't come all at once.
  - **testing:** the choosing is a pure function, `pathTargets(...)`, so a test can check it.
- **`render/pathLine.ts` becomes a set of lines** keyed by id, each in its kind's colour (coast, ride,
  held) as now.
- **What you read:**
  - the Anomaly panel shows the selected sighting's notes as now (`hud.ts:702`, which now picks the
    selected sighting's path from the set);
  - a selected structure's card tip adds its path's notes;
  - the agent API's `pathAhead(id)` takes a structure's id too (its help line says so); agents choose
    their ids, so they have no "everything".

## Part 4: docs and tests

- **Docs:**
  - the README: the path ahead, coverage, the View tab, the two actions;
  - `docs/PROTOCOL.md`, *The path ahead*: structures in place, and ships' loads;
  - the agent help's `pathAhead` line;
  - the buoy's Ships page (`client/kinds/listeningBuoy.ts`): its hearing reach is drawn as its
    coverage;
  - the welcome or field guide, wherever it says what is drawn, if it does.
- **Tests:**
  - **In `tests/pathAhead.test.ts`:**
    - a buoy in place beside a weighed sighting coasts as the sim moves it;
    - a ship under orders still has none;
    - a path beside a Mothership with a full store agrees with the sim;
    - an unweighed sighting near a structure's way is named.
  - **In `tests/interface.test.ts`:**
    - the tabs now include *View*;
    - the two choices start at *the selected*, and an old saved `true` for `view.pathAhead` falls back
      to it;
    - the two new actions are unbound by default.
  - **New pure-function tests** for `coverageOf` and `pathTargets`: off, the selected and everything;
    docked ships and other galaxies left out; one path for a riding pair.
- `RULES_VERSION` stays 65. The golden entry is unchanged.

## Critical files

| Part | Files |
|---|---|
| 1 | `src/client/ui/framework/settings.ts`, `src/client/input/keymap.ts`, `src/client/input/controls.ts`, the layers each toggle reaches (`render/overlays.ts`, `ships.ts`, `anomalies.ts`, `soundings.ts`, `labels.ts`), `src/client/main.ts` |
| 2 | new `src/client/render/coverage.ts`, `render/overlays.ts` (the detection sphere goes), `render/scene.ts`, `src/client/main.ts` |
| 3 | `src/sim/pathAhead.ts`, `src/client/pathAheadView.ts`, `src/client/render/pathLine.ts`, `render/scene.ts`, `src/client/ui/hud.ts`, `src/client/agentApi.ts` |
| 4 | `README.md`, `docs/PROTOCOL.md`, `src/client/kinds/listeningBuoy.ts`, `tests/pathAhead.test.ts`, `tests/interface.test.ts`, new tests |

## Verification

- **Each part:** `npm run check` (950 tests now), with the golden hash unchanged.
- **The browser** (`game-test`, 5174, through `verify-in-browser`; text first, then screenshots):
  - **coverage:**
    - a fresh world shows coverage only for what is selected;
    - selecting the Witness Frame shows its two spheres;
    - in the lab's `buoy` scenario, the buoy's 1,000 sphere shows;
    - set to *everything*, the whole fleet's coverage shows; set to off, none.
  - **the path ahead:**
    - a selected sighting's path shows as before;
    - a structure in place shows its drift (the lab's `research` scenario, with a heavy body
      placed near the station);
    - set to *everything*, every sighting in view and structure in place has its line.
  - **the View tab:** every toggle hides its aid, and comes back.
  - **the two actions:** bound in Settings, each cycles, with its toast.
  - **frame rate:** measured with everything drawn in a busy world (playtest item 18), and reported.
  - **errors:** none in the console.
- **Not checkable here:** whether the view stays readable with everything drawn; that is playtest
  item 12.
- At 11g's close, the `close-step` skill. Commit only when asked.

## Progress

- **2026-12-09:** approved and copied here.
- **2026-12-09, Parts 1 to 4, built:**
  - **Settings › View:** coverage and the path ahead, each off, the selected or everything (both start at
    the selected); eight new switches, the 3D grid's, the slot lines' and the lab's two settings beside
    them; `cycleCoverage` and `cyclePathAhead`, unbound, each with a toast.
  - **Coverage** (`client/coverage.ts`, `render/coverage.ts`): wire spheres, shared and pooled, at every
    zoom, brighter zoomed out; the old map sphere is gone.
  - **The path ahead:** a structure in place drifts (`coastPath` takes any body), its words say so; a
    docked ship has none; ships' weights count their loads; many paths, one worked out a frame, each at
    most four times a second (`pathTargets`, `PathLines`); a structure's card tip gives its notes.
  - **Tests:** `tests/vision.test.ts`, three more in `pathAhead.test.ts` (a structure's path agrees with
    the sim within 0.3 once its neighbours are weighed), two in `interface.test.ts`. 959 tests; the golden
    hash unchanged.
  - **Fixed in passing:** a key press with no key code bound nothing while saying it had (found binding a
    key through the browser tool).
- **2026-12-09, checked on `game-test`:** a fresh world draws coverage only for the selected (the Witness
  Frame's two spheres); the View tab; names off and on; F9 bound to the coverage action cycles it with its
  toast; the lab's `research` station drifts toward the Mothership on its path, its card tip saying so;
  the `buoy` scenario's ward sphere; every path and every coverage at once in the lab's sandbox at 82 to
  83 frames a second (1× and 16×); no console errors. **11g is built.** Committed as 09189d7.
