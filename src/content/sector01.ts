import type { SectorDef } from '../sim/world';

// AUTHORITATIVE CONTENT — contains hidden anomaly specs. Import only from src/sim or
// src/server, never from src/client (the client learns about anomalies through
// instruments alone).

export const SECTOR_01: SectorDef = {
  id: 'sector-01',
  name: 'Sector 01 · First Reach',
  seed: 'geometrica-p1',
  units: [
    { id: 'wf-1', kind: 'witness_frame', name: 'Witness Frame', pos: [0, 0, 0] },
    { id: 'ps-1', kind: 'parallax_scout', name: 'Parallax Scout A', pos: [20, 2, 14] },
    { id: 'ps-2', kind: 'parallax_scout', name: 'Parallax Scout B', pos: [-20, 2, 14] },
    { id: 'fp-1', kind: 'flow_probe', name: 'Flow Probe', pos: [0, 5, -18] },
  ],
  anomalies: [
    {
      id: 'an-a',
      designation: 'Anomaly α',
      generator: 'polytope24',
      params: { omega1: 0.31, omega2: 0.17 },
      pos: [430, 35, -270],
      radius: 26,
    },
    {
      id: 'an-b',
      designation: 'Anomaly β',
      generator: 'lorenz96',
      params: { N: 5, F: 8, timeScale: 0.5 },
      pos: [-390, -45, 440],
      radius: 34,
    },
  ],
};
