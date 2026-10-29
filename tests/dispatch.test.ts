import { describe, expect, it } from 'vitest';
import { pairFor, shipsFor } from '../src/client/input/dispatch';
import type { OrderView, UnitKind, UnitView, Vec3 } from '../src/shared/protocol';

const busy: OrderView = { type: 'scan', phase: 'measuring', anomalyId: 'an-x', progress: 0.4 };
const ship = (id: string, kind: UnitKind, x: number, order: OrderView | null = null): UnitView =>
  ({ id, kind, name: id, instrument: 'projection', pos: [x, 0, 0], vel: [0, 0, 0], forward: [1, 0, 0], order }) as UnitView;
const at: Vec3 = [0, 0, 0];
const none = new Set<string>();

describe('who an anomaly-panel button sends', () => {
  const fleet = [ship('wf-far', 'witness_frame', 300), ship('wf-near', 'witness_frame', 50), ship('wf-busy', 'witness_frame', 10, busy)];

  it('the selected ships of that kind go, even a busy one', () => {
    expect(shipsFor('witness_frame', at, fleet, new Set(['wf-busy']))).toEqual({ ids: ['wf-busy'], selected: true });
    expect(shipsFor('witness_frame', at, fleet, new Set(['wf-far', 'wf-busy'])).ids).toEqual(['wf-far', 'wf-busy']);
  });

  it('with none of that kind selected, the nearest idle one goes, never a busy one', () => {
    expect(shipsFor('witness_frame', at, fleet, none)).toEqual({ ids: ['wf-near'], selected: false });
    expect(shipsFor('witness_frame', at, fleet, new Set(['fp-1']))).toEqual({ ids: ['wf-near'], selected: false }); // other kinds don't count
    expect(shipsFor('witness_frame', at, [ship('wf-busy', 'witness_frame', 10, busy)], none).ids).toEqual([]);
  });

  it('scouts go as a pair: the selected first, made up with the nearest idle scout', () => {
    const scouts = [ship('ps-a', 'parallax_scout', 200), ship('ps-b', 'parallax_scout', 40), ship('ps-c', 'parallax_scout', 90), ship('ps-d', 'parallax_scout', 20, busy)];
    expect(pairFor(at, scouts, none)).toEqual({ ids: ['ps-b', 'ps-c'], selected: 0 });
    expect(pairFor(at, scouts, new Set(['ps-a']))).toEqual({ ids: ['ps-a', 'ps-b'], selected: 1 });
    expect(pairFor(at, scouts, new Set(['ps-a', 'ps-d', 'ps-c']))).toEqual({ ids: ['ps-d', 'ps-c'], selected: 2 }); // the two nearest picked
    expect(pairFor(at, [ship('ps-a', 'parallax_scout', 200), ship('ps-d', 'parallax_scout', 20, busy)], none).ids).toEqual([]); // no idle pair
    expect(pairFor(at, [ship('ps-a', 'parallax_scout', 200), ship('ps-d', 'parallax_scout', 20, busy)], new Set(['ps-a'])).ids).toEqual([]); // a busy partner isn't taken
  });
});
