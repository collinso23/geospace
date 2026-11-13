// The map's edge: a soft wall that turns everything back, each body's bounce from its own weight,
// and what ships do near it.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FIXTURE_01, SECTOR_01 } from '../src/content/sector01';
import type { Scenario } from '../src/shared/lab';
import type { Vec3 } from '../src/shared/protocol';
import type { AnomalyDef } from '../src/sim/anomalies/spec';
import { applyEdit } from '../src/sim/labView';
import { len3 } from '../src/sim/math/vec';
import { WALL, stepFree, wallEnergy, wallPush, type Body, type Laws } from '../src/sim/physics';
import { scenarioFromWorld, scenarioSector } from '../src/sim/scenario';
import { UNIT_STATS } from '../src/sim/units';
import { World, type SectorDef } from '../src/sim/world';

const file = (name: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../lab/scenarios/${name}.json`), 'utf8')) as Scenario;
const NONE: Laws = { G: 0, massScale: 0.15, c: Infinity };
const k = WALL.stiffness, w = WALL.onset;

/** One body thrown straight at an edge 500 out, until it is back inside: how deep it went, how long it was in, its energy's drift, how it left. */
function bounce(mass: number, speed: number) {
  const edge = 500;
  const b: Body = { id: 'b', pos: [480, 0, 0], vel: [speed, 0, 0], mass, radius: 1 };
  const energy = () => 0.5 * mass * len3(b.vel) ** 2 + wallEnergy(b.pos, mass, edge);
  const before = energy();
  let depth = 0, ticks = 0, entered = false;
  for (let t = 0; t < 1e6; t++) {
    stepFree([b], [], NONE, 0.1, edge);
    const d = len3(b.pos) - edge;
    if (d > 0) {
      entered = true;
      ticks++;
      depth = Math.max(depth, d);
    } else if (entered) break;
  }
  return { depth, seconds: ticks * 0.1, drift: before > 0 ? Math.abs(energy() - before) / before : 0, vel: b.vel };
}

describe('the wall at the edge', () => {
  it('pushes only past the edge, toward the centre, starting smoothly from nothing', () => {
    expect(wallPush([0, 499.9, 0], 10, 500)).toEqual([0, 0, 0]);
    expect(wallPush([0, 9000, 0], 10, Infinity)).toEqual([0, 0, 0]);
    const p = wallPush([0, 0, -530], 10, 500);
    expect(p[2]).toBeGreaterThan(0);
    expect(Math.hypot(p[0], p[1])).toBe(0);
    // Its push (a force, for a body of weight 1) grows from nothing, and over the onset its stiffness rises to the spring's.
    const f = (d: number) => -wallPush([500 + d, 0, 0], 1, 500)[0];
    expect(f(1e-6)).toBeLessThan(1e-9);
    expect(f(w - 1e-7)).toBeCloseTo(f(w + 1e-7), 5);
    expect((f(w + 1e-4) - f(w - 1e-4)) / 2e-4).toBeCloseTo(k, 2);
    expect(f(40) - f(30)).toBeCloseTo(10 * k, 6);
    // Its energy is what the push stores: the energy's slope is the push.
    const e = (d: number) => wallEnergy([500 + d, 0, 0], 1, 500);
    for (const d of [3, w, 25]) expect((e(d + 1e-4) - e(d - 1e-4)) / 2e-4).toBeCloseTo(f(d), 4);
  });

  it('keeps energy through a bounce, for anything from a cloud to a heavy flow, slow or fast', () => {
    for (const m of [13, 60, 250, 20000]) for (const v of [1, 5, 30]) expect(bounce(m, v).drift, `weight ${m} at ${v} u/s`).toBeLessThan(1e-4);
  });

  it('a heavier body sinks deeper and stays longer; a deep bounce follows the spring, and leaves as fast as it came', () => {
    const light = bounce(60, 5), heavy = bounce(2000, 5);
    expect(heavy.depth).toBeGreaterThan(3 * light.depth);
    expect(heavy.seconds).toBeGreaterThan(3 * light.seconds);
    for (const [m, v] of [[250, 30], [2000, 20], [20000, 5]]) {
      const r = bounce(m, v), s = Math.sqrt(m / k);
      expect(Math.abs(r.seconds / (Math.PI * s) - 1), `time in the wall, weight ${m}`).toBeLessThan(0.05);
      expect(Math.abs(r.depth / (v * s + w / 2) - 1), `depth, weight ${m}`).toBeLessThan(0.05);
      expect(r.vel[0]).toBeCloseTo(-v, 2);
    }
  });

  it('a weightless body meets it as the lightest body does, and nothing becomes infinite', () => {
    const none = bounce(0, 5), lightest = bounce(WALL.lightest, 5);
    expect(Number.isFinite(none.depth)).toBe(true);
    expect(none.depth).toBeCloseTo(lightest.depth, 9);
    expect(none.vel[0]).toBeCloseTo(-5, 1);
  });
});

const SHAPE = { mirrors: 4, m1: 3, m2: 3, m3: 3, off: 1, omega1: 0.35, omega2: 0.21 };
const shape = (id: string, pos: Vec3, vel?: Vec3): AnomalyDef => ({ id, generator: 'mirrorShape', params: SHAPE, pos, radius: 20, ...(vel ? { vel } : {}) });
/** A lab world with its edge 500 out, everything found from the start. */
const sector = (anomalies: AnomalyDef[], units: SectorDef['units'] = [], laws: Laws = NONE): SectorDef => ({
  id: 'edge', name: 'Edge', seed: 'edge', radius: 200, edge: 500, units, anomalies, landmarks: [], laws, lab: true, revealAll: true,
});
const ship = (id: string, kind: SectorDef['units'][number]['kind'], pos: Vec3, vel?: Vec3) => ({ id, kind, name: id, pos, ...(vel ? { vel } : {}) });
const run = (wd: World, ticks: number, each?: () => void) => {
  for (let t = 0; t < ticks; t++) {
    wd.step();
    each?.();
  }
};
const said = (wd: World) => wd.events.filter((e) => e.type === 'edge_bounce');

describe('sightings at the edge', () => {
  it('one thrown outward turns back, is never lost, and its reaching the edge is said once', () => {
    const wd = new World(sector([shape('an-a', [0, 0, 400], [0, 0, 20])]));
    run(wd, 300);
    const a = wd.anomaly('an-a')!;
    expect(a.faded).toBe(false);
    expect(len3(a.pos)).toBeLessThan(500);
    expect(a.vel[2]).toBeCloseTo(-20, 0);
    expect(said(wd)).toHaveLength(1);
    expect(said(wd)[0]).toMatchObject({ refs: { anomalyId: 'an-a' } });
    expect(said(wd)[0].text).toMatch(/reached the edge of the sector and is turning back/);
    expect(wd.edgeBounces.map((b) => b.anomalyId)).toEqual(['an-a']);
  });

  it('one nobody has found says nothing, though the honest record notes it', () => {
    const wd = new World({ ...sector([shape('an-a', [0, 0, 400], [0, 0, 20])]), revealAll: false });
    run(wd, 300);
    expect(said(wd)).toHaveLength(0);
    expect(wd.edgeBounces).toHaveLength(0);
    expect(wd.log.some((l) => l.type === 'edge')).toBe(true);
  });

  it('the game’s edge is 3,500 from the centre, every sector has one, and no move goes past it', () => {
    expect(new World(SECTOR_01).edge).toBe(3500);
    expect(new World(FIXTURE_01).edge).toBe(3500);
    const wd = new World(FIXTURE_01);
    wd.step();
    expect(wd.submit({ type: 'move', unitIds: ['ps-1'], target: [0, 0, 3600] })).toEqual({ ok: false, error: "that point is past the sector's edge, 3,500 from the centre" });
    expect(wd.submit({ type: 'move', unitIds: ['ps-1'], target: [0, 0, 3400] }).ok).toBe(true);
  });
});

describe('ships near the edge', () => {
  it('a move past the edge is refused; inside it, every ship of the formation comes to rest inside', () => {
    const wd = new World(sector([], [ship('ps-1', 'parallax_scout', [0, 0, 0]), ship('ps-2', 'parallax_scout', [20, 0, 0]), ship('fp-1', 'flow_probe', [-20, 0, 0])]));
    wd.step();
    const refused = wd.submit({ type: 'move', unitIds: ['ps-1'], target: [0, 0, 520] });
    expect(refused.ok).toBe(false);
    expect(!refused.ok && refused.error).toMatch(/past the sector's edge, 500 from the centre/);
    expect(wd.submit({ type: 'move', unitIds: ['ps-1', 'ps-2', 'fp-1'], target: [0, 0, 499] }).ok).toBe(true);
    wd.step();
    for (const u of wd.units) {
      const o = u.order;
      expect(o?.type).toBe('move');
      if (o?.type === 'move') expect(len3(o.target)).toBeLessThanOrEqual(500 - UNIT_STATS[u.kind].radius);
    }
  });

  it('a follower keeps inside the edge', () => {
    const wd = new World(sector([], [ship('ps-1', 'parallax_scout', [0, 0, 494]), ship('fp-1', 'flow_probe', [0, 0, 420])]));
    wd.step();
    expect(wd.submit({ type: 'follow', unitIds: ['fp-1'], targetId: 'ps-1' }).ok).toBe(true);
    let farthest = 0;
    run(wd, 400, () => (farthest = Math.max(farthest, len3(wd.unit('fp-1')!.pos))));
    expect(wd.unit('fp-1')!.order?.type).toBe('follow');
    expect(farthest).toBeLessThanOrEqual(500);
  });

  it('a ship that drifts past the edge is told, and heads back to just inside', () => {
    const wd = new World(sector([], [ship('ps-1', 'parallax_scout', [0, 0, 490], [0, 0, 30])]));
    let farthest = 0;
    run(wd, 300, () => (farthest = Math.max(farthest, len3(wd.unit('ps-1')!.pos))));
    expect(farthest).toBeGreaterThan(500);
    const u = wd.unit('ps-1')!;
    expect(len3(u.pos)).toBeLessThanOrEqual(500);
    expect(len3(u.pos)).toBeGreaterThan(490);
    expect(len3(u.vel)).toBeLessThan(0.1);
    expect(said(wd)).toHaveLength(1);
    expect(said(wd)[0]).toMatchObject({ refs: { unitIds: ['ps-1'] } });
  });

  it('work whose station is past the edge stops, and says why', () => {
    const wd = new World(sector([shape('an-a', [0, 0, 470])], [ship('fp-1', 'flow_probe', [0, 0, 498])]));
    wd.step();
    expect(wd.submit({ type: 'probe', unitId: 'fp-1', anomalyId: 'an-a' }).ok).toBe(true);
    run(wd, 2);
    expect(wd.unit('fp-1')!.order).toBeNull();
    const stop = wd.events.find((e) => e.type === 'order_cancelled');
    expect(stop?.text).toMatch(/fp-1: stopped work beside .+: it is too near the edge, and the station is past it/);
  });

  it('a pair whose view would put a scout past the edge stops together', () => {
    const wd = new World(sector([shape('an-a', [0, 0, 450])], [ship('ps-1', 'parallax_scout', [10, 0, 495]), ship('ps-2', 'parallax_scout', [-10, 0, 495])]));
    wd.step();
    expect(wd.submit({ type: 'projectionScan', unitIds: ['ps-1', 'ps-2'], anomalyId: 'an-a' }).ok).toBe(true);
    run(wd, 2);
    expect(wd.unit('ps-1')!.order).toBeNull();
    expect(wd.unit('ps-2')!.order).toBeNull();
    const stops = wd.events.filter((e) => e.type === 'order_cancelled');
    expect(stops).toHaveLength(1);
    expect(stops[0].refs.unitIds).toHaveLength(2);
  });

  it('the Anchor’s hovering place keeps inside the edge', () => {
    const wd = new World(sector([shape('an-a', [0, 0, 450])], [ship('anc-1', 'anchor', [0, 0, 495])]));
    wd.step();
    expect(wd.submit({ type: 'stabilize', unitId: 'anc-1', anomalyId: 'an-a' }).ok).toBe(true);
    let farthest = 0;
    run(wd, 300, () => {
      const o = wd.unit('anc-1')!.order;
      if (o?.type === 'stabilize') expect(len3(o.station)).toBeLessThanOrEqual(500 - UNIT_STATS.anchor.radius + 1e-9);
      farthest = Math.max(farthest, len3(wd.unit('anc-1')!.pos));
    });
    expect(wd.unit('anc-1')!.order?.type).toBe('stabilize');
    expect(farthest).toBeLessThanOrEqual(500);
  });

  it('a weighing whose orbit reaches the wall says the edge pushed on it', () => {
    const heavy: Laws = { G: 1, massScale: 50, c: Infinity };
    const tesseract: AnomalyDef = { id: 'an-t', generator: 'mirrorShape', params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 }, pos: [0, 0, 460], radius: 24 };
    const wd = new World(sector([tesseract], [ship('gm-1', 'gravimeter', [0, 0, 350])], heavy));
    wd.step();
    expect(wd.submit({ type: 'weigh', unitId: 'gm-1', anomalyId: 'an-t' }).ok).toBe(true);
    for (let i = 0; i < 6000 && !wd.observations.length; i++) wd.step();
    const m = wd.anomaly('an-t')!.evidence.mass!;
    expect(m.grade).toBe('weak');
    expect(m.reasons.some((r) => r.startsWith('the edge pushed on it too'))).toBe(true);
  });
});

describe('the edge in the lab', () => {
  it('a scenario has its edge, or one 2.5 times its radius out; the lab moves it, and Save as and Undo keep it', () => {
    expect(new World(scenarioSector(file('edge-bounce'))).edge).toBe(500);
    expect(new World(scenarioSector(file('empty'))).edge).toBe(3500);
    const wd = new World(scenarioSector(file('edge-bounce')));
    expect(applyEdit(wd, { kind: 'edge', radius: 800 })).toBeNull();
    expect(wd.edge).toBe(800);
    const saved = JSON.parse(JSON.stringify(scenarioFromWorld(wd))) as Scenario;
    expect(saved.edge).toBe(800);
    expect(new World(scenarioSector(saved)).edge).toBe(800);
    expect(applyEdit(wd, { kind: 'edge', radius: -1 })).toMatch(/above 0/);
    expect(wd.edge).toBe(800);
  });
});
