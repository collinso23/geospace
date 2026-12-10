# Step 11h: the upgrades measured

> **2026-12-09.** Part 0 of [GAME_01_11H_UPGRADES_PLAN.md](GAME_01_11H_UPGRADES_PLAN.md), measured with Part 1's
> code and the upgrades set by hand on the player's record (as research sets them). These read hidden truth
> (weights, confirmation forced): design numbers, never play. Scripts: see the end.

## The headlines

1. **Storage, with engines to match:** full, the Miner keeps the push it had at every level (3.3 of 5), so
   it works where it did and held in all 12 chaotic flows. It fills in proportion to its room: a median 3.8
   minutes at 200,000, 5.9 at 300,000, 7.6 at 400,000. Empty, it is quicker (5.8 and 6.7 against 5).
2. **The Tender at 450,000 and 600,000** keeps 3.5 of its 7 full, and takes its place on the Miner's far
   side as before. But moving off square to the flow's path after a long transfer, it was dragged in 9 of
   36 cases (300,000 included, which 11f's runs had missed by where the Miner happened to be). **Moving off
   straight out from the flow, it was dragged in none,** so that is what it now does.
3. **The Anchor's charge:** its clock hold lasts 125, 245 and 365 s at 60, 120 and 180 rhythm; holding place
   spends the same rhythm (41 in 15 minutes) at every size. **At 180 it tows the heaviest flow (18,200)
   1,000 units,** spending 92% of its charge, so level 2 stays 180. The tow warning stays true at every
   size, erring high by up to a third.
4. **Trips:** a chaotic flow's 0.8 million heat (median, 11f) is 4 Miner loads at 200,000, 2.6 at 300,000
   and 2.0 at 400,000; and 2.6 Tender trips at 300,000, 1.8 at 450,000 and 1.3 at 600,000.

## 1. Storage (Part 0, step 1)

**Method:** 11f's `loads.mts`: the 12 chaotic flows (rings of 5 and 6, triad flows in 4D and 5D, seeds
`geometrica-p2`, `measure-11d-1` and `-2`; 2,250 to 18,180), each alone at the game's laws with a Miner, a
Tender and the Mothership far off, the flow kept alive. `MODE=draw` for the Miner alone; `MODE=tender` sends
the Tender at half a Miner load, to stay alongside until its own store is full.

**The Miner filling** (coupling 1,200):

| Store | Full, its engines | Empty | Fill times (minutes) | Median | Held |
|---|---|---|---|---|---|
| 200,000 (11f) | 3.33 | 5.0 | 1.6 to 10.3 | 3.8 | 12 of 12 |
| 300,000 | 3.33 | 5.83 | 2.4, 3.0, 3.1, 3.9, 5.0, 5.7, 5.9, 6.0, 7.8, 8.8, 8.8, 15.4 | 5.9 | 12 of 12 |
| 400,000 | 3.33 | 6.67 | 3.3 to 20.6 (the weakest triad flow's motion ran out first) | 7.6 | 12 of 12 |

**The Tender filling beside it, then moving off** (warnings: the Tender's "can't" lines):

| Tender's store | Full, its engines | Moving off square to the path | Straight out |
|---|---|---|---|
| 300,000 | 3.5 | 3 of 12 | 0 of 12 |
| 450,000 | 3.5 | 4 of 12 | 0 of 12 |
| 600,000 | 3.5 | 2 of 12 | 0 of 12 |

The traced case (a ring of 5 at 10,750, 450,000): the full Tender took its load and moved off square to the
flow's path; it started ahead of the flow, so its straight line ran close past it, and it was dragged
("can't go further"). Straight out, the pull falls all the way. Its lowest share on the way in (down to 0.32)
is the approach, from where the script starts it, and no warning came of it.

## 2. The Anchor's charge (Part 0, step 2)

**Method:** `charge.mts`: a 24-cell at rest (the clock hold) or coasting at 0.75 (the place hold, 15
minutes), and tows of a ring of 5 at 10,900 and at 18,200 over 600 and 1,000 units, each sighting weighed,
the Anchor's charge set to 60, 120 or 180.

| Charge | Clock hold empties | Place hold, 15 minutes |
|---|---|---|
| 60 | 125 s | 68% (41 rhythm) |
| 120 | 245 s | 34% (41 rhythm) |
| 180 | 365 s | 23% (41 rhythm) |

| Flow | Distance | 60 | 120 | 180 |
|---|---|---|---|---|
| 10,900 | 600 | dry at 127 s, 377 along (warned 182%) | arrived, 73% (no warning) | arrived, 49% |
| 10,900 | 1,000 | dry at 135 s, 426 along (warned 243%) | arrived, 93% (warned 121%) | arrived, 62% |
| 18,200 | 600 | dry at 98 s, 159 along (warned 244%) | dry at 204 s, 566 along (warned 122%) | arrived, 71% |
| 18,200 | 1,000 | dry at 98 s, 160 along (warned 325%) | dry at 193 s, 718 along (warned 162%) | arrived, 92% (warned 108%) |

## Not measured, and why

- **Whether the upgrades are worth their price in play:** playtest items 10 and 11.
- **A Tender whose way in passes close to a heavy flow:** ships fly straight, as any ship does (11f's
  finding); unchanged here.

## Scripts and raw results

Working copies in `C:\Users\orion\AppData\Local\Temp\claude\s\652820785640\scratchpad\p11h\` (cleared on a
reboot), raw results in its `out\`.

| Script | Measures |
|---|---|
| `loads.mts` (11f's, with `MINER_CARRY`, `TENDER_CARRY`, and `CLEAR=radial` for the straight-out candidate) | 1 |
| `charge.mts` | 2 |
