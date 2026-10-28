import type { CatalogEntry } from '../sim/sectorGen';

// AUTHORITATIVE CONTENT — the hidden objects a sector may hold. Sim side only.
// Look-alikes are deliberate: each pair can be told apart only by careful observation.
//   polytopes      → count points in a clean shadow
//   torus 5 vs 6   → a deep scan hears the faint sixth direction
//   torus vs loop  → watch longer than the loop's period
//   Lorenz 5 vs 6  → dimension and divergence

export const CATALOG_P2: CatalogEntry[] = [
  { generator: 'polytope24', params: { omega1: 0.31, omega2: 0.17 }, radius: 26 },
  { generator: 'tesseract', params: { omega1: 0.27, omega2: 0.19 }, radius: 24 },
  { generator: 'polytope16cell', params: { omega1: 0.23, omega2: 0.29 }, radius: 22 },
  { generator: 'simplex5', params: { omega1: 0.35, omega2: 0.21 }, radius: 20 },
  { generator: 'lorenz96', params: { N: 5, F: 8, timeScale: 0.5 }, radius: 34 },
  { generator: 'lorenz96', params: { N: 6, F: 8, timeScale: 0.5 }, radius: 36 },
  { generator: 'torusFlow', params: { w1: 0.21, w2: 0.34 }, radius: 30 },
  { generator: 'torusFlow', params: { w1: 0.19, w2: 0.31, faint: 0.37 }, radius: 30 },
  { generator: 'periodicOrbit', params: { omega: (2 * Math.PI) / 40 }, radius: 30 },
];
