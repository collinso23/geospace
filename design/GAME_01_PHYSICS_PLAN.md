# Step 7: Forces (real vacuum gravity), the agreed fixes, and the force lab

> **Status (2026-10-30):** **built**; at PAUSE 2 (the end-of-Step-7 playtest). Copied from
> `~/.claude/plans/good-point-for-the-imperative-church.md`, the approved plan. If they differ, the
> newer one wins. Pinned progress lives in `GAME_01_BRAINSTORM.md` › *Resume here*.
>
> **Progress, all done (rules v18):**
> - **Docs and fixes:** D (9509ec4), F1 (3f7fdfa), F2 (f5cdbdd), F3 (64199e1), F4 (9a1c2dc).
> - **Physics:** 7a (fbaaf6e, v8), 7b (c5de484, v9), 7c (ad14a67, v10), 7d (ada7c21, v11).
> - **At PAUSE 1, from the lab:**
>   - lab readability, tour and scenarios (5d4db1c, 7227c6d, 982a98b);
>   - equal and opposite pulls when bodies overlap (3e594ea, v12);
>   - the sweep tool (a5a5223);
>   - tuned laws (mass scale 0.15, arrival 0.5–1) plus braking that allows for gravity (b8e05bd, v13).
> - **Units and polish:** 7e Anchor (316aa77, v14), 7f Tender (3ded3eb, v15), 7g Gravimeter
>   (98cb729, v16), 7h polish and docs (10caeb0, v17), and a Ships tab in the logbook (operator request).
> - **Pre-playtest fixes** (operator's first look): no ghost ships in the lab (4aafd74); following,
>   the Tender keeping with its narrow beam, light ships with a bigger Anchor, Tab without the
>   camera, folding lab panel (ca06f04, v18). Decisions in the brainstorm's *Pre-playtest fixes*.
>
> **Changes from the plan, with reasons:**
> - **7a, variation per object, not per sighting:** every sighting of one object shares its rates
>   and a hidden true size, so a recurrence weighs the same (weighing can help link sightings and
>   still can't name a kind). How big a sighting appears still varies.
> - **7a, tori keep their rates:** varied, two of their motions can fall nearly in step over a
>   scan's listening window and hide the faint direction.
> - **7a, an honesty bug found and fixed:** at about 4 in 10 points of the faint torus's motion, a
>   deep scan heard 5 directions yet graded the reading good, so a wrong verdict could be
>   confirmed. A scan whose unheard direction sits just under the bar is now weak ("at the edge of
>   hearing; scan again"). Noise sits near 0.1%, the hidden direction from 0.4%, the edge at 0.25%.
> - **7b, chaotic flows are the heavyweights:** under "mass from motion energy" they weigh about
>   100× everything else (Lorenz-96 crosses about two body-sizes a second). `LAWS_01` makes one
>   pull about 1 unit/s² at a pair's stations; rigid shapes barely pull. Headless 10-minute run:
>   median sighting speed 3.0, 95th percentile 5.4, close passes up to 25; 3 of 8 sightings coasted
>   out of the sector.
> - **7c:** a ship that reaches a station it can't hold starts work at full thrust and is pushed
>   off while it works.
> - **7d:** the lab's host code is a function called only in dev, so the build drops all of it.
>   Lense–Thirring measured 5.02×10⁻⁴ rad/s against the textbook 5.15×10⁻⁴.
> - **PAUSE 1, operator observations:** a ship inside an anomaly towed it. Pulls between
>   overlapping bodies weren't equal and opposite, by up to ~2000×; fixed. What remains is real:
>   a ship can't climb out where the surface pull beats its engines, and its thrust tows the pair
>   as a gravity tractor would (thrust ÷ total mass).
> - **Tuning by sweep** (256 headless worlds): arrival speed decides how many sightings coast out
>   (about 60% at 2–4 units/s, 4–14% at 0.5–1); gravity decides how much ships feel it. The
>   operator chose "felt, not wild": mass scale 0.15, arrival 0.5–1.
> - **Braking:** ships plan their braking on the stronger of the pull here and at the
>   destination, since pulls grow steeply toward a mass. Without it they overshot deep stations.
> - **7e:** one gravity tractor keeps a sighting slow, not perfectly still: it can only pull. A
>   1 unit/s flow drops to 0.02 in 45 s, then drifts up to about 0.36 now and then and is pulled
>   back. The Anchor swings round the sighting, never through it.
> - **7f:** the Tender's effect shows from mass scale 0.28 to 0.35 in its scenario pair
>   (frame-slides, tender-holds).
> - **7g:** the fall is short (a twentieth of the way in, or 10 s). A heavy object weighs within 2%
>   by one orbit; a light one (rigid shapes at the sector's laws) is too slow to orbit in 4
>   minutes, so it is weighed by its fall alone, weak.
> - **Ship masses (v18):** an Anchor's pull at its hull (6.9) nearly matched its engines (7), so
>   Anchors locked together, and other ships weighed as much as rigid sightings. Every ship but the
>   Anchor is now 10× lighter (the Tender's output scaled to match); the Anchor keeps 250 with a
>   radius-10 hull (pull at the hull 2.5). Spiral-out steering is parked in the brainstorm.
> - **Not done from the plan:** mass isn't in the logbook window (it is in the Anomaly panel, the
>   Lens and the agent API).

## Context

- **Where Step 7 came from:** the Step 6 playtest and the long forces discussion that followed. Step 7 was "pushback" built on a thick-fluid premise. The operator chose **real vacuum physics**.
- **Built now (Newtonian gravity):**
  - every body has mass;
  - Pull and Tide act on everything;
  - ships keep their momentum and fight gravity with limited thrust.
- **Deferred to a later Relativity session** (they only become felt together, when light is slow):
  - Spin (frame-dragging) and time dilation;
  - Ripples, Lensing and light delay.
- **The speed of light** is a slider in a dev-only **force lab**. A finite value there previews time dilation and Spin. The game itself runs with c = ∞.
- **The same push also carries the four agreed fixes:**
  - camera pan speed;
  - capture feedback;
  - move-aim drift;
  - text selection.

### Rules for this push
- Every commit is separate.
- Nothing is pushed.
- At two marked points I pause and ask the operator to playtest.

## Settled decisions

| Topic | Decision |
|---|---|
| Physics | Real vacuum. Bodies coast, nothing slows for free, and ships brake by thrust (already true in `steer`). The top speed stays as a cruise limit. |
| Forces now | **Pull** (Newton) and **Tide**. Tide needs no code: each body feels its own pull. |
| Later | A Relativity session (Spin, time dilation, Ripples, Lensing, light delay, slow light) and a merging session. Appraisers are parked. |
| Light speed | A lab slider. When finite, the lab previews time dilation and Spin with real formulas and says "no light delay". The game stays at c = ∞, with bit-identical results. |
| Anomaly mass | From the **full object**: its motion energy × size³ × one mass-scale law. Rigid shapes, tori and the loop are constant; chaotic flows fluctuate. |
| Natural variation | Spin rates, flow rates, the loop's period, Lorenz F and the faint amplitude vary per sighting, as size already does. Mass ranges overlap between types. |
| Sector edge | A sighting that coasts out of the sector fades. |
| Touching | Everything passes through everything (no collisions). Merging comes later. |
| Entering anomalies | Allowed, physics only: inside a body the pull falls toward the centre (inside-ball law). No damage. |
| Anchor | **Place** is a gravity tractor: the Anchor hovers, its own mass pulls, and its thrust drains charge. **Time** keeps the observation hold (×0.4). With both off it follows the sighting free and recharges. |
| Tender (new) | Power beaming. **Wide** shares power among ships within 50; **narrow** gives it all to one ship within range. More power means more thrust for ion-drive ships. |
| Gravimeter (new) | Weighs by **fall, then orbit timing**. Readings are evidence (panel row, logbook, Lens) and do **not** change classification rules. |
| Force lab | `?lab` on the dev server only, left out of the build. Scenarios are saved as repo files and double as automated tests. A gravity view is a toggle in the lab only. |

## How I'll work
- **Batches:** multi-file edits go in one batch per commit through `apply-edits.mjs`, recreated in this session's scratchpad, so the operator's tab reloads once.
- **Browser tests:** only at `http://test.localhost:5173`, including `?lab` there. I switch the pane back to the operator's tab afterwards and never touch their storage.
- **Every commit:** `npm test`, `npm run typecheck` and `npm run build` pass. The page bundle holds no hidden-spec names and no lab code.
- **Rules version:** every commit that changes simulation results bumps `RULES_VERSION` (`src/shared/version.ts`) and re-records the golden snapshot (`tests/session.test.ts`). The operator's world resets at the first one.
- **Commit identity:**
  - game repo: its own local identity;
  - idea home: `git -c user.name="Orion Collins" -c user.email=…`, using the address from `git log -1 --format=%ae`.

## Build order (13 commits, a 14th if lab tuning changes the laws; 2 pauses)

### D: Docs (idea home, 1 commit)
- **`GAME_01_BRAINSTORM.md`:**
  - a **Forces** section covering the decisions table above, the real-physics grounding and the tuning trade-off (see the Physics reference);
  - the resume pin updated;
  - **Tabled additions:**
    - the Relativity session;
    - the merging session: the transversality rule, the computed attractor dimensions (Lorenz-96 N=5 ≈ 2.89, N=6 ≈ 4.02), collisionless pass-through, and merges as products, sync or compounds;
    - appraisers;
    - the long-form chunked world and warp gates;
    - shared time in multiplayer, chunk snapshots;
    - a gravity-detection unit with sensitivity upgrades;
    - fuel and flip-and-burn;
    - a hull and damage system, and sampling;
  - **the UI-overhaul list:**
    - camera bookmarks (keys to be decided; Ctrl+F1–F4 to save, F1–F4 to jump suggested);
    - Shift-click to drop from a selection;
    - Ctrl-click for all of a type, on screen or within the current selection;
    - clicking a portrait selects that unit;
    - a 2D/3D portrait toggle;
    - a per-unit panel with stats, Hold, Patrol, Move and actions;
    - an idle-unit tracker;
    - a per-panel text-selection toggle.
- **New `GAME_01_PHYSICS_PLAN.md`:** a copy of this plan, kept in sync with this file. `GAME_01_PART_2_PLAN.md`'s Step 7 points to it, and both plan copies are synced.
- **Memory:** `memory/game-01-brainstorm.md` gets the new plan pair and status.

### F1: Camera key pan on a square-root curve (game repo)
- **`src/client/input/camera.ts`:**
  - Export a pure `keyPanSpeed(distance) = min(15·√distance, 1.344·distance)` in world units per second. The second term is a guard: never more than 1.4× today's on-screen speed up close.
  - Add `panWorld(right, forward)` and `liftWorld(dy)` (world-unit moves along the yaw axes).
  - Mouse-drag `pan(dx, dy)` stays screen-anchored.
- **`src/client/input/controls.ts`** (key pan, about lines 337–347): step = `keyPanSpeed(rig.distance) × dt × camera.panSpeed` for pan and rise/sink.
- **Test** (`tests/camera.test.ts`): the curve gives 50 → 67, 170 → 196, 2,750 → 787, and the guard applies below about 125.

### F2: Say when a capture isn't kept
- **`src/client/ui/hud.ts` `resolveNotes()`:** when a new reading isn't kept, build a reason from the observation:
  - projection: points overlapped / crowded view (clarity %) / watched only N s;
  - scan: a quick scan can't hear faint directions;
  - probe: ambiguous.
- **Where it's said:** through a hook that `main.ts` wires to `companion.say()` (the Lens), for example: "Crowded view (62%): your earlier capture of β was stronger, so it was kept." The row note stays.
- **Thresholds:** if the client needs `CLEAR` / `WATCH_SECONDS`, move them from `src/sim/instruments/projection.ts` to `src/shared/`.
- **Agents:** the help text says how to compare `evidence.*.observationId` with a new observation.

### F3: Move marker stays under the cursor
- **`src/client/input/controls.ts`:**
  - Remove `MoveMode.offset` and its set-on-release.
  - `updateMoveGround` aims on the **destination's plane** (`y0 + dy`).
  - A pinned height drag puts the marker at the point on its vertical line closest to the cursor ray.
  - Fallback: the old pixel mapping when the view is within about 15° of straight down.
- **`src/client/render/scene.ts`:** expose the cursor ray (origin, direction) next to `rayToPlane`.
- **`src/client/input/aim.ts`:** a pure `closestOnVertical(rayOrigin, rayDir, x, z)` helper, tested.
- **The operator playtests** this one; adjust after.

### F4: Text selection
- **`src/client/style.css`:**
  - `#hud` and `#labels` get `user-select: none`.
  - `user-select: text` for the Lens log (`.companion-log`) and the bodies of the Chronicle (`.feed`), Logbook and Plate windows.
  - Buttons stay unselectable.
- **`controls.ts` `onDown`:** `preventDefault()` for every canvas press, so a drag from space never starts a selection.
- **`src/client/ui/companion.ts`:** a click doesn't skip ahead when it made a text selection.

### 7a: Natural variation (rules v8)
- **`src/sim/lifecycle.ts` `SightingSource.next()`:** draw per-sighting params. The ranges live with the catalogue in `src/content/catalog.ts`:
  - rigid ω₁, ω₂ ×0.9–1.1;
  - torus w₁, w₂ ×0.92–1.08;
  - faint amplitude ×0.9–1.15;
  - loop period 36–44 s (below `WATCH_SECONDS` 50);
  - Lorenz F ×0.95–1.05.
- **Fixture sectors** stay fixed.
- **Test** (`tests/variation.test.ts`): sample about 30 variants per catalogue entry, then check that:
  - the existing oracles and look-alike checks still classify correctly;
  - a deep scan still hears the faint direction;
  - the loop still closes within the watch;
  - tori never repeat;
  - Lorenz stays chaotic.

### 7b: Gravity core, sightings (rules v9)
- **New `src/sim/physics.ts`:** pure and deterministic, summing in id order.
  - `Laws { G, massScale, c }`, with c = Infinity in the game.
  - `Body { id, pos, vel, mass, radius }`.
  - `accelAt(pos, bodies, laws, excludeId)`, with the inside-ball law for r < R.
  - `potentialAt`.
  - `stepFree(bodies, dt)`: velocity Verlet.
  - `freeFallPath(...)` for the lab.
  - A `cutoff` parameter (∞ for now) so physics never assumes a sector, ready for chunks.
- **Mass:**
  - `AnomalyModel.energy()` in `src/sim/anomalies/spec.ts`. It is the kinetic energy of the body's motion in its own space, per unit size, per game second:
    - **rigid** (`polytope24.ts`): exact rotational energy, constant;
    - **torus and loop** (`flows.ts` `PhaseFlow`): mean over their whole motion, computed at spin-up (their motion conserves energy);
    - **Lorenz-96** (`lorenz96.ts`): mean of ½|f(x)·timeScale|² over the recent body (the last 64 parts), so it fluctuates (an open, forced system).
  - Mass = `massScale · R³ · energy / scale²`.
- **`src/sim/world.ts`:**
  - `AnomalyRuntime.drift` becomes `vel`.
  - Replace `driftSighting` (the edge bounce) with a physics phase in `step()` after `model.advance`. Sightings move in **world time**, not on their own clock.
  - Spawning (`spawnPlan` in `lifecycle.ts`) gives an initial velocity (2–4 units/s).
  - The station velocity becomes `an.vel`.
  - **Sector rule:** past `sector.radius`, the sighting fades through `fade(an, 'drifted')` with its own event text and Lens line.
- **`SectorDef`:** gains `laws?` (default `LAWS_01` in content) and optional anomaly `vel`.
- **Test** (`tests/physics.test.ts`):
  - two-body momentum is conserved;
  - Verlet energy drift stays bounded over 100 orbits;
  - a circular orbit's period matches Kepler within 0.5%;
  - the pull is continuous at a body's surface;
  - superposition holds;
  - results are deterministic;
  - masses are constant or fluctuating per family;
  - the edge fade works.

### 7c: Ships under gravity (rules v10)
- **`src/sim/units.ts`:**
  - `UnitStats` gains `mass` and `thrust`. Acceleration = thrust ÷ mass, with today's values kept.
  - `steer` and `brake` take the local pull `g`:
    1. compute the wanted acceleration;
    2. subtract `g` (feed-forward);
    3. clamp to thrust ÷ mass;
    4. `vel += (a_cmd + g)·dt`.
  - `Unit.strain` = |a_cmd| ÷ a_max.
- **`world.ts` `updateUnit`:**
  - `g = accelAt(u.pos, …)` from every other body.
  - **Pushed off station:** while measuring, live or holding, a ship more than about 3 units off its station adds pushed ticks. Its readings (`finishScan`, `capture`, `finishProbe`) lose quality and gain the reason "pushed off station by gravity for N s".
- **Views:** `UnitView.strain` and `AnomalyView` velocity in `src/sim/visibility.ts` and `src/shared/protocol.ts`, and the same in the agent `getView`.
- **Tests:**
  - a ship holds station when the pull is below its acceleration and slides when it is above (the reading says so);
  - a free-falling pair stretches along the line to the mass.

### 7d: Force lab and relativity preview (rules v11) · **PAUSE 1**
- **Entry:**
  - `main.ts`: `LAB = import.meta.env.DEV && ?lab`, with dynamic `import('./lab/lab')` so the build drops it.
  - Lab mode skips the dev resume and every autosave write (`hud.ts` `writeSave`).
- **Worker:** `src/server/host.ts` answers dev-only `{kind:'lab', op}` messages, guarded by `import.meta.env.DEV` and lab mode:
  - load a scenario;
  - set laws;
  - add or remove or edit a body;
  - pause, step one tick, speed;
  - request state.

  It replies `{kind:'labState'}` with the truth: masses, per-source pulls, strain and clock rates. That reply is never sent in the game.
- **Scenarios:**
  - `src/sim/scenario.ts`: a scenario turns into a `SectorDef` plus laws (used by both the host and the tests).
  - Saved in `lab/scenarios/*.json` by a dev-server plugin in `vite.config.ts` (`configureServer`; GET list, GET or POST by name).
- **UI** (`src/client/lab/`):
  - a Lab panel (panels framework): scenarios (load, save as), sliders for G, mass scale and **c** (with an ∞ switch), time controls, add anomaly (generator + params) or ship, and a readout for the selected body;
  - **gravity-view toggles:** field arrows on a horizontal slice through the selected body, free-fall paths (60 s ahead), and ship strain bars.
- **Relativity preview** (`physics.ts`; active only when c is finite):
  - **Clock rate:** √(1 − 2Φ/c² − v²/c²), applied to sighting clocks and ship work timers.
  - **Gravitomagnetic (Spin) term:** from each rigid shape's angular momentum in our space. Each sighting gets a fixed hidden 3D orientation from the seed.
  - **Safety:** a test asserts the golden is unchanged at c = ∞.
- **Seed scenarios + `tests/scenarios.test.ts`.** Every scenario runs headless for its stated number of ticks. Generic checks: deterministic, finite values, energy bounds. Each scenario also has its own expectations:
  - two-body orbit period;
  - station held or sliding;
  - tide on a pair;
  - time-dilation factor equals the formula;
  - Lense–Thirring node precession matches 2GJ/(c²a³) within tolerance.
- **PAUSE 1:**
  1. The operator tries the lab.
  2. We tune G and the mass scale against the targets below.
  3. The tuned laws go into `LAWS_01`, as their own commit if they change.

### 7e: Anchor, Place + Time (rules v12)
- **Command:** `stabilize {unitId, anomalyId, time?, place?}` (both default on) and `setAnchor {unitId, time, place}` (`protocol.ts`, `world.ts` validate and apply).
- **Phases:** travel, then holding (any toggle on) or following (both off).
- **Place:** the Anchor (heavy, mass set in the lab) takes station on the side that pulls the sighting toward rest and hovers there. **Gravity itself does the tugging; there's no special force.** Drain ∝ the thrust impulse it spends.
- **Time:** today's ×0.4 clock hold and its drain (`lifecycle.ts` `clockRate`, `ANCHOR`).
- **Both off:** no drain, recharges.
- **Also:** HUD toggles and tooltips (`hud.ts` dispatch and fleet card), agent `anchor()` / `setAnchor()`.
- **Tests:**
  - the Anchor stops a coasting sighting at 4 units/s within about the target time (a scenario);
  - following drains nothing;
  - Time behaves as before.

### 7f: Tender (rules v13)
- **New unit:** `tender` (`protocol.ts` `UnitKind`, `UNIT_STATS` with mass, thrust and power, `START_FLEET`, hull and icon in `ships.ts` / `textures.ts`).
- **Command:** `beam {unitId, mode: 'wide'|'narrow'|'off', targetId?}`.
  - **Wide:** splits power equally among ships within 50.
  - **Narrow:** gives all of it to one ship within beam range.
  - **Effect:** a receiver's thrust limit rises by thrust-per-watt × its power share (ion drives: thrust ∝ power).
  - **Drain:** ∝ power actually drawn. Receivers only draw what their controller needs beyond their own thrust.
- **Also:** HUD mode control, zone ring and beam line (`overlays.ts`), agent `beam()`.
- **Tests:**
  - a Witness Frame that slides near a heavy sighting holds under a wide beam;
  - a narrow beam reaches a far ship;
  - there's no drain when nothing draws.

### 7g: Gravimeter (rules v14)
- **New unit and instrument:** `gravimeter`. It is not one of the three instruments that classification requires, so the companion's progress line is unchanged.
- **Command:** `weigh {unitId, anomalyId}`. Phases:
  1. travel;
  2. **falling:** engines off for about 10 s while tracking, which gives a coarse mass;
  3. **orbiting:** an insertion burn to a circular orbit at R + 40, using the coarse mass, then engines off and timing until one full orbit, which gives M = 4π²a³ / (G·T²);
  4. done.
- **`GravimeterObservation`:** `{mass, sigma, steady, orbits, perturbation}` and an evidence slot `mass`, ranked by `better()`.
  - **Good:** at least one orbit with under 5% pull from other masses.
  - **Weak, with reasons:** for example "another mass pulls on the orbit (12%)".
  - **Steady or varying:** a mass that changes (chaotic flows) is reported honestly.
- **Not used by `classify.ts`.** It shows as a row in the Anomaly panel, in the logbook, as a Lens line and in a "Weighing" field-guide note.
- **Also:** the orbit trail render, the Weigh dispatch button, agent `weigh()`.
- **Tests:**
  - a lone sighting is weighed within 2%;
  - a neighbour gives a weak reading with its reason;
  - Lorenz is flagged as varying.

### 7h: Presentation, parity, docs · **PAUSE 2**
- **Fleet cards:** a strain bar, Anchor Time/Place state, Tender beam state, Gravimeter phase.
- **Lens lines:** first strain and first slide, drifted out, tractor, beam, weighed.
- **Field-guide notes:** everything falls, tides, weighing, drifted away.
- **Help rows and tooltips** for every new control.
- **Agent `help()` and `getView` fields:** strain, velocities, and the Anchor, Tender and Gravimeter states.
- **Docs and records:**
  - `README.md`, `docs/PROTOCOL.md` (new commands, plus the dev-only lab messages), `docs/INSTRUMENTS.md`;
  - Done records in both plan copies and the brainstorm;
  - the memory update.
- **PAUSE 2:** the end-of-Step-7 playtest on a fresh world.

## Physics reference
- **Gravity on a body:** a = Σᵢ G·Mᵢ·(rᵢ − r) / |rᵢ − r|³. Inside a body (|r| < Rᵢ): a = G·Mᵢ·r / Rᵢ³, continuous at the surface. A body's own mass never changes how fast it falls (equivalence principle).
- **Integration:** sightings use velocity Verlet. Ships use thrust-limited semi-implicit Euler. Both are deterministic at 10 Hz, with substeps only if the lab shows close passes need them.
- **Tuning trade-off** (a real consequence, set in the lab): the same masses that pull ships near a sighting also pull sightings toward each other across the sector. Stronger local gravity means faster sighting motion. Targets:
  - pull at working stations (about 60–90 from the centre): 1–5 units/s². The Witness Frame (acceleration 6) struggles only near the heaviest; scouts (14) never do;
  - sighting speeds mostly 2–6 units/s (today's drift is 2–4), with close passes kept below scout cruise (26);
  - Gravimeter orbit at R + 40: about 30–60 s;
  - the Anchor stops a 4 units/s sighting in about 40 s;
  - the Tender's full beam about doubles a scout's thrust.
- **Relativity preview** (lab only, finite c): weak-field clock rate √(1 − 2Φ/c² − v²/c²). Gravitomagnetism follows Mashhoon's GEM convention and is checked against Lense–Thirring precession. No light delay: the lab labels it partial.

## Verification
- **Each commit:** `npm test`, `npm run typecheck`, `npm run build`, plus a check that the bundle in `dist` contains no lab module or hidden names.
- **Golden:** re-recorded at each rules bump, and unchanged by the relativity code at c = ∞.
- **Browser** (`test.localhost:5173`, storage never shared with the operator), using `geometrica.*`, page text and one screenshot at most per check:
  - **F1:** key pan speed at near and far zoom.
  - **F3:** the marker stays under the cursor after a height drag; the top-down fallback works.
  - **F4:** no highlighting when dragging; Lens, Chronicle, Logbook and Plate text can be selected; selecting doesn't skip a Lens line.
  - **F2:** a crowded capture after a clear one gives a Lens line.
  - **7b–7c:** sightings coast and curve; a slide shows a strain bar and a "pushed off station" reason.
  - **7d `?lab`:** load and save a scenario (the file appears in `lab/scenarios/`), sliders, gravity-view toggles, the c slider changes clock rates, nothing written to storage.
  - **7e–7g:** the toggles, beam and weighing flows from the HUD and through `window.geometrica`.
- **Scenario tests** (`tests/scenarios.test.ts`) cover every physics behaviour above.

## Critical files
- **Sim:** `src/sim/physics.ts` (new), `src/sim/scenario.ts` (new), `src/sim/world.ts`, `src/sim/units.ts`, `src/sim/lifecycle.ts`, `src/sim/visibility.ts`, `src/sim/anomalies/{spec,polytope24,flows,lorenz96}.ts`.
- **Content and shared:** `src/content/{catalog,sector01,companionLines}.ts`, `src/shared/{protocol,version}.ts`.
- **Server:** `src/server/host.ts`.
- **Client:**
  - `src/client/main.ts`, `src/client/agentApi.ts`;
  - `src/client/input/{camera,controls,aim}.ts`;
  - `src/client/ui/{hud,companion}.ts`;
  - `src/client/render/{scene,overlays,ships,textures}.ts`;
  - `src/client/style.css`;
  - `src/client/lab/*` (new).
- **Build and tests:** `vite.config.ts`, `lab/scenarios/*.json` (new), `tests/{camera,variation,physics,scenarios}.test.ts` (new).
- **Docs:** `docs/*.md`, plus the idea-home docs listed under D.
