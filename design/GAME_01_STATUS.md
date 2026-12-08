# Game 01: status

> Rewritten at each step's close, never added to. 60 lines at most. It says where we are and
> what is next. What was built goes in GAME_01_HISTORY.md; decisions go in GAME_01_BRAINSTORM.md.

**Objective:** work through the build order (brainstorm › *Build order*, reshaped 2026-11-14).

**The one next priority:** step 11d, a session, not a build: play what 11a to 11c built (Claude
through the agent API, the operator watching), measure what things cost and how fast energy comes
in, then plan the upgrades as later parts (step 11's outline, *11d*:
[GAME_01_STEP_11_PLAN.md](GAME_01_STEP_11_PLAN.md)).

**Where we are:** step 11's design round closed on 2026-12-07 (brainstorm › *Building and the
economy, step 11*), and its outline is approved. Its small pieces are built (rules v54): a system
takes one place, hidden and custom seeds, and ships still on their way to dock say so when a ride is
ordered. 11a is built (rules v55): energy in three forms in the Mothership's store, its reactor,
converting, charges drawn from the store, and research points. 11b is built (rules v56): the miner,
the Tender's overhaul, and 11a re-tuned (amounts by what each form buys, no instant conversions).
11c Part 1 is built, with no rules bump: each kind of ship is one definition (`src/sim/kinds.ts` and
its file in `src/client/kinds/`), and structures are a category. 11c Part 2 is built (rules v57): the
yard builds ships and ballast from heat, with a fleet limit of 16 and a hold maximum of 3,000. 11c
Part 3 is built (rules v58): the Research Station (the first structure) turns points, rhythm and time
into upgrades, and a Tender loads from the store. 11c Part 4 is built (rules v59): the listening
buoy, the second structure, hears arrivals by bearing; 11c is complete. Steps 1 to 10 and the refill
are built and closed. Nothing is pushed.

**Waiting on you:** committing 11c Part 4, and the go-ahead for 11d's session.

**After that, in order** (details in step 11's outline and the brainstorm's *Build order*):
- 11. Building and the economy: 11a energy; 11b the miner and the Tender's overhaul; 11c the
  framework, the yard, research and the buoy; 11d play it and plan the upgrades; step 11's playtest.
- 12. Multiplayer elements.
- 13. The wider universe (the galaxy map and the telescope).
- 14. Technology to discover (tabled).

**Tabled or parked:** the End-of-Part-2 and Honest-AI playtests; calm triad flows; engines with a fuel
budget; a pull weighed by its fall alone reading 1.5% heavy, with a ± 3 to 4 times too tight; AI
players, hand-off and co-op; what a galaxy's
conditions decide (brainstorm › *Open*); the dev server's resume across code reloads still replays
the whole world (a snapshot every 2 s would be too often). See the brainstorm's *Tabled* and each
topic's own section.

**Live plans:** [GAME_01_STEP_11_PLAN.md](GAME_01_STEP_11_PLAN.md) (step 11's outline, approved
2026-12-07); [GAME_01_BUILD_ORDER_PLAN.md](GAME_01_BUILD_ORDER_PLAN.md) (the technical guide; its
steps 11 and 12 predate the reshape). Finished plans are in `done/`, listed in
[GAME_01_HISTORY.md](GAME_01_HISTORY.md); the latest is
[done/GAME_01_BUOY_PLAN.md](done/GAME_01_BUOY_PLAN.md).

**Known, left alone:** from a near-level side view, a right-click or Shift aim lands nowhere or
very far. A crossing that comes in through a thin place in the far rim stops short of its point (that
rim can't be sounded before arriving).
