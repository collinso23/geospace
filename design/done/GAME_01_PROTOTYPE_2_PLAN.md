# Geometrica game 01 — prototype 2 plan

**Status:** Part 1 built (prototype 2 steps 1–3). Part 2 was redrafted after the midpoint playtest: see `GAME_01_PART_2_PLAN.md`. Kept as the record of the original plan.

Builds on prototype 1 (`GAME_DEV/geometrica-game-01`). Decisions behind this plan are in
`GAME_01_BRAINSTORM.md` (playtest 1 feedback and prototype 2 direction).

## Goal

Turn observation from "click three instruments in any order" into a skill:
- **Find the view.** You find the view that reveals an object.
- **Tell look-alikes apart.** You learn which readings can mislead and why.
- **Recognize recurrences.** You recognize an object when it comes back in a new place.
- **Choose where to go.** You decide where to spend your limited attention while anomalies drift and fade.

It stays meditative: pressure comes from *where you go*, not reflexes. Pause and slow time remain
in solo worlds.

## Pillars the build must respect

- **No math required.** Gameplay speaks in perceivable terms ("points overlap", "it flows", "the
  path closes on itself"). Real math names appear on plates and in the logbook as the reward,
  never as a prerequisite.
- **The game never lies.** Instruments report truthfully what they saw from where they were.
  Every misleading reading has a cause the player can learn: angle, distance, duration, or being
  pushed off station.
- **Same game for humans and AI.** Every new interaction is a high-level order plus a masked view.
  No twitch input.
- **Derived, not decorated.** Readings, forces, clarity and plates are all computed from the
  hidden object's real math.

Built in **two halves with a playtest between them**, so we learn whether the shadow puzzle is
fun before building on it.

---

## Part 1 — Foundation, the shadow puzzle (A), look-alikes (B)

### Step 1 · Foundation: a truly 3D sector

**Seeded sector generation** (`src/sim/sectorGen.ts`) replaces the hand-placed `sector01.ts`.
- Sightings are placed through the full volume of a ~1,400-unit sphere, with minimum separations
  and nothing too close to the start.
- Positions, orientations and parameters come from the seed.

**Landmarks** give orientation in empty 3D space.
- Five or six large, distant structures (faint polyhedral wireframes, nebula knots), placed by
  the seed.
- They're public layout sent in `welcome`, and visual only.

**Camera**
- Free 3D orbit at every zoom.
- Entering map scale eases once toward a readable angle, then hands control back.
- Hotkeys: top-down, side-on, previous view.

**Height readability**
- Height stalks get tick marks, plus a faint vertical scale in map view.
- The Witness Frame's detection sphere shows faintly on the map.

**Vertical movement**
- In move mode (M), the mouse wheel adjusts height (Shift-drag still works).
- A numeric height readout.
- "Match height of selected anomaly" (H while moving).

**Verify:** generation is deterministic per seed; sightings spread across the vertical range;
camera pitch is free at map scale (playtest).

### Step 2 · A — The shadow puzzle

The scouts' structure reading now comes from the **shadow they actually see**, not the hidden
truth.

**Viewing geometry → shadow**
- **Inputs:** the pair's position on a viewing sphere around the anomaly (azimuth, elevation)
  plus the baseline's roll.
- **Mapping:** these choose a 3D slice of the object's ℝⁿ through Givens rotations in the planes
  that mix in the hidden dimensions. This extends `projectionBasis` in
  `src/sim/instruments/projection.ts`.

**Clarity** (derived)
- **Discrete objects:** the smallest separation between projected points, and how many points
  stay distinct (points within ε merge).
- **Continuous objects:** separation between non-adjacent strands of the path.

**Apparent structure**
- The vertex and edge count *as seen*. A degenerate view of the 24-cell shows fewer points, which
  is the misleading-evidence source for step 3.

**New orders**
- `positionPair(anomalyId, azimuth, elevation, roll)`: the scouts fly to that viewpoint.
- `capture(anomalyId)`: once the pair is calibrated (a few seconds on station), it records the
  current shadow as an observation. It can be repeated from different views.

**Live preview**
- While the pair is on station, the hologram and a clarity meter update live (snapshot field).
- Humans see where the points crowd together; AI agents get the projected coordinates and
  clarity as data.

**Human UI**
- With the scouts selected near an anomaly, a view gizmo lets you drag the pair around the
  anomaly, which issues `positionPair`.
- The capture button lights up when the pair is calibrated.

**Plate:** records the view used. It can show the "apparent vs resolved" difference.

**Verify:**
- Oracle: a known degenerate view of the 24-cell merges vertices and a generic view resolves all
  24.
- Clarity is deterministic.
- AI and human paths go through the same orders.

### Step 3 · B — Look-alikes and classification tiers

**New hidden identities**, reusing the existing generators where possible:

| Family | Identities | What separates them |
|---|---|---|
| Rigid polytopes | 5-cell (5 points), 16-cell (8), tesseract (16), 24-cell (24) | the count in a clean shadow |
| Chaotic flows | Lorenz-96 N=5, N=6 | the faint sixth direction: shows only on a close or long scan |
| Never-repeating but calm | a quasi-periodic flow on a 2-torus | the probe: it never repeats, yet nothing diverges (λ≈0) |
| Repeating loop | a periodic orbit in ℝ⁵ | a clean shadow shows a single closed path; a short probe may mistake it for chaos |

**Systematic, explainable misleading evidence**
- **Spatial Analyzer:** directions with little variance sink under the noise floor when the scan
  is far or short. N=6 can then read as 5.
- **Shadow:** a bad view merges points.
- **Probe:** a short sample can't separate calm from chaotic.

**Classification tiers** (rules still decide; `src/sim/classify.ts`)
- **Provisional:** evidence matches a rule, but at least one slot is weak. It names the
  *apparent* class in plain terms ("a rigid 16-point object") and gives a partial plate. It
  **can be wrong.**
- **Confirmed:** every slot is high-quality, and the shadow came from a clean view. It reveals
  the real name and gives the full plate. High-quality evidence is truthful, so a confirmed
  result is never wrong.

**Weakness reasons**
- Every slot carries plain-language reasons ("the faintest direction was below the noise floor —
  scan closer or longer", "points overlapped at this angle").
- The anomaly panel, Lens and the plate all show them. This is the lesson the player carries to
  the next encounter.

**Versioning:** `RULES_VERSION` → 2. Prototype 1 saves stop loading, by design.

**Verify:**
- Oracles: 5-cell 5/10, 16-cell 8/24, tesseract 16/32. N=6 reads 6 up close and 5 when far. The
  quasi-periodic flow is non-repeating with λ≈0. The periodic orbit repeats.
- A scripted rushed session ends provisional, possibly wrong; a careful session ends confirmed.
- The masking test still passes.

### ◆ Midpoint playtest

Questions to answer:
- Is the shadow puzzle fun?
- Are look-alikes readable without math?
- Do the weakness reasons teach?

Tune before Part 2.

---

## Part 2 — Recurrence and logbook, witnessing and the Anchor, pushback (D)

### Step 4 · Recurrences and the logbook

**Identities vs sightings**
- The world holds a hidden catalogue of identities. What appears in space are *sightings*: an
  identity at some position, orientation and phase.
- Each sighting gets a fresh id (`s-17`). Nothing in a snapshot ties two sightings of the same
  identity together.
- A new masking test guards exactly that.

**Logbook** (player state, server-side)
- A sighting creates an entry on first detection.
- **Manual linking:** the `link(sightingId, entryId)` order says "I think this is Log 7".
  Evidence then accumulates *per entry* across linked sightings.
- **Contradiction:** confident evidence that disagrees flags the link and shows where it
  diverged ("Log 7 was rigid; this flows"). The player can split it. The only cost is lost time.

**Entry states:** trace → partial → provisional → confirmed. Each entry keeps its weakness
reasons and the plate.

**Progress:** only *seen vs completed* (e.g. 2/4). The count reflects the player's
understanding (links included) and never reveals the catalogue's size.

**UI:** a Logbook view with entries, states, reasons and plates. Selecting a sighting offers
"Link to…" with the entries side by side (shadow thumbnails, key readings).

**Verify:**
- A recurrence carries no identity leak.
- Linking accumulates evidence.
- A wrong link is contradicted and can be split.
- Counts follow the player's links.

### Step 5 · Witnessing, the Anchor, and moving or expiring anomalies

**Lifetimes and drift**
- Sightings appear on a seeded schedule (this is how recurrences happen).
- Each drifts slowly along a path and has a lifetime clock.
- When the clock runs out, it fades. Its trace stays in the logbook.

**Witnessing stabilizes**
- Any observing ship (holding within instrument range) slows the clock a little.
- **The Anchor**, a new ship and `stabilize` order, slows it strongly.
- Stacking has diminishing returns and a floor (e.g. never below 25%). Nothing stops a clock
  completely.
- The Anchor runs on a charge that drains while holding and recharges while idle.
- No modes: wanting more time is solved by pause and speed controls in solo worlds.

**Readability**
- Tethers from watching ships to their anomaly.
- A stability ring and remaining-time indicator on each sighting.
- Lens warns when something is about to fade.

**Fleet:** start with one Anchor. Multiple simultaneous sightings make the choice of where to
park it real.

**Verify:** clock rates are deterministic; stacking respects the floor; charge drains and
recharges; an expired sighting leaves a logbook trace.

### Step 6 · D — Anomalies push back

**A force phase** in the tick (FORCE → INTEGRATE → RULE → OBSERVE). Fields derived from each
object:
- **Flows** push along their local flow direction, projected into 3D.
- **Rigid rotators** exert a rotating tangential pull, with calm windows as they turn.

**Effect on ships**
- Each kind holds station only while its thrust exceeds the local force.
- A ship pushed off station degrades its reading, with the reason "pushed off station".
- Skill is choosing the approach side and the timing, never reflexes.

**Readability:** faint flow particles near anomalies, so forces are visible before they hit.

**Future upgrades** (not built): stability against forces, thrust, turn rate, range, Anchor
strength or charge. Reach, never perception.

**Verify:** forces are deterministic; the push-off threshold matches thrust vs field; a
scripted session shows calm-side approaches succeeding where head-on ones degrade.

---

## Cross-cutting

**Agent API.** Each step adds its orders and view fields to `window.geometrica` and
`help()`. Claude plays every step as an AI to check parity.

**Dev workflow.** Hot-resume keeps playtest worlds across reloads. Version bumps reset saves
on purpose.

**Docs.** README, PROTOCOL and INSTRUMENTS are updated each step. The brainstorm doc records
decisions as they land.

**Commits.** One per step in `geometrica-game-01`; nothing pushed.

## Out of scope for prototype 2

- Economy and upgrades (direction noted).
- The real server, accounts and shared or branched worlds.
- LLM director.
- Combat.
- Plane travel and structures.
