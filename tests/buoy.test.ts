// The listening buoy (build order step 11c, Part 4; design/GAME_01_BUOY_PLAN.md): built by the yard and
// posted once; it hears arrivals within 1,000 by bearing (step 11e), as the Witness Frame does, but
// resolves nothing, slows no clock, counts toward the fleet limit, and in place drifts under gravity.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SECTOR_01 } from '../src/content/sector01';
import type { Scenario } from '../src/shared/lab';
import { KINDS } from '../src/sim/kinds';
import { len3 } from '../src/sim/math/vec';
import { scenarioSector } from '../src/sim/scenario';
import { buildSnapshot } from '../src/sim/visibility';
import { World } from '../src/sim/world';

const SCENARIO = JSON.parse(readFileSync('lab/scenarios/buoy.json', 'utf8')) as Scenario;
const run = (w: World, ticks: number) => {
  for (let i = 0; i < ticks; i++) w.step();
};
const said = (w: World, re: RegExp) => w.events.filter((e) => re.test(e.text)).map((e) => e.text);
/** The buoy scenario, its 24-cell put somewhere else, standing still. */
const withSighting = (pos: [number, number, number]): Scenario => ({ ...SCENARIO, anomalies: [{ ...SCENARIO.anomalies[0], pos, vel: [0, 0, 0] }] });

describe('the listening buoy', () => {
  it('is a light structure that hears to 1,000 and resolves nothing', () => {
    const k = KINDS.listening_buoy;
    expect([k.category, k.stats.faintRange, k.stats.detectRange, k.stats.mass, k.orders.length, k.buildable]).toEqual(['structure', 1000, 0, 2, 0, true]);
    expect(k.charge).toBeUndefined();
  });

  it('the yard builds it (20,000 heat, 30 s); undocked and moved once, it is in place, listening', () => {
    const w = new World(SECTOR_01);
    w.step();
    const heat = w.unit('ms-1')!.stores!.heat;
    expect(w.submit({ type: 'build', unitId: 'ms-1', kind: 'listening_buoy' }).ok).toBe(true);
    run(w, 305);
    const lb = w.unit('lb-1')!;
    expect([lb.name, lb.dockedIn]).toEqual(['Listening Buoy 1', 'ms-1']);
    expect(w.unit('ms-1')!.stores!.heat).toBeCloseTo(heat - 20_000 + 50 * 30.5, 6);
    expect(w.fleetCount()).toBe(10);
    w.submit({ type: 'undock', unitIds: ['lb-1'] });
    w.step();
    expect(w.submit({ type: 'move', unitIds: ['lb-1'], target: [600, 0, 900] }).ok).toBe(true);
    run(w, 1200);
    expect(lb.placed).toBe(true);
    expect(said(w, /^Listening Buoy 1 is in place: its engines are off for good/)).toHaveLength(1);
  });

  it('hears a sighting coasting in within 1,000, by bearing, where the Witness Frame hears nothing', () => {
    const w = new World(scenarioSector(SCENARIO));
    let heard = -1;
    for (let t = 0; t < 400 && heard < 0; t++) {
      w.step();
      if (buildSnapshot(w, 1).signals.some((s) => s.fromUnitId === 'lb-1')) heard = t;
    }
    expect(heard).toBeGreaterThan(150);
    expect(heard).toBeLessThan(300);
    const s = buildSnapshot(w, 1).signals;
    expect(s.map((x) => x.fromUnitId)).toEqual(['lb-1']);
    expect(said(w, /^Listening Buoy 1 senses a faint distortion on bearing \d+°\. Distance unknown\.$/)).toHaveLength(1);
    expect(w.anomaly('an')!.detected).toBe(false);
  });

  it('hears nothing past 1,000', () => {
    const w = new World(scenarioSector(withSighting([2026, 0, 0])));
    run(w, 100);
    expect(said(w, /senses a faint distortion/)).toHaveLength(0);
    expect(buildSnapshot(w, 1).signals).toHaveLength(0);
  });

  it('never resolves a sighting, even one right over it; and it slows no clock', () => {
    const w = new World(scenarioSector(withSighting([905, 0, 0])));
    run(w, 100);
    const an = w.anomaly('an')!;
    expect(an.detected).toBe(false);
    expect(said(w, /^Listening Buoy 1 senses a faint distortion/)).toHaveLength(1);
    // Only ships at work slow a clock; beside it, the buoy doesn't.
    const alone = new World(scenarioSector({ ...withSighting([905, 0, 0]), units: SCENARIO.units.filter((u) => u.id !== 'lb-1') }));
    run(alone, 100);
    expect(an.rate).toBe(alone.anomaly('an')!.rate);
  });

  it('in place it drifts under gravity, toward the sighting passing it', () => {
    const w = new World(scenarioSector(SCENARIO));
    run(w, 600);
    const lb = w.unit('lb-1')!;
    expect(lb.placed).toBe(true);
    expect(len3(lb.vel)).toBeGreaterThan(0.001);
    expect(lb.vel[0]).toBeGreaterThan(0);
  });
});

describe('a structure senses only once placed (step 12)', () => {
  it('a buoy flying past a sighting hears nothing; placed, it hears', () => {
    const scenario: Scenario = { ...withSighting([1500, 0, 0]), units: [{ id: 'lb-1', kind: 'listening_buoy', name: 'Listening Buoy 1', pos: [0, 0, 0] }] };
    const w = new World(scenarioSector(scenario));
    w.step();
    expect(w.submit({ type: 'move', unitIds: ['lb-1'], target: [700, 0, 0] }).ok).toBe(true);
    let heardFlying = false;
    for (let t = 0; t < 1200 && !w.unit('lb-1')!.placed; t++) {
      w.step();
      // Past x = 474 the sighting is within hearing of its surface: in flight it still hears nothing
      // (the tick it is placed, it hears at once).
      if (!w.unit('lb-1')!.placed && (buildSnapshot(w, 1).signals.length || said(w, /senses a faint distortion/).length)) heardFlying = true;
    }
    expect(w.unit('lb-1')!.placed).toBe(true);
    expect(heardFlying).toBe(false);
    run(w, 2);
    expect(buildSnapshot(w, 1).signals.map((s) => s.fromUnitId)).toEqual(['lb-1']);
    expect(said(w, /^Listening Buoy 1 senses a faint distortion/)).toHaveLength(1);
  });
});
