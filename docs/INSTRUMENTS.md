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
  - A quick scan can't hear anything under ~3%. It undercounts faint directions and reports
    that it couldn't hear them.

**Parallax pair** (two scouts, baseline 70)
- **Positioning:** `positionPair` holds a view (azimuth, elevation, roll). The pair calibrates
  for 3 s, then goes live. `capture` records the current shadow.
- **What the view does:** it rotates the object's hidden directions into the 3D shadow.
  - **Discrete objects:** projected points closer than 0.04 merge and are counted once.
    Clarity is the smallest separation divided by 0.12.
  - **Continuous objects:** clarity looks only at strands that are truly apart in ℝⁿ yet close
    in the shadow, so a path that really retraces itself isn't blamed on the angle.
- **Periodicity** uses only the trail watched since calibration began.

**Dynamics probe** (Flow Probe; range 30; 20 s)
- **Exponent:** Benettin's largest Lyapunov exponent, plus noise.
- **Regime:** chaotic if λ̂ > 4σ, neutral if |λ̂| < 3σ, ambiguous otherwise.
- **Rigidity:** the change in pairwise distances between parts.

## Evidence grades

Each slot keeps its best reading: good beats weak, then higher confidence wins.

| Slot | Good when | Otherwise (weak), with reason |
|---|---|---|
| Dimension | the scan reached full sensitivity (deep) | "a quick scan can't hear directions fainter than X%" |
| Shadow, discrete | no points overlapped and clarity ≥ 0.8 | "N points overlapped from this angle" / "parts nearly overlap" |
| Shadow, continuous | clarity ≥ 0.5 **and** watched ≥ 50 s | "watched for only N s — a slow loop may not have come back around" |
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
- **Pooling:** an entry shows the best reading per slot across its sightings, and a
  plain-words verdict from them that is always provisional. A **confirmed** verdict still
  needs one sighting's own evidence, so a wrong link can never produce a wrong confirmation.
- **Contradictions:** two good readings in one entry that disagree (directions, shadow counts
  or kind, motion) are flagged. Good readings are never wrong, so the link is.
- **Counts:** seen = entries, completed = entries with a confirmed sighting.

## Field guide (`src/sim/fieldGuide.ts`)

Notes unlock from the player's own history, mostly from being misled and then corrected. A
quick scan that missed a direction a deep scan heard, a count that grew from a cleaner view,
a short watch overturned by a longer one, a link that contradicted itself. Each note quotes
the player's data and cites the observations, and never states a threshold. Pages:
Dimension, Shadow, Dynamics, Sightings.
