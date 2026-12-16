# Game 01: what was built

> The record of what was built, oldest first. Each step's close adds one dated entry at the
> end (the `close-step` skill). Search it; don't read it at the start of a session. Where we
> are now is in [GAME_01_STATUS.md](GAME_01_STATUS.md); the decisions are in
> [GAME_01_BRAINSTORM.md](GAME_01_BRAINSTORM.md).

## Through build order step 8b (the brainstorm's pin, retired 2026-11-16)

From here to the next heading is the brainstorm's *Resume here* pin, word for word as it stood
when it was retired. Parts of it were out of date even then: its first lines are from
2026-10-29, and its *State* gives the rules as version 24 when they were v36. Names in
italics are sections of the brainstorm, and the build order it held is now the brainstorm's
*Build order* section.

**Where we stopped:** **Part 2 Step 6** (sightings that come and go, the Anchor, the clock ring)
is built, committed (40a3599, aa6df23, 46181da) and playtested. **Step 7 is now *Forces*: real
vacuum gravity**, planned in [GAME_01_PHYSICS_PLAN.md](done/GAME_01_PHYSICS_PLAN.md) together with four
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
[GAME_01_TOOLING_PLAN.md](done/GAME_01_TOOLING_PLAN.md) › *Progress*): the golden record and its guard,
the pre-commit hook, the probe, the browser-verify skill, and the permission settings
(ea68e97, 1de1ef2, 1f30ea6, e744250, f9df1a2).

**Step 7 playtested** (2026-11-03) and acted on (rules v20; see *Step 7 playtest and the survey*
and [GAME_01_SURVEY_PLAN.md](done/GAME_01_SURVEY_PLAN.md) › *Progress*):
- the scouts **survey** for a clear view by themselves, quick or deep, warmer or colder;
- the **Anchor circles** a sighting it has brought to rest instead of parking (v19);
- the camera rides with a double-clicked sighting; the probe's orders at 0 s work.

**v20 playtested** (2026-11-03) and acted on (see *v20 playtest and the holds* and
[GAME_01_HOLDS_PLAN.md](done/GAME_01_HOLDS_PLAN.md)):
- **v21:** Anchors hold against other masses without burning their charge, and share one
  sighting; four new lab scenarios check it.
- **v22:** each sighting is turned its own way, so a view learned on one says nothing about the
  next.

- **v23:** a quick scan reads good when it can rule out a faint direction (nothing at the edge
  of hearing). **Kept** after the operator's playtest (2026-11-08).

**The force lab, round two, and the wheel** (2026-11-04, no rules change: still v23; see *Force
lab, round two* and [GAME_01_LAB_PLAN.md](done/GAME_01_LAB_PLAN.md)):
- the wheel raises a move's spot in place, as a height drag does (b0e6caf);
- lab: Undo, Clear and a Bodies panel; 16× and 32×; Place, Push and Stop; a weight for each
  anomaly; an orbit readout; an upright gravity field and orbits in any plane, with three 3D
  scenarios; Scatter; Show hidden truth on the sighting panel and plate (a0312f6 to 2afbd6f).
- **Found:** at 10 ticks a second a fast pass through a body's middle gains a little energy (the
  fixed step). **Left for now** (the operator's call): a fix would change outcomes. On 2026-11-08
  the fix moved into the *gravity at scale* design (see *Gravity at scale and the long-form world*).

**The force lab, round three** (2026-11-04, no rules change; see *Force lab, round three* and
[GAME_01_LAB3_PLAN.md](done/GAME_01_LAB3_PLAN.md)). The operator is focusing on the lab and the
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
  See *Force lab, round four* and [GAME_01_LAB4_PLAN.md](done/GAME_01_LAB4_PLAN.md).
- **What a body orbits, and the field of pull (2026-11-08, no rules change):** the Orbit buttons
  and the orbit readout use the body whose sphere of influence it is in (a new `moon` scenario
  shows it); Orbit is worked out as the edit applies, so it is exact while the world runs; the
  gravity view's sphere of pull is now the field of pull; a tiny number no longer reads 0.00
  (393f359, 7b0b7fe, da6d61d, e5cd422). See *Force
  lab: what a body orbits* and [GAME_01_LAB_ORBIT_PLAN.md](done/GAME_01_LAB_ORBIT_PLAN.md).

**Agreed 2026-11-08** (after the operator's playtest of v23 and the lab tools):
- The playtest went well: **quick scans stay**. The lab work on the emergent rules is fine for now.
- **Rules v24, built** (343464c, 5dd51ff; see [GAME_01_V24_PLAN.md](done/GAME_01_V24_PLAN.md) › *Progress*):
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
[GAME_01_LAB_RULES_PLAN.md](done/GAME_01_LAB_RULES_PLAN.md) › *Progress*. **Answered** (2026-11-11): all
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
[GAME_01_CLASSIFY_PLAN.md](done/GAME_01_CLASSIFY_PLAN.md) › *Progress*): the faceted classification.
Every measured property is a facet with its own tier; regular shapes are named in every dimension;
any other readable shape is confirmed by description; a confirmed discovery has a kind and is
marked first of its kind; the logbook has a filter row, and agents `findDiscoveries`. Lengths in a
shadow are now exact for corners told apart. Found, not fixed: a Witness Frame sent into a
sighting's centre sat there with its scan stuck in "travel".

**Build order step 2, built** (2026-11-12, rules v26 and v27; bbeda63, 327e1ea, dc2f9b4; see
[GAME_01_FAMILIES_PLAN.md](done/GAME_01_FAMILIES_PLAN.md) › *Progress*): every anomaly is a rule-family body,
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
[GAME_01_FAMILIES_PLAN.md](done/GAME_01_FAMILIES_PLAN.md) › *Decided and found after step 2*.

**The closing test's fix, built** (2026-11-12, rules v28, 2fba72f; see
[GAME_01_CLOSING_FIX_PLAN.md](done/GAME_01_CLOSING_FIX_PLAN.md) › *Progress*): the pair's error on a path's closest
self-repeat is bounded (3σ, always upward) and a reading within it above the 0.05 line is weak, "too
close to call"; a path that closed beside a chaotic probe is chaos, not a contradiction; the ring of
5 is driven at 8.35–8.7 (the operator's choice: below about 7.9 it fell into a periodic window).
The nine's close calls: 0%.

**Build order step 3, built** (2026-11-12, rules v29, 92e3fc9; see
[GAME_01_TRIAD_FLOWS_PLAN.md](done/GAME_01_TRIAD_FLOWS_PLAN.md) › *Progress*):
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
[GAME_01_SHRINKING_MAPS_PLAN.md](done/GAME_01_SHRINKING_MAPS_PLAN.md) › *Progress*):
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
[GAME_01_MAP_EDGE_PLAN.md](done/GAME_01_MAP_EDGE_PLAN.md) › *Progress*):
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
[GAME_01_PER_BODY_STEPS_PLAN.md](done/GAME_01_PER_BODY_STEPS_PLAN.md) › *Progress*):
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
[GAME_01_WEIGHT_AND_CHANGE_PLAN.md](done/GAME_01_WEIGHT_AND_CHANGE_PLAN.md) › *Progress*):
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
[GAME_01_RELATIVISTIC_MOTION_PLAN.md](done/GAME_01_RELATIVISTIC_MOTION_PLAN.md) › *Progress*):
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
[GAME_01_LAB5_PLAN.md](done/GAME_01_LAB5_PLAN.md) › *Progress*):
- **Light speed in the lab:** nothing can be pushed, placed, orbited or loaded at or above light
  speed; switching it on or lowering it past something faster slows that to 0.99 of it, and the lab
  says who. The lab opens on `sandbox` at the game's 100 (`empty` and `scatter` too).
- **Spawn controls:** the Force lab's Spawning section, in five folding groups (how many and how
  often; where and how fast; how long they last, with the clock factors; what appears, each entry on
  or off with its weight, size and numbers, any rule family added; the check at spawn). Apply is one
  Undo step, Game's values puts the game's back, each group can be drawn at random, and Save as picks
  a world up exactly.

**Next:** **build order step 9,** Nullspace. Its lab stage (9a) is drafted in
[GAME_01_NULLSPACE_PLAN.md](done/GAME_01_NULLSPACE_PLAN.md) (2026-11-16: saved for later, **not yet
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

   See [GAME_01_PHYSICS_PLAN.md](done/GAME_01_PHYSICS_PLAN.md) › *Progress*. ~~Its playtest~~
   (PAUSE 2): played 2026-11-03; see *Step 7 playtest and the survey*.
7. ~~**Development tooling**~~ (2026-11-03, before the Step 7 playtest), planned in
   [GAME_01_TOOLING_PLAN.md](done/GAME_01_TOOLING_PLAN.md). Done: this design record moved into the
   game repo, with its `CLAUDE.md` (45d4e22); the golden record and guard (ea68e97); the
   pre-commit hook (1de1ef2); the probe (1f30ea6); the browser-verify skill (e744250); the
   permission settings (f9df1a2).
8. ~~**After the Step 7 playtest: the survey and the circling Anchor**~~ (2026-11-03, rules v20,
   fresh world), planned in [GAME_01_SURVEY_PLAN.md](done/GAME_01_SURVEY_PLAN.md). Done: the probe's
   orders at 0 s (a3ef0e1); the camera rides with a sighting (3711f54); the Anchor circles
   (4685154, v19); the survey (88f9d69, v20).
9. ~~**v20 playtest**~~ (2026-11-03): see *v20 playtest and the holds*.
10. ~~**Anchors that hold, sightings turned their own way**~~ (2026-11-03), planned in
    [GAME_01_HOLDS_PLAN.md](done/GAME_01_HOLDS_PLAN.md). Done: v21 (7ba2ccc), v22 (5c68532).
11. ~~**Quick scans that can read good**~~ (v23, the last commit; revert it if it doesn't feel
    right). Done; see [GAME_01_HOLDS_PLAN.md](done/GAME_01_HOLDS_PLAN.md) › *v23*.
12. ~~**The force lab, round two, and the wheel**~~ (2026-11-04, no rules change), planned in
    [GAME_01_LAB_PLAN.md](done/GAME_01_LAB_PLAN.md). Done: b0e6caf, a0312f6, 28a6782, 843db88,
    09a592f, d8559f1, c9b977c, 1ba623a, 45befd6, 2afbd6f.
13. ~~**The force lab, round three**~~ (2026-11-04, no rules change), planned in
    [GAME_01_LAB3_PLAN.md](done/GAME_01_LAB3_PLAN.md). Done: 984f64e, 7bd257c, 9afbdd5, c7b2e18,
    a72ba41, d9c4e98, 74dd112.
14. ~~**The force lab, round four**~~ (2026-11-05, no rules change), planned in
    [GAME_01_LAB4_PLAN.md](done/GAME_01_LAB4_PLAN.md). Done: 6c52d8e, c6882d9, f124e17, 22e4b76,
    c26bff2, 13ae2f8, fe4cbc7, d69f025. Follow-ups (2026-11-08), what a body orbits and the field of
    pull, planned in [GAME_01_LAB_ORBIT_PLAN.md](done/GAME_01_LAB_ORBIT_PLAN.md): 393f359, 7b0b7fe, da6d61d.
15. ~~**Lab work on the emergent ruleset**, then the playtest on a fresh world~~ (2026-11-08): the
    lab work is fine for now; the playtest went well, and quick scans stay.
16. ~~**Rules v24: no manual aiming, and reading ages.**~~ Done (2026-11-08), planned in
    [GAME_01_V24_PLAN.md](done/GAME_01_V24_PLAN.md): 343464c, 5dd51ff.
17. ~~**Gravity at scale**~~ (design first, then build it for real): designed in *Gravity at scale
    and the long-form world*; folded into the build order (2026-11-12) as steps 6 (per-body steps,
    the fast-pass fix) and 10 (the larger world).
18. ~~**Lab: rule families**~~ (2026-11-11, no rules change), planned in
    [GAME_01_LAB_RULES_PLAN.md](done/GAME_01_LAB_RULES_PLAN.md). Done: b3786b7, 04199b4, 82655ec, b60a0d1,
    b5f6a59, 4cd10cb, a71a3aa.
19. **End-of-Part-2 playtest.** Tabled (2026-11-08).
20. **Honest-AI playtest.** Tabled (2026-11-08). Claude plays a fresh world through
   `window.geometrica` only, then compares with how a human plays. The sim MCP server (see
   *Development tooling*) is built here.
21. **The build order** (approved 2026-11-12), 12 steps, below in *Build order*, with the technical
    guide in [GAME_01_BUILD_ORDER_PLAN.md](GAME_01_BUILD_ORDER_PLAN.md). Each step gets its own plan
    first. Step 1 done (2026-11-12, rules v25): the faceted classification, in
    [GAME_01_CLASSIFY_PLAN.md](done/GAME_01_CLASSIFY_PLAN.md). Step 2 done (2026-11-12, rules v26–v27): the catalogue became families, in
    [GAME_01_FAMILIES_PLAN.md](done/GAME_01_FAMILIES_PLAN.md). Step 3 done (2026-11-12, rules v29):
    polynomial flows as triad flows, two chaotic ones in the sector and the calm one left out, in
    [GAME_01_TRIAD_FLOWS_PLAN.md](done/GAME_01_TRIAD_FLOWS_PLAN.md). Step 4 done (2026-11-13, rules v30):
    shrinking maps, clouds whose parts give a dimension that isn't whole, a 4D and a 5D one in the
    sector, in [GAME_01_SHRINKING_MAPS_PLAN.md](done/GAME_01_SHRINKING_MAPS_PLAN.md). Step 5 done (2026-11-13, rules v31):
    the map edge, a soft wall that turns everything back, in
    [GAME_01_MAP_EDGE_PLAN.md](done/GAME_01_MAP_EDGE_PLAN.md). Step 6 done (2026-11-13, rules v32):
    per-body steps, close passes stepped finer by pairs, in
    [GAME_01_PER_BODY_STEPS_PLAN.md](done/GAME_01_PER_BODY_STEPS_PLAN.md). Step 7 done (2026-11-13,
    rules v33 and v34): steady weight, honest stale readings and tides in fly-bys, in
    [GAME_01_WEIGHT_AND_CHANGE_PLAN.md](done/GAME_01_WEIGHT_AND_CHANGE_PLAN.md). Step 8 done (2026-11-13,
    rules v35 and v36): relativistic motion, light speed 100, and heat that weighs ΔE/c², in
    [GAME_01_RELATIVISTIC_MOTION_PLAN.md](done/GAME_01_RELATIVISTIC_MOTION_PLAN.md). Step 8b done (2026-11-14, no
    rules change): the lab's light-speed fixes and spawn controls, in
    [GAME_01_LAB5_PLAN.md](done/GAME_01_LAB5_PLAN.md). Next: step 9, Nullspace (the order from 8b on
    reshaped 2026-11-14).

After that: the future items (economy and upgrades as logistics only, with energy as the resource,
to discuss first: see *Energy as a resource*; a plate overhaul) and the *Tabled* list below.

**Plans** (each a copy of a file under `~/.claude/plans/`; keep both in sync):
- Draft, not yet approved: [GAME_01_NULLSPACE_PLAN.md](done/GAME_01_NULLSPACE_PLAN.md), from
  `step9a-nullspace-lab.md`: build order step 9a, Nullspace in the lab (two layers, negative
  weight, lab tools; no rules change), with step 9b (the game) in outline.
- Done: [GAME_01_LAB5_PLAN.md](done/GAME_01_LAB5_PLAN.md), from `step8b-lab-round-five.md`: build
  order step 8b, the lab's light-speed fixes and spawn controls (no rules change).
- Done: [GAME_01_RELATIVISTIC_MOTION_PLAN.md](done/GAME_01_RELATIVISTIC_MOTION_PLAN.md), from
  `step8-relativistic-motion.md`: build order step 8, relativistic motion, and heat that weighs ΔE/c²
  (rules v35, v36).
- Done: [GAME_01_WEIGHT_AND_CHANGE_PLAN.md](done/GAME_01_WEIGHT_AND_CHANGE_PLAN.md), from
  `step7-weight-and-change.md`: build order step 7, steady weight, honest stale readings and tides
  (rules v33, v34).
- Done: [GAME_01_PER_BODY_STEPS_PLAN.md](done/GAME_01_PER_BODY_STEPS_PLAN.md), from
  `step6-per-body-steps.md`: build order step 6, per-body steps (rules v32).
- Done: [GAME_01_MAP_EDGE_PLAN.md](done/GAME_01_MAP_EDGE_PLAN.md), from `step5-map-edge.md`: build
  order step 5, the map edge (rules v31).
- Done: [GAME_01_SHRINKING_MAPS_PLAN.md](done/GAME_01_SHRINKING_MAPS_PLAN.md), from
  `step4-shrinking-maps.md`: build order step 4, shrinking maps and clouds (rules v30).
- Done: [GAME_01_TRIAD_FLOWS_PLAN.md](done/GAME_01_TRIAD_FLOWS_PLAN.md), from `step3-triad-flows.md`:
  build order step 3, polynomial flows as triad flows (rules v29; two of the three objects).
- Done: [GAME_01_CLOSING_FIX_PLAN.md](done/GAME_01_CLOSING_FIX_PLAN.md), from `closing-test-fix.md`: the shadow
  says when a path is too close to call (rules v28).
- Done: [GAME_01_FAMILIES_PLAN.md](done/GAME_01_FAMILIES_PLAN.md), from `step2-catalogue-families.md`:
  build order step 2, the catalogue becomes families (rules v26 and v27).
- Done: [GAME_01_CLASSIFY_PLAN.md](done/GAME_01_CLASSIFY_PLAN.md), from `step1-faceted-classification.md`:
  build order step 1, the faceted classification (rules v25).
- Approved, building step by step: [GAME_01_BUILD_ORDER_PLAN.md](GAME_01_BUILD_ORDER_PLAN.md), from
  `please-draft-your-last-joyful-lamport.md`: the 12-step build order's technical guide.
- Done: [GAME_01_LAB_RULES_PLAN.md](done/GAME_01_LAB_RULES_PLAN.md), from `lab-rule-families.md`: rule
  families in the force lab (mirrors, coupled rhythms, a ring, settling points) and the rule map.
- Done: [GAME_01_V24_PLAN.md](done/GAME_01_V24_PLAN.md), from `v24-no-manual-aiming.md`: rules v24,
  no manual aiming or Capture, and reading ages.
- Done: [GAME_01_LAB_ORBIT_PLAN.md](done/GAME_01_LAB_ORBIT_PLAN.md), from
  `lab-orbit-centre-field-of-pull.md`: what a body orbits (the sphere of influence), Orbit worked
  out as it applies, and the field of pull.
- Done: [GAME_01_LAB4_PLAN.md](done/GAME_01_LAB4_PLAN.md), from `yes-both-and-please-wiggly-turtle.md`:
  the force lab, round four (three panels, foldable sections, new anomaly edits).
- Done: [GAME_01_LAB3_PLAN.md](done/GAME_01_LAB3_PLAN.md), from `13-ack-14-fine-purrfect-gem.md`: the
  force lab, round three (live edits, exact saves, spawning, truth holograms, gravity spheres).
- Done: [GAME_01_LAB_PLAN.md](done/GAME_01_LAB_PLAN.md), from `happy-doodling-token.md`: the force
  lab, round two, and the wheel.
- Done: [GAME_01_HOLDS_PLAN.md](done/GAME_01_HOLDS_PLAN.md), from `anchors-orientation-quick-scans.md`:
  after the v20 playtest (Anchors that hold, sightings turned their own way, quick scans).
- Done: [GAME_01_SURVEY_PLAN.md](done/GAME_01_SURVEY_PLAN.md), from `6-ack-7-ack-breezy-glade.md`:
  after the Step 7 playtest (the survey, the circling Anchor, small fixes).
- Done: [GAME_01_TOOLING_PLAN.md](done/GAME_01_TOOLING_PLAN.md), from `geometrica-dev-tooling.md`:
  the development tooling.
- Step 7: [GAME_01_PHYSICS_PLAN.md](done/GAME_01_PHYSICS_PLAN.md), from
  `good-point-for-the-imperative-church.md`: Step 7 (Forces), the fixes and the force lab.
- Part 2: [GAME_01_PART_2_PLAN.md](done/GAME_01_PART_2_PLAN.md), from
  `okay-thank-you-for-cheeky-book.md`. Steps 4–6 are done; its Step 7 points to the physics plan.
- Done: [GAME_01_INTERLUDE_PLAN.md](done/GAME_01_INTERLUDE_PLAN.md), from `save-your-old-plan-zany-gizmo.md`.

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

## 2026-11-16: the docs tidy

Rules v36, unchanged: no game code was touched. Commits: f2f7726 (the layout), 7969090 (the
working rules and the skill).
Plan: [GAME_01_DOCS_TIDY_PLAN.md](done/GAME_01_DOCS_TIDY_PLAN.md). What was agreed, and the
comparison with the `geo` repo behind it, is in the brainstorm's *Docs tidy and working rules*.

- The brainstorm's *Resume here* pin was retired. Where we are is in `GAME_01_STATUS.md` (60
  lines at most, rewritten at each close); what was built is in this file; the build order is a
  section of the brainstorm.
- The 23 finished plans and the round-four mockup moved to `design/done/`.
- One copy per plan, the `design/` file. The 26 twins under `~/.claude/plans/` were deleted, each
  matched first to a committed file.
- A `close-step` skill holds the end-of-step chores, with a link checker. `CLAUDE.md` gained the
  session opening, the three kinds of change (fix, tidy, rule change) and the working notes that
  had sat in memory. The status memory shrank to a pointer.
- The pre-commit hook skips the tests when only documents differ from the last commit, and checks
  the docs' links instead (the commit that adds this line).

## 2026-11-21: build order step 9a, Nullspace in the lab

Rules v36, unchanged: lab only, and the game never sees any of it. Commits: 148dd9d (the plan,
approved), 02dcffb (Part 1, the sim), e5a1078 (Part 2, the lab's layers and signs), d15f4f3
(Part 3, Nullspace spawning and the pair maker).
Plan: [GAME_01_NULLSPACE_PLAN.md](done/GAME_01_NULLSPACE_PLAN.md) › *Progress* (one note per part).
Decisions: the brainstorm's *Nullspace in the lab, step 9a*.

- **Two layers:** a sighting can be in Nullspace, a second copy of the same space. Within a layer
  bodies pull as before; across the layers they push, as hard, equal and opposite (`layerFactor`,
  the lab's push slider from −1 to +1). Tides and clocks follow the sign: a clock beside a
  Nullspace body runs fast.
- **Negative weight,** the other form: a body in our own layer that pushes what it would pull and
  still falls, so beside a positive weight the two run away together. The edge turns it back by
  the size of its weight. `weigh` and the Anchor's Place hold are refused on one until 9b.
- **The lab:** layer and sign on Add and Selected (`layer` and `sign` edits); a view of Realspace
  (as the game shows it), Nullspace or both, with Nullspace as pale green ghosts; the Bodies marks
  N and −; Totals per layer and together; Nullspace's own spawner (`null-…` ids, its own settings,
  paused while the push is 0); and the pair maker (Add partner, an exact opposite; Flip pair).
- **Nine new scenarios** (pairs, the edge, hidden pushes, layers, clocks) and five new test files;
  674 tests at d15f4f3.
- **Found, and left for 9b:** a slow pass across the layers isn't heated; an Anchor beside a
  negative weight becomes its runaway partner; a fast clock is never shown; a refusal's words can
  tell a sign; an arrival can land on a sighting in the other layer and shove it.

## 2026-11-24: reading ages move into the hover tip

Rules v36, unchanged: display only. Commit: b106d38. A reading's age ("3 min ago") no longer sits on every row of
the Anomaly panel and the logbook, nor on a row's logbook line; hovering the reading shows it
("Taken 3 min ago in game time. Things can change after they are measured."). "Before the change"
stays in plain sight. Agents are unchanged: each reading carries its `tick`. Why: the brainstorm's
*Readings that go stale*, layer 1.

## 2026-11-25: build order step 9b, Nullspace in the game

Rules v37 (bumped in 4923165). Commits: abd5912 (the plan, approved), 4923165 (Part 1, hidden
Nullspace sightings), 5bc6726 (Part 2, the Gravimeter's `sense` order), bb68e92 (Part 3, fixes and
the Unseen tab), c446834 (the lab's `game` scenario, at the operator's ask), d1b40de (Part 4, docs
and records).
Plan: [GAME_01_NULLSPACE_GAME_PLAN.md](done/GAME_01_NULLSPACE_GAME_PLAN.md) › *Progress* (Part 0's
measurements first). Decisions: the brainstorm's *Nullspace in the game, step 9b*. Playtested by
the operator the same day: no comments. Closed in 89bb70b.

- **Hidden Nullspace sightings in the game:** at most one alive in Sector 01, the first some 7 to
  12 minutes in, then about one every 10 minutes. Nothing about one reaches any message, view or
  the agent API (a test checks), and refusals never give away a sign or a layer. A ship's clock
  beside one runs fast, and its view now says so.
- **The Gravimeter's `sense` order** (key N, a Sense button on its card): to a point and to rest,
  then a 10 s drift with engines off. Its fall less what the known masses give leaves an arrow with
  an error; found sightings with no weighing are named.
- **The fix:** soundings within 5 minutes are read together. Two whose lines cross give a place and
  a weight range, another that fits confirms it, and a misfit means they disagree. A push names
  Nullspace. The logbook's Unseen tab, a sphere on the map, `geometrica.unseen()`, three field notes
  and companion lines.
- **The lab's `game` scenario** (`finding: "game"`): the game's own start with the lab's tools,
  finding sightings as the game does.
- **Dropped on evidence:** counting a slow, turned-back pass across the layers as a tidal pass; it
  would heat by a thousandth of a percent at most.
- 701 tests at d1b40de. The test runner's default limit went from 5 s to 20 s.

## 2026-11-25: lab fix, Save as and Undo keep each spawner's timing

Rules v37, unchanged: lab only. Commit: 831ece4. A world picked up again (Save as, Undo) used to work out afresh
when each spawner's next sighting was due, and topped up to its starting few, so a saved world short
of its most drifted from the one it was saved from (since step 8b; found in 9a). Scenarios now carry
`spawnDue` and `nullSpawnDue` (the tick the next sighting is due, and the tick of the last one); a
file without them works as before. A sighting waiting for somewhere clear needed nothing saved: its
source is never counted past it. Two new tests in `labNullSpawning`. Why: the brainstorm's
*Nullspace in the lab, step 9a* › *Lab fixes to decide*.

## 2026-11-27: build order step 10a, the physics for two galaxies

Rules v38 to v42. Commits: 2d76077 (the plan), 30cb18d (Part 1, the sim's own maths, v38), f5c503e
(Part 0's measurements and the thresholds chosen), 286a3bf (Part 2, the rim, v39), 9cf0387 (Part
2b, close passes counted truly, v40), 692d31f (Part 3, lifetimes by weight, v41), a968daf (Part 4,
negative weight in the game, v42), 63edc09 (Part 5, docs and records, and the close).
Plan: [GAME_01_GALAXY_PHYSICS_PLAN.md](done/GAME_01_GALAXY_PHYSICS_PLAN.md) › *Progress*, with
[its measurements](done/GAME_01_GALAXY_PHYSICS_MEASUREMENTS.md). Decisions: the brainstorm's *Two
galaxies and one crossing, step 10* (*Decided after measuring*, *Chosen while building 10a*).

- **The sim's own maths** (`src/sim/math/strict.ts`): sin, cos, atan, exp, log, cbrt, pow and the
  rest from fdlibm, built from + − × ÷ and √, so every machine makes the same world to the last
  digit; a test refuses `Math`'s approximated functions in the sim.
- **The rim** in place of the spring wall: a steep pull, the same for every weight, 10 units
  thick, escape speed 40 (31.8 at the centres of 3 hidden thin places). Never drawn or sent in the
  game. What leaves is gone (state `left`, event `anomaly_left`), and the books keep what it carried
  off. Ships may be sent past it; no engine climbs it, and a stalled or overpowered ship says so
  (`cant_hold`).
- **Close passes counted truly:** a bound orbit is heated once an orbit, by how much its distance
  changes, so round orbits no longer spiral in.
- **Lifetimes by weight:** a life × (|weight| ÷ 100)^0.1, heavy flows 1.3 to 1.7 times a light shape.
  What refills a sighting waits for a talk.
- **Rare negative weight in the game:** 4% of arrivals, at most one alive, with an on/off safeguard;
  the Gravimeter weighs one below zero, the Anchor may hold its place, and nothing gives the sign
  away before a weighing.
- 738 tests at a968daf.

## 2026-11-28: the refill, sightings fed by what they hold

Rules v43 and v44. Commits: d23e91b (the plan, and the talk's record), e6d9289 (Part 1, the rule,
v43), d96ec3e (Part 2, words, docs and records, v44, and the close).
Plan: [GAME_01_REFILL_PLAN.md](done/GAME_01_REFILL_PLAN.md) › *Progress*. Decisions: the
brainstorm's *Two galaxies and one crossing, step 10* › *What refills a sighting* (talked through on
2026-11-27, on measured numbers, settling 10a's point 5).

- **The rule:** each sighting a sighting holds in a true orbit (bound to it, its nearest point
  outside both) halves how fast its clock drains; with three or more its clock runs back up, empty to
  full in 3 minutes, never past full. A fall through it, a negative weight, anything across the
  layers and ships never count; unfound companions do, so a slowed ring is a clue.
- **What it does:** in Sector 01 heavyweights live 1.17 times their drawn life at the median, the
  longest about 3.3; none lasts for good unaided, and a core kept with three companions stays full.
- **The orbit test** moved from the lab into the sim (`src/sim/orbits.ts`), counted every tick.
- **Shown:** the clock says held, fed or refilling outright (two new ring colours); a neutral event
  when a fading sighting climbs back; the field note "Held in orbit"; a Lens line; the lab's feeding
  settings, readout and `refill` scenario.
- **Found while measuring:** a negative heavyweight and Nullspace's copy of the same object can make
  an exact runaway pair that leaves the galaxy; left for the operator's lab session.
- 758 tests.

## 2026-12-02: step 10b, ships

Rules v45 to v48. Commits: e566ce7 (the plan, with Part 0's measurements and the operator's choices),
d1139c2 (Part 1, the tow, v45), ccc5d06 (Part 2, the rim sounding, v46), 63f4eda (Part 3, the
Mothership and docking, v47), 2748d58 (Part 4, the ride and the flip, v48), 0235e20 (Part 5, docs,
records and the close).
Plan: [GAME_01_SHIPS_PLAN.md](done/GAME_01_SHIPS_PLAN.md) › *Progress*. Decisions: the brainstorm's
*Two galaxies and one crossing, step 10* › *Decided for 10b after measuring* (2026-11-29) and
*Decided while building 10b*.

- **The Anchor's tow:** its Place with a destination. It pulls a sighting by gravity at up to 6 u/s
  to a point and holds it there, or puts it on a round orbit about a sighting you have weighed (no
  nearer than about 530 units of a heavyweight), where it feeds that one. A light sighting goes far
  on a charge, a heavy one a short hop.
- **The Gravimeter's rim sounding:** out until it feels the rim, then a throw outward with its
  engines off. Its highest point and the pull there give where the rim begins that way and its
  escape speed ± 0.05 u/s; under 39 is a thin place. Listed in the Unseen tab, ringed on the map.
- **The Mothership:** built heavy (1,000), in Sector 01's fleet. Ships dock in it (out of space,
  doing nothing, their weight added to its) and undock beside it.
- **The ride and the flip:** beyond a sighting weighed below zero, the pair speeds up at G × its
  weight ÷ gap², its engines holding the gap on a new charge. The flip is a half circle at 5 u/s,
  and then the pair slows. It leans to keep the pair on its line (the flip throws it sideways), lets
  go so the sighting is left nearly still, and its card counts down to the flip.
- **Found:** a light partner is nearly a passenger (brainstorm › *Open*), and a light sighting that
  weighs below zero chases a Mothership brought beside it.
- 793 tests.

## 2026-12-03: step 10c, the second galaxy

Rules v49 to v51. Commits: 775f718 (the plan, with Part 0's measurements and the operator's choices),
37ccaab (Part 1, the automatic ride, riding as work, weight from cargo, v49), 52e91a9 (Part 2, two
galaxies on one clock, v50), c6b6669 (Part 3, crossing, v51), 35e6a42 (Part 4, seeing two galaxies),
f186531 (Part 5, the path-ahead line), 6a89d70 (Part 6, saves as snapshots), 7482884 (Part 7, docs,
records and the close).
Plan: [GAME_01_SECOND_GALAXY_PLAN.md](done/GAME_01_SECOND_GALAXY_PLAN.md) › *Progress*. Decisions: the
brainstorm's *Two galaxies and one crossing, step 10* › *Agreed after 10b*, *Decided for 10c after
measuring* and *Decided while building 10c*.

- **The automatic ride:** one order to a point; the Mothership flips by itself and comes to rest
  there, and Stop flips at once. Riding counts as work on the partner. The Mothership weighs its hull
  (1,500) plus what is docked.
- **Two galaxies on one clock:** Sector 01 and Galaxy 02, from its own seed, 30,000 beyond the rim. A
  galaxy with none of the player's ships sleeps and catches up exactly; the player's record is one
  across both.
- **Crossing:** a riding pair with its docked fleet, or a flung ship, goes into the gap past the rim,
  and arrives in the other galaxy within 30° of the line to it, or carries on and can be ridden back.
  A crossing ride to a point in the other galaxy takes about 12 minutes; the books close across
  every crossing.
- **Seeing two galaxies:** galaxy tabs and the J key; the other galaxy a named smudge in the sky; the
  fleet grouped by where ships are; a ship in the gap says where it is heading; crossings aimed from
  the HUD; `galaxies()` and `getView({ galaxy })` for agents.
- **The path ahead:** a dashed line where a selected sighting will coast or a riding pair is going,
  from what the player knows, naming what it leaves out; `pathAhead(id)` for agents.
- **Saves as snapshots:** the universe whole, read back exactly, plus the orders since, kept by the
  worker in IndexedDB; the fingerprint chain refuses a changed save or past.
- **Fixed on the way:** a refused order's message showed twice.
- 820 tests.

## 2026-12-03: watching, and the lab's border

No rules change. Decisions: the brainstorm's *Development tooling* › *Watching Claude work*.

- **Watch mode:** a tab at `?watch` shows the world another tab of the same browser is playing,
  live and read-only, following its camera and selection (or a camera of its own); it gives no
  orders.
- **Claude's test tab stays in front** while it works, so the operator can follow along.
- **The lab's border** no longer vanishes when a scenario with the same edge as the last one loads.
- 822 tests.

## 2026-12-04: the step 10 playtest

Rules v52 and v53. Commits: e6b8414 (more sightings below zero, v52), f45c696 (the force lab's second
galaxy), 5526aa6 (Part 1, an honest ride and truer words, v53), fe35f57 (Part 2, the autosave on
opening, agent saves, small fixes). No plan: the record is the brainstorm's *Step 10 playtest*
(the run, the findings, the operator's answers and what was built after).

- **The run:** Claude played one world of 50 game minutes through `window.geometrica`, the operator
  watching in a `?watch` tab, then the lab. The crossing worked end to end, Galaxy 02's instruments
  and saves of a world in two galaxies too; thirteen findings.
- **Sightings below zero, raised for now:** 25% of Realspace's arrivals, at most two alive (v52).
- **The lab's second galaxy:** a scenario's `second` makes a two-galaxy universe; `cross` replays
  the playtest's crossing and `cross-out` a ride out of the cone.
- **An honest ride (v53):** steering that keeps heavy pairs together and brings a crossing to rest
  about 135 from its point (was 1,100); a charge estimate that counts the rims, the flip and the
  corrections; a ride refused when its partner would fade first.
- **Truer words (v53):** how far off the nearest rim sounding is; no orbit for a sighting weighed
  below zero; a weighing names its own ships' share of the sway and says when its sign isn't sure.
- **The autosave on opening:** the game picks up its autosave when the page opens; a second tab
  offers to watch the first or plays a separate world that isn't autosaved.
- **Agents:** `save`, `load`, `slots` and `newGame`; an accepted crossing ride's result carries its
  plan.
- **Small:** a click picks whichever ship or sighting is nearest (far out, ships always won); a watch
  tab with nothing to watch says so; a rim sounding heading out shows no stopping point yet.
- 848 tests.

## 2026-12-07: step 11's small pieces

Rules v54. Commit: c3a2b80 (with step 11's design round and outline). Plan: [done/GAME_01_SMALL_PIECES_PLAN.md](done/GAME_01_SMALL_PIECES_PLAN.md).
Before them, step 11's design round (brainstorm › *Building and the economy, step 11*, points 1 to
27) and its outline ([GAME_01_STEP_11_PLAN.md](done/GAME_01_STEP_11_PLAN.md)).

- **A system takes one place (v54):** the spawner counts places, a sighting no one holds in orbit
  with whatever it holds, in both layers. In worlds left alone, arrivals went from 33 to 36 an hour,
  and at most 8 or 9 sightings are alive where there were 5.
- **Seeds:** each new game gets a fresh seed that the server picks and never sends. A custom seed
  typed in the World window (or `newGame(seed)`) gives the same world every time, shown and kept
  through saves. A new game sends the welcome again, since galaxy 02's place comes from the seed.
- **Ships still on their way to dock say so when a ride is ordered,** in the order's note and the
  chronicle (the operator's change from a line at setting off).
- 859 tests.

## 2026-12-07: step 11a, energy, the currency

Rules v55. Commit: 3a1f2b1. Plan: [done/GAME_01_ENERGY_PLAN.md](done/GAME_01_ENERGY_PLAN.md).

- **The store:** a Mothership keeps energy in three forms, spin, rhythm and heat
  (`src/sim/economy.ts`), up to 1,000,000 / 1,000,000 / 3,000,000; a new game starts with 400,000 /
  400,000 / 500,000, and its reactor makes 50 heat a second. Stored energy weighs E/c².
- **Charges from the store:** the Anchor's and the Tender's refill only while docked, from rhythm;
  the Mothership's ride charge from spin while it isn't riding. Worlds without an economy refill on
  their own, as before.
- **Converting** (a new command, `convert`): at once, at a loss (spin ↔ rhythm 90%, either → heat
  whole, heat → either 40%).
- **Research points:** a confirmation earns them once (100 for the first of a kind, 20 after, 10 for
  each dimension past three), with a chronicle line.
- **Seen alike:** the Economy panel (energy, convert, research), `getView()` (`stores`,
  `research`), the agent help; the lab's *Stores* section and `window.__lab.edit`.
- 874 tests.

## 2026-12-07: step 11b, the miner and the Tender's overhaul

Rules v56. Commit: 0f98c7a. Plan: [done/GAME_01_MINER_PLAN.md](done/GAME_01_MINER_PLAN.md).

- **The miner** (a new unit, in the starting fleet): drains a confirmed sighting's motion by tides
  into its store (`src/sim/mining.ts`), spin from shapes and clouds, rhythm from tori and the loop,
  heat from chaos. It works up close, circling the sighting so its pull doesn't tow it away. The
  sighting slows and weighs ΔE/c² less (tidal heat in reverse), the change noted, the books kept.
- **The Tender's overhaul:** it carries a store; `transfer` takes a miner's store, unloads into a
  Mothership, or tops up an Anchor's or a Tender's charge; out in the field it refills its own charge
  from the rhythm it carries. Docked, miners and Tenders unload.
- **11a re-tuned:** spin and rhythm in hundreds and thousands, heat in millions (Part 0's
  measurements); conversions take time.
- **Seen alike:** the miner's model, icon, card and Ships page, the Tender's *Transfer* (its card, or
  the C key, rebindable), the Economy panel's conversion and carried lines, `getView()` and the agent
  help; the lab's `mining` scenario.
- 887 tests.

## 2026-12-07: step 11c, Part 1, the framework for kinds of ships and structures

No rules bump (nothing changed in play). Commit: dc14ab5. Plan:
[done/GAME_01_FRAMEWORK_PLAN.md](done/GAME_01_FRAMEWORK_PLAN.md).

- **One definition a kind:** `KINDS` in `src/sim/kinds.ts` (name, role, unit or structure, stats, the
  orders it takes, home, charge, carry, buildable, with `takes` and `buildCost`), and each kind's own
  file in `src/client/kinds/` (its Ships page, agent-help line, hull, map icon, right-click order,
  and card controls). The tables, switches and kind checks spread over the sim, HUD, input and
  renderer read them instead; `UNIT_STATS`, `ENERGY.charge` and `ENERGY.carry` moved in.
- **Structures, a category:** flown one way, then in place (`placed`) with their engines off for
  good, coasting under gravity, taking only their own orders. No kind is one yet.
- **Fixed in passing:** the agent help's ship table lacked the Miner and the Mothership; the lab
  couldn't add a Miner by hand.
- 895 tests.

## 2026-12-07: step 11c, Part 2, the yard

Rules v57. Commit: 7080fa0. Plan: [done/GAME_01_YARD_PLAN.md](done/GAME_01_YARD_PLAN.md).

- **The yard** (a world rule in `CLAUDE.md`: energy becomes weight by E = mc²; `src/sim/yard.ts`):
  `build` turns heat into a ship, its weight × c², at 5,000 heat a second and at least 30 s. The
  Mothership weighs the same throughout, and the ship comes out docked with its charge full, named by
  its kind's tag (`wf-2`). One job at a time, and no ride while building.
- **Ballast:** `ballast` builds dead weight into the hold from heat, or clears it back to heat;
  `cancelBuild` stops the yard.
- **Limits:** the hold's maximum (3,000, chosen after Part 0's measurements) refuses ballast and docking
  past it. The fleet limit (16) counts every galaxy. Both are on the player's record, for research to
  raise.
- **Seen alike:** the Economy panel's *Yard* section, the Mothership's card and Ships page, the agent
  help, and `getView()` (which now passes on `converting` and `placed` too).
- 908 tests.

## 2026-12-07: step 11c, Part 3, research and the first structure

Rules v58. Commit: 629ddf3. Plan: [done/GAME_01_RESEARCH_PLAN.md](done/GAME_01_RESEARCH_PLAN.md).

- **The Research Station** (`research_station`), the first structure: built by the yard, undocked and
  flown once to its place, then in place with its engines off for good. It has a 4,000-rhythm charge.
- **Research** (`src/sim/research.ts`): `research` turns points (paid at the start), rhythm from the
  station's charge, and time into an upgrade's next level; `cancelResearch` gives the points back. The
  first upgrades: the fleet limit (20, 24, 28) and the Mothership's maximum (3,400, 3,800). An upgrade
  can wait on a kind confirmed first (pillar 5).
- **A Tender's load:** `transfer` with `load` takes energy from the Mothership's store.
- **Seen alike:** the Economy panel's Research section (upgrades, the station's job) and its Load row;
  the station's model, icon, card and Ships page; the agent help, `getView().upgrades`; the lab's
  `research` scenario.
- 918 tests.

## 2026-12-07: step 11c, Part 4, the listening buoy (11c complete)

Rules v59. Commit: b1e5c63. Plan: [done/GAME_01_BUOY_PLAN.md](done/GAME_01_BUOY_PLAN.md).

- **The listening buoy** (`listening_buoy`), the second structure: built by the yard for 20,000 heat,
  posted once, then listening forever with its engines off. It hears arrivals within 475 by bearing,
  as the Witness Frame does, resolves nothing and slows no clock. A kind with no detection range now
  resolves nothing.
- **Seen alike:** its model, icon, card ("In place · listening") and Ships page; the agent help; the
  lab's `buoy` scenario.
- **Fixed in passing:** the Lens's first-signal line names the ship that heard; a hidden panel section
  hides (the Economy panel showed its sections with no economy).
- 925 tests.

## 2026-12-09: step 11d, the playtest session

Rules v59 (unchanged). Commits: ee36fd8 (before play); 7157c22 (the session's records and a wording
fix, with step 11e). Plan: [done/GAME_01_11D_SESSION_PLAN.md](done/GAME_01_11D_SESSION_PLAN.md).

- **Phase A** (Claude through the agent API, a fresh world, the operator watching): every milestone by
  23 game minutes (the first confirmation at 8.6, the station posted at 16.0, the first upgrade at
  21.6, a buoy posted at 23.0).
- **Phase C** (headless, in its own session):
  [done/GAME_01_11D_MEASUREMENTS.md](done/GAME_01_11D_MEASUREMENTS.md). Converting heat outdid mining
  every light family; about 30 arrivals an hour; only the Anchor's clock hold runs a charge out; the
  rim's escape speed is 40 u/s (31.8 at a thin place).
- **Agreed** (the brainstorm's *Step 11d session*): 22 points; the order of the parts (11e fixes, 11f
  the economy retuned, 11g vision, 11h upgrades, then step 11's close and its playtest); and that
  playtest's tests. Phase B, the lab run, moved into it.
- **A new rule in `CLAUDE.md`:** *Refuse the impossible, warn the uncertain.*
- **Fixed:** a ship's top speed worded truly (the Ships page, the agent help, the README and the kind's
  definition): a follower passes it on its own engines.
- **Before play** (ee36fd8): agents find `window.geometrica` from the page alone (a note for screen
  readers and a console line); a watch tab refuses saves, loads and new worlds; the Mine button's
  colours; the lab's scenario endpoint refuses other sites.
- 927 tests.

## 2026-12-09: step 11e, the fixes

Rules v60 to v62. Commit: 7157c22 (with 11d's records). Plan: [done/GAME_01_11E_FIXES_PLAN.md](done/GAME_01_11E_FIXES_PLAN.md).

- **The listening buoy hears to 1,000** (v60), and the starting scouts are Parallax Scout 1 and 2.
- **The Miner keeps clear of a heavy flow** (v61): a quarter of its thrust to spare, a circle that speeds
  up gently, and, stopping, it backs out clear of the pull and lets go behind the sighting as it goes.
  Before, it fell inside every heavy flow while it worked. The lab's `mining-heavy` scenario.
- **Refuse the impossible, warn the uncertain** (v62): 7 refusals over amounts became warnings; a
  ride's push and an orbit refuse only past what the engines can do, warning in the margin; new
  warnings for a tow that may run the Anchor dry (`TOW_COST`, measured), a local ride's charge,
  research past the station's charge and a transfer larger than the room. A `warning` chronicle event
  gives the reply's note in the same words.
- **Seen alike:** the Miner's status while it backs out, its Ships page; the agent help; the README;
  `docs/PROTOCOL.md`; the Economy panel's build note.
- **Fixed in passing:** with an economy, the Anchor's charge refills docked (it said "while not
  holding").
- 941 tests.

## 2026-12-09: step 11f, the economy retuned

Rules v63 to v65. Commit: 1e1e4d5. Plan: [done/GAME_01_11F_ECONOMY_PLAN.md](done/GAME_01_11F_ECONOMY_PLAN.md);
its numbers: [done/GAME_01_11F_MEASUREMENTS.md](done/GAME_01_11F_MEASUREMENTS.md).

- **Energy weighs, and slows whatever holds it** (v63): a store and a charge weigh E/c², and every ship's
  engines move what it carries, not only the Mothership's; `getView()` gives `engines` and the cards say
  so. The Tender is built for its load (hull 30, half its push full), takes its place on a working Miner's
  far side from the sighting, and moves off out of the sighting's path once it has the load. The Miner
  works where its engines, slowed by a full store, hold with a quarter to spare; the tide's coupling went
  from 439 to 1,200, so a chaotic flow fills it in a median 4 minutes. A built ship's charge is paid from
  the store. The lab's `tender-heavy` scenario.
- **Spin and rhythm earned by mining** (v64): every spin and rhythm amount a tenth (a mined shape buys
  1.8 Mothership charges, not a sixth of one); heat keeps 0.5% converted, at 100 a second; research rises
  by a flat step (100, 200 and 300 points and rhythm; 1, 2 and 3 minutes).
- **Lifetimes** (v65): 600 s, six places: about 28 arrivals an hour, 5.8 alive at once.
- **Measured:** 11d's Phase C again, and the Miner's income hour (a median 8,200 spin and rhythm from
  light sightings, against the converter's 1,800). A chaotic flow now gives about 0.8 million heat over its
  life.
- 950 tests.

## 2026-12-09: step 11g, vision

No rules bump (v65). Commit: 09189d7. Plan: [done/GAME_01_11G_VISION_PLAN.md](done/GAME_01_11G_VISION_PLAN.md).

- **Coverage drawn:** each ship's and structure's resolving reach (violet) and, for the Witness Frame and
  the listening buoys (the wards), its hearing reach (amber), as faint spheres, for the selected or for
  everything.
- **The path ahead for anything drifting:** structures in place too, for the selected or for everything
  at once; ships' weights in it count their loads.
- **Settings › View:** every visual aid switchable (coverage, the path ahead, the grids, order lines,
  tethers and beams, slot lines, trails, bearings, soundings, clock rings, names); two actions to cycle the
  choices, unbound until the player binds them.
- **Fixed:** a key press with no key code no longer binds nothing while saying it did.
- 959 tests.

## 2026-12-09: step 11h, upgrades

Rules v66. Commit: c2c59a1. Plan: [done/GAME_01_11H_UPGRADES_PLAN.md](done/GAME_01_11H_UPGRADES_PLAN.md); its
numbers: [done/GAME_01_11H_MEASUREMENTS.md](done/GAME_01_11H_MEASUREMENTS.md).

- **Three upgrades to research,** two levels each at the flat step: the Miner's store (300,000, 400,000) and
  the Tender's (450,000, 600,000), each with engines to match so a full ship keeps its push (a Miner works
  where it did; empty, both are quicker); the Anchor's charge (120, 180 rhythm), its holds and tows spending
  the standard charge's amounts, so they last two and three times as long. At 180 an Anchor tows the
  heaviest flow 1,000 units.
- **A Tender moves off straight out from a sighting** after a transfer beside it (measured: dragged in none
  of 36 cases, against 9 moving off square to its path).
- **Seen alike:** `UnitView.carry`; the Miner's and the Tender's cards; the Ships pages; the agent help; the
  README; `docs/PROTOCOL.md`.
- **Fixed:** a research level finished said the Mothership's maximum's words for every upgrade but the
  fleet limit.
- 967 tests.

## 2026-12-10: step 11, building and the economy (closed)

Rules v54 to v66. Commits: c3a2b80 (the small pieces), 3a1f2b1 (11a), 0f98c7a (11b), dc14ab5, 7080fa0,
629ddf3 and b1e5c63 (11c's four parts), ee36fd8 (before 11d's play), 7157c22 (11d's records and 11e),
1e1e4d5 (11f), 09189d7 (11g), c2c59a1 (11h). Outline: [done/GAME_01_STEP_11_PLAN.md](done/GAME_01_STEP_11_PLAN.md).

- **The loop it built:** confirm a sighting for research points and the right to mine it; a Miner drains
  its motion by tides into spin, rhythm or heat; a Tender carries the energy home; the Mothership's store
  pays for charges, and its yard turns heat into ships and structures (E = mc²); a Research Station turns
  points and rhythm into upgrades that extend reach.
- **The economy after its retune:** energy weighs and slows whatever holds it; spin and rhythm come mainly
  from mining; heat is the bulk resource; research rises by a flat step; lives of 600 s, six places.
- **The kinds it added:** the Miner, the Research Station and the listening buoy (the wards), each from
  one definition (the framework of kinds).
- **How orders answer:** they refuse only the impossible, and warn of the uncertain in their reply and
  the chronicle.
- **What the player sees:** coverage and the path ahead, off, for the selected or for everything; every
  visual aid a switch in Settings › View.
- **Upgrades:** the fleet limit, the Mothership's maximum, the Miner's and the Tender's stores (with
  engines to match) and the Anchor's charge.
- 967 tests. Each part's own entry is above.

## 2026-12-10: step 11's playtest

Rules v66 (unchanged). Commit: 9d05f32 (the record). Plan:
[done/GAME_01_STEP11_PLAYTEST_PLAN.md](done/GAME_01_STEP11_PLAYTEST_PLAN.md).

- **Played** by Claude through `window.geometrica`, the operator watching: 34 game minutes of honest play
  on a fresh world, then the lab's `game` scenario with grants. The milestones came about twice as fast as
  11d's (the first confirmation at 3.4 minutes, the first upgrade at 10.2).
- **Fourteen findings.** The chief ones: structures carried off with no word and no way back; rides that
  stop short, or with a light partner fling the Mothership past the map's edge; ships trapped coming out of
  a heavy Mothership.
- **Answered by the operator** the same day (the brainstorm's *Step 11 playtest (2026-12-10)* ›
  *Answered*): the Anchor's tow takes structures; the ride checks its stop as it slows; ships launch clear
  of the Mothership; truer words for ballast, the fleet limit and the tow; order queues with Shift, the
  height move to Ctrl. The fixes: [GAME_01_STEP11_FIXES_PLAN.md](done/GAME_01_STEP11_FIXES_PLAN.md).
- **A working rule:** Claude's test tab works behind the operator's tab, who watches from a `?watch` tab;
  it comes to the front only to measure the frame rate (behind, it draws at about 21 frames a second
  against 60, and runs as in front otherwise).

## 2026-12-10: step 11's playtest fixes

Rules v67 to v69. Commit: e8b1f4d (the records and all five fixes). Plan:
[done/GAME_01_STEP11_FIXES_PLAN.md](done/GAME_01_STEP11_FIXES_PLAN.md).

- **The Anchor tows structures** (`structureId`): one adrift is brought back and held, or put in orbit
  round a weighed sighting; from no nearer than beside a sighting of 24.
- **The ride checks its stop as it slows** (v67): it flips with braking in hand and eases the gap to land
  on the point; the release counts the partner's push; the flip goes as fast as its engines hold; a light
  partner is held farther out; a crossing reaches the far rim still moving. Refused when the pair could
  never be brought to rest; warned of a heavy push, a pair held below its speed, a large sideways throw,
  and a move during a ride. Its last words say how far from the point it came to rest. The ride sweep
  (`npm run sweep -- ride`): 36 of 36. The path ahead of a ship with no orders says how far it brakes.
- **Ships launch clear of the Mothership** (v68): straight out until its pull takes a quarter of their
  engines, their order waiting.
- **Truer words** (v69): clearing the ballast shown, with the heat lost; the fleet limit names its
  research; the tow's estimate counts its target's motion.
- **Order queues:** `queue` on every order that gives a ship something to do; Shift queues in the HUD and
  Ctrl previews a move with height; the card says what comes next and the map draws the legs; Firefox's
  Shift + right-click is noted where the keys are.
- **Checked:** finding 12 is the Mothership's own weight; drawing everything costs no frames.
- 991 tests.

## 2026-12-16: step 12, the UI overhaul

Rules v70 and v71. Commits: b775793 (the design round and plan), bab6d45 (Part 1), 6094ee8 (Part 3),
fef8854 (Part 2a), c5e135a (Part 2b), cc6c6ff (Part 4), a5e7a8e (Part 5), a5ee195 (Part 6); Part 7 and
the close not yet committed. Plan: [done/GAME_01_STEP12_UI_PLAN.md](done/GAME_01_STEP12_UI_PLAN.md).

- **`world.ts` split** into its parts (`src/sim/orders/`, `src/sim/world/`), 5,048 lines to 746, with no
  rules change.
- **Rules:** a structure senses only once placed; a ship's order queue holds `QUEUE_LIMIT` (v70). The
  yard and each Research Station keep a queue of jobs, `JOB_LIMIT` with the one at work, each paid when
  it starts (v71).
- **The frame:** along the bottom, the minimap, the selection panel and the command card; the chronicle,
  the Fleet roster and Lens down the left. The command card lists each kind's orders with their keys. The
  selection panel shows one ship (portrait, bars, stats, queue, upgrade badges), several (tiles, Tab picks
  the card's kind), or a sighting, which replaces the Anomaly panel. Control groups and Idle sit above it.
- **The Economy panel dissolved:** the store, points and fleet in the top bar; the Mothership's store,
  converter, hold and docked ships in its panel; the upgrades window from the Research Station's card.
  The Miner's and Tender's store upgrades are named Storage capacity at the root.
- **The minimap** turns with the camera: ships, sightings tinted by their clock, bearings, rim soundings,
  the camera's view and an arrow toward the other galaxy, with a stalk for height. A click or drag looks
  there; a right-click sends the selected ships.
- **Lens** has a portrait, an iris that turns while it speaks.
- 1,007 tests.
