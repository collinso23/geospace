# Step 11's playtest: the plan

> **Status (2026-12-10): closed.** Approved by the operator the day it was drafted; this is the only
> copy. Played, recorded and answered (2026-12-10); the fixes are their own plan
> ([GAME_01_STEP11_FIXES_PLAN.md](GAME_01_STEP11_FIXES_PLAN.md)).
>
> **Background:**
> - step 11's outline ([GAME_01_STEP_11_PLAN.md](GAME_01_STEP_11_PLAN.md), *Step 11's close*);
> - the brainstorm's *Step 11d session* › *To test in the playtest after 11h* (18 items);
> - the 11d session's plan, whose shape this follows
>   ([GAME_01_11D_SESSION_PLAN.md](GAME_01_11D_SESSION_PLAN.md));
> - *Step 10 playtest* (how a session runs and is recorded).

## Context

Step 11 is built and closed (rules v54 to v66). Its parts were checked one at a time, in tests and
headless runs. This playtest plays the whole of it as a player would, on the fixed and retuned game. It
also runs 11d's lab run (Phase B), which was moved here so the game being measured is the finished one.

It is a session, not a build: no code changes while it runs. A bug or a false statement becomes a
finding, fixed afterwards on the operator's yes, as after step 10.

## Ground rules (as in 11d)

- **Where:**
  - test site only (`test.localhost:5174`), in my own tab, kept in front;
  - the operator closes their test-site tab first, and watches in the pane or from a `?watch` tab;
  - the test site's current autosave is replaced;
  - at the end my tab is closed and the operator's tab brought back.
- **Honest play:** decisions only from what the view shows (`getView`, `observations`, `help`, `ships`,
  `pathAhead`), never the lab's truth. Phase B's grants are lab edits, said as such.
- **A log** every 30 to 60 game seconds:
  - the tick and the store's three forms;
  - research points;
  - each Miner's and Tender's load, and each charge;
  - the fleet count;
  - new events, every warning among them.

  Milestones are timed as they happen.
- **Checkpoints:** a short report after each phase; the operator can redirect before the next.

## Phase A: the honest run (a fresh world, through `window.geometrica` alone)

It lasts until every milestone below is reached, or 2 game hours, whichever comes first.

**The milestones, timed against 11d's** (item 13):
- the first confirmation (11d: 8.6 minutes);
- the station posted (16.0);
- the first upgrade (21.6);
- a buoy posted (23.0);
- new this time: the first chaos load home, and a storage upgrade researched.

**What it watches:**
- **Lifetimes and places** (item 1): points per game hour, and whether sightings fade before the work on
  them is done.
- **The economy** (item 9):
  - where spin and rhythm come from (mining against converting);
  - what runs short, what piles up at its limit, what is never needed.
- **A chaos haul** (item 2): the fill time at the slowed draw; whether the loaded Miner keeps clear; the
  Tender on its far side, then moving off straight out.
- **Storage** (item 10): Tender trips per mined sighting, before and after the storage upgrade.
- **The buoy at 1,000** (item 7): posted toward the rim, how much sooner it hears arrivals than the
  Witness Frame would.
- **A built scout surveying with a starting one** (item 6), if a scout is built.
- **The warnings** (item 8): every one met is checked:
  - Is it true?
  - Does it say what may fall short, and why?
  - Could an agent act on its words alone?
- **The path ahead gives nothing away** (item 14): a structure's path, drawn only from what is known, and
  naming any unweighed pull near it; read through `pathAhead()`.
- **Nothing over the rim by accident** (item 17), followers included.
- **The whole loop through `window.geometrica` alone** (item 15), every new warning and upgrade included.

**Checkpoint:** the milestones' times, the numbers, the findings so far.

## Phase B: the lab run (the lab's `game` scenario, plus grants)

For what two hours of honest play can't reach, the lab grants points, energy or ships to skip ahead:
- **Research levels 2 and 3 and the maximum** (item 3), at the flat step:
  - their costs and times;
  - how many levels one 400-rhythm station charge buys;
  - the maximum to 3,400, then 3,800.
- **Ballast and undocking at 3,800** (item 4): a Miner undocking from the Mothership at its maximum; the
  flip's cost; ballast built near a heavy partner's weight, and a ride with it.
- **The fleet limit reached** (item 5), with its refusal's words; **the big builds:** an Anchor (2.5
  million heat, about 8 minutes) and a second Witness Frame.
- **The Anchor's bigger charge** (item 11): a clock hold at each level (2, 4 and 6 minutes), and whether it
  is worth its price; a tow of a heavy flow at level 2.
- **Several buoys** (item 16), at 20,000 heat each:
  - Does a ring of them make finding trivial before the fleet limit stops it?
  - Does the Witness Frame still earn its place?
- **Vision** (items 12 and 18), in the browser, where the operator judges:
  - coverage and the path ahead in each of their three choices;
  - whether the view stays readable with everything drawn;
  - a drifting station's path seen in time to save it;
  - the frame rate with everything drawn, in a busy world.

**Checkpoint.**

## Afterwards

1. **The record:** the session goes into the brainstorm as *Step 11 playtest (date)*: the run, a numbers
   table, what worked, numbered findings not yet decided, and recommendations.
2. **The operator answers the findings.** Fixes that need code become a small plan of their own (rules
   bumps as usual), as after step 10.
3. **Records:**
   - this plan into `done/`;
   - a history entry;
   - the status, pointing at step 12 (multiplayer elements), or at the fixes first;
   - the build order's line for step 11.

   Commit only when asked.

## What this needs before it starts

- **The operator's go-ahead to begin, and their test-site tab closed.**
- **Commits:** the close of step 11 committed (or not) as the operator likes. Nothing in the session
  writes code.

## Verification

- Each phase's checkpoint report carries its numbers, its milestones' times and its findings.
- Every one of the 18 items has an answer in the record, or a plain note of why it couldn't be tried.
- No code changed during the session (`git status` shows only the records afterwards).
- The links check passes after the records are written.

## Progress

- **2026-12-10:** approved and copied here, the day step 11 closed.
- **2026-12-10, Phase A** (a fresh world, hidden seed, rules v66, through `window.geometrica` alone; paused
  at 34.1 game minutes for the checkpoint). Milestones: first confirmation 3.4 min (11d: 8.6), station in
  place 8.2 (16.0), first upgrade, the Miner's store, 10.2 (21.6), buoy in place 10.2 (23.0), the Tender's
  store 27.0, first chaos load home 27.4. Eight sightings resolved, four confirmed (all firsts of their
  kind: 480 points), two storage levels researched; no conversion; spin never used. Findings for the
  record: the structures drifted far with no word (the station 2,250 out at 8 u/s toward the rim, the buoy
  2,600 out) after a heavy flow below zero (−16,900) passed; three sightings were resolved with under a
  tenth of their life left; a fast chaotic flow (λ 1.65) filled the Miner in about 70 s; the bigger Tender
  store moved no more per trip, since a full Miner stops. Details in the checkpoint report.
- **2026-12-10, Phase B** (the lab's `game` scenario, grants said as lab edits; paused for the checkpoint).
  Research as designed: 63 s, 120 s and about 180 s for 100, 200 and 300 points and rhythm; one 400-rhythm
  charge buys levels 1 and 2 and a third of 3; the maximum to 3,400, then 3,800. Builds: an Anchor in 8 min
  20 s for 2.5 million heat; the fleet limit refused the 17th; a built scout surveys with a starting one.
  The Anchor's clock hold lasts about 125, 250 and 360 s by level. Findings for the record: ballast to
  3,800 takes 23 million heat and 77 minutes; at 3,800 a Miner whose move crosses the Mothership falls to
  its centre and gives up (docking again frees it); a ride with matched weights stopped about 770 short of
  its point twice, without saying so; a ride with a light partner while heavy flung the Mothership 570
  past the edge and the sighting out of the galaxy, unwarned; clearing exactly the ballast shown is refused
  (2,259.95 shown as 2,260); the tow's estimate leaves out the sighting's own motion (a 19,000 flow at
  11 u/s ended farther off); a ring of three buoys drifted 1,000 to 2,750 in ten minutes. The frame rate
  wasn't measured like for like (a larger pane, a second tab open): 20 to 41 fps, noisy.
- **2026-12-10, the record:** written into the brainstorm as *Step 11 playtest (2026-12-10)*: the pace and
  the numbers, what worked, 14 findings, each of the 18 items answered, and seven recommendations. Next:
  the operator answers the findings; then the records (this plan into `done/`, history, status, the build
  order's line).
- **2026-12-10, answered and closed:** the operator answered every finding, and reviewed the answers
  the same day (the brainstorm's *Step 11 playtest (2026-12-10)* › *Answered*). The fixes became
  [GAME_01_STEP11_FIXES_PLAN.md](GAME_01_STEP11_FIXES_PLAN.md). Also decided: the test tab works behind
  the operator's tab, who watches from a `?watch` tab (`CLAUDE.md` › *The operator watches*). This plan
  moved to `done/`.
