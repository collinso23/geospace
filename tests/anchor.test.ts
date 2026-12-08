import { describe, expect, it } from 'vitest';
import { SECTOR_01_RECIPE } from '../src/content/recipes';
import { START_FLEET } from '../src/content/sector01';
import { ANCHOR_FACTOR, type SectorLife } from '../src/sim/lifecycle';
import { add3 } from '../src/sim/math/vec';
import { ANCHOR } from '../src/sim/units';
import { KINDS } from '../src/sim/kinds';
import { buildSnapshot } from '../src/sim/visibility';
import { World, type SectorDef } from '../src/sim/world';

const life: SectorLife = { recipe: SECTOR_01_RECIPE, lifetime: 300, startAlive: 3, minAlive: 3, maxAlive: 5, spawnEvery: 60, arrival: [2, 4], clearOfShips: 500, separation: 300 };
const sector: SectorDef = { id: 'anchor-test', name: 'Anchor test', seed: 'anchor-test', radius: 1400, units: START_FLEET, anomalies: [], landmarks: [], life };
const run = (w: World, ticks: number) => {
  for (let i = 0; i < ticks; i++) w.step();
};

/** The Anchor beside a sighting, found, ordered to hold its clock (not its place), and holding. */
function holding(time = true, place = false, phase = 'holding') {
  const w = new World(sector);
  const a = w.anomalies[0];
  const anchor = w.unit('anc-1')!;
  anchor.pos = add3(a.pos, [a.def.radius + 70, 0, 0]);
  w.step();
  expect(a.detected).toBe(true);
  expect(w.submit({ type: 'stabilize', unitId: 'anc-1', anomalyId: a.def.id, time, place }).ok).toBe(true);
  for (let t = 0; t < 400 && (anchor.order as { phase?: string } | null)?.phase !== phase; t++) w.step();
  expect((anchor.order as { phase?: string } | null)?.phase).toBe(phase);
  w.step();
  return { w, a, anchor };
}

describe('the Anchor', () => {
  it('starts in the fleet, fully charged, and shows its charge', () => {
    const w = new World(sector);
    expect(w.unit('anc-1')!.charge).toBe(1);
    const view = buildSnapshot(w, 1).units.find((u) => u.id === 'anc-1')!;
    expect(view).toMatchObject({ kind: 'anchor', instrument: null, charge: 1 });
    expect(buildSnapshot(w, 1).units.find((u) => u.id === 'wf-1')!.charge).toBeUndefined();
  });

  it('holds a sighting steady: its clock slows a lot, and the charge drains while it holds', () => {
    const { w, a, anchor } = holding();
    expect(a.rate).toBeCloseTo(ANCHOR_FACTOR);
    const before = { charge: anchor.charge!, life: a.life };
    run(w, 100);
    expect(before.life - a.life).toBeCloseTo(100 * 0.1 * ANCHOR_FACTOR, 5);
    expect(before.charge - anchor.charge!).toBeCloseTo(100 * 0.1 / ANCHOR.drainSeconds, 6);
    const view = buildSnapshot(w, 1);
    expect(view.units.find((u) => u.id === 'anc-1')!.order).toMatchObject({ type: 'stabilize', phase: 'holding', anomalyId: a.def.id });
    expect(view.anomalies.find((x) => x.id === a.def.id)!.clock!.rate).toBeCloseTo(ANCHOR_FACTOR);
  });

  it('lets go when the charge runs out, then recharges while idle, and refuses to start nearly empty', () => {
    const { w, a, anchor } = holding();
    anchor.charge = 0.0005;
    w.step();
    expect(anchor.order).toBeNull();
    expect(w.events.some((e) => e.text.includes('charge spent; released'))).toBe(true);
    w.step();
    expect(a.rate).toBe(1);
    const empty = anchor.charge!;
    run(w, 100);
    expect(anchor.charge! - empty).toBeCloseTo(100 * 0.1 / KINDS.anchor.charge!.seconds, 6);
    anchor.charge = ANCHOR.minCharge / 2;
    const r = w.submit({ type: 'stabilize', unitId: 'anc-1', anomalyId: a.def.id });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/charge/);
  });

  it('follows a sighting for free with both holds off, and switches holds on the way', () => {
    const { w, a, anchor } = holding(false, false, 'following');
    expect(a.rate).toBe(1);
    anchor.charge = 0.5;
    run(w, 100);
    expect(anchor.charge).toBeCloseTo(0.5 + (100 * 0.1) / KINDS.anchor.charge!.seconds, 6);
    expect(w.submit({ type: 'setAnchor', unitId: 'anc-1', time: true, place: false }).ok).toBe(true);
    w.step();
    w.step();
    expect((anchor.order as { phase: string }).phase).toBe('holding');
    expect(a.rate).toBeCloseTo(ANCHOR_FACTOR);
    expect(buildSnapshot(w, 1).units.find((u) => u.id === 'anc-1')!.order!.holds).toEqual({ time: true, place: false });
    expect(w.submit({ type: 'setAnchor', unitId: 'wf-1', time: true, place: false }).ok).toBe(false);
    anchor.order = null;
    expect(w.submit({ type: 'setAnchor', unitId: 'anc-1', time: true, place: false }).ok).toBe(false);
  });

  it('only the Anchor stabilizes, and its station rides along with the sighting', () => {
    const { w, a, anchor } = holding();
    expect(w.submit({ type: 'stabilize', unitId: 'wf-1', anomalyId: a.def.id }).ok).toBe(false);
    run(w, 100);
    expect(Math.abs(Math.hypot(...([0, 1, 2].map((i) => anchor.pos[i] - a.pos[i]) as [number, number, number])) - (a.def.radius + ANCHOR.standoff))).toBeLessThan(1);
  });
});
