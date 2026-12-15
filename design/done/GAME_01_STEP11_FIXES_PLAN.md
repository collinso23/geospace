# Step 11's playtest: the fixes

> **Status (2026-12-10): built and closed** (rules v67 to v69). Approved by the operator the day it was
> drafted; this is the only copy. What was built: the history's entry for step 11's playtest fixes;
> choices made while building: the brainstorm's *Step 11 playtest (2026-12-10)* › *Decided while
> building the fixes*.
>
> **Background:** the brainstorm's *Step 11 playtest (2026-12-10)*: the findings, and *Answered*
> (the operator's answers, finding by finding, reviewed the same day); the playtest's plan
> ([GAME_01_STEP11_PLAYTEST_PLAN.md](GAME_01_STEP11_PLAYTEST_PLAN.md)); the 11e fixes plan,
> whose shape this follows ([GAME_01_11E_FIXES_PLAN.md](GAME_01_11E_FIXES_PLAN.md)).

## Context

Step 11's playtest found 14 things. The operator answered each one and reviewed the answers. This plan
builds what they agreed, and leaves the rest as decided ("no change": findings 2, 3, 4 and 5).
- **Part 0** closes the playtest's records.
- **Part 1** runs the two checks that need no code.
- **Parts 2 to 6** are the fixes, with order queues last, as agreed.

Each part that changes the sim bumps `RULES_VERSION` (66 now), with the golden entry added last.

## Choices made in drafting (for the operator to check)

The code search raised these. Each is my choice, not yet agreed:
1. **The two checks come first.** The review's order was structures, rides, launching, true words, the
   checks, queues. The checks move to the front because finding 12, something speeding a flow up, may
   bear on the tow's estimate in Part 5.
2. **A light partner is refused above the engines, by the player's weighing,** and warned from 90%.
   The answer agreed "a warning". But this is how a heavy partner is already checked (11e), and
   today's check misses a light partner only because its sign is wrong.
3. **A crossing ride can't be queued:** its route is worked out when it is given. A ride within the
   galaxy queues.
4. **A docked ship's queue waits** until it has undocked and launched clear, so the orders can be
   queued first and the ships undocked after.
5. **Launching is a state of its own, not an order:** an order given while a ship launches waits for
   it to get clear, so the launch can't be cut short.

## Part 0: close the playtest's records (records only)

- **The playtest plan** (`GAME_01_STEP11_PLAYTEST_PLAN.md`):
  - a closing progress note;
  - `git mv` into `design/done/`, and its links fixed as the `close-step` skill says.
- **History:** `## 2026-12-10: step 11's playtest`, rules v66 (unchanged):
  - the commit 9d05f32;
  - the pace and the 14 findings, in a few lines;
  - the answers;
  - the new working rule: the test tab works behind the operator's tab.
- **The build order's line for step 11:** the playtest was played and answered; the fixes follow, in this
  plan.
- **Status:** the next priority is this plan (Part 1 next), and this plan is the live plan.
- **Memory:** the status line in the index.
- **Links check:** `node .claude/skills/close-step/check-links.mjs`.
- **Commit, when asked:** "Step 11's playtest answered, and the watching rule". It covers `CLAUDE.md`,
  the browser skill, the brainstorm, the status, the history and the plans.

## Part 1: the two checks (no code)

- **Finding 12, a probe run:**
  - the lab's `game` scenario, with the heavy flow (about 19,000) Phase B towed;
  - `npm run probe -- game --only <its id> --every 1 --events`, over ten minutes;
  - each body's pull on it, so the run shows what speeds it up: a body the view doesn't show, the
    Anchor's own let-go, or something else.
  - The result goes to the operator before anything is decided. A bug becomes a part of its own, on
    their yes.
- **Finding 14, the frame rate:**
  - on `game-test`, the one time my tab comes to the front, over theirs;
  - like for like with 11g: the lab's sandbox, every path and every coverage drawn, at 1× and 16×;
  - at the pane's own size and at 1,280 × 800 (`resize_window`, then back to desktop);
  - then a busy game world;
  - the numbers written into the progress, with the pane size and any watching tab noted.

## Part 2: the Anchor tows structures (rules v67)

- **The command:** `tow` gains `structureId?: string`, used in place of `anomalyId` (exactly one of the
  two). The doc comment in `src/shared/protocol.ts:56-63` is updated.
- **Validate** (`world.ts:946-952`). It is refused only when impossible:
  - the target isn't a structure (a ship flies itself);
  - the structure isn't placed: it is still docked, or still flying to its place under orders of its own;
  - the structure is in another galaxy.

  The orbit variant (`orbitProblem`, 3469) works for a structure too. Its weight is known exactly
  (`massOf`), so a structure needs no weighing.
- **One accessor for what is towed.** Today the tow reads a sighting directly in apply (1242-1260),
  `updateUnit` (3209), `tractor` (3327-3380), `towAim` (3390-3416), `towDone` (3424-3460), `follow`
  (2997) and `towCost` (1114). Each read goes through one accessor instead. It gives the target's
  `id`, `name`, `pos`, `vel`, `radius`, `layer` and known weight, from either a sighting or a unit.
- **The physics:** a placed structure already feels the Anchor's weight through its own `coast`
  (`unitBodies`, 2814). The tractor holds the same hover distance it uses for a sighting. A Research
  Station feels at most about 0.23 u/s² from it, a buoy about 0.32.
- **Ending:** on arrival the tow holds the structure in place, as it does a sighting. If the structure
  crosses the rim, the tow ends. The release helpers (`shipOf`, `sightingOf`, units.ts:79-81) learn
  about tows of structures.
- **The client:**
  - `startTow` (`controls.ts:591-608`) also picks a placed structure;
  - the Anchor's card and Ships page (`src/client/kinds/anchor.ts`);
  - `orderView` (`visibility.ts:68`) and the status line (`hud.ts:150`).
- **Docs:** the agent help (`agentApi.ts`), `docs/PROTOCOL.md`, README.
- **Tests:**
  - in `tests/tow.test.ts`:
    - a drifting Research Station is towed back and held;
    - a buoy is towed into orbit round a weighed sighting;
    - the refusals: a ship, a docked structure, one not yet placed;
  - a lab scenario `tow-structure.json`: a station drifting off, with an Anchor (also a scenario test).
- `RULES_VERSION` 67; the golden entry last.

## Part 3: the ride checks its stop as it slows (rules v68)

**Measured first** (throwaway scripts in the scratchpad, as `CLAUDE.md` asks for physics):
- **The cases:**
  - partners of about −600, −1,500, −3,900 and −8,000;
  - the Mothership with 0, 1,000 and 2,260 of ballast;
  - rides of 1,000, 2,500 and 8,000;
  - one crossing (the lab's `cross`).
- **For each:** the speed-up and slowing seen against what the countdown assumes, where it comes to
  rest, whether the pair parts, and the charge used.
- **Finding 7 first:** why matched weights slowed at about 1.5 u/s² after speeding up at about 1.
- **Finding 8 too:** a heavy Mothership with a light partner. In the code search, the travel phase
  steers to its place matching the partner's speed but not its fall toward the Mothership
  (`world.ts:2110-2128`; only `holdOn` uses that, within 12 of the place). And nothing at the order
  checks a light partner: the push check is signed (`world.ts:810`, `1018`), so a partner lighter
  than the Mothership is never checked.

**The fix, its numbers set by those measurements:**
- **A reserve:** the countdown (`report`, world.ts:2081-2109) flips when the stop at
  (1 − `RIDE.reserve`) of the pull would reach the point. `RIDE.reserve` starts at 0.1.
- **The stop checked every tick while slowing** (2148-2176):
  - from the pair's speed and the distance left, the braking it needs (the same stop formula,
    light speed included);
  - the gap widens to give no more than that: gap = √(GM ÷ need), between `rideGap` and a set most;
  - the gap changes no faster than the hold can follow (`RIDE.close`);
  - the lean and `releaseSpeed` use the gap as it is.
  - Needing more than its closest gap gives, it brakes fully and says once how far past the point it
    will stop.
- **The light partner:**
  - the push check counts its size either way: refused above the engines by the player's weighing,
    warned from 90%. Its words for a light partner say the partner falls toward the Mothership faster
    than its engines can keep ahead of it;
  - the travel phase steers with the partner's fall as well, as holding does;
  - going round, it keeps far enough out that the fall stays within its engines.
- **The last words** (2221 and 2138) say how far short of or past the point the pair came to rest.
- **A move during a ride:** measured in the lab (what the partner does). If it is dangerous, `warnOf`
  gains a `move` case for a riding Mothership: the partner chases it and flies on at speed.
- **The estimate:** `rideEstimate` (3782) counts the reserve. The riding pair's path ahead
  (`pathAhead.ts:186`) still ends at the point.
- **The path ahead with no order** (`pathAhead.ts:82-91`; the fixed string is pinned in
  `tests/pathAhead.test.ts:123`, `199`). A ship whose engines, by the pulls the player knows, can't
  hold it or can't stop it soon gets a coast path and words saying so (from `coastPath`, 151-183).
  Otherwise the words stay.
- **The ride sweep:** `npm run sweep -- ride`, after `scripts/sweep.ts`. It runs the measured grid and
  writes `lab/sweeps/ride.{json,csv,html}`. Each case passes if the pair comes to rest within 1% of the
  distance or 50 units, whichever is larger, unparted (the margin the measurements reach is pinned).
  A small grid of it becomes `tests/rideSweep.test.ts`, kept to a few seconds.
- **Other tests:** `ride.test.ts`, `rideHonest.test.ts` and `crossing.test.ts` adjusted; the light
  partner's warning and refusal; the last words. The lab's `ride` and `ride-flip` scenarios still pass.
- `RULES_VERSION` 68; the golden entry last.

## Part 4: ships launch clear of the Mothership (rules v69)

- **Undock** (`world.ts:1379-1397`): the ship still comes out at its formation slot. It then
  *launches*, held in a new `u.launch` state that sits apart from its order:
  - it flies straight out from the Mothership, measured from the Mothership, which may be moving;
  - it stops launching once the Mothership's pull is at most a quarter of its engines (the 11e
    Miner's rule), and at least clear of the hull.
  - At 3,800, a Miner launches to about 55.
- **Orders while launching** are accepted. They start once the ship is clear, and the reply's note
  says it flies clear first.
- "Can't go further" stays as it is: no hint to dock again.
- The status line says "Launching: clear of the Mothership's pull", and agents see `launching` on the
  unit.
- A move whose line passes a heavy Mothership elsewhere stays in *Known, left alone*, like the heavy
  flow.
- **Tests:**
  - in `tests/dock.test.ts`, at 3,800 (ballast), a Miner undocks and moves across the Mothership, and
    arrives (before: it fell to the centre);
  - an order given while launching waits;
  - `buoy.test.ts`, `research.test.ts` and the others that undock and then move, adjusted.
- **Docs:** the agent help, PROTOCOL, README, the Ships page of the Mothership.
- `RULES_VERSION` 69; the golden entry last.

## Part 5: true words (rules v70)

- **Clearing the ballast shown** (validate, `world.ts:862`):
  - accepted within what the display rounds away (`fmtWeight` rounds to whole numbers at 10 and up),
    clearing what is carried;
  - `warnOf` gains a case for clearing. It says how much heat goes into the store and how much radiates
    away: the lost heat is need + heat in the store + the reactor's output over the job − the room
    (`yardStep`, 2457-2466). Converting under way is mentioned when it changes that.
- **The fleet limit:**
  - when a build brings the fleet to its limit (apply, 1312), a chronicle line says so and names the
    research ("research the Fleet limit at a Research Station to raise it");
  - the refusal (851) says the same; at the top level (28) it says the limit is at its most.
- **The tow's estimate counts the target's own speed** (`towCost`, 1114-1118):
  - the part of its motion away from the target must first be taken off, at the tractor's strongest
    pull (`TOW.margin`·G·250 ÷ near²);
  - this adds speed ÷ that pull in seconds, and speed² ÷ (2 × that pull) in distance;
  - it also counts where the target will be by the time the Anchor reaches it.
  - The warning names the speed. Checked against the playtest's case (19,000 at 11 u/s, which ran dry)
    and the 11e measurements (`TOW_COST`, units.ts:355), it still errs high. It covers structures too.
- **Tests:** `yard.test.ts` (82-98, 167-207), `warnings.test.ts`, `tow.test.ts`, `upgrades.test.ts`.
- **Docs:** the agent help and PROTOCOL, where they quote these words.
- `RULES_VERSION` 70; the golden entry last.

## Part 6: order queues, Shift to queue and Ctrl for height (rules v71)

**The sim:**
- **The flag:** every command that gives a ship an order takes `queue?: boolean`: move, follow,
  scan, projectionScan, probe, stabilize, tow, weigh, sense, soundRim, dock, ride, mine and transfer.
  - Without the flag, a new order replaces the current one and clears the queue, as now. `stop`
    clears it too.
  - The instant commands take no flag: build, ballast, convert, research, beam, undock, link.
- **The queue lives on the unit** (`Unit.queue`). It is saved with the snapshot as it stands (snapshots
  walk every field), and the command log replays it exactly.
- **Checked when given:** `validate` gets a queued mode that refuses only what can't change: an
  unknown ship or target, the wrong kind of order, a target faded or left, a point on the sighting. The
  checks of the ship's state wait for the start (charge, docked, the yard busy, alongside).
  - The reply's note says where in the queue the order is, that it is checked again when it starts,
    and, when it waits behind an order that never ends by itself (a hold, a follow), that it waits
    until that one is stopped.
- **Starting the next:** about 45 places end an order today, so there is no single hook. Instead, a
  pass at the start of each tick, after the pending commands apply, takes each ship with no order, a
  queue, not docked and not launching, and starts its next queued order:
  - checked in full; `warnOf` gives the chronicle line;
  - impossible by then, it is skipped with a chronicle line, and the next is tried.

  Moves that end an order (a transfer backing away, a tow into orbit let go) count as part of it. A
  docked ship's queue waits until it has undocked and launched, so "queue the orders, then Undock all"
  works.
- **A crossing ride isn't queued:** its route is worked out when it is given (`plans`, cleared every
  tick), so a queued crossing ride is refused with words that say why. A ride within the galaxy
  queues.
- **What the view shows** (`orderView`): `UnitView.queue`, each entry's type and target (a point, a
  sighting or a ship). These are the player's own orders, so nothing hidden is shown.

**The client:**
- **The keymap** (`keymap.ts:95-108`):
  - a new pointer role `queue` (Shift), sharing Shift with `selectAdd`;
  - `movePreview` moves to Control (the help: "hold to preview a move");
  - `groupSet` stays Control.
  - A saved key map that predates `queue` and has `movePreview` on Shift moves it to Control (`load`,
    334-360).
- **Controls:**
  - every way an order is given passes `queue` when Shift is held: the right-click on space, a
    sighting or a ship (`controls.ts:955-985`, `moveSelectionTo`, `instrumentOrders`, `orderAtShip`),
    the picks that aim an order (tow, ride, rim, transfer, dock), the order buttons on the cards, and
    the anomaly panel's dispatch;
  - Ctrl + right-drag sets the height, and Ctrl + right-click sends the move shown; Ctrl + Shift queues
    it;
  - the preview no longer starts on the key alone (1037). It starts on the first mouse move or right
    press with Ctrl held (859-861), so Ctrl + a number doesn't flash it.
- **What the player sees:**
  - the status line adds "then N more";
  - the card lists the queue in words;
  - with order lines on, the map draws each selected ship's queued legs, fainter than its current
    line (`OrderFx`, `overlays.ts:423-438`).
- **Words:**
  - the help table, the hint bar (`hud.ts:457-468`, 1381-1389), the keys settings (`keybinds.ts`),
    every tooltip naming the modifiers, and the lab's "hold Shift" (`lab.ts:211`, `selected.ts:318`);
  - **in Firefox**, the keys settings and the help each say once that Shift + right-click opens
    Firefox's own menu, and give the two ways round it: the `about:config` setting, or binding the
    queue to another key.
- **Docs:** the agent help (`queue: true`, `getView().units[].queue`), `docs/PROTOCOL.md` (commands,
  and that a new order replaces the current one unless queued), README.
- **Tests:**
  - `tests/queue.test.ts`:
    - an order appends;
    - an order without the flag replaces and clears;
    - stop clears;
    - the next starts on every kind of end (done, stall, partner faded);
    - an impossible order is skipped with its line;
    - the note when waiting behind a hold;
    - a docked ship waits until it is clear;
    - a crossing ride is refused;
    - a save made mid-queue reads back and runs on the same;
  - `interface.test.ts`: the new defaults, the migration, and the preview not starting on Ctrl alone.
- `RULES_VERSION` 71; the golden entry last.

## Critical files

| Part | Files |
|---|---|
| 0 | the brainstorm, status, history; the playtest plan (into `done/`) |
| 1 | none (the probe, the browser) |
| 2 | `src/shared/protocol.ts`, `src/sim/world.ts` (tow paths), `src/sim/units.ts`, `src/sim/visibility.ts`, `src/client/input/controls.ts`, `src/client/kinds/anchor.ts`, `tests/tow.test.ts`, `lab/scenarios/tow-structure.json` |
| 3 | `src/sim/world.ts` (`rideStep`, `report`, `startFlip`, validate and `warnOf` for rides, `rideEstimate`), `src/sim/units.ts` (`RIDE`), `src/sim/pathAhead.ts`, `scripts/sweep.ts`, `tests/ride*.test.ts`, `tests/pathAhead.test.ts` |
| 4 | `src/sim/world.ts` (undock, `updateUnit`), `src/sim/units.ts`, `src/client/ui/hud.ts`, `tests/dock.test.ts` |
| 5 | `src/sim/world.ts` (validate, `warnOf`, `towCost`, the yard), the tests named above |
| 6 | `src/shared/protocol.ts`, `src/sim/world.ts` (submit, validate, `step`), `src/sim/units.ts`, `src/sim/visibility.ts`, `src/client/input/{keymap,controls}.ts`, `src/client/ui/{hud,keybinds}.ts`, `src/client/render/overlays.ts`, `src/client/kinds/*.ts`, `src/client/agentApi.ts`, `tests/queue.test.ts`, `tests/interface.test.ts` |

## Verification

- **Each part:** `npm run check` (967 tests now). The golden entry is added last, once nothing else
  fails.
- **Part 1:** the probe's finding and the frame rates, written into the progress and reported.
- **Part 3:**
  - the measurements before and after, written into the progress;
  - `npm run sweep -- ride`: every case within the margin, none parted;
  - `npm run probe -- ride` and `ride-flip`;
  - the scenario tests.
- **In the browser,** on `game-test` through `verify-in-browser`, with my tab behind the operator's:
  - Part 2: a placed station towed back, through the agent API and through the Anchor's card;
  - Part 4: in the lab, at 3,800, a Miner undocked and sent across the Mothership arrives;
  - Part 6:
    - Shift + right-click queues, with the legs drawn and the card listing them;
    - Ctrl + right-drag moves with height, by script events carrying `ctrlKey` (no change to the
      helpers);
    - Ctrl + 1 sets a group with no preview flash;
  - no console errors; one screenshot each.
- **Firefox:** the operator checks the Shift note and the queue there. I can't test Firefox.
- **At the close:** the `close-step` skill. That means the history entry, this plan into `done/`,
  *Decided while building* in the brainstorm, the status pointing at step 12, and the build order's
  line. Commit only when asked, one part each.

## Progress

- **2026-12-10:** drafted, approved by the operator, and copied in. The five choices made in drafting
  were approved with it.
- **2026-12-10, Part 0:** the playtest's records closed (its plan in `done/`, the history, the build
  order's line, the status).
- **2026-12-10, Part 1, finding 12 (the probe):** Phase B had put the heavy flow (lab id `hv`) at rest
  about 110 beyond an Anchor just out of the Mothership, so about 140 from a Mothership carrying 2,260 of
  ballast. Reproduced in a scratch scenario (a ring flow of about 11,200 at rest 140 out):
  - **The cause is the Mothership's own weight,** not anything hidden. A sighting falls toward any weight
    above zero, and the Mothership falls toward the flow. The flow fell in at 0.2 u/s² and reached
    14 u/s within about 40 s (10 u/s with no ballast), passed through, and came back.
  - Real physics, and in the player's view: the Mothership's weight is known, and the sighting's path
    ahead counts the player's ships. **No change proposed.** Part 5 makes the tow's estimate count the
    sighting's speed. A tow that keeps fighting a heavy Mothership's pull on the way is a refinement,
    left for the operator to raise.
- **2026-12-10, Part 1, finding 14 (the frame rate): moved to the browser checks at the end.** The
  browser pane was hidden, and a hidden pane runs its pages as background pages, so a reading now would
  be wrong.
- **2026-12-10, Part 2 built: the Anchor tows structures.** `tow` takes `structureId` in place of
  `anomalyId`; one accessor reads a sighting or a structure for the tractor, the tow's aim and end, the
  estimate and the orbit's checks; the order names a structure as `targetId`; its path ahead says the
  Anchor takes or holds it; Tow picks a structure selected with the Anchor. Time is refused for a
  structure (it has no clock).
  - **Measured while building:** hovering as close to a small hull as its size allows, the tractor
    pulled about three times harder than beside a sighting, and a buoy or a station towed into orbit
    never settled before the charge ran dry. Floors of 16, 24 and 34 tried: from 24 (`TOW.structureRadius`,
    about the smallest sighting's size) both settled with over half the charge left, and point tows came
    to rest within a unit.
  - **No rules bump:** nothing an existing save does changes (a structure tow was refused before, and
    refused orders never enter the log); the golden hash is unchanged. The later parts' versions move
    down by one.
  - 7 tests new (`tow.test.ts`, and the lab's `tow-structure` scenario); 974 tests.
- **2026-12-10, Part 3, measured first** (scratchpad `rideGrid`, `rideTrace`, `crossTrace`; the plan's
  grid: partners of −600 to −8,000, ballast 0 to 2,260, rides of 1,000 to 8,000, and the lab's `cross`):
  - **As it stood:** rides that worked ended 20 to 257 past the point; matched weights beside a heavy
    Mothership left the partner coasting on at 4 to 6 u/s (the release speed left out the partner's
    push on the Mothership as it backs away); a light partner beside a heavy Mothership ran away at light
    speed during the travel (finding 8); heavy partners parted in the flip; long rides parted near 70 u/s
    (holding the gap takes γ³ times the thrust).
  - **Tried and dropped:** holding the place with the partner's fall counted while going round (it drew
    the partner sideways); a two-way guided slowing (unstable: the Mothership's bearing turns too slowly
    to follow it); a flip swinging out wide (the swing outran a heavy Mothership's engines).
- **2026-12-10, Part 3 built: the ride checks its stop as it slows** (rules v67):
  - **Slowing:** it flips with braking in hand (`RIDE.reserve` 0.15) and, every tick, lets the gap widen to
    brake no harder than it needs (the slanting line after the flip counted), the gap's pace of change
    ramped; the last stretch at the full gap; the release speed counts the partner's push; done, it says
    how far from the point the partner came to rest.
  - **The flip** goes as fast as the engines hold round the partner (slower round a heavy one, less near
    light speed), and the pair flips early, then glides, near the fastest the gap can be held.
  - **A light partner** is held where its fall takes half the engines; going round, the Mothership keeps
    out where a partner's fall is a tenth of its engines, and comes in as it will ride.
  - **Crossings:** the gap tells the ride where the far rim is, and the pair reaches it still moving; the
    rim's kick on whichever crosses first isn't counted as parting. In the lab's `cross` (radius 20, 30,
    42) the pair comes to rest at the point (within 50 of 37,000); a −450 partner 317 past (was 135 to
    1,100).
  - **The order:** refused where even the slowest flip couldn't be held (the pair could never be brought
    to rest); warned of a heavy push (from 0.72 of the engines), of a pair held below its speed (it flips
    early and glides), of a flip throwing the pair sideways at over half its speed (short rides beside a
    heavy Mothership), and of a move during a ride (measured: the partner flew on at 25 to 35 u/s,
    passing as near as 8). The estimate counts the flip's speed, the reserve and the gentler slowing.
  - **The path ahead** of a ship with no orders says how far it goes braking, or that its engines can't
    hold it, where that is so.
  - **The ride sweep** (`npm run sweep -- ride`, `lab/sweeps/ride.*`): **36 of 36 pass.** Every ride the
    order doesn't warn of comes to rest within 1% of the way or 50 units, its partner drifting under
    0.5 u/s; warned ones hold together (the worst, short rides beside a 3,760 Mothership, 300 short); the
    impossible one is refused. `tests/rideSweep.test.ts` runs a slice.
  - **Left:** after the ride, an idle Mothership 400 away still draws its partner back slowly (as before).
  - 5 tests new, 4 changed; 979 tests. Two long game-world tests timed out at 20 s while another
    program loaded the machine; the same run timed faster on the new code than on the old.
- **2026-12-10, Part 4 built: ships launch clear of the Mothership** (rules v68). Undocked, a ship flies
  straight out from the Mothership (as it moves) until its pull takes a quarter of the ship's engines
  (`LAUNCH`), then turns to its order; an order given meanwhile waits, its reply saying so; the card says
  "Launching" and agents see `launching`. At 3,760 a Miner launches out and crosses the Mothership to its
  point (before: it fell to the centre and gave up). 1 test new, 1 changed; 980 tests.
- **2026-12-10, Part 5 built: truer words** (rules v69). Clearing the ballast shown is accepted (within
  what its figure rounds away) and clears all of it, warned of how much heat radiates away (the reactor's
  output over the job counted); the fleet limit's refusal, and a new line when a build brings the fleet to
  it, name the research that raises it; the tow's estimate counts where its target will be when the Anchor
  reaches it and the motion off the way the tractor must take off first, and the warning names it (a flow
  at 11 u/s more than doubles the estimate). 3 tests new, 2 changed; 983 tests.
- **2026-12-10, Part 6 built: order queues, Shift to queue, Ctrl for height.**
  - **The sim:** every order that gives a ship something to do takes `queue`; queued, it goes to the end
    of each named ship's queue (also behind an order given the same tick, still to start), checked only
    for what can't change; a pass after each tick's orders starts the next for each ship with nothing to
    do, checked in full (impossible by then: skipped with a line, the next tried); a docked or launching
    ship's queue waits; an order for two or more ships waits until each has it next; an order without
    `queue`, or stop, clears the queue; orders that act at once, and crossing rides, are refused queued.
    The view carries `UnitView.queue`; saves carry it whole.
  - **The client:** Shift queues (any order the HUD gives: the right-click, the aims, the cards' buttons,
    the dispatch, through `issue`), Ctrl previews a move with height (starting on the mouse, not the key,
    so Ctrl + a number doesn't flash it); a key map saved before queues moves its preview off Shift; the
    card says what comes next; the map draws the queued legs; the help, hints, keys settings and lab
    tooltips say so, with Firefox's Shift + right-click note there.
  - **No rules bump:** with no queue, nothing an existing save does changes (the golden hash at v69 holds).
  - 8 tests new, 1 changed; 991 tests (three long game-world tests time out at 20 s only while another
    program loads the machine: alone, 13 s).
  - Found in the browser: `getView()` didn't pass the queue or `launching` on to agents; it does now.
- **2026-12-10, checked in the browser** (`game-test`, my tab behind the operator's, in front only to
  measure):
  - **Part 2:** the lab's `tow-structure`: the Anchor's card "Towing Research Station", its order a tow
    naming `targetId`, the station's path ahead "Towed by Anchor to its point"; brought to 3 units from
    the centre. Through the card: the Anchor and the station selected, Tow, a click: "Tow Research
    Station: click where to take it … hold Ctrl and move the mouse for height", and the tow given.
  - **Part 4:** at the Mothership's own weight a ship comes out already clear and needs no launch (as
    meant); the launch at 3,760 is checked by its test.
  - **Part 6:** a right-click then two Shift + right-clicks: "Moving · then move, and 1 more", the queue in
    `getView()`; the hint bar "hold Ctrl: move with height · hold Shift: queue the order"; Ctrl alone and
    Ctrl + 1 (group 1 set) start no preview, the mouse moving with Ctrl held starts it, letting go ends it;
    Ctrl + Shift + right-click queues a move with height. No console errors.
  - **Part 1, finding 14, the frame rate** (the lab's `sandbox`, my tab in front, another program loading
    the machine heavily): every path and coverage drawn, 36 fps at 874 × 947 (1× and 16×) and 38 to 39 at
    1,280 × 800; with paths and coverage off, 34 to 36 at 1,280 × 800. **Drawing everything costs nothing
    measurable**; the frame rate was set by the machine's load, not by what is drawn. A like-for-like
    figure against 11g's 82 to 83 needs the machine unloaded.
- **2026-12-10, closed:** 991 tests; the ride sweep 36 of 36. Committed as e8b1f4d (one commit: the
  parts share files). Not checked: Firefox's Shift + right-click note (the operator's to try), and the frame rate
  like for like on an unloaded machine.
