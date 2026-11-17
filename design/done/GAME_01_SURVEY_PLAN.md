# After the Step 7 playtest: Anchor circling (v19), the guided survey (v20), and small fixes

> **Status (2026-11-03):** built (see *Progress* at the end). Copied from
> `~/.claude/plans/6-ack-7-ack-breezy-glade.md`; if they differ, the newer one wins. See also
> `GAME_01_BRAINSTORM.md` › *Step 7 playtest and the survey*.

## Context

From the operator's Step 7 playtest and the probe:
- **The shadow puzzle takes too long** under the new physics. Sightings run out of time, and
  hand-aiming a parallax pair is the one instrument that isn't automated. Agreed: turn
  `projectionScan` into a **guided survey** (quick or deep) that follows the clarity meter
  warmer/colder and captures the first good reading. Manual aiming stays for now; whether the
  HUD drops it is decided after playtesting v20.
- **The Anchor swings away** while holding place (found by the probe in `gravity-tractor`). Agreed:
  when there's nothing left to correct, it **circles** the sighting instead of parking at its
  farthest distance.
- **Small fixes:** the camera follows a double-clicked sighting as it does a ship; the probe's
  orders at 0 s work; the permission settings files (T7) get written.
- **Not changing:** the scroll wheel (the operator's own mistake); sighting lifetimes (the
  operator will judge them in play); the parked AI co-op design.

The operator needs no more play on v18. Two rules bumps, one per change in outcomes (v19, then
v20); the operator's next load starts a fresh v20 world.

## Order of work: one commit each, all through the pre-commit hook

0. Close the test tab and stop its `game-test` server (approved).
1. **T7 settings** (no rules change).
2. **Probe: orders at 0 s** (tooling, no rules change).
3. **Camera follows a sighting** (client, no rules change).
4. **v19: the Anchor circles.**
5. **v20: the guided survey.**
6. **Records.**

---

## 1. T7: the permission settings files

The operator asked me to write them ("I can tweak them later").
- `.claude/settings.json` (committed) and `.claude/settings.local.json` (not committed), with the
  contents recorded in `design/done/GAME_01_TOOLING_PLAN.md` › *Progress*.
- Commit `settings.json` with the `.gitignore` line already in the working folder.
- **If the safety check refuses again** even with the operator's say-so, stop, report, and leave
  the steps for the operator (no workaround).
- The tooling plan pair: T7 marked done.

## 2. The probe: orders at 0 s

**Cause:** a scenario's sightings are found only during the first tick, so an order at tick 0 is
refused ("no resolved anomaly"). The lab steps once after loading (`runLabOp` 'load' in
`src/sim/labView.ts`); the probe doesn't.

- `scripts/probeRun.ts` `startWorld`: for a scenario, `world.step()` once before sampling, as the
  lab does. Sector and save starts are unchanged.
- `tests/probe.test.ts`:
  - a new case where an order at `at: 0` is accepted;
  - the refused order's tick moves by one (51).
- `lab/README.md` probe section: one line saying a scenario starts after its first tick, as in
  the lab.

## 3. The camera follows a double-clicked sighting

Today `focusAnomaly` (`src/client/input/controls.ts:396`) passes no follow id, and the render
loop looks the id up only among ships (`src/client/render/scene.ts:79`).
- `focusAnomaly` passes the sighting's id as the follow id, as `focusUnits` does for one ship.
  This covers the double-click, the focus key with a sighting selected, the HUD Focus button and
  the logbook, matching one selected ship.
- `scene.ts`: the follow target is a ship (`ipos`) or else a sighting that hasn't faded (`pos`,
  where it is drawn). If it's gone (faded or left the sector), the rig stops following. This
  needs a public `CameraRig.lose(why)` beside the private `stopFollowing` in
  `src/client/input/camera.ts`, with the log line "follow stop: … (gone)".
- The comment on `followId` ("Unit id …") becomes "a ship or sighting".
- Panning or lifting already ends a follow, so nothing changes there.
- **Check:** the verify-in-browser skill. In the lab sandbox, give a sighting a velocity (or
  load `gravity-tractor`), double-click it, wait, and confirm the camera target tracks it
  (`__geoDebug.camera()` / `input()`). Then pan, and confirm following stops.

## 4. v19: the Anchor circles instead of parking

**Cause** (`World.tractor`, `src/sim/world.ts:937`): when the sighting is nearly at rest, the
tractor counts as idle, backs off to its farthest distance (R + 400) and parks. Its gravity can't
be switched off, so the sighting falls towards it. Once the sighting is fast enough, the Anchor
has to swing all the way round at 12 units/s. In `gravity-tractor` the sighting's speed goes
0.004 → 0.36 units/s by 120 s.

**Fix (real physics, nothing invented):** a pull whose direction keeps turning mostly cancels
itself out.
- **While idle, the Anchor circles** the sighting at the farthest distance, at the existing
  12 units/s limit. The circle's plane is fixed when idling begins: it contains the current
  offset and a deterministic perpendicular, using the same `cross3` fallback as today. No RNG.
- **Hysteresis:** circling itself makes the sighting wobble by about a/ω (a = the Anchor's
  pull at that distance, ω = the circling rate). So it leaves circling only when the sighting's
  speed exceeds about twice that. Otherwise it would flip back to active control every lap.
- Active control (bringing a moving sighting to rest) is unchanged.
- **Expected** (rough, to be measured): a wobble of about 0.09 units/s instead of 0.36.
- **Charge:** circling needs about 0.33 units/s² of thrust (v²/r), so it drains its place charge
  slowly. Measure the hold time before and after with the probe. If circling costs much more
  than parking, circle slower. Report both numbers.

**Files:**
- `src/sim/world.ts`: `tractor()` and its doc comment.
- The stabilize order (`src/sim/units.ts`) gains `circling?: { axis: Vec3 }`. Its text is updated
  in the units.ts ANCHOR doc, `src/content/companionLines.ts:68`, `src/client/agentApi.ts:72`,
  `src/client/ui/hud.ts:414` and `:1112`, `src/client/ui/shipGuide.ts:81`, `docs/PROTOCOL.md`
  (stabilize line) and `README.md:96` if its wording needs it.
- **Scenario test:**
  - a new expectation `{ type: 'staysSlow', anomaly, after, below }`: from `after` seconds to
    the end, the sighting's top speed stays under `below`. Its type and doc go in
    `src/shared/lab.ts`, its check in `tests/scenarios.test.ts`;
  - `lab/scenarios/gravity-tractor.json` runs 300 s (one full circle is about 230 s) and adds
    `staysSlow` after it settles, with the threshold set from the probe and a margin. Its note
    is updated;
  - the `lab/README.md` table row.
- **Rules:** `RULES_VERSION` 18 → 19, and a new `"19"` entry in `tests/golden.json` (the
  failing test gives it).

**Check:**
- `npm run probe -- gravity-tractor --seconds 300 --every 10 --only an-a,anc-1`: the flow's speed
  after settling, the Anchor's distance, and its charge over time, before and after;
- `npm run check`;
- `npm run sweep -- quick` as a smoke test.

---

## 5. v20: the guided survey (quick or deep)

**What the player gets:** right-click a sighting with scouts selected, or use the Survey or
Deep survey button, and the pair finds a clear view by itself:
- it reads the clarity meter, warmer/colder;
- it captures the first good reading and lets the scouts go;
- if it runs out of tries, it captures the clearest view it saw, marked weak with its reason.

Swinging the view by hand takes over (the existing `positionPair` replaces the order).

**Facts it builds on:**
- **Pair lifecycle** (`src/sim/world.ts`):
  - apply at 427–456;
  - `follow()` recomputes `pairStations(an.pos, R, o.view)` each tick, so changing `o.view`
    and setting `phase: 'travel'` moves the pair;
  - phases at 846–917;
  - `capture(leader, follower, an, release)` at 1118 grades honestly: weak if stacked, if
    clarity < `CLEAR`, or for a flow watched < `WATCH_SECONDS`;
  - clarity is sampled at 2 Hz into `an.shadowHistory` (788–800).
- **All three angles change the shadow** (`viewBasis`). Roll only turns the baseline (the scouts
  move a few tens of units), so roll steps are cheap.
- **A rigid shape turns at 0.17–0.35 rad/s,** so a view's clarity drifts over time. The survey
  watches each view for a few seconds and takes the best moment.
- `scan` depth: `depth?: 'quick' | 'deep'`, quick by default and not validated
  (`protocol.ts:30`, `world.ts:414`). The survey mirrors it.

**The search** is a new pure module, `src/sim/instruments/survey.ts`. It decides only from
clarity readings, so it is deterministic and testable alone.
- **Settings by depth** (starting values, tuned with the probe):

  | | tries | look per view | a clear flow |
  |---|---|---|---|
  | quick | 4 | 3 s | captures at once, weak and saying "watched for only N s" |
  | deep | 10 | 5 s | holds the view and captures once watched ≥ 50 s |

- **Warmer/colder as a pattern search** around the best view so far. The neighbours are ±step
  in roll (cheapest first), then azimuth, then elevation. Starting step 0.6 rad.
  - Keep going the way that got warmer.
  - When every neighbour is colder, halve the step.
  - Below 0.15 rad, jump to a far view (azimuth + 2π/3).
- **Each view:** travel, calibrate 3 s, then look. Clarity is checked at each 2 Hz sample.
  - The moment it reaches `CLEAR`: a rigid shape is captured; a flow is captured (quick) or
    watched (deep).
  - After the look time, step to the next view: the same `o.view` / `'travel'` path and
    `an.views++`, so the history strip shows each view.
- **Memory on the same sighting:** `AnomalyRuntime.surveyBest?: { view, clarity }`. A survey
  starts from the clearest view an earlier survey found, otherwise from the approach direction
  (`viewFrom`). Nothing carries across sightings, by design.

**Files:**
- `src/shared/protocol.ts`:
  - `projectionScan` gets `depth?` and a new doc comment;
  - `OrderView` gets `survey?: { depth, view, of, clearest, watching? }`.
- `src/sim/units.ts`: the pair order's `autoCapture` becomes `survey?: SurveyState`, held by the
  leader.
- `src/sim/world.ts`: apply (depth, start view), the live-phase survey step, the finish events
  ("survey of X: clear view after N views" / "no clear view in N tries: kept the clearest
  (0.62)"), and `surveyBest`.
- `src/sim/visibility.ts`: `orderView` progress and survey fields.
- `src/client/ui/hud.ts`:
  - `VERB` becomes "Surveying";
  - ship status shows "view 3 of 10 · clearest 0.62" and "watching 32 of 50 s";
  - Survey and Deep survey buttons, mirroring Scan and Deep scan (524–526, 670–675);
  - deploy-all (718, 731) and the help rows (1100, 1123).
- `src/client/input/controls.ts:476`: deploy sends a quick survey, as the Witness Frame's
  deploy sends a quick scan.
- `src/client/agentApi.ts` HELP, `src/client/ui/shipGuide.ts` (the Scouts page),
  `src/content/companionLines.ts`: one line when a survey finds no clear view (try deep, or aim
  by hand).
- `docs/PROTOCOL.md`, `docs/INSTRUMENTS.md` (a *Survey* subsection), `README.md`.

**Tests:**
- `tests/survey.test.ts`:
  - the pure search moves on the warmer way, halves its step and jumps;
  - the same clarity readings always give the same moves;
  - deep on a rigid shape gives a good reading and releases the pair;
  - deep on a flow watches ≥ 50 s;
  - quick on a flow is weak, "watched for only";
  - out of tries, it keeps the clearest, weak;
  - a second survey starts from `surveyBest`;
  - a manual swing takes over.
- Update `tests/session.test.ts`: the demo becomes "quick scans, quick surveys" and stays
  provisional, and check the `an-o` look-alike case (122–128). Also any interface test listing
  buttons or help rows.

**Rules:** `RULES_VERSION` 19 → 20, plus the `"20"` golden entry.

**Measure with the probe and record in *Progress*:** quick and deep surveys on each kind of
object in `sandbox`. For each: time to a good reading, how many views, and how often it fails.

---

## 6. Records

- **Plan pair:** this plan copied to `design/done/GAME_01_SURVEY_PLAN.md` (the pair kept identical),
  with a *Progress* note: commits, measured numbers (survey times per object kind, Anchor wobble
  and hold time), and changes from the plan.
- **Brainstorm pin:**
  - this step's decisions: survey quick/deep, guided; manual aiming kept for now; lifetimes
    untouched; wheel closed as user error;
  - **how experience can count honestly**, as agreed: a later survey of the *same* sighting
    starts from its clearest view so far; *across* sightings nothing carries over, because each
    sits at its own hidden angle and carrying views over would give away hidden information;
    experience counts through **upgrades** (more tries, faster calibration: reach, not
    perception) and the **field guide** (which kinds need a deep look);
  - next: the v20 playtest.
- **The tooling plan pair:** T7 marked done.
- **`CLAUDE.md`:** the Run table needs no change; add the survey to the checklist only if a new
  command was added (it isn't: `projectionScan` keeps its name).
- **Memory:** `game-01-status.md`.

## Progress (2026-11-03)

All six steps are built, each its own commit through the pre-commit hook; nothing pushed. Rules
v20: the operator's next load starts a fresh world.

- **0.** The old test tab was already closed; its server stopped.
- **1. T7** (f9df1a2): written once the operator asked in so many words; the safety check allowed
  it this time. `settings.local.json` is ignored by git.
- **2. Probe** (a3ef0e1): a scenario starts after its first tick, as in the lab.
- **3. Camera** (3711f54): it follows a double-clicked or focused sighting. Checked in a test tab:
  - a moving flow stayed centred on screen while it moved about 16 units;
  - a pan ended the follow;
  - a sighting coasting out of the sector ended it with "follow stop: … (gone)".

  The mouse help label now says it rides along.
- **4. v19, the Anchor circles** (4685154). Measured with the probe (`gravity-tractor`):

  | | flow speed after it settles | Anchor | charge at 60 s → 300 s |
  |---|---|---|---|
  | before | cycling 0.07–0.36 units/s for good | chasing round about 100 out at ~12 units/s | 0.80 → 0.52 |
  | after | at most 0.056 units/s, 40 s to 600 s | circling 530–830 out | 0.79 → 0.64 (0.50 at 600 s) |

  The flow stays within a few units of where it came to rest (18.8, 21.5, 23.0 units from its
  start at 60, 300 and 600 s).

  **Changes from the plan:**
  - It leaves circling only above **3×** the wobble, not 2×: a normal lap already peaks at 2×.
  - It **leans:** its distance varies from the farthest to twice that, nearer on the side the
    sighting should go, so each lap leaves a small net pull that cancels drift. Without this
    the flow crept up to 0.1 units/s over half a lap.
  - It starts round **against the sighting's last drift.**
  - Scenario check: `staysSlow` under 0.1 units/s from 60 s, over a 300 s run.
  - The `lab/README.md` table gained the scenario's row, and its list of check kinds was brought
    up to date.
- **5. v20, the survey** (88f9d69). Measured with the probe: one `sandbox` object at a time,
  scouts 150 out, until the survey ends.

  | object | quick | deep |
  |---|---|---|
  | 24-cell | 11 s, 1 view | 11 s, 1 view |
  | tesseract | 38 s, 4 views | 57 s, 5 views |
  | 16-cell | 43 s, no clear view in 4: kept the clearest (72%), weak | 88 s, 8 views |
  | 5-cell | 9 s, 1 view | 9 s, 1 view |
  | chaotic flow (5D / 6D) | 9 s / 25 s, weak (short watch) | 118 s / 79 s, good |
  | torus flows, loop | 9 s, weak (short watch) | 56 s, good |

  Every deep survey ended good. **Changes from the plan:**
  - A deep survey watching a path waits up to 10 s more after the 50 s for a clear moment, as a
    player would. Chaotic flows went from 230 s with 4 captures to 79–118 s.
  - A clear capture that still comes out weak (pulled off station, say) keeps a deep survey
    going while it has views left.
  - The rest:
    - `normalizeView` moved to `projection.ts`;
    - `orderView` takes the tick, for a path's watch progress;
    - the short-watch reason now also suggests a deep survey;
    - the anomaly panel gives the scouts a row of their own (Survey, Deep survey, Hold view);
    - the companion speaks when a survey finds no clear view.
  - **Checked in a test tab:** the Deep survey button sent the pair. The panel read "deep
    survey · view 2 of 10 · clearest 73%". The survey ended good (8 points, 24 edges, 92%)
    after 5 views, with no console errors.
- **6. Records:** this note, the brainstorm (*Resume here*, *Step 7 playtest and the survey*,
  including how experience can count honestly), the tooling plan pair (T7 done), memory, and
  the verify-in-browser skill (an edit hot-reloads the test tab too).
- **Not checked:** starting `game-test` while the operator's own `game` preview runs.
