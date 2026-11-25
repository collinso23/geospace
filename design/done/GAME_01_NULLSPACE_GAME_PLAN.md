# Build order step 9b: Nullspace in the game (rules v37)

> **Status (2026-11-25): done.** Approved by the operator the day it was drafted (2026-11-24); built,
> playtested and closed on 2026-11-25.
> This file is the only copy (its draft under `~/.claude/plans/` was retired) and takes the
> progress notes (*Progress*, at the end). Step 9a's plan (`design/done/GAME_01_NULLSPACE_PLAN.md`) and the brainstorm's *Nullspace in the
> lab, step 9a* hold the background.

## Context

Step 9a put a hidden second layer, Nullspace, in the force lab: its bodies pull each other and push
ours, equal and opposite. 9b brings it into the game. Rare hidden sightings arrive, sending nothing
to any ship's senses. They're found only by what they do, and the Gravimeter gets a way to read
that. This is the step where the game learns to look for what can't be seen, the way Neptune was
found from Uranus's drift (Le Verrier, 1846).

**What you agreed (2026-11-24), numbered as in our list:**
1. Rare Nullspace sightings in play: at most one alive, the first some minutes in.
2. Fully hidden: nothing in any message, view or the agent API, with a test that nothing leaks.
3. The Gravimeter's `sense` order: drift with engines off, measure the pull, take away what the
   known masses give; what's left is an arrow.
4. A fix: two soundings crossed, a third to confirm. It gives where the body is, about how heavy,
   and whether it pulls or pushes. A push names Nullspace.
5. Field notes, a companion line, the docs, rules v37, the golden entry and a playtest.
6. **Dropped on new evidence (your answer today):** counting a slow turned-back pass as a tidal
   pass. Measured at game weights, a pass at sighting speeds (up to 10 units/s) heats by about a
   thousandth of a percent at most, far below what counts as a change (5% faster motion or 1%
   heavier). A slow encounter barely heats (real physics), and a heavy hidden body turns a sighting
   back thousands of units away. Tides stay as they are. A visible sighting is heated by a hidden
   one only in a fast pass, which today's check catches.
7. Fast clocks are shown: "clock N% fast", by the same rule as slow ones.
8. Refusals never give away a sign or a layer.
9. A Nullspace arrival may land on a Realspace sighting. The spawner doesn't keep the layers apart
   (built in 9a).
10. Two clues kept on purpose: a weighing's "other masses pulled there too", and a visible
    sighting heated by a hidden one (rare, per item 6).

**Where a fix lives (your answer today):** an **Unseen** section in the logbook lists soundings and
fixes, and the map draws a marker for each fix with its error. Neither counts in "completed of
seen".

**Not in 9b:** negative weight in our own layer (not agreed; it would come with step 10's crossing).
So the Anchor runaway and the two refusals on a negative weight stay as 9a left them, and the game
can't reach them. "Weighing with a sign" shrinks: every sighting you can weigh has positive weight,
and the sign appears only in a fix.

## Part 0. Measure first (throwaway scripts, nothing kept)

Before any numbers are fixed, run Sector 01 with a candidate Nullspace life, over 8 seeds for 60
minutes each. The candidate: at most 1 alive, none at the start, a new one every 10 minutes on
average, the same lifetime, zone, arrival speeds and keep-clear distances as Realspace's.
- **The heavyweights:** how hard a hidden ring flow (weight up to about 18,000) pushes visible
  sightings and ships, and whether any visible sighting is driven into the edge wall during a hidden
  body's life. **Rule for choosing:** if none is, Nullspace draws from the full recipe. If any is,
  it leaves out the heavyweights (the chaotic flows). The Progress note gives the numbers either way.
- **`sense`'s numbers:** the leftover pull a hidden body leaves 200, 500, 1,000 and 2,000 units
  away, against what visible sightings give there. From that, choose the drift time and the
  instrument's floor (the smallest leftover it can tell apart from zero). The aim: a heavy hidden
  body reads clearly from 1,500 units, a light one from about 200.
- **The fix's time window:** how far a hidden body drifts in a few minutes, which sets how far apart
  in time soundings may be and still cross.
- **The first hidden arrival:** that tick's cost in the game (it was 230 ms in the lab).

## Part 1. Hidden sightings in the game (rules v37)

- **Spawning** (`src/content/sector01.ts`, `src/sim/world.ts`):
  - `SECTOR_01` gets a `nullLife` (the values Part 0 chose).
  - `world.ts` lets a game sector have a Nullspace spawner: the `sector.lab` checks in the
    constructor (line 311) and in `nullLife()` (line 342) go. It still pauses while the push is 0.
  - Its source is built at load, as Realspace's is (line 309), not at its first arrival
    (line 1182).
  - The lab's "game values" (`gameSpawnSettings()` in `src/sim/labSpawn.ts`) now include the
    Nullspace group.
- **Hidden** (already mostly true; this part makes sure, and tests it):
  - Snapshots leave out undetected Nullspace sightings and their faint signals
    (`visibility.ts:107`).
  - A game world refuses a hidden id word for word as an unknown one (`world.ts:476`).
  - Events about sightings fire only for found ones.
  - New `tests/nullHidden.test.ts`: a game sector whose hidden sighting arrives early, run with
    orders, collecting every server message, snapshot and command result. It checks that:
    - no hidden id, no `null-` id and no word "Nullspace" appear before a fix names it;
    - event, observation, discovery and entry ids run on with no gaps;
    - no signal points at a hidden body, and the logbook counts are as without one;
    - a command naming the hidden id is refused exactly as an unknown id is;
    - the save file carries nothing of it.
- **Fast clocks:**
  - The ship view sends `clock` when it is 0.99 or less, or 1.01 or more (`visibility.ts:93`).
  - The HUD's `withClock` (`src/client/ui/hud.ts`) adds "· clock 2% fast (something pushes here)".
    Only a push from a hill makes a clock run fast, so that's the honest reason.
  - `noteLight` notes the first fast clock at work, which unlocks a field note on the Forces page
    and a companion line (`fieldGuide.ts`, `companionLines.ts`, `companion.ts`).
  - The agent help says so too.
- **Weighing's words:** "other masses pulled there too" becomes "other masses pulled or pushed
  there too" (`world.ts:1582`). A push called a pull is a small untruth (pillar 2). The words are
  the same for every weighing, so they give nothing away.
- **Refusals (item 8):** in a game world none names a layer or a sign. The negative-weight refusals
  stay, reachable only in the lab. The leak test covers it.
- **Rules version:** `RULES_VERSION` 37, and the golden entry once nothing else fails.

## Part 2. The Gravimeter's `sense` order (the new-command checklist)

**Charter:**
- It is an order on an existing ship, since sounding is already the Gravimeter's job.
- It is grounded in how gravity is really mapped: by tracking a spacecraft in free fall (GRAIL,
  GRACE) and taking away the known masses' pull (Le Verrier).
- It costs the drift time and the Gravimeter's time, and the ship falls off where it was.
- The reading is only an arrow; the rules' deduction (Part 3) uses nothing but your own soundings.

**How it works:**
- `{ type: 'sense', unitId, target? }`: fly to `target` (where it is now if left out), come to rest
  there, cut the engines and drift for the chosen seconds, on its own clock.
- Each tick it ranges its own acceleration from three positions in a row (as `weighStep` does) and
  takes away what the **known** masses give there and then:
  - every found sighting with a weighing, at its weighed value;
  - every ship, at its known weight;
  - the edge's wall.
- **Not taken away:** found sightings with no weighing. The reading lists any within a fixed
  distance, "A-3 isn't weighed, so its pull is in this too", decided by distance only so it hints
  at no weight.
- **What's left, averaged, is the reading:** a direction, a size, and an error. The error combines
  the instrument floor with each weighing's own ± as it carries to that point (G·σ/r²).
  - Less than twice its error: "the known masses explain the pull here".
  - Otherwise: an arrow, "an unexplained pull of 0.004, 4 times its error, that way". From one
    sounding, pull and push can't be told apart, and the words don't pretend they can.
- **Honest consequence:** a visible sighting nobody has found yet leaves a pull too. A sounding can
  point at it, as Uranus pointed at Neptune.

**Files:**
- **Protocol** (`src/shared/protocol.ts`):
  - the `sense` command, with its doc comment;
  - a `Sounding` type: id, tick, ship, place, seconds, the leftover pull, its error, and the
    unweighed sightings it couldn't account for;
  - `{ kind: 'sounding' }` messages;
  - a `drifting` order phase.
- **The sim:**
  - an `Order` and `GRAVIMETER.sense` constants (`src/sim/units.ts`);
  - `validate` and `apply` (a Gravimeter; a target of three finite numbers inside the edge) and the
    drift step (`src/sim/world.ts`);
  - `orderView` (`src/sim/visibility.ts`).
- **The client:**
  - the ship status, the help table, and a **Sense** button on the Gravimeter in the fleet panel,
    with a tooltip (`hud.ts`);
  - a rebindable key (`keymap.ts`, `controls.ts`);
  - an arrow drawn at each sounding, fading with age (`src/client/render/overlays.ts`);
  - soundings in the store;
  - `soundings()` and the help in `agentApi.ts`.
- **Tests** (`tests/sense.test.ts`):
  - beside a hidden body the arrow points away from it, at the expected size, within its error;
  - nothing hidden: "explained";
  - an unweighed sighting nearby is listed;
  - an unfound visible sighting gives a pull;
  - the refusals hold.

## Part 3. The fix and the Unseen list

- **The deduction** (`src/sim/unseen.ts`, new): a pure function of the player's own soundings, which
  never reads the world.
  - It fits one point mass to the soundings inside the time window: where it is, and its signed
    pull strength.
  - Two soundings that cross give a **fix**. A third whose arrow matches the fix, within its error,
    makes it **confirmed**. One that doesn't: "readings disagree: more than one unseen mass, or it
    moved".
  - A push names Nullspace: "a body in Nullspace, about W, as of 3 min ago". In this game nothing
    in our own layer weighs below zero, so a push can come only from there. If step 10 brings
    negative weight, this wording changes.
  - A pull: "an unfound mass, about W: look there".
- **The view:** the snapshot gains `unseen` (fixes): the player's own ids (`unseen-1`, never a
  hidden id), as-of tick, place and its error, weight ± error, pull or push, fix or confirmed, and
  which soundings made it.
- **The client:**
  - the logbook's **Unseen** section lists soundings and fixes, with ages in their tooltips;
  - the map draws a marker for each fix with its error sphere;
  - neither counts in "completed of seen".
- **Field notes** (Forces page): the first unexplained sounding ("Something unseen"), and the first
  confirmed push ("Nullspace"). A companion line for each.
- **Tests** (`tests/unseen.test.ts`):
  - the fit finds a hidden body's place and weight within the error it states;
  - a pull from an unfound sighting gives a pull fix;
  - two hidden masses give "disagree";
  - the function's inputs are only soundings.

## Part 4. Docs, records, playtest

- **Docs:**
  - `README.md`; `docs/PROTOCOL.md` (sense, soundings, `unseen`); `docs/INSTRUMENTS.md` (the
    Gravimeter's sounding);
  - the logbook's Ships page (`ui/shipGuide.ts`);
  - `lab/README.md` (the game now has Nullspace).
- **`CLAUDE.md`, a fix to a stale fact:** the premise line says "the lab has both, the game neither
  until step 9b". It becomes "the game has Nullspace since step 9b; negative weight not yet". The
  physics line changes the same way.
- **The brainstorm:** 9b's decisions (items 1 to 10 as agreed, item 6 dropped with its numbers);
  the technical guide's step 9 section marked as replaced by this plan.
- **Close:** after your playtest, the `close-step` skill.

## Reused

- **The spawner:** `SightingSource`, `startSpawning`, `spawnDue`, `makeSource` (`world.ts`,
  `lifecycle.ts`), all Part 3 of 9a.
- **Pulls:** `accelAt`, `layerFactor`, `wallPush`, `relativeClock` (`src/sim/physics.ts`).
- **The ranging:** the three-position pattern and the "other masses" ratio, from `weighStep`
  (`world.ts:1504`).
- **The clock line and its companion tip:** `withClock` (`hud.ts`), `LINES.slowClock`,
  `noteLight`.
- **Field notes:** the `light-1` and `tides-1` notes' pattern (`src/sim/fieldGuide.ts`).
- **Tooltips:** `tip()` and `button()` (`ui/framework/tooltips.ts`); the reading-age tip
  `ageTip` (`ui/readingNotes.ts`).

## Verification

- **Part 0's numbers** are in the Progress note before Part 1's values are set.
- **`npm run check`** after each part.
  - Part 1 brings v37 and its golden entry.
  - Parts 2 and 3 only add a command: a save without `sense` replays the same, so they stay at
    v37. If a check shows otherwise, the version goes up again with its own entry.
  - `npm run build` works, and the built game carries no lab code.
- **`npm run probe`** on Sector 01 with Nullspace, reading how the visible sightings move.
- **Browser** (`verify-in-browser`, `game-test` on 5174, my own tab):
  - **In the lab's Realspace view** (as the game shows it): place a hidden body, send the
    Gravimeter to sense in three places, and check the arrows, the Unseen list, the fix marker,
    "Nullspace" named on confirmation, and a fast clock beside it.
  - **In the game tab:** no console errors, and nothing hidden in `geometrica.getView()`.
  - Then one screenshot; my tab closed, the test server stopped, and your tab and server never
    touched.
- **Then your playtest.**

## Commits (each when you say so)

1. Part 1 (v37).
2. Part 2.
3. Part 3.
4. The docs and the records.

Nothing is pushed.

## Progress

- **2026-11-24:** approved; Part 0 (measurements) begun.
- **Part 0, measured 2026-11-24** (Sector 01, 8 seeds × 60 minutes, each beside the same world
  without Nullspace; candidate life: at most 1 alive, none at the start, one every 10 minutes on
  average, Realspace's lifetime, zone, arrival speeds and keep-clear distances):
  - **Arrivals:** 5 or 6 hidden sightings an hour, the first at 7.5 to 11.7 minutes. 10 of 46 were
    heavyweights (chaotic flows, weight 3,200 to 20,700); they moved 270 to 2,550 units in a life
    (0.5 to 8 units/s).
  - **The heavyweights stay (the rule's first branch).** Visible sightings reached the edge wall 3
    times in 8 hours with Nullspace and 2 times without; fast falls through heavy visible flows do
    that anyway. One of the 3 was during a hidden body's life (seed 3, a triad flow at 42 minutes),
    but hidden pushes gave it 0.01 units/s in all and it never came within 769 units of one: its
    path changed by chaos, after an earlier heavy hidden ring had moved other sightings. Hidden pushes
    gave a single visible sighting at most 1.7 to 6.9 units/s over a run (full recipe) against 0.03
    to 0.26 without the heavyweights, where a hidden body is barely felt at all.
  - **Ships:** strain unchanged (at most 0.04 to 0.10); idle clocks at most 0.12% fast. A clock 1%
    fast needs a ship within about 180 units of the heaviest hidden body: rare, and real.
  - **Tides across the layers:** 1 in 8 hours (full recipe), all fast passes; clue 10 happens, rarely.
  - **`sense`'s numbers:** a hidden body pushes M/r² (G = 1): the heaviest about 0.0013 to 0.007
    units/s² at 1,500 units, a light one (16 to 231) 0.0004 to 0.006 at 200. Chosen: a **10 s drift**
    (at 20 s a ship beside a heavy flow falls 400 units) and a **floor of 0.0003 units/s²**, so a
    reading counts at twice its error (0.0006): the heaviest read from beyond 2,000 units, a light one
    from about 250. A good weighing's ± (0.5%) adds about 0.0001 at 1,000 units from the heaviest
    visible flows; a weak one can dominate, and the reading says so.
  - **The fix's window: 180 s.** A hidden body moves 100 to 300 units in that time (900 at the
    fastest seen); three 10 s soundings with the Gravimeter's travel between them fit in it.
  - **The first hidden arrival:** its cost is the spawn check of an object kind not yet seen this
    page (up to 230 ms, cold), the same as any first arrival of a kind in Realspace. Building the
    source at load doesn't change that; it is built at load anyway, as planned, for symmetry.
- **Part 1, built and committed 2026-11-24 (4923165):** Sector 01 has a Nullspace life (at most 1,
  none at the start, one about every 10 minutes); a game sector may run a Nullspace spawner, its
  source built at load; the lab's game values (and "use the game's values") include it. Ships'
  views carry a clock 1% fast or more; the HUD says "clock N% fast (something pushes here)"; the
  first fast clock at work unlocks the field note *A clock that runs fast* (`push-1`) and a
  companion line. A weighing now says "other masses pulled or pushed there too". Rules v37, golden
  `cc1f2d2e`. New tests: `nullHidden` (nothing hidden in six minutes of play: ids, the layer's name,
  counts, signals, refusals word for word, the save) and `fastClock`. Two tests already near
  vitest's 5 s limit (`lifecycle`, `labSpawning`) were given 20 s, as other heavy tests have. In my test tab the game ran 18
  game-minutes at 8× with nothing hidden in 248 reads of `getView()` and no console errors.
- **Part 2, built and committed 2026-11-25 (5bc6726):** the Gravimeter's `sense` order, by the
  new-command checklist (protocol, sim, view, HUD, key, map, agent API, docs, tests). Choices made
  while building:
  - **Unweighed sightings:** every found sighting without a weighing is listed, near or far, not
    those within a fixed distance as planned: the heaviest pulls about 0.002 units/s² from 3,000
    units, several times the floor, so no distance would be safe to leave out.
  - **The key:** N (rebindable), "Gravimeter: sense the pull where it is"; a **Sense** button on the
    Gravimeter's fleet card.
  - **On the map:** an unexplained sounding is an amber arrow along what is left, 60 to 240 units long
    as it stands 2 to 6 times clear of its error; an explained one is a small pale ring. Each fades
    over 10 game minutes.
  - **Its words:** "sensed an unexplained pull of 0.027 units/s², 89 times its error, drawn as an
    arrow where it drifted: whatever gives it lies along that line, ahead if it pulls, behind if it
    pushes", or "the known masses explain it, to within 0.0006 units/s²", naming any unweighed
    sighting.
  - **Measured:** 800 units from a hidden ring flow it reads 0.0203 units/s², pointing straight away
    (0.0204 expected); 300 units from a heavy flow weighed to 0.5%, nothing false is left over (spin
    drag and light speed don't show). No rules bump: the demo session's record is unchanged at v37.
  - **Tests:** `sense` (6), and the leak test now senses near the hidden body too. The suite's
    default test limit went from 5 s to 20 s (`vite.config.ts`): with every file running at once, a
    test of 2 s alone took up to 6.5 s, and a different one failed each run.
  - **In the browser** (my test tab): the button and the key both sense; the status reads "Sensing
    the pull · drifting · N%"; a sounding beside a freshly found, unweighed Anomaly α drew an arrow
    pointing at it to within 3 degrees and named it; no console errors.
- **Part 3, built and committed 2026-11-25:** the fix and the Unseen list.
  - **The deduction** (`src/sim/unseen.ts`, a pure function of soundings): soundings within **5
    minutes** of a group's first are read together (not 180 s as planned: three soundings 1,000
    units apart take over 3 minutes to fly). The two unexplained ones whose lines cross most squarely
    set the place and the strength; **every** sounding in the group, those two included, must read
    what the fix predicts, or the soundings disagree. The place's ± allows for 3 units/s of motion
    through the group (as of its newest sounding); agreement allows 1.5 units/s as a bound, so a
    faster body reads "disagree: more than one unseen mass, or it moved between them". The weight is
    shown as a range ("about 13,000 (5,640 to 20,400)"), since a body that may have moved a few
    hundred units can't be weighed closely.
  - **Measured** (throwaway script, three soundings round a body): at rest, the place exact and the
    weight within 1% at every distance (300 to 1,500 units; a light body to 250); moving 3 and 6
    units/s, confirmed within its stated ± (151 and 285 units off, ± 386); beside an unweighed heavy
    sighting, "disagree"; nearly parallel lines or soundings below the floor, no fix. Known limit: a
    heavy unfound sighting 1,200 units from a hidden one still read as one confirmed body, place 211
    off and weight 22,900 (truth 13,000), both within what it stated.
  - **The game:** a fourth logbook tab, **Unseen** (fixes, newest first, each with "Show on the
    map", then the soundings, ages in tooltips; not counted in completed of seen); on the map a wire
    sphere at each fix, as big as its ±, pale green if it pushes, amber if it pulls, fading over 10
    minutes; chronicle lines ("Unseen: Three soundings agree: a body in Nullspace, …"); field notes
    *Something unseen* (`sense-1`) and *Nullspace* (`nullspace-1`); three companion lines; agents read
    `geometrica.unseen()`. A sounding never counts a Nullspace sighting as known, even where the lab
    shows it as found.
  - **Tests:** `unseen` (7), and the sense tests read their own chronicle line. **In the browser**
    (`hidden-push` in the lab): three soundings round the ring gave a confirmed push 2 units from it
    (± 285), named Nullspace, with both notes, the Unseen tab and the sphere on the map; no console
    errors.
- **Added 2026-11-25, at the operator's ask (a lab tool, no rules change):** a scenario setting
  `finding: "game"` (sightings found as the game finds them: by a ship within its range, after a
  faint signal, a Nullspace sighting never) and the scenario `game`: the game's start with the lab's
  tools (Sector 01's laws, size, edge and fleet, spawning by the game's values with Nullspace, the
  game's seed). Over 20 minutes it has exactly the arrivals of a new game, and the same sightings are
  found by the same ships under the same designations (`tests/labGame.test.ts`). The Bodies panel
  still lists every body (one nobody has found shows its id, "(not found)"); the views draw only
  found ones. Save as keeps the setting, not what was found. For the 9b playtest in the lab.
- **Part 4, done 2026-11-25:** the docs (`docs/INSTRUMENTS.md` gains the Gravimeter's sounding and the
  fix; `lab/README.md`'s Nullspace section and known limits; the Ships page's fixes; the
  `hidden-push` note), `CLAUDE.md`'s stale facts (the game has Nullspace since step 9b; `unseen.ts`
  named), the brainstorm's *Nullspace in the game, step 9b* (the agreement, the choices, the known
  limits, what to look at in the playtest), the technical guide's step 9 marked as replaced, and
  the status.
- **Closed 2026-11-25:** the operator played it and had no comments. The plan moved to
  `design/done/`.
