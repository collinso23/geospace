# Build order step 9a: Nullspace in the lab (two layers, negative weight, lab tools)

> **Status (2026-11-16):** **approved** by the operator, after Claude checked the draft against the
> code and revised it the same day (see *Revised after review* at the end). Nothing built yet.
> This file is the only copy (its twin under `~/.claude/plans/` was retired on 2026-11-16).
> The brainstorm's *Build order* › *Reshaped 2026-11-14* names step 9;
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

## Choices in this plan (agreed with the plan's approval, 2026-11-16)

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
   is a world rule, so this needs no physics excuse. Its energy book carries the weight's sign
   (Part 1).
8. **Weighing with a sign waits for 9b.** It changes a rare game outcome, so it belongs with the
   rules bump. Until then the lab's Truth and Bodies panels show the signed weight.
9. **Until 9b, a negative weight can't be weighed or held.** `weigh` and the Anchor's Place hold
   are refused on one, each with its reason (Part 1). Both work by a pull.
10. **The second invented premise is reworded** to name both of its forms, and stays one premise.
    It is a rule change in `CLAUDE.md`, made with this stage's docs (Part 3) on your yes.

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
- A sighting may carry both fields. The two factors multiply, so a negative weight in Nullspace
  attracts ours and pushes its own layer's. Allowed; one test covers it.

**Physics** (`src/sim/physics.ts`):
- **`accelAt`, `potentialAt`, `spinPull`:** each body's pull is multiplied by 1 in the same layer,
  by `cross` across layers. The same rule both ways, so every push is equal and opposite.
- **`stepFree`:** passes each body's layer to both kinds of kick.
- **`pairLevel`:** uses the sizes of the two weights (a matched negative pair adds to zero today,
  and would get no fine steps). The same result for positive weights.
- **`wallPush`:** uses the size of the weight, so the edge turns a negative weight back as hard as
  a positive one of that size. The same result for positive weights.
- **`wallEnergy`:** the size of the weight sets how much, and the weight's sign goes on the result.
  A negative weight being slowed gains energy of motion (it rises toward zero), so its share of the
  wall's energy is negative; without the sign the totals would jump whenever one touches the edge.
  The same result for positive weights.
- **`tidalPass`:** passes the layers to its pulls; a pair in different layers skips the "swing wholly
  inside" rule (nothing swings to and fro under a push).
- **Clocks** need no change: the formula already takes a reversed pull, and beside a Nullspace body
  gives a clock that runs slightly fast.

**The world** (`src/sim/world.ts`):
- **`runtime`:** a `negative` sighting weighs minus what its motion gives.
- **`sightingBodies`, `tidalBody`,** the clock rate and the Anchor's pull carry the layer.
- **`validate`, a Nullspace sighting:** an order on one is refused. In a lab world the reason is "it
  is in Nullspace: nothing of ours reaches it". In a game world the refusal is word for word the one
  for an id that doesn't exist, so a guessed id tells nothing (pillar 5). Tested now, though the
  game has none until 9b.
- **`validate`, a negative weight:** it is visible, so most orders stand (ships keep station by
  thrust). Two are refused until 9b, each with its reason: `weigh` ("it pushes: nothing falls
  toward it or orbits it, so it can't be weighed this way"; today's weighing would time out its fall
  and report a rough weight near zero) and `stabilize` with Place ("it pushes: an Anchor beside it
  would be driven off, not hold it").
- **`detect`:** ships never find a Nullspace sighting and never sense its faint signal. In a lab
  world, hand-placed ones are shown as lab truth (below).

**Scenarios** (`lab/scenarios/`, each also a test):

| Scenario | What it checks |
|---|---|
| `layers-push` | one sighting in each layer, at rest: they move apart; momentum and energy kept |
| `hidden-push` | a ship left to drift beside a Nullspace body is pushed away from a place that looks empty: the effect 9b's `sense` order reads |
| `null-clock` | a clock beside a Nullspace body runs fast by the formula |
| `layers-tide` | a fast pass across layers heats both; the book stays closed |
| `runaway-pair` | a matched pair at light speed 100 runs past 0.9 of it and never reaches it; its gap holds; its totals stay at zero |
| `pair-flip` | a pair moving fast with the negative weight in front slows to near rest |
| `pair-mismatch` | the positive weight lighter than its partner: it outruns it, and the pair drifts apart |
| `pair-overtake` | the positive weight heavier than its partner: the partner catches it up and passes through it, at fine steps, with the totals kept |
| `edge-negative` | a negative weight meets the edge: it turns back, and the totals are kept through the bounce |

**New test checks** (`Expectation` in `src/shared/lab.ts`, run by `tests/scenarios.test.ts`):
- `conserved`: the world's total momentum and energy stay within a share through the run;
- `gap`: two bodies stay within a share of their starting distance on every tick.
- `clockRate` learns the reversed case: beside a body in the other layer it expects
  √(1 − cross·2GM/(rc²)), a fast clock at the default push. Today it knows only the pull.

`runaway-pair` and `pair-flip` reuse `under` and `slows`; `layers-push`, `hidden-push` and
`pair-mismatch` reuse `separation`; `pair-overtake` and `edge-negative` use `conserved`.

**Tests** (new `tests/layers.test.ts`, `tests/negativeWeight.test.ts`):
- same layer attracts, across layers pushes, equal and opposite; push strength 0 and +1;
- a world with no layers and no negative weight steps exactly as before (the golden entry);
- orders on a Nullspace sighting are refused, in a game world exactly as for an id that doesn't
  exist; ships never find one;
- every kind of order on a negative weight either works or is refused with its reason, and none
  leaves a number that isn't finite;
- a negative weight in Nullspace attracts a Realspace body (the two factors multiply);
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
- **Ids of their own:** Nullspace's spawner names its sightings apart from ours (`null-…`), so a
  hidden arrival never changes a visible id. Today a clash of ids adds a suffix to the newcomer's
  (`world.ts`), which in 9b would give a hidden arrival away.

**The pair maker** (a "Pair" section in Selected, for a sighting):
- **Add partner:** a copy of the selected object with the opposite sign, so the weights match
  exactly, at a chosen gap and side.
- **Flip pair:** swaps the two bodies' places, keeping how they move (a new `swap` edit).
- **A readout:** the pair's speed, its gap, and how far the weights are from matching. Its partner is
  the nearest body of the opposite sign.
- **What to expect:** a made pair reaches the edge in under a minute and then sits bouncing there,
  because its drive still points outward. Flip pair is how to stop it.

**Tests:** Nullspace sightings arrive by their settings while Realspace's arrive exactly as before,
with the same ids; Save as exact mid-run; a made pair runs; a flipped one slows.

**Docs:** `lab/README.md` (layers, signs, the view, totals, the Nullspace group, the pair maker,
the new scenario fields and checks). In `CLAUDE.md`, the physics line names the two layers, and
invented premise 2 is reworded (choice 10; a rule change, on the operator's yes) to: "**negative
weight**, in two forms: a hidden layer whose pull on ours is reversed (Nullspace), and, rarely, a
body in our own layer whose weight is negative". The two behave differently: the layer's push is
equal and opposite, with no runaways; a negative weight beside a positive one runs away with it.

**Commit:** "Lab: Nullspace spawning and the pair maker".

### Records
Close the stage with the `close-step` skill:
- **The status file:** 9a built, next 9b.
- **A history entry,** this plan's Progress, and its move to `design/done/`.
- **The brainstorm:** the decisions agreed above and choices 1 to 10; the build order's step 9
  split into 9a and 9b.
- **Memory** only if a working rule changed.

## Step 9b in outline (its own plan, after the lab session)

1. **Rare Nullspace sightings in the game:** starting values to tune (at most one alive, the first
   some minutes in).
2. **Hidden:** never found, no faint signal, in no message or agent view; a test that none leaks
   (ids, refusals and counts included).
3. **Weighing with a sign:** a weighing can come out negative ("pushes instead of pulls"), and the
   two orders refused in 9a (choice 9) are settled. A weighing beside a hidden body already says
   "other masses pulled there too": an honest clue, to keep on purpose.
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
- **Code that assumes weight is positive.** Found so far: the fine steps, the edge (its push and
  its energy), the lab's orbit and its sort by weight, the Gravimeter's weighing (a fall and an
  orbit) and the Anchor's hold. Part 1's tests run a negative weight through every lab edit and
  every kind of order to find more.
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
- **Commits** (the plan itself is already in, c4b361a, and its revision after review):
  1. Part 1;
  2. Part 2;
  3. Part 3;
  4. the records.

  Nothing is pushed.

## Revised after review (2026-11-16)

Claude checked this draft against the code and proposed nine changes; the operator said to apply
them. All nine are Claude's ideas.

1. **The edge's energy carries the weight's sign** (Part 1, `wallEnergy`; scenario
   `edge-negative`). The draft used the size of the weight for both the push and the energy.
2. **Orders on a negative weight** (choice 9; Part 1, `validate`): `weigh` and the Anchor's Place
   hold are refused until 9b, and a test runs every kind of order on one.
3. **No leak through a refusal or an id** (Part 1, `validate`; Part 3, ids of their own).
4. **A `hidden-push` scenario:** a ship pushed by something unseen, from the build-order guide.
5. **The second invented premise, written out** (choice 10; Part 3, Docs).
6. **A negative weight in Nullspace** is allowed, by the two factors multiplied (Part 1, Types).
7. **`pair-mismatch` split in two:** the lighter positive weight drifts ahead (`pair-mismatch`),
   the heavier is overtaken (`pair-overtake`).
8. **Records** now close with the `close-step` skill, and the commit list drops the plan's own
   commit.
9. **`clockRate`** learns the reversed formula that `null-clock` needs.

Also noted: what a made pair does at the edge (Part 3), and the weighing's "other masses" clue
(the 9b outline).
