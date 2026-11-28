# Build order step 10a: the physics for two galaxies (rules v38 to v42)

> **Status (2026-11-27): done.** Approved by the operator the day it was drafted, and revised the
> same day once Part 0's measurements were in: the thresholds chosen, Part 2 reshaped (a thin rim no
> engine climbs, ships may be sent past it, the map no longer shows it), a tides fix added as Part 2b,
> and Part 3's refill set aside for a talk. Every part was built on 2026-11-25, and the docs (Part 5)
> on 2026-11-27, when the step closed. What refills a sighting is still to talk through.
> This file is the only copy (its draft under `~/.claude/plans/` is retired) and takes the progress
> notes (*Progress*, at the end). The measurements are in
> [GAME_01_GALAXY_PHYSICS_MEASUREMENTS.md](GAME_01_GALAXY_PHYSICS_MEASUREMENTS.md).
> Background: the brainstorm's *Two galaxies and one crossing, step 10* (the 16 agreed points and the
> thresholds still to measure) and *Galaxies, crossing the edge and multiplayer* (decisions 10 to 36).

## Context

Step 10 brings a second galaxy and one crossing. 10a lays its physics, before any ship can cross
(10b) or a second galaxy exists (10c). Four changes, each its own part, commit and rules bump:

1. **The sim's own maths functions** (decision 35): built only from + − × ÷ and √, which every
   browser computes identically, so every machine makes the same world to the last digit. Needed
   before any galaxy is saved for keeps.
2. **The rim** in place of the spring wall: a pull the same for every weight, so leaving is a check
   on speed, not weight; broad thin places; whatever leaves is gone, and the galaxy's books say what
   it carried off.
3. **Lifetimes that last while fed:** heavier sightings last longer, and heat they take in refills
   them, so a core that holds companions can last forever. (Revised: the weight part now; what
   refills a sighting waits for a talk, see Part 3. Before it, Part 2b fixes how close passes are
   counted.)
4. **Rare negative weight in the game,** with its own on/off setting, settling what 9a parked.

The thresholds (escape speed, thin places, the lifetime curve, the refill, how rare a negative
weight is) are measured first and **come back to you to choose** before Parts 2 to 4 fix them.

**Your answers today (2026-11-25):**
- **The life ring is accepted as a clue.** A heavy sighting's ring empties more slowly, hinting at
  its weight; each sighting keeps its ±15% spread, so it hints rather than measures. A refill climbs
  over about a minute, not in a jump.
- **The rim affects clocks** (real physics: clocks run faster higher up a galaxy's pull), and the
  clock text names the rim as the reason.

**Your answers after Part 0 (2026-11-25):**
- **Thresholds:** escape speed 40 units/s; thin places 3, each 40% shallower and 30° across; the
  lifetime's weight power 0.1; negative weight 4% of Realspace arrivals, heavyweights included.
- **Ships may be sent past the rim** (a refused click would mark where the edge is): the rim is made
  too steep for any engine, so it holds them by physics. That makes it about 10 units thick, not
  the 250 first recommended.
- **The map no longer shows the rim:** not drawn in the game, its distance not sent; ships find it
  by going there, and 10b's rim sounding maps it.
- **Close passes are counted truly** (Part 2b) before lifetimes; Part 3 brings the weight part, and
  what feeds a sighting is talked through after (the lean: what it holds bound to it).
- **One warning when a ship's engines can't hold it** against a pull or a push: the rim, a deep
  well, or the Anchor beside a negative heavyweight.

**Not in 10a:** ships leaving on purpose, the tow, rim sounding and the Mothership (10b); the second
galaxy, the trip, several live galaxies, snapshots and the path ahead (10c).

## Part 0. Measure first (throwaway scripts, nothing kept)

Part 1 doesn't wait on this; Parts 2 to 4 do. Results go in *Progress*, and a short summary comes
to you with a recommendation for each threshold.
- **Speed:** a 2-hour Sector 01 world headless (6.4 s today) and the demo session, as the baseline
  for Part 1's cost.
- **Who would leave** (8 seeds × 2 hours): every sighting's outward speed as it crosses the edge,
  so the leak rate is known for escape speeds of 40, 50, 60 and 70 units/s (a body leaves when
  (γ−1)c² > the rim's depth). Sightings arrive at 0.5–1 units/s, but a fall through the heaviest
  flow reaches about 43.
- **Flings:** a coasting ship (top speed 26) swung past a heavy pair (two rings in orbit) at a
  range of distances: the best exit speed. That says whether any fling can beat each candidate.
- **The shell:** its width (150, 250, 400 units) against energy kept in a bounce, and its peak pull
  against ships' engines (6 to 14 units/s²).
- **Thin places:** the leak rate with 3 lobes at 40% shallower, about 30° wide.
- **Feeding:** the heat sightings take in per hour in Sector 01, and in a built system (a ring of 5
  with three light companions at 100–300 units), with the pace growth per hour (a core fed forever
  heats forever, and a faster pace costs work every tick). From that, candidate curves for weight
  (the power p; at p ≤ 0.1 the hint stays inside the spread within each class) and the refill, and
  how many sightings would reach "forever" with no player's help.
- **Negative weight:** a share giving about one every 30 to 60 minutes; a negative one of each class
  among the rest for its life (how far it drives others, how many runaway pairs, any reaching the
  edge, the energy book). **Rule:** if a negative heavyweight drives a sighting out within its life,
  heavyweights are left out of the draw. An Anchor beside one, and Place set directly on one
  (validate refuses it today): stable or runaway, charge per minute. Measured again after Part 2,
  since the rim changes what happens at the edge.

## Part 1. The sim's own maths functions (rules v38)

- **New `src/sim/math/strict.ts`:** `sin`, `cos`, `atan`, `atan2`, `asin`, `acos`, `exp`, `log`,
  `log2`, `log10`, `cbrt`, `pow`, ported from fdlibm (what Java's StrictMath uses) with its notice
  kept, as its licence asks. Only + − × ÷ √ and bit access through one shared `DataView`
  (little-endian set explicitly; high word signed, low word `>>> 0`). The full `__kernel_rem_pio2`
  for large angles; nothing falls back to `Math`.
- **Replaced across `src/sim/` and `src/shared/format.ts`** (about 75 calls and 49 `**`):
  - `x ** 2` → `x * x`; `2 ** n` → a loop or table; `10 ** places` in `round()` (`vec.ts:48`,
    used everywhere, logs included) → an exact table.
  - `(1+x²) ** -1.5` (`physics.ts:436`) → `1 / (t * Math.sqrt(t))`; `WITNESS_FACTOR ** watchers`
    (`lifecycle.ts:70`, the game's path; `:69` the lab's) → repeated multiplication.
  - `Math.hypot` → `Math.sqrt` of the sum of squares.
  - `pairLevel` (`physics.ts:220-242`, every pair every tick) drops transcendentals: compare `r2³`
    with `(G·M·(dt/share)²)²` instead of `cbrt`, and a doubling loop instead of `log2`.
  - `settle.ts:61` keeps a real `pow` (its exponent runs 0.5–4); `rhythms.ts:22`'s `sin` sits in
    the RK4 step; `rng.ts:37` (`normal()`) uses the new `log` and `cos`.
  - `recipe.ts:41` counts decimals from `String(step)` instead of `log10`.
  - `format.ts:7,14`: `toLocaleString` can differ between engines and its text reaches sim messages
    (`fmtMass` in weighings and fixes) → grouping by hand.
- **A guard test** (`tests/strictMath.test.ts`) walks `src/sim/` and `src/shared/` with the
  TypeScript scanner (not a regex, so comments and strings don't count) and fails on the
  approximated `Math` functions, `**`, `toLocaleString`, `Intl`, `Date` and `Math.random`.
- **Accuracy tests:** each function within 1 ulp of `Math` over many inputs (pow within a few), the
  special values (±0, NaN, ±∞, huge angles), and a fixed table of exact outputs as bit patterns, so
  any later change to the functions shows. The same table could later be checked in other browsers
  (only Node's V8 runs here).
- The client's own drawing maths is untouched; the lab's scatter shifts with `pointInBall`.
- **Rules version** 38 and its golden entry. The world changes only in its last digits.

## Part 2. The rim (rules v39)

Revised after Part 0: a thin rim no engine climbs, ships may be sent past it, and the map no
longer shows where it is.

**The shape** (`src/sim/physics.ts`, in place of `WALL`, `wallPush`, `wallEnergy`):
- Today's edge (3,500) becomes the rim's inner side. Past it, a potential rises across a shell of
  width w: Φ = D(n̂)·S((r − edge)/w), with S a smootherstep (smoothstep's force jumps at both ends,
  which loses energy in the step). The acceleration is −∇Φ, the same for every weight, sign
  included, so a negative weight is held as any is. The true gradient everywhere, so energy is kept;
  beyond the shell Φ stays at D(n̂).
- **The depth comes from the escape speed** (a world setting, kept as a speed, 40 units/s):
  D = c²(γ_esc − 1), worked out from the light speed of the moment (the lab can change it): 911 at
  light speed 100.
- **Width 10 units, so no engine climbs it.** An engine adds its push × the height it climbs, so
  only a short, steep climb beats every engine while keeping the escape speed. Its pull peaks at 171
  units/s² (103 at a thin place's centre) against engines of 6 to 14. Measured: every ship stalls 3
  to 7 units in, at full depth and at a thin place's centre, and the Scout would need 19% more
  energy to climb the thinnest point; at 20 units the Scout gets out there. The cost: whatever
  reaches it turns back in about a second (today's wall takes 6 to 12). Settings, built to change.
- **Thin places:** 3 lobes from the seed, at least 60° apart, each D(n̂) lowered by
  0.4·D·exp(κ(n̂·ĉ − 1)) with κ = 20.3 (30° across at half depth, about 5% of the sky; no `acos`
  needed). A lobe's centre lets out 31.8 units/s: more than any sighting reached in 80 world-hours
  (27.3), less than the best flings (32.5 to 36.4). Hidden; never drawn in the game.
- **Finer steps in the rim:** a body whose step starts or ends past the edge takes the rim's pull at
  1/32 of a tick, as a level of `stepFree`'s own (a close pair's way), chosen from where it is and
  where drifting would take it, so it stays time-symmetric. Ships likewise in `updateUnit`. Few
  bodies are ever there, so it costs little; energy kept through a bounce is checked at every
  weight.
- **Where it plugs in:** `stepFree` (`physics.ts:267`) takes the rim's pull with no weight term, so
  the kick-drift-kick step keeps γmc² + mΦ. `totals.ts:48` adds m·Φ with its sign. Ships feel it in
  `updateUnit` (`world.ts:1375, 1377`), the Anchor in `tractor` (`:1527`), weighing's `walled`
  (`:1597`, "the rim pulled on it too"), `knownPull` (`:1699`: the rim without its thin places, so a
  sounding taken inside the rim reads its pull and says so, and a thin place leaves a leftover,
  which 10b's rim sounding builds on), the lab's pull and paths (`labView.ts:329, 348`),
  `steps.test.ts:21`.
- **Clocks (your answer):** `clockRate` adds the rim's potential, so clocks run faster high in the
  rim (sightings' lives too). The ship view already sends a fast clock; the HUD's `withClock`
  (`hud.ts:153`) says "(high in the rim)" for a ship in it, "(something pushes here)" otherwise.
  The agent help says the same.

**Ships at the rim (your answer):**
- **Moves past the rim are accepted.** The refusals go (`world.ts:538` for a move, `:573` for a
  sounding's point); formation slots and stations are no longer kept inside the edge
  (`formation.ts:61`, `insideEdge` at `world.ts:1284, 1406`, the move preview at `controls.ts:287`);
  the rule that turns an idle ship back inside goes (`:1386`). Physics does all of it.
- **One stall warning:** a ship flat out toward its goal that makes no headway, because the pull
  against it is stronger than its engines, ends its order: "Scout can't go further: the pull here
  is stronger than its engines." An idle ship that can't hold its place says "can't hold its place:
  …". Said once until it holds again; the honest record always. The same check covers a deep well
  and a push (Part 4's Anchor beside a negative heavyweight). It replaces `stopAtEdge`
  (`world.ts:1116`) and the ships' `edge_bounce`.
- **Ships still never leave in 10a,** now by physics: no engine climbs out, and no ship coasts past
  its top speed until 10b's coasting order. One flung out would fall back in, downhill.

**Hidden from the map (your answer):**
- The game's layout stops sending the edge (`host.ts:44`); the lab keeps its own (`lab.ts:626`).
  The boundary is drawn only where the edge is known (the lab), the camera's farthest pull-back no
  longer comes from it (a fixed distance, as far as today's), `getView().edge` and its help go
  (`agentApi.ts:81, 257`), and the edge brightness setting becomes the lab's.
- **A found sighting at the rim:** `edge_bounce` says what is seen without naming the rim: "α turned
  back sharply, as if pulled from outside."
- Player-facing docs and help stop giving the rim's distance (Part 5).

**Leaving:**
- A sighting past the shell, moving outward and unbound from the bodies still inside (its motion
  beats their pull, from `potentialAt`), has left. Bodies out there together are judged together, so
  a bound pair leaves as one. Removed at the end of `moveSightings`, before the tick's body list
  (`world.ts:853`).
- **A new state, not "faded":** `state: 'left'` (`protocol.ts`), a new `anomaly_left` event ("Anomaly
  α has left the galaxy, heading …", for found ones only; the honest record always), and one
  `gone()` helper where code now checks `faded` (29 places in `world.ts`, `visibility.ts:129`, the
  refusal at `world.ts:530` gets "has left the galaxy", about 12 checks in the client,
  `labView.ts:116`). Ships working on it are released (as `fade` and `labRelease` do); its logbook
  entry stays.
- **Nullspace sightings** feel the same rim and leave too, silently. Only sightings leave in 10a.
- **The books:** the Totals readout gains what was carried off (energy and momentum), decision 23.
- **The lab:** shrinking the edge (`labSetEdge`, `world.ts:2418`) never removes bodies already past
  it. The World section gains the escape speed, the width and thin places on or off; Save as keeps
  them. The boundary stays drawn there.
- **Words:** the `edge-1` note, companion lines, `tour.ts`, `selected.ts:86`, `agentApi.ts:81-83`
  and the sweep scripts follow.
- **Rules version** 39.

## Part 2b. Close passes counted truly (rules v40)

Added after Part 0 found it (the measurements' item 6).
- **The fault:** `tides()` (`world.ts:932`) takes a pass in any tick where a pair is closing and its
  straight-line closest approach falls within the tick. On a near-round orbit the pair is barely
  closing, so that holds in about one tick in five: about a hundred "passes" a minute, each taking
  motion away, and a companion spirals into its core within minutes. Real tides put almost no heat
  into a round orbit, since its tide never changes.
- **The fix:** a pass heats by how much the tide changes over it. From where the pair are now (no
  stored state, so a world picked up again finds the same passes), their two-body orbit gives its
  farthest and closest points, and the heat is scaled by (1 − (r_closest/r_farthest)³)²: 1 for a
  fly-by (unbound), nothing for a round orbit, in between for an eccentric one. A pass that heats
  nothing worth noting isn't logged. Flagged as an approximation: measured against Part 0's built
  system and Sector 01 before it is kept, with another form if it misbehaves.
- **Checks:** the built system's companions keep their orbits for an hour; falls through a
  heavyweight still heat as now (`tides.test.ts`); the energy book; heat shares in Sector 01 before
  and after, which also give the numbers for Part 3's talk.
- **Rules version** 40.

## Part 3. Lifetimes that follow weight (rules v41)

Revised after Part 0: the weight part now; what refills a sighting waits for a talk.
- **Weight:** at spawn, after `runtime()` (`world.ts:1264`), `lifeMax` = the lifetime × (|W| /
  W_ref)^p × its spread, with p = 0.1: heavyweights last 1.3 to 1.7 times as long, and within each
  class the weight moves a life less than its ±15% spread, so the ring hints. The size of the weight
  (a fractional power of a negative one is NaN). Into `lifeMax` only, never `rate`, which the client
  reads as "held" when low (`clock.ts:18`).
- **One fading line:** `visibility.ts:136` uses the same threshold as `ageSightings` (`:883`); today
  one reads the lab's and one the game's.
- **Settings, built to change:** p in `SectorLife` and the lab's spawn settings. The two comments
  saying a lifetime tells nothing about what a sighting is (`lifecycle.ts:137, 192`) become wrong,
  and change: the weight now sets part of it, on purpose. A field note on the Sightings page
  ("Heavier lasts longer"), the agent help.
- **The refill waits.** Heat as fuel never feeds a core: a heavyweight takes about a millionth of
  the heat its light companions do, and no refill strength from 1 to 100 made any sighting last for
  good. The lean, to talk through on Part 2b's honest numbers: a sighting refills while it holds
  bodies bound to it, which says step 10's point 5 directly (a heavy core holding companions can
  last forever, a lone one fades, a system that breaks up starts fading again). Heat was only one
  way to it. Then a part of its own, with the refill climbing in over about a minute (your answer).
- **Rules version** 41.

## Part 4. Negative weight in the game (rules v42)

- **Arrivals:** 4% of Realspace's own arrivals are negative (about one every 50 minutes), drawn from
  a fork of its own (`sign/k`), so no other draw shifts and ids and designations are as any (nothing
  gives the sign away). At most one alive. Never in Nullspace (a negative one there would pull our
  bodies, which would break "a pull from nowhere is an unfound sighting"). Heavyweights included:
  none of the 12 measured drove a sighting out within its life.
- **The safeguard:** an on/off setting (with the share and the most alive) in `SectorLife` and the
  lab's spawn settings. Off, nothing negative spawns, and one line in `sector01.ts` turns it off.
- **Weighing with a sign** (`weighStep`, `world.ts:1575-1634`):
  - signed samples (−a·r̂·r²/G);
  - the fall ends on the size of the change in distance (`:1600`);
  - a push weighs by the fall alone and says so ("it pushes: nothing orbits a push");
  - `weighed()` works on sizes (`:1756-1757`).
  - As it stands, a push gives the square root of a negative number, and NaN would spread to every
    body. A test pins this.
- **The Anchor:** Place on a negative weight is allowed. The Anchor's own pull still pulls the
  sighting; the Anchor holds itself against the push with its engines, and Place drains its charge
  by the strain (measured: up to 35% more than on a positive one). An idle Anchor beside a heavy one
  can't hold against the push once the sighting falls to it, and the pair runs away (47 to 60
  units/s in 10 minutes), which is real; Part 2's stall warning says so as it starts. Measured again
  after Part 2, since the rim changes what happens at the edge.
- **Refusals that read the true sign go:** `pushes()` (`world.ts:526`), with the weigh, Place and
  `setAnchor` refusals (`:565, 582, 604`, `drivenOff` `:2460`). `labSetSign` still releases a
  weighing or Place in progress (its samples would be wrong).
- **Tides on a negative weight stay off,** as in 9a, and the docs say so. Its motion energy is
  negative and real physics gives no clear answer, and the energy book stays closed as it is.
- **The sign belongs to the sighting, not the object** (as the layer does). The logbook links
  sightings by object as now: linking by sign would give the sign away before any weighing. Each
  sighting's own weighing shows its sign.
- **The fix's words:** a push from where nothing is seen is now "a body in Nullspace, or a sighting
  of negative weight nobody has found: a ship there finds it if it's in our space" (`unseen.ts:143`,
  `fieldGuide.ts:328, 350`, `companionLines.ts:90`, `protocol.ts:454`). `knownPull` takes weighed
  sightings with their sign.
- **New:** a field note on the Forces page for the first weighing below zero ("A weight below
  zero"), a companion line, the agent help.
- **Rules version** 42.

## Part 5. Docs and records

- `README.md`, `docs/PROTOCOL.md` (the rim, the layout without the edge, the stall warning,
  `anomaly_left`, the state `left`, signed weights, the fix's words), `docs/INSTRUMENTS.md`
  (weighing with a sign, the rim in a weighing and a sounding), `lab/README.md` (the rim, lifetimes,
  negative weight, the new settings), the Ships page (`shipGuide.ts`: the Gravimeter, the Anchor,
  the stall). Player-facing text no longer gives the rim's distance.
- `CLAUDE.md`'s stale facts: the edge "planned as a galaxy's rim" is now the rim; the game has
  negative weight since 10a. Facts only; any rule wording comes to you.
- The brainstorm (choices made while building), the status, and this plan's *Progress*.
- Then your lab session on negative weight (point 16), when you choose. Step 10's playtest comes
  after 10c.

## Reused

- `kickVelocity`/`stepFree` (physics.ts) for the rim's kick; `potentialAt` for clocks and binding;
  `fade`/`labRelease` (world.ts) for releasing work on a sighting that left; `tidalPass`'s
  `out.heat` (world.ts:948) for feeding; the Nullspace spawner's pattern (world.ts `Spawner`,
  `forkRng` streams) for the sign draw; `round()` and the vec helpers; the force lab's Totals;
  `npm run probe` and the scenarios for checks.

## Verification

- `npm run check` at each part (typecheck, all tests, the golden guard), the new golden entry each
  time, and a 2-hour headless run against Part 0's time.
- **Part 1:** the guard test, the accuracy tests, the bit table; the world otherwise behaves the same
  (scenario expectations hold).
- **Part 2:** `edge.test.ts` rewritten for the rim: same pull for every weight, energy kept through a
  bounce, escape exactly at the chosen speed, a thin place lets a slower body out, a bound pair
  leaves together, `anomaly_left` only for found ones, its logbook entry kept, orders released,
  totals carry what left. Ships: a move past the rim is accepted, every kind of ship stalls in it
  at full depth and at a thin place's centre, the stall warning comes once, nothing it sends
  carries the edge (the leak test's style). Updated: `negativeWeight.test.ts:81-117`,
  `steps.test.ts`, `labPair.test.ts:135-157` (a made pair now escapes), `physics.test.ts:150-162`,
  `edge-bounce.json`, `edge-negative.json`, plus a new `rim-escape` scenario. Clocks: a ship high in
  the rim runs fast and the HUD names the rim.
- **Part 2b:** a round orbit takes no heat and keeps its shape; an eccentric one and a fly-by are
  heated; a world picked up again finds the same passes.
- **Part 3:** heavier lasts longer within the spread. `lifecycle.test.ts`,
  `labNullSpawning.test.ts` and `anchor.test.ts` updated.
- **Part 4:** the share and "at most one" hold; the on/off setting stops them; a weighing below zero
  is finite and signed (no NaN anywhere); Place holds a light one; refusals gone; the leak test
  (`nullHidden`'s style): ids, designations and messages carry no sign before a weighing; the fix's
  new words. `negativeWeight.test.ts:196-201`, `unseen.test.ts`, `physics.test.ts` updated.
- **In the browser** (game-test server, `verify-in-browser`): no boundary in the game and one in the
  lab, a ship sent past the rim stalling with its warning, a sighting leaving with its event, a fast
  clock high in the rim, a weighing below zero in the HUD; the lab's new settings. Screenshots as
  proof.

## Commits (each when you say so)

| Part | What |
|---|---|
| Plan | this plan into `design/` (2d76077) |
| 1 | the sim's own maths functions (rules v38, 30cb18d) |
| — | Part 0's measurements and your choices, this plan revised (documents only, f5c503e) |
| 2 | the rim (rules v39, 286a3bf) |
| 2b | close passes counted truly (rules v40, 9cf0387) |
| 3 | lifetimes that follow weight (rules v41, 692d31f) |
| 4 | negative weight in the game (rules v42, a968daf) |
| 5 | docs and records (63edc09) |

## Progress

- **Part 0, done 2026-11-25** in a session of its own (branch commit 0c9e611, on rules v37). The
  whole of it: [GAME_01_GALAXY_PHYSICS_MEASUREMENTS.md](GAME_01_GALAXY_PHYSICS_MEASUREMENTS.md); its
  scripts were throwaway and are not kept. What it found, and what you chose:
  - **Who leaves:** 80 world-hours gave 44 outward crossings of the edge (0.55 an hour), the fastest
    27.3 units/s straight out; none would leave at an escape speed of 40, 50, 60 or 70. **Chosen:
    40.**
  - **Flings:** the best exit past a heavy pair is 36.4 units/s (the heaviest, smallest rings), so no
    fling beats 40; only an aimed one can leave, at a thin place's centre.
  - **Thin places:** 3 lobes, 40% shallower, 30° across leak nothing at 40 (their centres let out
    31.8). **Chosen as recommended.**
  - **The shell:** at 250 units energy is kept to a few millionths a bounce, but ships' engines
    climb it under power at almost every candidate. **Changed:** you chose to let ships be sent past
    the rim, so the rim must hold them by physics. A check here (a smootherstep rim, each ship
    reaching it at top speed and thrusting straight out): at 10 units thick every ship stalls 3 to 7
    units in, at full depth and at a thin place's centre, and the Scout would need 19% more energy
    at the thinnest point (13% at 12 units; at 20 units it gets out there). **Chosen: 10.**
  - **Feeding:** a heavyweight takes about a millionth of the heat its light companions do, and no
    refill from 1 to 100 kept any sighting alive for good. It also found a fault: on a near-round
    orbit about a hundred "passes" a minute are counted, and the companion spirals in. **Chosen:**
    fix the counting first (Part 2b), bring the weight part (power 0.1), then talk through what
    feeds a sighting (the lean: what it holds bound to it).
  - **Negative weight:** 31 Realspace arrivals an hour, so **4%** gives about one every 50 minutes.
    No negative heavyweight drove a sighting out within its life (one runaway pair, with Nullspace's
    copy of the same object, reached the edge 4.5 minutes after it faded), so **heavyweights stay
    in**. An idle Anchor beside one runs away with it; Place holds either sign. **Chosen:** one
    warning when a ship's engines can't hold it (built in Part 2).
  - **Speed:** 2 hours of Sector 01 in 5.46 s on rules v37 (each run in a fresh process), the demo
    session in 113 ms.
- **Part 1, done 2026-11-25 (rules v38, golden `b1158b69`, commit 30cb18d; the plan in 2d76077):** `src/sim/math/strict.ts` holds `sin`,
  `cos`, `atan`, `atan2`, `asin`, `acos`, `exp`, `log` and `cbrt` from fdlibm (the FreeBSD kernels,
  rem_pio2's medium path), with Sun's notice. The reduction of a huge angle is done exactly in
  integers (BigInt) with fdlibm's 1,280 bits of 2/π, in place of `__kernel_rem_pio2`; a test
  recomputes those bits by Machin's formula. `pow` is e^(y·log x) with one Newton step on log x and
  y·log x multiplied exactly; whole powers up to 64 are multiplied. Helpers: `sq`, `powInt`, `hypot`,
  `pow2`, `POW10`.
  - **Not needed after all:** `log2` and `log10`. Every use became exact: `pairLevel` compares r2³
    with (G·M·(dt/share)²)² and counts halvings; a grid's decimals come from exact powers of ten (the
    same answers as before; `String(step)`, as planned, would have changed them for a step like
    0.25); `fmtMass` finds its power of ten by comparison.
  - **`format.ts`:** grouping by hand. The same text as `toLocaleString` over 600,000 values, except
    that it no longer writes "-0".
  - **Against V8's `Math`** (200,000 draws each): `atan`, `atan2`, `asin`, `acos`, `exp`, `log` and
    `cbrt` identical bit for bit; `sin` and `cos` within 1 ulp (about 1 draw in 100 differs by one)
    at every size of angle up to 10^300; `pow` within 5 ulps over the normal range (about |y| ulps
    for a huge power; the settling points use 1.25 to 3).
  - **Speed:** 2 hours of Sector 01 headless in 4.47 s, from 5.16 s (median of 3): faster, since the
    per-pair step choice no longer takes a cube root and a logarithm every pair every tick.
  - **The world:** the demo session's record came out unchanged, but a 2-hour world's exact positions
    part from the old ones by 20 minutes (the same sightings, other last digits), so the bump stands.
  - **Tests:** `tests/strictMath.test.ts` (9): the guard (it walks the syntax tree of `src/sim` and
    `src/shared` for approximated `Math`, `**`, `toLocale…`, `Intl`, `Date` and `performance`,
    ignoring comments and strings), accuracy, special values, a table of 69 exact outputs, the bits
    of 2/π, the helpers, numbers in words. 712 tests in all. **In the browser** (game-test): the game
    and the lab's scatter run on it, numbers grouped as before, no console errors.
- **Part 2, done 2026-11-25 (rules v39, golden `38cd8860`, commit 286a3bf; Part 0's record in
  f5c503e):** the rim in
  `physics.ts` (`RIM`, `rimDepth`, `rimPotential`, `rimAccel`, `rimLevel`, `rimLobes`) in place of
  the wall; `World.rim()` builds it from the edge, the light speed and `rimSettings` (thin places
  from the seed's `rim/lobes` stream).
  - **Checked by script before keeping:** energy kept to about a millionth through a bounce
    (worst a few millionths on the way) at every weight, a negative one on the very same path;
    escape at exactly 40 (39.8 back, 40.2 out) with light speed or without; 31.8 at a thin place's
    centre, as Part 0 had it.
  - **Changed while building:** the rim's pull is stepped at **1/128** of a tick, not 1/32, so the
    energy book stays within the old wall's few millionths mid-bounce (the lab's `conserved`
    checks). A ship pushing into the rim **bounces**, as a ball does on a floor, rather than
    settling at its foot, so the stall is judged over 3 s: no headway, having felt a pull of at
    least 0.9 of its engines (a ship only slower than the one it follows never stalls). An idle
    ship warns after 1 s overpowered and again only after 30 s calm: a heavyweight drifting
    through the idle fleet first gave 13 warnings in 90 s, now 4. One wording for every stall,
    "something drags it … harder than its engines can push", never naming a pull or a push (that
    would give a weight's sign away).
  - **Left out:** "(high in the rim)" in the HUD. A ship can't climb far enough up for its clock to
    run the 1% fast the HUD shows (at the foot it is 0.04%); sightings deep in the rim do run fast.
  - **Leaving:** a sighting that left is `faded` and `left` (so every check of `faded` treats it as
    gone, with no 29-place rename); its state is `left`, its event `anomaly_left`, a refusal says
    "has left the galaxy", the client tests `goneFromSpace()`. What it carried off is on the
    books (`World.carriedOff`, in `totals.ts`). The lab never removes what is past the shell when
    a world is made or its edge moved (`startedOutside`).
  - **Ships:** moves and sounding points past the rim accepted; no clamps to the edge (formation,
    stations, the move preview); `fly()` steps a ship 128 times a tick while its step touches the
    rim; new event `cant_hold` for a stall and for an idle ship overpowered; `stopAtEdge` gone.
  - **Hidden:** the layout has no edge in the game; the boundary is drawn only where the edge is
    known (the lab); `edge_bounce` says "turned back sharply, as if pulled from outside"; the field
    note `edge-1` is "Turned back far out"; companion lines for turning back, leaving and a
    stall. A sounding taken inside the rim carries `rim: true` and the logbook says so.
  - **The lab:** Laws gains Escape speed, Rim thickness and Thin places (edit `rim`); Save as
    writes `rim` only when it differs from the game's. Scenarios: `edge-bounce` and
    `edge-negative` rewritten for the rim (thin places off), a new `rim-escape` with a new
    expectation, `leaves`.
  - **In the game, measured:** 8 seeds × 2 hours, no sighting left, 0 to 3 reached the rim per
    world; one seed had 4 hold warnings (a heavyweight through the idle fleet). 2 hours of Sector
    01 in 5.53 s against 5.28 s on v38, timed the same way: about 5% for the rim.
  - **Tests:** `edge.test.ts` rewritten (24); `negativeWeight`, `labPair` (a made pair now
    leaves), `steps`, `physics`, `sense`, `labLight` updated. 727 tests in all. **In the browser**
    (game-test): `getView().edge` null in the game; a scout sent past the rim stalled with its
    warning and its order ended; the lab shows the rim's settings and `rim-escape` plays as
    expected; no console or server errors. The pane was hidden, so no screenshot, and the
    boundary's absence was not seen.
  - **Docs** (README, PROTOCOL, INSTRUMENTS, lab README, Ships page) wait for Part 5, as planned.
- **Part 2b, done 2026-11-25 (rules v40, golden `b298419c`, commit 9cf0387):** `closePass` in
  `physics.ts` decides both when a pass counts and how much it heats; `tides()` calls it, and
  `tidalPass` takes the share.
  - **Changed while building:** the heat factor alone (as planned) wasn't enough. On the built
    system's round orbits the inner companion still fell from 100 to 10 units: the straight-line
    test still took dozens of ticks an orbit once the orbit was a little eccentric. So the timing
    changed too: on a bound orbit that stays outside both bodies, a pass counts only as Kepler's
    equation puts its nearest point inside the tick, once an orbit. Fly-bys and falls through a
    body keep the straight-line test (inside a ball the pull isn't Kepler's). Below a share of
    0.001 (an orbit rounder than about 0.5%) nothing is taken.
  - **The built system, one hour** (Part 0's ring of 5 with three companions; before → after):
    - round orbits: passes 3,627 to 130 for the core and 4,361 to 400 for the inner companion,
      whose heat share an hour fell from 3.8 to 0.48 and pace growth from ×6.5 to ×1.27, and
      which now stays at 73 to 103 units (it fell to 2 before; its neighbours nudge it). The
      energy book drifts 7 millionths, from 1.8 thousandths.
    - eccentric orbits (nearest point a third of the farthest): the companions still heat
      strongly and fall in. That is real: the inner one's nearest point is inside the core, and
      the middle one's skims it.
    - the core's heat share stays a few millionths an hour or less, so heat still can't feed a
      core: Part 3's talk starts from that.
  - **Sector 01, 8 seeds × 2 hours** (before → after): about the same number of passes (50 to 56
    an hour; the worlds part ways), the same 214 of 501 sightings heated, the 90th percentile of
    heat share 0.48 to 0.28, pace growth at the 90th percentile ×1.24 to ×1.13, the largest
    unchanged (×9.8: light sightings captured falling through heavyweights, which is real). No
    cost in speed.
  - **Tests:** 5 new in `tides.test.ts`: a fly-by gives all of a shock at its closest; a round
    orbit gives none, even barely closing; an eccentric one counts only at its nearest point, with
    its share; in a world, a round orbit takes no heat for 10 minutes and stays within 1%; an
    eccentric one is heated once at each nearest point. The tidal-capture test and every scenario
    pass unchanged. 732 tests in all. Not checked in the browser: nothing it shows changed.
- **Part 3, done 2026-11-25 (rules v41, golden `e4145535`, commit 692d31f):** `lifeByWeight`
  and `LIFE_WEIGHT_REF` (100) in `lifecycle.ts`; the spawner stretches each sighting's drawn
  lifetime by (|weight| ÷ 100)^0.1 into `lifeMax` (never `rate`); `SectorLife.lifeWeight` (the
  game's 0.1, Nullspace's spawner too) and the lab's spawn setting "weight's share" (Life group,
  saved with the settings; settings saved before read as 0).
  - **One fading line:** `World.fadingBelow` (the lab's or the game's) for the warning and the
    view. Found while testing: the view compared the rounded share left, so at 0.4998 it showed
    no fading though the warning had come; it now uses the warning's own unrounded test.
  - **Sector 01, 8 seeds × 2 hours** (before → after): heavy flows' lives 1.18 to 1.89 times the
    8 minutes (mean 1.58; median life unwatched 476 s → 748 s); light shapes 0.74 to 1.23 (mean
    0.95: a light shape weighs under 100 on average, so it lasts about 5% less, as Part 0 had it).
    Arrivals 31.3 → 29.5 an hour, alive on average 4.0 → 4.2 (longer lives fill the five places).
  - **Words:** the field note "Heavier lasts longer" (Sightings page, after "Nothing waits", once
    two weighings ten times apart are in), the agent help, the two `lifecycle.ts` comments.
  - **Tests:** 3 new in `lifecycle.test.ts` (the rule; every Sector 01 sighting's life is its draw
    stretched by its weight; one fading line under the lab's 0.5); `labSpawnSettings` (lifetime set
    with no weight's share) and `labNullSpawning` (runs longer: heavy ones last longer) adjusted.
    735 tests in all. **In the browser** (game-test, lab): the spawn panel's "weight's share" shows
    0.1; no console errors.
  - **The refill** waits for our talk, as planned.
- **Part 4, done 2026-11-25 (rules v42, golden `a7213c72`, commit a968daf):** negative weight in
  the game.
  - **Arrivals:** `SectorLife.negative` (`{ on, share, most }`, the type `NegativeSpawn` in
    `shared/lab.ts`); Sector 01's is `{ on: true, share: 0.04, most: 1 }`, and `on: false` is the
    safeguard. `World.arrivesNegative` draws from `sign/k` on the spawner's own seed, Realspace only,
    and counts the alive ones (a lab world only its spawner's own). The lab's spawn panel has a
    "Negative weight" group (on, share, most alive, Draw at random); settings saved before read as
    none, and Nullspace's life never carries it.
  - **Weighing with a sign:** signed samples; the fall ends on the size of the change; a fall outward
    is a push, weighed by its fall alone, graded weak with the reason "it pushes, and nothing orbits a
    push…"; sizes for the spread and sigma. **Changed while building:** the whole fall's ½·a·t², taken
    a tick at a time, came out 9% over for a push (a pull's comes out 1.5% over, as it always has), so
    a push takes the middle of its per-tick samples: within 1% alone (−13,098 for −13,027; −55.5 for
    −56.5). The pull's fall-only bias is left as it was.
  - **Refusals gone:** weigh, Place and `setAnchor` on a negative weight; `drivenOff` removed.
    `labSetSign` still releases a weighing or Place in progress.
  - **Words:** the fix ("a body in Nullspace, or a sighting of negative weight nobody has found"), the
    field notes `nullspace-1` and `push-1`, `life-1` by sizes, a new note `weigh-2` "A weight below
    zero" (Forces page), the companion's weighing line, a new once-only line `belowZero` and
    `nullspaceFound`, the HUD's mass row ("by its fall · it pushes"), the agent help, the
    `protocol.ts` comment, `AnomalyDef.negative`'s comment.
  - **Measured again with the rim** (8 seeds × 2 hours, Sector 01, against the same seeds with none):
    17 negative arrivals (1.06 an hour, 3 heavy: −7,538 to −18,183), never more than one alive, no
    sighting left the galaxy either way, the fastest sighting the same (39.3 u/s, a fall through a
    heavyweight), the strongest push a negative one gave another sighting 0.084 u/s², every number
    finite. 2 hours headless in 5.8 to 7.1 s, as before.
  - **The Anchor beside one, with the rim** (2,500 out, 30 minutes): idle beside a heavy one (−13,027),
    the warning comes at 24 s and the pair runs outward until the rim holds the Anchor (about 16 u/s,
    2 minutes); the sighting runs on, is turned back, and crosses the galaxy at 15 u/s, turned back by
    the rim every 7 to 8 minutes until it fades. Idle beside a light one (−57), the Anchor holds still
    and the sighting swings through it. Place holds either one at 0.02 u/s while the charge lasts
    (about 11 minutes heavy, 20 light); let go, the sighting starts falling toward the idle Anchor, so
    a runaway can follow later.
  - **Tests:** `negativeWeight.test.ts`: the two refusal tests become "weighs below zero" (heavy and
    light, within 3%, the reason, the event, notes `weigh-1` and `weigh-2`) and "an Anchor may hold its
    place" (from the start, or switched to from its clock or a follow); new: the game's setting and
    the off switch, the draw apart (the same objects, ids and sizes as the sightings' own stream, most
    one alive, each negative one's own draw under the share, none in Nullspace), and the leak test (id,
    designation and view keys as with none; nothing sent says "negative", "below zero" or "it pushes"
    until the weighing). `unseen.test.ts` (the fix's words), `lifecycle.test.ts` (sizes),
    `labNullSpawning.test.ts` (no negative in Nullspace's life). 738 tests in all.
  - **In the browser** (game-test, lab sandbox): a ring of 5 made negative and weighed: the HUD's mass
    row reads "≈ -4,320 ± 1,730 · by its fall · it pushes", weak, with both reasons (it pushes; other
    masses at 85%); the notes "A weight" and "A weight below zero" came; the spawn panel's Negative
    weight group shows on, 0.04, 1, and its summary "4% negative"; no console errors.
- **Part 5, done 2026-11-27 (no rules change, commit 63edc09):** the docs and records.
  - **Docs:** `README.md` (lifetimes, the rim and stalls, negative weight, the Gravimeter's push and
    the fix's words, the lab's rim settings); `docs/PROTOCOL.md` (lifetimes by weight, state `left`
    and `anomaly_left`, signed weighings, the rim in place of the edge and never sent, stalls and
    `cant_hold`, the fix's words, the lab's `lifeWeight`, `negative`, `edge` and `rim`);
    `docs/INSTRUMENTS.md` (weighing below zero and signed ranging, the rim in a weighing and a
    sounding, when a close pass counts and new numbers, no tides on a negative weight, how long a
    sighting lasts, the field-guide pages); `lab/README.md` (the rim in place of *The edge*, the
    Laws' rim settings, Spawning's weight's share and Negative weight group, Totals, the pair at the
    rim, negative weight in the game, the Anchor's runaway with the rim, `edge-bounce`,
    `edge-negative` and the new `rim-escape`, `leaves`, `rim` and the spawn fields in a scenario);
    the Ships page (the rim for every ship, the Anchor beside a negative weight, the Gravimeter's
    push and the fix's words). No player-facing text gives the rim's distance.
  - **Fixed in passing:** the lab's Totals tooltip still named "the edge's wall".
  - **`CLAUDE.md`, facts only:** the game has rare negative weight since 10a; the map's edge is now
    the galaxy's rim; `physics.ts` holds the rim; the sim's maths comes from `math/strict.ts`,
    guarded by a test.
  - **The brainstorm:** *Chosen while building 10a* (five points) under the step 10 section, 10a
    marked built in the build order, and a tabled line (a pull weighed by its fall alone reads about
    1.5% heavy).
  - **Moved** into `design/done/` with its measurements.
