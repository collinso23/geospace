# Build order step 9a: Nullspace in the lab (two layers, negative weight, lab tools)

> **Status (2026-11-21): done.** Approved by the operator on 2026-11-16, after Claude checked the
> draft against the code and revised it the same day (see *Revised after review*). Part 3 was
> worked out against the code on 2026-11-20 and approved (its section below). **Parts 1, 2 and 3
> are built and committed** (02dcffb, e5a1078, d15f4f3; see *Progress* at the end), and the
> records were made on 2026-11-21: the history entry, this move to `design/done/`, and the
> brainstorm's *Nullspace in the lab, step 9a*. Step 9b gets its own plan.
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

Worked out against the code and approved on 2026-11-20. The operator also decided that day: Part 2
is committed first, as its own commit; the Totals readout stays as built; this session builds it.

**Nullspace spawning:**
- **The world's spawner bookkeeping** (source, waiting, counts, next and last tick) becomes one
  small record, used twice. Realspace's keeps today's seed, streams and on/off (`sector.life`)
  exactly. Nullspace's runs only in a lab world, while spawning is on, its group is on and the push
  between layers isn't 0 (so unticking Laws › Nullspace pauses it), after Realspace's each tick.
- **Its draws are its own:** its picks, ids, places and gaps come from streams of their own (the
  world's seed with `|nullspace`). Each object's nature stays the world's, so a Nullspace
  sighting of an object is the same object as a Realspace one (Claude's choice, at the build: the
  agreed "same kinds as ours").
- **Ids of their own:** `null-…` (`SightingSource`'s id prefix), so a hidden arrival never renames
  a visible one.
- **Each spawner counts and keeps clear of its own layer only** (Claude's choice), and both keep
  clear of ships: the layers are two copies of one space, and in 9b a Realspace sighting avoiding
  a hidden one would give it away.
- **`SpawnSettings.nullspace`:** `{ on, minAlive, maxAlive, spawnEvery, radius }`, absent in the
  game's values. Everything else is shared. Switched on, it tops up to its fewest (Claude's choice:
  no "alive at the start" of its own). `nullLifeOf`, its checks in `settingsProblem`, a
  `'nullspace'` group for Draw at random. A new folded group in Spawning.
- **Save as and Undo** keep its two counts (`nullSpawnedSoFar`, `nullSpawnDrawn`).
- **Nullspace's sphere** is drawn at its zone once it has one.

**The pair maker** (Selected › Pair, for a sighting):
- **`partner`** (`{ id, newId, offset }`): the sim copies the sighting from its own Save-as entry
  (numbers, size, rates, heat, clock), turns its weight's sign, and places it at the offset, moving
  as it moves, in its layer: the two weights match exactly (Claude's way, so heat counts too).
- **`swap`** (`{ a, b }`): Flip pair, the two trade places, each keeping how it moves.
- **The panel:** a gap (4 × its radius at first), which way the pair runs (along its motion,
  against it, or an axis: the partner goes behind a positive body, ahead of a negative one), Add
  partner, Flip pair, and a readout (its partner, the nearest sighting of the opposite sign; the
  gap; the speed; how well the weights match).

**Tests:** `tests/labNullSpawning.test.ts` and `tests/labPair.test.ts`.

**Docs:** `lab/README.md` (all of step 9a's tools, scenarios, checks, fields and known limits),
`docs/PROTOCOL.md`, `README.md`, and in `CLAUDE.md` the physics line and invented premise 2
reworded (choice 10).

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

## Progress (2026-11-17): Part 1

**Built, not yet committed** (the operator reviews first). `npm run check` passes: the typecheck,
637 tests in 53 files (566 before; 71 new: 35 in the two new files, 36 from the nine scenarios),
and the golden guard. No rules change: `RULES_VERSION` is 36 and the golden v36 entry is untouched.

**The game did not move.** Before the first edit I took 35 full-precision fingerprints: every
earlier scenario, the demo session, and two sectors left to run, each with its positions,
velocities, weights, clocks, lab state, snapshot and save. After the change all 35 are identical.

**What Part 1 built:**
- **Types:** `Body.layer`, `Receiver.layer`, `Laws.cross`, `ScenarioLaws.cross`, `AnomalyDef.layer`
  and `.negative`, and the same two fields on a scenario's sightings.
- **Physics** (`physics.ts`): `accelAt`, `potentialAt`, `spinPull`, `stepFree`, `pairLevel`,
  `wallPush`, `wallEnergy` and `tidalPass`, as the plan lists them, through one small function,
  `layerFactor`.
- **The world** (`world.ts`): `runtime`, `sightingBodies`, `tidalBody`, the clock rate, the Anchor's
  pull, `validate` and `detect`.
- **Scenarios:** the nine in the table, each with a note carrying its measured numbers.
- **Checks:** `conserved` and `gap`, and the reversed case of `clockRate`.
- **Tests:** `tests/layers.test.ts` (17) and `tests/negativeWeight.test.ts` (18).
- **New file:** `src/sim/totals.ts`, the sightings' momentum and energy. `conserved` uses it, and
  Part 2's Totals readout can.

**Changed from the plan** (all small, all Claude's):
1. **The faint signal is hidden in the masking layer too** (`visibility.ts`). The plan named only
   `detect`, but the signal a player is shown is built with the snapshot.
2. **`setAnchor` is refused too** when it would switch Place on over a negative weight. Otherwise an
   Anchor sent with Time only could be switched to Place.
3. **The lab's edits keep the sign** (`reweigh`): a negative weight resized, given new rates or a
   new rule, or weighed again under new laws stays negative.
4. **Save as and Undo, the lab's laws message, and the lab state's pull and clock carry the layer,
   the sign and the push strength now,** not in Part 2. Without that, a new scenario loaded in the
   lab lost its layers at the first Undo, and the probe printed a Realspace pull for a Nullspace
   body. The panel's controls are still Part 2.
5. **Every order that names a Nullspace sighting is refused,** `link` and `unlink` included.
6. **The push strength also sets the fine steps and the tide** between layers: at 0 there is
   neither.
7. **`conserved` is judged against how much there is to keep** (each part's size added up), since
   a matched pair's totals are nothing. It has an `energyOnly` switch for the edge, where the wall
   takes the momentum.
8. **`hidden-push` uses a push stronger than the ships' engines** (weights three times the
   game's). Ships have no engines-off drift until 9b's `sense` order; with no orders they hold by
   thrust. At the game's weights a ring of 5's push beats the Gravimeter's engines only within
   36 units of its centre (its radius is 34), so in play ships will mostly strain, not be driven
   off.
9. **The reasons name the sighting,** as "has faded" does: "Anomaly α pushes: …", "Anomaly α is
   in Nullspace: nothing of ours reaches it".

**Measured with `npm run probe`** (each scenario, before trusting its test):

| Scenario | What the numbers were |
|---|---|
| `layers-push` | 120 apart to 524 in 30 s, 9.1 units/s each; momentum kept to rounding, energy to 2 parts in a million |
| `hidden-push` | the Gravimeter, pushed at 21 units/s² (its engines give 10), goes from 45 to 97 units out in 6 s, then holds at 47%; the Witness Frame holds at 50%; both clocks run 4% fast |
| `null-clock` | 1.0912 at 80 units, as the formula gives; 1.0059 at 1300; a Nullspace clock beside the Nullspace mass runs slow, 0.8996 |
| `layers-tide` | at 50 units/s it passes 18 from the centre; its motion runs 54% faster, it weighs 0.13% more; the heavy one takes 0.2 of heat against 347; energy kept to 2 parts in 100,000, momentum to rounding |
| `runaway-pair` | 2.04 units/s²; 0.9 of light speed at 101 s, 0.913 at 110 s; the gap is 80 to the last digit; the totals drift by 3 parts in 10¹⁶ |
| `pair-flip` | from 0.8 of light speed to rest in 65.5 s, 3,275 units on |
| `pair-mismatch` | 80 apart to 494 in a minute |
| `pair-overtake` | passes through at 14 s, at up to 16 steps a tick; both back where they began, at rest, at 55 s; energy kept to 2 parts in 10 million |
| `edge-negative` | the light one sinks 28 units in for 8 s, the heavy one 285 for 90 s; the negative 5-cell mirrors its positive twin on every tick; energy kept to 2 parts in a million |

**Do the tests have teeth?** Twelve reviewed points were broken on purpose, one at a time (the
edge's energy without its sign, its push by the signed weight, fine steps by the sum of the
weights, ships finding a Nullspace sighting, its faint signal, a refusal that names it, weighing
allowed, `setAnchor` allowed, a resize losing the sign, tides and clocks ignoring the layer, a save
dropping the layer). A test failed for each.

**What Part 1 found:**
1. **Code that assumed weight is positive, beyond the plan's list:** `setAnchor` and `reweigh`
   (both fixed, above). Every kind of order and every lab edit was run on a negative weight: scan,
   probe and survey work and read as for any sighting, and no number stopped being finite. The
   lab's Orbit refuses a negative weight with the wrong words ("nothing pulls: G, or the weights,
   are zero"); Part 2 already replaces them.
2. **A slow pass across the layers is not heated.** The tide code looks for a closest approach
   along a straight line within the tick. Under a push a slow body is turned back and never has
   one. In a scan of 45 passes (9 speeds, 5 offsets): under 30 units/s and aimed within 15 units of
   the centre, none was noticed; from 40 units/s up, all but one grazing pass were. Within a layer
   all 45 were noticed. Whenever a tide is taken the book closes (3 parts in 100,000 at worst), so
   choice 5 stands: tides stay on across the layers. **To decide for 9b:** whether being turned
   back counts as a pass. Changing how a pass is found within a layer would be a rules change.
3. **An Anchor beside a negative weight becomes its runaway partner.** The Anchor is heavy, so the
   negative weight falls toward it, while the Anchor is pushed away and keeps its station. The two
   run: 480 units in 150 s, at 7 to 8 units/s and rising. On a Time hold its charge ran out on
   the way, and at 150 s the sighting was 39 units from it and closing. Choice 9 allows the Time
   hold and following; **to settle in 9b** with the two refused orders.
4. **A fast clock is never shown.** A ship at work beside a Nullspace body has a clock that runs
   fast (by the formula 1.7% at 74 units from a ring of 5 at the game's weights, an Anchor's
   station; 4% measured in `hidden-push`), so its work ends that much sooner. A ship's view carries its clock only when it is 1% slow or more. **For 9b:** say so
   (pillar 2), which is also a clue.
5. **A refusal's reason tells a negative weight's sign** before any reading does ("it pushes").
   Fine in the lab, where everything is shown; **to settle in 9b** before a negative weight enters
   the game (pillar 5).
6. **A visible sighting heated by a hidden one** says "its motion sped up in a close pass" with
   nothing else in sight. An honest clue, like the weighing's "other masses": to keep on purpose.
7. **Not new, and not from layers: with light speed on, a spinning rigid shape drags what passes
   and is not pushed back** (the Spin preview), so momentum is not kept to rounding: 2% in a close
   three-body test, exact with light speed off. `layers-tide` and the `conserved` scenarios use
   flows, which don't spin.
8. **Not new, not looked into:** within a layer, 2 of the 45 passes (20 units/s, offsets 30 and 60)
   logged two tides for one fly-by.
9. **For Part 3:** the spawner counts a Nullspace sighting toward the sightings alive and keeps
   new ones clear of it, as of any other.

**Not checked:**
- **The browser.** This part changes only the sim, which the repo's `verify-in-browser` skill says
  to check with tests and the probe. No client code changed; read through, the lab's panels cope
  with a negative weight (the Orbit readout shows nothing for one). Seeing these bodies in the lab
  is Part 2's check.
- **`npm run sweep`:** not run. The laws are unchanged, and every one-layer world steps as before.
- **A Nullspace sighting in the game's own sector:** there is none until 9b. Hiding and refusals
  were tested in a hand-built game world.

## Progress (2026-11-17): Part 2

**Built, not yet committed** (the operator reviews first). `npm run check` passes: the typecheck,
658 tests in 54 files (637 before; 21 new in `tests/labNullspace.test.ts`), and the golden guard.
No rules change: `RULES_VERSION` is 36 and the golden v36 entry is untouched.

**Nothing else moved.** I fingerprinted 44 worlds before and after (all 40 scenarios, the demo
session, two sectors left to run). The demo session and both sectors are identical, and every
scenario's motion and save are identical. The nine Part 1 scenarios' lab state and snapshots differ
only by the new `layer` and `negative` fields and the lab's marks, as they should.

**What Part 2 built:**
- **The lab's messages:** the `layer` and `sign` edits (`World.labSetLayer`, `labSetSign`), each an
  Undo step; `add` refuses a layer or sign that isn't one; Orbit refused about a body that pushes;
  the `layerView` op (`World.labLayerView`, read only in a lab world); `LabBody.layer` and
  `.negative`; `LabState.totals` and `.layerView`; the `labLayer` and `labNegative` marks on a
  sighting's view (`visibility.ts`, a lab world only). The `laws` message refuses a push between
  layers outside −1 to +1. Save as and Undo already kept both fields (Part 1).
- **The panel's seven items:**
  1. Laws: a Nullspace box and a push slider. Unticking the box sets the push to 0 and keeps the
     slider's value to go back to.
  2. Add: a layer choice and a negative-weight box.
  3. Selected: a *Layer and weight* section, and a Truth line saying what the body's layer and sign
     make it do.
  4. View: the layer switch; Nullspace sightings drawn as pale green ghosts and negative weights
     tinted pink; a faint sphere of rings for Nullspace.
  5. View › Totals.
  6. Bodies: marks, N for Nullspace and − for a negative weight.
  7. The field-of-pull tip now says each arrow is what a Realspace body would feel.
- **New file:** `src/client/lab/nullspace.ts` (the sphere). `docs/PROTOCOL.md`'s lab paragraph
  names the new messages and marks.

**Changed from the plan** (all small, all Claude's):
1. **The sign edit releases ships too:** a Gravimeter weighing the sighting, and an Anchor holding
   its place, since both are refused on a negative weight. A weighing from before is marked as
   from before the change.
2. **The Realspace view drops the lab's marks as well,** since it is "as the game shows it"
   (choice 4). Show hidden truth's holograms keep their own switch.
3. **The layer view also leaves a hidden sighting out of the logbook** in the snapshot, so the HUD
   never lists a sighting it doesn't draw.
4. **The totals' drift is counted by the sim,** from the world's first state, an edit, a change of
   laws, or a sighting arriving or fading, so a spawner's arrival doesn't read as drift.
5. **Nullspace's sphere is drawn at the sector's spawning radius** (the lab's spawn settings, or
   the scenario's), since Nullspace has no radius of its own until Part 3. It shows only while the
   world has a Nullspace sighting, or in the Nullspace view, so the 31 scenarios without layers
   look as they did.
6. **No new presentation setting.** The new colours and opacities are constants, like the
   lab-truth colour. A setting would appear in the built game's Settings window and name the
   hidden layer.
7. **Orbit refuses two more cases:** a negative weight that pushes its partner at least as hard as
   it is pulled ("no orbit, they run away"), and a push of 0 between layers. The Truth readout
   says "pushed away by X: nothing orbits what pushes it", or "X pushes harder". Bodies sorts by
   the size of the weight.
8. **The panel asks again for a sighting's hidden truth after a sign or layer edit,** since its
   weight changed.

**Seen in the browser** (`game-test` on 5174, my own tab at `?lab`, `layers-push` loaded):
- **Nullspace box:** unticking it gave "between layers nothing" on the status line and a pull of
  0.000 on the Nullspace ring; ticking it again gave 0.337.
- **Totals after 100 ticks:** together, momentum 0.00 and energy −1.61 (1e-6 of what changes
  hands). Each layer alone drifted by an equal 8.35e4 of momentum and 2.75e5 of energy.
- **Selected:** the negative-weight box gave −1.30e+4 and the marks N−; Undo put it back. The layer
  pick moved the ring into Realspace. The Truth line read "in Nullspace: it pulls its own layer's
  bodies and pushes Realspace's, ships included", and the orbit line "pushed away by Anomaly α".
- **Layer view:** Realspace showed only the Realspace ring (logbook 0/1), Nullspace only the
  Nullspace ring, both showed both.
- **On screen:** the Nullspace ring as a pale green ghost, a negative weight tinted pink, and the
  sphere at radius 1400 in the both view.
- **Add:** placing in Nullspace with a negative weight gave a sighting marked N− weighing −82.4.
- **No console errors;** every control in the lab and Selected panels has a tooltip.

**Do the tests have teeth?** Twelve Part 2 points were broken on purpose, one at a time: marks in
a game world, marks in the Realspace view, the layer view ignored, the logbook not filtered, the
view read in a game world, Orbit about what pushes, no new count after an edit, no new count after
new laws, the sign edit keeping a weighing going, the layer edit keeping ships at work, the pulls
between layers counted in one layer, and the lab state dropping the sign. A test failed for each.

**The built game:** its page code contains none of Part 2 (the renderer's lab branch is stripped).
Its worker carries the sim's lab hooks as before (the same pattern as the existing `labTruth`
mark), inert outside a lab world.

**What Part 2 found:**
1. **Each layer's totals alone show a whole-sized drift** while the layers act on each other: the
   push hands momentum and energy across, equal and opposite. The readout is honest, and its tip
   says so, but it reads like an alarm. **To decide:** show the drift only for the total, and each
   layer's figures without one.
2. **The built worker contains Part 1's refusal text, "is in Nullspace: nothing of ours reaches
   it".** No game world ever sends it, but anyone reading the shipped code learns the word. **To
   settle in 9b** with the other pillar-5 questions.
3. **This session can't start `game-test` by name:** the desktop app looks for the launch config
   in `GAME_DEV`, not the repo. I ran the repo's own `game-test` command on 5174 and stopped it
   afterwards. The operator's `game` server (5173) was not running and was not touched.

**Not checked:**
- **Save as from the panel:** it writes a file into `lab/scenarios`, so I left it to the tests,
  which cover it exactly.
- **The look at the operator's own screen size:** the pane was 800×600.
- **Scatter into Nullspace:** not in the plan.
- **`lab/README.md`:** left for Part 3, as the plan says.

## Progress (2026-11-20): Part 3

**Built, then committed on 2026-11-21 as d15f4f3** (the full check passed again). `npm run check` passes: the typecheck, 674 tests in 56 files (658
before; 16 new: 8 in `tests/labNullSpawning.test.ts`, 8 in `tests/labPair.test.ts`), and the golden
guard. No rules change: `RULES_VERSION` is 36 and the golden v36 entry is untouched. Part 2 was
committed first (e5a1078), as decided.

**Nothing else moved.** Before the first edit I fingerprinted 44 worlds: all 40 scenarios, the
demo session, two runs of the game's sector, and a lab world whose spawner is switched on, given
settings of its own mid-run, saved and picked up again. After the change all 44 are identical.

**What Part 3 built:** as its section says. Nullspace's spawner: its record, streams, `null-…` ids,
counting by layer, its settings and checks, the panel group, Save as and Undo. The pair maker: the
`partner` and `swap` edits and Selected › Pair. The docs, and the premise reworded.

**Changed from the approved draft** (all small, all Claude's):
1. **A Nullspace sighting of an object is the same object** as a Realspace one: its picks, ids,
   places and gaps have streams of their own, but each object's nature stays the world's. The
   draft gave Nullspace a seed of its own for everything, which would have made its ring of 5 a
   different object from ours.
2. **The Nullspace life comes in with the sector** (`SectorDef.nullLife`, as `life` does), so the
   world needs nothing from the lab's settings code.
3. **The pair tip says what a pair does at the edge, as measured** (below): it bounces there, and
   the draft's "sits pressing against it" was wrong.
4. **Flip pair's tip says what it does, as measured:** it slows to rest in as long as it took to
   speed up, then runs back the other way. It doesn't stop the pair by itself.
5. **The two slowest new tests have 20 s time limits,** as the repo's other slow tests do: one
   (2.3 s alone) timed out at 5 s while the whole suite ran.
6. **The Pair section's "runs" choice has its own row:** at the panel's default width it was cut
   off.
7. **A fix in `lab/README.md`:** it said a saved world's spawner "carries on exactly". It does only
   while every spawner is at its most (found 1, below).

**Measured** (throwaway scripts, before the tests):
- **Realspace's arrivals with Nullspace on:** the same 18 arrivals, ids, places and times as with it
  off (nothing to keep apart from, long lives). With the game's spacing, the same objects in the
  same order.
- **Nullspace's:** `null-6bb3` and `null-179f`, never more than its most (2), within its zone.
- **A push of 0:** 4 Nullspace sightings, still 4 after 120 s at push 0, 5 after 120 s back at −1.
- **A made pair** (a ring of 5 and its opposite, 136 apart, at rest): 7.0 units/s at 10 s, 38.9 at
  60 s, 0.65 of light speed at 120 s; the gap 136 to rounding; the energy kept to parts in 10¹⁵.
  Flipped at 60 s: 33.2, 27.1, 20.7, 13.9, 7.0 units/s, rest at +60 s, then back the other way.
- **A made pair at the edge** (from rest 600 out, the edge at 1,500, 10 minutes): it bounces. The
  depth past the edge grows with weight: 202 units at size 6 (weight 72), 715 at size 10, 2,722 at
  size 17, 18,987 at its usual 34 (weight 13,027), at up to 0.999 of light speed. Every number
  stayed finite.

**In the browser** (`game-test` on 5174, my own tab at `?lab`): Spawning › Nullspace on, fewest 1,
most 2, gap 20 s: `null-4051` and `null-de93` arrived beside Realspace's `an-a3cc`, `an-7512` and
`an-8979`, the same ids the headless test gave. The summary read "Nullspace 2 alive"; Bodies marked
both **N**; unticking Laws › Nullspace put "between layers nothing" on the status line. Add partner
on Anomaly α made `an-a3cc-pair`: "weights match exactly", the Together totals drifted by 2 parts
in a billion. Flip pair took it from 0.90 to 0.70 to 0.52 units/s. Every new control has a
tooltip; no console or server errors. The pane was 800×600; my tab closed and `game-test`
stopped afterwards (the operator's server wasn't running and wasn't touched).

**Do the tests have teeth?** Eleven points were broken on purpose, one at a time: Realspace counting
Nullspace's, keeping clear of both layers, Nullspace ids named `an-`, a push of 0 not pausing it, a
game world running it, Save as dropping its count, spawned sightings not put in Nullspace, the
partner keeping the sign, swap moving velocities too, Draw at random switching it on, and a new
setting keeping the old Nullspace life. A test failed for each. Two needed better tests first: swap
(a made pair's two velocities are equal, so a case with two different ones was added) and the game
world (two gates guard it; the test catches them both gone).

**What Part 3 found:**
1. **A world picked up again works out afresh when its next sighting is due** (since step 8b, both
   spawners): the next arrival comes a full gap after Save as or Undo, not when it was due, so a
   saved world short of its most drifts apart from the one it was saved from. It carries on exactly
   while every spawner is at its most. **To decide:** save each spawner's due tick and waiting
   sighting too (a lab fix, no rules change).
2. **A heavy made pair sinks far past the edge** (above): its drive grows as the edge squeezes the
   two together, and the edge's push on a heavy body is weak. Worth knowing for step 10's crossing,
   which leans on negative weight, and for the edge's planned rim.
3. **The built worker carries the spawner's lab hooks** (the `|nullspace` stream and `null` prefix),
   inert outside a lab world, as Parts 1 and 2's are; the built page has none of Part 3.
4. **An arrival can land on top of a sighting in the other layer** (2026-11-21, from the
   operator's saved world `examine-small-interactions`: one of each, spawn zone 200, edge 502),
   since each spawner keeps clear of its own layer only. Over 2 hours, one Realspace arrival (weight
   10,903) landed 96 units from a Nullspace one (3,584); the push threw the lighter one to 12 u/s,
   twelve times its arrival speed. Energy was kept throughout (within 2 parts in 100,000 between
   arrivals); the shove is the energy the arrival brought with it. A wide zone makes it rare, a
   small one common. **To decide for 9b:** a sudden shove may give a hidden arrival away as surely
   as keeping clear of it would.

**Not checked:** a look at the operator's screen size (the pane was 800×600); Draw at random in
the panel (the tests cover it); a long session with both spawners.
