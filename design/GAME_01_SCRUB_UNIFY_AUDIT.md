# Game 01: game facts written by hand (scrub-unify audit, 2026-12-14)

A read-only check against `CLAUDE.md` › *One source for every game fact*. Line numbers are as of
commit `de906d3`. Counts are approximate. Nothing is fixed yet.

## In short

- About 160 numbers and facts are typed by hand into the game's screens, help and messages, well
  over 100 more into the docs, and ship and structure names are typed about 270 times.
- Worst: the agent help (about 85), then the docs, then the Ships pages and the HUD.
- **Seven statements are already wrong.** Fix those first.
- The sim's messages mostly read their numbers from the source, but type the names.

## 1. Already wrong today

| Where | It says | The truth | Fix |
|---|---|---|---|
| `src/content/companionLines.ts:10` (Lens's first line) | "Five hulls: three instruments and an Anchor" | `START_FLEET` has nine ships | build from `START_FLEET`, or drop the count |
| `src/client/kinds/witnessFrame.ts:22` | it has "the weakest engines in the fleet" | the Miner, Mothership and Research Station are weaker (`KINDS`) | drop, or work it out |
| `ui/economy.ts:18`, `agentApi.ts:320`, `PROTOCOL.md:112`, `README.md:177` | lists the charges as the Anchor's, the Tender's and the Mothership's | the Research Station has one too | list from each kind's `charge.form` |
| `docs/INSTRUMENTS.md:338` | a sighting lives 8 minutes | 10 minutes (`LIFE_01.lifetime`, 600 s) | point to it |
| `docs/PROTOCOL.md:295` | a ride's place swings at most 3 u/s | 6 (`RIDE.swing`) | point to it |
| `docs/PROTOCOL.md:252` | a tow is guessed at "plus a fifth" of engines | a twentieth (`TOW_COST.extra`); a fifth is the floor | point to it |
| `README.md:107` | "ten kinds of object" | the recipe has 14 objects, as `README.md:33` says | drop the count |

## 2. Agent help (`src/client/agentApi.ts`)

It already reads some facts from the source (lines 316–328, 373–374). The rest, by topic:

| Lines | Copied | Source |
|---|---|---|
| 89–106, 139–150 | survey views and watch time, clear line, history length, light speed, weight of energy, share below zero | `SURVEY`, `WATCH_SECONDS`, `CLEAR`, `LAWS_01.c`, `LIFE_01.negative` |
| 108–116 | clock floor, feeding, how much longer heavy ones last | `RATE_FLOOR`, `FEED`, `lifeByWeight` |
| 162–185 | Anchor's factors and times, Mothership's weight and engines, launching | `ANCHOR`, `ANCHOR_FACTOR`, `KINDS`, `LAUNCH` |
| 189–243 | ride, crossing and tow limits | `RIDE`, `UNIVERSE`, `TOW` |
| 253–291 | weighing, sounding, rim, beam reaches | `GRAVIMETER`, `RIM`, `TENDER` |
| 332–372 | miner, transfer, yard costs and times, fleet limit, maximum, buoy, station | `MINING`, `KINDS`, `ENERGY`, `YARD`, `buildCost`, `buildSeconds` |
| 379–386 | every upgrade's name and level values, research points | `UPGRADES`, `RESEARCH` |
| 17, 307–310, 390 | two galaxies, autosave minute, seed length, speeds, ticks a second | sector list, `MAX_SEED_LENGTH`, `SPEEDS`, `TICK_HZ` |

Fix for all: template the sentence from the source, as line 374 already does.

## 3. HUD, panels and keys (`src/client/ui/`), about 30

| Where | Copied | Source and fix |
|---|---|---|
| `hud.ts:872–873` | scan times 10 s and 25 s | read `SCAN_MODES` |
| `hud.ts:691–699` | the same, in tooltips that never show (live tips replace them) | delete |
| `hud.ts:1417–1418` | tow speed 6, Tender reaches 50 and 250 | read `TOW`, `TENDER` |
| `hud.ts:681, 1410`; `framework/settings.ts:43` | path ahead "three minutes" | read `PATH_AHEAD.seconds` |
| `hud.ts:969` | 10 ticks a second | read `TICK_HZ` |
| `hud.ts:202, 210` | 30 s of clarity history, 2 samples a second | export from `world.ts:112–113` |
| `economy.ts:68, 138, 146, 151` | light speed 100, 10,000 heat a unit, half a unit a second | `LAWS_01.c`, `YARD.rate` |
| `economy.ts:167` | research points 100, 20, 10 | read `RESEARCH` |
| `hud.ts:875–898` | ship names and the Anchor's charge form | read `KINDS` |
| `keybinds.ts:197`, `logbook.ts:40, 291` | two keys an action, 8 sensor directions | `SLOTS`, `SENSOR_DIM` |

Key bindings themselves are done well: text uses `{key:…}` tokens.

## 4. Ships pages and cards (`src/client/kinds/`), about 35

| Where | Copied | Source and fix |
|---|---|---|
| `researchStation.ts:20` | upgrade names, fleet limit and maximum levels | build the line from `UPGRADES` |
| `researchStation.ts:18`, `listeningBuoy.ts:14`, `tender.ts:19`, `miner.ts:17` | light speed as `100` or `10_000` | `LAWS_01.c` |
| `mothership.ts:15–40` | weight of energy, 30° cone, 40 u/s rim; "four times as long" | `LAWS_01`, `UNIVERSE`, `RIM`, `1 / RATE_FLOOR` |
| `anchor.ts:17, 87` | "two and three times", ×0.4 | work out from `UPGRADES`; `ANCHOR_FACTOR` |
| `miner.ts:19, 23` and its card | which motion gives which form; "a quarter to spare" | `formOf` (needs its words in the sim), `MINING.hold` |
| `flowProbe.ts:10, 17` | works 15 beyond the surface | a bare `15` at `world.ts:1376`: name it first |
| `parallaxScout.ts:19, 22`, `tender.ts:19` | baseline 70; "fastest, strongest"; "as much as its hull" | `PAIR_HALF_BASELINE`; work out or drop |

## 5. Sim messages and content

| Where | Copied | Fix |
|---|---|---|
| `world.ts:4994–5007` (`upgradeWords`) | one hand-written sentence an upgrade, apart from its definition | move into each entry of `UPGRADES` |
| `world.ts` 806, 934–937, 1157–1198, 1255, 1316, 2892, 3184–3189, 3911, 4282, 4418; `pathAhead.ts:92, 139`; `fieldGuide.ts`; `controls.ts`; `companionLines.ts`; `START_FLEET` names | ship, structure and upgrade names | `KINDS[k].name`, `UPGRADES[id].label` |
| `world.ts:4156, 4273` | "unexplained" at 2 × the error, a number with no name | name it; the help and docs then read it |

## 6. Documents, well over 100

The rule: point to where a fact lives (`RIDE.swing`) in place of copying it, where possible.

| File | Densest lines |
|---|---|
| `docs/PROTOCOL.md` (matters most: agents read it) | 84–87, 106–170, 186–195, 269–298, 321–349 |
| `README.md` | 31–239, above all 171–213 |
| `docs/INSTRUMENTS.md` | 39–73, 127–196, 338–355 |
| `lab/README.md` (dev only, low priority) | 128, 150, 360, 428, 555 |

Some figures are measurements with no source ("one view in three", "about 12 minutes" to cross,
"about 3 minutes" for a rim sounding). Keep them as measurements, or drop them.

## Tests that pin facts on purpose (not faults)

- `tests/kinds.test.ts:22–31, 46`: the kinds, their names, stores, a build cost.
- `tests/economy.test.ts:49, 136–148, 203`: fleet limit 16, maximum 3,000, conversion words.
- `tests/research.test.ts:67, 103–128`: upgrade costs, levels and words.
- `tests/interface.test.ts:241–250` and its key tests.
- Many tests match message text with ship names (`dock`, `queue`, `pathAhead`).

## The test to add (`tests/oneSource.test.ts`)

1. Read every string in `src/client`, `src/sim` and `src/content` with TypeScript's own parser, so
   comments don't count. Skip the files that define facts, and the lab.
2. Fail on a ship, structure or upgrade name typed out. The names come from `KINDS` and `UPGRADES`
   as the test runs, so it follows a rename.
3. Fail on a typed number with a unit (s, units, u/s, heat, spin, rhythm, points, ×, %, °) or a
   grouped one such as 3,400.
4. Allow only what a list in the test names: file, text and why. An entry that matches nothing fails.
5. Docs: check that each source pointer they name exists. Prose numbers can't be checked.

It can't catch a claim like "weakest engines": work such claims out, or don't make them.

## For the fix plan

- **One decision:** template names even in running sentences? Recommended: yes in game text, no in
  docs.
- **Order:** the seven wrong lines; then the test, with today's copies as its starting allow list
  (new ones stop at once); then agent help, Ships pages, HUD and sim messages, shrinking the list;
  docs last.

Also seen, outside this audit: the comment at `units.ts:375–377` says a tow orbit is refused at
`TOW.orbitShare` (the code refuses at 1.0 and warns there); `PROTOCOL.md:419` lists only part of
`window.geometrica`.
