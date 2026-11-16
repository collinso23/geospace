# Geometrica game 01 — brainstorm record

**Status:** prototype 2 in progress (see *Resume here*). Nothing here is canon.
Started 2026-10-27 (operator + Claude) in the Geometrica idea home; moved into this repo's
`design/` on 2026-11-03. The universe material it draws on stays outside this repo. Update as
decisions land.

## ▶ Resume here (pinned 2026-11-08)

**Where we stopped:** **Part 2 Step 6** (sightings that come and go, the Anchor, the clock ring)
is built, committed (40a3599, aa6df23, 46181da) and playtested. **Step 7 is now *Forces*: real
vacuum gravity**, planned in [GAME_01_PHYSICS_PLAN.md](GAME_01_PHYSICS_PLAN.md) together with four
playtest fixes and a dev-only force lab. See *Step 6 playtest* and *Forces* below. **Built**
(rules v17):
- the fixes, natural variation, gravity on sightings and ships, the force lab with a tour and a
  sweep tool;
- tuned laws (mass scale 0.15, arrival 0.5–1);
- the Anchor's Time and Place (gravity tractor), the Tender, the Gravimeter, and Forces in the
  Lens, field guide and help.

**Before the playtest** (rules v18), from the operator's first look: no ghost ships in the lab,
following, the Tender keeping with its narrow beam, light ships with a bigger Anchor, Tab without
the camera, and the Force lab panel folding. See *Pre-playtest fixes*.

**Development tooling: built** (2026-11-03; see *Development tooling* and
[GAME_01_TOOLING_PLAN.md](GAME_01_TOOLING_PLAN.md) › *Progress*): the golden record and its guard,
the pre-commit hook, the probe, the browser-verify skill, and the permission settings
(ea68e97, 1de1ef2, 1f30ea6, e744250, f9df1a2).

**Step 7 playtested** (2026-11-03) and acted on (rules v20; see *Step 7 playtest and the survey*
and [GAME_01_SURVEY_PLAN.md](GAME_01_SURVEY_PLAN.md) › *Progress*):
- the scouts **survey** for a clear view by themselves, quick or deep, warmer or colder;
- the **Anchor circles** a sighting it has brought to rest instead of parking (v19);
- the camera rides with a double-clicked sighting; the probe's orders at 0 s work.

**v20 playtested** (2026-11-03) and acted on (see *v20 playtest and the holds* and
[GAME_01_HOLDS_PLAN.md](GAME_01_HOLDS_PLAN.md)):
- **v21:** Anchors hold against other masses without burning their charge, and share one
  sighting; four new lab scenarios check it.
- **v22:** each sighting is turned its own way, so a view learned on one says nothing about the
  next.

- **v23:** a quick scan reads good when it can rule out a faint direction (nothing at the edge
  of hearing). **Kept** after the operator's playtest (2026-11-08).

**The force lab, round two, and the wheel** (2026-11-04, no rules change: still v23; see *Force
lab, round two* and [GAME_01_LAB_PLAN.md](GAME_01_LAB_PLAN.md)):
- the wheel raises a move's spot in place, as a height drag does (b0e6caf);
- lab: Undo, Clear and a Bodies panel; 16× and 32×; Place, Push and Stop; a weight for each
  anomaly; an orbit readout; an upright gravity field and orbits in any plane, with three 3D
  scenarios; Scatter; Show hidden truth on the sighting panel and plate (a0312f6 to 2afbd6f).
- **Found:** at 10 ticks a second a fast pass through a body's middle gains a little energy (the
  fixed step). **Left for now** (the operator's call): a fix would change outcomes. On 2026-11-08
  the fix moved into the *gravity at scale* design (see *Gravity at scale and the long-form world*).

**The force lab, round three** (2026-11-04, no rules change; see *Force lab, round three* and
[GAME_01_LAB3_PLAN.md](GAME_01_LAB3_PLAN.md)). The operator is focusing on the lab and the
emergent rules of anomalies before more game work.
- edits act on the running world (the clock runs on); Undo and Save as pick a world up exactly;
- an `empty` scenario; a Spawning switch (the game's own spawner); hidden-truth holograms;
- the gravity view as a sphere of pull (with tides); clearer aiming words
  (984f64e to 74dd112).
- **Follow-ups (2026-11-05):** Orbit flat / Orbit upright replace the Orbit plane dropdown
  (anomalies only); spheres round any bodies ticked in the Bodies panel, with a same-scale
  option; tips on every checkbox's words and every row's name (a620b2d, c3a02a7, ab713af).
- **The force lab, round four (2026-11-05, no rules change):** three panels (Force lab, a new
  Selected, Bodies); sections that fold in the panel framework, for any panel; 16× and 32× in the
  top bar; a sighting's exact place, velocity and clock, its motion rates (with exact saves) and
  its kind can be changed, and a change clears what was learned about it (6c52d8e to d69f025).
  See *Force lab, round four* and [GAME_01_LAB4_PLAN.md](GAME_01_LAB4_PLAN.md).
- **What a body orbits, and the field of pull (2026-11-08, no rules change):** the Orbit buttons
  and the orbit readout use the body whose sphere of influence it is in (a new `moon` scenario
  shows it); Orbit is worked out as the edit applies, so it is exact while the world runs; the
  gravity view's sphere of pull is now the field of pull; a tiny number no longer reads 0.00
  (393f359, 7b0b7fe, da6d61d, e5cd422). See *Force
  lab: what a body orbits* and [GAME_01_LAB_ORBIT_PLAN.md](GAME_01_LAB_ORBIT_PLAN.md).

**Agreed 2026-11-08** (after the operator's playtest of v23 and the lab tools):
- The playtest went well: **quick scans stay**. The lab work on the emergent rules is fine for now.
- **Rules v24, built** (343464c, 5dd51ff; see [GAME_01_V24_PLAN.md](GAME_01_V24_PLAN.md) › *Progress*):
  - remove **manual aiming** (the hand-aim order `positionPair`: the View button, the swing drag,
    nudging) and **Capture (C)**, for humans and agents alike, with their tests;
  - **reading ages**: each reading shows how long ago it was taken (display only).
- A rules bump needs no warning any more: a fresh world is expected at this stage (`CLAUDE.md`).
- **The fast-pass energy error** is not fixed in v24. It moves into a new design step, **gravity at
  scale**, discussed before any code (see *Gravity at scale and the long-form world*).
- The End-of-Part-2 and Honest-AI playtests are tabled. *AI players, hand-off and co-op* stay
  parked. Lifetimes are unchanged.

**v24 played** (2026-11-11): no comments.

**Emergent rules, a new direction (2026-11-11):** the operator wants no predefined shapes: anomalies
come from sets of rules, and players meet whatever the rules make. **Lab first: built** (2026-11-11,
no rules change, b3786b7 to a71a3aa): four rule families (mirrors, coupled rhythms, a ring, settling
points) in the force lab, a Rule section to change their numbers, the `rules` scenario and
`npm run rulemap`. See *Emergent rules: rule families* and
[GAME_01_LAB_RULES_PLAN.md](GAME_01_LAB_RULES_PLAN.md) › *Progress*. **Answered** (2026-11-11): all
four families feel right, and more come in future updates; the reveal shows the rule and its
numbers; the Geometricans' appraisal is tabled in the idea home; shapes are described by what is measured,
regular shapes are named in every dimension, and a shape is confirmed by its evidence, not by a list.
**Agreed in round two:** "the same object" is the same family and numbers; gravity stays unbroken,
pending a negative-gravity session; a first confirmation carries its finder's name; travel is smaller
distances and slingshots inside a map edge, with negative gravity explored for warp; stakes on the
way home are tabled. **Agreed in round three** (2026-11-12): polynomial flows; a first finder's
credit per kind; the faceted classification; a top speed below light for everything, so a warp must
move space itself; the three travel routes tabled as discoverable upgrades with limits; the first
trip always slow. **Every recommendation agreed** (2026-11-12): shrinking maps, growth's foundations
first, the spawner's search, regions like biomes, rule numbers on a grid and wilder with distance, a
parallel layer of negative weight (the operator's Nullspace), a spring wall, a growable edge, and the
earlier ones still open (ship-on-ship pulls kept, the browser limits). **Build order approved**
(2026-11-12), with a technical guide: [GAME_01_BUILD_ORDER_PLAN.md](GAME_01_BUILD_ORDER_PLAN.md).

**Build order step 1, built** (2026-11-12, rules v25; 5528088, eee5af8, 3b82378, 3b1e741; see
[GAME_01_CLASSIFY_PLAN.md](GAME_01_CLASSIFY_PLAN.md) › *Progress*): the faceted classification.
Every measured property is a facet with its own tier; regular shapes are named in every dimension;
any other readable shape is confirmed by description; a confirmed discovery has a kind and is
marked first of its kind; the logbook has a filter row, and agents `findDiscoveries`. Lengths in a
shadow are now exact for corners told apart. Found, not fixed: a Witness Frame sent into a
sighting's centre sat there with its scan stuck in "travel".

**Build order step 2, built** (2026-11-12, rules v26 and v27; bbeda63, 327e1ea, dc2f9b4; see
[GAME_01_FAMILIES_PLAN.md](GAME_01_FAMILIES_PLAN.md) › *Progress*): every anomaly is a rule-family body,
drawn by Sector 01's recipe (`src/content/recipes.ts`) with numbers on a grid; identity is family and
numbers; the reveal is the rule. A fifth family, Winding paths, holds the tori and the loop. The
nine look-alikes are kept exactly. Of the operator's four new objects only the **rectified
tesseract** passed the clear-view check (24%); the **cube and icosahedron** were clear from every
angle (a 3D shape seen in 3D loses nothing) and the **locked rhythms** were 91% clear with some clear
views reading the loop wrong, so they are left out, pending the operator.

**Decided** (2026-11-12): 3D shapes stay out (anomalies are 4D and up); a Witness Frame trapped inside a
sighting is expected, like losing a unit, until a way out (orbital escape or an upgrade) is invented.
**Investigated:** the locked rhythms misread because their trail still held their falling into step,
putting the closing test on its line, where measurement noise can flip a clear reading; the shadow's
closing test has no "too close to call" band. Details and the recommended fix in
[GAME_01_FAMILIES_PLAN.md](GAME_01_FAMILIES_PLAN.md) › *Decided and found after step 2*.

**The closing test's fix, built** (2026-11-12, rules v28, 2fba72f; see
[GAME_01_CLOSING_FIX_PLAN.md](GAME_01_CLOSING_FIX_PLAN.md) › *Progress*): the pair's error on a path's closest
self-repeat is bounded (3σ, always upward) and a reading within it above the 0.05 line is weak, "too
close to call"; a path that closed beside a chaotic probe is chaos, not a contradiction; the ring of
5 is driven at 8.35–8.7 (the operator's choice: below about 7.9 it fell into a periodic window).
The nine's close calls: 0%.

**Build order step 3, built** (2026-11-12, rules v29, 92e3fc9; see
[GAME_01_TRIAD_FLOWS_PLAN.md](GAME_01_TRIAD_FLOWS_PLAN.md) › *Progress*):
- **Triad flows:** polynomial flows whose quadratic terms only trade energy three at a time, so every
  one stays bounded. Random coefficients almost never make chaos in 4D or 5D.
- **In the starting sector,** half as likely as the nine:
  - **two new objects:** a chaotic triad flow in 4D and one in 5D;
  - **each world draws its own,** keeping the first draw that is chaos at every moment over the next
    ten minutes, clear from 18–55% of views and no heavier than the ring of 5;
  - **pace 0.3,** so a flow weighs about what a ring does.
- **One kind, two objects:** chaos in 5D is now the ring of 5 or the 5D triad flow. Only a confirmed
  discovery's revealed rule tells them apart, and the logbook now splits by it.
- **The calm 4D one is left out.**
  - **Why:** calm triad flows are loops, and on a loop of uneven speed the probe's λ wanders from
    about −0.08 to +0.12 from moment to moment, so a probe could read a loop as chaos and confirm it
    (none of about 40 candidates stayed within ±0.03).
  - **Tabled** (the operator, 2026-11-13): they stay out for now (see *Tabled 2026-11-13*).

**Build order step 4, built** (2026-11-13, rules v30, 6b73180; see
[GAME_01_SHRINKING_MAPS_PLAN.md](GAME_01_SHRINKING_MAPS_PLAN.md) › *Progress*):
- **Shrinking maps:** a sixth rule family. A few maps, each carrying a point toward one corner of a
  simplex, cross or cube and shrinking its distance, are applied at random (the chaos game). The
  points pile up on a cloud made of smaller copies of itself, its **parts**. It turns rigidly, so it
  has weight: about half a tesseract's.
- **A new reading, from the shadow** (the operator's choice). Where a view shows a cloud's parts
  apart, the pair counts them and reads their size, and the dimension it fills follows exactly:
  log parts / log(1/size), e.g. 5 parts at 0.4 fill 1.76 dimensions. Parts that meet are counted as
  one, and the reading is weak.
- **In the starting sector,** half as likely as the nine: a cloud in 4D and one in 5D. Each world
  draws its own, keeping the first whose parts stand apart from 18–55% of 96 views.
  - **The 96 views:** a cloud never changes shape, so its share is measured closely.
  - **Speed:** a world draws both in about 0.26 s.
- **Kinds:** a cloud's kind is its dimensions, parts and their size. Two clouds told apart only by
  their twist share a kind, and their reveals tell them apart.

**Build order step 5, built** (2026-11-13, rules v31, 9a02ac9 and 7fc408d; see
[GAME_01_MAP_EDGE_PLAN.md](GAME_01_MAP_EDGE_PLAN.md) › *Progress*):
- **The map edge:** a soft wall 3,500 from the centre (sightings still appear within 1,400). A spring
  turns everything back instead of losing what coasts out.
  - **Its bounce comes from the object:** the heavier a thing, the deeper it sinks and the longer it
    takes. A shape is back in seconds; a heavy flow takes about 2 minutes.
  - **No energy is lost:** the wall stiffens over its first 10 units, so even the lightest cloud
    keeps its energy within 0.01% through a bounce.
- **Ships:**
  - moves past the edge are refused;
  - formations, followers and the Anchor stay inside;
  - work whose station would be past it stops, and says so;
  - a ship that drifts past comes back.
- **Announced:** a found sighting or a ship reaching the edge is announced, and the field guide
  gains "The edge".
- **Seen:** the edge is drawn on the map (a Map edge brightness setting), and the camera can pull
  back to see all of it. Agents read it as `getView().edge`.
- **Measured:**
  - about 4% of sightings reach the edge within 15 minutes, and a heavy flow can sink up to about
    1,000 past it;
  - over two hours a sealed lab world doesn't settle: heavy and light bodies stay spread evenly
    through the ball.

**Build order step 6, built** (2026-11-13, rules v32, 5035c9f and ef2c79d; see
[GAME_01_PER_BODY_STEPS_PLAN.md](GAME_01_PER_BODY_STEPS_PLAN.md) › *Progress*):
- **The fast-pass fix:** a pair of bodies in a close pass steps in halves, quarters, … of a tick,
  down to 1/256, at most 0.005 of its own free-fall time. Everything else keeps 0.1 s, exactly as
  before.
- **Why so fine:** the error came from crossing a body's surface, where its pull changes slope; each
  crossing cost about (ω·dt)²/2 of the energy, ω being the body's own inner rhythm.
- **By pairs,** so every kick is equal and opposite and momentum stays exact. Levels are chosen from
  both ends of the tick, so a run reversed retraces itself.
- **Measured:**
  - `falls-from-above` keeps its energy within 0.001% for 30 minutes (it ran 2% high);
  - a new `dense-pass`, which used to fling its light body away, stays within 0.05%;
  - in the live sector a pair is refined in about 4% of ticks, the worst error in such a tick fell
    from 0.21% to 0.0005%, and stepping costs 1.7× what it did (about 3 µs a tick).
- **In the lab:** a Steps column in the Bodies panel, and a line in the Selected readout.

**Build order step 7, built** (2026-11-13, rules v33 and v34; e602b5d, e970d4d, 86bbe52; see
[GAME_01_WEIGHT_AND_CHANGE_PLAN.md](GAME_01_WEIGHT_AND_CHANGE_PLAN.md) › *Progress*):
- **Steady weight:** an anomaly weighs what the energy of its motion gives it, averaged over its first
  ten minutes, set once. A chaotic flow's weight no longer wanders with nothing paying for it (it swung
  ×1.5 to ×39), and every sighting of one object weighs the same.
  - **The Flow Probe now reads the swing:** "its motion swings ×1.87".
  - **The Gravimeter's "steady" is gone.**
  - **The sector is calmer:** fewer sightings flung to the edge.
- **Honest stale readings** (layers 2–4 built):
  - **every change** goes in the honest record;
  - **seen by a ship,** it marks each reading it touched "before the change" (kept, not used by the
    rules, replaced by any fresh one), dates a confirmed discovery (never cleared) and restarts work in
    progress;
  - **unseen,** nothing is said.
- **Tides** (the operator's choice: fly-bys only):
  - **a close fly-by heats both bodies,** paid for by their motion (Spitzer's tidal shock, reduced for
    slow passes);
  - **a heated body's own motion runs faster,** and it weighs more; its shape, dimension and chaos
    readings stay the same;
  - **the energy book closes exactly.**
- **Found:** with steady weight, most close passes are light bodies falling to and fro through heavy
  flows. Heating those makes weight feed itself, because the weight law makes motion energy heavy (as
  if light were about 4 units a second). So they wait for step 8, when light speed sets how much heat
  weighs. Today tides are rare in play.

**Build order step 8, built** (2026-11-13, rules v35 and v36; 775d80e, 77d5bad, de13304, a2e37e6; see
[GAME_01_RELATIVISTIC_MOTION_PLAN.md](GAME_01_RELATIVISTIC_MOTION_PLAN.md) › *Progress*):
- **Light speed 100, and nothing reaches it:** a push changes momentum, so speed only nears light's
  (special relativity's motion in Newton's gravity). Ships cruise at a quarter of it at most; a fall
  through a ring flow reaches 0.43 of it.
- **Clocks and Spin are live:**
  - a clock deep in a heavy pull runs a few percent slow; a ship at work says so in its status, and
    a field guide note, Light speed, explains it;
  - Spin is real, but too small to notice.
- **Heat weighs ΔE/c²,** so tides heat falls too:
  - a heated body's motion runs faster, and its weight barely moves; nothing runs away;
  - a body falling to and fro through a heavier one is caught in time (tidal capture), swinging
    inside, where the tide no longer changes. It is rare in the sector (1 of 75 light sightings in
    3 hours).
- **The Gravimeter** allows for its orbit's γ.
- **The Anchor's Time stays borrowed:** its own pull slows a clock by only 0.25%.

**Build order step 8b, built** (2026-11-14, no rules change; bd41112, b11ccea; see
[GAME_01_LAB5_PLAN.md](GAME_01_LAB5_PLAN.md) › *Progress*):
- **Light speed in the lab:** nothing can be pushed, placed, orbited or loaded at or above light
  speed; switching it on or lowering it past something faster slows that to 0.99 of it, and the lab
  says who. The lab opens on `sandbox` at the game's 100 (`empty` and `scatter` too).
- **Spawn controls:** the Force lab's Spawning section, in five folding groups (how many and how
  often; where and how fast; how long they last, with the clock factors; what appears, each entry on
  or off with its weight, size and numbers, any rule family added; the check at spawn). Apply is one
  Undo step, Game's values puts the game's back, each group can be drawn at random, and Save as picks
  a world up exactly.

**Next:** **build order step 9,** Nullspace. Its lab stage (9a) is drafted in
[GAME_01_NULLSPACE_PLAN.md](GAME_01_NULLSPACE_PLAN.md) (2026-11-16: saved for later, **not yet
reviewed or approved**; it also holds what was agreed in discussion: Nullspace is the same size as
the map, its sightings are the same kinds as ours, negative weight is a third thing, and the lab
tools asked for). The step: the parallel layer, the push
between the layers, finding it by its effects and the lab's view; rare true negative weight in the
lab; and the lab checks that a runaway pair runs and that flipping it slows it. A playtest after it. The build order from step 8b on was reshaped on
2026-11-14 (see *Build order*).

Calm triad flows are tabled (the operator, 2026-11-13; see *Tabled 2026-11-13*).

**After the build order:** discuss energy as a resource (the operator, 2026-11-13): heat, fuel,
slingshots, and the Tender as the fleet's battery. Claude's leanings are in *Energy as a resource*.

**Settled (2026-11-14):** galaxies, crossing the edge and multiplayer: the game is solo-focused
with multiplayer elements, a map inside its edge is a galaxy, and the build order is reshaped (see
*Galaxies, crossing the edge and multiplayer*, decisions 1 to 37).

**Still to do, in order, until done:**
1. ~~**Interlude Step 1: rules v5.**~~ Done (d956054): auto-linking, names and Link… in the
   logbook, the shadow puzzle (A + B + E, about 1 view in 3). Started a fresh world.
2. ~~**Interlude Step 2: a configurable interface.**~~ Done (482a444, e655243): movable,
   resizable panels and windows, a Settings window built from one registry, rebindable mouse
   (being removed in Step 3).
3. ~~**Interlude playtest**~~ played 2026-10-29; findings and decisions in *Interlude playtest*
   below.
4. ~~**Interlude Step 3: playtest fixes.**~~ Done (f7c72ad, 5b9fa1b, 9244b87, b8d2686,
   3dc2f95): the stacked-points leak, fixed mouse buttons plus zoom keys, tooltips, panel
   buttons that use the selection, and moving aids (T/G aiming, the move triangle, the 3D grid).
   Its playtest (2026-10-29) led to **3f** (3785960): T/G back to camera angles only, a reworked
   Shift-move that also works over anomalies, and the 3D grid on the floor grid's 100-unit cells.
   Then **3g** (5747837): a formations framework with even spacing as the basic
   formation (rules v6, fresh world), a move preview that follows the ships, and each ship's place
   marked. ~~Playtest of 3f and 3g~~ (2026-10-29): felt fine; see *Formations*.
5. ~~**Part 2 Step 6: witnessing, the Anchor, moving and fading sightings.**~~ Done (rules v7,
   fresh world):
   - **6a** (40a3599): sightings spawn on a seeded schedule (3 to 5 alive), drift slowly and fade after about 8 minutes unwatched.
   - **6b** (aa6df23): the Anchor, with a charge and no modes.
   - **6c** (46181da): the clock shown as a ring plus a warning, tethers, and faded entries in the logbook.
   - Watching slows a sighting's clock and the Anchor slows it further, to a 25% floor.
   - ~~**Step 6 playtest**~~ (2026-10-29): see *Step 6 playtest*. Lifetime and spawn numbers
     unchanged for now (`src/content/sector01.ts`).
6. ~~**Step 7: Forces (real vacuum gravity).**~~ Built (2026-10-30, rules v18 with the
   pre-playtest fixes; game repo through ca06f04, nothing pushed):
   - the four playtest fixes;
   - natural variation;
   - gravity on sightings and ships;
   - the force lab, with a tour and `npm run sweep`;
   - tuned laws;
   - the Anchor's Time and Place, the Tender, the Gravimeter;
   - Forces in the Lens, field guide and help;
   - a Ships tab in the logbook;
   - the pre-playtest fixes (4aafd74, ca06f04).

   See [GAME_01_PHYSICS_PLAN.md](GAME_01_PHYSICS_PLAN.md) › *Progress*. ~~Its playtest~~
   (PAUSE 2): played 2026-11-03; see *Step 7 playtest and the survey*.
7. ~~**Development tooling**~~ (2026-11-03, before the Step 7 playtest), planned in
   [GAME_01_TOOLING_PLAN.md](GAME_01_TOOLING_PLAN.md). Done: this design record moved into the
   game repo, with its `CLAUDE.md` (45d4e22); the golden record and guard (ea68e97); the
   pre-commit hook (1de1ef2); the probe (1f30ea6); the browser-verify skill (e744250); the
   permission settings (f9df1a2).
8. ~~**After the Step 7 playtest: the survey and the circling Anchor**~~ (2026-11-03, rules v20,
   fresh world), planned in [GAME_01_SURVEY_PLAN.md](GAME_01_SURVEY_PLAN.md). Done: the probe's
   orders at 0 s (a3ef0e1); the camera rides with a sighting (3711f54); the Anchor circles
   (4685154, v19); the survey (88f9d69, v20).
9. ~~**v20 playtest**~~ (2026-11-03): see *v20 playtest and the holds*.
10. ~~**Anchors that hold, sightings turned their own way**~~ (2026-11-03), planned in
    [GAME_01_HOLDS_PLAN.md](GAME_01_HOLDS_PLAN.md). Done: v21 (7ba2ccc), v22 (5c68532).
11. ~~**Quick scans that can read good**~~ (v23, the last commit; revert it if it doesn't feel
    right). Done; see [GAME_01_HOLDS_PLAN.md](GAME_01_HOLDS_PLAN.md) › *v23*.
12. ~~**The force lab, round two, and the wheel**~~ (2026-11-04, no rules change), planned in
    [GAME_01_LAB_PLAN.md](GAME_01_LAB_PLAN.md). Done: b0e6caf, a0312f6, 28a6782, 843db88,
    09a592f, d8559f1, c9b977c, 1ba623a, 45befd6, 2afbd6f.
13. ~~**The force lab, round three**~~ (2026-11-04, no rules change), planned in
    [GAME_01_LAB3_PLAN.md](GAME_01_LAB3_PLAN.md). Done: 984f64e, 7bd257c, 9afbdd5, c7b2e18,
    a72ba41, d9c4e98, 74dd112.
14. ~~**The force lab, round four**~~ (2026-11-05, no rules change), planned in
    [GAME_01_LAB4_PLAN.md](GAME_01_LAB4_PLAN.md). Done: 6c52d8e, c6882d9, f124e17, 22e4b76,
    c26bff2, 13ae2f8, fe4cbc7, d69f025. Follow-ups (2026-11-08), what a body orbits and the field of
    pull, planned in [GAME_01_LAB_ORBIT_PLAN.md](GAME_01_LAB_ORBIT_PLAN.md): 393f359, 7b0b7fe, da6d61d.
15. ~~**Lab work on the emergent ruleset**, then the playtest on a fresh world~~ (2026-11-08): the
    lab work is fine for now; the playtest went well, and quick scans stay.
16. ~~**Rules v24: no manual aiming, and reading ages.**~~ Done (2026-11-08), planned in
    [GAME_01_V24_PLAN.md](GAME_01_V24_PLAN.md): 343464c, 5dd51ff.
17. ~~**Gravity at scale**~~ (design first, then build it for real): designed in *Gravity at scale
    and the long-form world*; folded into the build order (2026-11-12) as steps 6 (per-body steps,
    the fast-pass fix) and 10 (the larger world).
18. ~~**Lab: rule families**~~ (2026-11-11, no rules change), planned in
    [GAME_01_LAB_RULES_PLAN.md](GAME_01_LAB_RULES_PLAN.md). Done: b3786b7, 04199b4, 82655ec, b60a0d1,
    b5f6a59, 4cd10cb, a71a3aa.
19. **End-of-Part-2 playtest.** Tabled (2026-11-08).
20. **Honest-AI playtest.** Tabled (2026-11-08). Claude plays a fresh world through
   `window.geometrica` only, then compares with how a human plays. The sim MCP server (see
   *Development tooling*) is built here.
21. **The build order** (approved 2026-11-12), 12 steps, below in *Build order*, with the technical
    guide in [GAME_01_BUILD_ORDER_PLAN.md](GAME_01_BUILD_ORDER_PLAN.md). Each step gets its own plan
    first. Step 1 done (2026-11-12, rules v25): the faceted classification, in
    [GAME_01_CLASSIFY_PLAN.md](GAME_01_CLASSIFY_PLAN.md). Step 2 done (2026-11-12, rules v26–v27): the catalogue became families, in
    [GAME_01_FAMILIES_PLAN.md](GAME_01_FAMILIES_PLAN.md). Step 3 done (2026-11-12, rules v29):
    polynomial flows as triad flows, two chaotic ones in the sector and the calm one left out, in
    [GAME_01_TRIAD_FLOWS_PLAN.md](GAME_01_TRIAD_FLOWS_PLAN.md). Step 4 done (2026-11-13, rules v30):
    shrinking maps, clouds whose parts give a dimension that isn't whole, a 4D and a 5D one in the
    sector, in [GAME_01_SHRINKING_MAPS_PLAN.md](GAME_01_SHRINKING_MAPS_PLAN.md). Step 5 done (2026-11-13, rules v31):
    the map edge, a soft wall that turns everything back, in
    [GAME_01_MAP_EDGE_PLAN.md](GAME_01_MAP_EDGE_PLAN.md). Step 6 done (2026-11-13, rules v32):
    per-body steps, close passes stepped finer by pairs, in
    [GAME_01_PER_BODY_STEPS_PLAN.md](GAME_01_PER_BODY_STEPS_PLAN.md). Step 7 done (2026-11-13,
    rules v33 and v34): steady weight, honest stale readings and tides in fly-bys, in
    [GAME_01_WEIGHT_AND_CHANGE_PLAN.md](GAME_01_WEIGHT_AND_CHANGE_PLAN.md). Step 8 done (2026-11-13,
    rules v35 and v36): relativistic motion, light speed 100, and heat that weighs ΔE/c², in
    [GAME_01_RELATIVISTIC_MOTION_PLAN.md](GAME_01_RELATIVISTIC_MOTION_PLAN.md). Step 8b done (2026-11-14, no
    rules change): the lab's light-speed fixes and spawn controls, in
    [GAME_01_LAB5_PLAN.md](GAME_01_LAB5_PLAN.md). Next: step 9, Nullspace (the order from 8b on
    reshaped 2026-11-14).

After that: the future items (economy and upgrades as logistics only, with energy as the resource,
to discuss first: see *Energy as a resource*; a plate overhaul) and the *Tabled* list below.

**Build order (approved 2026-11-12; to-do item 21).** The operator agreed every recommendation so
far; this puts them in order. The technical guide: [GAME_01_BUILD_ORDER_PLAN.md](GAME_01_BUILD_ORDER_PLAN.md). The spine: read the world honestly, fill it with rules, make the physics
trustworthy, add rules, grow the world, share it, then the technology to discover. Each step gets
its own plan; physics is checked in the lab first; "rules" marks a rules bump. It replaces item 17
(gravity at scale became steps 6 and 10).
1. **The faceted classification** (rules; large). Facets, each earning its own tier; shapes in any
   dimension, described by what is measured; regular shapes named in every dimension; a shape
   confirmed when good views agree on it; names as labels; identity as family and numbers; a kind
   for credit; logbook filters and agent API queries. Checked first in the lab against the rule
   families. First because everything made by a rule passes through it, and today it can't read a
   3D or 5D shape.
2. **The catalogue becomes families** (rules; medium to large). Rule numbers on grids; the sector
   draws from the four families through one recipe (one region), with a simple check (bounded,
   moving, readable); today's objects become family settings (the tesseract is mirrors 4·3·3 off
   mirror 1, Lorenz-96 the ring at N 5, F 8); the reveal shows the rule and its numbers; the logbook
   keeps who first found each kind. A natural point for the tabled End-of-Part-2 playtest.
3. **Polynomial flows** (lab, then the recipe; medium): the rule for motion, the search and its
   rule map, flows chosen near the edge of chaos.
4. **Shrinking maps** (lab, then the recipe; medium): the rule for shape, and a new reading, the
   dimension that isn't whole (an instrument change and a facet).
5. **The map edge** (rules; small): a spring wall at the sector's radius in place of fading what
   leaves, its radius a world setting. Small, and the parallel layer's pushes need it.
6. **Per-body steps** (rules; medium): the fast-pass fix.
7. **Weight from somewhere, and anomalies that change** (rules; large): close the energy book,
   changes in play, and stale readings' layers 2 to 4. Growth's foundations.
8. **Relativistic motion** (rules; medium): a top speed below light for everything, each ship
   class's engines below it, and a chosen c.
9. **Nullspace** (lab, then the game; medium to large): the parallel layer, the push between the
   layers, finding it by its effects, and the lab's view of either layer. A playtest after it.
10. **The larger world** (several plans; very large): the path ahead shown while moving; gravity
    by a tree of summaries (measured against every pull summed); chunks inside the edge, each made
    from the seed and its place only; regions like biomes, wilder with distance; detail by distance,
    with chunks that keep moving; saves as chunk snapshots with upgraders.
11. **The shared world** (very large): real servers with browsers as clients; first finders' names
    shared; damage, and limits on player-made mass; waits retuned for shared time.
12. **Technology to discover** (tabled): the negative-weight drive (after 8 and 9), wormholes, the
    warp; growth (after 7); the deduction instrument; stakes on the way home.

**Reshaped 2026-11-14** (approved by the operator; see *Galaxies, crossing the edge and
multiplayer*). The game is solo-focused with multiplayer elements, and each new piece starts at its
smallest version. From step 8b on, this replaces steps 9 to 12 above; each step still gets its own
plan before it is built.
- **8b. Lab round five** (small; lab only, no rules change): the three light-speed fixes (speeds
  capped when light speed is switched on or lowered; Push refuses speeds at or above it; the lab
  starts at light speed 100), and the spawn controls (decision 37). First, because steps 9 and 10
  are tried in the lab.
- **9. Nullspace:** the parallel layer, the push between the layers, finding it by its effects and
  the lab's view, as planned; plus rare true negative weight, in the lab first; and the lab checks
  that a runaway pair runs, and that flipping it slows it (decision 31). A playtest after it.
- **10. Two galaxies and one crossing**, in three plans:
  - **10a. Physics** (rules bumps): the sim's own maths functions (decision 35); the rim's pull in
    place of the spring wall (the same for every weight, escape a check on speed, thin places in
    broad lobes); lifetimes that follow weight, with a measure of how many sightings a held heavy
    core catches.
  - **10b. Ships:** the Anchor's tow order and the Gravimeter's rim sounding; the Mothership (built
    heavy, docking, carrying, and the pair's ride and flip orders).
  - **10c. The second galaxy:** made from the seed; the trip across the gap (a distance that takes
    minutes) and arrival; saves as snapshots carrying the fingerprint chain, in the browser's larger
    storage; the path-ahead line, to plan flings and pairs.

  A playtest after it.
- **11. Building and the economy** (decision 30; a design round first): energy as a resource (fuel,
  the Tender as the fleet's battery, slingshots as the real harvest); the Mothership builds units;
  structures, the first the signal tower; upgrades that extend reach.
- **12. Multiplayer elements** (in place of the shared world): the ledger (append-only, first
  finder per kind, claims fingerprinted, the first find of each kind always replayed); signal
  towers linking galaxies, reports after the light delay, boosters; traces of other players; hubs;
  co-op galaxies on a server, with damage and limits on player-built mass, and waits retuned for
  shared time.
- **13. The wider universe** (after playtests): the galaxy map with lines to the galaxies in reach;
  many galaxies from the seed, wilder the farther from home; inside a big galaxy, only if needed,
  chunks, regions like biomes, tree gravity and detail by distance.
- **14. Technology to discover** (tabled): warp routes after a first crossing, wormholes; growth,
  the deduction instrument, stakes on the way home.

Gone: one world split across servers, handing bodies over at borders.

**Plans** (each a copy of a file under `~/.claude/plans/`; keep both in sync):
- Draft, not yet approved: [GAME_01_NULLSPACE_PLAN.md](GAME_01_NULLSPACE_PLAN.md), from
  `step9a-nullspace-lab.md`: build order step 9a, Nullspace in the lab (two layers, negative
  weight, lab tools; no rules change), with step 9b (the game) in outline.
- Done: [GAME_01_LAB5_PLAN.md](GAME_01_LAB5_PLAN.md), from `step8b-lab-round-five.md`: build
  order step 8b, the lab's light-speed fixes and spawn controls (no rules change).
- Done: [GAME_01_RELATIVISTIC_MOTION_PLAN.md](GAME_01_RELATIVISTIC_MOTION_PLAN.md), from
  `step8-relativistic-motion.md`: build order step 8, relativistic motion, and heat that weighs ΔE/c²
  (rules v35, v36).
- Done: [GAME_01_WEIGHT_AND_CHANGE_PLAN.md](GAME_01_WEIGHT_AND_CHANGE_PLAN.md), from
  `step7-weight-and-change.md`: build order step 7, steady weight, honest stale readings and tides
  (rules v33, v34).
- Done: [GAME_01_PER_BODY_STEPS_PLAN.md](GAME_01_PER_BODY_STEPS_PLAN.md), from
  `step6-per-body-steps.md`: build order step 6, per-body steps (rules v32).
- Done: [GAME_01_MAP_EDGE_PLAN.md](GAME_01_MAP_EDGE_PLAN.md), from `step5-map-edge.md`: build
  order step 5, the map edge (rules v31).
- Done: [GAME_01_SHRINKING_MAPS_PLAN.md](GAME_01_SHRINKING_MAPS_PLAN.md), from
  `step4-shrinking-maps.md`: build order step 4, shrinking maps and clouds (rules v30).
- Done: [GAME_01_TRIAD_FLOWS_PLAN.md](GAME_01_TRIAD_FLOWS_PLAN.md), from `step3-triad-flows.md`:
  build order step 3, polynomial flows as triad flows (rules v29; two of the three objects).
- Done: [GAME_01_CLOSING_FIX_PLAN.md](GAME_01_CLOSING_FIX_PLAN.md), from `closing-test-fix.md`: the shadow
  says when a path is too close to call (rules v28).
- Done: [GAME_01_FAMILIES_PLAN.md](GAME_01_FAMILIES_PLAN.md), from `step2-catalogue-families.md`:
  build order step 2, the catalogue becomes families (rules v26 and v27).
- Done: [GAME_01_CLASSIFY_PLAN.md](GAME_01_CLASSIFY_PLAN.md), from `step1-faceted-classification.md`:
  build order step 1, the faceted classification (rules v25).
- Approved, building step by step: [GAME_01_BUILD_ORDER_PLAN.md](GAME_01_BUILD_ORDER_PLAN.md), from
  `please-draft-your-last-joyful-lamport.md`: the 12-step build order's technical guide.
- Done: [GAME_01_LAB_RULES_PLAN.md](GAME_01_LAB_RULES_PLAN.md), from `lab-rule-families.md`: rule
  families in the force lab (mirrors, coupled rhythms, a ring, settling points) and the rule map.
- Done: [GAME_01_V24_PLAN.md](GAME_01_V24_PLAN.md), from `v24-no-manual-aiming.md`: rules v24,
  no manual aiming or Capture, and reading ages.
- Done: [GAME_01_LAB_ORBIT_PLAN.md](GAME_01_LAB_ORBIT_PLAN.md), from
  `lab-orbit-centre-field-of-pull.md`: what a body orbits (the sphere of influence), Orbit worked
  out as it applies, and the field of pull.
- Done: [GAME_01_LAB4_PLAN.md](GAME_01_LAB4_PLAN.md), from `yes-both-and-please-wiggly-turtle.md`:
  the force lab, round four (three panels, foldable sections, new anomaly edits).
- Done: [GAME_01_LAB3_PLAN.md](GAME_01_LAB3_PLAN.md), from `13-ack-14-fine-purrfect-gem.md`: the
  force lab, round three (live edits, exact saves, spawning, truth holograms, gravity spheres).
- Done: [GAME_01_LAB_PLAN.md](GAME_01_LAB_PLAN.md), from `happy-doodling-token.md`: the force
  lab, round two, and the wheel.
- Done: [GAME_01_HOLDS_PLAN.md](GAME_01_HOLDS_PLAN.md), from `anchors-orientation-quick-scans.md`:
  after the v20 playtest (Anchors that hold, sightings turned their own way, quick scans).
- Done: [GAME_01_SURVEY_PLAN.md](GAME_01_SURVEY_PLAN.md), from `6-ack-7-ack-breezy-glade.md`:
  after the Step 7 playtest (the survey, the circling Anchor, small fixes).
- Done: [GAME_01_TOOLING_PLAN.md](GAME_01_TOOLING_PLAN.md), from `geometrica-dev-tooling.md`:
  the development tooling.
- Step 7: [GAME_01_PHYSICS_PLAN.md](GAME_01_PHYSICS_PLAN.md), from
  `good-point-for-the-imperative-church.md`: Step 7 (Forces), the fixes and the force lab.
- Part 2: [GAME_01_PART_2_PLAN.md](GAME_01_PART_2_PLAN.md), from
  `okay-thank-you-for-cheeky-book.md`. Steps 4–6 are done; its Step 7 points to the physics plan.
- Done: [GAME_01_INTERLUDE_PLAN.md](GAME_01_INTERLUDE_PLAN.md), from `save-your-old-plan-zany-gizmo.md`.

**Run it:**
- **Preview:** "game" from this repo's `.claude/launch.json`.
- **Commands:** `npm test`, `npm run typecheck`, `npm run build` (more in `CLAUDE.md`).
- **Node:** `C:\Program Files\nodejs`, on the PATH.

**State:**
- **Game repo:** committed through build order step 8b (b11ccea; the last rules change 77d5bad, v36). Nothing pushed.
- **Saves:** the game's rules are now version 24; earlier saves don't load. Every commit that
  changes the simulation bumps them, and each time the operator chose a fresh world over replaying
  the old one.
- **Design record:** this `design/` folder, moved from the idea home on 2026-11-03 (its earlier
  history stays in the idea home's git log). The idea home keeps the universe material and a
  short note of the leanings about the wider universe.

## Vision (operator's words, condensed)

A 3D space game in a browser: navigate across a universe, encounter Geometrica's
entities, and through play produce observations that are shared and that shape how
the world generates and evolves. Playable by humans and AI together. Core question:
**"What can AI and humans see together, interact with together, learn together?"**
The seed should grow beyond the operator's material and become its own thing.

## Leaning decisions (operator, 2026-10-27)

| Topic | Leaning |
|---|---|
| Reference feel | Homeworld-style 3D fleet control and **observability** (zoom from one ship out to the galaxy map; jump between perspectives). Feel only — original code and art, modernized controls. |
| Combat | Undecided; not in early scope. |
| Mode | Solo / co-op first; multiplayer later. Time can be slowed, paused, sped up. |
| Engineering stance | No rush. Design for scalability, security, optimization from the start. |
| Observation | **Not player-written uploads.** Observations are produced by using the game's tools — units, movements, senses, instruments, factions. Different units/factions sense different things and return different data. |
| The wider universe | Leanings about Geometrica beyond this game (its director and how generation is approved, canon, world topology, related projects, scale, hardware) are kept with the universe material, outside this repo. |
| Shared visibility | Players see each other's observations — community and communication are the point. |
| First slice | Small 3D region, 2–3 ships, 2 forms running their real math, an observation tool, observations saved locally. |
| Dimensionality | The world contains n-dimensional objects; instruments report 2D/3D projections so humans can visualize beyond our perception. |
| Discovery loop | Anomaly → send an instrument (e.g. a spatial analyzer: "an n-D object is here") → gather more data with other units/instruments → classification (e.g. "a portal to the fractal (5D) plane") → published as a branch update other players can pull into their worlds. |
| Building | Players can build structures to navigate to planes or parts of the world. |
| Language | Whatever AI is most competent in → TypeScript (browser + server + shared sim). |
| Long-term goal | Multiplayer interactive sandbox. |
| Classification | **Rules decide, director narrates.** Deterministic evidence rules classify; the director is a companion — lore, setting, tips for new players — never the judge. |
| Visuals | Ultimately visually stunning 3D. For now a simple, Homeworld-like look (dark space, simple ships) to save compute. **Detailed plates** are the discovery reward ("wow, that's cool to look at"). |
| Time model (**confirmed** 2026-10-27) | Server-authoritative fixed-tick simulation, real-time feel via client interpolation, high-level orders (move, deploy, scan) that take time to execute. Solo/co-op worlds can pause and change speed; shared worlds can't pause for everyone. |
| Plates (**confirmed**) | Built procedurally from each object's hidden data, so every discovery's plate is unique and derived, not decorated. |
| Prototype 1 anomalies (**confirmed**) | A 24-cell rotating in 4D (rigid, symmetric) and a Lorenz-96 chaotic attractor in 5D (N=5, F=8). Fractal (DLA) anomaly deferred. |
| Prototype 1 home | `GAME_DEV/geometrica-game-01/` — TypeScript, Vite, Three.js; sim in a Web Worker as the stand-in server. Plan: `~/.claude/plans/lets-go-with-a-wobbly-hanrahan.md`. |

## Prototype 1 status (2026-10-27)

Built and playable in `GAME_DEV/geometrica-game-01/`. The full loop works end to end:

> signal bearing → detection → three instruments → rule classification → reveal → procedural plate

- **Played by both kinds of player:** a human in the browser, and an AI agent through `window.geometrica`.
- **Verified:** 24 tests (determinism, math oracles, masking, replay); hidden specs confirmed absent from the page bundle.

## Playtest 1 feedback and prototype 2 direction (2026-10-27)

| Topic | Decision / leaning |
|---|---|
| Map view | Losing vertical camera control at map scale is a bug, not design. Keep free 3D orbit at every zoom. |
| Anomaly placement | Spread anomalies through the full 3D volume, seeded, to make exploration matter. |
| Observation gameplay | Build **A** (the shadow puzzle: counts come from the shadow actually seen, so the player must find a revealing view), **B** (look-alike objects that careful measurement tells apart), and **D** (anomalies push back on ships). |
| Rejected | **C** (player proposes a classification): it demands a math background. Pillar: *the game must be enjoyable without knowing what a Klein bottle or torus is.* |
| Tone and pressure | Mostly meditative, with real pressure: anomalies **move and exist only for a limited time**, so success under a time crunch feels like the urgency of a fight, without combat. |
| Misleading evidence | Accepted and intended: evidence can mislead, and skill means learning to gather clean evidence. |
| Economy (future, not now) | Identifying shapes rewards resources, spent to upgrade instruments and build new ones. **2026-11-13:** energy as the logistics resource; leanings in *Energy as a resource*. |

| Recurring anomalies | The same anomaly recurs; the player must recognize it themselves. A provisional result should teach something actionable, so a better-planned observation next time earns more. |
| Pause | Keep free pause in solo worlds. Juggling multiple anomalies still supplies the pressure; live servers won't have pause. |
| Names | Keep the real math names: knowing them is skill expression. The game should spark curiosity about math while staying approachable for the uninitiated. |
| Missed anomalies | They leave a trace in the player's **logbook**: unfinished logs to return to, which also drives "complete the hunt for all the anomalies". |
| Build order | Proposed: foundation (3D placement, free map camera, vertical movement) → A → B + classification tiers → moving/expiring anomalies → D. Agreed in principle, held until the discussion settles. |

| Linking recurrences | **Manual**: the player links a sighting to a logbook entry as a hypothesis, and evidence confirms or contradicts it. Fall back to automatic linking if this proves too hard. |
| Pressure model | **Witnessing stabilizes**: anomalies hold while observed and drift or fade when unwatched. The pressure is *where you go*, not how fast you can position around a fleeting object. Works in live worlds without pause. |
| Hunt progress | Show only *seen vs completed* (e.g. found 4 shadows, completed 2 → 2/4). Never reveal the catalogue's size; players never know if they have met every entity. |
| Upgrades (future direction, **noted**) | Logistics and resilience: ship speed, stability against anomaly forces, turn rate, observation range, more TBD. Principle: upgrades extend *reach* (where you can go, what you can survive) and never do the perceiving for you; the shadow puzzle and evidence skill stay the player's. |

| Stability unit (proposed, **noted**) | A dedicated ship that *slows* an anomaly's clock but never stops it, so anomalies can't be held indefinitely. Creates a micro-game of where to park it, and is an upgrade/resource sink. Leaning (Claude): observing ships give a small slowdown; the stability unit gives a strong one; stacking has diminishing returns and a floor; the unit runs on a charge that drains while holding and recharges while idle. **No mode choice** (operator, 2026-10-27): wanting more time is already solved by the clock: pause or slow it in solo worlds. Working name: **Anchor**, from the canon's archetype list. Lands with the witnessing step. |

## Prototype 2 · Part 1 status (2026-10-27)

Built in `GAME_DEV/geometrica-game-01` (commits 3575b4e, 1220541, 06d2579).
- **3D sector:** nine anomalies seeded through the volume, distant landmarks, a free map
  camera (T/G/R), height tools.
- **Shadow puzzle:** hold a view, drag to swing the pair, live clarity, capture (C).
- **Look-alikes and grades:** evidence graded good/weak with plain reasons; provisional
  (plain words, can be wrong) vs confirmed (real name, never wrong).

Deviations from the plan, all decided during build:
- The dimension look-alike is a 6D torus flow with a faint direction, not Lorenz-96 N=6
  (N=6 has no faint mode).
- The loop period is 40 s.
- Continuous clarity counts only overlaps the view causes (a retracing loop would
  otherwise never have a clean view).

Next: midpoint playtest, then Part 2 (recurrences + logbook, witnessing + Anchor, pushback).

## Midpoint playtest (2026-10-27)

| Topic | Decision / finding |
|---|---|
| Camera keys | WASD pans the horizontal plane, **R/F rise and sink**, Q/E turn. Focus moves to V. T and G toggle (press again to go back). To be tested for feel. |
| Rebinding (**decided**) | Every key is rebindable, from a key-binding menu. RTS players control differently; the keys above are only defaults. Built: two slots per action, saved per browser. Shift and Esc stay fixed. |
| Height on right-click | **Shift + right-drag**: press where to go, drag up or down for height, release. Mirrors M + Shift. |
| Lens | Slower typing (about reading speed) with a **scrollable history** of past lines. |
| Map height stalks | Intended; keep. |
| Camera pull bug | **Found with the B-key recorder.** Keys held when the right mouse button was released never registered as released. A right-click over the HUD opened the browser's own menu, and while it's open the keyboard goes to the menu. Fixed (commit c618627). |
| Shadow puzzle difficulty | Not a rendering bug: the clarity formula is too lenient. 96–100% of random views of the rigid shapes read a perfect 100%. Kept simple for now; to be tuned later (see `scripts/clarity-survey.ts` in the game repo). |
| Evidence display (**decided**) | **Never give away information.** Each evidence row shows only what the player earned, per anomaly. Four states: unknown (blacked out) → measuring (the instrument's own clock) → revealed → re-measuring (the earned value stays, then "new reading kept" or "earlier reading was stronger"). No max timers. Built (commit 8a3b757). |
| Watch time | A plain **"watching m:ss"** clock on every live shadow, rigid or flowing, with no target. Always on for now. Whether a field-guide note should switch it on is decided after playing with it. Built (8a3b757). |
| Deep-scan bar | Bug: it filled on the quick scan's 10 s clock. Fixed (8a3b757). |
| Control groups (**decided**) | Number = recall (twice: camera), Ctrl + number = set, Shift + number = add. Groups 1–9; keys and both modifiers rebindable; 10 ships per group, configurable; over-cap refused with a message. The 1–4 ship keys are removed. Interface-only. Built (8a3b757). |
| Field guide (**decided**) | A logbook that starts **blacked out** and reveals lines, units, anomalies and entries as you play. Mechanics notes unlock by **experience** (being misled, then corrected), cite the player's own data, deepen in three steps, and **never give exact thresholds**. Lands with the logbook (Part 2, Step 5). |
| Recurrences + evidence | A new sighting always starts blacked out. Linking it to a logbook entry shows that entry's evidence, labelled "from your logbook entry". |
| Removing from groups (**decided**) | Alt + number removes the selected ships from a group (a third rebindable modifier). Clicking a group badge on a fleet card takes that ship out. Built (b1ec445). |
| Shift move (**reworked**) | Holding Shift shows the M-move disc under the cursor first, so the destination is visible before choosing height. Then right-press, drag up or down, release. Built (b1ec445). |
| Sector contents | Sector 01 holds exactly **9** anomalies, one per catalogue entry, static. Fully collectable in this prototype. From Step 5 on, sightings recur and fade, and the logbook shows only seen vs completed. |
| Information leaks found | (1) Lens claimed "every contact in this sector" was classified when only the found ones were. Fixed (b1ec445). (2) Designations (α…ι) follow placement order, so gaps reveal undiscovered anomalies and the count. **Step 5:** name sightings in the order they're found. |

| Pooled vs confirmed (**decided in build**) | Linking pools readings and gives a plain-words verdict that is always **provisional**. A **confirmed** verdict still needs one sighting's own evidence. Reason: a wrong link plus pooled good readings could otherwise "confirm" a wrong identity, and confirmed must never be wrong. Matches the recurrence idea that a better-planned observation *next time* earns the confirmation. |
| Recurrences in Step 5 | Static for now: Sector 01 has 9 objects in **14 sightings**, so 5 repeats. Each repeat differs in id, place, size (±15%) and phase. Spawning and fading arrive in Step 6. |
| Logbook orders | `link`/`unlink` are instant, even paused, because the logbook is the player's notebook. They're recorded and replayed like any order. |
| Field guide | 11 notes on 4 pages (Dimension, Shadow, Dynamics, plus **Sightings**, which teaches linking). They unlock by experience, quote the player's data and cite observations. Locked text never leaves the server. |
| Logbook replaces Discoveries | Top-bar **Logbook n/m** (L): entries with pooled readings, shadow thumbnails, contradictions, plates, unlink; "Link to…" compares side by side. |
| Honest-AI test | Wanted, but later, once more systems exist. |

Part 2 plan, redrafted: `~/.claude/plans/okay-thank-you-for-cheeky-book.md`. Steps 4 and 5 are done (Step 5: commit b318b9a). Paused for the interlude below; then Step 6, witnessing, the Anchor, and moving or expiring sightings.

## Step 5 playtest and the interlude (2026-10-28)

| Topic | Decision / finding |
|---|---|
| Shadow puzzle (**decided**) | A capture became good by waiting, not aiming: a flow's "closes / never repeats" was read from the hidden path, so the view didn't matter, and almost every angle passed the bar. Chosen: **A** one fair, stricter bar, measured against the shadow's own spacing so it means the same for every object and carries nothing hidden; **B** muddy views can make a flow *seem* to close (a wrong, weak reading, like hidden corners on a rigid shape); **E** a clarity history strip under the meter (warmer / colder), also in the agent API. Target: **about 1 view in 3** reaches the bar. Rule kept: a good reading is never wrong. Held back: exposure time (C), two-view agreement (D); distance arrives with pushback (F). |
| Linking (**decided**) | Linking means "these sightings are one object". In this catalogue each kind exists once, so two sightings confirmed as the same thing are the same object. **Auto-link:** confirmed sightings file themselves into one entry (it also keeps the logbook uncluttered); a confirmation that contradicts a link splits it. Manual links remain for guesses before confirmation. Also: the link chooser shows names, and every logbook entry gets **Link to…**. If individual objects (two different tesseracts) arrive later, revisit. |
| Quick scan | No reason to use it yet; its role is triage under Step 6 time pressure and Step 7 pushback. Cut or rework if it is still pointless after that. |
| Configurable interface (**decided, standing goal**) | Every panel can be dragged and resized, with the layout saved per browser and a reset. Every key ~~and mouse button~~ is rebindable (mouse buttons fixed again after the interlude playtest, 2026-10-29). Presentation values (Lens speed, UI scale, camera speeds) are settings. Built now, as a framework, because more panels are coming. |
| Saves | Rules v5 starts a **fresh world**; older saves keep being refused (operator's choice). |

## Interlude playtest (2026-10-29)

| Topic | Decision / finding |
|---|---|
| Shadow puzzle | The stricter bar (A + B + E) **feels nicer to play**. Keep. |
| Panels | Dragging, resizing, folding and the saved layout all work. |
| Anomaly-panel buttons (**decided**) | The buttons don't use the selection. Scan, Deep scan and Probe send every ship of that kind, and Deploy all sends the whole fleet. Hold view takes the first two scouts in the fleet list, even if they are holding a view elsewhere. Harmless with today's one-of-each fleet, wrong once there are several of a kind. **Decided:** selected ships of that kind always go, even busy ones (selecting is how you reassign). With none of that kind selected, the nearest idle one goes (idle = no order), never a busy one. With none idle, the button greys out and its tooltip says why. Hold view takes the selected scouts first, then the nearest idle scout to make a pair. Deploy all becomes **Deploy**: the selection, or with nothing selected the nearest idle ship of each kind. Each button's tooltip names who will go. Interface only: no rules change. |
| Mouse rebinding (**decided: removed**) | Didn't work in play, and there was no strong case for it. One flaw found by reading: while a mouse slot waited, any left click was taken as the new button, even one meant to cancel. **Decided:** the mouse buttons are fixed. Kept: the back and forward buttons as key slots, the mouse timings, the camera inversions, and the two mouse modifiers (add to selection, move preview), rebindable with the keys. New: **Zoom in / Zoom out** key actions (held, rebindable; Page Up / Page Down by default, since − and = are game speed); the wheel keeps zooming. A single "swap left and right" setting can come later if anyone needs it. |
| Diagonal moves (**decided**) | Takes learning, and diagonals are hard to judge. **3D grid:** a faint lattice, fainter than the floor grid and on its spacing. Its lines are fixed in the world, and only the part in front of the camera is drawn, fading with distance. A setting turns it off (on by default while learning; it can be removed later). Operator's aim: navigating without leaning on grids makes a more beautiful game that looks less like a maths project. **T/G while aiming a move:** from above (T), the mouse moves the destination across the flat plane at the same height; from the side (G), the mouse moves its height only. Other views aim as before. Simple for now; revisit after the proof of concept. *(Dropped after the Step 3 playtest; see below.)* |
| Shift + right-drag (**decided**) | Draw the whole triangle. The flat leg and the height leg already show; add the straight line the ships will fly and mark its angle, with the climb or dive in degrees beside the height readout. A readout to help, never something you need (no maths required). No snap key. |
| Tooltips (**decided, standing goal**) | Use tooltips throughout the design, with a setting to turn them off. They let the world and many tasks read at a glance without opening menus. Today only some buttons carry the browser's own slow, unstyled titles. Like every panel, a tooltip shows only what the player has earned. **Scope:** the HUD, ships and anomalies. **Built now**, as part of the framework, so every later addition knows it needs one. |
| Plate overhaul (**noted, later**) | Ideas: the plate as a rendered, animated shadow of the object; movable (turn it), with scales to adjust its parameters; flavor text. For examples, see `GAME_DEV/semantic-graph-visualizers/`: the projection, shape-and-graph and persistence labs have dimension and threshold sliders. Stays *derived, not decorated*: the animation is the object's real math. |
| Ctrl + number (**known, not fixing now**) | Setting a group with Ctrl + number doesn't work, as predicted: the browser takes Ctrl + number to switch tabs before the game sees it (operator confirmed). The set-group modifier can be rebound in Settings → Controls meanwhile. |
| Stacked-points leak (**decided: fix**) | The live shadow and every captured observation list every corner of a rigid shape, stacked ones included, plus every edge and which corners are stacked. An agent counts the list and gets the true count from any angle; a human with developer tools could too. Smaller, for everyone: "4 points overlapped" in the capture text, the Lens line and the plate lets you add up the true count. **Fix:** the sim sends only what can be seen. Each stack becomes one point, the edges are re-pointed and doubled ones dropped, and the text says "some points overlap" with no number. The amber stacks stay. Readings and grades don't change, so the rules stay v5. Predates the interlude. |

## Step 3 playtest (2026-10-29)

| Topic | Decision / finding |
|---|---|
| T/G while aiming (**dropped**) | The new path line and climb angle already fix the confusing perspective, so T and G are camera angles again, nothing more. A report that G still aimed across was most likely the side view being dropped by zooming out (the map tips the camera) or by a right release that had already sent the move. |
| Shift-move (**reworked**) | It used to hang: after a right-press only the height moved, releasing Shift did nothing, and releasing the right button sent the move. **Now:** hold Shift and aim across; drag with the right button for height; release it to aim across again, keeping the height and carrying on from the same spot (no jump to the cursor); a right-click without dragging sends; letting go of Shift cancels at any point, and the press then does nothing. A left-click can't send, because Shift + left-click adds to the selection. |
| Moving over an anomaly (**fixed**) | It was a side effect, not a designed exclusion: a right-press on an anomaly meant "deploy", so the Shift aim gave way. The blind spot was the anomaly's area on screen, so it also blocked points in front of or behind it. Agents never had it, so keeping it would have split human and AI play. **Now:** while Shift-aiming, a right-press means move wherever the cursor is; a plain right-click still deploys. If ships shouldn't sit inside anomalies, that belongs in the sim for everyone (Step 7 pushback). |
| 3D grid scale (**fixed**) | It matched the floor grid only up close and thinned to 200 or 400 units when zoomed out, exactly where both show. **Now:** 100-unit cells at every zoom. It reaches about the camera's distance, 4 to 7 cells (400 to 700 units), as a ball in front of the camera, and dims at map scale so the floor grid leads. A 10-cell reach was tried and read as a dense mesh when zoomed out. Operator: it does make moving through 3D space and drawing the lines easier. |
| Idle fallback | Confirmed and kept as is: a ship with any order, moving included, is busy and never taken by the fallback. Hold position clears the order, so a stopped ship counts as idle. No change for now. |
| Calling off a scout pair | Kept as is for now. Hold position (X) on either scout releases both; a Release button on the panel can come later. |

## Formations (2026-10-29)

| Topic | Decision / finding |
|---|---|
| Move preview origin | The preview was drawn from the selection's centre as it was when the aim began, so a ship already flying left its drawing behind. **Now:** it is drawn from where the ships are now, while the destination only moves with the mouse; the readout's height and angle are measured from the ships as they move. |
| Formations (**decided: framework now, a dedicated step later**) | A move order may name a formation; the sim places the ships with it, and the preview runs the same function, so it shows where each ship will end up. A formation receives the ships, the target, the direction of travel and where every other ship will come to rest. |
| The basic formation (**decided**) | **Even spacing:** every ship arrives at the chosen point, as close to it as the hulls allow without touching (operator: overlapping looks wrong and breaks immersion, since ships can't share space in a 3D world). The ships are packed on a face-centred cubic lattice with one cell per largest hull plus 3 units of clearance, facing the direction of travel. The places nearest the point are filled first, and a lone ship lands on the point itself. |
| Parked ships (**decided**) | Places that would overlap where any other ship rests (parked, measuring, or already sent there) are skipped. Ships still fly straight, so they can pass through each other on the way; steering around each other belongs to the formations step. |
| Saves (**decided**) | Even spacing changes where groups end up, so the rules are now v6 and older saves are refused. The operator chose a fresh world over keeping the v5 world loadable through a save migration. |
| Slot markers and lines | While aiming a group move, a small marker shows each ship's place. A faint line from each ship to its place shows for up to 12 ships, and is a setting (Settings → Interface): good for new players, possibly noise for veterans. |
| Formations step (**later**) | More formations (lines, wedges, keeping a group's shape), a way to choose one, steering around ships on the way, and spacing for larger fleets. |
| Playtest of 3f and 3g (2026-10-29) | Felt fine. The logs were clean: no console errors, a steady 60 fps, and every camera move had a cause. **Known, no fix (operator):** in a near-level view (the side view), the plane a right-click or Shift aim lands on is seen edge-on. So the click either finds nothing, silently, or lands very far away (one move went about 6,200 units out). Height drags at map zoom are fast (about 16 units a pixel). The operator's far-off moves were deliberate tests of spread-out ships and how the path is drawn. |

## Step 6 decisions (2026-10-29)

| Topic | Decision |
|---|---|
| Lifetime | About **8 minutes** of game time unwatched (480 s, ±15% from the seed). To be tuned after playtesting. |
| How busy | **3 to 5** sightings alive at once, a new one about every 2 minutes. To be tuned after playtesting. |
| Clock shown | **A ring plus a warning:** a ring that empties, coloured by the current rate, and a Lens warning in the last 20%. No seconds, for humans and agents alike. |
| Drift | **Slow drift** (2–4 units/s), on the sighting's own clock, so watching holds it still too. Instrument ships follow it. |
| Saves | Rules v7, fresh world (as with v5 and v6). |

## Step 6 playtest (2026-10-29)

| Topic | Decision / finding |
|---|---|
| Camera speed (**decided: fix**) | Key pan and rise were screen-relative: about 0.96 × the camera distance per second, so 16× faster at map zoom than up close (camera moment #4: about 1,000 units in 0.4 s). **Now:** world speed 15 × √distance, with a guard so it is never more than 1.4× today's on-screen speed up close (slightly faster zoomed in, far slower zoomed out). Mouse-drag pan stays "grab the map". |
| β capture at 41 s (**not a bug**) | A clear but short-watch capture (weak) was kept over 17 later crowded ones (weaker), until a full-watch clear capture confirmed it. Working as intended, but the feedback didn't land. **Fix:** when a capture isn't kept, the Lens says so, with the reason and clarity. |
| Move marker leaves the cursor (**decided: fix**) | Two causes: the offset kept after a Shift height drag (added in 3f to avoid a jump), and aiming on the start height's plane while the marker sits at the destination's height. **Fix:** aim on the destination's own plane; a height drag grabs the marker along its vertical line. The operator playtests it. |
| Text highlighting (**decided: fix**) | Only panel title bars blocked selection. **Now:** the HUD is unselectable, except the Lens, Chronicle, Logbook and Plate (copyable, to search for discovered names). Presses in the 3D view never start a selection. A click that selects Lens text doesn't skip ahead. A per-panel setting is parked for the UI overhaul. |
| Forces | Led to the *Forces* design below. |

## Forces (2026-10-29)

Step 7 was "pushback". After a long design talk it became **Forces: real vacuum gravity**. Built
in [GAME_01_PHYSICS_PLAN.md](GAME_01_PHYSICS_PLAN.md).

| Topic | Decision |
|---|---|
| Premise (**decided**) | **Space is a vacuum**, mimicking real physics as much as possible. Bodies coast; nothing slows for free; ships brake by thrust (already true). A thick-fluid premise was considered and dropped: it would have made counter-fields and "prop wash" possible, but space isn't a fluid. |
| What gravity does | Real gravity's effects are Pull, Tide, Spin (frame-dragging), time dilation, Ripples (gravitational waves) and Lensing. Pulse (a breathing ball) does nothing outside itself (Birkhoff's theorem). |
| Now vs later (**decided**) | **Now: Pull and Tide** (Newton). Tide needs no code: each body feels its own pull. **Later, one Relativity session:** Spin, time dilation, Ripples, Lensing and light delay. In real physics they only become felt together, when light is slow: a 20% clock slowdown at pulls ships can resist needs a light speed of about 60 units/s, which also brings light delay (about 47 s across the sector) and moving clocks running slow. |
| Speed of light (**decided**) | A slider in the force lab. A finite value previews time dilation and Spin there with real formulas (no light delay, labelled partial). The game runs at c = ∞. **Built (build order step 8, 2026-11-13):** the game runs at c = 100: motion is relativistic, so nothing reaches it, and clocks and Spin are live. Light's delay is still to decide. |
| Motion is a clue (**decided**) | Veterans may recognise an object by how it moves before they scan; they still need the scan for the reading. Watching motion should tell no more than careful watching of its shadow could. |
| Mass (**decided**) | Every body has mass. An anomaly's comes from its **full object**: the energy of its motion (energy has weight, E = mc²) × its size³ × one mass-scale law. Constant for rigid shapes, tori and the loop (their motion conserves energy); fluctuating for the chaotic flows (forced and damped, so open). A hidden direction adds weight, as Neptune was found by its pull. A heavy object pulls ships with more force, but they fall at the same rate (equivalence principle): what counts is a ship's thrust-to-mass ratio. |
| Natural variation (**decided**) | Spin rates, flow rates, the loop's period (36–44 s), Lorenz F and the faint amplitude vary per sighting, as size already does, so weighing alone can't name an object. |
| Sighting motion | Coasting at its arrival speed, curved by its neighbours' gravity: multidirectional and changing, with a real cause. A sighting that coasts out of the sector **fades**. |
| Touching (**decided**) | Everything passes through everything for now (like galaxies and dark matter in the Bullet Cluster). Merging gets its own session. |
| Entering anomalies (**decided**) | Allowed, physics only: inside a body the pull falls toward the centre (inside-ball law), tides peak at the surface. No damage until there is a hull system. |
| The Anchor (**decided**) | **Place:** a gravity tractor (a real NASA idea for moving asteroids). It hovers beside the sighting, its own mass pulls it, and the thrust it spends drains its charge. **Time:** keeps the observation hold (×0.4, borrowed from the quantum Zeno effect) until relativity can do it for real. Both off: it follows the sighting free and recharges. |
| The Tender (**decided, new unit**) | Nothing can block or cancel gravity, so countering is thrust. Ships use ion drives, whose thrust grows with power; the Tender beams power. **Wide:** shared among ships within about 50. **Narrow:** all to one ship farther away. Drain follows the power actually used. (Was "Damper"; renamed for its real job.) |
| The Gravimeter (**decided, new unit**) | Weighs an anomaly the way astronomers weigh planets: a short free fall for a rough mass, then one timed orbit (Kepler's third law). Other masses spoil the orbit, which the reading says. Evidence you can read and compare; it doesn't change classification (yet). A pair-ranging version (like the GRACE satellites) can map how mass is spread: a later upgrade. |
| Force lab (**decided**) | A dev-only sandbox (`?lab` on the dev server, left out of the build): any anomaly, unit or law, placed by hand. Scenarios are saved as repo files and run as automated tests. A gravity view (field arrows, free-fall paths, strain) is a toggle there. Showing gravity to players comes later, maybe through a detection unit whose upgrades raise its sensitivity (gravity has no edge, so "range" is sensitivity). |
| Tuning trade-off (**known**) | The same masses that pull ships near a sighting pull sightings toward each other across the sector: stronger local gravity means faster sighting motion. The lab's first job is the balance. Targets: pulls of 1–5 units/s² at working stations, sighting speeds mostly 2–6 units/s, a Gravimeter orbit of 30–60 s. |
| Top speed | In a vacuum, acceleration sets how fast speed changes, not a top speed; fuel, braking and light speed are the real limits. The cruise limit stays, as "the speed pilots won't exceed so they can still stop". **Built (step 8, 2026-11-13):** nothing reaches light speed (100); a ship's cruise speed is its top speed under its own power, and gravity can carry it faster, never to light. |
| Commits | Every part is its own commit, with two pauses: after the force lab (tune together) and at the end (playtest). |

## Pre-playtest fixes (2026-10-30)

From the operator's first look at Step 7, before the playtest proper.

| Topic | Decision |
|---|---|
| Ghost ships in the lab (**fixed**, 4aafd74) | The lab opens on the normal fleet, then loads a scenario; ships the scenario lacked stayed drawn and could never be moved. A ship's model now goes with its ship, and the sandbox has one of every ship. |
| Following (**decided**, ca06f04) | Right-click a ship: the selected ships follow it, each keeping a place beside it (clear of its hull, as a move places ships) as it flies, until given another order. A ship can't follow its own follower; chains are fine. |
| Tender and right-click (**decided**, ca06f04) | With the Tender on Narrow, right-clicking a ship beams to that ship. Pressing Narrow with no ship selected waits for that right-click (Esc cancels). A narrow beam makes the Tender follow its ship, keeping its side, at most 125 away, so it never falls out of reach; off, wide or an empty charge ends that follow. |
| Ship masses (**decided**, ca06f04) | Anchors locked together: an Anchor's pull at its hull (6.9) nearly matched its engines (7). Real spacecraft barely pull each other, so every ship but the Anchor is 10× lighter (the Tender's output scaled to match, so boosts are unchanged). The Anchor keeps its mass of 250, which the gravity tractor needs, with a bigger hull (radius 10): its pull at the hull is 2.5, under its engines even with two Anchors touching it. The one invented premise left is that the Anchor is built heavy. |
| Tab (**decided**, ca06f04) | Tab selects the next ship and leaves the camera, so a ship off screen can be sent where you're looking. Double-click its fleet card to bring the camera to it. |
| Panel folding (**fixed**, ca06f04) | The Force lab and Companion panels set their own layout in a way that overrode folding. Both fold now. |

## Development tooling (agreed 2026-11-03)

Tools to make Claude's work on the game faster and less error-prone. The operator agreed to all of
them.

| Tool | What and why |
|---|---|
| `CLAUDE.md` (**done** with the move) | Claude's memory, settings and skills follow the folder a chat starts in, so the record moved here and chats start here. This repo's `CLAUDE.md` holds the working rules: where Node is; the test and type-check commands; every sim change bumps `RULES_VERSION` and refreshes the golden snapshot; the physics rule (real maths, flag anything invented, at most one invented premise); the checklist for a new command (protocol, validation, view, agent help, `PROTOCOL.md`, help table, README, tests); testing on `test.localhost` so the operator's world is never touched; the lab and the sweep. An idea-home `CLAUDE.md` for universe work is optional, later. |
| **Built 2026-11-03** | The skill, the probe, the hook and the guard are in (see the tooling plan's *Progress*); the allowlist waits on the operator. |
| A browser-verify skill | One step for what is set up by hand every time: open the test origin, load a lab scenario, drive it through `window.geometrica`, keep clear of the operator's tab, close up. |
| A probe script | Something like `npm run probe -- sandbox 600`: load a scenario, give orders, step it, print pulls, strain and positions as JSON. Replaces the throwaway scripts written for each physics question; quicker than the browser and free of its 45-second limit. |
| A sim MCP server (**later**) | Wraps the headless world as tools (new world, order, step, view, run a scenario), so any agent can play or test the real rules without a browser. Built at the honest-AI playtest, on top of the probe script. It is also the bridge an AI player would use (see *AI players, hand-off and co-op*). |
| A pre-commit check | Type-check and tests before every commit (about 5 seconds). |
| A snapshot guard | A test that fails if the golden replay snapshot changes without a rules bump. |
| A permissions allowlist | Read-only commands run without asking, so the operator sees fewer approval prompts. |
| Not now | Extra subagents and an end-to-end browser test suite: the lab scenarios and unit tests already catch most regressions. |
| Where the record lives (**decided**) | Moved from the idea home into this repo's `design/` on 2026-11-03, and chats start here: every tool lives with the code, with no bridge between folders. The idea home keeps the universe material. Pre-commit is a plain hook; the guard is strict (a change in recorded wording also needs a rules bump); the allowlist is committed. |

## AI players, hand-off and co-op (possible design, 2026-11-03)

**Not decided:** recorded as a possible direction after the operator asked whether it could work.
**Short answer: yes, and the game is already shaped for it.** An AI is not a special case: it is
another client sending the same high-level orders and receiving the same filtered view (the
protocol is "the only contract between a client, human UI or AI agent, and the authoritative
simulation"). The sim already runs apart from the screen (a Web Worker standing in for a server),
every snapshot holds only what the viewer's units can sense, and every order is in the command
log. "Headless" means the AI has no renderer, not that it plays a different game.

| Idea | How it could work (**possible, not decided**) |
|---|---|
| Spectating an AI | In a shared world an AI player's ships are ordinary units: anyone whose sensors reach them sees them fly, scan and hold sightings, and the same for structures later. Two ways to watch: through its eyes (exactly what it knows; ideal for checking the honest-AI playtest) or a director's view (everything; development and replays only, since it would give information away to competitors). The AI could post its plan to a captain's log beside its moves, labelled as its own account, not proof. |
| Interacting with an AI player | Only through what any two players can do. Already in the rules: gravity (an Anchor's tractor moves a sighting for everyone), several ships working one sighting slow its clock more whoever owns them, and a Tender could beam to anyone's ship. To design: chat, trading evidence or logbook entries, alliances. |
| Fairness and cost | The AI gets the same order rate limit as a human (already tabled for the public service), so it can't out-click anyone. Its thinking takes seconds, which is fine because orders are high-level and take game time. Someone pays for that thinking, so an AI player might think every few seconds rather than every tick. Multiplayer means shared time: pause and speed become single-player only. |
| Handing off control | Control is "who may send orders for these ships", so a hand-off switches that from the browser to an agent. Wanted: partial hand-off ("run my scouts", "run group 2"); standing instructions ("survey toward the nebula, avoid heavy flows, wake me when something classifies"); a leash (what it may and may not do, such as scan but not link logbook entries); instant take-back (any human order overrides); and a report on return, from orders tagged with who gave them. It also answers a tabled question: a world can keep running offline, with an AI steward working your fleet. |
| AI and human co-op | Needs a team system, which doesn't exist yet: units with owners and players with relations (allied, neutral). Allies would share vision (the combined sensors of the team; the view filter already works per viewer), a team logbook (the logbook already pools evidence across linked sightings) and each other's ships by request (a Tender beaming to an ally's Witness Frame, an Anchor holding a sighting while an ally's scouts work it). An AI teammate is a human ally plus a way to ask for things: pings, "probe that flow while I hold a view", a shared plan it can accept or decline. It sees the team's view, no more. Credit within a team touches two tabled questions: who names discoveries, and contribution terms. |
| Order of growth | 1. The honest-AI playtest (an AI plays through the API alone). 2. An autopilot toggle in single player: the AI drives your fleet while you watch, spectating and hand-off in one with no networking, through the sim MCP server. 3. Ownership, a real server and teams: the multiplayer work already tabled. |

## Step 7 playtest and the survey (2026-11-03)

The operator's notes from playing v18, and what was decided (built in rules v19 and v20; plan
[GAME_01_SURVEY_PLAN.md](GAME_01_SURVEY_PLAN.md)):

| Topic | Decision |
|---|---|
| The shadow puzzle runs out of time | The physics made every job longer, and hand-aiming the pair was the one instrument not automated. **Decided: a survey.** `projectionScan` became a survey that reads the clarity meter warmer or colder and captures the first good reading. **Quick** (up to 4 views, a path captured at once, weak) or **deep** (up to 10 views, a clear path watched 50 s), chosen like the Witness Frame's scans. Out of views it keeps the clearest, weak with its reason. Swinging the view by hand takes over. In RTS terms the micro is now managing ships and orders, not steering one ship round a puzzle, and an AI's edge at precise manual aiming is gone, since both use the same order. |
| Manual aiming | Kept for a while; **removed in v24** (decided 2026-11-08), with Capture (C), for humans and agents alike: the survey is the only way to take a shadow. |
| Easier puzzle (lower bar) | **No:** the 0.8 clarity bar is what keeps "a good reading is never wrong". |
| Sighting lifetimes | **Untouched;** the operator will recommend longer or shorter from the v20 playtest. |
| Blind or guided search | **Guided** (the operator's call): it follows warmer and colder, as a player would. It still decides from clarity alone, so it gives nothing away. |
| **How experience can count, honestly** | **On the same sighting:** a later survey starts from the clearest view any survey there read. **Across sightings: nothing carries over.** Each sits at its own hidden angle, so a good view of one says nothing about the next, and carrying it over would either do nothing or leak something hidden. **Experience counts instead through upgrades** (more survey views, faster calibration: reach, not perception, as the upgrades principle says) **and the field guide** (which kinds of object need a deep look). |
| The Anchor swings away (found by the probe) | It parked far out once a sighting was at rest, but its pull can't be switched off, so the sighting fell after it. **Now it circles far out**, leaning in a little on the side the sighting should go; a turning pull mostly cancels (real physics, nothing invented). |
| Camera | A double-clicked (or focused) sighting is followed, as one ship is. |
| Scroll wheel "inverted" | The operator's own mistake; no change. |

## v20 playtest and the holds (2026-11-03)

The operator's notes from playing v20, and what was decided ([GAME_01_HOLDS_PLAN.md](GAME_01_HOLDS_PLAN.md)):

| Topic | Finding and decision |
|---|---|
| "Does the survey pre-guess the angle?" | **No leak:** it starts from the approach direction and then reads only the meter. It so often succeeds on the first view because shapes turn: a 3–5 s look gives them several chances (60–100% of first views come clear for rigid shapes). **But a real flaw was found:** every sighting of a kind shared one orientation, so a view clear for one was usually clear for the next. **Fixed (v22):** each sighting is turned its own way. This makes true the earlier row "Across sightings nothing carries over" (*Step 7 playtest and the survey*), which was wrong until now. Difficulty unchanged (about 1 view in 3). |
| Lifetimes | **Unchanged** (the operator's call). |
| Anchor tests to watch | Four lab scenarios (two Anchors on one sighting; a free neighbour; two pairs far apart; two pairs pulling on each other). **They found a bug:** an Anchor holding against any steady outside pull burned its charge in 70–115 s. **Fixed (v21):** it answers other masses' average pull, smooths what it wants, shares a sighting with other Anchors, and no longer dives close in to turn. Every Anchor now holds the full five minutes. |
| Panel layout, camera on sightings, two servers side by side | Fine; no change. |
| Quick scans | **Kept** after the operator's playtest (2026-11-08). Built as v23. A scan's count is good when it can rule out a missed direction: nothing at the edge of hearing, and that edge at or under 1%. Real science, nothing invented: ruling out is easier than detecting. Quick scans now settle every sandbox object except the faint torus. |

## Force lab, round two (2026-11-04)

The operator's lab requests and one control bug, and what was decided ([GAME_01_LAB_PLAN.md](GAME_01_LAB_PLAN.md)):

| Topic | Finding and decision |
|---|---|
| The wheel during a move | It slid the spot along the line of sight. **Now** it raises or lowers the spot in place, as Shift + right-drag does; moving the mouse past the drag threshold aims again. Z (match height) works the same way. The operator confirmed the reading. |
| Placing and moving objects | **Place** aims like a move, with height. Sightings have no engines, so instead of a move order there's **Push** (aim a direction, choose a speed, it coasts) and **Stop**. Both only set a starting state; nothing invented. |
| Weight for each anomaly | Through its hidden size, the game's own rule (weight goes as size³), so the apparent size follows. |
| Unlock everything | **Behind a toggle** (the operator's call): Show hidden truth. Perfect readings, graded by the game's own bars, on a copy of the sighting (the world is untouched), and a plate stamped "LAB · HIDDEN TRUTH — NOT A DISCOVERY". Perfect readings confirm every catalogue kind. |
| Does gravity work in 3D? | **Yes, fully**: every pull points at the other body's centre and the sector is a ball. It never showed because every lab scenario sat flat at height 0. Now: an upright field, orbits in the plane facing the camera, and `falls-from-above`, `tilted-orbit` and `stack`. |
| More tools | A **Bodies** panel (a full HUD panel), **16× and 32×** (the operator's numbers), **Undo**, an **orbit readout** (built now, at the operator's ask). **Height marks unchanged** (the operator's call). |
| **Found: energy gain in fast passes** | At 10 ticks a second, a body falling fast through another's middle gains a little energy each pass: about 2% over four swings in `falls-from-above`; far more for a small dense body (+70% for a radius-20 ball); 0.02% at a tenth of the step. It's the fixed step, not the gravity law. In play, sightings rarely pass through each other. **Left for now** (the operator's call, 2026-11-04): a fix (smaller steps during close passes) would change outcomes, so a rules bump. The scenario's note says so. |
| Fixed in passing | Every lab edit rebuilt the world from the law sliders' rounded values, so the laws drifted (mass scale 50 became 50.12); now each law changes only when its slider moves. **Orbit the heaviest** used only the heavy body's mass; it now makes a true circle. Edits no longer reframe the camera. |

## Force lab, round three (2026-11-04)

The operator's checks of the round-two lab, and what was decided ([GAME_01_LAB3_PLAN.md](GAME_01_LAB3_PLAN.md)):

| Topic | Finding and decision |
|---|---|
| Edits reset the tick and moved the camera | Each edit rebuilt the world, which also lost clocks, orders, charges and readings, and set off the game's new-world framing. **Now** edits act on the running world; only Load starts a new one. The game's framing is left as it is (the operator's call): it no longer fires on edits. |
| Push and Place aiming | **Keep M mode's controls** (the operator's call); only the words changed: hold Shift and move the mouse for height, or the wheel. |
| Undo and Save as | They pick a world up exactly: each sighting's place in its motion, its clock, the seed and the tick (tested tick for tick). Ships keep their place and motion, not orders. |
| An empty scenario | Added: `empty`. |
| Spawning | A **Spawning** switch runs the game's own spawner, counting only its own sightings (so `sandbox` still gets traffic). Switching on tops up to three (the operator caught that the first wording would bring three every time). Same scenario, same spawns: fine for testing (the operator's call). Save as keeps the spawner's place. |
| Hidden truth in the view | Every sighting shows a live hologram from its clearest view in lab orange; an earned shadow wins; the agent API never reports it. Worked out two at a time. |
| Gravity view shape | **A sphere** (recommended over a cube, whose corners sit 1.7× farther out than its faces). Its own pull is left out by default; **tides** added. **The planes went** (the operator's call). |
| Removing a body | Releases ships working with it; no chronicle line (the operator's call). |
| Fixed in passing | New ids skipped only sightings still in space and could clash with a gone one. A paused view lagged up to two ticks behind (older than this round). Spawning while paused now shows at once. |
| Orbit plane did nothing (follow-up, 2026-11-05) | It acted only when Orbit was pressed; "upright, facing the camera" was wrong (an orbit's plane holds the line between the two, so the camera only chose which way round); a ship given an orbit braked to rest. **Now** Orbit flat and Orbit upright, independent of the camera, for anomalies only. |
| Several gravity spheres (follow-up) | A **Sphere** tick per row in the Bodies panel, besides the selected body; **same scale** so lengths compare between spheres. |
| What each control does (follow-up) | Every control had a tip, but only on itself (a checkbox's small square). **Now** a checkbox's words show its tip and tick it, and every row's name has a tip. |

## Force lab, round four (2026-11-05)

The operator found the Force lab panel crowded, mixing controls for one body, controls for the
whole sim, and information. **Built** as agreed below, no rules change (6c52d8e to d69f025; see
[GAME_01_LAB4_PLAN.md](GAME_01_LAB4_PLAN.md) › *Progress*).

**The mockup:** [GAME_01_LAB4_MOCKUP.html](GAME_01_LAB4_MOCKUP.html) (open it on the dev server at
`/design/GAME_01_LAB4_MOCKUP.html`). Its first part is the approved layout, kept as it was shown
("perfect", the operator, 2026-11-05). Below it, the Selected panel with the new anomaly edits
discussed since. The panel shown as World is called Force lab in the game.

| Topic | Agreed |
|---|---|
| Panels | Three: **Force lab** (the whole sim; shown as "World" in the mockup, but the game already has a World window, so it keeps its name and its saved place; in foldable sections: Status, Scenario, Time, Laws, Add, View), **Selected** (new: an inspector following the selection, its numbers above its controls), **Bodies** (as now). One body's numbers sit with its controls, since you read them while changing them. |
| Foldable sections | **An inherited feature of the panel framework** (`ui/framework/`), not lab code: any panel or window, new or existing, can be given sections that fold, and each remembers its folds. The lab's three panels use it first; existing panels take it up when next worked on (candidates: the Anomaly panel, Fleet, the How to play window). In World, Laws starts folded, and Scatter's fields fold behind **Scatter…**. |
| Where things go | Place and Scatter in World › Add (they need no selection). View (gravity view, free-fall paths, hidden truth) is a World section: it changes only what's drawn. 16× and 32× join the top bar's speed buttons in the lab. The "Dev only" note moves to World's title tip. |
| Selection | Several ships selected: Selected shows the first with a count ("1 of 3"); Remove still acts on all. A ship selected: the anomaly-only controls give way to a note saying why. |
| Default places | World on the left (where Force lab is now), Selected on the right under the sighting panel, Bodies beside it. |
| Size | **Weight becomes Size**, with the weight it gives beside it (weight = mass scale × size³ × motion energy). Weight is never set on its own: it stays derived (pillar 4). |
| New anomaly edits | **Motion rates per kind** (4D shapes: two spin rates; Lorenz-96: forcing F; tori: two rates and the faint direction; loop: its period), each with the catalogue's natural range marked, keeping its place in its motion. **Exact position and velocity** as numbers. **Its clock** (lasts forever, or minutes left). The Lorenz-96 dimension (N) is not a slider: N=5 and N=6 are different catalogue objects (use Change kind). |
| Change kind | **In.** A Kind menu in Selected turns the sighting into another catalogue object, keeping its place, velocity and name: for comparing kinds in exactly the same setup, a tool for testing the engine's emergent behaviour. It **keeps the size** (the operator's call: it shows how sizes and kinds set the derived weight), so the weight follows the new kind's motion. Readings are cleared. |
| Rate sliders | About ×0.2 to ×4 of the catalogue value (the faint direction 0 to 1), the natural range shaded, capped where the sim's 0.1 s step stops being accurate (tested). |
| Exact saves | Undo and Save as store an edited sighting's motion state directly (replaying its motion with new rates would rewrite its past). |
| A standing rule | Once built, `CLAUDE.md`'s interface standards gain one line: a panel with sections uses the framework's folding. |
| Dropped from this round | **Another sighting of the same object** (the spawner already repeats objects once all 9 have appeared) and **a fresh orientation** (each sighting already gets its own). |
| Stale readings | **Agreed:** changing a sighting's size, rates or kind clears what was learned about it (its logbook entry). The devil's-advocate case is recorded under *Open*, for later. |

## Force lab: what a body orbits, and the field of pull (2026-11-08)

The operator asked how Orbit works ("sounds like we are inventing something"). Orbit only sets a
starting velocity, like Push: a lab edit, not physics, and gravity alone acts afterwards. **Built**
as agreed, no rules change (393f359, 7b0b7fe, da6d61d; see
[GAME_01_LAB_ORBIT_PLAN.md](GAME_01_LAB_ORBIT_PLAN.md) › *Progress*).

| Topic | Agreed |
|---|---|
| A momentum-conserving Orbit | **Turned down** (the operator: "No dont do this"). Orbit still changes only the selected body's velocity. |
| What a body orbits | Not the heaviest other body (the old Orbit buttons) or the one pulling hardest (the old readout), but the one whose **sphere of influence** it is in (Laplace's test), as in real life: the Moon orbits Earth though the Sun pulls on it about 2.2× harder. It only chooses which body the lab's Orbit buttons and orbit readout refer to: gravity is unchanged, so it is not a rule change. The readout says when another body pulls harder. |
| Found while building | Two guards keep it physical. A body orbits only a sighting at least as heavy as itself, and only one that holds it (its pull beats the disturbance: about its Hill sphere). Otherwise it is the body pulling hardest, as before. Ships are never what a body orbits: they fly on their engines. In every earlier scenario each sighting keeps the body it had; the new `moon` scenario shows where the two differ. |
| Orbit while the world runs | Found while checking: the panel's numbers are a moment old, so about a moving body the circle came out lopsided (14 to 17 instead of 16). The host now works Orbit out as the edit applies: exact at any speed. |
| The field of pull | View's "sphere of pull" is now the **field of pull** ("distance ×", the Bodies panel's **Field** column), so it isn't confused with the sphere of influence. It only draws: "distance ×" sets where the pull is measured, never the world. |

## Gravity at scale and the long-form world (2026-11-08)

**How it came up.** The fast-pass energy error was to be fixed in v24 by splitting gravity into
8 smaller steps every tick. The operator pushed back: the long form hosts many players, each with
their own units, structures and part of the map, in a chunked, procedurally generated world, and
gravity's cost grows with the square of the number of bodies. So the fix moved here, and gravity
is to be designed for that world. **Design first (discuss before any code), then build it for
real.** Nothing is built yet.

**Measured** (throwaway scripts, not kept; computer times are from this PC, outside the browser):
- **Speed never changes outcomes.** A tick is always 0.1 s of game time; speed is only how many
  ticks run per real second. The error comes from the length of each jump, not the speed.
- **In the live sector** sightings pass through each other about 9 times an hour (28 passes in
  3 hours over 5 worlds), each crossing in 2 to 4 s. Each comes out within 0.25% of its true
  speed (mostly 0.1%), sometimes high, sometimes low. Nobody would see it in play.
- **In the lab it shows.** `falls-from-above`, the swing above its start after 3 minutes, by
  gravity steps per tick: 1 (today) 2.0%; 2 0.25%; 4 0.035%; 8 0.004%; 16 about 0. A small, very
  heavy body (radius 10 instead of 60, same weight) flings the light one out of the sector in 72 s
  today, and is still 15% off at 8 steps, 4% at 16.
- **Cost grows with the square of the bodies.** Computer time per tick (whole tick):

  | Sightings | 1 step | 8 steps |
  |---|---|---|
  | 12 | 0.05 ms | 0.07 ms |
  | 100 | 0.38 ms | 1.3 ms |
  | 400 | 2.6 ms | 16.9 ms |
  | 800 | 9.3 ms | 65.6 ms |

  To keep up, a tick must be worked out in 100 ms at 1×, 12.5 ms at 8× and 3.1 ms at 32×. With
  every body pulling every other, 10,000 bodies would take about 1.5 s per tick even at 1 step.

| Topic | Agreed |
|---|---|
| The energy fix | **Not in v24.** A split for everyone pays the extra on every body to fix the few in a close pass. It is designed here instead, as **per-body steps**: a body in open space keeps 0.1 s, only bodies in a close pass take smaller steps, and the server's tick stays 0.1 s. |
| Scale | **N players with N objects:** only hardware limits it, never poorly optimised code (operator). |
| Chunks nobody is in | **Keep moving:** it gives the universe feel (operator). |
| Pull between players' parts | **Allowed:** players' structures apply their physics. Damage to objects, structures and units may be what discourages griefing (operator). |
| A player's section | **Tied to the render distance of the objects they control** (operator). |
| Game 01 or later | **Build it for real in game 01;** it can be repurposed, improved or expanded later (operator). |
| Built (2026-11-13) | **Build order step 6, rules v32:** a pair in a close pass steps finer, by pairs, down to 1/256 of a tick; everything else keeps 0.1 s. `falls-from-above` keeps its energy within 0.001% (it ran 2% high); stepping costs 1.7× what it did. See `lab/README.md` › *Close passes take smaller steps*. |
| Far chunks as summaries (2026-11-11) | **Agreed in principle:** a fixed grid of chunks grouped into larger cells (an octree), each with its total mass, centre and shape term; cells pull each other as wholes, equal and opposite (Dehnen 2002, so momentum is conserved). Ship-on-ship pulls: Claude first suggested skipping them, then recommended keeping them (today's game has them, and big player builds need them); **kept** (agreed 2026-11-12). |
| Detail by distance (2026-11-11) | **Agreed:** full detail round the players (the render distance of what they control), coarser steps elsewhere, never frozen. |

**Concerns to design for** (raised by Claude, acknowledged by the operator):
1. **Every body pulling every body can't scale.** Real methods with a small, stated error:
   - far chunks pull as summaries (a chunk's total mass at its centre: the tree method
     astronomers use, which maps onto chunks);
   - light things feel every pull but only pull what is near (a ship beside a sighting barely
     moves it), turning "every body × every body" into "every body × the heavy ones".
2. **Per-body steps** for close passes (above): the cheap option at scale.
3. **Saves and rules changes.** A command-log replay from the start and a fresh world per rules
   change don't fit a shared world that runs for months: chunk snapshots, and a way to carry
   worlds across rules changes. Needed before anyone's world must last.
4. **Chunks nobody is in keep moving:** at lower detail, lone bodies following their orbits by
   formula until someone comes near, or fast-forwarded when visited. To choose.
5. **Player-made mass:** griefing and server load. Limits on heavy things per chunk and per player,
   with damage.
6. **No speed control in shared time.** Today's waits (a 50 s deep survey, weighing orbits of
   minutes, sightings lasting about 8 minutes) assume speed-up: retune them, or let solo and co-op
   worlds keep speed while the shared world runs in real time.

**Comments:**
- A chunk generated from the seed on its first visit must agree with what drifted in from its
  neighbours. Over long play real gravity gathers matter into clumps; sightings that come and go
  help keep an endless world from collapsing into a few heaps.
- Graphics cards use lower-precision numbers, so positions jitter far from the origin: draw
  relative to the nearest chunk.
- If regions run on several servers, the maths must come out identical on different machines.

**Browser limits** (the operator asked; Claude's recommendation, **agreed 2026-11-12**):
- **Single player can stay in the browser.** Its limits: one machine (a worker per core;
  WebAssembly for tight maths); a few gigabytes of memory per tab, so only nearby chunks are held
  in full; storage, since today's autosave sits in localStorage (about 5 MB) and chunk snapshots
  need IndexedDB or the browser's private file storage; the world only runs while the tab is open
  (chunks that keep moving mean fast-forwarding on the next load); and the hidden truth is in the
  player's own browser, readable with the developer tools (they only spoil their own game).
- **Multiplayer needs real servers, with browsers as clients only.** A player's browser as the
  server is limited by that one machine, its upload and its uptime, and it holds everyone's
  hidden truth (pillar 5 breaks for the host, who could also fake shared discoveries). Real
  servers run the same TypeScript sim (it already runs in Node for the tests and scripts), keep the
  hidden truth, and can split regions across machines, handing bodies over at borders and sharing
  gravity summaries. The project's shape already allows it: `src/server/` is a stand-in server and
  `protocol.ts` the only contract.
- **GPU gravity (WebGPU)** is fast but has no 64-bit numbers and doesn't promise identical results
  on different hardware, so it can't move the authoritative world.
- **Identical maths across browsers:** JavaScript doesn't promise identical sine, cosine and the
  like across engines (the sim uses them), so a save could replay differently in another browser,
  and in a chaotic world a last-digit difference grows into a different world. The sim will need
  its own maths functions once saves or worlds move between machines.

## Emergent rules: rule families (2026-11-11)

**The operator's vision:** no predefined shapes. Anomalies come from sets of rules, and what a
player meets is whatever the rules make: "What ruleset makes a tesseract, torus, chaotic flow,
Lorenz-96? … derive their rules and see what they create." Players would bring readings to
Geometricans for appraisal, each interpreting through the rules that made it.

**Lab first, built** (no rules change; see [GAME_01_LAB_RULES_PLAN.md](GAME_01_LAB_RULES_PLAN.md)):
today's objects are already rules, but each fixed to one outcome. Four families, each real
mathematics, where a few numbers decide what appears (details in `lab/README.md` › *Rule families*):

| Family | The rule | What it made |
|---|---|---|
| Mirrors | Wythoff's construction: one point reflected in a chain of mirrors (Coxeter). | Every regular 4D shape and many that aren't (64 corners from the tesseract's mirrors off both ends); angles that tile space are refused. |
| Coupled rhythms | Kuramoto: rhythms nudging each other. | Two rhythms 0.1 apart lock exactly at coupling 0.1, and the scan falls from 4 directions to 2; three step 6 → 4 → 2. |
| Ring | Lorenz-96 at any drive F. | Five cells: rest below 0.9, loops in 4 then 5 directions, chaos from 8 with a window of order near 9. |
| Settling points | Thomson: points on a sphere pushing apart. | Tetrahedron, octahedron, icosahedron, the 5-cell and the 16-cell, unchosen; 5 points a bipyramid, 8 a square antiprism, never a cube. |

**Found:**
- **The classification already judges behaviour,** so the flows are named from what they do
  (periodic orbit, quasi-periodic flow, chaotic attractor, by the dimensions they span).
- **It names only 4D regular shapes:** every 3D or 5D shape, a cube included, fits no rule; a 4D
  shape that isn't regular stays provisional. Before families can reach the game, the rules must
  generalise (shapes in any dimension, regular or not).
- **Honest limits show:** the 600-cell stays provisional even read perfectly (its shadows are too
  crowded), and a ring at rest fits no rule (no directions, almost no weight).
- **A Lorenz-96-style drive makes weight appear from nowhere** (already noted under *Gravity at
  scale*); rules between anomalies could close that energy book.
- **Fixed while checking in the browser:** a rule change left the old hidden truth showing.

**Questions for the operator, before the game's catalogue moves to families** (answers 2026-11-11):
1. **Families: answered.** All four feel right, and the goal is to add more in future updates
   (operator). Still open: which numbers a sector draws from (ranges, or the whole reach).
2. Names only when an outcome truly has one ("a 24-cell"), plain description otherwise? **Agreed**
   (operator): the recommendation for shapes in *Confirmed, provisional and names*, below.
3. **The reveal shows the rule and its numbers: agreed** (operator), as it already shows
   Lorenz-96's equation.
4. "The same object" (logbook auto-linking) as the same family and numbers? **Agreed** (operator).
5. **Geometricans' appraisals: tabled in the idea home** (operator), in its
   `GAME_01_UNIVERSE_TIES.md` › *Tabled*: which rules made the Geometricans is universe material.
6. Gravity stays an unbreakable law of our space? **Agreed** (operator), pending what a
   negative-gravity session finds (*If gravity could break*, below).

**Confirmed, provisional and names** (discussed 2026-11-11; the recommendation for shapes agreed by
the operator):
- **The evidence decides the tier, not the name.** A verdict is confirmed only when every reading
  behind it is good. Shapes have a second gate: their counts must match the list of six regular 4D
  shapes, because a confirmed verdict must never be wrong and the list is all it can check against.
  A shape whose counts fit nothing is taken to have parts hiding, which is true of today's
  catalogue but not of families (the 64-corner mirror shape is whole). Flows have no list: good
  readings alone confirm them.
- **Names come from two places.** The classification names kinds: any flow gets one of three
  behaviour names with its dimensions; a shape only a name on the list. The identity ("Lorenz-96
  (N=5, F=8)", "mirrors 4·3·3, off 1: a tesseract") is the reveal, given with a confirmed verdict.
- **Recommended for shapes:** describe every shape by what is measured (dimensions, corners,
  edges, edge lengths, edges at each corner); name the regular shapes in every dimension (the full
  list is short and proven: 5 in 3D, 6 in 4D and 3 in each dimension above, Schläfli 1852); and
  confirm by the evidence (good readings, and enough views agreeing on the counts that nothing can
  be hiding), not by being on a list.
- **Names above 4D:** in 5D and up only three regular shapes exist in each dimension, and they
  go on forever: the simplex (n+1 corners), the cross (2n) and the cube (2ⁿ), as "the 6-cube"
  (also called the hexeract), "the 5-simplex", "the 7-cross". Plain "n-cube" names are clearer
  than the Greek ones. Famous non-regular shapes have names too (half-cubes; Gosset's shapes in 6,
  7 and 8D, the last with 240 corners), and every mirror shape has a systematic one (the 64-corner
  shape is the runcinated tesseract). But readings can't always tell non-regular shapes apart: the
  truncated tesseract and the 8-8 duoprism both have 64 corners, 128 edges, one edge length and 4
  edges at each corner. So the classification names only regular shapes; other names can come
  from the rule, in the reveal. The mirrors family makes only a chain of mirrors: half-cubes and
  Gosset's shapes need branching mirror diagrams (a later family).

**If gravity could break** (discussed 2026-11-11; agreed: unbroken, pending the negative-gravity
session):
- **It already bends a little:** an anomaly's weight follows the energy of its motion, worked out
  again every tick, so a chaotic flow's weight wanders (up to ×3 in half an hour) with nothing
  paying for it, and the world's momentum and energy don't quite add up.
- **Ways it could go further, from real physics:** negative weight (allowed by Newton's equations,
  never seen: a pair chases itself ever faster, Bondi 1957); a different fall-off (only 1/r² and a
  spring give orbits that close, Bertrand 1873; anything else makes rosettes, and 1/r³ or steeper
  has no stable orbits); a one-way pull or a gravity shield (motion or energy from nothing: a free
  engine).
- **What leans on it:** the Gravimeter (Kepler's third law), the Anchor's hold, Orbit, the chunk
  summaries (a centre of mass needs positive weight) and per-body steps. Pillar 2 holds only if
  the readings say so. Any break beyond Newton's equations is a second invented premise.
- **At scale:** anything that makes energy from nothing can be farmed by players, and can fling
  bodies across chunks without limit.
- **Recommended:** Newton's law stays unbroken; weight changes only when something pays for it
  (close the energy book; **done in build order step 7:** steady weight from the long-run motion,
  and tides paid for by the motion they take). Relativity (pull travelling at a finite speed, clocks slowing), already
  previewed in the lab, is the real way past Newton. Negative weight could later be a rare,
  lab-first family, by the operator's choice, as the second invented premise.

**Round two (2026-11-11), Claude's answers, agreed 2026-11-12:**
- **Chaotic shapes, and a rule for every shape** (the operator: can one ruleset capture every
  shape, so players uncover what they didn't know, all from observation?). Real rules for chaos:
  polynomial flows (each direction's speed a sum of simple terms; Sprott 1994 found 19 simple
  chaotic ones by computer search), which already contain the ring, the rhythms (in their circle
  coordinates) and rigid spin; shrinking maps (iterated function systems), whose points pile up on a
  fractal; growth (diffusion-limited aggregation). **For every shape:** any shape can be matched as
  closely as wanted by the fractal of some shrinking maps (Barnsley's collage theorem, 1986);
  polynomial flows approximate any smooth motion and can compute anything a computer can (Bournez,
  Graça and Pouly 2017), as can Life and rule 110 (Cook 2004), so for most rules no shortcut
  predicts what they do (Wolfram 2002): there is always more to find. **Concerns:** most numbers
  give something dull or explode (the spawner must search, as the rule map does); if everything is
  possible nothing is familiar; new readings (a dimension that isn't whole, "every corner alike");
  cost. **Recommended:** two universal rules underneath (polynomial flows for motion, shrinking
  maps for shape) with the families as named regions of them; later an instrument that derives a
  flow's equations from its path (sparse regression, SINDy: Brunton, Proctor and Kutz 2016), so a
  reveal can be earned by deduction.
- **How many anomalies could be discovered:** with exact numbers, without end. By what the
  instruments can tell apart (counted for mirrors): 21,425 settings, 4,740 finite (the rest tile
  space or pass 600 corners), **288 distinct shapes** (1 in 1D, 7 in 2D, 22 in 3D, 73 in 4D, 185 in
  5D). Settling points: 87 choices of points and dimensions, a hundred or two shapes; rings and
  rhythms, a few dozen kinds of behaviour. Four families: about 500 kinds; universal rules: without
  end. **Recommended:** a first finder's credit per kind (a combination of facets, below), not per
  exact numbers, or every sighting would be a first.
- **Filterable entries** (the operator's idea: "all objects in N dimensions", "all chaotic", "all
  shapes with N points"): a faceted classification (Ranganathan 1933), in place of today's tree.
  Facets: dimensions heard; form (rigid, flowing, at rest); corners, edges, edge lengths, every
  corner alike; motion (closes, never repeats, chaotic; λ); weight (steady or wandering); where,
  when and by whom found; family and numbers once revealed. **Recommended** as the shape of the
  classification rewrite: each facet earns its own tier ("6 dimensions: confirmed; 64 corners:
  provisional, crowded shadow"), names are labels on some combinations, credit and filters work at
  any level (logbook and agent API), and new families add objects, not categories, unless they
  bring a new facet.

**Round three (2026-11-12).** Agreed (operator): polynomial flows; a first finder's credit per kind;
the faceted classification. Claude's answers to the operator's questions, all agreed (2026-11-12):
- **Shrinking maps act inside one anomaly's hidden space,** never on the world or on other
  anomalies: its points come from applying one of a few shrinking maps at random, over and over,
  and pile up on a fractal. In play: a new kind of shadow (a cloud with detail at every scale), a
  new reading (a dimension that isn't whole: 1.58 for a shape made of 3 half-size copies of
  itself), and closer looks show more detail, down to the instrument's limit. A still fractal has
  no motion and so no weight: it must turn, like the rigid shapes.
- **Every shape (the collage theorem, explained):** cover a shape with a few smaller copies of
  itself, like a collage; the maps that make the copies, repeated, draw a shape close to the
  original, closer the better the collage covers it. A solid square is exactly 4 half-size copies;
  Barnsley's fern is 4 maps. The theorem promises a matching set exists; finding it for a given
  shape is hard, but the game needs only the easy direction (random maps, see what appears).
- **Growth** (diffusion-limited aggregation, Witten and Sander 1981; plant-like L-systems,
  Lindenmayer 1968): an object that adds parts while you watch. What it changes: its weight grows,
  so it must take it from something (gravity stays unbroken); readings go stale mid-life (*Open*,
  layers 2–4); counts change, so the classification leans on facets that survive growth (its
  fractal dimension stays put); cost rises with its parts (a cap). **Recommended:** build its
  foundations first, as they are fundamental and negative weight needs them too: anomalies that
  change during their life with honest stale readings, and weight that comes from somewhere.
  Growth itself later, as a family.
- **Polynomial flows, limits:** the numbers grow with the dimensions (30 in 3D, 105 in 5D, 360 in
  8D) but stay cheap to run; many fly apart in finite time (rejected when made); they use only
  adding and multiplying, which every browser does exactly alike, so they replay identically on
  any machine (unlike sine and cosine). In play: endless different chaotic shapes, the same rule
  passing through rest, loops and chaos as its numbers change, and later the deduction instrument.
- **The search, measured** (random quadratic flows in 3D, 30,000 tries each, a throwaway script):
  with coefficients −1, 0 or 1, 85% fly apart, 13% come to rest, 2% move regularly and **0.15% are
  chaotic** (about 1 in 700); with Sprott's steps of 0.1, 0.10%. One computer core judges about
  1,600 a second. **Interesting** means measurable: stays bounded, keeps moving (so it has
  weight), readable by the instruments, unlike what is near, and ideally near the edge of chaos
  (Langton 1990). The world generator searches as it makes a chunk, seeded; players meet what
  passed. Not gameplay at first; a player-facing rule lab could come late.
- **Regions like biomes:** Minecraft picks biomes from smooth noise fields (temperature, humidity
  and others). Here, smooth seeded fields over the world (Perlin 1985) would set each place's mix of
  families and number ranges, with wildness growing with distance from the start. Players learn
  regions from what they find (never told); borders blend; rare combinations make rare regions.
- **Whole numbers:** rule numbers can sit on a grid (whole numbers, or whole numbers of a small
  step) while the simulation keeps real numbers for positions and motion. Gains: exact identities,
  countable kinds, exact saves. Losses: narrow windows (in the simplest chaotic rule, windows of
  order lie between any two settings, proved in 1997, so a grid catches only the wider ones) and
  exact thresholds (rhythms locking at exactly K = Δω). Not lost: chaos itself (Sprott's case B has
  every coefficient 1 or −1). Discoveries stay countable but vast: coefficients −1, 0 or 1 give
  3³⁰ ≈ 2×10¹⁴ quadratic flows in 3D, about 3×10¹¹ of them chaotic, some 6 billion once each
  flow's 48 relabelled copies are set aside (not all of them tellable apart).
- **The proposal, updated:** two universal rules (polynomial flows and shrinking maps), each inside
  an anomaly's own space; rule numbers on grids; regions like biomes; the search at generation;
  growth's foundations before growth; the faceted classification; later the deduction instrument.

## Exploration and the frontier (2026-11-11, under discussion)

**The operator:** game 01 is a world for exploration, and it must be fun to navigate. How do EVE
Online, Stellaris, No Man's Sky and Star Citizen capture the uncharted frontier? Mechanics only:
nothing of those games is copied.

**What makes the frontier feel, and where it sits in this game:**
1. **The unknown is real:** nothing is shown until someone goes there (Stellaris's survey ships,
   EVE's probe scanning, Elite Dangerous's system scans). Here: pillar 5.
2. **Progress is knowledge** (Outer Wilds, Return of the Obra Dinn). Here: evidence, verdict and
   reveal; reading what a rule is doing becomes the player's skill.
3. **Real variety:** procedural sameness is the classic failure (Kate Compton's "10,000 bowls of
   oatmeal"). Here: everything derived, and rule families that differ in behaviour.
4. **Far is different from near** (EVE's safe space, then lawless space, then wormholes; No Man's
   Sky's journey to the core). Here: tame rule numbers near the start, wilder numbers and new
   families farther out (an answer to question 1's open part).
5. **Leaving a mark** (Elite's "first discovered by", naming in No Man's Sky). Here: the first
   confirmed discovery in a shared world carries its finder's name.
6. **Stakes on the way home** (Elite loses unsold scans when a ship dies). Here: readings carried to
   the Geometricans.
7. **Moving is a skill** (Kerbal Space Program's map view of the path ahead; Elite's supercruise,
   slowed by gravity wells; Homeworld's 3D movement). Here: real gravity (slingshots, orbits, being
   flung out), shown as the path ahead with no numbers (pillar 1); the lab already draws free-fall
   paths.
8. **Things vanish** (EVE's wormholes collapse). Here: sightings come and go.
9. **Quiet and scale:** sound, music and emptiness (Homeworld's feel).
10. **Who was here before** (Stellaris's precursors, Outer Wilds, No Man's Sky). Here: the
    Geometricans, which is universe material for the idea home.

**Warnings from those games:** Star Citizen, in development since 2012 and unfinished (scope); No
Man's Sky at launch in 2016 (shallow variety, missing features, rescued by years of updates);
Starfield in 2023 (travel by menus and loading screens, empty planets); EVE (a frontier made by
harsh loss, hard on newcomers).

**Concerns for this game (Claude):**
1. **Real space is empty and real travel is slow.** Ways across: smaller distances than real
   (Kerbal's planets are about a tenth of real size), slingshots, speed-up (solo only), or
   faster-than-light travel (invented). The Alcubierre warp (1994) is a real solution of
   Einstein's equations that needs negative energy: if a second invented premise ever comes,
   exotic negative weight could be it, and it would power travel. This is where breaking gravity
   would serve exploration.
2. **Empty chunks need something worth finding:** rule families and the distance gradient.
3. **Exploring is claiming:** a player's section is the render distance of what they control, so a
   fleet spread thin claims a huge area and asks for full detail everywhere: limits needed (with
   *Player-made mass*).
4. **No speed-up in shared time:** slow travel and long surveys add up.

**Questions for the operator (Claude's leanings):**
1. Rule numbers that grow wilder with distance from the start? **Agreed** (2026-11-12).
2. The first finder's name on a confirmed discovery in a shared world? **Agreed** (operator);
   letting players name unnamed shapes later, with moderation.
3. Travel: smaller distances and slingshots now, faster-than-light decided when the world outgrows a
   few chunks? **Agreed** (operator), with a map edge and negative gravity explored for warp (below).
4. Readings that travel with the ship until delivered (stakes on the way home)? **Tabled** until the
   game adds stakes (operator).

**Round two (2026-11-11):**
- **The operator's aim:** simple and elegant, something to build on for years.
- **A map edge** (the operator's proposal): a large sphere round the play space whose edge bounces
  objects back; it saves resources and bounds generation (big Minecraft servers pre-generate inside
  a world border). Claude (agreed 2026-11-12): it fits (the tree of chunk summaries needs a root box
  anyway). Bounce elastically: keep the speed, mirror the outward part of the motion (energy kept,
  like a gas in a container); stopping things would pile them at the edge. Concerns: a sealed
  sphere of gravitating bodies condenses over months, heavy ones to the middle, light ones flung
  out (Antonov 1962; Lynden-Bell and Wood 1968, the gravothermal catastrophe), to measure with the
  sweep, with sightings that come and go helping; a fixed edge caps the frontier (make it big, let
  it grow with updates); ships are warned and told when they bounce (pillar 2). Wrap-around keeps
  everything (cosmology simulations use periodic boxes) but needs a cube and heavier pull maths.
- **Negative gravity for travel** (the operator: explore it; a warp technology to reach and
  discover). Three real routes, all needing negative energy: a negative-weight drive (a positive and
  a negative weight accelerate together with no fuel, Bondi 1957, Forward 1990; still under light
  speed, and the sim needs a real light-speed limit first); wormholes (Morris and Thorne 1988:
  instant hops between two mouths, each first carried into place); the warp bubble (Alcubierre
  1994: faster than light, the ship's clock not slowed, but it can't be steered from inside, so
  routes are laid on a slower first trip, Krasnikov 1995). **The first trip is always slow:**
  explore, then link. Negative energy is real only in tiny amounts (the Casimir effect between two
  very close mirrors, measured by Lamoreaux 1997); a scaled-up dose would be the second invented
  premise. The sim can't model a warp's spacetime: a warp would be a game rule with the real
  solutions' costs and limits. Concerns: runaway pairs reach any speed; free acceleration can be
  farmed; a wormhole mouth moved fast makes a time machine. **Recommended next:** a lab session
  for negative weight (lab only): a runaway pair, a negative body round a heavy one, what the
  Gravimeter reads, and that motion and energy still add up; then choose drive, wormholes or warp.
- **Relativity in a shared world** (the operator: a traveller near light speed returns far in the
  future, and home has moved): right for the traveller (the clock effect was measured on airliners,
  Hafele and Keating 1971), and things keep moving. But a shared world runs on everyone's clock: no
  one can jump it ahead; near light speed only the traveller's own clock slows. Light speed is the
  limit: a trip across a distance takes at least that distance over c of everyone's time, and c is
  a number this game chooses (the lab already has it).

**Round three (2026-11-12):**
- **Agreed (operator):** the three travel routes (negative-weight drive, wormholes, warp) are tabled
  as discoverable upgrades, each with limits that stop exploits but keep its character (the
  operator's example: a top speed); the first trip is always slow.
- **Limits from the real physics** (Claude, for later): the drive's push depends on how much
  negative weight it carries and how close; a wormhole's throat limits what fits, its mouths are
  carried slowly, and mass carried through moves from one mouth's weight to the other's (Visser
  1995), so one-way traffic unbalances it; a warp needs a laid route, and the matter it sweeps up is
  released on arrival as a blast at whatever is ahead (McMonigal, Lewis and O'Byrne 2012).
- **A top speed below light for everything** (the operator; agreed in principle, no pushback from
  Claude): nothing with weight reaches light speed anyway (it would take infinite energy). Method
  recommended: real relativistic motion (momentum grows without limit while speed only nears c),
  so the limit arrives smoothly and honestly, with each ship class's engines topping out well
  below; a hard cap would delete energy. To decide later: light's delay in what ships see.
- **A parallel layer of negative weight** (the operator's idea: a mirror map beside the world map,
  spawning anomalies whose effects reach the world; the lab could switch between the two; the
  operator calls it Nullspace, a name whose universe meaning stays in the idea home). Claude: three
  real things ground it. In linear algebra, the null space of our projection is exactly the hidden
  directions every shadow loses. Brane-world models (Randall and Sundrum 1999) put our space on a
  sheet with a second sheet beside it, coupled by gravity; in their first model the second sheet
  has negative tension. And an unseen layer known only by its pull is how dark matter was found
  (Zwicky 1933; Rubin and Ford 1970). **Recommended:** within a layer things attract; across the
  layers they push apart, equal and opposite (motion and energy still add up, no runaways); true
  negative weight (runaway pairs, the drive) stays a rare discoverable; players find the layer by
  its effects (a push from an empty place, a weighing that comes out negative); the lab shows
  either layer or both. The invented premise (the second): the layer exists and its pull on ours is
  reversed. Concern: pulls across layers add cost (the chunk summaries carry a sign).
- **A bounce derived from the object** (the operator): yes. A soft wall (a spring) gives each object
  its own bounce from its mass and speed: heavier ones sink deeper and take longer (contact time
  π√(m/k)), energy kept. Damage from hitting it belongs with the damage design.
- **A sphere now, growable later** (the operator: is that wrong?): not wrong; it is the standard
  path (a Minecraft world border is a setting servers widen). To keep the open world possible: the
  edge's radius is a world setting; a chunk's first state depends only on the seed and its place,
  never on when it is made; region fields are defined everywhere; the chunk tree's root can double;
  positions are kept relative to chunks. An open world trades condensation for slow evaporation
  (fast bodies leave for good: Ambartsumian 1938, Spitzer 1940); sightings that come and go balance
  either. The endless-frontier feel comes more from the gradient and the regions than from having
  no edge.

## Galaxies, crossing the edge and multiplayer (2026-11-13 to 14, agreed)

**How it came up:** in the lab, Anomaly α had light speed switched on while it was already 200
times faster than light. The guard for an impossible speed gave it near-infinite momentum, and
rounding then threw away the edge's push, so it flew off for good. The operator asked whether
getting past light speed could be a hidden way through the edge to a new sector, and how that
meets the plans for multiplayer.

**Agreed (the operator, 2026-11-13):**
1. **Passing light speed is not the way out.** What α did is a lab bug. Three lab fixes,
   acknowledged, to build when asked:
   - when light speed is switched on or lowered, anything at or above it is capped below it;
   - the lab's Push refuses speeds at or above light speed;
   - the lab starts with light speed on, at the game's 100 (the box's "(the game)" label fixed).

   **Built 2026-11-14** (build order step 8b, bd41112).
2. **A hidden way out of a map is wanted, by honest means:** found by watching, it costs something
   real, and the game says what happened when it's used.
3. **The runaway pair as a way across** (Bondi 1957, Forward 1990): a positive and a negative weight
   side by side speed up together with no fuel, still under light speed. It needs true negative
   weight, the second invented premise planned for build order step 9.
4. **Warp routes later,** as tabled: the first crossing is always slow; a route laid along it then
   gives the fast way back.
5. **Things that leak between maps** turn up in the next one, where the logbook can link them.
6. **Multiplayer pieces:**
   - one seed gives everyone the same start;
   - a map, closed by its edge, is a natural session of its own;
   - one shared ledger of discoveries and names; credit per kind holds across sessions, since an
     object's identity is its family and numbers;
   - the server re-runs a player's commands to confirm a claimed discovery, so no achievement
     stands that the server can't check (needs identical maths on every machine, already noted
     under *Gravity at scale*).
7. **Against the current steps 10 and 11** (one continuous world split across servers): maps as
   sessions are simpler and cheaper, solo keeps pause and speed-up, and gravity stays inside each
   map, with only whole objects crossing between maps.
8. **What the game is: a solo-focused exploration RTS with multiplayer elements** (decided; the
   better fit for a browser game). One galaxy may later run as a shared galaxy on a server.
9. **A map inside its edge is a galaxy** (the working term), and No Man's Sky's planet maps to a
   sighting: the place you travel to, study, and later harvest from or build beside.
10. **The edge becomes a galaxy's rim:** its pull holds every weight alike. Leaving is a check on
    speed (how close to light speed), not on weight, so a heavier body no longer sinks deeper; this
    replaces the earlier "heavier ones sink deeper" (*Exploration and the frontier* › round three).
11. **Thin places** are directions where the rim is shallower.
12. **Energy is kept** through the rim, as through any pull.
13. **Warp, when it comes:** the first crossing is slow, and destinations are shown as lines to the
    galaxies in reach.

**Agreed, round two** (the operator, 2026-11-14):
14. **A system** is a heavy anomaly and whatever it holds (its companions, the bodies it has
    caught, ships and structures in orbit round it).
15. **Lifetimes follow weight:** heavier sightings last longer, so heavy cores stay long enough to
    gather companions, and systems form on their own. Nothing lasts forever, even when held.
16. **Gathering sightings round a held heavy one is intended play** (system-building), limited by
    lifetimes, the Anchor's charge, and a heavy core's pull, which makes work near it hard. How many
    sightings a held core catches per hour is to be measured first.
17. **The space between galaxies is a journey,** not simulated space: galaxies sit where the
    universe's seed puts them; crossing a rim puts an object in transit along the line it left by,
    which decides where it is headed; it arrives at the other galaxy's rim after the distance over
    its speed, never sooner than the distance over light speed.
18. **Other galaxies show as smudges in the sky;** what is in one is unknown until a ship visits or
    a signal arrives.
19. **Signal towers** (a structure) link players' galaxies through the ledger: linked players get
    each other's reports (discoveries, readings, beacons, traces), each after the light-travel
    delay; reports, not live views (live play together is a co-op galaxy). Reach falls with
    distance; a booster is a tower upgrade.
20. **The Anchor gets a tow order:** pick a destination, and it parks on that side and pulls the
    sighting there (a new command, with the full checklist).
21. **The Gravimeter sounds the rim:** just past the edge it throws itself outward at a known speed
    and measures how far it climbs, giving the rim's strength in that direction.
22. **A crossing** comes from a runaway pair, or a fling past a very heavy pair (needing the
    path-ahead line); ships already head toward their order's target, so no new mechanic for every
    unit. The rest of the fleet rides along docked.
23. **Energy is kept, not shared out evenly:** a galaxy's total changes only by known amounts
    (engines and the Tender add it, sightings bring and take it as they appear and fade, things
    leaving through the rim carry it away); inside, physics moves it between bodies.
24. **The build order's later steps are reshaped** (see the note under *Build order*).
25. **The charter for new units and structures** is agreed, and kept in `CLAUDE.md` so every
    working session reads it.

**Agreed, round three** (the operator, 2026-11-14):
26. **The Mothership** (the operator's idea), a new unit: the fleet's home, which carries ships and
    later builds them (building waits for the economy).
    - **It is what crosses:** any ordinary body beside a negative-weight sighting forms a runaway
      pair, so the Mothership parks with the negative sighting behind it, away from where it means
      to go, and both run off that way with the fleet docked inside. Docking moves from the Anchor
      to the Mothership.
    - **Matching weights is the puzzle:** the pair speeds up steadily only when its two weights
      match, so ships are docked or undocked to match its partner.
    - **Built heavy,** since sightings weigh tens to many thousands: the one invented premise, "the
      Anchor is built heavy", becomes "some ships are built heavy" (the same premise, not a second).
      It is also why crossing needs a Mothership: small ships are too light to pair.
27. **The Anchor becomes the tug:** it tows sightings to build systems, and holds their clock and
    place. Its size stays: its model already follows its hull radius (10); a Mothership would be the
    largest hull.
28. **A solo player discovers and crosses to new galaxies alone:** the next galaxy is generated from
    the seed in the browser and saved there; the galaxy left behind catches up on return. The
    multiplayer layers are optional; discoveries made offline are credited online once re-run.
29. **Sightings read separately** even when one is caught inside another, for now; mixed readings
    wait for the merging session.

**Agreed, round four** (the operator, 2026-11-14):
30. **Building and the economy get a build order step** after galaxies (10) and before multiplayer
    (11): the Mothership's building, energy as a resource, and signal towers lean on it.
31. **Arriving: flip the pair halfway.** A runaway pair can't brake by itself, and one arriving near
    light speed would fly straight through the next galaxy and out its far rim. Turning the pair
    (the negative sighting in front) slows it for the rest of the trip, as in flip-and-burn travel:
    a Mothership order. The step 9 lab session checks that a pair can be flipped and slows as it
    should.
32. **Distances between galaxies** are chosen so a crossing takes minutes, not hours (at light speed
    100, a 60,000-unit gap takes at least 10 minutes; a tower's report as long).
33. **The invented premises, restated in `CLAUDE.md`:** "some ships are built heavy" (today the
    Anchor; later the Mothership), and from build order step 9 negative weight, the second. The map's
    edge is a world rule, not physics: a stand-in for a galaxy's pull, while inside a galaxy bodies
    coast with no galaxy-wide pull (a simplification, chosen).
34. **Scope:** keep each new piece simple, verifiable and scalable. Build the smallest version first
    (two galaxies and one crossing before a galaxy map) and playtest before widening.

**Agreed, round five** (the operator took Claude's recommendations, 2026-11-14):
35. **Identical maths everywhere:** the sim gets its own maths functions, built only from + − × ÷
    and √ (which a world standard fixes to the last digit), as Java's StrictMath does, before any
    galaxy is saved for keeps. Sine, cosine, powers and logarithms are left to each browser engine
    today and can differ in the last digit, which a chaotic world grows into a different world. The
    physics doesn't change; the last digits do (a rules bump).
36. **Checking discoveries, with ideas from blockchains:**
    - a fingerprint chain over the command log: each stretch of play's fingerprint includes the one
      before, and a snapshot carries the fingerprint of everything before it, so a changed past
      breaks every later fingerprint (the trusted starting point);
    - an append-only public ledger: the first finder is the earliest valid claim received;
    - optimistic checking: claims are accepted at once; the first find of each kind is always
      replayed, and disputed claims and a random sample too (a 15-minute world replays in under a
      second);
    - the command log is the proof of work: the seed is public and the hidden truth sits in the
      player's browser, so only a replay shows the ships went there and took the readings.
    - Not borrowed: mining, agreement among many machines, tokens (we have one trusted server).
37. **Spawn controls in the lab:** a Spawning section in the Force lab, folding by group: how many
    and how often; where and how fast; how long they last; what appears (each recipe entry on or
    off, its weight, size, numbers and ranges, the opening, any rule family as an entry); the check
    at spawn. Each number gets a field and a "draw at random" (from the seed), entries and checks
    get on/off boxes, one button resets to the game's values, and Save as keeps them. Lab only.
    **Built 2026-11-14** (build order step 8b, b11ccea).

## Energy as a resource (leanings, 2026-11-13; return after the build order)

**The question** (the operator): could heat, the energy of an anomaly's own motion that tides now
add to, be recorded by a unit and used as a resource? Ships would need energy, harvest it from
anomalies, and bring it to storage or to other units (a Tender repowering an Anchor). Claude's
leanings are below, noted at the operator's request, **to discuss once the build order is done.**
Nothing is decided.

**Background** (from the discussion):
- **Heat is part of weight.** An anomaly's weight is the energy of its own motion (E = mc²,
  `anomalyMass`). For a real object, heat is one small ingredient of its weight; for an anomaly it is
  the only one.
- **Tides move energy between columns:** from the motion of the whole body, which doesn't weigh,
  into the motion of its parts, which does. So a heated body leaves slower and heavier.
- **One gap with real physics:** in real physics the pair as a whole weighs the same after a pass,
  since relativity counts their motion past each other too. **Since build order step 8** heat weighs
  only ΔE/c² (light speed 100), so the gap is small: the pair comes out heavier by the heat over c²,
  because a moving body still pulls by its rest weight. Moving bodies pulling by their energy waits
  for the Relativity session. The energy book closes exactly.

**Leanings:**
1. **Recording heat: yes, honestly, once something uses it.**
   - **How it works out:** heat = weight × size² × how fast its parts move. The Gravimeter measures
     the weight and the Flow Probe the motion, so a line like "holds about N units of motion
     energy" would be derived, not decorated.
   - **Astronomers do the same:** a star cluster's velocity spread and size give its mass and inner
     energy (the virial theorem).
2. **Harvesting heat directly: no.**
   - **No real mechanism:** nothing pulls jumbled motion out of an object from a distance, so a
     harvesting beam would be a second invented premise (the rule keeps one: the heavy Anchor).
   - **Heat is the hardest energy to use:** only part of it can become power, and only by flowing
     from hot to cold.
   - **Gravity gives a ship almost nothing:** run the tides backwards and the energy a pass moves
     grows with the square of the *other* body's weight, so a light ship barely touches a heavy
     anomaly's heat.
   - **One hopeful case:** a spinning shape's motion is orderly, like a flywheel, and tides can
     drain spin (the Moon is slowly slowing Earth's spin). Even the Anchor might only get a trickle;
     measure before ruling it out.
   - **It spoils what you study:** a drained anomaly is lighter and slower, and your own readings
     get marked "before the change".
3. **Energy as the logistics resource: yes.** It fits *Economy* (future) and upgrades as
   logistics only: energy *is* reach.
   - **Today it costs nothing:** other ships' engines run free, and the Anchor and the Tender refill
     on their own in 4 minutes.
   - **Making it matter means fuel for engines,** already under *Later units and systems* (fuel and
     flip-and-burn travel).
4. **The Tender as the fleet's battery** (the operator's idea). It already beams power, and beaming
   power to spacecraft is a real proposal. It would:
   - top up ships;
   - refill the Anchor's charge;
   - itself refill from a slow source, such as sunlight or an onboard reactor.
5. **The real harvest is slingshots.** A ship swinging past a moving anomaly can leave faster,
   taking a sliver of the anomaly's motion; that is how Voyager reached the outer planets. The
   gravity already does it, with nothing invented. With fuel, routing past moving sightings saves
   charge: skill, and no maths.
6. **Heat still counts, through weight:** a tide-heated anomaly is heavier, so it bends paths more
   and gives a stronger slingshot.
7. **When: after step 8.** A real light speed makes energy and weight one currency (E = mc²). A
   ship's charge, an anomaly's heat and a slingshot's gain are then counted the same way, and the
   energy book stays exact. It sits with the economy, after the build order.

## Open — must be decided together

- **Readings that go stale (for later, 2026-11-05).** In the lab, changing a sighting clears what
  was learned about it. But the game already has truth that drifts after it is measured (a
  chaotic flow's weight rises and falls), and emergent rules may make anomalies change in play
  (spun up, slowed, trading energy through tides). Then players' readings go stale mid-game, and
  the game must say so honestly (e.g. "weighed 4 minutes ago; it has changed since") rather than
  clear a discovery, and a half-done survey must restart rather than mix the old object with
  the new. To decide when the emergent rules let anomalies change.
  **Agreed 2026-11-08, in four layers** (nothing may use hidden truth: the player learns of a
  change only through their own ships):
  1. Every reading shows its age. **Built in v24.**
  2. Drift the player already knows about. A shape never shifts: kind, settings and size are
     fixed for an object's life. Only a chaotic flow's (Lorenz-96's) weight wanders, because it
     is the energy of its motion (measured: up to ×3 in half an hour, more than half within a
     minute). The Gravimeter already says when the pull rose and fell during a weighing; such a
     weighing's range would widen as it ages.
  3. A change a ship sees (once emergent rules allow changes): an event line, a "before the
     change" mark on earlier readings in the Anomaly panel and the logbook, and a survey in
     progress starts again. With no ship there, a reading only carries its age.
  4. The logbook never clears a discovery in the game, only dates it ("it has changed since").
  Layers 2 to 4 wait for the emergent ruleset discussion, which the operator wants to have.
  **Built (2026-11-13, build order step 7):** weight now follows the long-run average of its motion, so
  nothing drifts (layer 2); a change a ship sees marks what it touched, restarts work and dates the
  discovery, and an unseen one leaves only ages (layers 3 and 4). Tides in close fly-bys are the first
  change in play.
- The interlude-playtest questions were settled on 2026-10-29 (above), and the fixes are
  interlude Step 3 in [GAME_01_INTERLUDE_PLAN.md](GAME_01_INTERLUDE_PLAN.md).

## Tabled (2026-10-27) — return after prototype 1

- Combat: yes / no / later.
- Exact observation data model (what each instrument returns).
- Merge semantics when two worlds' discoveries conflict.
- Progression / constraint without combat: how players acquire units, instruments,
  structures (resources? research?).
- Engine/rules versioning across branched worlds.
- What a session/run looks like; does a world keep running offline.
- Who names discoveries (director proposals through the approval gate).
- Contribution/ownership terms for player- and AI-generated content.
- Replaying an older-rules save under new rules (offered 2026-10-28; the operator chose a fresh
  world instead).
- Public web service safeguards (tabled 2026-10-28): the server checks every order against the
  units that player owns; rate limits on orders (macros, bots); control groups stored with the
  player's account so they follow them across devices.

**Tabled 2026-10-29 (from the Forces design):**
- **Relativity session:** Spin felt, time dilation (the Anchor's Time could become real), Ripples,
  Lensing (changes the shadow puzzle: needs its own design), light delay and a slow-light universe
  (orders to far ships arrive late; MIT's *A Slower Speed of Light* is a precedent). Spin's real
  role is likely subtle: orbits around spinning shapes slowly tilt, a Gravimeter clue.
  **Build order step 8 (2026-11-13)** made the motion relativistic, and time dilation and Spin live,
  at c = 100. Both are small there: clocks run a few percent slow deep in a ring flow, and Spin is
  under 0.04% of the pull. The Anchor's Time can't become real at this c: its own pull slows a clock
  by only 0.25%. Ripples, Lensing and light delay remain.
- **Merging session:** two objects can only touch if their dimensions add up to at least the
  shared space's (transversality: meeting dimension = a + b − n). Computed attractor dimensions:
  Lorenz-96 N=5 ≈ 2.89, N=6 ≈ 4.02 (Kaplan–Yorke; exponents sum to −N). In a shared 6D hidden
  space the loop misses everything, tori only graze, rigid shapes and chaotic flows can touch.
  Touching things that only interact by gravity pass through; merging needs energy loss. Merges
  with real maths: two loops make a torus, coupled oscillators lock into sync, a tesseract's and a
  16-cell's corners together are exactly the 24-cell's. A discovery engine.
- **Appraisers:** players bring anomaly data to Geometrican appraisers, each giving a different
  take by identity (partial or biased, never false). Parked for its own session.
- **Long form:** a chunked, endlessly generated world; warp gates (wormholes are real solutions of
  general relativity) possibly built around anomalies; unit spawners and other structures; flying
  into an anomaly to collect a sample (NASA's Stardust flew through a comet's dust).
  Multiplayer means shared time (no speed control), chunk snapshots instead of command-log
  replays, and splitting regions across servers at scale. Physics keeps no sector assumptions.
  **2026-11-08:** the operator chose to build it for real in game 01; see *Gravity at scale and
  the long-form world*.
- **Later units and systems:** a gravity-detection unit (sensitivity upgrades); fuel and
  flip-and-burn travel (see *Energy as a resource*); a hull and damage system.
- **Smarter ship movement** (parked 2026-10-30): ships now fly straight lines and hover against a
  pull. Real low-thrust craft (ion-drive probes) escape pulls far stronger than their thrust by
  building orbital speed and spiralling out. Automatic spiral-out steering would let slow ships
  leave the heavy chaotic flows (whose surface pull beats the Witness Frame, Anchor, Tender and
  Flow Probe), and could route round heavy sightings. The cruise cap matters too: leaving a deep
  well can need more than cruise speed.
- **UI overhaul session:**
  - camera bookmarks (keys to decide; suggested Ctrl + F1–F4 to save, F1–F4 to jump, tested in
    the pane);
  - selection: Shift-click drops a unit; Ctrl-click selects that type on screen, or within the
    current selection (box or control group) when clicking its portrait; clicking a portrait picks
    that unit;
  - a 2D/3D (toggle) portrait of the unit;
  - a per-unit panel: stats (size, speed, resistances, upgrades, abilities), Hold, Patrol, Move and
    actions (scan, probe, hold view…); "resistance" to gravity is a ship's thrust-to-mass ratio;
  - an idle-unit tracker and selector;
  - a per-panel text-selection setting.

**Tabled 2026-11-13 (from build order step 3):**
- **Calm triad flows** stay out of the sector. On a loop of uneven speed the Flow Probe's reading
  swings into the range that means chaos, so a probe could read a loop as chaos and the game could
  confirm it. The sector already has calm flows that read safely (the tori and the loop).
  - **What would let them in:** a probe that watches longer (over 200 units of model time instead
    of 40, the swing shrinks to about 0.02). It could be a technology to discover (build order step
    12).
  - **Ready when it comes:** the judge and the check at spawn support `want: 'calm'`, so a calm
    one is a single recipe entry (`design/GAME_01_TRIAD_FLOWS_PLAN.md` › *Progress*).
