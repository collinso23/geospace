# Build order step 10a: the physics for two galaxies (rules v38 to v41)

> **Status (2026-11-25): approved, being built.** Approved by the operator the day it was drafted.
> This file is the only copy (its draft under `~/.claude/plans/` is retired) and takes the progress
> notes (*Progress*, at the end).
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
   them, so a core that holds companions can last forever.
4. **Rare negative weight in the game,** with its own on/off setting, settling what 9a parked.

The thresholds (escape speed, thin places, the lifetime curve, the refill, how rare a negative
weight is) are measured first and **come back to you to choose** before Parts 2 to 4 fix them.

**Your answers today (2026-11-25):**
- **The life ring is accepted as a clue.** A heavy sighting's ring empties more slowly, hinting at
  its weight; each sighting keeps its ±15% spread, so it hints rather than measures. A refill climbs
  over about a minute, not in a jump.
- **The rim affects clocks** (real physics: clocks run faster higher up a galaxy's pull), and the
  clock text names the rim as the reason.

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

**The shape** (`src/sim/physics.ts`, in place of `WALL`, `wallPush`, `wallEnergy`):
- Today's edge (3,500) becomes the rim's inner side. Past it, a potential rises across a shell of
  width w: Φ = D(n̂)·S((r − edge)/w), with S a smootherstep (smoothstep's force jumps at both ends,
  which loses energy in the step). The acceleration is −∇Φ, the same for every weight, sign
  included, so a negative weight is held as any is. The true gradient everywhere, so energy is kept;
  beyond the shell Φ stays at D(n̂).
- **The depth comes from the escape speed** you choose (a world setting, kept as a speed):
  D = c²(γ_esc − 1), worked out from the light speed of the moment (the lab can change it).
- **Thin places:** 3 broad lobes from the seed (directions and depths), each D(n̂) lowered by
  a·exp(κ(n̂·ĉ − 1)) (no `acos` needed), worked out only past the edge. Hidden; never drawn in the
  game.
- **Where it plugs in:** `stepFree` (`physics.ts:285`) takes `rimAccel(pos)` with no weight term, so
  the kick-drift-kick step keeps γmc² + mΦ. `totals.ts:48` adds m·Φ with its sign. Ships feel it in
  `updateUnit` (`world.ts:1374, 1376`), the Anchor in `tractor` (`:1528`), weighing's `walled`
  (`:1597`, "the rim pulled on it too"), `knownPull` (`:1699`: it takes away the rim as everyone knows
  it, without the thin places, so a sounding at a thin place reads a leftover, which 10b's rim
  sounding builds on), the lab's pull and paths (`labView.ts:329, 348`), `steps.test.ts:21`.
- **Clocks (your answer):** `clockRate` adds the rim's potential, so clocks run faster high in the
  rim (sightings' lives too). The ship view already sends a fast clock; the HUD's `withClock`
  (`hud.ts:153`) says "(high in the rim)" for a ship past the edge, "(something pushes here)"
  otherwise. The agent help says the same.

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
- **Ships never leave in 10a:** a move past the edge stays refused, an idle ship steers back, and one
  flung past the shell turns and comes back. Leaving on purpose comes with 10b and 10c.
- **The books:** the Totals readout gains what was carried off (energy and momentum), decision 23.
- **The lab:** shrinking the edge (`labSetEdge`, `world.ts:2418`) never removes bodies already past
  it. The World section gains the escape speed and thin places on or off; Save as keeps them.
- **Words:** `edge_bounce` (`world.ts:985`) says it reached the rim, and that it turns back only once
  its outward speed changes sign. The `edge-1` note, companion lines, `tour.ts`, `selected.ts:86`,
  `agentApi.ts:81-83` and the sweep scripts follow.
- **Rules version** 39.

## Part 3. Lifetimes that last while fed (rules v40)

- **Weight:** at spawn, after `runtime()` (`world.ts:1264`), `lifeMax` = the lifetime × (|W| /
  W_ref)^p × its spread. The size of the weight (a fractional power of a negative one is NaN). Into
  `lifeMax` only, never `rate`, which the client reads as "held" when low (`clock.ts:18`).
- **Heat:** in `tides()` (`world.ts:948`), the heat a pass gives (its share of the internal energy
  E, taken before the pace changes) adds κ × that share × `lifeMax`, never past `lifeMax`, and
  climbs in over about a minute. Rising back above the fading line resets `fadingWarned`; a "no
  longer fading: heat from close passes keeps it going" event fires only when a ship sees it.
- **One fading line:** `visibility.ts:136` uses the same threshold as `ageSightings` (`:883`); today
  one reads the lab's and one the game's.
- **Settings, built to change:** p, κ and the refill time in `SectorLife` and the lab's spawn
  settings. The two comments saying a lifetime tells nothing about what a sighting is
  (`lifecycle.ts:137, 192`) become wrong, and change: the weight now sets part of it, on purpose.
  A field note on the Sightings page ("Fed by heat"), a companion line, the agent help.
- **Rules version** 40.

## Part 4. Negative weight in the game (rules v41)

- **Arrivals:** a small share of Realspace's own arrivals is negative, drawn from a fork of its own
  (`sign/k`), so no other draw shifts and ids and designations are as any (nothing gives the sign
  away). At most one alive. Never in Nullspace (a negative one there would pull our bodies, which
  would break "a pull from nowhere is an unfound sighting"). Heavyweights left out if Part 0's rule
  says so.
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
  by the strain. Beside a heavy one it slides off and the pair runs away, which is real. Part 0's
  second measurement decides whether that needs a warning.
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
- **Rules version** 41.

## Part 5. Docs and records

- `README.md`, `docs/PROTOCOL.md` (the rim, `anomaly_left`, the state `left`, signed weights, the
  fix's words), `docs/INSTRUMENTS.md` (weighing with a sign, the rim in a weighing and a sounding),
  `lab/README.md` (the rim, lifetimes, negative weight, the new settings), the Ships page
  (`shipGuide.ts`: the Gravimeter and the Anchor).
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
  totals carry what left. Updated: `negativeWeight.test.ts:81-117`, `steps.test.ts`,
  `labPair.test.ts:135-157` (a made pair now escapes), `physics.test.ts:150-162`, `edge-bounce.json`,
  `edge-negative.json`, plus a new `rim-escape` scenario. Clocks: a ship high in the rim runs fast
  and the HUD names the rim.
- **Part 3:** heavier lasts longer within the spread; a fed core stays alive while heated and fades
  once alone; refills climb, never past full; the event only when seen. `lifecycle.test.ts`,
  `labNullSpawning.test.ts` and `anchor.test.ts` updated.
- **Part 4:** the share and "at most one" hold; the on/off setting stops them; a weighing below zero
  is finite and signed (no NaN anywhere); Place holds a light one; refusals gone; the leak test
  (`nullHidden`'s style): ids, designations and messages carry no sign before a weighing; the fix's
  new words. `negativeWeight.test.ts:196-201`, `unseen.test.ts`, `physics.test.ts` updated.
- **In the browser** (game-test server, `verify-in-browser`): the rim drawn as before at the edge, a
  sighting leaving with its event, a fast clock high in the rim, a ring refilling, a weighing below
  zero in the HUD; the lab's new settings. Screenshots as proof.

## Commits (each when you say so)

| Part | What |
|---|---|
| Plan | this plan into `design/` |
| 1 | the sim's own maths functions (rules v38) |
| — | Part 0's measurements and your thresholds, in *Progress* (documents only) |
| 2 | the rim (rules v39) |
| 3 | lifetimes that last while fed (rules v40) |
| 4 | negative weight in the game (rules v41) |
| 5 | docs and records |

## Progress

- **Part 0:** proposed on 2026-11-25 as a session of its own (a clean worktree, measurements only),
  since it needs nothing from Part 1. Started the same day; its results come here.
- **Part 1, done 2026-11-25 (rules v38, golden `b1158b69`):** `src/sim/math/strict.ts` holds `sin`,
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
