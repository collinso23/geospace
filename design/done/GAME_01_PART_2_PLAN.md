# Geometrica game 01 — prototype 2 · Part 2 plan (redrafted)

> **Status (2026-10-29):** Steps 4, 5 and the interlude
> ([GAME_01_INTERLUDE_PLAN.md](GAME_01_INTERLUDE_PLAN.md)) are done. **Step 6 is done** (40a3599,
> aa6df23, 46181da) and playtested. **Step 7 is now *Forces* (real vacuum gravity)**, planned in
> [GAME_01_PHYSICS_PLAN.md](GAME_01_PHYSICS_PLAN.md).
> Copied from `~/.claude/plans/okay-thank-you-for-cheeky-book.md`, the approved plan. If they
> differ, the newer one wins. Pinned progress lives in `GAME_01_BRAINSTORM.md` › *Resume here*.


## Context

Part 1 is done and the midpoint playtest happened (2026-10-27/28). Already landed and committed in
`C:\Users\orion\GAME_DEV\geometrica-game-01` (not pushed):
- `1af83d8` — camera recorder (B marks an incident; `__geoDebug.incidents()`).
- `c618627` — the stuck-key camera pull, fixed:
  - the browser context menu is now blocked everywhere;
  - keys are tracked by physical code;
  - rebindable keymap with a Keys menu (K): WASD pan, R/F rise and sink, Q/E turn, V focus, T/G toggle;
  - Shift + right-drag height moves;
  - slower Lens with a scrollable log.

The playtest also approved the following, which this redraft adds:

| Item | Decision |
|---|---|
| Deep-scan progress bar | Bug: it fills on the quick scan's 10 s clock. Fix. |
| Evidence panel | Four states per row, showing earned information only: unknown (blacked out), measuring, revealed, re-measuring. Per anomaly (already true). |
| Live shadow | A plain "watching m:ss" clock, always on, on every live shadow. No target or max. |
| Control groups | Number keys select a group (double-tap also focuses). Ctrl + number sets a group, Shift + number adds to it. Groups 1–9, all keys and both modifiers rebindable, 10 units per group (configurable), over-cap assignments refused with a message. The old 1–4 ship keys are removed. |
| Field guide | A logbook section that starts blacked out and reveals lines as you play. Unlocked by **experience**: being misled, then corrected. Notes cite the player's own data and never give exact thresholds. Lands with the logbook. |
| Recurrences + evidence | A new sighting always starts blacked out. Linking it to an entry shows that entry's evidence, labelled "from your logbook entry". |
| Tabled (public web service) | Server-side ownership check on every order, order rate limits, groups stored with the account. |

The pillars still hold:
- no maths required;
- the game never lies;
- humans and AI play the same game;
- everything is derived, not decorated.

**Delivery:** one commit per step, nothing pushed. Step 4 is client and UI only; the rules change from Step 5 on.

---

## Step 4 · Midpoint fixes and control groups
**Done (8a3b757).** Follow-ups from playtest (b1ec445): Alt + number and fleet-card badges
remove ships from groups; holding Shift previews a move before right-drag sets height; Lens
no longer claims the whole sector is classified.

None of this changes simulation outcomes, so `RULES_VERSION` stays 3 and the current playtest
world keeps loading.

### 4a · Deep-scan progress
- `orderView()` in `src/sim/visibility.ts` computes `need` from `UNIT_STATS[kind].duration`.
  For a scan, use the order's own `o.seconds`, as `World.updateUnit` already does in
  `src/sim/world.ts`.
- Test: a deep scan's `progress` reaches 1 on the tick it completes, not earlier.

### 4b · Four-state evidence rows (`renderAnomaly` in `src/client/ui/hud.ts`)
The client derives each row's state from data it already has:
- the slot in `AnomalyView.evidence`;
- unit `OrderView`s with `anomalyId` = this anomaly:
  - `scan` → Dimension;
  - `probe` → Dynamics;
  - `pair` → Shadow.

The states:
- **Unknown:** a blacked-out bar (a CSS redaction block, not text) plus the small instrument hint.
- **Measuring:** the bar fills with the instrument's own progress ("measuring · 40%").
  - For Shadow it shows the pair's phase instead: scouts en route → calibrating → live.
  - The value stays hidden.
- **Revealed:** value, strength bar, grade and reasons, as now.
- **Re-measuring:** the earned value stays, with a small "re-measuring · 40%" line under it.
- **When a new observation lands** for a slot (store `observation` event), compare its id with the
  slot's `observationId` in the next snapshot:
  - same id → "new reading kept";
  - different id → "your earlier reading was stronger, kept it".
  - The note lasts until the next action on that row.
- **New CSS** in `src/client/style.css`: `.ev.unknown`, `.ev.measuring`, the redaction block, and
  the re-measure line.

### 4c · Watching clock
- `LivePair` in `src/shared/protocol.ts` gains `watchedSeconds`, computed in `livePair()`
  (`src/sim/visibility.ts`) as `(world.tick - order.watchFrom) / TICK_HZ`.
  - This is the same clock `capture()` grades with (`src/sim/world.ts`).
  - It counts game time from calibration start and restarts when the view moves.
  - It describes the player's own watch, not the object, so nothing hidden leaks.
- `renderShadowView` in `hud.ts` shows "watching m:ss" next to clarity:
  - on every live or calibrating shadow, rigid and flowing alike;
  - plain text, with no bar or target.
- The agent API picks it up automatically through `getView`; add one line to its help text
  (`src/client/agentApi.ts`) and to `docs/PROTOCOL.md`.

### 4d · Control groups
**Keymap** (`src/client/input/keymap.ts`)
- Remove `ship1`–`ship4`.
- Add `group1`–`group9`, with defaults `Digit1`–`Digit9`.
- Add a second kind of binding: two **modifier** settings.
  - `groupSet` defaults to Ctrl; `groupAdd` defaults to Shift.
  - Each can be Ctrl, Shift or Alt.
  - Stored with the other keys under `geometrica.keys`.
- In the Keys menu (`src/client/ui/keybinds.ts`), the modifiers are a small three-way choice under
  a "Control groups" heading.
  - They can't both be the same modifier: picking one the other already uses swaps them.

**Groups** (new `src/client/input/groups.ts`)
- `ControlGroups` holds a `Map<number, string[]>`, with `MAX_GROUP_SIZE = 10` exported as the single
  place to change it.
- `set(n, ids)` replaces the group; `add(n, ids)` merges into it.
  - Each refuses with a reason when over the cap: "Group 3 holds up to 10; 12 selected".
- `members(n, liveUnits)` drops ids that no longer exist.
- A ship may belong to several groups.
- Persisted to localStorage (`geometrica.groups`, keyed by sector id) so they survive reloads and
  dev hot-resume. Cleared on a new world (resync at tick 0).
- Interface-only: groups never enter the simulation, saves or replays.

**Controls** (`src/client/input/controls.ts`)
- In `onKey`, a group key reads its modifiers:
  - set modifier held → `set`;
  - add modifier held → `add`;
  - neither → select the group;
  - the same key again within ~300 ms → also focus the camera, using `focusUnits` with why `group N`.
- **Conflicts resolved:**
  - The Ctrl/Alt/Meta early return allows the bound group modifiers on group keys, and still leaves
    every other Ctrl/Alt combination to the browser.
  - Shift + digit no longer means "add ship N to the selection".
  - Shift-click and Shift + box-select still add to the selection.
  - `preventDefault` on group combos stops the browser's Ctrl + number tab switching where the
    browser allows it. Test in the Claude pane and in Chrome; if the browser takes it, Alt is the
    rebindable fallback.
- Feedback goes through a new `toast` hook (Hud already has `toast()`): "Group 2 set: 3 ships",
  "Added 1 ship to group 2", or the cap refusal.

**HUD and labels**
- Fleet cards replace the `1`–`4` index badge with the ship's group numbers (`renderFleet` in
  `hud.ts`).
- Ship labels show group numbers (`src/client/render/labels.ts`).
- Help table, hints and Lens text update through `keymap.fill` and `keymap.label`. The help row
  becomes: "1–9 select a group (twice: focus) · Ctrl + number set · Shift + number add".

**Docs:** README controls line, and the brainstorm doc (below).

---

## Step 5 · Recurrences, the logbook, and the field guide
*(Was Step 4. Bumps `RULES_VERSION` to 4; saves from before it stop loading, by design.)*
**Done (b318b9a).** Built as planned, with these deviations:
- **Confirmation per sighting:** pooled verdicts are provisional only; confirmation needs one
  sighting's own evidence (keeps "confirmed is never wrong" when a link is wrong).
- **Static repeats:** 14 sightings of 9 objects; the spawn schedule lands in Step 6.
- **Instant logbook orders:** link/unlink apply at once, even paused.
- **Naming:** commands take `anomalyId` (an anomaly in space is one sighting).
- **Fourth page:** the field guide gained a Sightings page that teaches linking.
- **Logbook replaces Discoveries.**

**Identities vs sightings** (`src/sim/world.ts`, `AnomalyRuntime`)
- The world holds hidden identities from the catalogue.
- What appears in space are sightings, each with its own position, orientation and phase, and a
  fresh non-sequential id from `forkRng`.
- No field correlates two sightings.
- **Designations follow discovery order** (the first sighting found is α). Today they follow
  placement order, and the gaps reveal how many are undiscovered. This changes event text, so
  the logHash golden is re-recorded.

**Logbook** (new `src/sim/logbook.ts`, player state, server-side)
- First detection creates an entry.
- `link { sightingId, entryId }` and `unlink { sightingId }` orders.
- Each evidence slot takes the best evidence across the entry's linked sightings.
- Confident readings that disagree flag the link where they diverge.
- States: trace → partial → provisional → confirmed.
- Counts: seen = entries, completed = confirmed entries. The catalogue size is never sent.

**Blacked-out presentation** (the operator's vision: a logbook that starts dark and reveals
entries, lines and units as you play)
- A new sighting's panel starts fully blacked out, even if it is secretly a known identity.
- Once linked, the panel shows the entry's evidence, labelled "from your logbook entry", next to
  this sighting's own readings, using the Step 4 row states.
- Unseen entries and unearned lines render as redaction blocks, never as counts of what's missing.

**Field guide** (a logbook section; the rules live sim-side, in new `src/sim/fieldGuide.ts`)
- One page per evidence type: Dimension, Shadow, Dynamics.
- **Unlocked by experience.** Notes come from transitions the sim already records, checked when
  observations and discoveries land:
  - a provisional result overturned by a confirmed one (`revisedFrom`);
  - a weak slot replaced by a good one;
  - a quick scan that missed a direction a deep scan heard;
  - a continuous capture graded weak for watch time, later confirmed after a longer watch;
  - an overlapped shadow later resolved from another angle.
- **Three depths per topic:** first a hint, then the cause, then how to plan for it. Each further
  experience of the same mechanic, or beating it on purpose, opens the next.
- **Notes cite the player's own observation ids** (the companion's citation gate) and quote their
  data ("At Anomaly ζ the path came back around after you watched longer").
- **Never exact thresholds.**
- Masked like everything else: the client only receives unlocked notes.
- Lens points to new notes: "A new note in your field guide."
- Later option: let a field-guide note switch on the watching clock, after the operator has played
  with it always on.

**Client and API**
- A Logbook view (new `src/client/ui/logbook.ts`) with tabs: Entries, Field guide.
- "Link to…" compares entries side by side using plate thumbnails (`src/client/plates/`).
- Agent API: `link`, `unlink`, `logbook()`, `fieldGuide()`.

## Step 6 · Witnessing, the Anchor, moving and expiring sightings
**Done (2026-10-29):** 6a 40a3599, 6b aa6df23, 6c 46181da, nothing pushed. Rules are **v7**:
older saves are refused and a fresh world starts, as with v5 and v6. 117 tests pass.

**Built as planned, with these changes:**
- **Spawn distance:** new sightings appear at least **500** units from every ship, not 300. That's beyond the Witness Frame's 400 detect range, so a new sighting isn't resolved the moment it appears.
- **Steering:** a ship steering to a moving station matches the station's velocity. Before, it never "arrived" at a drifting station. A still target behaves exactly as before, and the fixtures' golden hash only changed for the rules version.
- **The fixtures** keep their sightings in place for good: a lifecycle is opt-in per sector.
- **Cost:** faded sightings stop being simulated.
- **Lens:** the first-ring line is said the first time a sighting with a clock is in view. The fading line is dropped if the sighting fades before Lens gets to it.
- **The Anchor:**
  - Deploy also sends the nearest idle Anchor with charge.
  - The Stabilize button greys out with "The Anchor already holds it".
  - Its fleet card shows its charge as a gold bar.
  - A refusal now says "needs an anchor", with the right article.

**Checked in a test tab** (`test.localhost`, its own storage):
- **The playable sector:** found by drift and by bearing, warns, fades, and unlocks "Nothing waits".
- **The Anchor:** its hull; holding a sighting at rate 0.4, or 0.34 with the probe working too; the card's charge bar; Stabilize greyed while it holds.
- **The clock on screen:** the panel's clock bar and its tooltip ("90% of its time left · held steady by the Anchor"); the gold ring and tethers in the view.
- **Fading:** the warning, the fade, and the faded chip in the logbook.
- **No console errors.**

**Not checked by hand:**
- the Stabilize button with a real mouse;
- the Lens fading and faded lines in a live session (in the fast test they queued behind the intro lines);
- the feel of the 8-minute lifetime and the spawn rate. That's the playtest's job.

**The operator's choices (2026-10-29), all tunable after playtesting**
- **Lifetime:** about 8 minutes of game time unwatched.
- **How busy:** 3 to 5 sightings alive at once.
- **What a player sees of the clock:** a ring plus a warning, with no seconds shown. Agents get exactly the same.
- **Drift:** slow drift.

The tuning numbers live in one place: the sector definition in `src/content/sector01.ts`.

**What the interlude changed here**
- **Stations:** they're fixed points worked out when an order is given, so they must follow a drifting sighting.
- **Formations:** they read hull sizes, so the Anchor needs one.
- **Panel buttons and tooltips:** the panel picks the selected or nearest idle ship, so the Anchor gets a button that works the same way, and every new control has a tooltip.
- **Where ships rest:** orders already report it (`restAt`), so a moving station must update it.

### 6a · Sightings that live, drift and fade (sim)
**The spawn schedule** (`src/sim/world.ts`, with the seeded generation in `sectorGen.ts`)
- **The order of objects:** Step 5's starting set of 14 becomes the first stretch of an endless seeded sequence. Every catalogue object appears once early on, then objects recur.
- **The world opens with 3 sightings.** Their clocks are staggered so they don't all fade together.
- **New sightings:** one appears roughly every 2 minutes (seeded, with jitter), never while 5 are alive.
- **Where they appear:** anywhere in the sector volume, clear of other live sightings and at least 300 units from every ship, so they're found by bearing, as now.
- **No identity leak:** spawn times, positions, lifetimes and drift are drawn from the seed independently of which object it is. Ids stay fresh and non-sequential, and designations still follow the order sightings are found.

**Each sighting's own clock** (`AnomalyRuntime`)
- **The fields:**
  - a remaining life, with a base of 480 s ±15% from the seed, the same for every object;
  - a current rate;
  - a drift velocity, slow at 2–4 units/s in a seeded direction, turning back at the sector's edge.
- **The rate:**
  - each ship on station working on it multiplies it by 0.85: measuring, calibrating, a live pair, or the Anchor holding;
  - the Anchor multiplies it by a further 0.4;
  - the floor is 0.25.

  So it has diminishing returns and never stops: 3 observers give 0.61, and 3 observers plus the Anchor give 0.25.
- **What the clock drives:** life drains at that rate, and drift moves at that rate, so watching also holds a sighting still. The object's own motion (rotation, flow) is unchanged, so the watch-time rules are unaffected.
- **Positions move:** `an.def.pos` becomes a mutable `an.pos`, and every reader uses it.

**Stations follow** (`world.ts`, `units.ts`)
- **Scan and probe:** the station is kept as an offset from the sighting.
- **Pairs:** stations are recomputed from the sighting's position and the held view.
- **On station:** ships steer to keep station rather than brake.
- **Order views:** `station` and `restAt` update every tick, so formations and the preview stay right.

**Fading**
- **The last 20%:** the sighting is "fading" (the warning).
- **At zero:** it is gone. Its state becomes `faded`, and it stays in the snapshot with its last position and earned evidence, so the logbook, plates and panel keep working after a reload. It leaves the 3D view and the sensors.
- **Orders on it** are cancelled with a Chronicle line ("γ faded; Witness Frame released").
- **New orders on it** are refused with a reason.
- **The logbook entry** stays, and the sighting shows as faded.
- **A sighting never detected** fades silently: it leaves no trace, and nothing hints that it existed.

**Protocol and agents**
- **New fields:** `AnomalyView.clock { left: 0..1, rate }`, a `fading` flag, and the state `faded`. Seconds are never sent, the same for humans and agents.
- **The help text** explains lifetimes, witnessing and fading.

**Field guide:** a Sightings note, "Nothing waits". It unlocks when a sighting you found fades: watching slows a sighting, and something steadier slows it more. No numbers.

### 6b · The Anchor (sim + client)
- **The unit:** `UnitKind 'anchor'`, "Anchor".
  - Hull radius 6, speed 16, acceleration 7, short detect range, no faint sensing.
  - One joins the starting fleet as `anc-1`, making five ships.
- **The order:** `stabilize { unitId, anomalyId }`. The Anchor travels to a station at radius + 40, follows the sighting, and holds it, which multiplies the rate by 0.4.
- **Charge** (0..1, on the unit and in `UnitView`):
  - it drains from full to empty in 120 s of holding, and recharges over 240 s otherwise;
  - when it empties, the Anchor lets go ("Anchor: charge spent; released β");
  - starting with less than 10% is refused with a reason.
- **Formations:** it has a hull size like the others, and its station is where it rests.
- **Panel and orders:**
  - **Panel:** the Anomaly panel gets a **Stabilize** button. It sends the selected Anchor, or the nearest idle one with charge; otherwise it greys out with the reason, and its tooltip names who goes.
  - **Right-click:** on an anomaly with the Anchor selected, it stabilizes. Deploy includes it.
- **Client:**
  - an Anchor hull;
  - a charge bar on its fleet card;
  - a tooltip line with the charge and what it's holding;
  - the hint and help tables, and the agent help.

### 6c · Seeing the clock (client)
- **The ring:** around each detected sighting, a ring that empties as its life runs down.
  - Its colour shows the current rate: draining, slowed, or held by the Anchor. It turns to the warning colour while fading.
  - It's drawn in the 3D view, and as a small bar in the anomaly panel's head.
- **Tethers:** faint lines from each ship on station to the sighting it is holding, brighter for the Anchor.
- **Lens:**
  - "Anomaly γ is fading", once per sighting;
  - "γ has faded" when it goes;
  - a first-time line about watching and the Anchor.
- **Tooltips:** an anomaly's tooltip adds "fading" or "held by 2 ships and the Anchor"; a faded entry's tooltip says it has faded.
- **Logbook:** faded sightings show as faded chips. Plates still open.
- **Agent parity:** every new view field goes into `window.geometrica` and `help()`.

### Step 6 tests
- **The spawn schedule:** deterministic; never more than 5 alive; every catalogue object appears in the first stretch; nothing in spawn data correlates with identity.
- **The clock:** the rate's diminishing returns and its 0.25 floor; life and drift slow while watched; nothing stops a clock.
- **Following:** stations follow a drifting sighting, and a measurement in progress completes.
- **Fading:** cancels the orders on it, refuses new ones, and keeps the logbook entry and the plate.
- **Never-detected sightings** leave no trace.
- **The Anchor:** drain, recharge, release at empty, refusal below 10%, and its rate effect.
- **Replay:** gives the same log hash. The golden is re-recorded for v7.
- **Browser** (a test address with its own storage):
  - spawns and fades at a high game speed;
  - the ring, tethers and warnings;
  - the Stabilize button and its tooltip;
  - the charge bar;
  - a faded entry in the logbook.

## Step 7 · D — Pushback → **replaced by *Forces***
**Superseded (2026-10-29).** Step 7 is now *Forces: real vacuum gravity*, with its own plan:
[GAME_01_PHYSICS_PLAN.md](GAME_01_PHYSICS_PLAN.md). The thick-medium pushback below is kept only as
a record. Then: end-of-Part-2 playtest, and the honest-AI playtest.
- **Force phase:** a force phase in `World.step()` before units integrate, using
  `anomalyForceAt(sighting, pos)`.
  - Flows push along the nearest trail velocity.
  - Rigid rotators pull tangentially, with calm windows.
- **Holding station:** a ship holds station only while its thrust exceeds the force; otherwise it
  drifts and its reading gets a "pushed off station" reason.
- **Visible forces:** a coarse force field travels in the snapshot, drawn as drifting particles.

---

## Cross-cutting
- **Agent parity:** every new order and view field goes into `window.geometrica` and `help()`, and
  so does every perception aid (if the HUD helps a human notice something, the API exposes the
  same data). Everything a player learns can be read back after a reload. I play each step as an
  AI.
- **Dev workflow:** hot-resume keeps the playtest world across reloads.
  - Edits are applied in one batch so the tab reloads once.
  - Test in throwaway tabs with storage writes blocked, so the operator's autosave and keys stay
    untouched.
- **Docs:** README, `docs/PROTOCOL.md` and `docs/INSTRUMENTS.md` per step.
- **Brainstorm doc** (`GAME_01_BRAINSTORM.md`):
  - record the decisions in the Context table under "Midpoint playtest";
  - replace the open "shadow puzzle difficulty" line with the evidence-display decisions;
  - add the three public-service items to Tabled.

## Verification
- **Every step:** `npm test`, `npm run typecheck`, `npm run build`. The page bundle must contain no
  hidden-spec names.
- **Step 4 tests** (Vitest):
  - deep-scan progress reaches 1 exactly at completion;
  - `watchedSeconds` matches what `capture()` records and resets on a new `positionPair`;
  - `ControlGroups`: set and add, cap refusal, dropping missing units, multi-group membership.
- **Step 4 in the browser:**
  - **Throwaway tab:** check each evidence-row state on a fresh anomaly (blacked out → measuring →
    revealed → re-measuring with its kept/replaced note) and the watching clock.
  - **Groups:** Ctrl + 1 sets, Shift + 1 adds, 1 selects, double-tap 1 focuses; the over-cap
    message; Ctrl + number in the Claude pane.
  - **Keys menu:** rebind the modifier and a group key.
  - **Operator's tab:** confirm the world resumed.
- **Steps 5–7:** the tests from the original plan (no identity leak across recurrences, linking
  accumulates, contradiction and split, clock floor, charge, deterministic forces), plus:
  - field-guide notes unlock only after their triggering transition;
  - masking never sends a locked note.
