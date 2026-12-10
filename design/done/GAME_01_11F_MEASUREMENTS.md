# Step 11f: the economy measured, before and after

> **2026-12-09.** Part 0 and Part 4 of [GAME_01_11F_ECONOMY_PLAN.md](GAME_01_11F_ECONOMY_PLAN.md). Part 0
> chose the numbers (at rules v62, the loads with Part 1's code); Part 4 ran 11d's Phase C scripts again at
> the final rules, v65. These read hidden truth (weights, lifetimes, confirmation forced): design numbers,
> never play. 11d's numbers: [done/GAME_01_11D_MEASUREMENTS.md](GAME_01_11D_MEASUREMENTS.md).
> Scripts: see the end.

## The headlines

1. **Lives of 600 s with six places** keep the arrivals (about 28 an hour, against 29.7) and put about 5.8
   alive at once (against 4.8). Longer lives with five places alone give fewer arrivals (25 an hour).
2. **Loads:** a full Miner keeps 3.3 of its 5 units/s², and works where that holds the pull with a quarter
   to spare; it held in all 12 chaotic flows. A full Tender at hull 8 kept 1.5 of 7 and could not hold
   beside a working Miner; at hull 30 it keeps 3.5, and on the Miner's far side from the flow it held in 23
   of 24 transfers.
3. **Chaos's draw:** from the farther working range a Miner filled in a median 10 minutes (2.5 to 28); the
   tide's coupling raised from 439 to 1,200 brings that to a median 4 (1.6 to 10). The light families draw
   exactly the same at either coupling (each turn's cap holds them).
4. **Income:** one Miner on light sightings earns a median 4,600 spin and rhythm an hour at 480 s lives
   (8 worlds), 8,200 at 600 s. The converter, at 100 heat a second keeping 0.5%, gives at most 1,800 an
   hour: under half the first, about a fifth of the second.
5. **A chaotic flow now gives 0.3 to 1.6 million heat over its life** (a median 0.8 million, about 4 Miner
   loads or 3 Tender trips), not 11d's 6.7 million (34 loads). The slower draw from the farther range is
   the reason: the flow fades before a Miner can take most of its motion. Heat stays the bulk resource:
   the reactor makes 180,000 an hour, and a build costs 20,000 (a buoy) to 2.5 million (an Anchor).

## 1. Lifetimes and places (Part 0, step 1)

**Method:** 8 fresh Sector 01 worlds (`measure-11d-1` to `-8`), 4 game hours each with no orders, for each
setting: 32 game hours a setting. Script `lives.mts` (11d's `arrivals.mts` with `SectorLife`'s lifetime and
`maxAlive` overridden, pairs left out); tables by `arrivalsReport.mts`. (Part 1's code landed partway
through; it changes no arrival.)

| Setting | Arrivals an hour | Alive at once (mean) | Median life | Spin source alive | Rhythm source alive (longest gap, median) | Heat source alive |
|---|---|---|---|---|---|---|
| 480 s, five places (today) | 29.7 | 4.85 | 491 s | 83% | 60% (24 min) | 85% |
| 480 s, six places | 31.0 | 5.07 | 492 s | 85% | 62% (21 min) | 88% |
| 600 s, five places | 25.4 | 5.17 | 610 s | 86% | 62% (23 min) | 87% |
| **600 s, six places (chosen)** | **28.4** | **5.75** | **612 s** | **88%** | **68% (24 min)** | **92%** |

- Arrivals are held by `spawnEvery` (one about every 2 minutes) as much as by the places: a sixth place
  alone adds only 1.3 an hour.
- At 600 s and six, 4 of 228 chaotic flows that ended coasted out over the rim (1 of 249 today).

## 2. Loads (Part 0, step 2)

**Method:** 12 chaotic flows (Lorenz-96 rings of 5 and 6, triad flows in 4D and 5D, drawn as seeds
`geometrica-p2`, `measure-11d-1` and `-2` draw them; 2,250 to 18,180), each alone at the game's laws (light
speed 100) with a Miner, a Tender and the Mothership far off, the flow kept alive. A share of 1 is where the
pull beats a ship's engines as they are at that moment, with its load. Script `loads.mts`.

| Case | Result |
|---|---|
| The Miner, working, full store | worst share 1.16 in every flow; it backs out and lets go in every one |
| Tender hull 8, sent at half a Miner load | words of not holding in 11 of 12; after the transfer it stops dead beside the flow |
| Tender hull 30, the same, its place on the side it came from | the transfer held, but stopped beside the flow it could not hold: words in 12 of 12 |
| Tender hull 30, its place on the Miner's far side from the flow | no words in 12 of 12 |
| The same, arriving nearly full (280,000) | no words in 11 of 12; the twelfth was dragged on its way in, its straight path passing near the flow (its order had warned it had room for only 20,000) |

**After the transfer:** held still beside the flow, a full Tender (weight 60) draws a slow flow to itself, as
the Anchor's gravity tractor does: in the `tender-heavy` scenario, about 60 units in 200 s, as the formula
gives (G·60/140² over 200 s). So it now moves off out of the flow's path, to where the pull takes a quarter
of its engines, and its line warns that its weight draws the flow, so send it on. Left there, the flow
reaches it about 4 minutes later.

## 3. Chaos's draw (Part 0, step 3)

The same 12 flows, the Miner alone, its store filling (`MODE=draw`):

| Coupling | Fill times (minutes) | Median |
|---|---|---|
| 439 (today) | 2.5, 4.4, 5.4, 5.6, 7.0, 9.1, 10.3, 10.9, 14.1, 15.9, 16.1, 28.1 | 10.3 |
| **1,200 (chosen)** | 1.6, 2.0, 2.0, 2.1, 2.6, 3.3, 3.8, 4.0, 5.2, 5.8, 5.9, 10.3 | **3.8** |
| 1,300 | 1.5, 1.8, 1.9, 2.0, 2.4, 3.1, 3.5, 3.7, 4.8, 5.4, 5.4, 9.5 | 3.5 |
| 1,800 | 1.1 to 6.8 | 2.5 |

The light families (24-cell, tesseract, 5-cell, torus, loop, two seeds) drew exactly the same at 439 and
1,200: 1 a second for the shapes and tori, 3 to 6 for the loop.

## 4. Income an hour (Part 0, step 4, and Part 4)

**Method:** a fresh Sector 01 world; every light sighting above zero counts as confirmed and resolved
(forced); the Miner mines the nearest, moving on when its draw falls below a third of its best there, or
the sighting fades; a perfect Tender empties its store every tick. One game hour, 8 seeds. Script
`income.mts`.

| Rules | Spin and rhythm an hour, by seed | Median |
|---|---|---|
| v62 (480 s lives) | 4,784; 2,144; 3,023; 26,721; 61,435; 4,473; 4,621; 4,629 | 4,625 |
| v65 (600 s lives) | 3,501; 3,835; 12,137; 1,229; 79,214; 6,580; 9,730; 33,644 | 8,155 |

- **Heated sightings are a find:** the big hours each came from a light sighting that a close pass had
  heated (a shape at pace 3.2 gave 23,000 spin; its motion holds pace² times as much). Real physics.
- **The converter:** 100 heat a second keeping 0.5% is 1,800 spin or rhythm an hour at most (from stored
  heat; from the reactor's heat alone, 900). Filling a store from empty (2,000) takes 400,000 heat and
  67 minutes.

## 5. Phase C again, at v65 (Part 4)

**Mining by family** (`mining.mts`, the 14 objects of 3 seeds, a perfect Tender, until each fades):

| Family | Total until it fades, median (range) | 11d (v59) |
|---|---|---|
| Shape | 542 spin (360 to 1,544) | 477 |
| Cloud | 70 spin (23 to 122) | 64 |
| Torus | 500 rhythm (349 to 615) | 458 |
| Loop | 2,722 rhythm (1,461 to 5,153) | 2,443 |
| Chaos | 0.79 million heat (0.32 to 1.6 million) | 6.7 million |

A mined shape (542 spin) now buys 1.8 Mothership charges (300 each); in 11d it bought a sixth of one.

**Arrivals and pairs** (`arrivals.mts`, 8 worlds × 4 hours): 28.7 arrivals an hour, 5.8 alive at once,
median life 614 s (chaos 1,067 s); some pair held 53% of the time (44% in 11d); two chaotic flows hold each
other 5.2 times an hour.

**Charges** (`charges.mts`): every duration as before, every amount a tenth. The Anchor's clock hold empties
its 60 in 124 s (11d: 600 in 124 s); holding place spends 40 of 60 in 15 minutes; a tow of a chaotic flow of
10,900 still runs dry at 128 s. A ride with a light partner over 3,000 costs 20 spin (11d: 197).

**Converting** (`convertRim.mts`): its conversion rows began from 11d's stores, now past the tenth-size
limits, so they read nothing; the conversion is checked by `tests/economy.test.ts` instead (10,000 heat gives
50 rhythm in 100 s). The rim is unchanged (escape speed 40 where deepest, 31.8 at each thin place).

## Not measured, and why

- **Points per hour, and whether the economy feels right:** play; items 1, 2 and 9 of the playtest list.
- **A Miner moving between chaotic flows for an hour:** not run; the per-flow totals above and the fill
  times bound it (a few million heat an hour).
- **Tender routing round a flow:** ships fly straight; a Tender whose path in passes near a heavy flow can
  be dragged (1 case in 12), as any ship can.

## Scripts and raw results

Working copies in `C:\Users\orion\AppData\Local\Temp\claude\s\652820785640\scratchpad\p11f\` (cleared on a
reboot), raw results in its `out\` (`out\v65\` for Part 4). 11d's kept scripts, with the import depth
changed, plus:

| Script | Measures |
|---|---|
| `lives.mts <seed> <hours> <lifetime> <places> <out>`, `runLives.sh` | 1 |
| `loads.mts` (env `MODE` draw or tender, `TENDER_MASS`, `TENDER_PRELOAD`, `COUPLING`) | 2 and 3 |
| `income.mts <seed> <hours>` | 4 |
| `tenderHeavy.mts` | the `tender-heavy` scenario, traced |
| `runPhaseC.sh` | 5 |
