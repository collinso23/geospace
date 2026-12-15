# Instruments, evidence, and rules

Every reading is computed from the hidden object's real mathematics. Noise is seeded.
Every way a reading can mislead has a cause the player can learn, and the evidence
reports it in plain words.

## Hidden objects (the recipe: `src/content/recipes.ts`)

Every object is a body of a rule family (`src/sim/ruleFamilies.ts`): a rule and a few numbers. A
sector draws them through its **recipe**: each entry is a family with each number fixed or in a
range on its grid, drawn once per object (natural variation, so what it weighs never names its
kind). An object's hidden identity is its family and its numbers; a confirmed discovery reveals
the rule and its numbers. Sector 01's recipe:

| Family (rule) | Objects | Told apart by |
|---|---|---|
| Mirrors (Wythoff's construction), turning in two planes | 5-cell (5/10), 16-cell (8/24), tesseract (16/32), 24-cell (24/96) | counting points and edges in a **clean** shadow |
| Mirrors | the rectified tesseract (32/96), no name: confirmed by description; half as likely | its counts, one edge length, every corner alike |
| Ring (the Lorenz-96 rule) | rings of 5 cells (F 8.35–8.7, λ≈0.7: below about 7.9 the ring of 5 falls into a periodic window) and 6 (F 7.6–8.4, λ≈1.1) | dimension; divergence |
| Winding paths, two phases | a torus in ℝ⁵, and in ℝ⁶ with a faint sixth direction (~2% of the strongest) | a **deep** scan hears the sixth direction |
| Winding paths, one phase | a loop (a knot lifted into ℝ⁵), period 36–44 s | watching **longer than 44 s** before capturing |
| Triad flows (energy traded three at a time) | chaos with 4 parts and with 5, each world drawing its own numbers; half as likely | dimension; divergence (chaos in 5D is also the ring of 5: only a confirmed discovery's revealed rule tells them apart) |
| Shrinking maps (the chaos game), turning in two planes | a self-similar cloud in 4D and one in 5D, each world drawing its own (a simplex or a cross, parts 0.35–0.4 the size in 4D and 0.25–0.3 in 5D, twisted 0–90°); half as likely | dimension; its parts and their size, from a shadow where they stand apart, and so the dimension it fills |

**The check at spawn** (`src/sim/spawnCheck.ts`): an object's numbers are drawn again (up to 8
times, then its entry's middle numbers) unless it holds together, moves (so it has weight), spans no
more than 8 directions, and shows a clear view from one of 24 angles. A triad flow is asked more
(`src/sim/flowJudge.ts`), drawn up to 100 times, then its entry's base: chaos at every probe over the
next 10 minutes (λ above 0.25; the probe's line is 0.12), every direction at least 2.5% of the
strongest (a deep scan hears 1%), settled, a path that comes near itself at no more than one of 11
moments, clear from 18–55% of 24 angles like the rest, and no heavier than the ring of 5. A cloud is
drawn again (up to 24 times, then its entry's base) until its parts stand apart from 18–55% of 96
angles: a cloud never changes shape, so its share is measured closely. After every
object has appeared once, objects are picked by their entry's weight.

## Instruments

**Spatial Analyzer** (Witness Frame)
- **Scans:** `SCAN_MODES` gives each depth's time and standoff: a `deep` scan is closer and longer than a `quick` one.
- **Method:** the object's cloud is sampled through a seeded 8D sensor embedding, with noise
  σ = √λ_max · 0.045 · (2 − q) · √(10/t), then PCA is run.
- **What counts as a direction:** an eigenvalue that clears max(1%, 9σ²/λ_max).
- **Sensitivity:**
  - A deep scan reaches full sensitivity (1%).
  - A quick scan can't hear anything under ~3%: it can't count a fainter direction.
- **Ruling out** (real science: ruling a signal out is easier than detecting it): an unheard
  direction louder than a quarter of the floor sits **at the edge of hearing**. When that edge is
  at or under 1% (the floor under 4%, which a quick scan on station meets), any direction of 1%
  or more would have shown there. So a scan with nothing at the edge has **ruled out** a missed
  direction, and its count is good, quick or deep. Measured on stand-in objects with a hidden
  1–2% direction, 200 noise draws at each quality from 1 to 0.5: never once did such a
  direction slip under the edge (`tests/quickscan.test.ts`). A scan too noisy (far off, pulled
  off station) can't rule out, and says so.

**Parallax pair** (two scouts, baseline 70)
- **Positioning:** a survey moves the pair from view to view (azimuth, elevation, roll). At each
  one the pair calibrates for `CALIBRATE_SECONDS` s, then goes live. Nobody aims it by hand.
- **Survey** (`projectionScan`, `src/sim/instruments/survey.ts`): the pair finds a clear view by
  itself, reading only the clarity meter, twice a second, as a player would.
  - **The search:** a view that stays below `CLEAR` for its look (`SURVEY.quick.lookSeconds` s quick, `SURVEY.deep.lookSeconds` s deep) gives way to
    a neighbour of the warmest view so far: roll first (the scouts barely move), then azimuth,
    then elevation, 0.6 rad apart. It keeps going the way that got warmer; when every neighbour
    is colder the steps halve; below 0.15 rad it jumps a third of a turn round.
  - **A clear view:** a shape is captured at once. A path is captured at once on a *quick*
    survey (weak: watched too briefly); a *deep* one watches it `WATCH_SECONDS` s, then waits up to 10 s
    more for a clear moment.
  - **It ends** at the first good reading (a quick one at its first clear capture), or, out of
    views (quick 4, deep 10), by going back to the clearest view it saw and capturing that, weak
    with its reason.
  - **Memory:** a later survey of the same sighting starts from the clearest view any survey
    there read. Nothing carries over to another sighting: each sits at its own hidden angle.
  - **Measured** (one object at a time, scouts 150 out, `sandbox` objects): quick 9–43 s; deep
    on a shape 9–88 s, on a calm path 56 s, on a chaotic flow 79–118 s. Every deep survey ended
    good; one quick survey of a 16-cell found no clear view in 4.
- **What the view does:** it rotates the object's hidden directions into the 3D shadow.
  - **Each sighting is turned its own way** in its space (a hidden orientation drawn when it
    appears, `sightingBasis`), so the same angles show two sightings of one kind differently,
    and a view learned on one says nothing about the next.
  - **Discrete objects:** projected points closer than 0.04 merge and are counted once.
  - **Clouds** (shrinking maps): every point shows. Points of two different parts closer than
    0.04 mark where the parts meet (`stacked`); which part a point is in never leaves the sim.
- **Clarity** (0..1) is measured against the shadow's own spacing, so the same reading means
  the same thing for a 5-point shape and a 24-point one, and the meter says nothing about
  which object it is:
  - **Discrete:** the closest pair of points, against the spacing that many visible points
    would have in that much room (the shadow's spread ÷ √points).
  - **Continuous:** the closest strands (5th percentile), against the typical gap between
    strands. Only strands that are truly apart in ℝⁿ count, so a path that really retraces
    itself isn't blamed on the angle.
  - **Clouds:** clear when every part stands apart (no two points of different parts within
    0.04), from 0.8 up to 1 as the narrowest gap widens to 0.08; where parts meet, 0.8 × the share
    of points standing clear of every other part, kept under 0.8, so the meter still warms and
    cools. Found on a grid, so it costs the same for thousands of points.
  - A view at **0.8 or more** is clear (`CLEAR` in `src/sim/instruments/projection.ts`).
    About one random view in three gets there for every object; see the table below.
- **Periodicity** uses only the trail watched since calibration began.
  - **From a clear view**, the pair follows the path and tells a true return from a near miss.
  - **From a crowded view**, it can follow a neighbouring strand instead. Strands closer than
    the typical strand gap × (1 − clarity ÷ 0.8) can't be told apart, so a near miss can
    look like a return. A crowded view can only make a path *seem to close*; a calm torus
    flow then passes for a loop. A good reading is never wrong
    (`tests/puzzle.test.ts`).
- **History:** twice a second while a pair works, the clarity is recorded with a view
  counter; snapshots carry the last `CLARITY_HISTORY.ticks` ticks (`LivePair.history`), drawn as the strip under the
  meter.

Share of random views that are clear, and of crowded views that mislead
(`npx tsx scripts/clarity-survey.ts`, 600 views each):

| Object | Clear | Crowded views misled |
|---|---|---|
| 24-cell | 41% | — |
| tesseract | 34% | — |
| 16-cell | 27% | — |
| 5-cell | 31% | — |
| Lorenz-96, N=5 | 33% | 2% |
| Lorenz-96, N=6 | 38% | 0% |
| torus flow, 5D | 25% | 33% |
| torus flow, 6D faint | 27% | 52% |
| periodic loop | 46% | 0% (it truly closes) |

- **At the edge of hearing:** an unheard direction louder than a quarter of the bar marks the
  scan weak ("there may be one more"). Pure noise sits near 0.1% of the strongest direction; a
  faint direction drifting in step with others over the listening window, from 0.4%.

**Gravimeter** (weighs; not used by the rules)
- **Method:** from `GRAVIMETER.standoff` beyond the surface it cuts its engines and falls `GRAVIMETER.fallShare` of the
  way in, or for `GRAVIMETER.fallSeconds` s (a rough mass from ½at²), then burns once into a circular orbit for that mass
  and times one whole orbit: M = 4π²a³ / (G T²), a the mean of its nearest and farthest. Its
  motion is relativistic too, so a circle needs γ·v²·r = G·M: its burn and the formula both carry
  the orbit's γ (about 1.008 at a ring flow's station; light speed 100). It times the orbit by the
  world's clock, not its own, so a slow clock deep in the pull doesn't skew it.
- **Below zero** (build order step 10a): a sighting that weighs below zero pushes it outward, so the
  fall goes out and nothing orbits a push. Its weight is the middle of what each tick's ranging gave
  (the whole fall's ½at², taken a tick at a time, comes out several percent over for a fall that
  speeds up outward): within about 1% of the truth alone, below zero, weak, saying it pushes.
- **Ranging:** it ranges the sighting every tick (acceleration from three positions in a row,
  G·M = a·r², signed: toward it a pull, away from it a push); the spread of those sets the
  reading's ±, on the size of the weight.
- **What it weighs:** mass scale × size³ × the energy of its motion averaged over its first ten
  minutes (`src/sim/weight.ts`), so a weight holds steady however the motion surges and ebbs (a
  chaotic flow's energy swings ×1.5 to ×39), and every sighting of one object weighs the same.
- **Weak when:** the orbit would take over `GRAVIMETER.maxOrbitSeconds` s (the fall's mass stands), the orbit was
  lost, it pushes, or other masses (or the galaxy's rim) pulled or pushed there at over `GRAVIMETER.clean` of the
  sighting's own pull (the reason says how much of that was the player's own ships, whose pull
  the player can work out anyway), or the value lies within twice its ± of zero, so its sign
  isn't sure (rules v53).

**Gravimeter's sounding** (`sense`, build order step 9b; not used by the rules)
- **Method:** to a point and to rest, then a drift of `GRAVIMETER.sense.seconds` s on its own clock with its engines off.
  Each tick it ranges its own fall (three positions in a row) and takes away what the known masses
  give there: found sightings at their weighed values (below zero for one weighed so), every ship
  at its known weight, and inside the galaxy's rim its pull as the galaxy's law gives it, without
  the thin places nobody has charted (their velocity change under light speed, as its own). A
  sounding there is marked `rim`; at a thin place it reads what is left over. How gravity is mapped by tracking a
  spacecraft in free fall (GRACE, GRAIL), and how Uranus's drift pointed Le Verrier at Neptune.
- **The reading:** what is left, averaged: a direction, a size and an error. The error is the
  floor (`GRAVIMETER.sense.floor` units/s², what its ranging tells apart from nothing over the drift) with each
  weighing's own ± as it carries to there (G·σ/r²). At twice its error or more it is unexplained:
  whatever gives it lies along its line, ahead if it pulls, behind if it pushes; one sounding can't
  tell which. Found sightings with no weighing are named: their pull is in what is left. A
  Nullspace sighting is never counted as known.
- **Reach:** the heaviest hidden bodies read from beyond 2,000 units, a light one from about 250 (measured).
- **The fix** (`src/sim/unseen.ts`, from the soundings alone): soundings within `UNSEEN.window` s of a
  group's first are read together. The two unexplained ones whose lines cross most squarely set
  the place (where the lines come closest) and the strength (each one's size × its distance²);
  every sounding in the group must read what that predicts, within its own error and a body that
  moved at most `UNSEEN.steady` units/s. Two give a fix, another that fits confirms it, and any that doesn't
  means they disagree. The place's ± allows `UNSEEN.drift` units/s of motion over the group (as of its newest
  sounding); the weight is given as a range. A push is a body in Nullspace, or a sighting of
  negative weight nobody has found (a ship sent there finds it if it is in our space); a pull is a
  sighting nobody has found.

**Gravimeter's rim sounding** (`soundRim`, build order step 10b; not used by the rules)
- **Method:** out along the way given (its own bearing from the centre if none) until it feels the
  rim pull it back (over `GRAVIMETER.rim.contact` unit/s²), back to rest `GRAVIMETER.rim.standoff` inside, then a throw outward at its top speed
  (20, never more than 0.6 of the rim's escape speed, so it never leaves) with its engines off,
  stepped finely as every ship is in the rim. It ranges its climb and its fall back, as a
  rise-and-fall gravimeter times a mass thrown up. It gives up after `GRAVIMETER.rim.maxSeconds` s out with no rim.
- **The reading:** at its highest point the throw's energy, (γ − 1)c², is the rim's height there,
  and the pull it feels is the rim's slope. By the rim's law (a smootherstep across its width) their
  ratio says how far across the width it climbed, and from that where the rim begins that way and
  how deep it is, given as the speed that would just leave there, ± `GRAVIMETER.rim.sigma` units/s (its ranging).
  Under 0.975 of the rim's usual escape speed (39 for Sector 01's 40) it is a thin place.
- **What it sends:** the way, where the rim begins (the distance and the point), the escape speed
  and its error, thin or not, the throw's speed and how far it climbed. Never the rim's width or
  depth, nor where its thin places are.
- **Measured:** the truth at full depth and at a thin place's centre (40.00 and 31.77), and where
  the rim begins within 0.5. From the centre of Sector 01 a sounding takes about 3 minutes (measured).

**Dynamics probe** (Flow Probe; its range and time: `KINDS.flow_probe.stats`)
- **Exponent:** Benettin's largest Lyapunov exponent, plus noise.
- **Regime:** chaotic if λ̂ > 4σ, neutral if |λ̂| < 3σ, ambiguous otherwise.
- **Rigidity:** the change in pairwise distances between parts.
- **Swing:** how much the energy of its motion swung through the watch, the 95th over the 5th
  percentile (1 for a rigid turn). Its weight doesn't swing with it; this is where that clue lives.

## The path ahead (build order step 10c, Part 5)

A dashed line from the selected sighting: where it will coast over the next `PATH_AHEAD.seconds` s, or a
riding pair's course to the point chosen. It is worked out from what the player knows, never the
truth (`src/sim/pathAhead.ts`): the sightings weighed, at their weighing, each moving as seen; every
ship at its stated weight (a Mothership with what is docked in it), moving on as it moves now; and
the rim only where a rim sounding within 10° says where it begins and how deep it is. A sighting's
own weight doesn't change how it falls, so it needn't be weighed. Its notes name what is left out:
sightings found within `PATH_AHEAD.near` of the way but not weighed, and a rim not sounded where the way goes
far out (past `PATH_AHEAD.farOut` × where sightings arrive). Where everything is known it agrees with the sim to
within a unit over that span, a sighting leaving through a sounded rim and one turned back
by it included. Anything unfound (Nullspace among it) isn't in it.

## Tides

A close pass heats both bodies (`src/sim/physics.ts` `tidalPass`), a fly-by or a body falling to and
fro through another: passing near another, a body's near side is pulled harder than its far side,
and the stretch puts heat into its own motion.
- **When a pass counts** (`closePass`, build order step 10a): a body on a bound orbit that stays
  outside both bodies is heated once an orbit, as Kepler's equation puts its nearest point inside
  the tick, and only by the share its distance changes, (1 − (r_near/r_far)³)²: a round orbit takes
  almost nothing (real tides squeeze only as the distance changes), and below a share of 0.001
  nothing at all. A fly-by or a fall through a body (inside a ball the pull isn't Kepler's) counts in
  full at its closest approach along a straight line within the tick.
- **How much:** Spitzer's tidal shock, (4/3)·G²·M²·m·⟨r²⟩ / ((b² + R²)²·V²), with ⟨r²⟩ = 3/5·size²,
  less for a slow pass past a body whose own motion is fast: × (1 + x²)^(−3/2) (Weinberg 1994; Gnedin
  and Ostriker 1999).
- **Where it goes:** its internal energy (its weight by the weight law × size² × the energy of its
  motion × pace²) grows by the heat, so its own motion runs faster, its pace up by the square root.
  The heat weighs ΔE/c² (`heatedMass`): at light speed 100 a light body whose motion runs twice as
  fast weighs a few percent more. What it is and how it reads stay the same: its dimension, shadow
  and chaos rate (in its own time) don't change; how fast it visibly moves does, and its weight a
  little.
- **Who pays:** the pair's motion past each other. Momentum (m·γv) is kept, and the motion's energy,
  every pull and both internal energies add up to what they were; heat the motion can't pay for is
  cut to fit. Since heat weighs only ΔE/c², and light speed is kept well above the deepest pull,
  weight gained deep in a pull never pays for more heat than it cost: nothing runs away.
- **Falls are caught:** a body falling to and fro through a heavier one loses a little of its swing
  to heat on every pass (tidal capture: Fabian, Pringle and Rees 1975). Once its whole swing stays
  inside the other, it is heated no more: inside a uniform ball the tide is the same everywhere
  (`deep-fall`: caught in about 10 minutes, swinging 14 units out, its motion 5.7× as fast).
- **Counted as a change** once its own motion runs 5% faster, or its weight has moved 1% (beyond a
  weighing's own error), since its last change. Only a weight change marks a reading; no other
  depends on how fast its motion runs. It names the other body only if that one has been found.
- **Not on a negative weight:** its motion's energy is below zero, and real physics gives no clear
  answer, so tides leave it (and what passes it) alone.
- **How often:** in today's sector (8 worlds × 2 hours), 50 to 56 heated passes an hour, 214 of 501
  sightings heated; at the 90th percentile a pass's share of heat is 0.28 and a sighting's pace
  growth ×1.13; the largest ×9.8, light sightings caught falling through a heavyweight.

## Readings from before a change

An anomaly can change during its life (`World.noteChange`). The honest record keeps every change,
but the player learns of one only through their own ships. If a ship sees it (within its detection
range of the surface, or at work on it), each reading the change touched is marked `changedSince`:
kept, shown "before the change", left out by the rules (`freshEvidence`), and replaced by any fresh
reading whatever its confidence (`better`). A confirmed discovery is dated, never cleared. Work in
progress that would mix before and after starts again: a weighing goes back to its approach, a scan
or probe starts its watch again, a survey starts afresh. A change no ship sees leaves no mark: the
readings keep their age, as every reading does.

## Evidence grades

Each slot keeps its best reading: good beats weak, then higher confidence wins.

| Slot | Good when | Otherwise (weak), with reason |
|---|---|---|
| Dimension | nothing sat at the edge of hearing and the scan could rule out a missed direction (any deep scan; a quick one on station) | "a direction sat at the edge of hearing … a deep scan can tell" / "a scan this noisy can't hear directions fainter than X%, nor rule them out" |
| Shadow, discrete | no points overlapped and clarity ≥ 0.8 | "some points overlap from this angle" (never how many) / "parts nearly overlap" |
| Shadow, cloud | every part stands apart (clarity ≥ 0.8) | "its parts meet from this angle — one may hide in another" |
| Shadow, continuous | clarity ≥ `CLEAR`, watched ≥ `WATCH_SECONDS` s, **and** not too close to call | "watched for only N s — a slow loop may not have come back around" / "strands crowd from this angle — the path can seem to close" / "the path almost closes: too close to call whether it returns" |
| Dynamics | the regime is not ambiguous | "drift and noise were too close to call" |

A discrete shadow is counted as seen: points that overlap are one corner. Lengths are true for
corners told apart (the pair's parallax gives depth): the edge lengths, whether every corner has
the same edges of the same lengths, and every distance between corners (the shape's fingerprint).
So a good shadow, where nothing overlaps, reads every corner, edge and distance exactly.

A cloud's shadow is counted as seen too: its **parts** (the biggest copies of the whole), parts that
meet counting as one. Where every part stands apart, none can hide in another, and parts seen apart
are apart in truth (a shadow never moves points apart). So the pair reads each part's true size
against the whole's, and the dimension the cloud fills follows exactly: log parts / log(1/size)
(Moran 1946, Hutchinson 1981), which needn't be whole (5 parts at 0.4 fill 1.76 dimensions).

A flow's shadow says whether its path **closes** (its closest self-repeat at or under 0.05) or
**never repeats**. That number carries the pair's error, always upward and never more than 3σ
(σ = 0.01·(2 − quality)): a reading at or under the line is truly under it, one more than 3σ above
is truly above it, and one in between is **too close to call** (graded weak).

## Facets and verdicts (`src/sim/classify.ts`)

Every measured property is a **facet** with its own tier: confirmed when every reading it rests on
is good, provisional otherwise (with the reasons).

| Facet | Value | From |
|---|---|---|
| dimensions | 0–8 | dimension |
| form | rigid shape · shifting shape (corners that move against each other) · flow · cloud | shadow, motion |
| corners, edges | counts as seen | shadow (discrete) |
| edgeLengths | how many different edge lengths | shadow (discrete) |
| sameCorners | every corner has the same edges, of the same lengths | shadow (discrete) |
| distances | how many different distances between corners | shadow (discrete) |
| parts | a cloud's parts, as seen | shadow (cloud) |
| partSize, fillDimension | each part's size against the whole's, and the dimension it fills (only when the parts stand apart) | shadow (cloud) |
| motion | turns rigidly · closes on itself · never repeats · chaotic · corners shift · too close to call | motion, and the shadow for flows |
| divergence | λ | motion |

A verdict names facets only where a real name exists:

| Rule | When |
|---|---|
| regular-polytope | a rigid shape whose counts, single edge length, alike corners and distances all match a regular shape in that dimension (`src/sim/shapeNames.ts`: polygons, the Platonic solids, the six 4D shapes, and the simplex, cube and orthoplex in 5D and up) |
| described-shape | any other rigid shape, described by what was measured ("a rigid 4D shape: 64 corners, 192 edges, one edge length, every corner alike") |
| shifting-shape | corners that move against each other |
| chaotic-flow · quasi-periodic-flow · periodic-orbit | a flow that is chaotic · calm and never repeats · calm and closes on itself |
| described-flow | a flow whose motion was too close to call |
| self-similar-cloud | a cloud of points: "Self-similar cloud · 4 dimensions · 5 parts at 0.40 · fills 1.76 dimensions" |
| at-rest | no directions heard |

- **Provisional:** some slot is weak. The verdict is plain words only ("a rigid 16-point shape"),
  comes with facts as seen and the reasons it could mislead, has no reveal, and **can be wrong**.
- **Confirmed:** the dimension, shadow and motion readings are all good. The verdict gives the
  real name (or the full description), the reveal and the verse. With good evidence every
  reading is true, so **a confirmed verdict is never wrong**. If it overturns an earlier
  provisional reading, the discovery records `revisedFrom`.
- **Kind:** a confirmed discovery's `kind` is what the instruments can tell apart, as one string
  (for shapes: dimensions, counts, lengths, alike corners and the distances between corners; for
  clouds: dimensions, parts and their size, so two clouds told apart only by their twist share a
  kind). The
  first confirmation of a kind in the world is marked `firstOfKind`.
- **Inconsistent:** readings that cannot all be true of one thing (rigid and chaotic at once). The
  event says which, and to measure again. A path that closed within the watch beside a chaotic
  probe is no contradiction: a chaotic path can come back near itself for a while, and the probe
  says it is chaotic.

## Sightings and the logbook (`src/sim/logbook.ts`)

- **Sightings:** a sector holds objects from its recipe, some sighted more than once. Each
  sighting has a fresh non-sequential id, its own place, size (±15%) and phase. Its hidden
  identity never leaves the server, and sightings are named in the order they are found.
- **How long one lasts** (build order step 10a): its drawn lifetime (`LIFE_01.lifetime` in Sector 01, ± `LIFE_SPREAD`)
  × (|weight| ÷ 100)^0.1, so a heavy flow lasts 1.3 to 1.7 times a light shape, and within a class
  the weight moves a life less than its spread: a ring that empties slowly hints at a weight.
- **Fed by what it holds** (the refill, rules v43; `src/sim/orbits.ts`): each sighting it holds in a
  true orbit halves how fast its clock drains, and with three or more its clock runs back up, empty
  to full in `FEED.refillSeconds` s of its own time, never past full (the same share for every weight). A
  companion is one whose centre it is by Laplace's sphere-of-influence test, bound to it as a pair,
  the nearest point of that orbit outside both bodies: a fall through it doesn't count, nor a
  negative weight either way, nor anything across the layers, nor a ship. Physics says what is
  bound and in orbit; what that does to a clock is a game rule on top of a game rule (nothing in a
  family's maths wears out). Unfound companions count, so a slowed ring is a clue. Measured in
  Sector 01 (8 worlds × 2 hours): heavyweights live 1.17 times their drawn life at the median, the
  longest 3.25; none lasts for good unaided; a core kept with three companions stays full.
- **Below zero:** now and then (`LIFE_01.negative`: a share of Sector 01's arrivals in our space, and how many at most alive; 4% and
  one before the step 10 playtest) a sighting
  weighs below zero, drawn apart from everything else, so its id, place and object are as any. The
  sign is the sighting's, not its object's: the logbook links by object as ever, and only a
  weighing tells it.
- **Entries:** each sighting starts in an entry of its own. `link` files it under another
  entry, which is the player's guess that both are one thing; `unlink` undoes that.
- **Confirmed sightings file themselves:** when two sightings are both confirmed as the same
  object, the second one's entry merges into the first one's (event `auto_linked`), bringing
  the player's own guesses along. A sighting confirmed as something else than an entry-mate
  gets an entry of its own (`auto_split`). Links that a confirmation already rules out are
  refused. Not a command: replays re-derive it. "Something else" means a different kind, or one
  kind whose revealed rules differ: no reading tells two objects of one kind apart, but a confirmed
  discovery reveals the rule that made it. In Sector 01 each kind is one object except chaos in 5D
  (the ring of 5, or the triad flow in 5D), so this reveals nothing the two confirmations didn't.
- **Pooling:** an entry shows the best reading per slot across its sightings, and a
  plain-words verdict from them that is always provisional. A **confirmed** verdict still
  needs one sighting's own evidence, so a wrong link can never produce a wrong confirmation.
- **Contradictions:** two good readings in one entry that disagree (directions, shadow counts,
  edge lengths or alike corners, kind of shadow, motion) are flagged. Good readings are never
  wrong, so the link is.
- **Filters:** the Entries tab's filter row (dimensions, form, motion, corners, confirmed only,
  first of its kind) and `geometrica.findDiscoveries` use one rule (`src/shared/facets.ts`). An
  entry matches through its confirmed discoveries, or else through its pooled facets.
- **Counts:** seen = entries, completed = entries with a confirmed sighting.

## Field guide (`src/sim/fieldGuide.ts`)

Notes unlock from the player's own history, mostly from being misled and then corrected. A
quick scan that missed a direction a deep scan heard, a count that grew from a cleaner view,
a short watch overturned by a longer one, a "return" from a crowded view that a clear one
showed false, a link that contradicted itself. Each note quotes
the player's data and cites the observations, and never states a threshold. Pages:
Dimension, Shadow, Dynamics, Sightings (heavier lasts longer, held in orbit, among others), Forces (a reading
pulled off station, a first weighing, a weight below zero, a sighting turned back far out, a clock
that ran fast, a first unexplained sounding, a confirmed push: Nullspace or an unfound negative
weight).
