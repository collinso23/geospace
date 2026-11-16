# Build order step 9a: Nullspace in the lab (two layers, negative weight, lab tools)

> **Status (2026-11-16):** a draft, saved for later: **not yet reviewed or approved, nothing built.**
> Saved as `~/.claude/plans/step9a-nullspace-lab.md` and copied to
> `design/GAME_01_NULLSPACE_PLAN.md` (if the two differ, the newer wins). The brainstorm's *Build order* › *Reshaped 2026-11-14* names step 9;
> the technical guide is `design/GAME_01_BUILD_ORDER_PLAN.md` › *Step 9*.

## Context

**What step 9 is:** a second, hidden layer beside the world (Nullspace) whose sightings push ours
where ours pull, found only by its effects; and, in the lab, rare true negative weight, which step
10's crossing between galaxies depends on.

**Why the lab first:** every part of it changes how things move, and the physics rule is to check
that in the lab before the operator judges it in play. The game stays exactly as it is through this
plan: **no rules change**, and the golden v36 entry must still pass.

**Agreed in discussion (2026-11-15 and 16):**
1. **Nullspace is the place:** a second copy of the same space, with the same coordinates and the
   same edge. It has no pull of its own.
2. **Nullspace sightings are the things in it:** the same kinds as ours, only pushing where ours
   pull. They attract each other.
3. **Negative weight is a third thing:** a visible body in our own layer whose weight is negative.
   It is not in Nullspace.
4. **The lab gets:** Nullspace on or off, Nullspace drawn (as the radius it occupies), Nullspace
   sightings drawn, and controls to test with.

## Choices in this plan (recommended; say if you'd rather otherwise)

1. **Step 9 is built in two plans.** This one (9a) is the lab stage. The game stage (9b: rare
   Nullspace sightings in play, the Gravimeter's `sense` order, rules v37, the playtest) gets its
   own plan after you have tried the lab, since what the lab shows will shape it. It is outlined at
   the end.
2. **Our layer is called Realspace** where the two are contrasted (my recommendation from the
   naming question; nothing else depends on the word).
3. **The lab tools are the seven from my "first version" list:** the push strength, a layer and a
   weight sign on Add and Selected, a layer view, a Nullspace group in Spawning, a pair maker and a
   totals readout.
4. **"As the game shows it" is the Realspace view,** not a separate box: one switch reads
   "Realspace (as the game shows it), Nullspace, both".
5. **Tides act across the layers** by the same formula (the stretch is real whichever way the pull
   points). If the energy book doesn't close in its scenario, they stay off across layers for now and
   the Progress note says so.
6. **Tides don't act on a negative weight** in this stage (the tide code already leaves any weight
   that isn't positive alone). To settle before negative weight enters the game.
7. **The edge turns a negative weight back** as it does a positive one of the same size. The edge
   is a world rule, so this needs no physics excuse.
8. **Weighing with a sign waits for 9b.** It changes a rare game outcome, so it belongs with the
   rules bump. Until then the lab's Truth and Bodies panels show the signed weight.

## Build

### Part 1. The sim: two layers and negative weight (no rules change)

Everything here is switched off unless a body carries a layer or a negative weight, and none does
in the game. A body with no layer is in Realspace.

**Types:**
- `Body.layer?: 'null'` and `Receiver.layer?` (`src/sim/physics.ts`).
- `Laws.cross?: number`: the pull between layers, from −1 (push, the default) through 0 (none) to
  +1 (attract). Lab only; `ScenarioLaws.cross?` beside it (`src/shared/lab.ts`).
- `AnomalyDef.layer?: 'null'` and `AnomalyDef.negative?: true` (`src/sim/anomalies/spec.ts`), and
  the same two fields on a scenario's sightings.

**Physics** (`src/sim/physics.ts`):
- **`accelAt`, `potentialAt`, `spinPull`:** each body's pull is multiplied by 1 in the same layer,
  by `cross` across layers. The same rule both ways, so every push is equal and opposite.
- **`stepFree`:** passes each body's layer to both kinds of kick.
- **`pairLevel`:** uses the sizes of the two weights (a matched negative pair adds to zero today,
  and would get no fine steps). The same result for positive weights.
- **`wallPush`, `wallEnergy`:** use the size of the weight. The same result for positive weights.
- **`tidalPass`:** passes the layers to its pulls; a pair in different layers skips the "swing wholly
  inside" rule (nothing swings to and fro under a push).
- **Clocks** need no change: the formula already takes a reversed pull, and beside a Nullspace body
  gives a clock that runs slightly fast.

**The world** (`src/sim/world.ts`):
- **`runtime`:** a `negative` sighting weighs minus what its motion gives.
- **`sightingBodies`, `tidalBody`,** the clock rate and the Anchor's pull carry the layer.
- **`validate`:** an order on a Nullspace sighting is refused ("it is in Nullspace: nothing of ours
  reaches it").
- **`detect`:** ships never find a Nullspace sighting and never sense its faint signal. In a lab
  world, hand-placed ones are shown as lab truth (below).

**Scenarios** (`lab/scenarios/`, each also a test):

| Scenario | What it checks |
|---|---|
| `layers-push` | one sighting in each layer, at rest: they move apart; momentum and energy kept |
| `null-clock` | a clock beside a Nullspace body runs fast by the formula |
| `layers-tide` | a fast pass across layers heats both; the book stays closed |
| `runaway-pair` | a matched pair at light speed 100 runs past 0.9 of it and never reaches it; its gap holds; its totals stay at zero |
| `pair-flip` | a pair moving fast with the negative weight in front slows to near rest |
| `pair-mismatch` | a pair whose weights don't match drifts apart |

**New test checks** (`Expectation` in `src/shared/lab.ts`, run by `tests/scenarios.test.ts`):
- `conserved`: the world's total momentum and energy stay within a share through the run;
- `gap`: two bodies stay within a share of their starting distance on every tick.

`runaway-pair` and `pair-flip` reuse `under` and `slows`; `layers-push` reuses `separation`.

**Tests** (new `tests/layers.test.ts`, `tests/negativeWeight.test.ts`):
- same layer attracts, across layers pushes, equal and opposite; push strength 0 and +1;
- a world with no layers and no negative weight steps exactly as before (the golden entry);
- orders on a Nullspace sighting are refused; ships never find one;
- the edge turns back a negative weight; the fine steps apply to a matched pair.

**Commit:** "Sim: two layers that push each other, and negative weight, for the lab".

### Part 2. Lab tools: layers, signs and views (lab only)

**The lab's messages** (`src/shared/lab.ts`, `src/sim/labView.ts`, `src/sim/scenario.ts`):
- **Edits:** `layer` (move a sighting between layers; ships at work on it are released) and `sign`
  (make its weight negative or positive). Both are Undo steps; Save as keeps both fields.
- **`add`** takes the two fields on each sighting.
- **`orbit`** is refused about a body that pushes ("it pushes: nothing orbits it").
- **A view op, `layerView`** (Realspace, Nullspace or both): which sightings the lab world's
  snapshots carry. It only draws; the world is untouched.
- **`LabBody.layer`**, and **`LabState.totals`:** momentum and energy for Realspace, for Nullspace
  and together (motion, pulls, heat and the edge).
- **Lab-truth markers on a sighting's view** (`labLayer`, `labNegative`), set only in a lab world,
  as `labTruth` is today (`src/sim/visibility.ts`).

**The panel** (`src/client/lab/lab.ts`, `selected.ts`, `bodies.ts`; `src/client/render/`):
1. **Laws:** a "Nullspace" box and a "push between layers" slider (−1 to +1). The box off sets the
   push to 0 and stops the Nullspace spawner; bodies stay, so you can switch back and compare.
2. **Add:** a layer choice and a "negative weight" box on the picker.
3. **Selected:** a Layer row and a "negative weight" box; the Truth section shows the signed weight.
4. **View:** the layer switch (choice 4); Nullspace sightings in a ghost style of their own colour,
   negative weights tinted; a tinted sphere at Nullspace's radius while Nullspace is in view.
5. **View › Totals:** the momentum and energy readout, with how far each has drifted since the last
   load or edit.
6. **Bodies panel:** a mark for layer and sign.
7. **The field of pull** shows what a Realspace body would feel, as ships do; its tip says so.

**Tests** (new `tests/labNullspace.test.ts`): each edit and its Undo; Save as exact with layers and
signs; the layer view's three settings; totals steady in a quiet world.

**Commit:** "Lab: layers, weight signs and the layer view".

### Part 3. Lab tools: Nullspace spawning and the pair maker (lab only)

**Nullspace spawning:**
- **The world's spawner bookkeeping** (source, waiting, counts, next and last tick) becomes one
  small record, used twice: Realspace's as now, and Nullspace's with a seed of its own. Realspace's
  draws stay exactly today's (the golden entry and the spawning tests guard it).
- **`SpawnSettings.nullspace`:** on or off, fewest and most alive, the gap, and **Nullspace's
  radius** (the ball its sightings spawn in; at first the same as Realspace's). It draws from the
  same entries. A new group in the Spawning section, with Draw at random like the others.
- **Save as and Undo** keep how far it had got, as they do for Realspace.

**The pair maker** (a "Pair" section in Selected, for a sighting):
- **Add partner:** a copy of the selected object with the opposite sign, so the weights match
  exactly, at a chosen gap and side.
- **Flip pair:** swaps the two bodies' places, keeping how they move (a new `swap` edit).
- **A readout:** the pair's speed, its gap, and how far the weights are from matching. Its partner is
  the nearest body of the opposite sign.

**Tests:** Nullspace sightings arrive by their settings while Realspace's arrive exactly as before;
Save as exact mid-run; a made pair runs; a flipped one slows.

**Docs:** `lab/README.md` (layers, signs, the view, totals, the Nullspace group, the pair maker,
the new scenario fields and checks); `CLAUDE.md`'s physics line names the two layers.

**Commit:** "Lab: Nullspace spawning and the pair maker".

### Records
- **The brainstorm:** its pin (9a built, next 9b); the decisions agreed above and choices 1 to 8;
  the build order's step 9 split into 9a and 9b.
- **This plan's Progress,** and its copy.
- **Memory.**

## Step 9b in outline (its own plan, after the lab session)

1. **Rare Nullspace sightings in the game:** starting values to tune (at most one alive, the first
   some minutes in).
2. **Hidden:** never found, no faint signal, in no message or agent view; a test that none leaks.
3. **Weighing with a sign:** a weighing can come out negative ("pushes instead of pulls").
4. **The `sense` order** (Gravimeter): drift with engines off, measure the pull, subtract what the
   weighed sightings should give. A reading is an arrow, honest about unweighed sightings near.
5. **A fix:** two readings cross, a third confirms: "something unseen here", with its signed weight.
   A push names Nullspace.
6. **Field notes, the companion's line, the docs, the new-command checklist, rules v37, the golden
   entry, and the playtest.**

## Reused
- **Pulls and steps:** `accelAt`, `potentialAt`, `stepFree`, `kickVelocity`, `kineticEnergy`,
  `internalEnergy`, `wallEnergy`, `tidalPass` (`src/sim/physics.ts`).
- **Lab edits, Undo and Save as:** `applyEdit`, `runLabOp` (`src/sim/labView.ts`);
  `scenarioFromWorld`, `scenarioSector`, `tooFast` (`src/sim/scenario.ts`).
- **Spawning:** `SightingSource`, `spawnPlan`, `spawnGap` (`src/sim/lifecycle.ts`); `SPAWN_LIMITS`,
  `settingsProblem`, `drawGroup` (`src/sim/labSpawn.ts`); the panel in `src/client/lab/spawn.ts`.
- **Scenario checks:** `under`, `slows`, `separation`, `clockRate`, `heated`
  (`tests/scenarios.test.ts`).
- **Lab truth on a view:** the `labTruth` marker and its colour (`src/sim/visibility.ts`,
  `src/client/render/anomalies.ts`).

## Risks
- **The game must not move.** Every change is the same result for one layer and positive weights;
  the golden entry and the existing scenario tests guard it.
- **Code that assumes weight is positive.** Found so far: the fine steps, the edge, the lab's orbit
  and its sort by weight. Part 1's tests run a negative weight through every lab edit to find more.
- **The spawner refactor** touches code step 8b just made exact. Its tests (Save as mid-run, never a
  repeated id) run unchanged.
- **A runaway pair near light speed** leans on step 8's motion; `runaway-pair` checks its totals
  stay at zero to rounding.

## Verification
- **`npm run check`** after each part; the golden v36 entry unchanged.
- **`npm run probe -- <scenario>`** for each new scenario, reading the numbers before trusting the
  test.
- **Browser** (`verify-in-browser`, `game-test` on 5174, my own tab at `?lab`):
  - place a Nullspace sighting beside a Realspace one: they move apart; the box off, and they
    coast; push +1, and they fall together;
  - the layer view's three settings; the ghost style; Nullspace's sphere;
  - a pair made from a selected sighting runs toward light speed; Flip pair slows it; the totals
    hold;
  - Nullspace spawning on at most two alive: they arrive, and Realspace's arrivals are unchanged;
  - no console errors; one screenshot; my tab closed and the operator's back in front.
- **Commits:**
  1. this plan: "Record step 9a's plan: Nullspace in the lab";
  2. Part 1;
  3. Part 2;
  4. Part 3;
  5. the records.

  Nothing is pushed.
