# The force lab

A sandbox for building Geometrica's physics, on the dev server only. It shows the **hidden truth**
(what each body weighs, the pull on it, its clock), so it is a tool for making the game, never a
part of playing it. A built game contains none of it.

## Opening it

1. Run the dev server (`npm run dev`, or the "game-01" preview).
2. Open `http://localhost:5173/?lab` (any dev address works with `?lab` added).
3. The **Force lab**, **Selected** and **Bodies** panels appear, and the lab loads the `sandbox` scenario.

Nothing in the lab is saved to the browser: not the autosave, not the dev resume, not control
groups. Your own world (without `?lab`) is untouched.

## Three panels

The lab has three panels, each moved, resized and folded like any other, and remembered where you
put them:

- **Force lab:** the whole world. The scenario, time, the laws, adding bodies, and what is drawn.
- **Selected:** the ship or anomaly you have selected. Its hidden truth, and the changes you can
  make to it alone.
- **Bodies:** every body in the world, one row each.

Hover any control, the words beside a checkbox or a row's name for a tip on what it does (the
delay is under Settings › Interface). Clicking a checkbox's words ticks it. The panels are in
sections: click a gold section name to fold or open it. A folded section shows a one-line summary,
and each panel remembers what you fold, with its place (Reset layout under Panels puts both back).

## The Force lab panel

At the top, the status: whether the computer keeps up, the tick, the bodies and the laws, and the
fields of pull shown. Then:

- **Guided tour / Frame all / Selected / Bodies.** The tour walks through the scenarios below,
  one stop at a time, with a caption saying what to watch. **Frame all** points the camera at
  everything. **Selected** and **Bodies** show or hide those panels.
- **Scenario:**
  - Pick one and **Load**. Its note shows underneath.
  - **Save as** saves the world as it stands now to `lab/scenarios/<name>.json`: where everything
    is and how it moves, the laws you set, the tick, the world's seed, and each sighting's place in
    its own motion and what is left of its clock, so loading it picks up exactly where it was.
    Ships keep their place and motion, not their orders or charges. Names are lowercase letters,
    digits and dashes.
  - **Undo** goes back to the world as it stood before the last edit or Load, up to 20 steps; it
    rebuilds that world, so ships' orders and charges and the readings made since aren't kept, and
    the camera stays where it is. **Clear** takes every anomaly and ship out of the running world
    (and can be undone). The law sliders act live and are not edits, so Undo leaves them as they
    are.
- **Time:** step one tick (0.1 s) or one second. Pause and the speeds are in the top bar, where
  the lab adds its own **16× and 32×**, for long orbits and slow pile-ups (the game stops at 4×);
  `[` and `]` step through them too. Ticks stay 0.1 s, so a run's outcome doesn't depend on its
  speed. If the computer can't keep up, the status's first line says how fast it really runs.
- **Laws, live** (folded at first; each changes only when you move its own slider, and edits and
  Save as keep the laws exactly as they are otherwise):
  - **G:** gravity's strength.
  - **Mass scale:** how much an anomaly's motion energy weighs. Its mass is mass scale × size³ ×
    the energy of its own motion, averaged over its first ten minutes (`src/sim/weight.ts`), so it
    holds steady.
  - **Light speed:** the game's is 100 units a second. Nothing with weight reaches it (a push adds
    momentum, and speed only nears it), clocks slow deep in a well and when moving fast, and
    spinning shapes drag moving things sideways (frame-dragging). Tick **no light-speed effects**
    for Newton's motion (c = ∞). There is no light delay yet, so this is partial physics:
    special relativity's motion in Newton's gravity, not general relativity.
    Nothing can be pushed or placed moving at or above light speed. Switching light speed on, or
    lowering it, past something already faster slows it to 0.99 of light speed, and the lab says
    so. `sandbox` (where the lab opens), `empty` and `scatter` run at the game's 100.
  - **Edge:** where the galaxy's rim begins, from the centre (200 to 20,000). Moving it is an edit,
    applied when you let go, so Undo takes it back. Bodies already past a new edge stay: they leave
    only once they have come back inside and gone out again.
  - **Escape speed**, **Rim thickness** and **Thin places** (build order step 10a): the rim's shape
    (edit `rim`), the game's 40 u/s, 10 units and on. Save as writes them only when they differ
    from the game's. See *The rim* below.
  - **Nullspace** and **Push between layers** (build order step 9): whether the two layers act on
    each other, and how. The push runs from −1 (the default: a push as strong as the pull within a
    layer) through 0 (nothing) to +1 (a pull, as within a layer). Unticking the box sets the push
    to 0 and pauses Nullspace's spawner; every body stays, and the slider keeps its value, so you
    can tick it again and compare. See *Nullspace and negative weight* below.
- **The `buoy` scenario** (build order step 11c, Part 4): sightings found as the game finds them, a
  listening buoy in place far out from the Witness Frame, and a 24-cell coasting in past the buoy. The
  buoy hears it by bearing about 20 seconds in, 1,000 from its surface; nothing is resolved until a ship
  goes and looks.
- **The `research` scenario** (build order step 11c, Part 3): a Research Station already in place 400
  out from the Mothership, a Tender, the economy on and 1,000 research points. Research an upgrade from
  the station's All upgrades window (on its command card), then load the Tender and send it to top the station's charge up.
- **The `mining` scenario** (build order step 11b): a 24-cell, confirmed by its own script about 26 s
  in, with the economy on, a miner, a Tender, an Anchor and the Mothership (1,200 out). Mine it, watch
  its turning slow and the miner's store fill, then send the Tender to fetch from the miner, unload
  into the Mothership, or top up the Anchor.
- **The `mining-heavy` scenario** (build order step 11e): a chaotic flow of about 10,900 coasting slowly,
  confirmed by its own script about a minute in, with a miner, a Tender and the Mothership. Mine it: the
  miner keeps its station with a quarter of its thrust, as a full store leaves it, to spare as its
  circle speeds up. Stop it, or let its store fill: it backs out clear of the pull and lets go behind the
  flow as it goes.
- **The `tender-heavy` scenario** (build order step 11f): the heaviest chaotic flow (about 18,100), a
  miner already holding 150,000 heat and a Tender carrying 100,000, under the sector's laws. Its script
  confirms the flow, sets the miner mining and sends the Tender to take its store: the Tender takes its
  place on the miner's far side from the flow, fills to 300,000 (half its push left) while the miner
  keeps drawing, then moves off straight out from the flow.
- **Stores** (build order step 11a; folded at first): the Mothership's store (**Spin**, **Rhythm**,
  **Heat**) and the research points. **Set store** sets the first Mothership's store, within its
  limits, and turns the economy on for the world: its charges are then drawn from the store, as in
  a new game (all but the Mothership's own only while docked). **Game's start** fills in a new
  game's store. Undo and Save as keep both. The `game` scenario has the game's economy, so it stays
  the same world as a new game. Also `__lab.edit({kind: 'stores', unitId, stores})` and
  `{kind: 'research', points}`.
- **Add:**
  - **Place…:** any object the sector draws (at the middle of its ranges), any rule family (see *Rule families*), or any ship (every kind, the Miner too: the list comes from the kinds' own definitions, build order step 11c). Aim where it goes as you aim a 3D move (M): the
    disc follows the cursor at the height the camera looks at. For height, hold Shift and move the
    mouse (no button), or turn the wheel, which raises or lowers the spot in place. Z matches the
    selected anomaly's height. A left click drops it at rest (a left press and drag aims as you
    drag and drops it where you let go), a right drag turns the camera, and a right click or Esc
    cancels. The new body is selected. **placed in** picks the layer a placed sighting goes into
    (Realspace or Nullspace) and whether its weight is negative; ships are always in Realspace.
  - **Scatter** (folded at first) adds random objects from the sector's recipe through the whole ball of the
    sector (not just a flat disc): how many, a weight range against each one's standard
    size (spread evenly on a log scale), a seed, and whether they drift slowly (0.5–1 u/s, as
    sightings arrive in the game) or start at rest. They keep clear of the ships, of what is there
    and of each other. The same seed always gives the same scatter, and asking for more keeps the
    first ones. **Clear** first to start empty; **Save as** keeps a scatter you like as a scenario
    (and a test).
  - **Spawning** (folded at first; `src/client/lab/spawn.ts`, settings in `src/sim/labSpawn.ts`):
    - **sightings come and go** (off at first): the spawner in the running world, by the game's
      values unless the lab's own are applied. The game's: 3 to 5 of its own sightings alive, a
      new one about every 2 minutes, each fading after about 8 (a heavy one up to 1.7 times that),
      drifting in at 0.5–1 u/s, at least 500 from ships and 420 from other sightings (with no
      ships, anywhere in the sector's ball), and 25% of them weighing below zero for now (4% before
      the step 10 playtest), at most two alive.
      Hand-placed sightings don't count toward the 3–5, and they last. Switching it on tops up to
      the starting few at once, with staggered clocks; off, no new ones come and those there fade
      on their own clocks. The same scenario brings the same sightings in the same order.
    - **Its settings, by group** (each folds): **How many and how often** (alive at the start,
      fewest, most, the gap and its spread, a spawn seed); **Where and how fast** (the spawn
      zone, clear of ships, apart, the arrival speed range, below light speed); **How long they
      last** (the lifetime and its spread, the weight's share, the fading warning, and the clock
      factors: each watching ship, the Anchor's hold, the slowest clock, for every sighting in the
      world). The weight's share stretches each life by (|weight| ÷ 100) to its power: the game's
      0.1 makes a heavy flow last 1.3 to 1.7 times a light shape; settings saved before it read 0.
      **fed by what it holds** (the refill, rules v43): on, each companion in a true orbit
      multiplies a clock's drain by **×** (0.5), and with **back up with** (3) or more it runs back
      up, **in (s)** (180) from empty to full; settings saved before it have it off. A lab world
      without settings of its own feeds as the game does. Since step 11 (rules v54) **fewest** and
      **most** count places: a sighting and all it holds in a true orbit take one, in either layer.
      **What appears** (each entry on or off, its weight and size, and under **Numbers…** its
      numbers as a value or a range on its family's grid, a triad flow's by its reaches, and its
      own check; size variation; the opening; **Add entry** for any rule family, and **Remove**
      for an added one); **The check at spawn** (on or off); **Nullspace** (below); **Negative
      weight** (build order step 10a: on or off, the share of Realspace's arrivals that weigh below
      zero, and the most alive; the game's 0.25 and 2; settings saved before it have none). Each
      negative arrival is drawn from a stream of its own, so the same objects come in the same
      order and places with it on or off; never in Nullspace.
    - **Nullspace** (build order step 9): Nullspace's own spawner, off at first. It draws the same
      objects from the same entries, with the lifetimes, arrival speeds and spacing above, but
      keeps its own fewest and most alive, its own gap and its own spawn zone (the ball Nullspace's
      sphere shows), with **Draw at random** for those four. Switched on, it tops up to its fewest
      at once. Its sightings are named `null-…`, so a hidden arrival never renames a visible one.
      It runs while spawning is on and the layers act on each other: unticking Laws › Nullspace
      pauses it. Each spawner counts only its own layer's sightings and keeps clear only of them
      (and of ships), so Realspace's arrivals are the same objects in the same order with
      Nullspace on or off. Nullspace's sightings push Realspace's about, though, which can change
      where and when later ones fit.
    - **Apply** sends the settings as one edit (Undo takes it back); with spawning on they take over
      at once, from a fresh source. **Game's values** puts the game's back at once. Until then the
      note says "changes not applied". **Draw at random**, in each group, draws its settings within
      their limits from the lab's seed and a count. Settings that can't run are refused, saying why
      (fewest above most, no entry on, arrivals at light speed, a number off its family's limits).
    - Save as keeps the settings, the spawned sightings' clocks, how far each spawner had got and
      when its next sighting is due, so a saved world carries on as it was: no fresh few, the next
      arrivals when they were due, and never a sighting repeated. Undo does the same, exactly (Save
      as keeps places and speeds to 6 decimals).
- **View** (it changes only what is drawn, never the world):
  - **Layers** (build order step 9): **Realspace (as the game shows it)**, with no Nullspace
    sightings and no lab marks; **Nullspace** alone; or **both** (the default). Nullspace sightings
    are drawn as pale green ghosts, negative weights tinted pink, and while Nullspace is in view a
    faint sphere of rings shows its spawn zone. The Bodies panel and the truth always have every
    body; the logbook in the HUD lists only what is drawn.
  - **Totals** (folded at first): the sightings' momentum and energy (their motion, the pulls
    between them, the heat in their own motion, their height on the rim, and what sightings that
    left the galaxy carried off) for Realspace, for Nullspace
    and together, each with how far it has drifted since the last load, edit, change of laws, or a
    sighting arriving or fading, set against how much changes hands. While the layers act on each
    other, each layer alone drifts by a lot (the push hands momentum and energy across, equal and
    opposite); the **together** line is the one that stays put. Ships are left out: they fly by
    thrust, which keeps neither.
  - **field of pull:** about 160 arrows spread evenly on a ball round the selected body, and
    round any body ticked in the Bodies panel's **Field** column (or in Selected), at **distance ×**
    its radius (at least 30 units). Each is the real pull at that point of everything but the body
    itself; longer and redder is stronger, scaled to the strongest round that body, which the
    status gives. Gravity has no down: the arrows point at each mass from every side. A greater
    distance measures the pull farther out, so the arrows can change, but it only draws: the world
    is untouched. It is not a body's sphere of influence (see *What a body orbits*).
    - **own pull** adds the body's own (then the arrows mostly point straight in);
    - **tides** takes away what the rest pull at the body's centre, leaving the tide: a stretch
      along the line to a heavy neighbour and a squeeze across it;
    - **every body** puts a field round every body (80 arrows each when there are more than
      four);
    - **same scale:** with several fields, one scale for all, so arrow lengths compare from
      field to field; otherwise each is scaled to its own strongest arrow.
  - **free-fall paths:** where every body would coast in the next 60 s with engines off.
  - **Hidden truth** (off at first): each sighting's panel shows, at its top, what it truly is
    (its label, equation and numbers, its dimension and weight), the readings perfect instruments
    would record now (a deep scan, the clearest of 96 views watched a full 50 s, a full probe,
    graded by the game's own bars) and what the rules make of them. **Open plate** draws the plate
    from those perfect readings, stamped "LAB · HIDDEN TRUTH — NOT A DISCOVERY" (on downloads too).
    The earned evidence rows stay as earned; untick to take it all away. It is worked out on a copy
    of the sighting with random draws of its own, so the world runs exactly as it would have. In
    the view, every sighting is drawn as a live hologram of its shadow from that clearest view, in
    lab orange, never the colour of an earned shadow (a captured shadow keeps its own colour). The
    truths are worked out two at a time, four times a second (each takes about 50 ms), so with many
    sightings the holograms appear over a few seconds; new arrivals get theirs the same way. The
    agent API never reports a lab-truth hologram as a shadow.

## The Selected panel

The ship or anomaly you have selected (click it in the view, or its row in Bodies): its name and
kind, and **Focus** to bring the camera to it. With several ships selected it shows the first and
says how many ("1 of 3"); **Remove** takes them all.

- **Kind** (anomalies): any object the sector draws ("tesseract · sector", at the middle of its
  ranges) or any rule family (at its default numbers), then **Change**. It makes the sighting that
  object, keeping its place, velocity, name and size, so you can run different kinds in exactly
  the same setup; its weight follows the new kind's motion (weight = mass scale × size³ × the
  long-run energy of its motion), and its dimension changes with it. What was learned about it is cleared
  (below).
- **Rule:** one control for each of its family's numbers, a chooser for whole numbers (mirrors'
  angles show as π/m and degrees), a slider for the rest, and a tick per mirror for which mirrors
  the starting point sits off. Each applies when you let go and is one Undo step; numbers the
  family can't use are refused with the reason. **Rates** (spins, winding rates, coupling, drive,
  a loop's period) carry on from where the body is in its motion; Undo and Save as replay every
  change exactly where it happened. Any other number builds it afresh. A triad flow and a
  shrinking-map cloud have **Draw another**, which draws a new one with as many parts or dimensions,
  as the sector draws them. Rates in radians a second
  show one turn's time beside them. When the body is one of the sector's objects, the shaded band
  under a slider is the range the sector draws for it. The line below says what the rule makes with
  these numbers. With Show hidden truth on, the selection panel shows what perfect instruments read
  from it, and what the game's rules make of that: the way to see what a rule creates.
- **Truth:**
  - its mass (and, for an anomaly, against its standard size: the recipe's, or its family's) and radius;
  - its speed and the pull on it;
  - an anomaly's steps last tick (more than 1 in a close pass);
  - its orbit about what it orbits (see *What a body orbits* below), as if only those two existed
    (Kepler's two-body answer, so an estimate): held or escaping, how long one turn takes, its
    closest and farthest distance (centre to centre), and how far its plane is tilted from flat.
    It says when the path would pass inside the other body, where Kepler no longer applies, and,
    when another body pulls on it harder, "in P's sphere of influence (S pulls harder)";
  - its engine strain (ships);
  - its clock rate and spin (when light speed is on);
  - its field of pull's strongest arrow, when it has one.
- **Place and velocity:**
  - **position** and **velocity** as numbers (x, y, z), applied on Enter or when you leave the
    box; a box you are typing in is never overwritten. A ship has only its position (its engines
    hold it there).
  - **Push… / Stop** (anomalies): **Push** aims a direction as Place aims and sets it moving that way at the
    speed beside (units a second); **Stop** brings it to rest. Both only set how it starts: from
    then on gravity alone moves it, as in the game, where sightings have no engines.
  - **Orbit flat / upright:** a circular orbit about what it orbits, named beside the buttons
    (see *What a body orbits* below): a circle relative to that body, from both their masses. An
    orbit's plane always holds the line between the two, so the
    buttons choose which way across that line it sets off: **flat** sideways along the ground, the
    most level orbit through the line (level when the two are at the same height, tilted when one
    is higher); **upright** upward, the vertical orbit through the two. The camera plays no part.
    From straight above or below only upright works. The circle is worked out the moment the edit
    reaches the world, not from the panel's numbers (a moment old), so it is exact while the world
    runs, at any speed, even about a body that is itself moving.
- **Size** (anomalies):
  - **Size** sets its hidden size, from weight ×0.1 to ×10 against its standard size (the sector
    recipe's for one of its objects, else its family's). The game's rule is weight = mass scale ×
    size³ × the long-run energy of its own motion, so the weight follows the size (and its apparent size
    follows too, as the game keeps the two together): a heavier object is a wider ball. Beside it,
    its size (and against its standard size) and what that makes it weigh. While you drag it shows
    what it will be; it applies when you let go, and can be undone. Faster motion weighs more too
    (a 4D shape's two spin rates doubled in Rule: four times as much).
  - **Changing its size, its rule's numbers or its kind makes it another object,** so what was learned about it is
    cleared: its readings, its discovery and its logbook entry (it gets a fresh one, keeping its
    name). It is no longer the same object as its repeats, so it never links with them on its own,
    and ships working it are released, so no reading mixes the old object with the new.
- **Clock** (anomalies): **lasts forever** (as hand-placed sightings do), or how many minutes
  are left. When it runs out the sighting fades as in the game: its ships are released, and it
  stays in the logbook. Ships working on it slow its clock, as always, and so do sightings it holds
  in a true orbit (the refill): the Truth readout says how many and what that does ("holds 2 in
  orbit: its clock × 0.250", or "… runs back up"). Save as keeps it.
- **Layer and weight** (anomalies; build order step 9): its **Layer** (Realspace or Nullspace)
  and **negative weight**, each one Undo step. Moving it to Nullspace releases any ship at work on
  it (no order reaches Nullspace); changing its weight's sign releases a Gravimeter weighing it and
  an Anchor holding its place (what each had worked out was for the other sign), and marks an
  earlier weighing as from before the change. The Truth readout says what its layer and sign make it do.
- **Pair** (anomalies; build order step 9): a runaway pair made from it.
  - **Add partner** places a copy with its weight's sign turned: the same object, size, rates, heat
    and clock, in its layer, moving as it moves, so the two weights match exactly. **gap** is how
    far apart the centres start (4 × its radius at first); **runs** picks which way the pair will
    run (along its motion, against it, or along an axis; at rest, "along its motion" is +x). The
    positive one is pushed away and the negative one falls after it, so a pair runs from its
    negative weight toward its positive one, speeding up for ever with nothing spent.
  - **Flip pair** swaps it and its partner's places, each keeping how it moves: the drive turns
    round, so the pair slows to rest in as long as it took to speed up, then runs back the other way.
  - The readout names its partner (the nearest sighting whose weight has the opposite sign, in
    either layer), the gap, the pair's speed against light speed, and how well the weights match.
  - **What to expect:** a ring of 5 and its opposite, 136 apart, reach 39 units/s in a minute and
    0.65 of light speed in two. At the rim a pair already past its escape speed leaves the galaxy,
    both of it (the Mothership's way across, step 10b); one still slower is turned back, as any
    weight is, and its drive runs it at the rim again.
- **field round this body** (the Bodies panel's tick, kept in step) and **Remove**.

A ship has only its truth, its position, the field tick and Remove: kind, velocity, Push, Stop,
Orbit, size, rates and the clock are for anomalies, because a ship with no orders uses its engines
to hold still.

Edits (place, remove, kind, position, velocity, push, stop, size, rates, orbit, clock, scatter,
clear) change the running world: the
clock runs on, ships keep their orders and charges, sightings keep their clocks and their place in
their own motion, and readings and discoveries stay (except a sighting whose size, rates or kind
change, as above). Removing a body releases any ship working
with it (one following it, its pair partner, a Tender's narrow beam on it). The camera stays
where it is. Only **Load** starts a new world, and it frames the scenario.

### What a body orbits

The Truth readout and the Orbit buttons need one other body to refer to. It isn't simply the one
pulling hardest: the Moon orbits Earth although the Sun pulls on it about 2.2× harder, because the
Sun pulls on Earth almost as hard, so the two fall round the Sun together. The lab uses Laplace's
sphere-of-influence test (the one the textbook radius a·(m/M)^(2/5) comes from):

- For each other sighting at least as heavy as it (a lighter one orbits it, not the other way
  round), compare that sighting's pull on it, relative to the sighting, with the **disturbance**:
  how differently everything else pulls on the two of them.
- A sighting **holds** it when its pull beats the disturbance (about: it is inside that sighting's
  Hill sphere). Of those that hold it, the one with the biggest margin is what it orbits.
- When none holds it, it is the body pulling hardest. That happens when it is the heaviest about,
  or when it falls through a crowd or toward a close pair, held by no single body.
- Ships are never what it orbits: they fly on their engines, so neither this test nor Kepler's
  estimate applies to them. A sighting whose only neighbours are ships has no orbit line. A ship's
  own readout still names the sighting it would orbit.

Gravity itself is unchanged: every body pulls every other, and nothing in the world asks what it
orbits. In a flat setup like `sandbox` or `scatter`, every sighting's answer is the body pulling
hardest. Load `moon` to see where they differ.

## The Bodies panel

Every body in the world, one row each: its name, its kind (the object, or the ship class), what
it weighs, how fast it moves, and how many steps it took last tick (**Steps**: 1 in open space, up
to 256 in a close pass; see *Close passes take smaller steps*). A mark says **N** for a sighting in
Nullspace and **−** for a negative weight. Anomalies come first, heaviest first (by the size of the
weight), then ships. Click a row to
select that body and bring the camera to it; the selected row is highlighted. Tick a row's
**Field** to keep a field of pull round that body as well as round the selected one (ticking
one turns the field of pull on); with **every body** on, every row is ticked. It shows the hidden
truth, so it exists only in the lab.

## The rim

Build order step 10a (`design/done/GAME_01_GALAXY_PHYSICS_PLAN.md`), in place of the spring wall.
The galaxy has a rim: past the edge (`edge` in a scenario, default 2.5 × its `radius`, the ball
the spawner and Scatter fill) a steep climb, a stand-in for a galaxy's pull (`src/sim/physics.ts`,
`RIM`). The lab draws the edge when zoomed out; the game never draws it or sends where it is.
- **The same for every weight:** a height Φ that rises across a shell `width` thick (the game's
  10 units) by a smootherstep, to a depth set by the escape speed, c²(γ − 1) (v²/2 with no light
  speed); its pull is −∇Φ, the same for every weight, sign included, as any galaxy's pull is. So
  whatever coasts out slower than the escape speed (the game's 40 u/s) turns back with all its
  energy, in about a second, and faster leaves.
- **Thin places:** 3 broad directions from the seed, each 40% shallower at its centre and about 30°
  across; their centres let out 31.8 u/s. Hidden in the game; **Thin places** in Laws turns them off.
- **Kept to the energy:** a body whose step touches the rim is stepped 128 times a tick, so a bounce
  keeps its energy to about a millionth. The books (Totals) carry each body's height on the rim, with
  its weight's sign.
- **Leaving:** a sighting past the shell, moving outward, whose motion beats the pull of the bodies
  still inside, has left: state `left`, event `anomaly_left` (found ones only), its ships released,
  its logbook entry kept. Bodies out there bound together are judged together, so a bound pair
  leaves as one. What it carried off stays on the books. Bodies the lab places past the shell, or a
  moved edge leaves there, leave only once they have come back inside and gone out again.
- **Said once:** a found sighting turning back puts a line in the Chronicle (`edge_bounce`, "turned
  back sharply, as if pulled from outside"); a sighting nobody has found says nothing.
- **Ships:** any move or sounding point past it is accepted, but no engine climbs it (each ship
  stalls 3 to 7 units in). A ship that gets no nearer for 3 s, dragged back by at least 0.9 of its
  engines, ends its order, and an idle ship overpowered for a second says so (`cant_hold`, never
  naming a pull or a push). Ships never leave in 10a.
- **Clocks** run faster high in the rim, as on any hill: a sighting deep in it shows it; a ship
  can't climb high enough to run 1% fast.

## Close passes take smaller steps

The world moves in 0.1 s ticks at every speed (speed is only how many run each real second). A
pair of bodies in a close pass steps finer (`src/sim/physics.ts`, `CLOSE_PASS`):
- **How fine:** at most 0.005 of the pair's own free-fall time, √(r³ / (G·(m₁ + m₂))) with r at least
  the larger radius, in halves of the tick, down to 1/256. Everything else keeps the whole tick.
- **Why so fine:** crossing a body's surface, where its pull changes slope, used to cost about
  0.2% of the energy each time in `falls-from-above` (2% over four swings), and a small, dense
  heavy body flung a light one away. Now `falls-from-above` keeps its energy within 0.001% for
  30 minutes, and `dense-pass` within 0.05%.
- **By pairs:** each pair's pull is kicked at its own rate inside the coarser steps, everything
  drifting at the finest rate present (r-RESPA). Every kick is equal and opposite, so momentum stays
  exact; with no pair close, a tick is exactly one step as before.
- **Chosen from both ends of the tick:** a pair's level comes from the closer of where it is and
  where drifting takes it, so a run reversed retraces itself.
- **In the live sector:** a pair is refined in about 4% of ticks, never past 32 steps a tick. In
  those ticks the worst speed error, against 1,024 steps, fell from 0.21% to 0.0005%. Stepping costs
  1.7× what it did, about 3 µs a tick.

## Nullspace and negative weight

Build order step 9's lab stage (`design/done/GAME_01_NULLSPACE_PLAN.md`). Both are the game's second
invented premise, negative weight, in its two forms. The game has Nullspace since step 9b (rare and
hidden: `design/done/GAME_01_NULLSPACE_GAME_PLAN.md`), and rare negative weight since step 10a
(`design/done/GAME_01_GALAXY_PHYSICS_PLAN.md`).

- **Nullspace** is a second copy of the same space: the same coordinates and the same edge, with no
  pull of its own. Its sightings are the same kinds as ours. Within a layer bodies pull as ever;
  across the layers they push, as hard as they would pull (Laws › Push between layers changes
  that). Every push is equal and opposite, so momentum and energy are kept. Ships are always in
  Realspace.
- **Hidden in the game:** Sector 01 has at most one alive, a new one about every 10 minutes. Ships
  never find a Nullspace sighting and never sense its faint signal, and every order naming one is
  refused. In a game world the refusal is word for word the one for an id that doesn't exist, so a
  guessed id tells nothing. Only its push says it is there: a ship beside one strains to hold its
  place, a clock beside one runs fast (and says so), and the Gravimeter's `sense` order reads the
  push; soundings that cross fix it (the logbook's Unseen tab), and a confirmed push is named
  Nullspace. The lab shows them (View › Layers), except in a world that finds as the game does
  (the `game` scenario).
- **A negative weight** is a body in either layer that weighs minus what its motion gives. It
  pushes whatever it would pull, and still falls as everything does, so beside a positive weight
  the two run away together (Bondi's runaway pair). In Nullspace the two factors multiply: a
  negative weight there attracts Realspace's bodies and pushes its own layer's. Tides leave a
  weight that isn't above zero alone. The rim turns it back exactly as it does a positive weight. It
  is in plain sight and every order works on it: the Gravimeter weighs it below zero, by its fall
  alone (nothing orbits a push), and an Anchor may hold its place. The lab's Orbit is still refused
  about anything that pushes.
- **In the game** (step 10a; raised for now at the step 10 playtest, rules v52): 25% of
  Realspace's arrivals weigh below zero (was 4%), at most two alive (was one), never
  in Nullspace, each drawn from a stream of its own so nothing else shifts. Nothing gives the sign
  away before a weighing (a test checks ids, designations, views and messages). Spawning's
  **Negative weight** group holds the game's values; `negative: { on: false, … }` in Sector 01's
  life turns them off in the game (the safeguard).
- **Where they are:** the Laws section's Nullspace box and push slider; Add's **placed in**;
  Selected's **Layer and weight** and **Pair**; View's **Layers** and **Totals**; Spawning's
  **Nullspace** and **Negative weight** groups; the Bodies panel's marks. The scenarios from `layers-push` to
  `edge-negative` below each show one effect.

## Known limits

- **With a second galaxy, the lab's tools act on the first.** Adding, removing and changing bodies,
  the Selected and Bodies panels, the gravity view, free-fall paths and the hidden truth are all the
  first galaxy's, and its drawings show only while it is in view; the second is there to cross into
  and look at (its tab, or J). Save as and Undo keep both galaxies as they stand, but not what is in
  the gaps between them.

- **Tides can be switched off in a scenario** (`"tides": false`), to check the stepping alone, as
  `falls-from-above` and `dense-pass` do: with tides on, a falling body loses its swing to heat and
  never climbs all the way back. The game always has them. A heated body's pace is saved with it, so
  Save as and Undo pick it up exactly.

- **Ships keep whole ticks.** They steer by their engines at 0.1 s, so a ship whipping through a
  heavy sighting's middle is not refined (it would hold station by thrust anyway).
- **The finest step is 1/256 of a tick.** A pair that would need finer (far denser bodies than any
  the game makes) is stepped at that and loses a little energy.
- **A slow pass across the layers is not heated.** Tides look for a closest approach along a
  straight line within the tick; under a push a slow body is turned back and never has one. Under
  30 units/s and aimed within 15 units of the centre, no pass was heated; from 40 units/s up, all
  but grazing ones were. Within a layer every pass is. Left as it is in step 9b: at sighting speeds
  (up to 10 units/s) such a pass would heat by a thousandth of a percent at most, as real physics
  says (a slow encounter barely heats), so counting a turn-back would show nothing.
- **An idle Anchor beside a negative heavyweight becomes its runaway partner:** the negative weight
  falls toward the heavy Anchor, which is pushed away and keeps its station, so the two run, and it
  says so (`cant_hold`). Measured with the rim (2,500 out, a ring of 5): the pair runs out until the
  rim holds the Anchor, about 16 u/s after 2 minutes; the sighting runs on, is turned back and
  crosses the galaxy at about 15 u/s, turned back every 7 to 8 minutes until it fades. Beside a
  light one the Anchor holds still and the sighting swings through it. Holding its place keeps
  either still while the charge lasts; let go, the sighting starts falling toward the idle Anchor
  again. Real physics, left as it is.

## Rule families

Bodies made by a rule and a few numbers, so what appears is whatever the rule makes (the
operator's direction, 2026-11-11: no predefined shapes). Each family is real mathematics. They
are what the game is made of: the sector's recipe (`src/content/recipes.ts`) draws mirrors, rings,
winding paths and triad flows; the lab can make any family with any numbers.
Their weight follows the long-run energy of their motion, like every anomaly.

- **Mirrors** (`mirrorShape`): reflect one point in a chain of mirrors through the centre; every
  reflection of a reflection is a corner (Wythoff's construction). Numbers: how many mirrors (3 to
  5, the shape's dimensions), the angle between each pair of neighbours (π/2 to π/6), which mirrors
  the point sits off, and two spin rates. Try 4·3·3 off mirror 1 (a tesseract), then off mirror 4
  (a 16-cell), off both (64 corners), or 3·3·5 (the 600-cell). Angles whose images tile space
  forever (3·3·6, 4·4) make no finite shape and are refused; so are shapes past 600 corners.
- **Coupled rhythms** (`coupledRhythms`): 2 to 4 rhythms, each nudged toward the others (the
  Kuramoto model). Each turns in a plane of its own. Weakly coupled, the path winds round a torus
  and never repeats; coupled harder than their difference, they lock into one loop and the scan
  hears 2 directions instead of 4. Two rhythms at 0.2 and 0.3 lock exactly when the coupling
  reaches 0.1. Of three, the closest two lock first (6 directions, then 4, then 2).
- **Ring** (`ringFlow`): a ring of 4 to 8 cells driven by F (the Lorenz-96 rule at any drive).
  With 5 cells: at rest below F 0.9 (no directions, almost no weight: read as at rest); a loop in 4
  directions from about 1, in 5 from about 4.5; chaos from about 8, with a window of order near 9.
- **Winding paths** (`phaseFlow`): steady phases, each on its own. One phase traces a knotted loop
  lifted into 5 dimensions (its period in seconds: longer than the 50 s watch and it may pass for a
  torus); two wind round a torus in 5 dimensions, or 6 with a faint direction only a careful scan
  hears. The game's torus, faint torus and loop are this family.
- **Triad flows** (`triadFlow`): 3 to 6 parts that trade energy three at a time, each driven and
  damped by its own size: dxᵢ/dt = Fᵢ − xᵢ + its triads' terms + its turnings'. A triad i·j·k gives
  part i a·xⱼxₖ, part j b·xᵢxₖ and part k c·xᵢxⱼ with c = −a − b, so it only moves energy around;
  a turning pair is a rotation, which only moves it too. So every one stays bounded, whatever its
  numbers: the energy can't grow past what the drives feed in. It is the shape of the fluid and
  weather models (a polynomial flow, build order step 3), and Lorenz-96 is one: every cyclic triad
  with numbers 0, 1, −1. Numbers: the parts (one direction each), a pace, two numbers per triad (−3
  to 3), one per turning pair (−2 to 2) and a drive per part (0 to 16; drives and pace are rates).
  Drawn at random (−2 to 2, −1 to 1, 0 to 12), most come to rest, lie flat (span fewer directions
  than they have parts) or settle into a loop or a torus; about 17% with 4 parts and 40% with 5 are
  chaos (measured 2026-11-12). **Draw another** in Rule draws a new one, at pace 0.3 (so a chaotic
  one weighs about what the ring of 5 does); its default is chaos in 4 directions.
- **Shrinking maps** (`shrinkingMaps`): a few maps, each carrying a point toward one corner of a
  simplex, a cross or a cube (and, if chosen, its edges' midpoints) and shrinking its distance to r,
  turned by a twist: x ↦ a + r·R(x − a). Applied at random over and over (the chaos game, 3,000
  points), the points pile up on a cloud made of smaller copies of itself, its **parts**, with detail
  at every scale (build order step 4). The same numbers always make the same cloud. It turns rigidly,
  as the mirror shapes do, so it has weight: about half a tesseract's at the same spins, since its
  points sit inside rather than all on the rim. Numbers: the base shape, its dimensions (2 to 6), the
  shrink (0.2 to 0.6), a twist in the 1–2 plane and one in the 3–4 plane (0 to 180°, steps of 15),
  edge midpoints on or off, and two spin rates. Its shadow is a cloud: where its parts stand apart,
  the pair counts them and reads their size, and the dimension it fills follows exactly,
  log parts / log(1/size) (5 parts at 0.4 fill 1.76 dimensions). At a shrink of a half the parts
  touch, so no view can count them (the Sierpinski triangle and tetrahedron), and a cube's many
  parts always crowd: those stay provisional, read perfectly. Its default is 5 parts at 0.4 toward a
  5-cell's corners.
- **Settling points** (`settlingPoints`): 4 to 32 points on a sphere in 3 to 5 dimensions push
  each other apart (1/rˢ) and slide until the pushing balances (the Thomson problem); the shape
  settles in front of you, in a minute or two. In 3D, 4 points become a tetrahedron, 6 an
  octahedron, 12 an icosahedron, while 5 make a bipyramid and 8 a square antiprism, never a cube.
  In 4D, 5 make the 5-cell and 8 the 16-cell. Fewer points than dimensions make a smaller shape
  (4 points in 5D span 3 directions). With many points it can stop in an arrangement that isn't
  the best one: a real property of the rule.

**What the game's rules make of them (rules v25):** every shape is read by facets. A regular shape
is named in any dimension (a cube, the 5-cube, a 24-cell), and any other readable shape is
confirmed by description (the tesseract's mirrors off both ends: "a rigid 4D shape: 64 corners,
192 edges, one edge length, every corner alike"). Some shapes stay provisional even read
perfectly: the 600-cell's shadows are too crowded to read cleanly. The flows are named (periodic
orbit, quasi-periodic flow, chaotic attractor) by the dimensions they span, and a ring at rest
reads as at rest. A cloud whose parts can stand apart is confirmed as a self-similar cloud, with
its parts, their size and the dimension it fills. See *Rule maps* below.

## The scenarios

| Scenario | What it shows | Tested |
|---|---|---|
| `empty` | Nothing at all, under the sector's own laws: a blank world to build in. | runs clean |
| `game` | The game's own start, with the lab's tools: Sector 01's laws, size and edge, its fleet where the game puts it, sightings coming and going by the game's values (Nullspace's rare hidden ones included), nothing placed, and found as the game finds them: by a ship within range, after a faint signal, a Nullspace sighting never. Its seed is the game's, so the same sightings arrive at the same places and times as in a new game. The Bodies panel still lists every body, hidden ones included, for when you want to peek; the views draw only what the ships have found, as the game does. | the same arrivals as a new game; nothing found but by ships; a hidden one never |
| `sandbox` | One of every object at rest, one of every ship in the middle, the sector's own laws. The two chaotic flows are the heavyweights. | runs clean |
| `two-body-orbit` | A tesseract and a simplex on a circular orbit about their shared centre. | period within 2% of Kepler's third law |
| `tides` | Four specks fall toward a heavy 24-cell: along the line they stretch apart, across it they squeeze. | both by at least 2 units |
| `slingshot` | A speck flies past a heavy mass above escape speed and leaves turned about 80°. | turns at least 75° |
| `probe-holds` | A Flow Probe holds station by a chaotic flow under the sector's laws. | reading good |
| `probe-slides` | The same flow about three times heavier: the probe is pulled off station. | reading weak, "pulled off station" |
| `trapped` | A probe inside a very heavy flow is ordered out: the surface pull beats its engines, so it can't climb out, and its thrust tows the flow only as a gravity tractor would. | stays inside; the flow moves under 5 units |
| `climb-out` | The same probe in a lighter flow climbs out. | gets 200+ units away; the flow moves under 2 |
| `edge-bounce` | The rim beginning 500 out, thin places off, gravity off: a light 5-cell and a tesseract about 140× heavier head out at 10 units/s. Each climbs about 1.5 units in and turns round in about half a second, the same for both: the rim's pull is the same for every weight. | each comes back through where it began; the energy within 10⁻⁵ |
| `rim-escape` | The rim at the game's escape speed (40) and light speed (100), gravity off: a 5-cell at 45 units/s leaves; one at 38 and a tesseract 140 times heavier at 38 turn back; a 5-cell at 34 straight at a thin place's centre (31.8 there) leaves. The books keep what left carried off. | the two leave within 20 s; the two others come back; the energy within 10⁻⁵ |
| `clock-in-a-well` | Light at 60 units/s: a clock beside a heavy mass starts at about 0.90 and slows as it falls in; a far one runs at 0.99. | matches √(1 − 2GM/(rc²)) |
| `lense-thirring` | A spinning tesseract turns a speck's tilted orbit about its spin. | within 5% of 2GJ/(c²a³) |
| `gravity-tractor` | An Anchor holds a coasting flow's place: it pulls it to rest, then circles far out so its pull, which can't be switched off, mostly cancels. | under 0.25 units/s by the end; under 0.1 from 60 s to 300 s |
| `anchors-share` | Two Anchors hold one flow, sharing the work: each gives half of what is needed. | under 0.2 units/s from 60 s; both still holding at 300 s |
| `anchor-neighbour` | An Anchor holds a flow while a free flow 1,500 out pulls on it (and slowly falls toward it). | under 0.1 units/s from 60 s; still holding at 300 s; the two close by 100+ |
| `anchors-apart` | Two Anchors each hold a flow, 2,000 apart: each allows for the other flow's weak pull. | both under 0.1 units/s from 60 s; both still holding at 300 s |
| `anchors-pull` | Two Anchors each hold a flow, 1,000 apart, pulling hard on each other: holding costs more, but lasts. | both under 0.1 units/s from 60 s; both still holding at 300 s |
| `falls-from-above` | A light 5-cell at rest 300 above a heavy 24-cell falls straight to its centre, slides through, swings as far below and back (about 90 s a round trip). While it passes through, the pair takes up to 16 steps a tick, so its swings keep their height (with one step they ran 2% high). Tides off, to check the stepping alone. | never strays sideways; back within 0.1 units of its start after a swing; the heavy one ends within 1 unit |
| `tidal-pass` | A light 5-cell flies past a heavy ring of 5 at 25 units/s, 9 units from its centre: the tide heats it, its motion runs 51% faster and it weighs 0.2% more (heat weighs ΔE/c²), and it leaves at 22.9 units/s, having paid for the heat. | its motion at least 1.4× as fast, its weight under 1.01×; flies on |
| `deep-fall` | Tidal capture: a light 5-cell at rest 300 from a heavy ring of 5 falls through it again and again, losing its swing to heat, until after about 10 minutes it swings 14 units out, wholly inside, where the tide no longer changes. Its motion runs 5.7× as fast; it weighs 5% more. | its motion at least 5× as fast, its weight under 1.1×; ends within 16 of the centre |
| `light-limit` | A light 5-cell flung at 95 units/s through a heavy ring of 5, under light speed 100: Newton's motion would pass light speed at the centre; it reaches about 95.15 and no more. | stays under light speed, and reaches at least 0.951 of it; the heavy one stays put |
| `dense-pass` | The same fall into a heavy body shrunk to radius 10 at the same weight: the light one whips through its steep middle. With one step a tick it was flung away; now the pair takes up to 64 steps a tick while close. Tides off, to check the stepping alone. | never strays sideways; back within 0.5 units of its start after a swing; the heavy one ends within 1 unit |
| `tilted-orbit` | The two-body orbit stood on its edge, over the top and back under. | period within 2% of Kepler's third law; its plane stays upright within 1° |
| `scatter` | Twelve random objects (seed `scatter-1`, ×0.5 to ×4) through the whole sector, at rest, under the sector's own laws: they slowly fall together, the heavy flows pulling hardest. Best at 16× or 32×. | runs clean |
| `stack` | Three in a vertical line: the middle one, pulled equally up and down, holds still while the outer two fall in. | the middle one doesn't move; the outer pair closes by 300+; none strays sideways |
| `rules` | One body of each rule family, gravity off so nothing drifts: a mirror tesseract, two rhythms just too loosely coupled to lock (0.08), a ring driven at 1.2 (a loop), and 12 settling points. The scenario's note says what to try with each. | none moves |
| `clouds` | Five shrinking-map clouds, gravity off: 5 parts at 0.4 in 4D, 6 parts at 0.3 in 5D (twisted), 8 parts at 0.35 in 4D, a tesseract's 16 crowded parts, and the Sierpinski tetrahedron, whose parts touch. With Show hidden truth on, the first three read as self-similar clouds with the dimension they fill; the last two stay provisional. | none moves |
| `layers-push` | One ring of 5 in each layer, 120 apart, at rest: they push each other apart, 524 apart after 30 s at 9.1 units/s each. | 350+ further apart; momentum and energy kept within 10⁻⁵ |
| `hidden-push` | A Gravimeter and a Witness Frame beside a Nullspace ring of 5 about three times the game's weight: the Gravimeter, pushed at 21 units/s² (its engines give 10), is driven 45 to 97 units out in about 6 s, then holds at 47%; the Witness Frame holds from the start; both clocks run 4% fast. What the Gravimeter's `sense` order reads. | the Gravimeter 40+ further off; the Witness Frame within 1 unit of its place |
| `null-clock` | Clocks beside a Nullspace mass: 80 out it runs fast, at 1.0912; 1,300 out at 1.0059; a Nullspace clock beside the same mass runs slow, at 0.8996. | each within 0.002 of √(1 − cross·2GM/(rc²)) |
| `layers-tide` | A fast pass across the layers, at 50 units/s, 18 from the centre: the light one's motion runs 54% faster and it weighs 0.13% more; the heavy one is heated a little; the book closes. | the light one 1.4× as fast and under 1.01× its weight; the heavy one heated; energy kept within 10⁻⁴ |
| `runaway-pair` | A ring of 5 and its exact opposite, 80 apart, at rest: both speed up at 2.04 units/s² together, past 0.9 of light speed at 101 s and never reaching it, with nothing spent. | both under light speed and past 0.9 of it; the gap and the totals within 10⁻⁹ |
| `pair-flip` | The same pair moving at 0.8 of light speed with the negative weight in front: it slows to rest in 65.5 s, 3,275 units on. | both under 0.5 units/s; the gap and the totals within 10⁻⁹ |
| `pair-mismatch` | The positive weight lighter than its partner: it outruns it, 80 apart to 494 in a minute. | 350+ further apart; the totals within 10⁻⁵ |
| `pair-overtake` | The positive weight heavier than its partner: the partner catches it up and passes through it at 14 s, at up to 16 steps a tick, and both are back where they began, at rest, at 55 s. | both back within 2 units of their start after 50 s; the totals within 10⁻⁵ |
| `edge-negative` | The rim beginning 500 out, thin places off, gravity off: a light 5-cell with a negative weight and its positive twin head out opposite ways at 10 units/s and mirror each other exactly, about 1.5 units into the rim and back in half a second; a negative tesseract 141 times heavier does the same. Its height on the rim, as energy, carries the weight's sign. | each back through where it began; the energy within 10⁻⁵ through the bounce |
| `refill` | A sighting fed by what it holds (rules v43): a ring of 5 at rest, its clock at 30%, with three light companions on round orbits 150, 250 and 350 out whose clocks last. Its clock runs back up and is full again in about two minutes; remove a companion and it drains at a quarter of its speed, two and at half. | each companion stays within its orbit's distance; the ring within 15 of its start |
| `moon` | A heavy 24-cell, a small 5-cell circling it at 1,200, and a tiny 5-cell circling that at 16. The big one pulls on the tiny one about 1.7× harder than its neighbour does, yet it stays with its neighbour, inside its sphere of influence, as the Moon stays with Earth. Select the tiny one: its orbit line is about its neighbour. | the neighbour turns 85°+ about the big one; the tiny one ends within 38 of it (its neighbour's Hill sphere) |
| `tow` | The Anchor's tow (build order step 10b): a light 24-cell at rest is towed 600 units along. Its gravity is all it pulls with, about 0.1 units/s² at its closest whatever the sighting weighs: it hovers ahead to speed it up to 6 units/s, swings round behind to brake, brings it to rest in a little over 3 minutes and holds its place with about two fifths of its charge left. | the two sightings close by 590+; the towed one ends under 0.3 units/s; the Anchor still holding |
| `tow-structure` | The Anchor tows a structure back (step 11's playtest): a Research Station in place drifting off at 3 units/s is caught about 350 out and towed back to the centre, then held. Its weight is stated, so nothing needs weighing; the Anchor hovers no nearer than beside a sighting of 24, so its pull stays gentle. Select the Anchor and a structure together and press Tow (Y) to try it by hand. | the station ends within 15 of the centre; the Anchor still holding |
| `rim-sounding` | The Gravimeter's rim sounding (step 10b): the rim begins 500 out, with the game's escape speed and its three thin places. Two Gravimeters sound it two ways: out until each feels the rim, to rest 20 inside, then a throw outward at 20 units/s, engines off, climbing 3 to 4.5 units in. Each reads where the rim begins and the speed that would just leave there, ± 0.05; under 39 is a thin place. The Unseen tab lists them; rings on the map mark them. | runs clean |
| `ride` | The Mothership's ride (steps 10b and 10c): a Gravimeter weighs a light 24-cell that weighs below zero while the Mothership waits 600 out, then the Mothership flies round to its far side and the two speed up together at about 0.51 units/s² (its own weight at the gap), its engines holding the gap on a little charge, toward a point 20,000 off. Past its top speed of 12 within half a minute; the partner's clock runs at 0.85 (riding counts as work). | the sighting passes a quarter of light speed, under 0.6 of it |
| `cross` | A crossing to a second galaxy (step 10c; the step 10 playtest's crossing, replayed). The scenario has two galaxies (`second`), the second 30,000 beyond the first's rim along +x, both with the game's rim. The Gravimeter weighs a light 24-cell below zero (about −110) while four ships dock; the Mothership is ordered to ride it to a point in the second galaxy, and two more ships dock after the order. It rides out through the rim, flips halfway across the gap near 0.8 of light speed, climbs in through the second galaxy's rim and comes to rest in about 14 minutes (under half a minute at 32×), within about 150 of its point. Put Galaxy 2 in view with its tab, or J. | it and the Mothership end in the second galaxy, within 300 of the point; it passes 0.75 of light speed, under 0.85 |
| `cross-out` | The same pair ridden away from the second galaxy, outside the cone round the line to it, to a point 20,000 out: still speeding up at the rim, it climbs out and comes to rest in the gap beyond, about 500 past its point (unsounded, the climb out is left out of the countdown). Aimed only just past the rim, it would already be slowing there, too slow to get out, and turn back. | both end in the gap beyond the first galaxy, within 650 of the point |
| `ride-flip` | The same, to a point 2,000 out: it flips by itself when its countdown reaches nothing (a half circle at 5 units/s, mirrored about the side), then the pair slows, leaning back to the line; slow enough, the Mothership lets go and backs away 400. The sighting comes to rest about 1,990 out and 390 to the side the flip went round (a short ride can take back only part of the half circle's throw), nearly still. | the sighting ends under 0.4 units/s; it passed 0.15 of light speed, under 0.4 |

## Scenarios are tests

Every file in `lab/scenarios/` runs in `npm test` (`tests/scenarios.test.ts`): it must be
deterministic and finite, and meet each of its `expect` entries.

- **A saved scenario** gets the first check only. Add `expect` entries by hand to make it check
  more: the kinds are in `src/shared/lab.ts` (`kepler`, `reading`, `weighs`, `separation`,
  `clockRate`, `nodePrecession`, `turns`, `near`, `stays`, `slows`, `staysSlow`, `holds`, `heated`, `under`,
  `staysOnLine`, `returns`, `orbitPlane`, step 10a's `leaves` (a body leaves the galaxy, by a time
  if given), and step 9's `conserved`, the sightings' momentum and
  energy kept within a share of how much changes hands, and `gap`, two bodies kept within a share of
  their starting distance; for a scenario with a second galaxy, `endsIn`, the galaxy a body ends in
  (`first`, `second` or `gap`, the gap beyond the first), and `endsNear`, within a distance of a
  point in the frame of the galaxy it ends in). `clockRate` knows a mass in the other layer: there it expects
  √(1 − cross·2GM/(rc²)), a fast clock at the default push.
- **To give orders during a run,** add `commands` with the tick each is given at. See
  `probe-holds.json`.

## Writing one by hand

- **Each body:** an anomaly needs `id`, `generator`, `params`, `radius` and `pos`. Optional:
  - `size`: its true size, which sets its mass (default: its radius);
  - `vel`: how it is moving at the start;
  - `phase`: where in its motion it starts;
  - `life`: seconds of clock (default: it lasts);
  - `layer`: `"null"` puts it in Nullspace (default: Realspace);
  - `negative`: `true` makes its weight negative.
- **Ships** need `id`, `kind` and `pos`, with optional `name` and `vel`.
- **Spawning:** `spawning: true` switches the spawner on; `spawn` holds the lab's own settings
  (absent: the game's; the fields of `SpawnSettings` in `src/shared/lab.ts`); `spawnedSoFar` and
  `spawnDrawn` say how far it had got, and `spawnDue` its timing (`next`, the tick its next
  sighting is due; `last`, the tick it last made one), so a world picked up again carries on
  exactly; a file without `spawnDue` works it out afresh. `spawn.nullspace` holds Nullspace's
  spawner (`on`, `minAlive`, `maxAlive`, `spawnEvery`, `radius`), and `nullSpawnedSoFar`,
  `nullSpawnDrawn` and `nullSpawnDue` the same for it. `spawn.lifeWeight` is the weight's share of
  a life, and `spawn.negative` (`on`, `share`, `most`) the negative arrivals (both step 10a).
- **The world:** `radius` is the ball the spawner and Scatter fill (default 1,400); `edge` is
  where the rim begins (default 2.5 × `radius`); `rim` (`escape`, `width`, `thin`) shapes it
  (absent: the game's).
- **A second galaxy** (2026-12-04): `second` holds its `anomalies` and `units` (ids of their own)
  and `toward`, the direction it lies in (default +x). It is a copy of the first (its laws, size and
  rim, so the scenario needs a finite `edge`), 30,000 beyond the first's rim, with no spawner; its id
  is `lab-<name>-2`, which a crossing ride names as its `galaxy`. Both galaxies always run, and ships
  and a riding pair cross as in the game. See `cross.json`.
- **Light speed:** `"c": null` means none of its effects (Newton's motion); the game's is 100.
- **Between the layers:** `laws.cross` is the push between layers, from −1 (absent: a push as
  strong as the pull) through 0 to +1.
- **Tides:** `"tides": false` turns them off, to check the stepping alone (the game always has them).
- **Finding:** `"finding": "game"` finds sightings as the game does: by a ship within its range,
  after a faint signal, and a Nullspace sighting never (absent: every sighting is found from the
  start, wherever the ships are). A sighting added by hand is then found only when a ship comes near.
  The Bodies panel still lists every body; Show hidden truth and the layer view draw only found ones.
  Save as keeps the setting but not what was found: a world picked up again (Save as, Undo) has found
  only what its ships are near, as it starts with no readings.

## Driving it from the console

`window.__lab` has:
- `tour()` and `stop()`;
- `load(name)`, which returns a promise that settles once the world is loaded;
- `select(id)` and `frame()`;
- `edit(e)`: any lab edit, as the panel makes it (Undo keeps the world before it), for example
  `{kind: 'stores', unitId, stores}` or `{kind: 'research', points}` (build order step 11a).

## Sweeps: many combinations at once

`npm run sweep` runs the real sector headless across a grid of laws and writes, in
`lab/sweeps/`:
- **`gravity.json`:** everything;
- **`gravity.csv`:** one row per run, for a spreadsheet;
- **`gravity.html`:** charts. Open it on the dev server at
  `http://localhost:5173/lab/sweeps/gravity.html`; hover any point or cell for its value.

The grid lives at the top of `scripts/sweep.ts`: mass scales, arrival speeds, how many worlds
(seeds) each, and how long. G stays 1, since only G × mass scale matters for gravity between
sightings and ships. `npm run sweep -- quick` is a smoke test, and `npm run sweep -- <name>`
writes under another name.

**The ride sweep** (step 11's playtest): `npm run sweep -- ride` rides 36 pairs to their points,
headless (partners of −600 to −8,000, the Mothership with 0 to 2,260 of ballast, rides of 1,000 to
8,000), and writes `lab/sweeps/ride.{json,csv,html}`: where each partner came to rest against its
point, how fast it still drifts, whether the pair parted, the charge spent and the order's estimate.
A ride passes when the order refused it, or it held together and, unless the order warned that it
may fall short, came to rest within 1% of the way or 50 units. The grid is in `scripts/rideSweep.ts`,
one ride in `scripts/rideCase.ts`; `tests/rideSweep.test.ts` runs a slice of it.

Per run it measures:
- how many sightings reached the map's edge, and the deepest any went past it;
- typical, fast (95th percentile) and fastest sighting speeds;
- close passes between sightings, per hour.

Per mass scale it checks every object a world can hold, every recipe entry as it varies, against
each ship's engines at its working station, and against climbing out from inside.

## Rule maps: what a family makes

`npm run rulemap -- <family>` (`ring`, `rhythms`, `mirrors`, `points`, `triad`, `maps` or `all`) steps through a
rule family's numbers, places each set alone in a lab world (letting rhythms lock and points
settle first), and records what perfect instruments read: the directions heard, the shadow
(corners and edges, or a path that repeats or never does), the motion (chaotic or regular, λ,
rigid or flowing) and the weight, with what the game's rules make of it. It writes
`lab/rulemaps/<family>.json`, `.csv` and `.html`; open the table on the dev server at
`http://localhost:5173/lab/rulemaps/<family>.html`. Rows are marked confirmed, provisional, or
grey when no rule fits. The steps for each family are in `sweep()` in `scripts/rulemap.ts`.

Triad flows have too many numbers to step through: `triad` draws 300 with 4 parts and 300 with 5
over the lab's reach and judges each as the check at spawn does (`src/sim/flowJudge.ts`: chaos or
calm at every probe over the next 10 minutes, every direction loud enough for a deep scan, settled,
and a path that never nearly closes). For each it adds the judgement, the probe's λ at each moment,
the faintest direction, the closest self-repeat, the share of clear views, the close calls among
them (and any good reading that is wrong), and what it weighs against the ring of 5. The summary
above the table gives the shares and the base settings it picked.

Shrinking maps (`maps`) step through every base shape in 3 to 6 dimensions, shrink 0.2 to 0.5 and
four twists, and each base untwisted with its edge midpoints. For each the map adds its parts,
log parts / log(1/r), the share of 96 random views whose shadow shows its parts apart, the faintest
direction a deep scan must hear, and what it weighs against the tesseract (same radius and spins)
and the ring of 5. Then it draws 200 clouds in 4D and 200 in 5D over the sector's reach
(`CLOUD_REACH`: parts 0.35–0.4 the size in 4D, 0.25–0.3 in 5D), checks each as the check at spawn
does (parts apart in 18–55% of 96 views), and picks a base setting for each size. Draw another in the
lab draws over the same reach in 4D and 5D, and over parts 0.25–0.45 the size in other dimensions.

## The probe: one world, body by body

`npm run probe -- <scenario>` runs one world headless and prints, as JSON lines, each body's
truth as time passes: where it is, its speed, the pull on it, its mass, and for ships their
engine strain, thrust, charge and order. The last line sums up each body: how far it moved, its
top speed and pull, the order it ended on.

- **What it starts from:** a scenario name (`gravity-tractor`), a scenario file, a save file
  (replayed, then carried on), or a spec file that adds laws and orders at given seconds (see
  `ProbeSpec` in `scripts/probeRun.ts`).
- **Flags:** `--seconds 60`, `--every 5`, `--only an-a,anc-1`, `--events` (adds the chronicle).
- A scenario starts after its first tick, as in the lab, so everything is found and orders at
  0 s have their targets.

Like the lab, it shows the hidden truth, so it is for building the game, never for playing it.
