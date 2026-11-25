# Step 10a Part 0: measurements (2026-11-25)

> Part 0 of [the galaxy physics plan](GAME_01_GALAXY_PHYSICS_PLAN.md), measured in a session of its
> own (branch commit 0c9e611) and copied here unchanged below this note. **What the operator chose
> from it** is in the plan's *Progress*: the recommendations below were taken, except the shell's
> width (250), which became about 10 so that no engine can climb the rim (*Progress* has that
> check), and the refill, which waits for the tides fix.

Throwaway scripts only; nothing under `src/`, `tests/`, `lab/` or `design/` changed. Measured on
master at 831ece4 (rules v37, the spring wall, edge 3,500, light speed 100), headless, in Node.
"Sector 01" means `new World({ ...SECTOR_01, seed })` with its normal spawning (Realspace and
Nullspace). The 8 seeds are `geometrica-p2` (the game's own) and `part0-b` … `part0-h`; items 2
and 6 add 32 more (`extra-1` … `extra-32`) where 8 gave too few events.

## Recommendations

| Threshold | Recommended | Why, in a line |
|---|---|---|
| Escape speed | **40 u/s** | Nothing a sighting does at the edge comes near it (fastest 27.3 u/s in 80 world-hours) and no fling reaches it (best 36.4), yet the best flings, aimed straight out at a thin place's centre, can leave there and nowhere else. 50 if flings should never cross. |
| Shell width | **250 units** | Energy kept to a few millionths a bounce at every speed; a bounce takes 8 to 15 s for every weight. No width keeps ships in by physics (their engines climb it), so "ships stay in" stays a rule. |
| Thin places | **3 lobes, 40% shallower, 30° across at half depth (κ ≈ 20)** | At escape speed 40 a lobe's centre lets out 31.8 u/s: above every sighting measured, below the best flings. About 5% of the sky. |
| Lifetime power p | **0.1** | Heavyweights last 1.3 to 1.7 × as long; inside each class the weight moves a life less than its ±15% spread. |
| Refill κ | **10, but rework the fuel first** | At p 0.1 it gives a fifth of arrivals at least a tenth of a life back, mostly light ones. No κ from 1 to 100 makes any sighting last for good, and the heat goes to the wrong ones: light sightings falling through heavyweights, not cores holding light companions (see item 6). |
| Negative share | **4% of Realspace arrivals** | Arrivals run 31 an hour, so about 1.2 an hour: one every 50 minutes or so with at most one alive. |
| Heavyweights | **In** | None of 12 negative heavyweights drove any sighting to the edge within its life (the plan's test). One made a runaway pair that reached the edge 4.5 minutes after it faded, at 14 u/s. |

Three findings that change the plan, each explained under its item:
1. **Ships can motor out of any candidate rim** except the deepest (item 4). The rim checks speed only
   for what coasts; keeping ships in is the order refusal 10a already keeps.
2. **The feeding rule as written never feeds a core** (item 6). A heavyweight takes about a millionth
   of the heat its light companions do, and companions in a near-circular orbit get heat from a
   pass-counting artefact: about a hundred "passes" a minute, so they spiral in within minutes.
3. **An idle Anchor beside a negative heavyweight runs away with it** (item 7): 47 to 60 u/s after
   10 minutes in open space. The warning the plan foresaw is needed.

## 1. Speed baseline

| Run | Times (ms) | Median |
|---|---|---|
| 2-hour Sector 01 world, 72,000 `step()`s, each in a fresh process | 5,467 · 5,444 · 5,459 | **5.46 s** (6.4 s before) |
| The same, three in one process | 11,574 (cold) · 5,197 · 4,752 | 5.20 s |
| Demo session, `runSession` in-process (as `npm run headless` prints it) | 113 · 117 · 113 | **113 ms** |
| `npm run headless -- scripts/demo-session.json`, whole process | 916 · 895 · 893 | 895 ms |

Log hashes: the 2-hour world `5e045936`, the demo session `cc1f2d2e` (2,600 ticks).

## 2. Who would leave

40 worlds × 2 hours = 80 world-hours: **44 outward crossings of r = 3,500 (0.55 an hour)**, 28 by
Realspace sightings and 16 by Nullspace's, 8 of them heavyweights.

| Speed at the crossing | Min | Quarter | Median | Three quarters | 90% | Max |
|---|---|---|---|---|---|---|
| Outward (radial), u/s | 6.0 | 8.1 | 10.5 | 15.3 | 17.9 | **27.3** |
| Full, u/s | 6.1 | | 10.9 | | 18.5 | **27.6** (γ 1.0405) |

Radial speeds: 5–10: 21 · 10–15: 12 · 15–20: 8 · 20–25: 1 · 25–30: 2 · above 30: 0.

The 8 named seeds:

| Seed | Crossings | Fastest radial | Fastest full | Fastest anywhere (inside a fall) |
|---|---|---|---|---|
| geometrica-p2 | 1 | 11.1 | 11.1 | 36.7 |
| part0-b | 0 | – | – | 35.6 |
| part0-c | 1 | 7.5 | 7.7 | 32.1 |
| part0-d | 2 | 12.0 | 12.3 | 31.4 |
| part0-e | 3 | 26.4 | 26.8 | 32.4 |
| part0-f | 2 | 8.9 | 9.1 | 30.1 |
| part0-g | 2 | 14.1 | 14.7 | 32.7 |
| part0-h | 1 | 12.4 | 12.4 | 35.3 |

Fastest any sighting moved anywhere, over the 40 worlds: median 32.7, most **44.9** u/s (a fall through
a heavyweight, deep in its well: bound to it, not leaving).

| Escape speed | Depth D = c²(γ−1) | Escapes, (γ−1)c² > D | Escapes, radial speed only | Fastest crossing's energy |
|---|---|---|---|---|
| 40 | 911 | **0 an hour** | 0 | 44% of D |
| 50 | 1,547 | 0 | 0 | 26% |
| 60 | 2,500 | 0 | 0 | 16% |
| 70 | 4,003 | 0 | 0 | 10% |

The full-speed test is generous: in a shell this thin, far out, only the outward speed climbs it
(item 4: at 45° a body needs 63 u/s to clear a rim of 50).

## 3. Flings

Two balls of weight 18,000 and radius 34 in a circular orbit; a coasting body (weight 1.2, radius 4)
starts 1,500 away at 26 u/s. Stepped by `stepFree` (close passes refined), c = 100. Searched: 201
impact parameters (−400 to 400, every 2 units within 150), 36 phases, and the approach tilted 0°,
30°, 60° and 90° from the pair's plane: 28,368 runs per separation. Exit speed = the speed at
infinity from the energy once it is 1,500 away again.

| Separation | Each ball's orbit speed | Best exit | At 90° tilt | Median | Runs over 30 / 35 / 40 |
|---|---|---|---|---|---|
| 70 | 11.3 | **34.7** | 30.3 | 25.2 | 1,522 / 0 / 0 |
| 100 | 9.5 | 34.0 | 31.2 | 25.2 | 1,520 / 0 / 0 |
| 150 | 7.7 | 33.8 | 30.4 | 25.2 | 946 / 0 / 0 |
| 200 | 6.7 | 33.2 | 30.0 | 25.2 | 464 / 0 / 0 |
| 300 | 5.5 | 32.5 | 28.6 | 25.1 | 174 / 0 / 0 |
| 80, heaviest and smallest (20,134, radius 28.8) | 11.2 | 36.1 | 32.8 | 25.1 | 2,730 / 82 / 0 |
| 100, heaviest and smallest | 10.0 | **36.4** | 32.9 | 25.1 | 2,416 / 48 / 0 |

**No fling beats 40, so none beats 50, 60 or 70.** The best pass grazes one ball (closest 25 to 33
from its centre) in the pair's plane, peaking at 46 to 52 u/s. The balls are wide and soft inside,
which caps the turn and so the gain (about +8 to +10 u/s). In today's game a ship can't coast past
its top speed at all (an idle ship brakes, a moving one steers back to its top speed), so a fling
needs a coasting order in 10b.

## 4. The shell

The candidate rim in the script only: Φ = D·S((r − 3,500)/w), S the smootherstep, acceleration
−∇Φ with no weight term, stepped kick-drift-kick at 0.1 s with momentum kicks (as `stepFree` steps a
body in open space). A body crosses the edge outward at 5, 20 and 40 u/s, straight out and at 45°.
"Kept": energy (γ−1)c² + Φ after the bounce against before; "worst" is the largest gap mid-bounce.

| Escape speed | Width | Peak pull (1.875·D/w) | Felt at 40 u/s | Energy kept (worst of 6) | Worst mid-bounce | Depth at 40 u/s | Seconds past the edge |
|---|---|---|---|---|---|---|---|
| 50 | 150 | 19.3 | 19.3 | 1.2 × 10⁻⁵ | 5.2 × 10⁻⁴ | 82 | 6.0–9.2 |
| 50 | **250** | 11.6 | 11.6 | **2.3 × 10⁻⁶** | 1.9 × 10⁻⁴ | 137 | 10.0–15.4 |
| 50 | 400 | 7.3 | 7.3 | 8.0 × 10⁻⁷ | 7.3 × 10⁻⁵ | 219 | 16.0–24.6 |
| 60 | 150 | 31.3 | 29.9 | 1.9 × 10⁻⁵ | 7.9 × 10⁻⁴ | 64 | 4.7–7.8 |
| 60 | **250** | 18.8 | 18.0 | **4.7 × 10⁻⁶** | 2.9 × 10⁻⁴ | 107 | 7.8–13.0 |
| 60 | 400 | 11.7 | 11.2 | 1.3 × 10⁻⁶ | 1.1 × 10⁻⁴ | 171 | 12.6–20.8 |
| Today's spring wall (weight 30 / 100 / 18,000) | | | 23.4 / 12.8 / 0.95 | 3.2 × 10⁻⁵ | | 83 / 147 / 1,914 | 6–12, and 142 for 18,000 |

Peak pull for every candidate (u/s²), against ships' engines 6 (Witness Frame), 7 (Anchor, Tender),
9 (Flow Probe), 10 (Gravimeter) and 14 (Parallax Scout):

| Escape speed | D | w 150 | w 250 | w 400 |
|---|---|---|---|---|
| 40 | 911 | 11.4 | 6.8 | 4.3 |
| 50 | 1,547 | 19.3 | 11.6 | 7.3 |
| 60 | 2,500 | 31.3 | 18.8 | 11.7 |
| 70 | 4,003 | 50.0 | 30.0 | 18.8 |

- **Escape is exact:** straight out, 49.8 u/s comes back and 50.2 leaves a rim of 50 (and 59.8 / 60.2
  for 60), at widths 150 and 400.
- **Only the outward speed counts:** at width 250 the least speed that leaves at 45° from straight
  out is 63.1 (rim 50) and 73.8 (rim 60); at 80° it is 91.0 and 95.8. A thin shell far out keeps a
  body's sideways motion sideways.
- **Ships can climb out under power.** A ship reaching the edge at its top speed and thrusting
  outward the whole way gets past the shell in most candidates, since its engines add their
  acceleration × the width to its energy:

  | Escape speed | w 150 | w 250 | w 400 |
  |---|---|---|---|
  | 40 | Scout, Flow Probe, Gravimeter | every ship | every ship |
  | 50 | Scout | Scout, Flow Probe, Gravimeter | all but the Witness Frame |
  | 60 | none | Scout | Scout, Gravimeter |
  | 70 | none | none | none |

  At a thin place's centre (0.6 D) more get out (at 60 / 250: Scout, Flow Probe, Gravimeter; at
  70 / 250: the Scout). So the rim is a check on speed only for what coasts, and "ships never leave in
  10a" has to stay a rule (moves past the edge refused, an idle ship steers back), as the plan has it.

## 5. Thin places

Three lobes, each lowering the depth by 0.4·D·exp(κ(n̂·ĉ − 1)), placed at random; leak counts are the
mean over 500 placements against the 44 crossings of item 2 (80 world-hours).

| Lobe width | κ | Sky lowered by at least 20% | Lobe-centre escape speed at 40 / 50 / 60 / 70 | Escapes an hour at 40 / 50 / 60 / 70 |
|---|---|---|---|---|
| **30° across at half depth** | **20.3** | **5%** | 31.8 / 40.3 / 49.4 / 59.1 | **0 / 0 / 0 / 0** |
| 30° from centre to half depth (broad) | 5.2 | 26% | 31.8 / 40.3 / 49.4 / 59.1 | 0.0003 / 0.0001 / 0 / 0 |

The radial and full-speed tests give the same counts. At 40, a lobe's centre lets out 31.8 u/s: the
fastest sighting crossing measured was 27.3, the best flings 32.5 to 36.4. Broad lobes would leak one
sighting in about 3,000 hours.

## 6. Feeding

### In Sector 01 (tidal heat as a share of each body's own energy E)

| | 8 seeds | 40 seeds |
|---|---|---|
| Tidal passes an hour, per world | 49.9 | 50.8 |
| Sightings heated at all | 223 of 592 | 933 of 2,952 |
| Heat share over a whole life: median / 90% / max | 0 / 0.074 / 14.0 | 0 / 0.016 / 14.8 |
| Heavyweights, share per hour of life: median / max | ~0 / 0.53 | 0 / 0.67 |
| Light ones, share per hour of life: max | 101 | 101 |

The big shares are light sightings falling to and fro through a heavyweight (tidal capture): their own
motion runs 4× faster within minutes. Heavyweights are heated only by other heavyweights' close passes.

### A built system, one hour

A ring of 5 (F 8.7, radius 37.4: weight **19,133**) at rest, with a 5-cell (50), a torus (93) and a
loop (171.5) set at 100, 200 and 300 in three tilted planes.

| Body | Orbits | Passes counted | Heat share an hour | Pace growth an hour | Distance from the core (min–max) |
|---|---|---|---|---|---|
| Core | circular | 3,627 | **2.2 × 10⁻⁶** | **× 1.0000011** | – |
| 5-cell at 100 | circular | 4,361 | 3.77 | × 6.5 | 2–100: fell in |
| Torus at 200 | circular | 4,648 | 3.68 | × 6.2 | 1–200: fell in |
| Loop at 300 | circular | 2,296 | 0.019 | × 1.0096 | 294–308 |
| Core | eccentric (pericentre a third) | 748 | 4.7 × 10⁻⁶ | × 1.0000023 | – |
| 5-cell / torus / loop | eccentric | 9,355 / 7,320 / 6,749 | 3.9 / 3.9 / 3.0 | × 5.7 / 6.6 / 4.5 | all fell in |

Energy book over the hour: drift 0.18% (circular) and 0.24% (eccentric) of the energy changing hands.

**Why the companions fall in:** the 5-cell alone at 100 in a circular orbit (period 46 s, so one
closest approach a minute or so) has **115 passes counted in its first minute**, 300 in its second, and
is at 26 from the core after two minutes. `tides()` counts a pass whenever the distance has a local
minimum within the tick, and a near-circular orbit's distance wobbles, so each wobble is taken as a
fly-by (Spitzer's shock, damped by the slow-pass factor to about 8% at that distance). Each takes motion
away, the orbit becomes eccentric, and it spirals in. The loop at 300 gets about 130 passes a minute,
rising. Real physics puts almost no heat into a circular orbit, since its tide doesn't change.

**Why the core gets nothing:** a pass heats each body by the other's weight squared, so the core's
share is smaller than a light companion's by the weight ratio squared and more: measured, 6 × 10⁻⁷ of
it. To last forever the core needs κ × share × lifeMax ≥ 3,600 s an hour, which here (p 0.1, lifeMax
811 s) means κ ≈ 2,000,000, which would make every heated light sighting last for good.

### Lifetimes by weight with refill (8 seeds × 2 hours, closed loop)

Patched into the World in the script: lifeMax = lifetime × (|W| / 100)^p × its spread, and each pass
adds κ × (heat / E) × lifeMax over 60 s, never past lifeMax. "Forever" = still alive at 2 hours, alive
at least 30 minutes, and no lower than it began.

| p | κ | Realspace sightings (heavy) | Fed ≥ 10% of a life (heavy) | Lived ≥ 1.5× its unfed life (heavy) | Lived ≥ 2× (heavy) | Lived ≥ 3× | Longest, × its unfed life | **Forever** |
|---|---|---|---|---|---|---|---|---|
| 0.05 | 1 | 459 (128) | 63 (1) | 50 (0) | 27 (0) | 1 | 3.11 (mirrorShape 82 lived 28 min) | **0** |
| 0.05 | 10 | 449 (125) | 77 (5) | 57 (1) | 31 (1) | 1 | 3.64 (mirrorShape 36 lived 29 min) | **0** |
| 0.05 | 100 | 416 (112) | 92 (22) | 74 (11) | 45 (9) | 11 | 5.38 (phaseFlow 88 lived 40 min) | **0** |
| 0.1 | 1 | 434 (118) | 64 (4) | 42 (0) | 27 (0) | 1 | 3.09 (mirrorShape 49 lived 22 min) | **0** |
| 0.1 | 10 | 420 (115) | 83 (11) | 64 (4) | 33 (2) | 2 | 3.85 (mirrorShape 79 lived 30 min) | **0** |
| 0.1 | 100 | 393 (106) | 97 (22) | 77 (10) | 43 (8) | 15 | 4.28 (ringFlow 13423 lived 55 min) | **0** |
| 0.2 | 1 | 375 (103) | 78 (6) | 61 (1) | 39 (0) | 8 | 3.9 (mirrorShape 65 lived 28 min) | **0** |
| 0.2 | 10 | 355 (96) | 82 (14) | 71 (11) | 48 (6) | 15 | 4.44 (shrinkingMaps 35 lived 28 min) | **0** |
| 0.2 | 100 | 306 (79) | 96 (30) | 81 (24) | 57 (18) | 25 | 8.89 (mirrorShape 62 lived 54 min) | **0** |
| 0.3 | 1 | 326 (84) | 69 (13) | 45 (1) | 30 (1) | 6 | 3.6 (mirrorShape 38 lived 22 min) | **0** |
| 0.3 | 10 | 246 (69) | 78 (32) | 60 (21) | 45 (15) | 17 | 5.96 (mirrorShape 74 lived 42 min) | **0** |
| 0.3 | 100 | 246 (66) | 77 (35) | 58 (21) | 40 (15) | 16 | 5.81 (shrinkingMaps 41 lived 30 min) | **0** |

**No sighting lasts for good in any of the 12 combinations.** The fed ones are mostly light sightings captured inside a heavyweight (they take shares of 1 to 15 of their own energy), and the longest-lived last 3 to 9 × their unfed life before fading (mostly light ones; at p 0.1, κ 100 a ring of 5 lasted 55 minutes). Heavyweights gain from other heavyweights' passes only: at p 0.1, κ 10, 4 of 115 lived 1.5 × longer.

Unfed (κ 0) the lifeMax ranges are: p 0.05: light 383–561 s, heavy 482–700; p 0.1: 357–589 and
567–905; p 0.2: 308–652 and 782–1,520; p 0.3: 260–721 and 1,080–2,552. Longer lives fill the sector
(at most 5 alive), so arrivals drop: 31 an hour at κ 0, p 0 to 15 at p 0.3, κ 100.

## 7. Negative weight

### The share

Arrivals over 40 worlds: **31.1 an hour in Realspace** (26.5% of them heavyweights, 1,929 to 20,134;
light ones 12 to 275) and 5.8 in Nullspace. One negative every 30 to 60 minutes needs 3.2% to 6.4% of
Realspace arrivals; **4%** gives 1.24 an hour, about one every 50 minutes once "at most one alive"
skips the few that land while one is alive. With heavyweights left out it would be 5.5% of the light
arrivals for the same rate.

### One negative sighting among Sector 01's, for its life

The first Realspace arrival of each class after minute 10 made negative; no ships, so the energy book
can close. Compared with the same world where that sighting is positive. "Pushed" is the vector sum of
its push on a body over its life; "moved" is how far that body ended, at the negative one's fade, from
where it was in the positive world (so about twice the push alone, plus chaos).

The four named seeds:

| Seed | Class | What, weight | Pushed (most) | Moved (most) | Closest | Its own top speed | Runaway pairs | Edge reached because of it | Book drift (with / positive) |
|---|---|---|---|---|---|---|---|---|---|
| geometrica-p2 | light | mirror shape, −63 | 0.04 u/s | 22 | 18 | 27.9 (fell through a heavyweight) | 0 | none | 2.3 × 10⁻³ / 2.3 × 10⁻³ |
| part0-b | light | shrinking maps, −17 | 0.003 | 11 | 868 | 3.0 | 0 | none | 2.5 × 10⁻⁵ / 2.7 × 10⁻⁵ |
| part0-c | light | mirror shape, −66 | 0.06 | 1,384 (chaos) | 271 | 6.8 | 0 | none | 2.5 × 10⁻³ / 2.7 × 10⁻³ |
| part0-d | light | phase flow, −75 | 0.05 | 17 | 561 | 3.5 | 0 | none | 1.5 × 10⁻³ / 1.8 × 10⁻³ |
| geometrica-p2 | heavy | ring flow, −10,760 | 2.9 u/s | 4,107 | 828 | 1.4 | 0 | none | 4.7 × 10⁻⁴ / 2.3 × 10⁻³ |
| part0-b | heavy | ring flow, −10,202 | 2.9 | 1,266 | 907 | 0.9 | 0 | none | 9 × 10⁻⁸ / 2.7 × 10⁻⁵ |
| part0-c | heavy | ring flow, −13,879 | 5.4 | 2,170 | 21 | 1.5 | 0 | none | 1.1 × 10⁻⁴ / 2.7 × 10⁻³ |
| part0-d | heavy | triad flow, −5,426 | 2.2 | 2,073 | 3 | 1.3 | 0 (a Nullspace light one fell through it) | none (it kept one away that reached the edge in the positive world) | 2.5 × 10⁻³ / 1.8 × 10⁻³ |

All 12 seeds per class:

| Class | Weights | Pushed, most per run | Moved, most per run | Strongest push felt | Runaway pairs | Reached the edge because of it | Largest book drift (with / positive) |
|---|---|---|---|---|---|---|---|
| Light | −17 to −140 | 0.003–0.20 u/s | 2–1,384 | 0.09 u/s² | 0 | none | 2.5 × 10⁻³ / 2.7 × 10⁻³ |
| Heavy | −5,426 to −20,134 | 1.6–14.6 u/s | 576–4,629 | 13.2 u/s² (a pass at 21) | **1** | **1, after its life** | 2.5 × 10⁻³ / 2.7 × 10⁻³ |

- **The runaway pair** (extra-2): a negative ring of 5 (−16,707) met the Nullspace sighting of the
  same object (+16,707). Across the layers the pulls change sign, so the two make an exact
  runaway pair 512 apart, as in the lab's `runaway-pair`. The Nullspace one gained 14.6 u/s and reached
  the edge at 14.1 u/s radial, **4.5 minutes after the negative one faded**. Nothing reached the edge
  within a negative heavyweight's life in any seed; 14 u/s is far below every escape speed.
- A light negative falls through heavyweights as any light sighting does (3 of 12 reached 13 to 28 u/s)
  and pushes nothing measurably; it never pairs off, since the heavyweight it pushes barely moves.
- **The energy book stays closed** as well as without it: the largest drift is the world's own (deep
  falls and tides), the same with or without the negative one.

### The Anchor beside one (10 minutes, nothing else in the world)

The sighting drifts at 0.75 u/s, the Anchor at rest 40 beyond its surface.

| Sighting | Idle Anchor | Place set directly (past `validate`) | Same with a positive sighting |
|---|---|---|---|
| Torus, −93 | holds still (strain 0.015); the sighting falls to it and swings through it (gap 0–76) | sighting held at 0.02 u/s; Anchor circling at 12 u/s, 54–836 away; **0.063 charge a minute** | identical (0.063) |
| Ring of 5, −13,027 (push at its station 2.4 u/s²) | **runaway**: the gap settles at 42–48, where the push beats its engines (7); both reach **60 u/s after 10 minutes** (47 after 7) | held at 0.02 u/s; **0.089 a minute** (0.070 drifting the other way) | 0.065 (0.054); idle, the Anchor falls into it |
| Ring of 5, −19,133 (push 3.2 u/s²) | **runaway**: gap 49–60, **47 u/s after 10 minutes** | held at 0.02 u/s; **0.100 a minute**: charge nearly spent at 10 minutes | 0.073 |

Place is stable on a negative weight of either size and costs 0 to 35% more than on a positive one.
The idle runaway is real (the sighting falls toward the Anchor's weight; the Anchor can't hold
against the push once the gap closes) and accelerates at about 0.1 u/s²; inside the map it reaches the
edge within a few minutes at about 20 u/s. In passing, for either sign: Place on a sighting already at
rest spends about 0.18 charge a minute and lets go after 5.5 minutes.

## Scripts

All in the worktree's untracked `scratch/` folder (not committed): `speed.ts`, `speed1.ts`,
`baseline.ts` and `analyse.ts` (items 2, 5, 6), `fling.ts`, `shell.ts`, `climb.ts`, `system.ts`,
`system2.ts`, `lifetimes.ts` and `gridtable.ts`, `negative.ts`, `anchor.ts` and `anchor-pos.ts`. Their raw outputs are in `scratch/out/`.
