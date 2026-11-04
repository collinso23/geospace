# After the v20 playtest: Anchors that hold (v21), sightings turned their own way (v22), quick scans (v23)

> **Status (2026-11-03):** built. v23 (quick scans) is the last commit, so it can be reverted on
> its own. Copied from `~/.claude/plans/anchors-orientation-quick-scans.md`; if they
> differ, the newer one wins. See also `GAME_01_BRAINSTORM.md` › *v20 playtest and the holds*.

## Context

From the operator's v20 playtest and the questions it raised:
- **"Does the survey pre-guess the angle?"** No leak: it starts from the approach direction and
  then reads only the clarity meter. It so often succeeds on its first view because shapes turn:
  a 3–5 s look gives a turning shape several chances (60–100% of first views come clear for
  rigid shapes, against about 1 in 3 instants). But measuring this found a real flaw: every
  sighting of a kind sat in **the same orientation** (the shadow was cast from the object's own
  fixed coordinates), so a view clear for one torus flow was usually clear for the next
  (57–70% agreement, against about 12% by chance). The claim recorded earlier, that each
  sighting sits at its own hidden angle, was wrong for the shadow.
- **Anchor tests the operator can watch** (lab scenarios that are also tests): several Anchors
  on one sighting, and Anchors with other masses around. Probing them first found that **an
  Anchor holding against any steady outside pull burned its charge in 70–115 s**, while the
  sighting itself was held still.
- **Quick scans:** the operator agreed that a quick scan may read good when it can rule out a
  faint direction (real science: ruling out is easier than detecting). Built last, as its own
  commit, so it can be reverted after testing.

Lifetimes unchanged (the operator's call). Each change in outcomes is its own commit and rules
bump; one fresh world at the end.

## v21: Anchors hold against other masses · done (7ba2ccc)

**Four new lab scenarios, each with a new `holds` check** (the Anchor is still holding at the end):

| Scenario | What it shows |
|---|---|
| `anchors-share` | two Anchors share one flow |
| `anchor-neighbour` | one Anchor, a free flow 1,500 out that slowly falls in |
| `anchors-apart` | two pairs, 2,000 apart, each allowing for the other flow |
| `anchors-pull` | two pairs, 1,000 apart, pulling hard on each other |

**What fixed it, found by measuring every combination** (scratch scripts in the session):
- **The outside pull, averaged over 20 s** (`ANCHOR.outside`). A chaotic flow's mass rises and
  falls by a quarter within seconds, so a neighbour's pull wobbles; the hover distance followed
  it at 6–9 units/s, faster than the Anchor could match from rest, so it fell behind and lunged
  at full thrust.
- **What it wants, smoothed over 3 s** (`ANCHOR.smooth`): its own pull nudges the sighting, which
  changed what it wanted, which moved its hover point, tick after tick.
- **Anchors on one sighting share the work:** none counts another's pull as a mass to fight, and
  each gives its share. Without this, two Anchors ended in a tug of war, both as close in as
  allowed, at full cost.
- **No more dive for a big turn.** "A big turn is made close in" only ever acted when the needed
  pull was small, and close in it pulled about five times too hard the wrong way.

**Tried and dropped:**
- telling the steering where the hover point is heading (worse in every combination);
- a gentle close-in zone for all ships' steering (no measurable effect, so left out);
- a dead zone for the hover point (it then jumped, and the chases cost more);
- slower or longer smoothing of everything (cheap, but the flows drifted to 0.3–0.7 units/s).

**Result** (300 s each; every Anchor still holding):

| Scenario | Held sighting's top speed after 60 s | Charge left | Mean strain |
|---|---|---|---|
| `gravity-tractor` | 0.084 | 0.58 | 0.09 |
| `anchors-share` | 0.163 (two circling pulls sometimes line up) | 0.64 each | 0.08 |
| `anchor-neighbour` | 0.008 | 0.59 | 0.09 |
| `anchors-apart` | 0.009 and 0.039 | 0.54 and 0.43 | 0.10–0.12 |
| `anchors-pull` | 0.012 each | 0.47 each | 0.12 |

Before the fix, every Anchor in the four new scenarios let go after 63–115 s.

## v22: each sighting turned its own way · done (5c68532)

- `AnomalyRuntime.frame`: an n×n orthogonal matrix drawn per sighting (`forkRng(seed, 'frame/' + id)`).
- `sightingBasis(frame, view)` (`projection.ts`) passes the view's angles through it, at all three
  places a shadow is cast: the meter (`viewClarity`), `capture`, and the live view (`visibility.ts`).
- **Measured:**
  - The same views now agree across sightings at about chance: 5–15% for seven of nine kinds.
    The torus flows keep a little (23% and 38%).
  - A random view is still clear 23–41% of the time.
  - Per sighting, the share of clear views is spread as before (worst 13–33% per kind), except
    one unlucky torus flow at 5%; a survey of that one ends weak more often, and says so.
- **Tests that leaned on one particular view** now pick it knowingly:
  - the stacking test turns its 24-cell to its plain pose;
  - the survey's out-of-views test uses a torus flow that misses (rigid shapes now never miss a
    quick survey: 0 of 30 each);
  - the careful test agent scans deep again when a direction sits at the edge of hearing, and
    swaps a view that crowds as a path fills in, as the game tells a player to.
- The spin preview's own orientation (lab only, finite light speed) is left as it was.

## v23: quick scans can read good · done (the last commit; revert it alone if wanted)

- **The rule:** a scan's count is good when nothing sits at the edge of hearing **and** that edge
  (a quarter of the floor) is at or under 1%, so any direction of 1% or more would have shown
  there: it is ruled out. The same bar a deep scan meets.
  - `SpatialReading.rulesOut`, carried on the observation;
  - grading in `World.finishScan`;
  - a quick scan's chronicle says "nothing fainter stood out".
  - Otherwise it stays weak and says why: something at the edge ("a deep scan can tell"), or too
    noisy to rule out.
- **Measured honesty:** on stand-in objects with a hidden 1–2% direction, 200 noise draws at each
  quality from 1 to 0.5, such a direction never once slipped under the edge. `tests/quickscan.test.ts`
  keeps that as a property test, with world tests for a 16-cell (good) and the faint torus (weak,
  "deep scan").
- **In the sandbox** (five sightings each), quick scans read good on every object except:
  - the faint torus: weak every time, correctly;
  - one 16-cell: a noise blip at the edge, honest caution.
- **The demo session now confirms its 24-cell** on rushed evidence (quick scan, quick survey,
  probe), and its flow stays provisional (watched too briefly). The demo tests say so; the
  no-leak test checks everything sent before the confirmation.
- **Docs:** `INSTRUMENTS.md` (sensitivity, ruling out, the grades table), the Ships page, agent
  help, the Scan tooltips.

## Progress (2026-11-03)

- v21 (7ba2ccc) and v22 (5c68532) built, each through the pre-commit hook; records (721b6ae).
- v23 (quick scans) is the last commit, with its own docs and this section. **To take it out:**
  revert that commit's code and docs as a new rules version, v24, with its own golden entry. A
  plain `git revert` is refused by the replay guard, by design: it would delete a committed entry,
  and undoing an outcome change is an outcome change too.
