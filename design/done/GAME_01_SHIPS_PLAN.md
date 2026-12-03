# Build order step 10b: ships (rules v45 to v48)

> **Status (2026-12-02): built and closed** (rules v45 to v48). Approved by the operator the day it
> was drafted; this file is the only copy, with the progress notes (*Progress*, at the end).
> Background: the brainstorm's *Galaxies, crossing the edge and multiplayer* (decisions 20 to 27,
> 31) and *Two galaxies and one crossing, step 10* (points 2, 7, 8, 9).

## Context

Step 10 brings a second galaxy and one crossing. 10a laid the physics (the rim, negative weight in
the game) and the refill made systems worth building. 10b gives the fleet what it needs to use them,
inside one galaxy, before 10c makes the second galaxy and the trip:

1. **The Anchor's tow** (decision 20, 27): pick a destination; the Anchor parks on that side and pulls
   the sighting there by gravity, the tug that builds systems (a companion towed into orbit feeds a
   core).
2. **The Gravimeter's rim sounding** (decision 21): just past the edge it throws itself outward at a
   known speed and measures how far it climbs, giving the rim's depth in that direction, so thin
   places can be found.
3. **The Mothership** (decisions 26, 31; points 7, 8): a new unit, built heavy (the first invented
   premise, "some ships are built heavy"), the fleet's home. Ships dock in it (a docked ship does
   nothing and rides as part of its weight). Beside a negative-weight sighting it forms a runaway
   pair: **ride** parks it with the sighting behind it and lets the pair run; **flip** puts the
   sighting in front so the pair slows.

**Not in 10b:** the second galaxy, the trip across the gap and arrival, snapshots, the path-ahead
line (10c). In 10b nothing arrives anywhere: a ship that coasts out past the rim is not removed
(no ship leaves in 10b), and since the rim is downhill inward, it or a flipped pair can come back.

**Measured first, then chosen by you** (as 10a's Part 0): the Mothership's weight (point 7 says so),
how closely a pair must match, whether its engines may make up a mismatch, and the flip. Part 0's
numbers come back to you before Parts 3 and 4 fix them; Parts 1 and 2 need only a few, also
reported.

**Your answers after Part 0 (2026-11-29: "Yes, all five"):**
1. **The tow:** any sighting, the cost by its weight; a top tow speed of 6 u/s; into orbit only
   where the core's pull is under four fifths of the tractor's (beyond about 400 units of a
   heavyweight), refused nearer with the reason. (Changed while building, accepted: about 530; see
   *Progress*, Part 1.)
2. **The rim sounding:** read at the true highest point; the escape speed that way ±0.05 u/s; under
   39 is "a thin place"; it says where the rim begins that way.
3. **A pair's gap:** the Mothership's engines hold it. The pair speeds up at G × its weight ÷ gap²,
   holding costs charge by the mismatch (G × |difference| ÷ gap²), and a matched pair rides free;
   docking carries the fleet and trims the mismatch.
4. **The Mothership:** weight 1,000, engines 4 u/s², top speed 12, hull 20; its charge set in Part 3.
5. **The flip:** a half circle round the partner at the ride's gap, at 5 u/s.

## Part 0. Measure first (throwaway scripts, nothing kept)

- **The tow:** the Anchor (250, engines 7) pulling a light (50) and a heavy (13,000) sighting 1,000
  units by the gravity tractor: the pull is G × 250 ÷ r² whatever the sighting weighs, so the speed is
  the same and the cost isn't (holding against a heavy one's pull strains its engines). Time, top
  speed and charge for each; how close it can hover; whether it can bring one to rest on a round orbit
  150 to 350 out from a core (a companion for the refill) within one charge.
- **The rim sounding:** a throw at the Gravimeter's top speed (20) from just inside the edge climbs
  to where the rim's height equals ½v²: about 3.7 units at full depth, 4.4 at a thin place's centre.
  How precisely that reads the depth (as an escape speed in that direction), whether the three thin
  places stand out from a few soundings, how long one takes, and that the stall rule stays quiet.
- **Pairs and weights:** a runaway pair with the positive heavier or lighter by 1% to 50%: how long
  its gap holds, and the thrust the Mothership would need to hold the gap itself (and so the charge),
  against how much docking can change (ships weigh 1 to 8, the Anchor 250).
  - Negative sightings in Sector 01: light ones weigh 17 to 140, heavy ones 5,400 to 20,100; about
    one an hour arrives, a quarter of them heavy.
  - From that, candidate Mothership weights (a fixed weight rides only partners near it unless its
    engines make up the rest), its hull and engines, and what a heavy Mothership does nearby: how
    hard it pulls ships, whether it spoils weighings or tows sightings by accident.
- **The ride and the flip:** acceleration by weight and gap; whether the Mothership can flip by flying
  round its partner (pushed away as it goes) and what that costs; whether a ride across the galaxy,
  flipped halfway, comes to rest inside it; what happens at the rim to a ride too fast to turn back.
- Results in *Progress*, with a recommendation for each choice.

## Part 1. The Anchor's tow (rules v45)

- **The command** `tow { unitId, anomalyId, target, orbit? }`: the Anchor goes beside the sighting and
  pulls it toward `target` with the gravity tractor, bringing it to rest there; with `orbit` (another
  sighting's id) it brings it instead onto a round orbit about that sighting at the target's
  distance (so a towed companion feeds a core). It drains charge by strain, as Place does, lets go
  when empty, and stalls (`cant_hold`) when it can't hold. It reuses `tractor` (`world.ts:1776`):
  what it wants becomes "toward the target at up to 6 u/s, slowing to arrive" in place of "come to
  rest". `orbit` is refused where the core pulls harder than four fifths of what the tractor can give
  ("too close to X: it pulls harder there than the Anchor can"), beyond about 400 units of a
  heavyweight.
- **The new-command checklist:** `protocol.ts` (type and doc), `validate` and `apply`, an `Order` in
  `units.ts`, `orderView`, the ship status and help table in `hud.ts`, input in `controls.ts` (pick
  the sighting, then the point, as a move is aimed), a rebindable key in `keymap.ts`, the agent help,
  `docs/PROTOCOL.md`, README, tests. A tow refused on a negative weight? No: the Anchor's pull still
  pulls it (10a); only what Part 0 finds may limit it.
- **Rules version** 45, and a lab scenario (`tow`).

## Part 2. The Gravimeter's rim sounding (rules v46)

- **The command** `soundRim { unitId, direction? }`: the Gravimeter flies to just inside the edge in
  that direction (its own bearing out from the centre if none), comes to rest, then throws itself
  outward at its top speed, engines off, ranging its climb and fall back. The true highest point
  (caught between ticks, as it is stepped finer in the rim) gives the rim's height there, and so its
  depth that way, read out as an escape speed ±0.05 u/s; it then flies back in. It finds the rim by
  going there: where it is first dragged back outward, the rim begins.
- **What it reports:** a new `RimSounding` (direction, escape speed ± error, thin: "shallower than the
  rim's usual", under 39 u/s), where the rim begins that way, an event in words, kept in the logbook's
  Unseen tab beside the soundings, and on the map as a mark at the edge. It never names the galaxy's
  settings: only what the climb measured.
- **The checklist** as above; `GRAVIMETER` gains the throw's numbers. **Rules version** 46, and a
  lab scenario (`rim-sounding`).

## Part 3. The Mothership: built heavy, docking, carrying (rules v47)

- **The unit:** `mothership` in `UNIT_STATS` (weight 1,000, engines 4 u/s², top speed 12, hull 20, a
  charge spent by its engines' strain, as the Anchor's Place is, its size set here), the fleet's home, in Sector 01's starting fleet with the others undocked beside it. Its pull is its
  weight's, as the Anchor's is; the docs name it under the first invented premise.
- **Docking** (point 8): `dock { unitIds, mothershipId }` sends ships to it; on arrival each is docked:
  out of space, doing nothing, its weight added to the Mothership's. `undock { unitIds }` releases
  them beside it. A docked ship's card says so; the agent's view carries `dockedIn`. Orders to a
  docked ship are refused with the reason, except undock.
- **The checklist** for both commands; the HUD's fleet list shows docked ships under the Mothership.
  **Rules version** 47.

## Part 4. The ride and the flip (rules v48)

- **Ride** `ride { unitId, anomalyId, toward }`: the Mothership flies to the side of a sighting away
  from it toward `toward`, its hull 10 beyond the partner's surface, and lets the pair run: the
  sighting falls after it, it is pushed ahead, and the two speed up together at G × its weight ÷
  gap². Only a negative weight makes a pair: on a positive one the ride ends at once ("it doesn't
  push"), which a weighing would have told first. Its engines hold the gap, spending charge by the
  mismatch (a matched pair rides free); out of charge, the gap drifts and the ride ends.
- **Flip** `flip { unitId }`: it flies a half circle round its partner at the ride's gap, at 5 u/s,
  to the other side, and the pair slows for as long as it sped up (decision 31), then comes to rest,
  and the ride ends.
- **What it shows:** the pair's speed and the gap in the Mothership's card and the agent's view;
  events when a ride starts, the pair stops matching, a flip is done, it comes to rest.
- **The checklist** for both. **Rules version** 48; lab scenarios `ride` and `ride-flip`.

## Part 5. Docs and records

`README.md`, `docs/PROTOCOL.md` (four new commands, the rim sounding, docking), `docs/INSTRUMENTS.md`
(the rim sounding), `lab/README.md` (the new scenarios), the Ships page (`shipGuide.ts`: the Anchor's
tow, the Gravimeter's rim sounding, the Mothership), `CLAUDE.md`'s facts (the Mothership exists), the
brainstorm (choices made while building), the status and history, this plan to `done/`.

## Reused

`tractor` and Place's charge drain (`world.ts`), `weighStep`'s ranging from three positions and
`senseStep`'s drift (`world.ts`), `rimPotential`/`rimDepth` (`physics.ts`) only to check the sounding
in tests, `stalled`/`stall`/`holdCheck` for ships that can't hold, `steer`/`brake` (`units.ts`), the
lab's `partner` edit and pair scenarios for the ride's physics, `circularOrbit` (`labOrbit.ts`) for
the tow's orbit, `formationSlots` for undocking places, the soundings' Unseen tab for the rim
soundings.

## Verification

- `npm run check` at each part, its golden entry, and a 2-hour headless world against v44's time.
- **Part 1:** a light and a heavy sighting each towed to a point and brought to rest; towed onto an
  orbit round a core, it stays (and feeds it); charge drains by strain and it lets go when empty; a
  tow it can't hold stalls with its warning; refused only where it should be.
- **Part 2:** at full depth and at a thin place's centre the reading falls within its error of the
  truth; a thin place is called thin; nothing it sends names a hidden setting (the leak test's style).
- **Part 3:** docked ships leave space and add their weight; undocked ones come back beside it; orders
  to a docked ship are refused; a saved game replays the same.
- **Part 4:** a matched pair rides, a mismatched one drifts (or is held, per Part 0); a flip slows
  it to rest; a ride on a positive weight ends at once; every number finite; the totals book closes.
- **In the browser** (game-test, `verify-in-browser`): each order from the HUD and the agent API, the
  rim sounding's mark, the docked list, a ride and a flip in the lab; screenshots where the pane shows.

## Commits (each when you say so)

| Part | What |
|---|---|
| Plan | this plan into `design/`, with Part 0's measurements and choices (e566ce7) |
| 0 | the measurements and your choices, this plan revised (documents only; with the plan, e566ce7) |
| 1 | the Anchor's tow (rules v45, d1139c2) |
| 2 | the Gravimeter's rim sounding (rules v46, ccc5d06) |
| 3 | the Mothership, docking (rules v47, 63f4eda) |
| 4 | the ride and the flip (rules v48, 2748d58) |
| 5 | docs and records, and the close (0235e20) |

## Progress

(Notes per part go here as each is built.)
- **Part 0, measured 2026-11-28** (throwaway scripts; Sector 01's laws). Your choices are asked at the
  end of each item.
  - **The tow.** The gravity tractor pulls at most G × 250 ÷ (radius + 25)²: 0.104 u/s² on a light
    sighting (radius 24), 0.072 on a heavy one (34), whatever it weighs. Measured with Place stopping
    a moving sighting (the tow's braking half):
    - light (57): from 4 u/s, at rest in 53 s, 137 units on, 13% of a charge; from 8 u/s, 92 s, 422
      units, 32%;
    - heavy (13,027): from 4 u/s, 71 s, 183 units, 59%; from 8 u/s, the charge runs out with it still
      at 1.8 u/s. Holding beside a heavy one strains its engines by half, so heavy tows are short hops
      (about 200 units a charge), light ones go far (1,000 units in about 3 minutes, topping 10 u/s).
    - **Into orbit:** a 13,027 core pulls harder than the tractor nearer than about 350 units (0.58
      u/s² at 150, 0.11 at 350, 0.04 at 600), so the Anchor can't hold a companion still close in. It
      can bring one to a point farther out moving at round-orbit speed (6.1 u/s at 350, 4.7 at 600,
      3.6 at 1,000), which the refill counts.
    - **I recommend:** tow any sighting (cost by weight, as measured); a top tow speed of 6 u/s, so a
      light one always stops within a charge; `orbit` allowed only where the core's pull is under
      four fifths of the tractor's (beyond about 400 units of a heavyweight), refused nearer with the
      reason.
  - **The rim sounding.** A throw at 20 u/s from the edge climbs 4.3 units at a thin place's centre
    and less at full depth, and is back in under a second (8 ticks). Read at the true highest point
    (caught between ticks, as ships are stepped 128 times a tick in the rim), the depth comes out as
    the escape speed exactly (31.77 at a thin place, 40.0 at full depth); a parabola through the
    three highest ticks gives it to 0.04 u/s; the highest tick alone to 0.35. Of 400 random
    directions, 75 read shallower than 39.5 (the three thin places): about one sounding in five
    lands in one. The trip from the centre at 20 u/s takes about 3 minutes.
    - **I recommend:** read the true highest point, report the escape speed with an error of ±0.05
      u/s (the ranging), and call a reading under 39 "a thin place"; it also says where the rim begins
      that way (found by going there).
  - **Pairs and weights.** A free pair, 80 apart at rest (a ring of 5 and its opposite):
    - matched: the gap holds exactly, and it passes 52 u/s at 30 s, 77 at 60 s, 92 at 2 minutes;
    - the positive lighter by 1%: the gap grows 80 → 115 in 2 minutes; by 2%, to 157; by 5%, 289; by
      10%, 480 (the drive fades as it parts);
    - the positive heavier by 1%: the gap closes 80 → 55; by 2%, 40; by 5% or more they meet and pass
      through, swinging back and forth and losing the drive.
    - So a free pair holds for about two minutes within 1 to 2%. Docking moves the Mothership's weight
      by at most about 270 (the Anchor 250, the rest 1 to 8 each), while negative partners weigh 17
      to 140 (light, three in four) or 5,400 to 20,100 (heavy): a fixed weight would ride almost
      nothing.
    - **I recommend:** its engines hold the gap. The pair then speeds up at G × (the Mothership's
      weight) ÷ gap², whatever its partner weighs, and holding costs charge in proportion to the
      mismatch, G × |difference| ÷ gap²: a matched pair rides free. Docking carries the fleet and trims
      the mismatch.
  - **The Mothership's weight** (hull 20; engines holding the gap; across a 7,000-unit galaxy,
    flipped halfway):

    | Weight | Pull on a ship 50 out | Light partner: speeds up / engines | Heavy partner: speeds up / engines | Across |
    |---|---|---|---|---|
    | 250 | 0.10 u/s² | 0.09 / 0.07 forward | 0.06 / 3.1 braking | 10 min, top 24 u/s |
    | 500 | 0.20 | 0.17 / 0.15 | 0.12 / 3.1 | 7 min, 35 u/s |
    | 1,000 | 0.40 | 0.34 / 0.32 | 0.24 / 2.9 | 5 min, 49 u/s |
    | 2,500 | 1.0 | 0.86 / 0.84 | 0.61 / 2.6 | 3 min, 77 u/s |
    | 5,000 | 2.0 | 1.7 / 1.7 | 1.2 / 2.0 | 2 min, near light |
    | 10,000 | 4.0 | 3.4 / 3.4 | 2.4 / 0.74 | 1.5 min, near light |

    - **I recommend 1,000:** its pull stays well under every ship's engines (the Witness Frame's are
      6), it rides the common light partners for about a tenth of its engines, and crosses the galaxy
      in about 5 minutes; a heavy partner needs most of its engines to brake. Engines 4 u/s², top
      speed 12, hull 20, a charge like the Anchor's (minutes of full thrust; set in Part 3).
  - **The flip.** Matched, the two feel no pull on each other as they move (each speeds up alike), so
    flying round its partner costs only the turn: at gap 54 and 5 u/s sideways, 0.46 u/s² for 34 s.
    A mismatched pair adds its holding thrust. Flipped halfway, a ride comes to rest as far again
    (symmetry), so a ride across the galaxy ends inside it. At the rim, a ride too fast to turn back
    loses its partner (a sighting past the rim faster than its escape speed leaves); the Mothership
    is not removed, coasts on, and can fly back in (the rim is downhill inward). Slower, both are
    turned back.
    - **I recommend:** flip flies a half circle round the partner at the ride's gap at 5 u/s.
  - **Your choices (2026-11-29): "Yes, all five"**, as recommended; the parts above are revised to
    match, and the brainstorm records them.
- **Part 1, done 2026-11-29 (rules v45, golden `b44e7c59`, commit d1139c2):** the Anchor's tow.
  - **How it is built:** the tow is the Anchor's Place with a destination (`Tow` on the stabilize
    order; the view shows it as `type: 'tow'` with its `target`, and `orbitOf`), so travel, holding,
    the charge drained by strain, crews and stalls are all Place's own. `tractor` aims for the tow's
    velocity in place of rest (`towAim`); `towDone` ends it.
  - **Changed while building:**
    - **Braking:** correcting the speed over Place's 10 s braked too late, and a tow overshot and
      swung to and fro until its charge ran out. Now it gives the approach's braking outright, corrects
      over 4 s, and counts on 0.6 of the tractor's strongest pull (its swing round to the braking side
      takes about 13 s). Within 6 units and under 1 u/s it hands over to Place, which stops the
      sighting within a few units and holds it (the tow's brisker hand swung a short tow across its
      target).
    - **Into orbit, letting go:** released at the Anchor's hovering distance, its own pull (250 at 75
      units out-pulls a 13,000 core at 600) threw the new orbit off (600 → 334 to 629). Once on the
      orbit for 5 s it now circles out, still correcting, lets go at about 400 units, and moves 400 out
      of the orbit's plane so the sighting doesn't come round past it.
    - **Too close for an orbit:** about 530 units from a 13,000 core (`orbitShare` 0.45 of the
      tractor's strongest pull), not the 400 you chose: at 500 the charge ran out before it settled,
      while 520 and 560 worked. Nearer is refused with the reason. **You accepted it (2026-11-29).**
    - **The core's weight is the player's:** `orbit` needs the core weighed above zero ("weigh it
      first: an orbit's speed comes from its weight"); the orbit's speed and the too-close limit use
      the weighed value, so nothing reads a hidden weight (a test weighs a core light and the limit
      comes in).
  - **Measured as built** (Sector 01's laws): a light 24-cell towed 600 units arrives in about 3
    minutes at 6 u/s with two fifths of its charge left, 100 units in 77 s; a heavy ring of 5 runs the
    charge out about 190 units into a 200-unit tow (a short hop, as Part 0 had it). Into orbit round a
    weighed ring of 5: at 520, 560, 600 and 900, the first whole orbit after letting go stays within
    about 7 to 9% (600: 528 to 612); at 1,200 it spreads (890 to 1,271), the idle Anchor's own pull on
    the core over a 38-minute orbit. The companion counts for the refill. No cost in speed (a 2-hour
    world times the same as the last commit's, run back to back).
  - **Input:** the Anchor card's **Tow** button and the **Y** key (rebindable): with the Anchor with
    a sighting, aim where to take it (the lab's `aimPoint`); with another sighting selected, the tow
    puts it in orbit round that one, as far out as the click. The help table and the agent help say
    so; `docs/PROTOCOL.md` and the README have the command (Part 5 fills the rest).
  - **Tests:** new `tests/tow.test.ts` (7): to a point (arrives, at most 6 u/s, Place stops it within
    10 and holds it); the view while under way; a heavy one costs more than twice the charge; setAnchor
    ends a tow; refusals; into orbit (unweighed, below zero, too close, itself, a lighter weighing moves
    the limit); a companion put on a round orbit at 600 stays within 0.8 to 1.15 of it and counts.
    The lab scenario `tow` (a light sighting towed 600 and held, the Anchor still holding). 769 tests.
    **In the browser** (game-test, lab sandbox): a tow ordered through the agent API shows as
    `tow` with its target, the Anchor's card has its Tow button, the agent help has the command; no
    console errors. The pane was hidden, so the aiming by click and the card's live text weren't seen.
- **Part 2, done 2026-12-02 (rules v46, golden `4b321416`, commit ccc5d06):** the Gravimeter's rim
  sounding.
  - **The order** `soundRim { unitId, direction? }`: out along the way given (its own bearing out from
    the centre if none) until it feels the rim pull it back (over 1 u/s²), back to rest 20 inside,
    then a throw outward at its top speed (20; at most 0.6 of the rim's law's escape speed, so it never
    leaves), engines off, stepped finely in the rim as every ship is. It gives up after 20 minutes out
    with no rim ("found no rim that way").
  - **The reading** (`rimReading` in `world.ts`): at the true highest point it has climbed by the
    throw's energy, (γ − 1)c², to where the rim's height is that, and the pull it feels there is the
    rim's slope. By the rim's law (a smootherstep across its width), the ratio of the two fixes how
    far across it climbed, and from that the depth and where the rim begins. **Chosen while
    building:** no threshold for "where it begins" (one would have biased it by about 1.5%); the
    highest point and the pull there are enough. Measured: exactly the truth at the rim's start
    (500 and 3,500) and its escape speed (31.77 at a thin place's centre, 40.00 elsewhere); reported
    ±0.05 u/s; under 0.975 of the law's escape speed (39 for the game's 40) is a thin place. From the
    centre of Sector 01 a sounding takes about 3 minutes, from a galaxy of 500 about 30 s.
  - **What it sends:** a `RimSounding` (direction, where the rim begins and the point, escape ±
    sigma, thin, the throw's speed and how far it climbed) as a `rimSounding` message and in the
    resync; an event in words; the logbook's Unseen tab has a section "The rim" (each with Show on the
    map); the map marks each with a ring where the rim begins, facing out, amber at a thin place. It
    never sends the rim's width, depth or thin places' directions (a test checks).
  - **Input:** the Gravimeter card's **Rim** button and the **U** key (rebindable): aim the way, out
    from the centre through the point clicked. Help, agent help (`rimSoundings()`), PROTOCOL and README.
  - **Tests:** new `tests/rimSounding.test.ts` (5): at a thin place's centre and at full depth the
    reading is within its error of the truth and where the rim begins within 0.5; with no way given,
    its own bearing; only what the climb measured is sent, in words; the view while under way;
    refusals (not a Gravimeter, no way, not a number, no rim). The lab scenario `rim-sounding` (two
    Gravimeters, two ways). 775 tests. **In the browser** (game-test, lab `rim-sounding`): both
    soundings came back (39.42; 36.86, a thin place), the Unseen tab lists them under "The rim" with
    their words, the Gravimeter's card has its Rim button; no console errors. The pane was hidden, so
    the rings on the map and the aiming by click weren't seen.
- **Part 3, done 2026-12-02 (rules v47, golden `cbb551df`, commit 63f4eda):** the Mothership and
  docking.
  - **The unit:** `mothership` (weight 1,000, built heavy; engines 4 u/s², top speed 12, hull 20; it
    sees 150 out and carries no instrument). It starts in Sector 01's fleet at (0, −12, 150), about
    120 units behind the Anchor, and in the lab's `game` scenario. It pulls as every ship does (G ×
    weight): 0.87 u/s² at 34 units, so a ship parked right beside it shows a strain of 14%, and 0.4
    at 50.
  - **Changed from the plan:** its charge moves to Part 4, where holding the ride's gap first spends
    it; nothing in Part 3 would use it.
  - **Docking:** `dock { unitIds, mothershipId }`. Each ship flies alongside, moving at the
    Mothership's pace, and docks once it is within 4 units of the hull and slower than 3 u/s against
    it (`DOCK`). A docked ship:
    - is out of space: it has no body, isn't drawn and can't be picked;
    - adds its weight to the Mothership's in every pull (`massOf`) and rides with it;
    - sees nothing: no finding, no faint signals, and it doesn't count as watching a sighting change;
    - takes no order but undock ("Witness Frame is docked in Mothership: undock it first"), and can't
      be beamed to or followed;
    - a ship following one that docks stops ("stops following: … docked").
  - **Undocking:** `undock { unitIds }` brings them out round it in formation places, clear of its
    hull and of the others, at its velocity.
  - **Seen while building:** a light sighting that weighs below zero chases a Mothership brought
    beside it (Part 4's pair). In the negative-weight leak test the whole fleet flew in: the sighting
    fell through the Mothership at about 10 u/s and was flung past, and the weighing hadn't finished
    when it faded. That test now leaves the Mothership behind. Worth knowing in play: moving the whole
    fleet beside a sighting that weighs below zero sets it moving.
  - **Input and view:**
    - the Mothership's card has **Dock** (for the selected ships) and **Undock all**;
    - the **O** key (rebindable) docks the selected ships in the nearest Mothership, or undocks the
      selected ships that are docked;
    - docked ships' cards sit under the Mothership's, dimmed and indented, reading "Docked in
      Mothership"; a ship on its way reads "Docking in Mothership";
    - keys that act on the selection (hold, an instrument on a sighting) skip docked ships;
    - on the map it is a square in a square; in space, a long hull with a hangar ring;
    - `getView()` carries `dockedIn`; also the agent help, the help table, a Ships page for it,
      PROTOCOL and the README.
  - **Tests:** new `tests/dock.test.ts` (8):
    - ships dock, leave space and add their weight;
    - a docked ship rides along, and sees nothing (a docked Witness Frame doesn't find a sighting 300
      out; a free one does);
    - undocked ships come out beside it, clear of it, moving with it;
    - refusals, and a follower that stops;
    - a ship docks only within reach and slowly;
    - Sector 01 starts with it, and a save with docking and undocking replays the same.

    783 tests in all.
  - **Speed:** a 2-hour world runs in about 6.9 s against 6.35 s at the last commit (twice each, back
    to back). That is about 8% slower, for one more ship, and the world differs slightly (68
    sightings against 66: arrivals keep clear of the ships).
  - **In the browser** (game-test, a fresh world):
    - the Mothership is in the fleet and in the scene;
    - its card's Dock button and the O key docked the Flow Probe and the Witness Frame, and their
      cards moved under it as docked;
    - a move ordered to a docked ship was refused with its reason;
    - O undocked one ship and Undock all the other, 29 and 34 units out;
    - no console errors.

    The map icon wasn't seen.
- **Part 4, done 2026-12-02 (rules v48, golden `c0f01ca4`, commit 2748d58):** the ride, the
  flip, and the Mothership's charge.
  - **The charge** (`MOTHERSHIP`): a full one gives 300 s of full thrust holding a ride's gap. It
    refills in 240 s while not riding, and a ride needs 0.1 to start. It drains by the engines' strain
    while riding, flipping and slowing. Measured over a minute of riding: a light partner (−57) costs
    about 0.026, a heavy one (−13,027) about 0.16. A 5,000-unit ride costs about 4% (light) or 65%
    (heavy).
  - **The ride** `ride { unitId, anomalyId, toward }`:
    - It flies to its place beyond the sighting toward the point, going round the sighting by halves
      if it starts on the wrong side (it never passes through it).
    - It parks with its hull 10 beyond the sighting's surface (a gap of 54 for a 24-cell), and the
      pair speeds up at G × 1,000 ÷ r², as measured tick by tick.
    - The gap holds within about 10%: 54 at first, about 58 near 40 u/s.
  - **The flip** `flip { unitId }`: a half circle at the gap at 5 u/s, 34 s for a 24-cell.
  - **Changed while building:**
    1. **A ride needs your own weighing below zero,** in place of "on a positive one it ends at
       once". As with the tow's orbit, only what the player knows decides (pillar 5). It is also
       refused if, by that weighing, the push would take more than 0.9 of the engines at the gap.
    2. **The flip throws the pair sideways.** Its pull sweeps round one side, about 2GM ÷ (gap × 5),
       so 7 u/s for 1,000 at 54. Flipped at halfway, the pair came to rest 740 units off a 2,000-unit
       line. Now, riding and slowing, the Mothership leans its place off the line to bring the pair
       back onto it: at most half its pull, its bearing turning at most 0.1 rad/s so the place never
       jumps. Slowing, it brakes against the pair's whole motion.
    3. **Letting go:** slow enough that backing away takes off the rest. Its pull goes on slowing the
       sighting as it backs away, so it works out that speed from its own weight, engines, top speed
       and the gap, and backs away 400. The sighting ends at 0.07 to 0.17 u/s; the parked
       Mothership's pull then draws it in slowly (0.2 to 0.5 u/s a minute later).
    4. **The countdown:** the card says "flip in N", then "flip now". N allows for the coast through
       the half circle at speed, and for the slowing distance at the gap as it is, with relativity:
       c² ÷ a × (γ − 1). "Flip at halfway" overshot by the flip's coast (860 units on a 2,000-unit
       ride) and by about 8% from relativity.
  - **Measured** (flipping on the countdown, light and heavy partners):

    | Ride | Comes to rest along the way | Across it |
    |---|---|---|
    | 1,000 | 1–3% past | about 225 |
    | 2,000 | 5–6% past | about 230 |
    | 5,000 | within 2% | about 50 |

    Top speed on a 5,000-unit ride: 37 u/s (light), 31 (heavy); about 5 and 6 minutes.
  - **Found, for you** (brainstorm › *Open*): with the engines holding the gap, a light partner is
    nearly a passenger. The Mothership's engines give 0.32 of the pair's 0.34 u/s², and its weight
    drags the sighting along by gravity. A sighting weighing above zero could be towed the same way
    for about 10% more charge, so refusing a ride on one is a rule we chose, not physics.
  - **Input and view:**
    - the Mothership's card has **Ride** (with a sighting selected, then click the way) and **Flip**;
      the **I** and **P** keys (rebindable) do the same;
    - its status reads "On its way to ride …", "Riding with … · 15.5 u/s · flip in 1735", "Flipping
      round …", "Slowing with …", "Backing away from …"; its bar is its charge;
    - the view's `order.ride` has speed, gap, from, toGo and flipIn; events of type `ride`;
    - also the help table, agent help, the Ships page, PROTOCOL and the README.
  - **Tests:** new `tests/ride.test.ts` (5):
    - the pair speeds up at G × M ÷ r², the gap held, past its top speed;
    - flipped on the countdown, light toward +x and heavy toward −z, it comes to rest within 6% along
      and 150 across, nearly still, and backs away clear; the four events in order;
    - charge: a heavy partner costs over 4 times a light one; out of charge the pair parts, and it
      refills;
    - refusals (unweighed, above zero, too heavy, not a Mothership, at the sighting, low charge, flip
      at each wrong time, docking while riding);
    - from the wrong side it goes round without passing through.

    New lab scenarios `ride` and `ride-flip` (a Gravimeter weighs first). 790 tests in all.
  - **Speed:** a 2-hour world runs in about 6.7 s, the same as at the last commit (twice each, back
    to back).
  - **In the browser** (game-test, lab `ride`):
    - the Mothership's card read "Riding with Anomaly α · 15.5 u/s · flip in 1735", with its charge
      bar and its Dock, Undock all, Ride and Flip buttons;
    - its Flip button turned it to "Flipping round Anomaly α";
    - the chronicle has the ride's events; no console errors.

    The aiming by click (Ride, then a point) and the help table weren't checked.
- **Part 5, done 2026-12-02 (commit 0235e20):** docs and records, and the close.
  - **Docs:** `docs/INSTRUMENTS.md` has the rim sounding; `docs/PROTOCOL.md` has rim soundings, the
    tow's view and the Mothership (docking, charge, the ride's order and events); `lab/README.md` has
    the four new scenarios.
  - **The Ships page:** the Anchor's page gained the tow, and the Gravimeter's the rim sounding. The
    Mothership's had a wrong fact ("weighs as much as a light sighting"): it now says 1,000, and gives
    its charge. The Anchor's page no longer calls it the one ship built heavy.
  - **Elsewhere:** `CLAUDE.md`'s first invented premise names the Mothership as built (a fact). The
    `ride` and `ride-flip` scenarios gained checks (the sighting passes a quarter of light speed;
    flipped, it ends under 0.3 u/s). 793 tests.
  - **Records:** the brainstorm records what was decided while building, and the light-partner
    finding is in its *Open* list. The status is rewritten, the history has its entry, and this plan
    is in `done/`.
