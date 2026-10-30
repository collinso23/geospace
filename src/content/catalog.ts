import type { CatalogEntry } from '../sim/sectorGen';

// AUTHORITATIVE CONTENT — the hidden objects a sector may hold. Sim side only.
// Look-alikes are deliberate: each pair can be told apart only by careful observation.
//   polytopes      → count points in a clean shadow
//   torus 5 vs 6   → a deep scan hears the faint sixth direction
//   torus vs loop  → watch longer than the loop's period
//   Lorenz 5 vs 6  → dimension and divergence
// Natural variation (`vary`): each object in a world gets its own rates within these ranges (and
// its own size), so what it weighs never names its kind. The loop's period stays 36–44 s, inside
// the 50 s watch. The tori keep their rates: varied, two of their motions can fall nearly in step
// over a scan's listening window and hide the faint direction even from a deep scan's edge check.
// Their faint direction may only grow louder.

const SPIN: CatalogEntry['vary'] = { omega1: [0.9, 1.1], omega2: [0.9, 1.1] };
const CHAOS: CatalogEntry['vary'] = { F: [0.95, 1.05] };

export const CATALOG_P2: CatalogEntry[] = [
  { generator: 'polytope24', params: { omega1: 0.31, omega2: 0.17 }, radius: 26, vary: SPIN },
  { generator: 'tesseract', params: { omega1: 0.27, omega2: 0.19 }, radius: 24, vary: SPIN },
  { generator: 'polytope16cell', params: { omega1: 0.23, omega2: 0.29 }, radius: 22, vary: SPIN },
  { generator: 'simplex5', params: { omega1: 0.35, omega2: 0.21 }, radius: 20, vary: SPIN },
  { generator: 'lorenz96', params: { N: 5, F: 8, timeScale: 0.5 }, radius: 34, vary: CHAOS },
  { generator: 'lorenz96', params: { N: 6, F: 8, timeScale: 0.5 }, radius: 36, vary: CHAOS },
  { generator: 'torusFlow', params: { w1: 0.21, w2: 0.34 }, radius: 30 },
  { generator: 'torusFlow', params: { w1: 0.19, w2: 0.31, faint: 0.37 }, radius: 30, vary: { faint: [1, 1.1] } },
  { generator: 'periodicOrbit', params: { omega: (2 * Math.PI) / 40 }, radius: 30, vary: { omega: [40 / 44, 40 / 36] } },
];
