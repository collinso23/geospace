# The force lab: what a body orbits, and the field of pull

> **Status (2026-11-08):** built, no rules change: still v23. See *Progress* at the end. Follows
> `GAME_01_LAB4_PLAN.md`.
>
> **Paperwork:** this plan was drafted in the round-four plan's file. Once it's approved, it is
> saved as its own pair (`~/.claude/plans/lab-orbit-centre-field-of-pull.md` ↔
> `design/done/GAME_01_LAB_ORBIT_PLAN.md`), and the round-four file is put back from its identical copy,
> `design/done/GAME_01_LAB4_PLAN.md`.

## Context

The operator asked how Orbit works. Today two lab tools each choose a body in their own way:
- **the Orbit flat/upright buttons** (Selected panel) aim at the **heaviest** other body;
- **the Truth readout's orbit line** describes the path about the body **pulling hardest**.

Neither is what decides orbits in nature. The Moon orbits Earth although the Sun pulls on it about
2.2× harder. The operator turned down a momentum-conserving Orbit ("No dont do this") and asked
which choice is closer to real life. Answer: the **sphere of influence**. They agreed ("Yes, plan
both").

In the same exchange, View's **sphere of pull** was found to share a word with **sphere of
influence**, though the two are unrelated. It gets a new name, **field of pull**.

## What does not change

- **The game and the sim.** No file under `src/sim/` changes, `RULES_VERSION` stays 23 and
  `tests/golden.json` is untouched.
  - Gravity is still every body pulling every other, and nothing in the world asks what it orbits.
  - The new test is used only by two lab tools, to choose which body to refer to.
  - Orbit still only sets a starting velocity, and the readout is still an estimate ("as if only
    these two").
- **No invented physics.** This is Laplace's sphere-of-influence test (*Mécanique céleste*). The
  textbook radius of a sphere of influence, a·(m/M)^(2/5), is derived from it.
- **The gravity view's maths and the lab's messages.** The rename touches only words on screen.
  Code names such as `gravitySpheres` and `field.spheres` stay, so saved scenarios and the lab
  protocol don't change.

## Part 1: Orbit and the readout use the sphere of influence

### The test

New `orbitCentre(b, bodies, G)` in `src/client/lab/orbit.ts`, replacing `strongestPull`. It returns
`{ centre, hardest }`, or null when nothing pulls. For each other body C with mass:

1. **Hold:** C's pull on b, relative to C (both pull each other), worked out with the sim's own
   `accelAt` (`src/sim/physics.ts`), so the inside-ball law matches the sim.
2. **Disturbance:** how differently everything else pulls on b and on C:
   |pull of the rest on b − pull of the rest on C|.
   If the rest pull on both alike, they fall together and the rest barely matters.
3. **centre** is the body with the largest hold ÷ disturbance. With nothing else about, the
   disturbance is 0 and the one body wins. Ties go to the stronger hold.
4. **hardest** is the body whose own pull on b is largest (the old rule, kept for the note below).

Ships weigh nothing, so they are never a centre, but a ship's own readout still works. The test
costs about N² sums for the selected body only, four times a second: nothing at lab sizes.

**Known limit (said in `lab/README.md`):** a body circling a close pair is held by both. The test
names one of them, since the readout is always about one other body.

### The readout (`orbitLine`)

- It describes the path about **centre**, not the hardest pull.
- When the two differ, the line ends with **"· in P's sphere of influence (S pulls harder)"**, so the
  readout says why it chose P.

### The Orbit buttons (`src/client/lab/selected.ts`)

- They aim at the same **centre**, in place of the heaviest body.
- A live label beside them names it, for example **"about planet"**, updated four times a second,
  so you see the target before pressing.
- The tooltips say what decides it: "the body whose sphere of influence it is in: its pull holds it
  more than the rest disturb it".
- `circularOrbit` itself is unchanged. It already makes the circle relative to a moving body.

### A scenario that shows it: `moon`

A new `lab/scenarios/moon.json`, which is also a test (`tests/scenarios.test.ts`):
- **star:** a heavy 24-cell at rest;
- **planet:** a small 5-cell on a circular orbit about the star;
- **moon:** a tiny 5-cell on a circular orbit about the planet.

The moon sits where the star pulls on it about 1.5–2× harder than the planet does, yet it is well
inside the planet's sphere of influence. That is the Moon's situation.

**Starting numbers** (to be set with `npm run probe` when built): star of mass about 27 500 at the
centre; planet of mass about 2.75 at 1 200; moon at 16 from the planet, about 0.4 of the planet's
Hill sphere, where orbits stay settled.

**Expectations:**
- the planet turns at least 90° about the star (`turns`);
- the moon ends still with the planet (`near`, within the planet's Hill sphere).

The note says what to watch: select the moon and read its orbit line.

### Tests (`tests/orbit.test.ts`)

- **Real Sun, Earth and Moon proportions** (G = 1; Sun 333 000, Earth 1, Moon 0.0123; Earth 389
  Earth–Moon distances from the Sun):
  - the Moon's centre is Earth, though its hardest pull is the Sun (2.2× harder);
  - the line carries the sphere-of-influence note.
- **Moved to half-way to the Sun,** the Moon's centre is the Sun.
- **Two bodies alone:** the other one. **A ship** near Earth reads Earth, and a ship is never a
  centre.
- **The `moon` scenario at its start:** the moon's centre is the planet while the star pulls harder.
  The Orbit buttons' velocity about that centre makes a circle (closest = farthest).

### Docs

`lab/README.md`, the Selected panel's **Truth** and **Orbit** entries: what decides the body, the
note, the known limit, and the `moon` row in the scenarios table.

## Part 2: "sphere of pull" becomes "field of pull"

Words on screen only:

| Where | Now | New |
|---|---|---|
| View checkbox (`src/client/lab/lab.ts`) | sphere of pull | **field of pull** |
| View row name | sphere × | **distance ×**, with the tip "How far out the arrows sit, against the body's own radius (at least 30 units)" |
| Status line | gravity sphere(s): … | **field of pull: …** / **fields of pull: 3 · …** |
| Truth readout (`selected.ts`) | gravity sphere: strongest arrow … | **field of pull: strongest arrow …** |
| Selected footer | sphere round this body | **field round this body** |
| Bodies column (`bodies.ts`) | Sphere | **Field** |
| Tips on every body, same scale, Gravity view, status | "a sphere round…", "from sphere to sphere" | "a field round…", "from field to field" |
| Tour caption (`tour.ts`, falls-from-above) | the arrows on the sphere round it | the arrows round it |

The arrows are still placed evenly on a ball round the body, and the tips can still say so in those
words. Only the feature's name changes. `lab/README.md`'s View, Selected and Bodies entries follow.

## Build order

Each part is one commit through the pre-commit hook, never pushed. Each part's edits land in one
write (the scratch `replace.mjs`), so an open tab reloads once.

1. **Orbit and the readout use the sphere of influence:** `orbit.ts`, `selected.ts`,
   `lab/scenarios/moon.json`, `tests/orbit.test.ts`, `lab/README.md`.
2. **The field of pull:** `lab.ts`, `bodies.ts`, `selected.ts`, `tour.ts`, `lab/README.md`.
3. **Records:**
   - `design/GAME_01_BRAINSTORM.md`: the pin; a note under the round-four section with the decision,
     and that a momentum-conserving Orbit was turned down; the plans list.
   - the plan pair, with a progress note;
   - `game-01-status.md` in memory.

## Verification

- **After each part:** `npm run check` (typecheck, all tests, the golden guard unchanged).
- **The `moon` scenario:** run with `npm run probe -- moon` first. It must keep the moon with the
  planet before its numbers are kept.
- **Sandbox check:** count how many sandbox bodies get a different body in their orbit line than
  before. Expected: few or none. The count is reported.
- **In the browser,** through the `verify-in-browser` skill, only on `game-test` (5174), in a tab of
  my own at `http://test.localhost:5174/?lab`:
  1. Load `moon`, select the moon:
     - its line says it orbits the planet, with the sphere-of-influence note;
     - the Orbit row says "about planet".
  2. Push the moon off course, then press **Orbit flat**: the readout reads held, with closest and
     farthest equal, about the planet.
  3. In the sandbox, Orbit and the readout still name the body you'd expect.
  4. View shows **field of pull** and **distance ×**, Bodies a **Field** column and Selected **field
     round this body**, and the status line uses the new words.
  5. A screenshot for the operator, then close my tab and bring the operator's tab back to the
     front.

## Progress (2026-11-08)

Built, each part through the pre-commit hook (341 tests, the golden hash unchanged), and checked
in the browser on `game-test` in a tab of my own. Nothing pushed.

| Part | Commit |
|---|---|
| 1. Orbit and the readout use the sphere of influence; the `moon` scenario | 393f359 |
| 2. The field of pull | 7b0b7fe |
| Fix found while checking: Orbit worked out as the edit applies | da6d61d |
| Fix (the operator's go-ahead): a tiny number shows its first digits, never 0.00 (the moon's weight against its kind reads ×1.0e-6) | e5cd422 |

**Changed from the plan while building:**
- **Two guards on the test.** On its own, the ratio test named a lighter body as what a heavy one
  orbits (the heaviest scatter body "orbiting" a 36-weight one). It also named a light neighbour
  for a body really falling toward a close heavy pair (the sandbox's two heavy flows). So:
  - a body orbits only a sighting at least as heavy as itself;
  - that sighting must hold it: its hold must beat the disturbance, which is about being inside
    its Hill sphere;
  - when none holds it, the readout uses the body pulling hardest, as before.
  - With the guards, every sighting in every earlier scenario keeps the body it had. Only the
    `moon` scenario's tiny one changes, as intended.
- **Ships do weigh something** (1 to 250), so the reason they are never what a body orbits is
  that they fly on their engines, not that they weigh nothing.
  - A sighting whose only neighbours are ships now has no orbit line. Before, it had one about
    the ship, which assumed the ship coasts.
  - Ships beside the sandbox's Anchor now read the sightings instead of the Anchor.
- **Orbit is worked out by the host.** The browser check found Orbit lopsided about a moving body
  (closest 14, farthest 17 instead of 16), because the panel's numbers are up to a third of a
  second old and 16 or 32 times that at those speeds.
  - Orbit is now its own lab edit (`{ kind: 'orbit', id, plane }`), worked out from the world as
    the edit applies.
  - The maths moved to `src/sim/labOrbit.ts`, shared by the panel and the host.
  - So two lab-only files under `src/sim/` changed (`labView.ts`, the new `labOrbit.ts`). Neither
    touches the game: the golden hash is unchanged and the build leaves them out.
- **The `moon` scenario's numbers**, checked with the probe:
  - a 24-cell of 27 463 at the centre; a 5-cell of 2.77 at 1 200 (one turn about 26 min); a
    5-cell of 0.017 at 16 from that, 0.41 of its Hill sphere;
  - the big one pulls on the tiny one 1.7× harder than its neighbour does;
  - over three of the neighbour's turns (80 min), the tiny one stays 13.5 to 16.4 from it.

**Checked in the browser:**
- `moon`: the tiny one's line reads "orbit about Anomaly β … in Anomaly β's sphere of influence
  (Anomaly α pulls harder)", and the Orbit row reads "about Anomaly β".
- Stop, then Orbit flat at 1×: closest 16, farthest 16. At 32×, Orbit upright: 16 and 16, tilted
  90°.
- Stopped at 32× for about 22 s of sim time, it drifted out of its neighbour's sphere of
  influence. Orbit then circled the big one, rightly.
- View shows "field of pull" and "distance ×"; the status, the Truth readout, the Bodies "Field"
  column and "field round this body" use the new words.
- No console errors.
