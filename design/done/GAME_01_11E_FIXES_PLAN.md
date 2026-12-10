# Close step 11d, then build 11e: the fixes

> **Status (2026-12-09): built and closed** (rules v60 to v62). Approved by the operator the day it
> was drafted; this is the only copy. What was built: the history's entry for step 11e; choices made
> while building: the brainstorm's *Step 11d session* › *Decided while building 11e*.
> Background: the brainstorm's *Step 11d session (2026-12-08 to 2026-12-09)* (agreed points 5, 7, 13,
> 14 and *The order of the parts*); step 11's outline ([GAME_01_STEP_11_PLAN.md](../GAME_01_STEP_11_PLAN.md),
> *How each part runs*); the 11d measurements (finding 3, the tow that ran dry).

## Context

11d played the economy (Phase A through the agent API, Phase C headless). The discussion after it
agreed 21 points and the order of the parts: 11e fixes, 11f the economy retuned, 11g vision, 11h
upgrades, then step 11's close and the playtest. **Part 0** closes 11d's records. **11e** then fixes
what play showed was broken or untrue, before anything is retuned, so that every later measurement is
of the fixed game.

## Decided with the operator (2026-12-09, while drafting)

The code search changed three of the agreed points:
1. **The Miner's trap has a different cause.** A Miner's full store doesn't slow its engines (only the
   Mothership's load does: `engines()`, `src/sim/units.ts:301`, and `carried`, `world.ts:1381`). Reading
   the code, the trap comes when mining *stops* beside a heavy flow: the Miner brakes to a standstill
   (`brake()`, `world.ts:2875`), its thrust goes into stopping its circling at 8 u/s, and it drops inside
   √(GM/engines), where the pull beats its engines. **11e fixes the stop and widens the margin**
   (point 5, reworded: *the Miner keeps clear of a heavy flow*).
2. **Energy weighs, and slows whatever holds it** (new point 22): stores and charges, as the
   Mothership's load already does. It costs nothing to speak of at scale, because each ship's weight is
   already worked out every tick for gravity. **It is built in 11f**, where store sizes, hull weights and
   engines are set together, so that a full Tender (7 → 1.5 u/s² today) isn't trapped beside a heavy
   flow.
3. **The beam paying a beamed Anchor first (point 9) is dropped.** At today's numbers the beam gives the
   250-weight Anchor 0.08 u/s² against its own 7, and costs about 29 times the rhythm per push.
4. **The refuse/warn audit takes everything:**
   - the 7 refusals over amounts become warnings;
   - the 2 safety margins warn, refusing only past what the engines can do by the player's weighing;
   - the 4 risks never checked today gain warnings.

## Part 0: close 11d (records only)

- **Brainstorm** › *Step 11d session*:
  - Point 5 is reworded, 9 is marked dropped, and 22 is added, each with its reason.
  - *The order of the parts*: 11e loses the beam; 11f gains point 22.
  - The test list: item 8 (the beam and the Anchor) goes. Item 2 reads "keeps clear of the flow".
  - *Build order*, step 11's entry: 11d's outcome and the parts 11e to 11h.
- **Step 11's outline** ([GAME_01_STEP_11_PLAN.md](../GAME_01_STEP_11_PLAN.md)):
  - Its status line says "Next: 11e", and *The order* gains 11e to 11h.
  - A short section for each of 11e to 11h, naming its agreed points and pointing to the brainstorm.
  - An 11d progress entry.
  - Fixed in passing: "(now 53)" under *How each part runs*.
- **The 11d plan**, together with its measurements file:
  - The plan's status becomes "closed", and its progress gets a closing note.
  - Both files move to `design/done/`. They are untracked, so this is a plain move.
  - Links are fixed: inside them, links to the outline gain `../`; in `design/` files, links to them
    gain `done/`.
- **History:** `## 2026-12-09: step 11d, the playtest session`, rules v59 (unchanged). Its bullets:
  - Phase A's milestones and Phase C's headlines;
  - the agreed points and the order of the parts;
  - the new rule *Refuse the impossible, warn the uncertain* in `CLAUDE.md`;
  - the top-speed wording fix;
  - agents find the interface from the page, with three small fixes (ee36fd8);
  - 927 tests.
- **Status:** rewritten.
  - Next priority: 11e.
  - Waiting on the operator: nothing, unless a question comes up while building.
  - After 11e: 11f, 11g, 11h, then step 11's close and the playtest.
  - Live plans: the outline and 11e's plan.
- **Memory:** the status line in the index is updated.
- **Links check:** `node .claude/skills/close-step/check-links.mjs`.
- **Commits, when asked, one part each:**
  - "A ship's top speed, worded truly" (the README and 3 source files; the full check);
  - "Step 11d recorded and closed" (`CLAUDE.md`, the brainstorm, the plans, the history, the status).

## Part 1: the buoy hears to 1,000; the starting scouts become 1 and 2 (rules v60)

- **The buoy:**
  - `faintRange: 1000` in `src/sim/kinds.ts:205`. Its comment (195–198) no longer says "half the
    Witness Frame's".
  - Wording: `README.md:182-185`, `docs/PROTOCOL.md:129-133` and the agent help
    (`src/client/agentApi.ts:309-312`); quote the stat where a page can. The Ships page already quotes
    it.
  - `lab/scenarios/buoy.json` gets new positions, so that its story still holds: the buoy hears after
    some seconds, and the Witness Frame hears nothing. Its note and `lab/README.md:80-82` change with
    it.
  - `tests/buoy.test.ts`: the 475 check (24–26), the hearing tick (55–56), and "hears nothing at 600"
    (63–68), which moves past 1,000.
- **The scouts** (names never enter the log hash, so the bump comes from the buoy):
  - "Parallax Scout 1" and "2" in `src/content/sector01.ts:16-17`;
  - `lab/scenarios/game.json`, `mining.json` and `sandbox.json`;
  - the projection tooltips at `src/client/ui/hud.ts:678-679`, which say "A + B";
  - built scouts already go on from 3 (`nextNumber`, `world.ts:2293`).
- `RULES_VERSION` 60; the golden entry last.

## Part 2: the Miner keeps clear of a heavy flow (rules v61)

- **Part 0, measured first** (throwaway scripts in the scratchpad, as `CLAUDE.md` asks for physics):
  - **The cases:** a Miner at the game's laws on chaos at about 10,900 and 18,200, and on a light shape.
  - **Each way mining ends:** the store full, the draw too slow, a `stop`, a new order elsewhere.
  - **Tracked:** its distance against √(GM/engines), and whether it falls inside.
  - **Each candidate fix tried on every combination** before one is kept.
- **The fix, its shape chosen from those measurements.** The likely one:
  - When the mine order ends by itself or by `stop`, it doesn't let go where it is. A last phase keeps
    circling while it widens its circle to a clear distance: where the pull is at most half its engines,
    or its hull's clearance if that is farther.
  - Then the order ends there and the Miner idles.
  - A new order elsewhere just flies, as now.
- **The working spot's margin** (`MINING.hold` 0.9, `src/sim/mining.ts:26-36`, `workingRange` 53–56):
  - Widened only as far as the measurements need, because the draw falls as r⁻⁶.
  - 11f works the range out from the engines a full store leaves, once loads slow ships.
- **Tests and the lab:**
  - In `tests/mining.test.ts`: a heavy flow fills the Miner, and 60 s later it is outside
    √(GM/engines), idle; each way of ending clears; light sightings are unchanged.
  - A lab scenario `mining-heavy.json`, a chaotic flow with a Miner, which is also a scenario test.
- **Wording:** `src/client/kinds/miner.ts:20`, `agentApi.ts:282`, `docs/PROTOCOL.md:93-94`, and the doc
  comments in `mining.ts:21-23` and `units.ts:190-196`.
- `RULES_VERSION` 61; the golden entry last.

## Part 3: refuse the impossible, warn the uncertain (rules v62)

- **How a warning travels** (copy the ride's *not aboard* note: `universe.ts:229-231`,
  `world.ts:1162-1164` and `4307-4309`, tested in `tests/ride.test.ts:236-266`):
  - At submit, the world works out the warning from the player's own view and keeps its text for
    `apply`, as the crossing's words are kept in `this.plans` (`world.ts:679`, `1157`).
  - The reply's `note` carries it at once, and `apply` writes the same text in the chronicle on the
    next tick.
  - `Universe.submit` joins it with the notes it already gives (the crossing's words, *not aboard*).
  - Where the view can't tell (a sighting not weighed), the warning says so.
- **The 7 refusals that become warnings** (all in `src/sim/world.ts`, U = `universe.ts`):

  | Where | Order | What the warning says will happen |
  |---|---|---|
  | 818 | ride | the partner fades before the pair comes to rest |
  | 831 | mine, store full | it stops at once unless emptied first |
  | 861 | build, short of heat | the yard waits for heat (`yardStep` already waits, 2327) |
  | 876 | ballast, short of heat | the same wait |
  | 917 | convert more than held | it stops when the form runs out; the reactor adds heat meanwhile |
  | U 462 | crossing, charge | it may run out in the gap |
  | U 474 | crossing, rim speed | it may meet the rim too slowly and turn back |

- **The 2 margins:**
  - A ride's push (803–804): refused only above the engines by the player's weighing, with a warning
    from 90% to 100% of them.
  - A tow into orbit too close (3224): refused only where the core's pull, by the player's weighing,
    passes the Anchor's strongest, with a warning from 0.45 of it up to that.
- **The 4 new warnings:**
  - **A tow of a heavy flow:** its charge may not last. The estimate comes from the sighting's
    weighing and the distance, worked out from Phase C's tow figures and checked by measuring. With no
    weighing, the warning says it can't tell.
  - **A local ride's charge:** the crossing's charge estimate reused.
  - **Research past the station's charge:** it will wait for rhythm, so send a Tender. The words must
    not start like the existing "waits for rhythm" line (`tests/research.test.ts:137`).
  - **A transfer larger than the room** (a load, an unload, a top-up, a take): what fits moves, and the
    rest stays.
- **Fixed in passing:** "it refills while not holding" (956, 962, 983) is wrong in a world with an
  economy, where it refills only docked; worded as `src/client/ui/hud.ts:878` has it.
- **Tests:**
  - These change: `rideHonest` 60–63; `crossing` 129–142; `yard` 40, 45, 189; `economy` 152, 160 (and
    its exact event lists, 128 and 145–149); `tow` 110; `ride` 190.
  - Exact `toEqual({ ok: true })` checks become `toMatchObject` where a note may now come:
    - `ride` 51, 198, 210, 264;
    - `tow` 43, 114, 121;
    - `rideHonest` 70;
    - `crossing` 151, 160.
  - For each warning, new tests: the note at once, the chronicle line on the next tick, no note when
    all is well, and "can't tell" when unweighed.
- **Docs:**
  - The agent help (`agentApi.ts:182-191`, `199-202`, `296-298`) says that an order which may fall
    short goes ahead, and its reply's note says why.
  - Also `src/client/kinds/mothership.ts:39`, `41`, `docs/PROTOCOL.md` (110–112, 121–122, 209–210,
    234–237, 275–280) and the README.
- `RULES_VERSION` 62; the golden entry last.

## Critical files

| Part | Files |
|---|---|
| 0 | `design/GAME_01_BRAINSTORM.md`, `GAME_01_STEP_11_PLAN.md`, `GAME_01_HISTORY.md`, `GAME_01_STATUS.md`, the 11d plan and measurements (into `done/`) |
| 1 | `src/sim/kinds.ts`, `src/content/sector01.ts`, `src/client/ui/hud.ts`, `lab/scenarios/{buoy,game,mining,sandbox}.json`, `tests/buoy.test.ts`, the docs named above |
| 2 | `src/sim/world.ts` (mine order, `mineStep`, the idle branch), `src/sim/mining.ts`, `src/sim/units.ts`, `tests/mining.test.ts`, `lab/scenarios/mining-heavy.json` |
| 3 | `src/sim/world.ts` (`submit`, `validate`, `apply`), `src/sim/universe.ts`, `src/client/agentApi.ts`, the tests named above, `docs/PROTOCOL.md` |

## Verification

- **Each part:** `npm run check` (927 tests now), and the golden entry added last, once nothing else
  fails.
- **Part 1:**
  - The buoy scenario test.
  - On `game-test` (5174) through `verify-in-browser`: a fresh world shows Parallax Scouts 1 and 2,
    and a posted buoy hears an arrival beyond 475.
- **Part 2:**
  - The measurements, before and after, written into the plan's progress.
  - `npm run probe -- mining-heavy`: the Miner stays outside √(GM/engines) after every way of ending.
  - The scenario test.
- **Part 3:**
  - Through `window.geometrica` on `game-test`: a tow of a heavy flow, a build short of heat and a
    research past the charge each go ahead with a note and a chronicle line.
  - A refusal of the impossible (a ship following itself) still refuses.
- **At 11e's close:** the `close-step` skill. That means the history entry, this plan into `done/`, the
  status, and *Decided while building 11e* in the brainstorm. Commit only when asked, one part each.

## Progress

- **2026-12-09:** approved by the operator, and copied in.
- **2026-12-09, Part 0:** 11d closed (the brainstorm, step 11's outline, the history, the status; the
  11d plan and its measurements are in `done/`).
- **2026-12-09, Part 1** (rules v60): the buoy hears to 1,000; the starting scouts are 1 and 2. The
  `buoy` scenario's 24-cell starts farther out, so the buoy hears it about 20 s in.
- **2026-12-09, Part 2, measured first** (scratchpad scripts `minerFall`, `minerTrace`, `minerFix`,
  `minerCheck`; 12 chaotic flows from three seeds, 4 light sightings, each way of ending):
  - **The cause was neither the store nor the stop.** On every heavy flow the Miner fell in *while
    working*: its circle started at full speed (8 u/s) the moment it tuned, and with 90% of its thrust
    holding it against the pull it couldn't speed up sideways. It slid inside within 5 s and drew from
    there. **So Phase C's "chaos fills a Miner in 2.4 to 5.7 s" was measured from inside the flow.**
    Held on its station, a Miner draws 400 to 2,600 heat a second from a heavy flow (1.3 to 8 minutes
    to fill), which bears on 11f's point 2.
  - Letting go where it worked, it also fell in (it braked to a standstill beside the pull).
  - **Kept:** a quarter to spare (`MINING.hold` 0.75); the circle speeds up by at most 0.5 u/s²
    (about 16 s to reach 8 u/s beside a heavy flow, 3 s beside a light one, where its circle is
    already a natural orbit); stopped beside a sighting whose pull set its range (store full, too
    slow, below zero, or told to stop), it backs out at 2 u/s to where the pull takes a quarter of its
    engines, and lets go once behind the sighting as it goes. Its range comes from its own engines,
    not a beam's boost.
  - **Result:** on all 12 flows it keeps its station within 0.2, backs out, lets go 16 to 86 s later,
    78 to 146 out, and stays clear. Before, it fell inside on every one.
  - **Left, and warned of:** held still afterwards, the Miner's own weight (40) draws the sighting
    back, as the Anchor's gravity tractor does: a light sighting in about a minute, a heavy flow in
    several. Its let-go line says so when the sighting is too slow to get away.
- **2026-12-09, Part 2 built** (rules v61): the margin, the spin-up and backing out, as measured above;
  the lab's `mining-heavy` scenario; 4 tests. The probe on it: the Miner works at 54 at 75% thrust,
  backs out to about 96 and lets go.
- **2026-12-09, Part 3, the tow measured** (scratchpad `towCost`; 6 sightings from 63 to 18,200, 300 to
  1,200 units): the Anchor hovers about 60 out, as near as it may, whatever the weight, so a tow costs
  its thrust against the pull there plus a base, over about 100 s plus the distance at 6 u/s
  (`TOW_COST`). The guess errs high; it warns in every case that ran dry or came within 3%, and in
  none with plenty to spare. **A flow of 10,900 or more can't be towed any distance:** the charge runs
  out in 95 to 135 s.
- **2026-12-09, Part 3 built** (rules v62): 7 refusals became warnings; the ride's push and the orbit
  refuse only past what the engines can do, warning in the margin; new warnings for the tow, a local
  ride's charge, research past the station's charge and transfers larger than the room. A `warning`
  chronicle event, in its own colour, gives the reply's note in the same words. 9 tests new, 10
  changed. Fixed in passing: the Anchor's charge "refills while not holding" (with an economy, docked).
- **2026-12-09, checked in the browser** (`game-test`): a fresh world's scouts are 1 and 2; the agent help
  says the buoy hears within 1,000; through `window.geometrica` in the lab, an unweighed tow, a build
  short of heat and a load past the store each came back with a note and a warning line in the
  chronicle, and following itself was refused; the `mining-heavy` Miner held 53.8 out, showed "Backing
  out from Anomaly α, clear of its pull", and let go 93 out. No console errors.
- **2026-12-09, closed:** 941 tests. Committed as 7157c22, with 11d's records.
