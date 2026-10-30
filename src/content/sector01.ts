import type { UnitKind, Vec3 } from '../shared/protocol';
import type { Laws } from '../sim/physics';
import { generateSector } from '../sim/sectorGen';
import type { SectorDef } from '../sim/world';
import { CATALOG_P2 } from './catalog';

// AUTHORITATIVE CONTENT — contains hidden anomaly specs. Import only from src/sim or
// src/server, never from src/client (the client learns about anomalies through
// instruments alone).

export const START_FLEET: { id: string; kind: UnitKind; name: string; pos: Vec3 }[] = [
  { id: 'wf-1', kind: 'witness_frame', name: 'Witness Frame', pos: [0, 0, 0] },
  { id: 'ps-1', kind: 'parallax_scout', name: 'Parallax Scout A', pos: [20, 2, 14] },
  { id: 'ps-2', kind: 'parallax_scout', name: 'Parallax Scout B', pos: [-20, 2, 14] },
  { id: 'fp-1', kind: 'flow_probe', name: 'Flow Probe', pos: [0, 5, -18] },
  { id: 'anc-1', kind: 'anchor', name: 'Anchor', pos: [0, -4, 32] },
  { id: 'tnd-1', kind: 'tender', name: 'Tender', pos: [0, 6, -40] },
  { id: 'gm-1', kind: 'gravimeter', name: 'Gravimeter', pos: [18, -6, -30] },
];

/**
 * The sector's physics: real vacuum gravity. What each anomaly weighs comes from its own motion
 * (physics.ts anomalyMass). The chaotic flows move by far the fastest for their size, so they are
 * the heavyweights (about 100× the rest): with these laws one pulls about 2 units/s² at a
 * parallax pair's stations and about 5 at the Flow Probe's (its engines at about half), and from
 * inside the heaviest no Flow Probe can climb out; a rigid shape barely pulls at all.
 * Tuned 2026-10-30 from a sweep of 256 worlds (lab/sweeps/gravity.html): "felt, not wild".
 */
export const LAWS_01: Laws = { G: 1, massScale: 0.15, c: Infinity };

/** The playable sector: seeded, anomalies anywhere in the 3D volume. */
export const SECTOR_01: SectorDef = generateSector({
  id: 'sector-01',
  name: 'Sector 01 · First Reach',
  seed: 'geometrica-p2',
  radius: 1400,
  units: START_FLEET,
  catalog: CATALOG_P2,
  clearZone: 420,
  separation: 420,
  // Sightings come and go: about 8 minutes each unwatched, 3 to 5 alive, a new one about every
  // 2 minutes, coasting in slowly (in a vacuum nothing slows them: faster arrivals mostly coasted
  // out of the sector before their clocks ran out). Tuning numbers, to be adjusted after playtesting.
  laws: LAWS_01,
  life: {
    catalog: CATALOG_P2,
    lifetime: 480,
    startAlive: 3,
    minAlive: 3,
    maxAlive: 5,
    spawnEvery: 120,
    arrival: [0.5, 1],
    clearOfShips: 500,
    separation: 420,
  },
});

/** Hand-placed layout used by tests and scripted sessions — never changes with the generator. */
export const FIXTURE_01: SectorDef = {
  id: 'fixture-01',
  name: 'Fixture 01',
  seed: 'geometrica-p1',
  radius: 1400,
  units: START_FLEET,
  anomalies: [
    { id: 'an-a', generator: 'polytope24', params: { omega1: 0.31, omega2: 0.17 }, pos: [430, 35, -270], radius: 26 },
    { id: 'an-b', generator: 'lorenz96', params: { N: 5, F: 8, timeScale: 0.5 }, pos: [-390, -45, 440], radius: 34 },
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
    { id: 'an-t', generator: 'tesseract', params: { omega1: 0.27, omega2: 0.19 }, pos: [260, 60, 0], radius: 24 },
    { id: 'an-o', generator: 'periodicOrbit', params: { omega: (2 * Math.PI) / 40 }, pos: [-260, -60, 0], radius: 30 },
    { id: 'an-f', generator: 'torusFlow', params: { w1: 0.19, w2: 0.31, faint: 0.37 }, pos: [0, 120, 300], radius: 30 },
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
    { id: 'an-x', identity: 'tesseract-1', generator: 'tesseract', params: { omega1: 0.27, omega2: 0.19 }, pos: [260, 60, 0], radius: 24 },
    { id: 'an-y', identity: 'tesseract-1', generator: 'tesseract', params: { omega1: 0.27, omega2: 0.19 }, pos: [-260, -60, 0], radius: 26, phase: 37 },
    { id: 'an-z', identity: 'sixteen-1', generator: 'polytope16cell', params: { omega1: 0.23, omega2: 0.29 }, pos: [0, 120, 300], radius: 22 },
  ],
  landmarks: [],
};

const SECTORS: Record<string, SectorDef> = {
  [SECTOR_01.id]: SECTOR_01,
  [FIXTURE_01.id]: FIXTURE_01,
  [FIXTURE_02.id]: FIXTURE_02,
  [FIXTURE_03.id]: FIXTURE_03,
};

export function sectorById(id: string): SectorDef {
  const s = SECTORS[id];
  if (!s) throw new Error(`unknown sector ${id}`);
  return s;
}
