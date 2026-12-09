# Build order step 11c, Part 4: the listening buoy (rules v59)

> **Status (2026-12-07): built and closed** (rules v59). Approved by the operator the day it was
> drafted; this is the only copy. What was built: the history's entry for step 11c, Part 4; choices
> made while building: the brainstorm's *Decided while building 11c Part 4*.
> Background:
> - step 11's outline ([GAME_01_STEP_11_PLAN.md](../GAME_01_STEP_11_PLAN.md), *11c, Part 4*);
> - the brainstorm's *Building and the economy, step 11*, point 13 (the buoy is a structure), and the
>   operator's first idea in that round: "static scouts in the sector to catch anomalies as they spawn";
> - the framework ([GAME_01_FRAMEWORK_PLAN.md](GAME_01_FRAMEWORK_PLAN.md)) and research
>   ([GAME_01_RESEARCH_PLAN.md](GAME_01_RESEARCH_PLAN.md)).

## Context

The step 10 playtest's first finding: the Witness Frame hears to 950, but sightings arrive out to
about 1,400, so many are found late. The listening buoy is a cheap picket: built by the yard, flown
out once toward the rim, then left to listen with its engines off. It hears arrivals by bearing
only. It resolves nothing, scans nothing and slows no sighting's clock. It is the framework's second
structure, and the last part of 11c.

## Decided with the operator (2026-12-07, before drafting)

1. **It lasts forever,** with no charge and no Tender trips (Claude's recommendation).
   - A passive listener needs little power: Voyager's radioisotope source has run since 1977.
   - Its costs: its build, a slot of the fleet's 16, and drift. With its engines off it slowly falls
     toward heavy things, so its post wanders, and in time you build another.
2. **It hears to 475,** half the Witness Frame's 950.
3. **Tabled for later** (the operator's other direction): a remote powering system, so things that
   really draw power (research, the Tender's beam, the Anchor's hold) can be charged without Tender
   trips. It goes in the brainstorm for 11d or later.

## The charter, for the listening buoy (all seven points)

1. **A new verb:** it listens from a fixed post, unattended, for as long as the game lasts.
   - This is the point closest to the line: a second Witness Frame also hears.
   - It passes as a different trade, not "more of" the Frame. It is much cheaper (20,000 heat
     against 60,000), never moves again, and can't resolve, scan or slow a clock.
   - Its upgrade paths (11d, a gravity-wave ear among them) give it hearing no ship has.
2. **One job:** hearing arrivals. Nothing else; it takes no orders of its own.
3. **Grounded:**
   - its hearing is the Witness Frame's faint sensing (a bearing, never a distance), at half the range;
   - its lasting power is a radioisotope source;
   - it drifts under gravity like everything else.
4. **A decision with a cost:**
   - its build;
   - a fleet slot;
   - where to post it: toward the rim, where the Frame can't hear, but away from heavy sightings,
     which drag it off its post;
   - its drift in time.
5. **It never perceives for you:** a bearing and nothing more, the same faint signal the Frame gives.
6. **The same for humans and AI:** the same signals in the snapshot, `signal_detected` events in its
   name, and its kind in `window.geometrica`.
7. **A structure:** built, flown one way, then in place for good, drifting unless held.

## The rules

**The listening buoy:** a new kind, `listening_buoy`, a structure.
- Its `KINDS` entry:
  - "Listening Buoy", tag `lb`, role "Listening";
  - weight 2, so it costs 20,000 heat and takes 30 s at the yard's pace;
  - engines 8 and a top speed of 20, so it reaches the rim from the middle in about a minute and a
    half, and flies away from a Mothership at its 3,800 maximum (whose pull at its docking reach is 6.1);
  - radius 3;
  - **faint range 475, detection range 0;**
  - no instrument, no charge, no orders of its own;
  - buildable.
- **Hearing** is the Frame's existing faint sensing, which already works for any kind with a faint
  range:
  - a sighting within 475 of its surface gives a bearing, as a `signal_detected` event ("Listening Buoy
    1 senses a faint distortion on bearing 216°. Distance unknown.") and a snapshot signal;
  - it hears whenever it is out of the hold, in place or not.
- **It never resolves anything.** One small generic change: a kind with no detection range (0)
  resolves nothing, and sees no change in a sighting, even if one drifts right over it.
  - Today every kind detects at 120 or more, so nothing else changes.
- **It never slows a clock:** only ships at work on a sighting do, and it takes no work.
- **The fleet limit counts it** (the yard already counts structures).

**The rules version:** 59 (a kind the yard couldn't build before), and the golden entry last.

## Seen alike

- **Its client file** (`src/client/kinds/listeningBuoy.ts`):
  - its Ships page: purpose, facts, how (build, undock, move once), mind (post it toward the rim,
    away from heavy sightings; it drifts; it only gives bearings);
  - a hull: a small sphere with antenna rods;
  - a map icon: a small circle under a listening arc;
  - its line in the agent help.
- **Its card's status:** "In place · listening, engines off" (a placed kind that hears).
- **The overlay:** its detection sphere follows a ship that both hears and detects, so it never picks
  a buoy with a detection range of 0.
- **A lab scenario, `buoy`:**
  - a buoy in place 900 out from a Witness Frame, sightings found as the game finds them;
  - a sighting coasting in past the buoy, out of the Frame's hearing;
  - the buoy hears it by bearing, and nothing is resolved until the Frame goes and looks.
- **The docs:**
  - README and `docs/PROTOCOL.md` (the kind, detection range 0);
  - `lab/README.md` (the scenario);
  - the agent help (its row in the ship table comes from the kind; a line on posting it).

## Parts (one commit when asked)

1. **The sim:**
   - the kind in `UnitKind` and `KINDS`;
   - `world.ts`: `detect` and `seenBy` skip a detection range of 0;
   - the rules bump and the golden entry.
2. **The page:**
   - `listeningBuoy.ts` and the kinds index;
   - the status words, the overlay;
   - the lab scenario, the docs, the agent help.
3. **Records:**
   - the `close-step` skill;
   - the brainstorm's *Decided while building 11c Part 4*, and *Tabled*: remote powering;
   - the outline's progress: 11c done; next, 11d's session.

## Critical files

- **New:**
  - `src/client/kinds/listeningBuoy.ts`;
  - `lab/scenarios/buoy.json`;
  - `tests/buoy.test.ts`.
- **Sim:** `kinds.ts`, `world.ts`; `shared/protocol.ts`, `shared/version.ts`.
- **Client:** `kinds/index.ts`, `ui/hud.ts`, `render/overlays.ts`, `agentApi.ts`.
- **Tests that list the kinds:** `kinds.test.ts`, `yard.test.ts`, `interface.test.ts`.
- **Docs:** README, `docs/PROTOCOL.md`, `lab/README.md`; `tests/golden.json`.

## Verification

- **`npm run check`:** tests, typecheck, and the golden guard with v59's entry.
- **`tests/buoy.test.ts`:**
  - **built and posted:** the yard builds one (20,000 heat, 30 s) as `lb-1`, Listening Buoy 1, docked;
    undocked and moved, it is in place;
  - **it hears:** a sighting coasting within 475 of it gives one `signal_detected` in its name, with a
    bearing, and a snapshot signal from it;
  - **out of range:** nothing at 600;
  - **it never resolves:** the sighting stays unfound with no other ship near, even passing within
    a few units of it;
  - **it slows no clock:** a sighting's clock runs the same with a buoy beside it as without;
  - **the fleet limit counts it;**
  - **in place it drifts** toward a heavy body.
- **The `buoy` lab scenario,** as a test, like every scenario.
- **Browser** (`verify-in-browser`, on `game-test` in a tab of Claude's own):
  - in the `buoy` scenario: the buoy's bearing line and chronicle line, its card's status, its model
    and icon;
  - in the `game` scenario: build one from the Yard, undock it and post it;
  - no console errors.
- **Agents:** the `getView()` signals from it, its row in `help()`'s ship table, its Ships page in
  `ships()`.

## Progress

- **2026-12-07, built** (rules v59), the day the plan was approved; committed as b1e5c63. 925 tests pass
  (6 new in `tests/buoy.test.ts`, and the `buoy` lab scenario as a test), and the golden guard is ok
  (v59's entry `74ee8b4e`).
  - **Built as planned.** The buoy needed only its kind, its client file and one generic rule (a kind
    with no detection range resolves nothing and sees no change): hearing, the fleet limit, placing,
    drift and the clock all came from what was already there.
  - **Found in the browser check, and fixed:**
    - the Lens's first-signal line named the Witness Frame whoever heard; it now names the ship
      that heard (Listening Buoy 1);
    - in a world with no economy, the Economy panel showed its sections, with stale numbers, under
      "No economy" (since 11a): the sections' `display: grid` beat the `hidden` attribute.
      `.gp-section[hidden]` now hides them.
    - The new Lens wording couldn't be seen in the browser: the line is said once per browser, and
      the test site had said it already.
  - **Browser check on `game-test`** (in a tab of Claude's own; the operator's tab left alone):
    - in the `buoy` scenario: the buoy heard the 24-cell at 21 s by bearing (70°), with the
      chronicle line in its name and its bearing ray on the map; the Witness Frame heard nothing, and
      nothing was resolved;
    - its card read "In place · listening, engines off";
    - in the `game` scenario: one built in the Yard (20,000 heat, 30 s), undocked and posted, with
      "Fleet: 10 of 16";
    - through `window.geometrica`: its signals, its row in `help()` ("structure · cruise 20 ·
      engines 8 · hears arrivals to 475 by bearing only"), and its Ships page;
    - its model and icon drew, and there were no console errors.
