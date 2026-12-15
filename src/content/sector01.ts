import type { UnitKind, Vec3 } from '../shared/protocol';
import { ENERGY } from '../sim/economy';
import { KIND_NAME } from '../sim/kinds';
import { FEED, type SectorLife } from '../sim/lifecycle';
import type { Laws } from '../sim/physics';
import { generateSector } from '../sim/sectorGen';
import type { SectorDef } from '../sim/world';
import { CLASSIC, SECTOR_01_RECIPE } from './recipes';
import { settingOf } from '../sim/recipe';

// AUTHORITATIVE CONTENT — contains hidden anomaly specs. Import only from src/sim or
// src/server, never from src/client (the client learns about anomalies through
// instruments alone).

export const START_FLEET: { id: string; kind: UnitKind; name: string; pos: Vec3 }[] = [
  { id: 'wf-1', kind: 'witness_frame', name: KIND_NAME.witness_frame, pos: [0, 0, 0] },
  { id: 'ps-1', kind: 'parallax_scout', name: `${KIND_NAME.parallax_scout} 1`, pos: [20, 2, 14] },
  { id: 'ps-2', kind: 'parallax_scout', name: `${KIND_NAME.parallax_scout} 2`, pos: [-20, 2, 14] },
  { id: 'fp-1', kind: 'flow_probe', name: KIND_NAME.flow_probe, pos: [0, 5, -18] },
  { id: 'anc-1', kind: 'anchor', name: KIND_NAME.anchor, pos: [0, -4, 32] },
  { id: 'tnd-1', kind: 'tender', name: KIND_NAME.tender, pos: [0, 6, -40] },
  { id: 'gm-1', kind: 'gravimeter', name: KIND_NAME.gravimeter, pos: [18, -6, -30] },
  // The miner (build order step 11b): it drains confirmed sightings by tides.
  { id: 'mn-1', kind: 'miner', name: KIND_NAME.miner, pos: [-18, -6, -30] },
  // The fleet's home (build order step 10b): built heavy, so it waits a little apart from the others.
  { id: 'ms-1', kind: 'mothership', name: KIND_NAME.mothership, pos: [0, -12, 150] },
];

/**
 * The sector's physics: real vacuum gravity. What each anomaly weighs comes from its own motion
 * (physics.ts anomalyMass). The chaotic flows move by far the fastest for their size, so they are
 * the heavyweights (about 100× the rest): with these laws one pulls about 2 units/s² at a
 * parallax pair's stations and about 5 at the Flow Probe's (its engines at about half), and from
 * inside the heaviest no Flow Probe can climb out; a rigid shape barely pulls at all.
 * Tuned 2026-10-30 from a sweep of 256 worlds (lab/sweeps/gravity.html): "felt, not wild".
 *
 * Light speed 100 (build order step 8): nothing reaches it. Ships cruise at a quarter of it at most;
 * a fall through the heaviest flow reaches about 0.43 of it, where clocks run up to 12% slow.
 * Kept well above the deepest well's pull (2Φ/c² at most about 0.2), so the weak-field formulas hold.
 */
export const LAWS_01: Laws = { G: 1, massScale: 0.15, c: 100 };

/**
 * Sightings come and go: about 10 minutes each unwatched (the heavy flows 1.3 to 1.7 times as long:
 * lifeByWeight, build order step 10a), 3 to 6 alive, a new one about every 2 minutes, coasting in
 * slowly (in a vacuum nothing slows them: faster arrivals mostly coasted out of the sector before
 * their clocks ran out). Tuning numbers, to be adjusted after playtesting. Some weigh below zero
 * (build order step 10a, Part 4): 25% of arrivals, about one every 10 minutes, at most two alive,
 * heavyweights included (measured: none drove a sighting out within its life). Raised from 4% and
 * one alive for the step 10 playtest (2026-12-04), to be tuned down after it.
 */
const LIFE_01: SectorLife = {
  recipe: SECTOR_01_RECIPE,
  // 600 s and six places since step 11f (the operator asked for longer lives): measured over 32 game hours,
  // about 28 arrivals an hour (29.7 at 480 s and five), 5.75 alive at once (4.85), a rhythm source alive 68%
  // of the time (60%). Longer lives with five places alone gave fewer arrivals (25 an hour).
  lifetime: 600,
  lifeWeight: 0.1,
  startAlive: 3,
  minAlive: 3,
  maxAlive: 6,
  spawnEvery: 120,
  arrival: [0.5, 1],
  clearOfShips: 500,
  separation: 420,
  // The safeguard: `on: false` and no sighting weighs below zero.
  negative: { on: true, share: 0.25, most: 2 },
  // Fed by what it holds (the refill, rules v43).
  feed: FEED,
};

/**
 * Nullspace (build order step 9b): rare sightings in the hidden layer, which push ours where ours
 * pull. Nothing of them reaches a ship's senses; they are found only by what they do. At most one
 * alive, none at the start, a new one about every 10 minutes (the first some 7 to 12 minutes in),
 * otherwise as Realspace's: the same objects, lifetimes, zone and arrival speeds, clear of ships,
 * kept apart only from its own layer. The chaotic flows stay in: measured over 8 worlds of an hour,
 * a heavy hidden flow shoves visible sightings by a few units a second but drove none into the edge,
 * and without them a hidden body is barely felt (GAME_01_NULLSPACE_GAME_PLAN.md › Progress).
 */
const NULL_LIFE_01: SectorLife = { ...LIFE_01, startAlive: 0, minAlive: 0, maxAlive: 1, spawnEvery: 600 };

/** The playable sector: seeded, anomalies anywhere in the 3D volume. */
export const SECTOR_01: SectorDef = {
  ...generateSector({
    id: 'sector-01',
    name: 'Sector 01 · First Reach',
    seed: 'geometrica-p2',
    radius: 1400,
    // Where the galaxy's rim begins: 2.5 × as far out as sightings spawn, beyond the landmarks
    // (1.7–2.3 × 1,400). Past it a steep hill (physics.ts RIM) turns back whatever coasts out
    // slower than 40 units/s; the game never shows where it is.
    edge: 3500,
    units: START_FLEET,
    recipe: SECTOR_01_RECIPE,
    clearZone: 420,
    separation: 420,
    laws: LAWS_01,
    life: LIFE_01,
  }),
  nullLife: NULL_LIFE_01,
  // The economy (build order step 11a): the Mothership starts with ENERGY.start in its store.
  economy: { start: ENERGY.start },
};

/**
 * The second galaxy (build order step 10c): a copy of Sector 01's rules and recipe from its own seed
 * (point 14), the same kinds in new places and at new times, with no fleet: ships reach it by crossing.
 * Its ids begin `g2-`, so none meets one of Sector 01's. Where it lies comes from the universe's seed
 * (sim/universe.ts), 30,000 beyond Sector 01's rim.
 */
export const GALAXY_02: SectorDef = {
  ...generateSector({
    id: 'galaxy-02',
    name: 'Galaxy 02 · Far Reach',
    seed: 'geometrica-p2/galaxy-02',
    radius: 1400,
    edge: 3500,
    units: [],
    recipe: SECTOR_01_RECIPE,
    clearZone: 420,
    separation: 420,
    laws: LAWS_01,
    life: LIFE_01,
  }),
  nullLife: NULL_LIFE_01,
  idPrefix: 'g2-',
};

/** A recipe entry's own object, placed by hand: its family and numbers (the middle of its ranges). */
const placed = (e: (typeof CLASSIC)[keyof typeof CLASSIC], numbers: Record<string, number> = {}) => {
  const s = settingOf(e);
  return { generator: s.generator, params: { ...s.params, ...numbers } };
};

/** Hand-placed layout used by tests and scripted sessions — never changes with the generator. */
export const FIXTURE_01: SectorDef = {
  id: 'fixture-01',
  name: 'Fixture 01',
  seed: 'geometrica-p1',
  radius: 1400,
  units: START_FLEET,
  anomalies: [
    { id: 'an-a', ...placed(CLASSIC.cell24, { omega1: 0.31, omega2: 0.17 }), pos: [430, 35, -270], radius: 26 },
    { id: 'an-b', ...placed(CLASSIC.ring5, { F: 8 }), pos: [-390, -45, 440], radius: 34 },
  ],
  landmarks: [],
};

/** Look-alikes within reach of the start — for tests of misleading vs. confirming evidence. */
export const FIXTURE_02: SectorDef = {
  id: 'fixture-02',
  name: 'Fixture 02',
  seed: 'geometrica-p2-fixture',
  radius: 1400,
  units: START_FLEET,
  anomalies: [
    { id: 'an-t', ...placed(CLASSIC.tesseract, { omega1: 0.27, omega2: 0.19 }), pos: [260, 60, 0], radius: 24 },
    { id: 'an-o', ...placed(CLASSIC.loop, { period: 40 }), pos: [-260, -60, 0], radius: 30 },
    { id: 'an-f', ...placed(CLASSIC.torusFaint, { faint: 0.37 }), pos: [0, 120, 300], radius: 30 },
  ],
  landmarks: [],
};

/** One object sighted twice, and a look-alike — for tests of linking sightings in the logbook. */
export const FIXTURE_03: SectorDef = {
  id: 'fixture-03',
  name: 'Fixture 03',
  seed: 'geometrica-p2-recur',
  radius: 1400,
  units: START_FLEET,
  anomalies: [
    { id: 'an-x', identity: 'tesseract-1', ...placed(CLASSIC.tesseract, { omega1: 0.27, omega2: 0.19 }), pos: [260, 60, 0], radius: 24 },
    { id: 'an-y', identity: 'tesseract-1', ...placed(CLASSIC.tesseract, { omega1: 0.27, omega2: 0.19 }), pos: [-260, -60, 0], radius: 26, phase: 37 },
    { id: 'an-z', identity: 'sixteen-1', ...placed(CLASSIC.cell16, { omega1: 0.23, omega2: 0.29 }), pos: [0, 120, 300], radius: 22 },
  ],
  landmarks: [],
};

const SECTORS: Record<string, SectorDef> = {
  [SECTOR_01.id]: SECTOR_01,
  [GALAXY_02.id]: GALAXY_02,
  [FIXTURE_01.id]: FIXTURE_01,
  [FIXTURE_02.id]: FIXTURE_02,
  [FIXTURE_03.id]: FIXTURE_03,
};

export function sectorById(id: string): SectorDef {
  const s = SECTORS[id];
  if (!s) throw new Error(`unknown sector ${id}`);
  return s;
}
