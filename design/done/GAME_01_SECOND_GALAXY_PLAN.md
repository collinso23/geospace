# Build order step 10c: the second galaxy (rules v49 onward)

> **Status (2026-12-03): built and closed** (rules v49 to v51). Approved by the operator the day it
> was drafted; this is the only copy. What was built: the history's entry for step 10c; choices made
> while building: the brainstorm's *Decided while building 10c*.
> Background: the brainstorm's *Galaxies, crossing the edge and multiplayer* (decisions 17 to 36)
> and *Two galaxies and one crossing, step 10* (points 10 to 15, and *Agreed after 10b*).

## Context

Step 10 brings a second galaxy and one crossing. 10a laid the physics (the rim, negative weight),
the refill made systems worth building, and 10b gave the fleet its ships (the tow, the rim
sounding, the Mothership, docking, the ride and the flip). 10c makes the second galaxy and the trip:

1. **A second galaxy**, made from the seed: a copy of Sector 01's rules and recipe in new places
   (point 14), seen from the first as a smudge in the sky (decision 18).
2. **Both galaxies live on one clock** while the player has units in each; one left entirely sleeps
   and catches up (point 12). Every ship, sighting and event carries its galaxy.
3. **The trip** (decision 17, points 10 and 11): crossing a rim puts what crosses in transit along the
   line it left by; only what travels is simulated (the pair, or a flung ship, with anything docked),
   so the flip is real physics; it arrives at the other galaxy's rim if it left inside a 30° cone
   round it, and carries on into empty space if not.
4. **The ride made automatic, riding as work, the Mothership's weight from what it carries**
   (*Agreed after 10b*, 2026-12-02).
5. **The path-ahead line** (decision 22, point 10): where a departure is going, from what the player
   knows, before it leaves.
6. **Saves as snapshots** (point 15, decision 36): the whole world at a moment plus the orders since,
   with the fingerprint chain, in the browser's larger storage, so long games load fast.

**The shape of it:** each galaxy stays its own `World` (gravity stays inside a galaxy, decision 7),
and a new `Universe` holds the galaxies, the travellers in the gap and the player's own record (the
logbook, the field guide, discoveries, observations, events), which spans galaxies. `world.ts` keeps
its physics; what moves out of it is the player's record.

**Not in 10c:** more than two galaxies or a galaxy map, warp routes (step 14), galaxies that differ
(*Open*), signal towers and the ledger (steps 11 and 12), the Mothership's maximum raised by research
(*Agreed after 10b*, point 8, with upgrades). The force lab stays one galaxy. A playtest of all of
step 10 follows 10c.

## Part 0. Measure first (throwaway scripts, nothing kept)

As 10a and 10b began. The numbers come back to you before Parts 1 and 3 fix them.

- **Can a pair leave a galaxy?** To leave, the pair must pass the rim at its escape speed (40 u/s,
  31.8 at a thin place's centre). A pair speeds up at G × the Mothership's weight ÷ gap², so it needs
  room: at 0.34 u/s² (today's 1,000 with a light partner) about 2,400 units, but at 0.05 (a light
  balanced pair, weight about 150) about 16,000, more than the galaxy is wide. Measure, for hull
  weights from 150 to 15,000 and light and heavy partners, balanced and not: whether a run from
  anywhere in Sector 01 reaches the rim fast enough, the charge it costs, and what docking can trim.
- **The trip:** the gap's length (decision 32 says minutes: 60,000 units takes at least 10 at light
  speed). Times across for each weight; leaving costs speed (the climb out) and arriving gives it back
  (energy is kept, decision 12), so a pair must slow before galaxy 2's rim or overshoot inside it.
  How the automatic ride plans its flip across two rims, and how well it comes to rest.
- **The partner's life:** a light sighting lasts about 8 minutes; riding as work slows its clock to a
  quarter (about 32). Whether that covers a crossing at each weight, and the heavy partners' longer
  lives.
- **The cone:** 30° either side of galaxy 2's smudge (point 10): where a departure inside it arrives,
  and how far a departure outside it goes before a flip brings it back.
- **Two live galaxies:** the worker's speed with two (one runs about 1,000 times real time headless),
  and how long catching up a sleeping galaxy takes (an hour asleep is 36,000 ticks).
- **A snapshot's size and speed:** a two-hour world serialized whole, its size, how long saving and
  loading take, and the autosave's command log today for comparison.
- **Results in *Progress*,** with a recommendation for each: the Mothership's hull weight (and
  whether a crossing then needs a heavy partner, or a mismatched ride on charge), the gap's length,
  the cone, whether galaxies sleep by default.

## Part 1. The automatic ride, riding as work, and weight from what it carries (rules v49)

- **One order to a point** (*Agreed after 10b*, 1): `ride { unitId, anomalyId, target }` (a point
  in its galaxy; Part 3 lets the point be in the other galaxy). The Mothership gets beyond its
  partner, rides, flips itself when the countdown says, and lets go at the point. Planning the whole
  trip, it leans before the flip to cancel the half circle's sideways throw, as it now leans after.
- **"Stop here"** replaces Flip: `stopRide { unitId }` flips at once and comes to rest where the pair
  slows to. The HUD's Flip button and the P key become Stop; the countdown stays in the status.
- **Riding counts as work** (*Agreed after 10b*, 5, and Part 0): the riding Mothership and each ship
  docked in it count as at work on its partner, so its clock runs at 0.85 for each (`witnessing`
  and `clockRate`): with the whole fleet aboard, a light partner lasts about 28 minutes.
- **Weight from what it carries** (3): a hull of 1,500 (Part 0), plus every docked ship's weight. Its
  engines give the same thrust whatever it carries (4 u/s² for the hull alone), so a fuller hold
  speeds up and brakes more slowly. Its pull, its ride and its strain all follow.
- **The checklist** for `ride`'s change and `stopRide` (`flip` goes: a protocol change, with its
  docs); tests for each; the lab's `ride` and `ride-flip` scenarios updated. **Rules version** 49.

## Part 2. Two galaxies on one clock (rules v50)

- **Galaxy 2 from the seed:** `generateSector` (`src/sim/sectorGen.ts`) with Sector 01's recipe, life
  and laws, its own seed, no fleet, its sightings' ids marked as its own. Both sit at places in the
  universe the seed gives, 30,000 apart rim to rim (Part 0).
- **`Universe`** (new, `src/sim/universe.ts`): its galaxies (each a `World`), one clock (`step()` steps
  each live galaxy in a fixed order), commands routed to the galaxy holding the unit. A galaxy with
  none of the player's units sleeps and catches up when one arrives (about 2.3 s an hour asleep);
  both are settings (*built to change*, point 12). Saves stay command-log replays of the universe
  until Part 6.
- **The player's record moves up:** the logbook, field guide, discoveries (first of a kind across
  galaxies), observations, soundings, events, designations (found order across galaxies, so there is
  one Anomaly α) and their counters move from `World` into a record each `World` writes to. The
  honest log stays per galaxy, the log hash combining them.
- **Everything carries its galaxy:** `UnitView`, `AnomalyView`, events, soundings, observations
  (`galaxy`); the snapshot carries both galaxies' bodies, tagged. The client draws only the galaxy
  in view (galaxy 1 until Part 4), so nothing changes in play yet.
- **Tests:** the demo session's hash moves only by the bump; galaxy 2 spawns from its seed, the same
  each time; the player's record is one across galaxies; a save replays the same. **Rules version**
  50.

## Part 3. Crossing (rules v51)

- **Leaving:** a body past galaxy 1's rim faster than its escape speed, today marked `left`, goes into
  transit instead when it is one of the player's: the Mothership with whatever is docked and its
  partner, or a flung ship (point 2). Sightings that leave by themselves still leave for good
  (point 3). The Mothership leads, so it meets the rim first and the gap closes for a moment (Part 0:
  58 to 31 at 44 u/s): the ride expects it there and doesn't count the pair as parted.
- **The gap:** only the travellers are simulated, coasting with no galaxy pulling (a chosen
  simplification, decision 17), the pair's own pull between them, so riding and flipping work there.
  Positions in the universe's frame.
- **Arriving:** a traveller that left inside the 30° cone (a world rule: galaxy 2's rim spans about 7°
  from 30,000 away) reaches galaxy 2's rim on its near side, as far off its middle as it aimed off;
  it enters there at its speed, gaining what the climb in gives (the rim is downhill inward), and
  becomes galaxy 2's. Outside the cone it carries on into empty space; a flip brings
  it back (9a measured it). Events in words for each (left, in transit, arrived).
- **The automatic ride across:** `ride`'s target may be a point in the other galaxy; the Mothership
  plans the climb out, the flip in the gap and the slowing before and after galaxy 2's rim. It plans
  to reach galaxy 1's rim at 45 u/s or more, or at a thin place it has sounded (Part 0: at the escape
  speed itself the Mothership bounced and the pair parted). Validation says if the aim is outside
  the cone, or the pair can't reach that speed from here.
- **The checklist** where orders change; tests: a pair crosses and comes to rest inside galaxy 2,
  its docked fleet with it; a departure outside the cone carries on, and a flip brings it back; a
  flung ship crosses at a thin place; a sighting leaving by itself is gone; nothing is lost from the
  books (each galaxy's totals close with what crossed). **Rules version** 51.

## Part 4. Seeing two galaxies (the client and the agent API)

- **The galaxy switcher:** a control (and a rebindable key) to put the camera in either galaxy, or on
  the travellers in the gap; jumping to a unit goes to its galaxy. The fleet panel groups ships by
  galaxy.
- **Smudges in the sky:** the other galaxy seen from each as a lit smudge in its direction (public,
  like the landmarks), so the player can aim; what is in it stays unknown until a ship arrives.
- **The trip on screen:** the travellers drawn in the gap, with the distance left and the time to
  arrive (only from what they know).
- **Agents:** `getView({ galaxy })`, `galaxies()` (each galaxy's id, name, where it lies, which units
  are in it), orders as today (a unit's galaxy is its own). Agent help, `docs/PROTOCOL.md`.
- **In the browser:** both galaxies, the switcher, a crossing seen through.

## Part 5. The path-ahead line

- **For a selected ship or pair:** its course over the next minutes as a line, worked out from what
  the player knows: weighed sightings at their weighed values, every ship, and the rim where it has
  been sounded (the escape speed of the nearest sounding). Unweighed sightings and unsounded rim are
  named on it ("Anomaly γ not weighed", "the rim not sounded this way"), so it never claims more than
  it knows (pillars 2 and 5).
- **For a departure:** whether it reaches galaxy 2 (inside the cone) or carries on into empty space,
  before it leaves (point 10). The ride's order shows its planned course the same way.
- **A client view of a sim calculation** (shared code, so humans and agents get the same line;
  `geometrica.pathAhead(unitId)`). No rules change: it only reads.

## Part 6. Saves as snapshots, with the fingerprint chain

- **A snapshot** is the universe whole at one tick (every galaxy, the travellers, the player's
  record, each spawner and sighting picked up exactly, as the lab already picks up a world) plus the
  orders since. Loading restores it and replays the orders since.
- **The fingerprint chain** (decision 36): each stretch of play's fingerprint includes the one
  before, and a snapshot carries the fingerprint of everything before it, so a changed past breaks
  every later fingerprint.
- **Stored in IndexedDB** (the browser's larger storage) in place of `localStorage` for the autosave
  and saves; the old saves aren't converted (a rules bump starts a fresh world anyway).
- **Tests:** a snapshot restored and run on matches the world run straight through, tick for tick and
  hash for hash, at many points; a changed past breaks the chain. No rules change, unless picking up
  exactly needs one.

## Part 7. Docs and records

`README.md`, `docs/PROTOCOL.md` (galaxies, transit, the ride's new order, snapshots),
`docs/INSTRUMENTS.md` (the path ahead), `lab/README.md` (the ride scenarios), the Ships page
(the Mothership's ride and stop), `CLAUDE.md` (the world rule agreed in point 12: orders reach units
at once in any galaxy, beside the map's edge; the code section's `universe.ts`), the brainstorm
(choices made while building), the status and history, this plan to `done/`. Then the playtest of
step 10.

## Reused

`generateSector` (`sectorGen.ts`) for galaxy 2; `World` whole for each galaxy; the rim's
`rimAccel`/`rimLevel` and `fly()` stepping at both rims; `rideStep`, `hold`, `releaseSpeed`,
`turnToward` and the countdown (`world.ts`) for the automatic ride; `witnessing` for riding as work;
`massOf` for the hold's weight; the lab's exact pick-up (`scenarioFromWorld`, `labSaves.test.ts`) as
the start of snapshots; `hashString` (`rng.ts`) for fingerprints; the soundings' rule of using only
known masses (`unseen.ts`, the sense order) for the path ahead.

## Verification

- `npm run check` at each part, its golden entry, and a 2-hour headless world timed against the last
  commit (two galaxies cost about twice one; Part 0 says what is acceptable).
- **Part 1:** a ride to a point ends near it with no flip ordered; stop brings it to rest early; a
  ridden partner's clock runs at the work rate; a docked fleet slows the Mothership's turns.
- **Part 2:** galaxy 2 the same from its seed; the record one across galaxies; a save replays.
- **Part 3:** a crossing end to end; outside the cone and back; a fling at a thin place; the books.
- **Parts 4 and 5 in the browser** (game-test, `verify-in-browser`): the switcher, the smudge, a
  crossing watched, the path-ahead line naming what it doesn't know; screenshots.
- **Part 6:** snapshot round trips at many ticks; a tampered past breaks the chain; a long game loads
  faster than its replay.

## Commits (each when you say so)

| Part | What |
|---|---|
| Plan | this plan into `design/` |
| 0 | the measurements and your choices, this plan revised (documents only) |
| 1 | the automatic ride, riding as work, weight from what it carries (rules v49) |
| 2 | two galaxies on one clock (rules v50) |
| 3 | crossing (rules v51) |
| 4 | seeing two galaxies |
| 5 | the path-ahead line |
| 6 | saves as snapshots |
| 7 | docs and records |

## Progress

(Notes per part go here as each is built.)
- **Part 0, measured 2026-12-02** (throwaway scripts; Sector 01's laws, its rim 3,500 out with
  escape 40). Your choices are asked at the end of each item.
  - **Can a pair leave a galaxy?** It must reach the rim at the escape speed: the run it needs is
    c²/a × (γ − 1), with a = G × the Mothership's weight ÷ gap².

    | Hull | Light partner (gap 54): push, run to 40 u/s | Heavy partner (gap 64): push, run to 40 |
    |---|---|---|
    | 150 | 0.05 u/s², 17,700 | 0.04, 24,900 |
    | 500 | 0.17, 5,300 (only at a thin place) | 0.12, 7,500 (far side and thin place) |
    | 1,000 | 0.34, 2,660 | 0.24, 3,730 (only at a thin place) |
    | 1,500 | 0.51, 1,770 | 0.37, 2,490 |
    | 2,500 | 0.86, 1,060 | 0.61, 1,490 |

    - **A balanced light pair can never leave:** light partners weigh 17 to 140, and at those
      weights the run is longer than the galaxy is wide (7,000). Balance can carry a pair out only
      with a heavy partner (5,400 to 20,100), which needs a hold far heavier than the fleet's 270:
      cargo, step 11.
    - **The real ride at the rim:** at 1,000 from the centre the pair reached the rim at 42 to 44
      u/s and got out. The Mothership leads, so it meets the rim first: the climb slowed it from
      43.6 to 21 u/s while its partner, 58 behind, was still at full speed, and the gap closed to
      31 (the hulls overlap below 44). At 600 the Mothership met the rim at 39.2, just under the
      escape speed, and bounced back; its partner passed through it and the pair parted.
    - **So a crossing needs a margin** (about 45 u/s at the rim, or a sounded thin place), and the
      ride must expect the gap to close briefly as the pair crosses a rim.
    - **I recommend a hull of 1,500.** From the middle of the galaxy it reaches the rim at about 53
      u/s, where 1,000 manages 42 to 44. Its pull on a ship 50 out rises from 0.4 to 0.6 u/s², still
      under every engine. Balance waits for cargo in step 11; until then a crossing is a mismatched
      ride with a light partner, paid for in charge.
  - **The trip** (accelerate from 3,500 inside galaxy 1, flip at the midpoint, stop 3,500 inside
    galaxy 2; a light partner):

    | Hull | Gap 30,000: top speed, trip, charge | Gap 60,000: top speed, trip, charge |
    |---|---|---|
    | 1,000 | 79 u/s, 12.6 min, 0.20 | 89 u/s, 18.5 min, 0.30 |
    | 1,500 | 86 u/s, 10.9 min, 0.27 | 93 u/s, 16.4 min, 0.41 |
    | 2,500 | 92 u/s, 9.3 min, 0.39 | 97 u/s, 14.5 min, 0.61 |

    A heavy partner unbalanced costs about 0.7 of the engines the whole way: over 2 charges, so it
    can't cross. Leaving costs the climb out and arriving gives it back (energy is kept), so the
    plan is symmetric; a pair arriving slow enters galaxy 2 at the escape speed and needs about
    2,700 units to stop at 0.34 u/s².
    - **I recommend a gap of 30,000:** a trip of about 11 minutes at 1,500, inside "10 minutes or
      more" (point 13) and well inside the partner's life below. A fling (a ship out at a thin place
      at 32 to 36 u/s keeps about 17 u/s in the gap) takes about half an hour.
  - **The partner's life.** A light partner lasts about 7.6 minutes unwatched. One ship at work slows
    a clock to 0.85, not a quarter (the quarter is the floor with nine or more at once); the
    brainstorm said "a quarter, about half an hour", which was wrong, now fixed.

    | At work on it | A light partner lasts |
    |---|---|
    | the riding Mothership alone (0.85) | about 9 minutes |
    | the Mothership and 7 docked ships (0.85⁸ = 0.27) | about 28 minutes |
    | held as the Anchor's Time holds (0.4) | about 19 minutes |

    - **Riding as work alone isn't enough** for any trip above (11 to 19 minutes): the partner fades
      in the gap, and the Mothership is left coasting there.
    - **I recommend each docked ship counts as at work too** (the crew watching it). With the whole
      fleet aboard, a light partner lasts about 28 minutes, and gathering the fleet matters (point 6).
      A Mothership riding alone can't keep a partner long enough to cross.
  - **The cone.** From 30,000 away galaxy 2's rim spans about 7° either side, so the agreed 30° cone
    is a world rule, as the journey is (decision 17), not where the line would meet the rim. Inside
    it a departure arrives on galaxy 2's near side, as far off its middle as it aimed off; outside it
    carries on, and a flip brings it back.
    - **I recommend keeping 30°,** as agreed, narrowed after playtests.
  - **Two live galaxies** (two hours each): one runs at about 1,090 times real time, two at about
    640. Catching up a galaxy asleep for an hour takes about 2.3 s.
    - **I recommend sleeping by default,** as agreed: a galaxy with none of your units sleeps, and
      catches up in a moment when one arrives.
  - **A snapshot's size and speed:** a two-hour world is about 350 KB as text: every sighting ever
    seen, which the logbook keeps (190 KB), the honest log (116 KB) and events (27 KB). Its bodies
    picked up again the lab's way take 0.06 s, where replaying two hours takes 6.6 s. So a long game
    loads about a hundred times faster, and outgrows `localStorage` (about 5 MB) within a day of
    play: IndexedDB, as planned.
  - **Your choices (2026-12-02): "Yes, all five",** as recommended: a hull of 1,500; a gap of
    30,000; each docked ship counts as at work on a ridden partner; the cone stays 30°; galaxies
    sleep by default. Parts 1 to 3 are revised to match, and the brainstorm records them.
- **Part 1, done 2026-12-02 (rules v49, golden `ccd8321d`, commit 37ccaab):** the automatic
  ride, Stop, riding as work, the Mothership's weight from what it carries.
  - **Built:** `ride { unitId, anomalyId, target }` flips by itself when its countdown reaches nothing;
    `stopRide` (the P key, Stop on the card) replaces `flip`. The riding Mothership and each ship
    docked in it count as at work on its partner (0.85 each). The hull weighs 1,500; its engines push
    the hull alone at 4 u/s², so docked weight slows it (`engines` in `units.ts`; the Tender's boost by
    total weight).
  - **Changed while building:** the flip turns in the plane of the way and the level side, from where
    the place leans to the mirror of that, so the pull's part along the way cancels (turning in the
    plane of a leaning start kept speeding the pair up). The countdown allows for the speed gained
    mid-turn and for braking along a slanting line after the throw. A lean before the flip and a
    steer-to-the-target slowing were tried and dropped: the first barely engaged, the second let
    pairs part or run off backwards.
  - **Measured** (light and heavy partners): rest within 6% of the target along the way at 1,000,
    2,000 and 5,000 units, 210 to 410 across (the 1,500 hull's harder pull throws the pair about 11
    u/s sideways, against 7 before), nearly still (0.2 to 0.3 u/s); no pair parted.
  - **Tests:** `tests/ride.test.ts` rewritten (8); `tests/dock.test.ts` and `tests/layers.test.ts`
    follow the new hull. 796 tests. Lab `ride` and `ride-flip` updated. **In the browser** (lab
    `ride-flip`): the card counted down, flipped by itself, Stop on the card; no errors seen. Not
    checked: the help table, aiming by click.
  - **Speed:** a 2-hour world runs in about 8.5 s, the same as at the last commit (twice each, back to
    back; the machine was slower that day for both).
- **Part 2, done 2026-12-03 (rules v50, golden `7bc126bb`, commit 52e91a9):** two galaxies on
  one clock.
  - **The player's record** (`src/sim/record.ts`, `PlayerRecord`): readings, soundings, rim
    soundings, discoveries, events, the command log, the logbook, the field guide and the counters
    that name things moved out of `World`, which reads them through getters (`world.player`), so
    `world.ts` barely changed. The honest log stays per galaxy.
  - **The universe** (`src/sim/universe.ts`): its galaxies (each a `World`, the first with the
    universe's seed, the others `seed/<id>`) on one clock; a galaxy with none of the player's units
    sleeps (`settings.sleep`) and catches up by running the ticks it missed, exactly as live; orders
    go to the galaxy holding the unit they name (or the sighting); one outbox; `toSave()` and a
    `logHash()` combining galaxies. `Universe.single(world)` for the lab and the fixtures, never
    sleeping.
  - **Galaxy 2** (`GALAXY_02` in `src/content/sector01.ts`): Sector 01's recipe, life and laws from
    the seed `geometrica-p2/galaxy-02`, no fleet, its spawned sightings' and fixes' ids beginning
    `g2-` (`SectorDef.idPrefix`); its place from the universe's seed, 3,500 + 30,000 + 3,500 out.
  - **Everything carries its galaxy:** `UnitView`, `AnomalyView`, events, `Sounding`,
    `RimSounding`, `UnseenView`; fixes come from a galaxy's own soundings; the logbook view and
    auto-linking find sightings in any galaxy. `buildUniverseSnapshot` adds every galaxy's ships,
    sightings, signals and fixes; the client draws only the galaxy in view (the first, until Part 4).
  - **Wired in:** the host holds a universe (the lab's world as a universe of one); sessions run the
    universe (`universeFor`), saves replay it (`replayUniverse`; `replay` still gives the first
    galaxy for the tests that want one); the agent view passes the galaxy on; a line in PROTOCOL.
  - **Tests:** new `tests/universe.test.ts` (4): galaxy 2 from its seed, 37,000 out, the same each
    time; a sleeping galaxy catches up exactly as it would have run alone, its ids its own; one
    record across galaxies (designations α then β, one events list tagged by galaxy, orders to the
    right galaxy, the snapshot tagged); a game save replays the same, galaxies and all. The demo's
    hash moved only by the bump. 800 tests.
  - **Speed:** a 2-hour game takes about 7.3 s as a universe of two (galaxy 2 asleep), the same as
    one world at the last commit.
  - **In the browser** (game-test): the game runs, all eight ships `sector-01`, an order goes
    through, eight cards; the lab's `ride` scenario runs as a universe of one; no console errors.
- **Part 3, done 2026-12-03 (rules v51, golden `270ff886`, commit c6b6669):** crossing.
  - **The gap:** each galaxy has a gap beyond its rim, a world of its own (`<galaxy>:gap`) in that
    galaxy's frame, with its laws and no rim, awake while anything is in it. After each tick the
    universe moves whole parties (a ship, the ships docked in it, the partner of a riding Mothership)
    out when every one of them is past the rim's shell moving out; back when any one is inside it
    again; and into the other galaxy when any one is as far out as it and within 30° of the line to
    it. Sightings that leave by themselves still leave for good. Crossing into the other galaxy ends
    every order but the ride; into the gap and back, a move carries on. Events `crossing` in words
    (who left, and whether its line reaches a galaxy; who is back; who arrived), and each world's
    books close across what crosses (a sighting's motion, rim height, heat and pulls, booked out of
    one world and into the other).
  - **The crossing ride:** `ride` takes `galaxy`; the universe plans the point in this frame the
    pair rides for, on the straight line the crossing carries to the point chosen (`order.goal`).
    Refused outside the cone; refused if holding the gap all the way would take more charge than
    the Mothership has, by the player's weighing (a heavy partner: about 198%); refused if a rim
    sounding within 10° of the way out says the pair would meet the rim slower than 5 above the
    speed that leaves there. The countdown allows for the rims on the way.
  - **Changed while building:**
    - *Each galaxy's own frame, not the universe's:* the gap is in the frame of the galaxy it lies
      beyond, and arriving shifts the party into the other galaxy's frame.
    - *A shift, not a turn:* arriving moves everything by one offset and keeps every velocity and
      direction. The point as far out as the other galaxy goes to its rim on the near side, as far off
      its middle as the line was off the line between them, on the same side. Leaving one galaxy's
      middle along that line reaches the other's middle, and the cone spans its whole width. A
      rotation was tried first: every straight line out of the middle then led to the other galaxy's
      middle, so no point off it could be reached.
    - *The speed check by soundings only:* the plan said the ride would plan to meet the rim at 45
      u/s, or at a sounded thin place. Where the rim begins is hidden in the game (pillar 5), so the
      check uses the player's rim soundings: refused only when a sounding near the way out says the
      pair would be too slow; with none, the order's words say the rim hasn't been sounded that way.
      For a ride within one galaxy that goes out past its rim or back in from the gap, the countdown
      likewise allows only for a rim sounded on the way, at the depth sounded. Between galaxies it
      uses the rims' usual depth, which is public (the speed that leaves, 40).
    - *The charge check:* not in the plan; added when a heavy partner was measured to drain the
      Mothership halfway across.
    - *Two physics fixes,* found when long rides stopped up to 15% short. Ships now coast at their
      velocity through a sighting's step in `stepFree`, so a sighting moving with a ship at 80 u/s
      feels it where it is rather than 8 units back. The ride's hold now measures from where the place
      was at the start of each part of the tick. Rides now come to rest within 0.4 to 3.8% of the
      point, and the session's golden record didn't change.
  - **Measured** (two galaxies of edge 3,500, a light partner; times are the whole ride):

    | Ride | Time | Arrives at | Comes to rest | Charge |
    |---|---|---|---|---|
    | Middle to middle, 7 ships docked | 11.6 min | 47.9 u/s | 359 from the point | 36% (38% planned) |
    | Middle to middle, the Mothership alone | 12.3 min | 45.2 u/s | 584 from the point | 25% (28% planned) |
    | From 1,000 behind the middle to 1,000 past galaxy two's middle | 11.6 min | 54.7 u/s | 795 from it | |
    | To 1,500 off galaxy two's middle | 11.7 min | 47.9 u/s | 580 from it | |
    | Out to 15,000 in the gap (no galaxy that way) | 7.2 min | | 485 past | |
    | Back to the middle, the rim sounded that way | 7.4 min | | 262 past | |
    | Back to the middle, unsounded | 7.5 min | | 1,491 past | |

    The gap between the pair after arriving stays at 43 to 64; no pair parted.
  - **Tests:** new `tests/crossing.test.ts` (5): a pair with 7 ships docked crosses and comes to
    rest within 1,000 of the point in galaxy two, everything always in one world, the snapshot tagging
    the gap, each world's books checked across every crossing; the refusals (cone, charge, a rim
    sounding too near, the same accepted from farther back); out of the cone into the gap and back in;
    a scout flung at 38 u/s crossing at a thin place and turning back where the rim is deep; a
    sighting leaving by itself gone, nothing in the gaps. The golden check now hashes every world.
    805 tests.
  - **Speed:** a 2-hour game takes about 7.5 s, the same as at the last commit.
  - **Docs:** PROTOCOL (ride's `galaxy`, `order.goal`, crossing), the agent help, README; the HUD's
    ride status says "across the gap". The Ships page waits for Part 4, when the HUD can order a
    crossing. **Not checked in the browser:** the lab is one galaxy, and a crossing in the game needs
    a weighed negative sighting; the sim tests cover it.
- **Part 4, done 2026-12-03 (no rules change, commit 35e6a42):** seeing two galaxies.
  - **The welcome** lists every galaxy (`galaxies: { id, name, at, layout }`): where each lies is
    public, as the landmarks are; each has its own landmarks; no rim's edge. `frameOf(galaxy, home)`
    in the protocol gives the galaxy whose frame a tag is in (the gap shares its galaxy's).
  - **The galaxy in view** (`store.galaxyInView`): only it and the gap beyond its rim are drawn,
    picked and ordered in (ships, sightings, signals, soundings, rim soundings, fixes), with its own
    landmarks.
  - **The switcher:** tabs in the top bar where the sector's name was, one per galaxy with how many
    ships are in it, and "In the gap" while any are there; the key J (rebindable, *Next galaxy*)
    steps through the galaxies, then the ships in the gap. Switching clears the selection (each
    galaxy is its own space); docking, dispatch and Tab only reach ships in view.
  - **Jumping to a ship goes to its galaxy:** a dimmed fleet card (a ship elsewhere) puts its galaxy
    in view and selects it; a double-click follows it. The logbook's Focus and "Show on the map" do
    the same for a sighting, a rim sounding or a fix in another galaxy.
  - **The fleet panel** lists every ship, grouped in the universe's order with headings (each
    galaxy, then its gap) once ships are in more than one place.
  - **Smudges:** each other galaxy is a lit disc with a core and a faint halo in its direction, as
    big as it looks from the camera (about 8° across from the far side of the gap), named under it;
    the galaxy in view shows too once the camera is far out in the gap.
  - **The trip:** a ship in the gap is drawn where it is (its galaxy's frame), and its card says the
    galaxy it is closing on fastest, how far that galaxy's middle is and how long at its speed now
    (`ui/trip.ts`), or that it is closing on none. The middle, not the rim: where a rim begins is
    hidden.
  - **Agents:** `galaxies()` (id, name, at, lightSpeed, the ships in each and in its gap) and
    `getView({ galaxy })` (that galaxy and its gap); the help's opening line fixed (it still said
    four ships in one sector).
  - **Added:** a crossing from the HUD. Press Ride with the sighting selected, put the other galaxy
    in view (the aim carries over, its hint saying "across to …"), and click the point there: the
    order goes with `galaxy`. The help table, README and the Ships page say how.
  - **Tests:** new `tests/galaxyView.test.ts` (3): the welcome's galaxies (places, own landmarks,
    no edge); the store draws only the galaxy in view and its gap, and the view moves; the trip
    words. 808 tests.
  - **In the browser** (game-test): both tabs, Sector 01's lit; Galaxy 02's smudge and name in the
    sky; its tab puts Galaxy 02 in view (empty space, its landmarks, every card dimmed); a dimmed
    card brings Sector 01 back with the ship selected; J steps there and back; Ride, then J, changes
    the aim's hint to "across to Galaxy 02", and a click there sent the crossing order (refused, the
    sighting being unweighed, as it should be). No console or server errors. **Not seen:** the
    fleet headings, the trip line and the "In the gap" tab, which need a ship in the gap (the game
    needs a weighed negative sighting for that); the trip words are tested.
  - **Fixed on the way:** every refused order from the HUD showed its message twice (the order's own
    handler and the store's error event both toasted; so before this part). Now the store's event
    alone shows it, once for a card button, a key or an agent's order; a test in
    `tests/interface.test.ts` keeps it so. Seen once each in the browser (Stop on the card, and P). 809 tests.
- **Part 5, done 2026-12-03 (no rules change, commit f186531):** the path-ahead line.
  - **The calculation** (`src/sim/pathAhead.ts`, shared, reading only the player's view): a sighting
    coasting for the next three minutes, stepped as the sim steps sightings (`stepFree`), among the
    sightings weighed (at their weighing, each moving as seen) and every ship (at its stated weight,
    a Mothership with what is docked, moving on as it moves now), with the rim only where a rim
    sounding within 10° says where it begins and how deep it is. A sighting's own weight doesn't
    change how it falls, so it needn't be weighed. A riding pair: its straight course from the partner
    to the point it rides for. A sighting an Anchor holds or tows: where the Anchor takes it.
  - **Its words** (no numbers, pillar 1): leaving through a sounded rim ("leaves the galaxy for
    good"), turned back by one, going far out where the rim hasn't been sounded; sightings found
    within 1,000 of the way but not weighed, their pull left out; a ride's way out past a sounded rim,
    on a line that reaches a galaxy or none (the cone from where the galaxies lie, public); a crossing
    ride, the galaxy it goes to.
  - **Drawn:** a dashed line with a dot at its end, for the selected sighting, or a selected
    Mothership while it rides (pale blue a coast, gold a ride, violet held); the Anomaly panel's
    "Path ahead" row says the words, its tooltip what it counts. Worked out again every half second
    of game time, at most four times a second. A setting turns it off.
  - **Agents:** `geometrica.pathAhead(id)`, the same calculation (kind, points, notes, unweighed), or
    `{ id, none }` saying why there is none.
  - **Changed while building:** *ships under their own orders have no line.* The plan said "a
    selected ship or pair", but ships never coast here: an idle ship brakes to hold its place and a
    moving one steers, so a coasting line for one would show what doesn't happen. The line covers
    what does coast (sightings), the pair, and a sighting an Anchor has. *Gravity's strength in the
    layout* (`welcome.layout.gravity`, the game's G): the client can't turn a weighing into a pull
    without it; a law of the game, as light speed is. *The crossing numbers* moved to
    `src/sim/crossingRules.ts` so the client reads them without the whole sim.
  - **Measured** (everything weighed exactly, the rim sounded): the sim strays from the line by at
    most 0.1 of a unit over three minutes for a fall past a heavy flow, 0.33 for a weight below zero
    running away with one, and nothing for a sighting leaving through the rim or turned back by it.
  - **Tests:** new `tests/pathAhead.test.ts` (5): agreement with the sim; the rim only where
    sounded (out, back, unsounded, a sounding the other way not counted); an unweighed sighting near
    the way named and its pull left out, and its hidden weight, changed, changing nothing; a ride's
    course and words, a crossing's, a ship under orders having none, a tow; the client working from
    its own galaxy's view. 814 tests.
  - **In the browser** (game-test): Anomaly α selected, the dashed line from it to where it will be in
    three minutes, the panel's "Path ahead" row; `pathAhead` gave the same; a ship gave its reason.
    No console errors. **Not seen:** a ride's line and the rim's words on screen (no negative weight
    or rim sounding in that world); the tests cover them.
- **Part 6, done 2026-12-03 (no rules change, commit 6a89d70):** saves as snapshots, with the
  fingerprint chain.
  - **Snapshots** (`src/sim/snapshot.ts`): the universe whole as text, read back exactly. Generic: it
    walks every object the universe reaches, naming the sim's classes (an unknown one is an error, so
    nothing is half saved), keeping numbers exactly (NaN, ±Infinity, −0), empty keys, Maps, Sets,
    typed arrays and shared objects; the functions the sim keeps are made again on reading (the
    universe's wiring, now `Universe.wire()`, and three flows' equations). A crossing ride's plan
    waiting for its tick is kept too (the world's plans are now a Map, cleared each tick).
  - **The fingerprint chain** (`Universe.chain`, `ChainLink`): every 3,000 ticks a link, the hash of
    the link before (the seed before the first), the orders given since it and the honest record of
    every galaxy. A save file carries it, and a replay whose past was changed is refused from the
    first link that no longer matches.
  - **Snapshot saves** (`src/sim/saves.ts`): a snapshot (sealed with the fingerprint of everything
    before it and its own hash), the orders given since, and the chain. A save within five minutes
    of play of the last snapshot reuses it, so a save a minute stays cheap and loading replays at
    most five minutes. Loading refuses a snapshot changed since it was made, and orders since that
    don't match the chain.
  - **Kept by the server:** the worker opens IndexedDB itself (`src/server/saveStore.ts`) and keeps
    the browser save and the autosave there; the client names a slot (`saveSlot`, `loadSlot`,
    `listSlots`) and hears back only ticks and times (`slotSaved`, `slots`). The World window and
    the minute's autosave use them.
  - **Changed while building:** *the server keeps the saves, not the page.* The plan said IndexedDB in
    place of localStorage; but a snapshot holds every hidden fact, and the page storing it would mean a
    `ServerMessage` carrying hidden spec (pillar 5). So the worker, the stand-in server, stores it.
    *A downloaded save file stays a replay* (the seed, the orders and now the chain), so no file holds
    hidden facts. *Saves from before snapshots* are not converted, but stay loadable from the World
    window (replayed) while the browser has them, so a world in play isn't lost (no rules change here).
    *Generic, not the lab's pick-up:* the lab's scenario covers sightings; a game also has ships'
    orders, the player's record, spawners and the gaps, which would each need writing by hand.
  - **Measured** (a busy two-hour game, both galaxies): the snapshot is 7.9 MB, written in 70 ms and
    read in 43 ms (replaying the game takes several seconds); at 10, 30, 60 and 120 minutes a universe
    read back and run on twenty minutes more matched the original state for state. A two-hour world
    runs as fast as before (7.5 to 8.0 s against 7.5 to 7.7).
  - **Tests:** new `tests/snapshots.test.ts` (6): read back and run on, the whole state matches at
    several points of a busy game; a crossing caught in the gap, and one whose order hasn't applied
    yet, carry on exactly; a save from a snapshot and the orders since loads where it was saved; a
    changed snapshot, an order since taken out, and another build's rules are refused; the chain,
    a link every five minutes, a changed past refused and every later link changed; the server's
    slots, and no message carrying a snapshot. 820 tests.
  - **In the browser** (game-test): Save to browser said "Saved at tick 399" and the window listed it;
    run on to 721, Load browser save brought it back to 399; the worker's IndexedDB holds the
    snapshot (1 MB, rules v51). A second save at 599 reused that snapshot with the one order given
    since, and loaded back to 599 with the ship where it was. No console or server errors.
  - **Not done:** the dev server's resume across code reloads still replays the world from its
    orders (it saves every 2 s, too often for a snapshot each time). `CLAUDE.md` still says the
    operator's world is the autosave in localStorage: Part 7, with the other `CLAUDE.md` changes.
- **Part 7, done 2026-12-03:** docs and records, and the close. `CLAUDE.md`: the world rule agreed in
  point 12 (orders and views reach units at once in any galaxy) beside the map's edge, `universe.ts`,
  the snapshots and the path ahead in the code map, the host's save store, and where the operator's
  autosave now lives. README's opening and architecture; the brainstorm's *Decided while building
  10c*; the history's entry; the status. The docs (README, PROTOCOL, INSTRUMENTS, the Ships page)
  were kept in step part by part; `lab/README.md`'s ride scenarios already matched. This plan to
  `done/`. Next: the playtest of step 10.
