import type { CatalogEntry } from '../sim/sectorGen';

// AUTHORITATIVE CONTENT — the hidden objects a sector may hold. Sim side only.

export const CATALOG_P2: CatalogEntry[] = [
  { generator: 'polytope24', params: { omega1: 0.31, omega2: 0.17 }, radius: 26 },
  { generator: 'lorenz96', params: { N: 5, F: 8, timeScale: 0.5 }, radius: 34 },
];
