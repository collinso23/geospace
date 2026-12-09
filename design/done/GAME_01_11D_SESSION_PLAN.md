# Build order step 11d: the playtest session, the game plan

> **Status (2026-12-09): closed** (rules v59, unchanged). Approved by the operator the day it was
> drafted; this is the only copy. The session's record: the brainstorm's *Step 11d session*, and the
> history's entry for step 11d.
> Background: step 11's outline ([GAME_01_STEP_11_PLAN.md](../GAME_01_STEP_11_PLAN.md), *11d*); the
> brainstorm's *Building and the economy, step 11* (points 3, 13 to 16, and each part's *Decided while
> building*); *Step 10 playtest* (how a session runs and is recorded).

## Context

11a to 11c built the economy: energy in three forms, the miner and the Tender's carrying, the yard,
research at the Research Station, and the listening buoy. Every number in it is a first guess. 11d
plays it as a player would, measures what things really cost and how fast energy comes in, and turns
that into the upgrade parts (11e onward). It is a session, not a build: no code changes while it
runs.

## Agreed before drafting (2026-12-08)

- **Setup:** the operator closes their test-site tab first. I start a fresh world in a tab of my own
  on the test site, kept in front, which autosaves. The operator watches in the pane or from a
  `?watch` tab. The test site's current autosave is replaced.
- **The honest run** lasts until the first upgrade is researched and a buoy is posted, or 2 game
  hours, whichever is first.
- **Checkpoints:** a short report after each phase; the operator can redirect before the next.

## What I seek to achieve

1. **Does the loop work end to end, from the game's own information?** Confirm → points; mine →
   stores; carry; convert; build; post a structure; power it; research. Where does it stall, confuse
   or need knowledge the game doesn't give?
2. **The real numbers:**
   - **income:** the reactor, mining by family (per minute, and in total before a sighting fades),
     points per game hour;
   - **spending:** each charge's drain (the Anchor's hold, the Tender's beam, the ride), builds,
     research levels, conversion losses;
   - **carrying:** how long a Tender trip takes and what it moves.
3. **The pace:** game time from a fresh world to each milestone: the first confirmation, the first
   100 points, the first mined load home, the first build, a buoy posted, the station posted and
   powered, the first upgrade.
4. **The balance:** what runs short, what piles up unused, and whether any cap bites (spin and
   rhythm stop at 20,000, heat at 3 million).
5. **Honesty (pillars 2, 3 and 5):** everything done through `window.geometrica` alone. Every
   statement true, every refusal clear, and nothing given away (the forms shown openly must not give
   away a family before it is found: the brainstorm's *Open*).
6. **The inputs for each upgrade part:** the number each one needs (the table below), so each part's
   plan starts from measurements, not guesses.

**What it produces:** a session record in the brainstorm (the numbers, what worked, numbered findings
not yet decided), and the candidate parts 11e onward, each with what the numbers say, a
recommendation and an order. Then each part's plan is drafted in turn.

## How I will do so

### Ground rules
- Test site only (`test.localhost:5174`), in my own tab, kept in front. Never the operator's
  tabs or a `?watch` tab. The tab is closed and the operator's tab brought back at the end.
- **Honest play:** decisions only from what the view shows (`getView`, `observations`, `help`,
  `ships`), never the lab's truth. Phase C's headless measurements may read hidden truth, for design
  numbers only, never to steer play.
- **No code changes during the session.** A bug or false statement becomes a finding, fixed later
  on the operator's yes (as after step 10).
- Every 30 to 60 game seconds, I log: tick, the store's three forms, research points, each Miner's
  and Tender's load, each charge, the fleet count and new events. Milestones are timed as they
  happen.

### Phase A: the honest run (fresh world, no lab help)
The likely course, adjusted to what the world brings:
1. **Find and confirm:** the Witness Frame, Scouts and Probe on the first bearings, for the first
   points (100 for a first of its kind, 20 for a repeat, 10 more per dimension past three).
2. **Mine:** the Miner on a confirmed sighting, a shape, torus or chaos as they come, for each form.
   Note what each gives, and how much sooner the sighting fades.
3. **Carry:** a Tender takes the Miner's load home and unloads it into the Mothership. Note trip
   times and how often it's needed.
4. **Build and post a listening buoy** toward the rim (20,000 heat). Note whether it hears arrivals
   the Frame doesn't, and how much sooner they're found.
5. **Build and post the Research Station** (300,000 heat) away from heavy sightings, then a Tender
   loads rhythm and tops up its charge.
6. **Research** the first fleet level (100 points, 1,000 rhythm, 1 minute).
7. **Convert** only when a form runs short, and note when that happens.

It ends at the milestones or at 2 game hours. **Checkpoint:** the numbers so far, the milestones'
times, the findings.

### Phase B: the lab run (the lab's `game` scenario, the world a new game starts with, plus grants)
For what Phase A can't reach in two hours, the lab grants amounts to skip ahead:
- research levels 2 and 3: the fleet limit to 28, the maximum to 3,400 and 3,800. Their costs and
  times, and how many levels one 4,000-rhythm station charge buys;
- the big builds: an Anchor (2.5 million heat, about 8 minutes) and a second Witness Frame;
- **ballast and the maximum** (Part 0's notes): ballast built near a heavy partner's weight and a
  ride with it; undocking a Miner from a Mothership at 3,800; the flip's cost;
- the fleet limit reached, and its refusal's words;
- a buoy's drift over a long spell, at the lab's faster speeds.

**Checkpoint.**

### Phase C: headless measurements (exact numbers, with `npm run probe` and throwaway scripts)
- mining's yield and rate per family, and the life a sighting loses (the `mining` scenario);
- **how often each family arrives,** over several seeds × 4 game hours with no player, so how often
  each form can be had;
- how often heavy pairs exist, the quiet places' condition (a partner at least about 25 times the
  other's weight), and pairs heavy enough for a gravity-wave ear;
- each charge's drain per minute; conversion's pace and losses;
- rim escape speeds against ships' top speeds: what a launcher would need to add.

**Checkpoint.** Proposed as a session of its own (it needs neither the browser nor Phase A's
results), writing its numbers to a measurements file beside this plan.

### Afterwards
1. Write the session into the brainstorm: *Step 11d session (date)*, holding the run, the numbers
   table, what worked, numbered findings, and the candidate parts with recommendations.
2. The operator answers the findings and picks the parts and their order.
3. Each part's plan is drafted in turn (11e onward), as before.
4. Records: the outline's progress, the status, this plan into `done/`. Commit only when asked.

## The candidate parts, and the number each needs

| Part | The question | Phase |
|---|---|---|
| The Witness Frame's hearing | How late sightings are found now; how much a buoy or a second Frame helps | A |
| The Anchor's and the Tender's charge | How often a charge runs out mid-job | A, C |
| The Tender's beam range and storage | Trips per mined sighting, time per trip | A |
| Remote powering (tabled at 11c Part 4) | How much play goes on Tender top-ups | A, B |
| The buoy's paths, the gravity-wave ear | How often heavy pairs exist, and how far off | C |
| The launcher | Rim escape speed against ships' top speeds | C, B |
| Quiet places and the foundation | How often a pair passes the 25× rule; whether a body put there stays | C, B |
| The maximum past 3,800 | The undocking pull, the flip's cost, ballast near a match | B |
| Research costs, retuned | Points and rhythm per hour against 100/200/400 points and 1,000/2,000/4,000 rhythm | A, C |
| The fleet limit | Whether 16 ever binds | A, B |

## The starting numbers (from the code, to check against play)

- **A new game's store:** spin 4,000, rhythm 4,000, heat 500,000. Its limits are 20,000, 20,000 and
  3 million. The reactor makes 50 heat a second.
- **Converting:** takes in at most 500 heat, or 20 spin or rhythm, a second. Heat keeps 40% as spin
  or rhythm; spin and rhythm swap keeping 90%; anything becomes heat in full.
- **Builds:** 10,000 heat per unit of weight, at 5,000 heat a second and at least 30 s each. Examples:
  - a Gravimeter 10,000 heat;
  - a buoy 20,000;
  - a Witness Frame 60,000;
  - a Tender 80,000;
  - the Research Station 300,000;
  - an Anchor 2.5 million.
- **Charges:**
  - the Anchor: 600 rhythm;
  - the Tender: 300 rhythm;
  - the Mothership's ride: 3,000 spin;
  - the Research Station: 4,000 rhythm.
- **Loads carried:** a Miner up to 200,000; a Tender up to 300,000.
- **Research levels:** 100, 200 and 400 points; 1,000, 2,000 and 4,000 rhythm; 1, 2 and 4 minutes.

## Verification

- Each phase's checkpoint report carries its numbers, the milestones' times and its findings.
- The finished record in the brainstorm answers each point under *What I seek to achieve*.
- Every candidate part has its measured number, or a plain note saying why it couldn't be measured.
- The links check passes after the records are written.

## Progress

- **2026-12-08:** approved. Phase C proposed as its own session, and started by the operator.
- **2026-12-08, Phase A checkpoint** (a fresh world at 8×, paused between steps; saved in the test
  site's browser slot at 23.0 game minutes). Every milestone came by 23 minutes:
  - first confirmation and 100 points at 8.6;
  - the station built at 14.6 and posted at 16.0;
  - heat first mined at 15.5;
  - the first upgrade (fleet limit 20) at 21.6;
  - the buoy posted at 23.0.

  12 bearings, 8 resolved, 4 confirmed (all firsts of their kind: 470 points), 3 faded unworked.
  Spin and rhythm were barely touched; one chaotic flow filled the Miner's 200,000 heat in 2.5 s.
  The station, posted about 760 from that flow, was carried off and coasts away at 6.6 u/s.
- **2026-12-08, Phase C done** in its own session: every measurement is in
  [GAME_01_11D_MEASUREMENTS.md](GAME_01_11D_MEASUREMENTS.md). Its headline: converting the reactor's
  heat outdoes mining every light family by far, and chaos is held back by carrying, not drawing.
- **2026-12-08, Phase B on hold** (the operator): the findings are discussed and recorded first, in
  the brainstorm's *Step 11d session*. The rest of Phase A's ground moves into Phase B.
- **2026-12-09, the points agreed and recorded** in the brainstorm's *Step 11d session*: the order of
  the parts (11e fixes, 11f the economy retuned, 11g vision, 11h upgrades, then step 11's close and
  the playtest) and the tests for that playtest. **Phase B moves into that playtest** (the
  operator), so the fixed game is the one measured. 11d closes once its record is written.
- **2026-12-09, closed.** Drafting 11e changed three points (the Miner's trap has another cause, the
  beam paying the Anchor is dropped, energy weighs and slows whatever holds it); all are in the
  brainstorm. The parts 11e to 11h are in step 11's outline; 11e's plan is
  `design/done/GAME_01_11E_FIXES_PLAN.md`.
