# Instruments, evidence, and rules

Every reading is computed from the hidden object's real mathematics. Noise is seeded.
Every way a reading can mislead has a cause the player can learn, and the evidence
reports it in plain words.

## Hidden objects (catalogue: `src/content/catalog.ts`)

| Family | Objects | Told apart by |
|---|---|---|
| Rigid regular 4-polytopes (double rotation) | 5-cell (5/10), 16-cell (8/24), tesseract (16/32), 24-cell (24/96) | counting points and edges in a **clean** shadow |
| Chaotic flows | Lorenz-96 N=5 (λ≈0.5), N=6 (λ≈1.1), F=8 | dimension; divergence |
| Calm, never repeating | quasi-periodic torus flow in ℝ⁵, and in ℝ⁶ with a faint sixth direction (~2% of the strongest) | a **deep** scan hears the sixth direction |
| Calm, closed | periodic orbit (a knot lifted into ℝ⁵), period 40 s | watching **longer than 40 s** before capturing |

## Instruments

**Spatial Analyzer** (Witness Frame)
- **Scans:** a `quick` scan takes 10 s from a standoff of 90; a `deep` scan takes 25 s from a standoff of 30.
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
  one the pair calibrates for 3 s, then goes live. Nobody aims it by hand.
- **Survey** (`projectionScan`, `src/sim/instruments/survey.ts`): the pair finds a clear view by
  itself, reading only the clarity meter, twice a second, as a player would.
  - **The search:** a view that stays below 0.8 for its look (quick 3 s, deep 5 s) gives way to
    a neighbour of the warmest view so far: roll first (the scouts barely move), then azimuth,
    then elevation, 0.6 rad apart. It keeps going the way that got warmer; when every neighbour
    is colder the steps halve; below 0.15 rad it jumps a third of a turn round.
  - **A clear view:** a shape is captured at once. A path is captured at once on a *quick*
    survey (weak: watched too briefly); a *deep* one watches it 50 s, then waits up to 10 s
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
- **Clarity** (0..1) is measured against the shadow's own spacing, so the same reading means
  the same thing for a 5-point shape and a 24-point one, and the meter says nothing about
  which object it is:
  - **Discrete:** the closest pair of points, against the spacing that many visible points
    would have in that much room (the shadow's spread ÷ √points).
  - **Continuous:** the closest strands (5th percentile), against the typical gap between
    strands. Only strands that are truly apart in ℝⁿ count, so a path that really retraces
    itself isn't blamed on the angle.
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
  counter; snapshots carry the last 30 s (`LivePair.history`), drawn as the strip under the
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
- **Method:** from 40 beyond the surface it cuts its engines and falls a twentieth of the way
  in, or for 10 s (a rough mass from ½at²), then burns once into a circular orbit for that mass
  and times one whole orbit: M = 4π²a³ / (G T²), a the mean of its nearest and farthest.
- **Steady:** it ranges the sighting every tick (acceleration from three positions in a row,
  G·M = a·r²); a spread over 12% means the pull rose and fell.
- **Weak when:** the orbit would take over 4 minutes (the fall's mass stands), the orbit was
  lost, or other masses pulled there at over 5% of the sighting's own pull.

**Dynamics probe** (Flow Probe; range 30; 20 s)
- **Exponent:** Benettin's largest Lyapunov exponent, plus noise.
- **Regime:** chaotic if λ̂ > 4σ, neutral if |λ̂| < 3σ, ambiguous otherwise.
- **Rigidity:** the change in pairwise distances between parts.

## Evidence grades

Each slot keeps its best reading: good beats weak, then higher confidence wins.

| Slot | Good when | Otherwise (weak), with reason |
|---|---|---|
| Dimension | nothing sat at the edge of hearing and the scan could rule out a missed direction (any deep scan; a quick one on station) | "a direction sat at the edge of hearing … a deep scan can tell" / "a scan this noisy can't hear directions fainter than X%, nor rule them out" |
| Shadow, discrete | no points overlapped and clarity ≥ 0.8 | "some points overlap from this angle" (never how many) / "parts nearly overlap" |
| Shadow, continuous | clarity ≥ 0.8 **and** watched ≥ 50 s | "watched for only N s — a slow loop may not have come back around" / "strands crowd from this angle — the path can seem to close" |
| Dynamics | the regime is not ambiguous | "drift and noise were too close to call" |

## Verdicts (`src/sim/classify.ts`)

| Rule | Evidence pattern |
|---|---|
| regular-4-polytope | 4 directions, discrete, equal edges, rigid, neutral, and the counts match a regular 4-polytope |
| chaotic-flow | continuous, never repeats, chaotic, not rigid |
| quasi-periodic-flow | continuous, never repeats, neutral |
| periodic-orbit | continuous, closes on itself, neutral |

- **Provisional:** a rule fits but some slot is weak, or a polytope's counts fit no regular
  solid. The verdict is plain words only ("a rigid 16-point shape"), comes with facts as
  seen and the reasons it could mislead, has no reveal, and **can be wrong**.
- **Confirmed:** every slot is good. The verdict gives the real name, the reveal and the
  verse. With good evidence every reading is true, so **a confirmed verdict is never wrong**.
  If it overturns an earlier provisional reading, the discovery records `revisedFrom`.

## Sightings and the logbook (`src/sim/logbook.ts`)

- **Sightings:** a sector holds objects from the catalogue, some sighted more than once. Each
  sighting has a fresh non-sequential id, its own place, size (±15%) and phase. Its hidden
  identity never leaves the server, and sightings are named in the order they are found.
- **Entries:** each sighting starts in an entry of its own. `link` files it under another
  entry, which is the player's guess that both are one thing; `unlink` undoes that.
- **Confirmed sightings file themselves:** when two sightings are both confirmed as the same
  object, the second one's entry merges into the first one's (event `auto_linked`), bringing
  the player's own guesses along. A sighting confirmed as something else than an entry-mate
  gets an entry of its own (`auto_split`). Links that a confirmation already rules out are
  refused. Not a command: replays re-derive it. In this catalogue each confirmed verdict
  names exactly one object, so this reveals nothing the two confirmations didn't.
- **Pooling:** an entry shows the best reading per slot across its sightings, and a
  plain-words verdict from them that is always provisional. A **confirmed** verdict still
  needs one sighting's own evidence, so a wrong link can never produce a wrong confirmation.
- **Contradictions:** two good readings in one entry that disagree (directions, shadow counts
  or kind, motion) are flagged. Good readings are never wrong, so the link is.
- **Counts:** seen = entries, completed = entries with a confirmed sighting.

## Field guide (`src/sim/fieldGuide.ts`)

Notes unlock from the player's own history, mostly from being misled and then corrected. A
quick scan that missed a direction a deep scan heard, a count that grew from a cleaner view,
a short watch overturned by a longer one, a "return" from a crowded view that a clear one
showed false, a link that contradicted itself. Each note quotes
the player's data and cites the observations, and never states a threshold. Pages:
Dimension, Shadow, Dynamics, Sightings, Forces (a reading pulled off station, a first weighing,
a sighting that coasted out).
