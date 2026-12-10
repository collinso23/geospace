// Vision (build order step 11g; design/done/GAME_01_11G_VISION_PLAN.md): whose coverage and whose path ahead is
// drawn, under each of the three choices (off, the selected, everything); what each senses works either way.

import { describe, expect, it } from 'vitest';
import { coverageOf } from '../src/client/coverage';
import { pathTargets } from '../src/client/pathAheadView';
import type { AnomalyView, UnitView } from '../src/shared/protocol';
import { pathAhead } from '../src/sim/pathAhead';
import { UNIT_STATS } from '../src/sim/units';

const unit = (id: string, kind: UnitView['kind'], extra: Partial<UnitView> = {}) => ({ id, kind, name: id, pos: [0, 0, 0], vel: [0, 0, 0], order: null, strain: 0, galaxy: 'one', ...extra }) as unknown as UnitView;
const sighting = (id: string, extra: Partial<AnomalyView> = {}) => ({ id, designation: id, pos: [0, 0, 0], vel: [0, 0, 0], radius: 20, state: 'detected', evidence: {}, galaxy: 'one', ...extra }) as unknown as AnomalyView;

describe('coverage drawn', () => {
  const units = [
    unit('wf-1', 'witness_frame'),
    unit('ps-1', 'parallax_scout'),
    unit('lb-1', 'listening_buoy', { placed: true }),
    unit('gm-1', 'gravimeter', { dockedIn: 'ms-1' }),
  ];

  it('off draws none; the selected, only those; everything, every ship and structure out in space', () => {
    expect(coverageOf(units, new Set(['wf-1']), 'off')).toEqual([]);
    expect(coverageOf(units, new Set(['wf-1']), 'selected').map((r) => r.id)).toEqual(['wf-1']);
    expect(coverageOf(units, new Set(), 'all').map((r) => r.id)).toEqual(['wf-1', 'ps-1', 'lb-1']);
  });

  it('a resolving reach for every ship that resolves, and a hearing reach for the Witness Frame and the wards', () => {
    const by = Object.fromEntries(coverageOf(units, new Set(), 'all').map((r) => [r.id, r]));
    expect(by['wf-1']).toMatchObject({ resolve: UNIT_STATS.witness_frame.detectRange, hear: 950 });
    expect(by['ps-1']).toMatchObject({ resolve: UNIT_STATS.parallax_scout.detectRange, hear: 0 });
    // A listening buoy resolves nothing, and hears to 1,000: a ward's coverage.
    expect(by['lb-1']).toMatchObject({ resolve: 0, hear: 1000 });
  });
});

describe('whose path ahead is drawn', () => {
  const inView = (g?: string) => g === 'one';
  const view = {
    units: [
      unit('rs-1', 'research_station', { placed: true }),
      unit('lb-1', 'listening_buoy', { placed: true, galaxy: 'two' }),
      unit('wf-1', 'witness_frame', { order: { type: 'move', phase: 'travel', target: [1, 0, 0], progress: 0 } as UnitView['order'] }),
      unit('ms-1', 'mothership', { order: { type: 'ride', phase: 'riding', anomalyId: 'an-b', target: [900, 0, 0], progress: 0 } as UnitView['order'] }),
      unit('rs-2', 'research_station', { dockedIn: 'ms-1' }),
    ],
    anomalies: [sighting('an-a'), sighting('an-b', { evidence: { mass: { value: -400 } } as AnomalyView['evidence'] }), sighting('an-c', { state: 'faded' }), sighting('an-d', { galaxy: 'two' })],
  };

  it('off draws none; the selected, the selected sighting and selected things that drift; everything, all that drift in view', () => {
    expect(pathTargets(view, inView, new Set(['rs-1']), 'an-a', 'off')).toEqual([]);
    expect(pathTargets(view, inView, new Set(['rs-1', 'wf-1']), 'an-a', 'selected')).toEqual(['an-a', 'rs-1']);
    // Gone from space, in another galaxy, docked, or under its own orders: none.
    expect(pathTargets(view, inView, new Set(), null, 'all')).toEqual(['an-a', 'an-b', 'rs-1', 'ms-1']);
  });

  it('a riding pair is one path: the Mothership’s is its partner’s', () => {
    const v = { ...view, rimSoundings: [], G: 1, c: 100, radius: 1400 };
    const byShip = pathAhead('ms-1', v), byPartner = pathAhead('an-b', v);
    expect(typeof byShip === 'string' || typeof byPartner === 'string').toBe(false);
    if (typeof byShip !== 'string' && typeof byPartner !== 'string') expect(byShip.id).toBe(byPartner.id);
  });
});
