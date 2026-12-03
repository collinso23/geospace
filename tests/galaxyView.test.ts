// Seeing two galaxies (build order step 10c, Part 4). The welcome names every galaxy and where it
// lies (public, as the landmarks are), never a rim's edge; the client draws only the galaxy in view
// and the gap beyond its rim (one frame); a ship in the gap says where it is heading, from where the
// galaxies lie and its own motion alone.

import { describe, expect, it } from 'vitest';
import { SECTOR_01 } from '../src/content/sector01';
import { GameHost } from '../src/server/host';
import type { AnomalyView, GalaxyInfo, ServerMessage, Snapshot, UnitView, Vec3 } from '../src/shared/protocol';
import { frameOf } from '../src/shared/protocol';
import { ClientStore } from '../src/client/store';
import { tripWords } from '../src/client/ui/trip';

const layout = { radius: 1400, lightSpeed: 100, landmarks: [] };
const galaxies: GalaxyInfo[] = [
  { id: 'one', name: 'One · Home', at: [0, 0, 0], layout },
  { id: 'two', name: 'Two · Far', at: [37000, 0, 0], layout },
];
const unit = (id: string, galaxy: string, pos: Vec3 = [0, 0, 0], vel: Vec3 = [0, 0, 0]): UnitView =>
  ({ id, kind: 'parallax_scout', name: id, galaxy, instrument: 'projection', pos, vel, forward: [1, 0, 0], order: null, strain: 0 }) as UnitView;
const sighting = (id: string, galaxy: string): AnomalyView => ({ id, galaxy, designation: id, pos: [0, 0, 0], vel: [0, 0, 0], radius: 10, state: 'detected', evidence: {} }) as unknown as AnomalyView;

function storeWith(units: UnitView[], anomalies: AnomalyView[]): ClientStore {
  const store = new ClientStore();
  store.apply({ kind: 'welcome', rulesVersion: 51, protocolVersion: 1, sectorId: 'one', sectorName: 'One · Home', tickHz: 10, layout, fieldGuide: { pages: [] } as never, galaxies });
  const snapshot = { tick: 1, time: 0.1, speed: 1, units, anomalies, signals: units.map((u) => ({ fromUnitId: u.id, bearing: [1, 0, 0] as Vec3, strength: 1 })), logbook: { entries: [], seen: 0, completed: 0 }, unseen: [] } as unknown as Snapshot;
  store.apply({ kind: 'snapshot', snapshot });
  return store;
}

describe('seeing two galaxies', () => {
  it('the welcome names every galaxy and where it lies, and never where a rim begins', () => {
    const sent: ServerMessage[] = [];
    new GameHost((m) => sent.push(m), SECTOR_01).handle({ kind: 'hello' });
    const welcome = sent.find((m) => m.kind === 'welcome');
    if (welcome?.kind !== 'welcome') throw new Error('no welcome');
    const gs = welcome.galaxies!;
    expect(gs.map((g) => g.id)).toEqual(['sector-01', 'galaxy-02']);
    expect(gs[0].at).toEqual([0, 0, 0]);
    expect(Math.hypot(...gs[1].at)).toBeCloseTo(37000, 6);
    expect(gs[1].name).toBe('Galaxy 02 · Far Reach');
    for (const g of gs) {
      expect('edge' in g.layout).toBe(false);
      expect(g.layout.landmarks.length).toBeGreaterThan(0);
    }
    // Each galaxy its own landmarks.
    expect(gs[1].layout.landmarks).not.toEqual(gs[0].layout.landmarks);
  });

  it('draws only the galaxy in view and the gap beyond its rim, and the switcher moves the view', () => {
    const store = storeWith([unit('a', 'one'), unit('b', 'one:gap'), unit('c', 'two')], [sighting('x', 'one'), sighting('y', 'two')]);
    expect(store.galaxyInView).toBe('one');
    let f = store.frame()!;
    expect(f.units.map((u) => u.id)).toEqual(['a', 'b']);
    expect(f.anomalies.map((a) => a.id)).toEqual(['x']);
    expect(f.signals.map((s) => s.fromUnitId)).toEqual(['a', 'b']);
    const said: string[] = [];
    store.on((e) => said.push(e.type));
    store.setGalaxyInView('two');
    expect(said).toEqual(['view']);
    f = store.frame()!;
    expect(f.units.map((u) => u.id)).toEqual(['c']);
    expect(f.anomalies.map((a) => a.id)).toEqual(['y']);
    expect(store.inViewGalaxy?.name).toBe('Two · Far');
    // A galaxy that doesn't exist changes nothing.
    store.setGalaxyInView('three');
    expect(store.galaxyInView).toBe('two');
    expect(store.placeName('one:gap')).toBe('the gap beyond One · Home');
    expect(frameOf('one:gap', 'one')).toBe('one');
    expect(frameOf(undefined, 'one')).toBe('one');
  });

  it('a ship in the gap says the galaxy it is closing on, how far its middle is and how long at this speed', () => {
    const at = (pos: Vec3, vel: Vec3) => tripWords({ galaxy: 'one:gap', pos, vel }, galaxies, 'one');
    expect(at([10000, 0, 0], [45, 0, 0])).toBe('In the gap beyond One · Home · Two · Far: 27,000 to its middle, about 10 min at this speed');
    expect(at([10000, 0, 0], [-45, 0, 0])).toBe('In the gap beyond One · Home · One · Home: 10,000 to its middle, about 4 min at this speed');
    expect(at([10000, 0, 0], [0, 45, 0])).toBe('In the gap beyond One · Home · closing on no galaxy · 10,000 from its middle');
    expect(tripWords({ galaxy: 'one', pos: [0, 0, 0], vel: [45, 0, 0] }, galaxies, 'one')).toBeNull();
  });
});
