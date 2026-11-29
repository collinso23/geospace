# Sightings fed by what they hold (rules v43 and v44)

> **Status (2026-11-28): done.** Approved by the operator the day it was drafted (2026-11-27); Part 1
> built that day, Part 2 and the close on 2026-11-28.
> This file is the only copy (its draft under `~/.claude/plans/` is retired) and takes the progress
> notes (*Progress*, at the end).
> Background: the brainstorm's *Two galaxies and one crossing, step 10* (point 5, and *Decided after
> measuring* point 8), and the talk of 2026-11-27 (below).

## Context

Step 10a's point 5 promised that a sighting lasts while it is fed: a heavy core holding companions
can last forever, a lone one fades, a system that breaks up starts fading again. Heat can't feed
one (Part 0: a heavyweight takes a millionth of the heat its companions do), so it was set aside
for a talk. On 2026-11-27 we talked it through on measured numbers, and you chose to build it as a
step of its own (rules v43) before 10b's plan, so the tow has something to aim for.

**What we agreed** (my recommendations from the talk; you answered "Yes, measure it" and "Yes, plan
it"):
1. **Fed means holding companions in a true orbit:** a sighting whose centre it is by the lab's
   sphere-of-influence test, bound to it as a pair, its nearest point outside both bodies. A sighting
   falling through it doesn't count.
2. **Each companion halves how fast the core's clock drains; with three or more its clock runs back
   up,** empty to full in 3 minutes (a climb, not a jump), never past full. Companions are not fed by
   their core: "forever" stays player work.
3. **Unfound companions count** (honest physics): a slowed ring is a clue, like a push from an empty
   place. The event when a fading sighting climbs back is neutral: no why, no count.
4. **A negative weight neither feeds nor is fed** (as with tides); the rule acts within a layer;
   ships never count.
5. **A game rule on a game rule** (fading already is one): only "bound, in a true orbit" is physics,
   and the docs say so.

**Measured** (throwaway scripts; Sector 01, 8 worlds of 2 hours, no ships, the rule patched in):

| | Without | With the rule |
|---|---|---|
| Heavyweights' real life ÷ drawn (median / 1 in 10 / longest) | 1.00 / 1.01 / 1.04 | 1.17 / 2.21 / 3.36 |
| Light ones (median / longest) | 1.00 / 1.05 | 1.00 / 1.18 |
| Oldest; alive at the end 30+ min old | 15 min; 0 | 46 min; 0 |
| Arrivals an hour; sector full | 29.5; 39% | 27.5; 55% |

A built core (a ring of 5, companions on round orbits): with companions that last, 2× its life with
one, about 4× with two, full for good with three; with companions that fade in about 8 minutes, it
fades 4 to 7 minutes later than alone. Every companion stayed in its orbit.

## Part 1. The rule (rules v43)

- **The test moves into the sim.** `orbitCentre` (`src/sim/labOrbit.ts:82`, Laplace's
  sphere-of-influence test, with `pullingWeight`) moves to a new `src/sim/orbits.ts`, typed on a
  plain body (`id`, `kind`, `pos`, `vel`, `mass`, `radius`, `layer?`) so the World can use it;
  `labOrbit.ts` re-exports it, so the lab's readout and Orbit edit are unchanged. New there:
  `companionsOf(bodies, laws)`: for each live sighting b with weight above zero, its centre c (held,
  weight above zero, same layer); the pair bound (½|Δv|² − G(M+m)/max(r, R_c) < 0); its nearest point
  a(1 − e) beyond R_c + R_b. Then c gains one. Ships are in the disturbance, never a centre or a
  companion. Only + − × ÷ and √ (the strict-maths guard holds).
- **In the world** (`ageSightings`, `world.ts:892`): counted every tick from where things are, before
  the clocks run, so a world picked up again (Save as, Undo) counts the same with nothing saved. If
  that costs over 5% of a tick, once a second instead, with the counts kept in Save as.
  - `AnomalyRuntime.held` (companions now); `rate` becomes the watching rate × each^n.
  - At n ≥ refillAt its share of life climbs by 1 ÷ refillSeconds a second of its own clock, never
    past full. The climb is the same share for every weight, so the ring never gives a weight away.
  - Climbing back above the fading line clears `fadingWarned`; a found one sends the new event
    `anomaly_no_longer_fading` ("Anomaly α is no longer fading.").
- **The view** (`visibility.ts`): `clock` gains `held?: true` (the Anchor holds its clock), `fed?:
  true` (it holds something in a true orbit) and `refilling?: true`, with `rate` the drain now (0
  while refilling). The client's `clockState` (`ui/clock.ts`) reads these instead of guessing "held"
  from a low rate (with feeding, a low rate no longer means the Anchor). New states `fed` and
  `refilling`, with their colours and words ("slowed: something circles it"; "running back up: it
  holds enough in orbit"), on the ring and the HUD's bar. Done here, not in Part 2, so no commit
  shows a fed clock as held.
- **Settings:** `SectorLife.feed?: { each, refillAt, refillSeconds }`; Sector 01's `{ 0.5, 3, 180 }`;
  absent: none. The lab's spawn settings (How long they last) gain the three, with limits and Draw
  at random; settings saved before read as none; `gameSpawnSettings` carries the game's.
- **The lab's readout:** Selected's truth says "holds 2 in orbit: its clock × 0.25" or "holds 3 in
  orbit: its clock runs back up"; `labState` carries each body's companions.
- **Rules version** 43, and its golden entry.

## Part 2. Words, docs and records

- **Words:** a field note "Held in orbit" (Sightings page, after "Heavier lasts longer"), unlocked
  once a found sighting has been fed for a minute with a found companion, naming found companions
  only (the World keeps the first such moment, as it does `lightMoments`; `GuideContext` gains it);
  a companion line the first time a found sighting is fed; the agent help (the rule, the clock's new
  fields, the event); the comments in `protocol.ts`.
- **Docs:** `README.md`, `docs/PROTOCOL.md` (the clock's fields, the event), `docs/INSTRUMENTS.md`
  (how long a sighting lasts), `lab/README.md` (the settings, the readout), each saying it is a game
  rule on a game rule.
- **Records:** the status, the history, this plan's *Progress*, then it moves to `done/`. The build
  order gains the refill between 10a and 10b.

## Reused

`orbitCentre` and `pullingWeight` (`labOrbit.ts`), `accelAt` (`physics.ts`), `World.properRate` for
the refill's own clock, the `lifeWeight` pattern for settings (`labSpawn.ts`, `spawn.ts`,
`shared/lab.ts`), `lightMoments` for the note's record, `clockState`/`clockWords` (`ui/clock.ts`).

## Verification

- `npm run check` each part (typecheck, tests, golden guard).
- **New `tests/refill.test.ts`:**
  - counting: a true orbit counts; a fall through doesn't; a negative weight neither feeds nor is
    fed; nothing across the layers; ships never;
  - the drain halves per companion; three refill, empty to full in 180 s, never past full;
  - the warning lifts with the event, for found sightings only, its text neutral;
  - a built core with three lasting companions stays full 10 minutes; with fading ones it fades
    later than alone;
  - the lab's settings round-trip, and older settings read as none;
  - Save as mid-run picks up exactly;
  - the view's flags, and the leak test: nothing sent names or counts an unfound companion.
- **Re-measured in the game:** Sector 01, 8 worlds of 2 hours: close to the talk's numbers (median
  about 1.17, none lasting for good), and a 2-hour world's time against v42's (the counting's cost).
- **In the browser** (game-test, `verify-in-browser`): in the lab, a core with three companions put
  on orbits with the Orbit button: its ring shows fed, then refilling; the readout; the new
  settings; a screenshot.

## Commits (each when you say so)

| Part | What |
|---|---|
| Plan | this plan into `design/`, and the brainstorm's record of the talk (d23e91b) |
| 1 | the rule (rules v43, e6d9289) |
| 2 | words, docs and records (rules v44, d96ec3e); the step closes |

## Progress

(Notes per part go here as each is built.)
- **Part 1, done 2026-11-27 (rules v43, golden `28dde0ab`, commit e6d9289; the plan in d23e91b):** the rule.
  - **The test** moved from `labOrbit.ts` to `src/sim/orbits.ts` (byte-identical, now generic over a
    plain body, `CentreBody`); `labOrbit.ts` re-exports it and keeps `circularOrbit`. New
    `companionsOf`: a cheap two-body check skips a sighting that could orbit nothing before the full
    test, which changes no answer.
  - **The world:** `FEED` (`lifecycle.ts`), `SectorLife.feed`, Sector 01's `feed: FEED`;
    `World.feedRule` (the lab's own, none in settings saved before; a lab world without its own, the
    game's). `ageSightings` counts every tick, before the clocks run: no measurable cost (2 hours
    headless 6.77 s with the rule, 6.85 s without, the same seeds in one process), so nothing is
    saved for Save as. `AnomalyRuntime.companions` and `clockHeld`; `rate` is the watching rate ×
    0.5 per companion, 0 while running back up; the climb is a share of life a second of its own
    clock. The new event `anomaly_no_longer_fading`.
  - **The view and the client:** `clock` carries `held`, `fed` and `refilling`; `clockState` reads
    them (no more guessing "held" from a low rate); states `fed` (violet) and `refilling` (green), with
    words. The lab's spawn settings gain a "fed by what it holds" row (on, ×, back up with, empty to
    full); the Selected readout says "holds 2 in orbit: its clock × 0.250" or "… runs back up".
  - **Added:** a lab scenario, `refill` (a ring of 5 at 30% with three lasting companions; full again
    in about 2 minutes), which runs as a test like every scenario.
  - **Measured as built** (Sector 01, 8 worlds × 2 hours, with and without): heavyweights' lives
    1.17× their drawn one at the median (1.00 without), 1.89× at the 90th percentile, 3.25× the
    longest; light ones unchanged; oldest 44 minutes; arrivals 29.5 → 27.4 an hour; sector full 39% →
    54%; 92 heavyweights fed at some point, 19 ran back up. One world had two sightings leave the
    galaxy: a negative ring of 5 (−18,183) and Nullspace's copy of the same object (+18,183), equal and
    opposite across the layers, an exact runaway pair that reached 43 u/s in 6 minutes. Neither was
    fed: it's step 10a's negative weight meeting the rim, and the refill only changed which history
    that world took. Left for your lab session on negative weight (the brainstorm's *Open*).
  - **Tests:** new `tests/refill.test.ts` (14): counting (a true orbit, three, not a fall through, not
    a fast fly-by, no negative weight either way, nothing across layers, never a ship); the drain
    halves; the climb (empty to full in 3 minutes, never past); the warning lifts with a neutral event,
    found sightings only; a kept core stays full and a broken one fades later than alone; Save as
    mid-run; the view's flags and words, the Anchor's `held`; the leak test; the lab's settings. 752
    tests in all, plus the `refill` scenario's. **In the browser** (game-test, lab, `refill`): the
    ring's clock `refilling` (green bar), the readout "holds 3 in orbit: its clock runs back up", full
    again at 130 s; one companion removed: `fed`, rate 0.25, violet, "holds 2 in orbit: its clock ×
    0.250"; the spawn row on with 0.5, 3, 180; no console errors. The pane was hidden, so the
    screenshot is too small to show the ring.
- **Part 2, done 2026-11-28 (rules v44, golden `a9e4c670`, commit d96ec3e):** words, docs and
  records.
  - **Changed while building:** the field note is recorded in the world's log wherever it unlocks,
    so Part 2 bumps the rules to v44 (the demo session itself never meets it: its record changed only
    by the version it starts with). To name found companions only, `companionsOf` now returns each
    core's companions by id. The note's moment is checked by the logbook as the light moments are.
  - **Words:** the field note "Held in orbit" (Sightings page, depth 2, after "Nothing waits"):
    the first found sighting fed for a minute by a companion found too (`World.fedMoments`, in the
    guide's context as `fed`), naming the found ones; it says what circles may be unfound. Lens's
    line `fed`, once, the first time a found sighting's clock is fed or running back up. The agent
    help: `clock.fed`, `clock.refilling`, `clock.held`, the event.
  - **Docs:** `README.md` (what's in it), `docs/PROTOCOL.md` (the clock's flags, the event, a game
    rule on top of fading), `docs/INSTRUMENTS.md` ("Fed by what it holds", the measured numbers,
    the Sightings page), `lab/README.md` (the feeding row, the readout, the `refill` scenario).
  - **Tests:** `refill.test.ts` counts by id, and a new test for the note (it comes with a found
    companion, naming it; with only an unfound one, never). 758 tests in all. **In the browser**
    (game-test, lab, `refill`): the agent help carries the new fields; no console errors. Lens's
    new line wasn't seen: the pane was hidden, so the page's frame loop, which speaks Lens's lines,
    didn't run (its clock tip didn't come either).
  - **Moved** into `design/done/`.
