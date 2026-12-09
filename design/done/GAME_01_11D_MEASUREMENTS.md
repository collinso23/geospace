# Step 11d, Phase C: the economy measured headless

> **2026-12-08.** Phase C of [GAME_01_11D_SESSION_PLAN.md](GAME_01_11D_SESSION_PLAN.md): the numbers the
> upgrade plans (11e onward) start from. Rules v59, at commit ee36fd8. These read hidden truth
> (weights, motion, lifetimes): they are design numbers, never play. No code, test or doc changed.
> Scripts and raw results: see *Scripts and raw results* at the end.

## The headlines

1. **Heat is the only currency that counts.** The reactor alone makes 180,000 heat an hour, which the
   converter turns into 72,000 spin or rhythm. One mined shape gives about 480 spin over its whole
   life, a torus about 460 rhythm, a loop about 2,400. One chaotic flow gives 0.3 to 17.6 million heat
   (median 6.7 million), and fills a Miner's 200,000 in about 3 seconds. So mining the light families
   is worth next to nothing beside converting heat, and chaos is held back by carrying, not drawing.
2. **Arrivals:** about 30 an hour (one every 2 minutes), 4.8 alive at once (3 to 8). Shapes are 39% of
   arrivals, chaos 28%, tori 17%, the loop 8%, clouds 7%. 20% weigh below zero, and those can't be
   mined. A sighting lives about 8 minutes, a chaotic flow about 14. A minable source of each form is
   alive this share of the time: spin 84%, heat 86%, rhythm 59% (rhythm's gaps run up to 35 minutes).
3. **Pairs:** some pair is held in orbit 44% of the time, almost always round a chaotic flow. 71% pass
   the 25× rule for a quiet place, but they are stretched orbits (median eccentricity 0.80) that take
   longer than a sighting's life to go round: 9 of 452 completed one orbit. Two chaotic flows hold
   each other 23% of the time (4 new pairs an hour, about 25,000 in weight together).
4. **Charges:** the Anchor's clock hold costs 300 rhythm a minute (a full charge lasts 2 minutes). Its
   place hold costs 60 to 120 in the first minute, then mostly 15 to 25 a minute, light or heavy alike (a
   charge lasts 25 to 30 minutes). Ships at the game's laws rarely draw on a Tender's beam: 6 to 28
   rhythm a use. A ride with a light partner costs about 80 spin a minute (200 spin for 3,000 units);
   with a heavy chaotic partner, about 420 a minute (1,200 spin). Research draws 1,000 rhythm a minute.
5. **Converting** runs exactly as `ENERGY` says, and a full store cuts it short and says so. Filling
   spin or rhythm from empty takes 50,000 heat and 1.7 minutes.
6. **The rim:** escape speed is 40.0 u/s where deepest and 31.8 at each thin place, in both galaxies,
   for every seed; throws confirm it. The fastest ship (the Scout, 26) needs 14 more at the deepest
   and 6 more at a thin place; the Mothership needs 28 and 20. Leaving at exactly escape speed leaves
   nothing to cross the 30,000 gap: a throw to 50 u/s crosses it in 15 minutes.

## What the numbers say for the candidate parts

| Part | What the numbers say | Recommendation |
|---|---|---|
| Research costs, retuned | 1,000 rhythm is 2,500 heat: 5 s of converting, 50 s of the reactor's output. The binding costs are points and the Station's top-ups | Decide first whether heat should keep converting this freely (finding 1); retune the rhythm prices after that |
| The Anchor's and the Tender's charge | Only the clock hold runs a charge out (2 min; 100 s with place too). The place hold and the beam barely spend | An Anchor upgrade should lengthen the clock hold; the Tender's charge needs nothing |
| The Tender's storage | A chaotic flow is a median 34 Miner loads; a light sighting fills nothing | Storage matters only for chaos; size it against loads per flow, measured in play |
| The launcher | +14 to +32 u/s by kind at the deepest, +6 to +24 at a thin place; more again to cross the gap in useful time | Throw to about 50 u/s (15 min across); a thin place saves about 8 u/s |
| Quiet places and the foundation | 25× pairs are common, near-round ones rare: 5 of 200 lasting ones under eccentricity 0.3; 4 in 32 hours held 5 minutes or more under 0.5 | Rare enough to be a find; whether a body stays there is Phase B's to try |
| The buoy's gravity-wave ear | The loudest sources are two chaotic flows (4 an hour, 23% of the time), 70 to 2,400 apart, going round every 3 to 70 minutes | An ear tuned to chaos pairs would have something to hear about a quarter of the time |

## 1. Mining by family

**Method:** each of Sector 01's 14 objects, drawn as three worlds draw them (seeds `geometrica-p2`,
`measure-11d-1`, `measure-11d-2`, through `objectTraits`), alone at the centre of the `mining`
scenario's layout under the game's laws (G 1, mass scale 0.15, light speed 100), with the game's clock
rules (a life of 480 s stretched by weight, `lifeWeight` 0.1) and no spawning. Confirmation is forced,
the Miner ordered to mine at once (starting 120 out), and its store emptied by hand whenever it nears
full (a perfect Tender), so the total is everything the sighting gives before it fades. Its twin is
left unmined, for the life lost. 42 runs. Script: `mining.mts`.

| Family (runs) | Form | Weight | Motion's energy | First minute | First 3 minutes | Total until it fades | Share of its motion drawn | Life | Life lost to mining | Weight lost |
|---|---|---|---|---|---|---|---|---|---|---|
| Shape (15) | spin | 63 (49–105) | 1,060 (719–2,740) | 99 (66–292) | 255 (171–739) | **477** (316–1,377) | 53% | 458 s | none | 0.1% |
| Cloud (6) | spin | 27 (17–34) | 201 (88–299) | 12 (5–20) | 33 (13–54) | **64** (23–104) | 36% | 421 s | none | 0.0% |
| Torus (6) | rhythm | 74 (62–86) | 1,280 (915–1,579) | 91 (59–104) | 238 (157–272) | **458** (304–536) | 48% | 466 s | none | 0.1% |
| Loop (3) | rhythm | 157 (113–223) | 5,568 (3,099–10,238) | 515 (275–975) | 1,295 (697–2,440) | **2,443** (1,304–4,646) | 59% | 502 s | none | 0.2% |
| Chaos (12) | heat | 10,760 (2,365–18,183) | 23 M (1.2–60 M) | 3.6 M (0.09–9.6 M) | 5.6 M (0.23–15 M) | **6.7 M** (0.33–17.6 M) | 98% | 767 s | 15 s (2–26), 1.9% | 21% (5–32%) |

Medians, with the range in brackets. The form's share (90% spin, 75% rhythm, 30% heat) is already
taken off; "share of its motion drawn" counts what was drawn before that share.

- **Pace:** the Miner reaches its station and is tuned 15 to 18 s after the order. Its working range
  is 31 to 44 from a light sighting's centre, 42 to 64 from a chaotic one.
- **The curve:** each minute gives about 15% less than the last for the light families (a shape: 97,
  83, 72, 62, 54, 48, 42). The draw depends only on the motion left, not on the clock, so mining
  started later in a sighting's life follows the same curve from its first minute.
- **Chaos fills a Miner in 2.4 to 5.7 s** (a weak 4D or 5D triad flow: 68 to 137 s). A flow is a median
  34 Miner loads (1 to 90). Most lose 97 to 98% of their motion (the pace falls to about 0.15; one weak
  triad flow lost 57%) and a fifth of their weight, which every reading then marks as changed.
- **Life lost:** none for the light families (under 0.1 s): their weight barely moves. Mining doesn't
  count as watching, so it doesn't slow the clock either. A chaotic flow loses 0.3 to 3.2% of its
  life, by the life-by-weight rule.
- **Stopping:** only one run stopped early (a 4D cloud, at 0.05 a second, after 356 s with 23 spin);
  the rest drew until the sighting faded.

**Income, at most:** if every sighting that weighs above zero were mined from its first second (one
Miner can't), the arrivals below would give about 4,600 spin, 6,300 rhythm and 46 million heat an
hour. One converter on the reactor alone gives 72,000 spin or rhythm an hour.

## 2. Arrivals by family

**Method:** 8 fresh worlds (seeds `measure-11d-1` to `measure-11d-8`), each Sector 01 from
`new World(SECTOR_01, seed)`, run 4 game hours with no orders: 32 game hours in all. Every sighting is
recorded from its first tick to its fading; who is alive is sampled each second. Script: `arrivals.mts`,
tables by `arrivalsReport.mts`.

973 Realspace sightings (24 at the start, then 29.7 an hour) and 174 in Nullspace (5.4 an hour).

| Family | Arrivals an hour | Share | Below zero | Minable (above zero) an hour | Life, median (10th–90th percentile) | Weight, median (range) |
|---|---|---|---|---|---|---|
| Shape | 11.7 | 39% | 20% | 9.3 | 459 s (404–518) | 61 (44–109) |
| Cloud | 2.2 | 7% | 20% | 1.8 | 397 s (363–465) | 24 (17–44) |
| Torus | 5.1 | 17% | 21% | 4.0 | 485 s (413–532) | 86 (62–108) |
| Loop | 2.4 | 8% | 23% | 1.8 | 509 s (442–574) | 164 (122–223) |
| Chaos | 8.3 | 28% | 18% | 6.8 | 848 s (694–1,182) | 11,929 (2,365–17,814) |

- **Below zero:** 188 of 949 later arrivals, 20% (the sector's setting is 25%; the cap of two alive at
  once trims it), 5.9 an hour, 0.87 alive on average.
- **Lives:** all Realspace sightings, median 491 s (10th percentile 405, 90th 884, longest 3,003). Life
  lived over life drawn: median 1.00, 90th percentile 1.11, most 3.51 (fed by companions). One of
  935 that ended coasted out over the rim; the rest faded.
- **Alive at once (Realspace):** mean 4.83. 3 alive 7% of the time, 4 29%, 5 43%, 6 15%, 7 5%, 8 1%.
  More than five happens because a sighting held in orbit takes no place of its own.
- **Nullspace:** one is alive 79% of the time; median life 481 s.

How often each form can be had (sightings above zero only, since a Miner refuses those below):

| Form | Families | Mean alive | Share of time at least one is alive | Longest spell with none (median of the 8 runs, and the worst) |
|---|---|---|---|---|
| Spin | shapes | 1.21 | 78% | 15 min (45) |
| Spin | clouds | 0.22 | 21% | 77 min (90) |
| Spin | shapes and clouds | 1.42 | **84%** | 13 min (39) |
| Rhythm | tori | 0.53 | 43% | 32 min (41) |
| Rhythm | the loop | 0.26 | 24% | 67 min (95) |
| Rhythm | tori and the loop | 0.80 | **59%** | 25 min (35) |
| Heat | chaos | 1.75 | **86%** | 17 min (30) |

**Research points, the ceiling only:** about 30 sightings an hour could each be confirmed, at 20 plus
10 for each dimension past three (30 to 50 each), once each kind's first (100 plus) is taken. What a
fleet really confirms in an hour is Phase A's to measure.

## 3. Heavy pairs

**Method:** the same 8 runs. Each second the game's own test for a companion held in a true orbit
(`companionsOf` in `src/sim/orbits.ts`, the refill's) is run over every live sighting; for each pair it
holds, its weights, separation and two-body orbit (semi-major axis, eccentricity, period) are recorded.
Script: `arrivals.mts`.

| Measure | Value |
|---|---|
| Distinct pairs | 452 in 32 h: 14.1 an hour; held a minute or more: 286 (8.9 an hour) |
| Share of time at least one pair is held | 44% |
| Held for | median 112 s, 90th percentile 369 s, longest 889 s |
| Completed one full orbit while held | 9 of 452 |
| Weight ratio | median 136, 10th percentile 1.0, 90th 316 |
| Passing 25× (a quiet place's condition) | 320 of 452 (71%); of those held a minute or more, 200 of 286 |
| Separation | median 957 (10th percentile 361, 90th 1,736); closest ever 60 |
| Period | median 1,442 s (10th percentile 433, 90th 10,330) |
| Eccentricity | median 0.80 |
| Distance from the centre (the fleet's start) | median 940 |
| Centre and companion | chaos round chaos 128 (both heavy), shape 175, torus 70, loop 49, cloud 26; a loop as the centre 4 |
| Sightings ever holding a companion | 170 of 973; three or more at once (the refill): 32 |

**The quiet places** (the points 60° ahead of and behind a companion, stable when the centre is at
least 24.96 times heavier, Routh's condition for a round orbit). Their stability shrinks as the orbit
stretches (the elliptic restricted three-body problem), so the eccentric pairs are doubtful hosts.

| Pairs passing 25× | Value |
|---|---|
| Eccentricity | 10th percentile 0.47, median 0.80, 90th 0.93 |
| Held a minute or more, and eccentricity under 0.3 | 5 |
| ... under 0.5 | 25 |
| Held 5 minutes or more | 42; and under 0.5 as well: 4 |
| Period, separation | median 1,535 s; 1,031 apart |

The longest-held near-round ones (eccentricity under 0.5):

| Seed | Centre | Companion | Ratio | Held | Separation (closest–farthest) | Period | Eccentricity |
|---|---|---|---|---|---|---|---|
| measure-11d-2 | chaos 13,062 | shape 61 | 213 | 504 s | 1,170 (1,037–1,334) | 2,423 s | 0.17 |
| measure-11d-7 | chaos 4,998 | shape 70 | 72 | 479 s | 904 (582–1,064) | 1,786 s | 0.49 |
| measure-11d-5 | chaos 15,725 | shape 50 | 316 | 450 s | 597 (112–648) | 552 s | 0.44 |
| measure-11d-3 | chaos 17,814 | loop 199 | 90 | 366 s | 1,491 (1,477–1,536) | 6,059 s | 0.42 |
| measure-11d-1 | chaos 9,052 | torus 73 | 124 | 265 s | 1,304 (1,254–1,313) | 2,044 s | 0.33 |
| measure-11d-6 | chaos 17,047 | shape 57 | 297 | 229 s | 350 (178–529) | 284 s | 0.45 |

**Two chaotic flows** (the heaviest pairs, for a gravity-wave ear): 128 pairs (4.0 an hour), 85 held a
minute or more, held 23% of the time; median separation 918 (closest 71), median period 1,197 s
(10th percentile 332), median weight together 25,082, median distance from the centre 808. Two
sightings of one object weigh exactly the same, so many of these ratios are 1.0.

The heaviest and longest-held (the gravity-wave columns are the standard formulas for a round pair, with
the sim's G 1 and light speed 100, for comparing pairs only: the sim has no gravity waves):

| Seed | Weights | Held | Separation (closest) | Period | Eccentricity | Wave power | Strain 1,000 away |
|---|---|---|---|---|---|---|---|
| measure-11d-6 | 17,047 and 17,037 | 889 s | 636 (177) | 360 s | 0.63 | 0.071 | 2.4e-5 |
| measure-11d-6 | 17,037 and 17,037 | 738 s | 581 (105) | 303 s | 0.71 | 0.13 | 2.7e-5 |
| measure-11d-6 | 17,037 and 17,037 | 121 s | 296 (149) | 170 s | 0.45 | 0.87 | 4.0e-5 |
| measure-11d-5 | 15,715 and 15,715 | 787 s | 1,188 (813) | 2,367 s | 0.68 | – | – |
| measure-11d-1 | 11,929 and 8,442 | 696 s | 918 (217) | 1,305 s | 0.72 | – | – |
| measure-11d-8 | 17,169 and 17,169 | 691 s | 1,147 (413) | 1,089 s | 0.71 | 0.0018 | 1.2e-5 |
| measure-11d-5 | 15,715 and 14,120 | 623 s | 835 (86) | 404 s | 0.83 | – | – |
| measure-11d-3 | 17,814 and 17,814 | 364 s | 2,437 (1,816) | 4,318 s | 0.77 | 0.00002 | 5.0e-6 |

A wave's period is half the orbit's: one every 1.4 to 36 minutes. Even the loudest pair radiates under
1 energy unit a second (the reactor makes 50), so no orbit would visibly shrink.

## 4. Charge drains

**Method:** hand-built worlds at the game's laws with the economy on (so no charge refills by itself),
the objects drawn as the game draws them: a 24-cell (weight 63), a loop (113), a ring of 5 at 10,900
(near the median chaotic weight) and one at 18,200 (the heaviest end). "Coasting" is 0.75 u/s, an
arrival's speed. The charge is read each second; a ride's weighing is set to the true weight. Script:
`charges.mts`; the Research Station by `npm run probe` on the `research` scenario (`research-spec.json`).

**The Anchor** (a full charge is 600 rhythm):

| Case | Rhythm used, minute by minute | Outcome |
|---|---|---|
| Clock only, 24-cell at rest | 300 a minute (the rule: 600 per 120 s) | empty after 124 s |
| Place only, 24-cell coasting | 61, 45, 21, 24, 53, 25, 18, then 19 to 24 | at rest; 408 in 15 min |
| Place only, chaos 10,900 coasting | 95, 43, 18, 20, 33, 38, 16, then 15 to 20 | at rest; 404 in 15 min |
| Place only, chaos 18,200 coasting | 122, 43, 16, 17, 27, 37, 15, then 13 to 20 | at rest; 404 in 15 min |
| Place only, chaos 10,900 at rest | 116, 50, 17, 19, 27, 39, then 15 to 18 | 333 in 10 min |
| Clock and place, 24-cell coasting | 341, 259 | empty after 104 s |
| Clock and place, chaos 10,900 coasting | 366, 234 | empty after 99 s |
| Tow, 24-cell 600 units from rest | 78, 206, then 20 to 50 holding its place | there after 186 s, about 290 spent |
| Tow, loop 600 units from rest | 79, 134, then 20 to 60 holding | there after 192 s, about 215 spent |
| Tow, chaos 10,900 600 units from rest | 249, 312, 39 | empty after 127 s mid-tow; the flow left coasting at 4.3 u/s (finding 3) |

Holding place, the first minute (bringing it to rest) costs most; after that the Anchor circles far
out and spends little, whatever the weight.

**The Tender** (a full charge is 300 rhythm; full output drains it in 90 s, 200 a minute, but it drains
only for thrust a ship takes beyond its own engines):

| Case | Rhythm used |
|---|---|
| Wide, beside a Witness Frame deep-scanning chaos: the lab's `tender-holds` as written (mass scale 0.32, no light speed) | 14 over the 70 s scenario |
| The same at the game's laws, beside the heaviest chaos (18,200) | 10 over the scan |
| Narrow on a Witness Frame flying 1,500 units, the Tender following | 8 (a 109 s trip) |
| Narrow on a Parallax Scout flying 1,500 units, the Tender following | 6 (a 59 s trip) |
| Narrow on the Anchor holding place on chaos 18,200 | 28 in 10 min (25 of it in the first minute); the Anchor's own use didn't fall (finding 4) |

In these cases the ships' own engines held their stations at the game's laws, and the beam was drawn
on mostly while ships sped up or slowed down.

**The Mothership's ride** (a full charge is 3,000 spin; the partner weighed below zero):

| Partner, distance | Riding | Flipping | Slowing | Spin for the ride |
|---|---|---|---|---|
| 24-cell (−63), 3,000 | 89 in 61 s | 28 in 35 s | 80 in 64 s | **197** |
| Loop (−113), 3,000 | 80 in 64 s | 32 in 35 s | 78 in 68 s | **190** |
| Chaos (−10,900), 3,000 | 482 in 68 s | 286 in 36 s | 454 in 72 s | **1,222** |
| 24-cell (−63), 10,000 | 178 in 131 s | 34 in 34 s | 190 in 142 s | **402** (top speed 55 u/s) |

Getting round to the far side first costs about nothing (2 spin in 60 to 90 s).

**The Research Station** (a full charge is 4,000 rhythm): 1,000 rhythm a minute at every level (1,000
in 1 min, 2,000 in 2, 4,000 in 4). A full charge pays for levels 1 and 2 and the first 1,000 of level
3, then the Station waits for a Tender.

**Refills, from the code (not timed):** each charge refills from empty in 240 s: the Anchor 150 rhythm a
minute and the Tender 75, only docked (the Tender also from rhythm it carries, while not beaming); the
Mothership 750 spin a minute from its own store, whenever it isn't riding; the Research Station only
from a Tender.

## 5. Converting

**Method:** a Mothership alone with the game's starting store; each conversion run to its end, the
reactor's 50 heat a second counted out. Script: `convertRim.mts`.

| Conversion | Time | In | Out | Kept | `ENERGY` says |
|---|---|---|---|---|---|
| 10,000 heat to spin | 20.0 s | 500 a second | 200 a second | 40% | 500 a second, 40% |
| 10,000 heat to rhythm | 20.0 s | 500 a second | 200 a second | 40% | 500 a second, 40% |
| 1,000 spin to rhythm | 50.0 s | 20 a second | 18 a second | 90% | 20 a second, 90% |
| 1,000 rhythm to spin | 50.0 s | 20 a second | 18 a second | 90% | 20 a second, 90% |
| 1,000 spin to heat | 50.0 s | 20 a second | 20 a second | 100% | 20 a second, 100% |
| 1,000 rhythm to heat | 50.0 s | 20 a second | 20 a second | 100% | 20 a second, 100% |
| 100,000 heat to rhythm, store at 18,000 | 10.1 s | 5,000 in all | 2,000 | 40%; stops "the rhythm store is full" | stops at the cap |

Every result matches, and the chronicle's words give the same amounts. Filling spin or rhythm from
empty to 20,000 takes 50,000 heat and 1.7 minutes (the reactor makes that much in 17 minutes). The
reactor: 3,000 heat a minute, 180,000 an hour (72,000 as spin or rhythm). Transfers move 5,000 a
second: a Miner's 200,000 in 40 s, a Tender's 300,000 in 60 s.

## 6. The rim

**Method:** the rim each galaxy builds (`World.rim()`), for Sector 01 and Galaxy 02 under four seeds
(`geometrica-p2`, `measure-11d-1` to `-3`), its depth read in 20,000 directions and turned into an
escape speed (`rimEscape`, light speed 100); then light 5-cells thrown straight out from 100 inside the
edge of the game's own Sector 01. Script: `convertRim.mts`.

| | Value |
|---|---|
| The rim | begins 3,500 from the centre, 10 thick, in both galaxies |
| Escape speed where deepest | 40.0 u/s, every galaxy and seed |
| At each thin place's centre (three per galaxy) | 31.8 u/s, every galaxy and seed |
| The shallowest anywhere | 31.8 u/s (thin places never overlap) |
| Throws where deepest | 39.5 u/s turns back; 40.5 leaves |
| Throws at a thin place | 31.5 u/s turns back; 32 leaves |

What a throw must add to each kind at its top speed, aimed straight out (plain, then as velocities add
under light speed 100, which is what a launcher would really have to give):

| Kind | Top speed | To 40 (deepest) | To 31.8 (a thin place) |
|---|---|---|---|
| Witness Frame | 14 | +26 (+27.5) | +18 (+18.6) |
| Parallax Scout | 26 | +14 (+15.6) | +6 (+6.3) |
| Flow Probe | 18 | +22 (+23.7) | +14 (+14.6) |
| Anchor | 16 | +24 (+25.6) | +16 (+16.6) |
| Tender | 16 | +24 (+25.6) | +16 (+16.6) |
| Gravimeter | 20 | +20 (+21.7) | +12 (+12.6) |
| Miner | 10 | +30 (+31.3) | +22 (+22.5) |
| Mothership | 12 | +28 (+29.4) | +20 (+20.6) |
| Research Station | 8 | +32 (+33.1) | +24 (+24.4) |
| Listening Buoy | 20 | +20 (+21.7) | +12 (+12.6) |
| A sighting, coasting at 0.5 to 1 | | +39 to +39.5 | +31 to +31.3 |

The speed left past the rim, and the 30,000 gap crossed at it (the far rim gives the climb back on the
way in):

| Speed at the rim | Left past the deepest | Gap crossed in | Left past a thin place | Gap crossed in |
|---|---|---|---|---|
| 40 u/s | 0 | never | 26.2 | 19 min |
| 42 | 14.6 | 34 min | 29.7 | 17 min |
| 45 | 23.5 | 21 min | 34.4 | 15 min |
| 50 | 34.1 | 15 min | 41.7 | 12 min |
| 55 | 42.8 | 12 min | 48.4 | 10 min |
| 60 | 50.5 | 10 min | 54.8 | 9 min |
| 70 | 64.5 | 8 min | 66.9 | 7 min |

A ride already gets past escape speed: the 10,000-unit ride above reached 55 u/s.

## Findings along the way (for the operator; nothing changed)

1. **Converting heat makes spin and rhythm plentiful.** 1.7 minutes of converting refills either store
   from empty, and the reactor pays for it in 17 minutes. Mining a shape, a cloud or a torus, a few
   hundred over its whole life, can't compete, and research's rhythm costs are small. This bears on
   every rhythm and spin price in the upgrade plans.
2. **Mining chaos takes nearly all its motion.** A chaotic flow is mostly drained 97 to 98% within a few
   minutes (one weak triad flow 57%) and loses a fifth of its weight (up to a third); its readings are
   then marked changed. The
   Miner fills in about 3 s, so it spends almost all its time waiting for a Tender.
3. **A tow of a heavy chaotic flow is accepted, then runs dry.** The Anchor ran out after 127 s of a
   600-unit tow and let go, leaving the flow coasting at 4.3 u/s, faster than it arrived. No warning at
   the order.
4. **A Tender's narrow beam doesn't lower the Anchor's drain** holding place on heavy chaos: the
   Anchor's minute-by-minute use was the same with it and without.
5. **A follower flies at its lead's speed plus its own top speed while it catches up:** a Tender
   following a Scout reached 38.7 u/s (its top speed is 16); a Scout chasing a Scout, 52. That is more
   than escape speed, but in 16 tries none got out (`followLeak.mts`): a ship sent past the rim stops 14
   short of the edge, and its follower slows to its place first. Not tried exhaustively.
6. **A heavy partner below zero, let go after a ride, comes back.** Released 400 away, the chaotic
   flow (−10,900) fell back on the Mothership within about 4.5 minutes, pushed it off its place ("can't
   hold its place"), and flew on at 14 u/s (`rideAfter.mts`). The invented premise working as written,
   but a surprise in play.
7. **Mining doesn't slow a clock, and lightens light sightings too little to shorten them,** so a
   light sighting's life costs nothing to mine: its yield is the only limit.

## Not measured, and why

- **Mining from later in a sighting's life:** not run; the draw depends only on the motion left, so the
  per-minute curve above applies from the minute mining starts.
- **Several Miners on one sighting, or a beam-boosted Miner working closer:** not run (no such order in
  the plan's questions).
- **Arrivals with a player about:** ships keep new sightings 500 away and watching slows clocks; these
  runs had none of that. Galaxy 02's arrivals weren't run (the same recipe and rules from its own
  seed).
- **Pairs the game's test doesn't count** (a pass through, or a pair held by no single body) aren't in
  the pair tables.
- **Whether a body placed at a quiet point stays there:** needs placing; Phase B.
- **Points per hour, Tender trip times, the fleet limit, the maximum past 3,800, undocking:** play, so
  Phases A and B.

## Scripts and raw results

Run from the repo root with `./node_modules/.bin/tsx <script>`. They import the sim by a relative path,
so they run from either folder below (both lie seven folders under `C:\Users\orion`).

- Working copies: `C:\Users\orion\AppData\Local\Temp\claude\s\820962530498\scratchpad\` (cleared on a
  reboot).
- Kept copies, with the raw results in `out\`:
  `C:\Users\orion\AppData\Local\Claude-Data\claude_pzs8sxrjxfjjc\side-session-notes\local_6ba14377-3c96-4e66-b01e-93c001139f78\11d-phase-c\`.

| Script | Measures | Results |
|---|---|---|
| `mining.mts <seed> <out.json>` | 1, mining by family | `out\mining-<seed>.json` |
| `arrivals.mts <seed> <hours> <out.json>` | 2 and 3, one world | `out\arrivals-1.json` to `-8.json` |
| `arrivalsReport.mts <dir>` | 2 and 3, the tables | `out\arrivals-report.txt` |
| `charges.mts <out.json>` | 4, charge drains | `out\charges.json` |
| `research-spec.json` (`npm run probe -- <it>`) | 4, the Research Station | printed |
| `convertRim.mts` | 5 and 6 | `out\convertRim.txt` |
| `followLeak.mts`, `rideAfter.mts` | findings 5 and 6 | printed |
