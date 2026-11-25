// The galaxy's rim (build order step 10a): a steep hill past the edge, the same for every weight, that
// keeps energy, lets out only what coasts faster than its escape speed (slower at a thin place), and
// holds every ship by physics, so a ship may be sent anywhere and the map need not show where it is.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FIXTURE_01, SECTOR_01 } from '../src/content/sector01';
import { GameHost } from '../src/server/host';
import type { Scenario } from '../src/shared/lab';
import type { ServerMessage, Vec3 } from '../src/shared/protocol';
import type { AnomalyDef } from '../src/sim/anomalies/spec';
import { applyEdit } from '../src/sim/labView';
import { dot3, len3, scale3 } from '../src/sim/math/vec';
import { RIM, kineticEnergy, rimAccel, rimDepth, rimEscape, rimPotential, stepFree, type Body, type Laws, type Rim } from '../src/sim/physics';
import { scenarioFromWorld, scenarioSector } from '../src/sim/scenario';
import { worldTotals } from '../src/sim/totals';
import { UNIT_STATS } from '../src/sim/units';
import { buildSnapshot } from '../src/sim/visibility';
import { World, type SectorDef } from '../src/sim/world';
import type { UnitKind } from '../src/shared/protocol';

const file = (name: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../lab/scenarios/${name}.json`), 'utf8')) as Scenario;
const NONE: Laws = { G: 0, massScale: 0.15, c: Infinity };
const LIT: Laws = { G: 0, massScale: 0.15, c: 100 };
/** A rim 500 out with no thin places, under light speed 100 (or none). */
const rimOf = (laws: Laws, lobes: Rim['lobes'] = []): Rim => ({ edge: 500, width: RIM.width, depth: rimDepth(RIM.escape, laws.c), lobes });

/** One body thrown out along `dir` from 20 inside a rim 500 out: whether it left, how deep it went, its energy's drift when back inside. */
function throwOut(speed: number, mass = 1, laws: Laws = LIT, rim: Rim = rimOf(laws), dir: Vec3 = [1, 0, 0]) {
  const b: Body = { id: 'b', pos: scale3(dir, 480), vel: scale3(dir, speed), mass, radius: 1 };
  const energy = () => kineticEnergy(b.mass, b.vel, laws.c) + b.mass * rimPotential(b.pos, rim);
  const before = energy();
  let depth = 0, ticks = 0, worst = 0;
  const trail: Vec3[] = [];
  for (let t = 0; t < 3000; t++) {
    stepFree([b], [], laws, 0.1, rim);
    trail.push([...b.pos] as Vec3);
    worst = Math.max(worst, Math.abs(energy() - before) / Math.abs(before));
    const d = len3(b.pos) - 500;
    if (d > rim.width + 100) return { left: true, depth: d, seconds: ticks / 10, drift: 0, worst, vel: b.vel, trail };
    if (d > 0) ticks++;
    depth = Math.max(depth, d);
    if (ticks > 0 && d < -10) break;
  }
  return { left: false, depth, seconds: ticks / 10, drift: Math.abs(energy() - before) / Math.abs(before), worst, vel: b.vel, trail };
}

describe('the rim’s shape', () => {
  it('pulls only past the edge, toward the centre, from nothing; its height’s slope is its pull; beyond its shell it is level', () => {
    const rim = rimOf(LIT);
    expect(rimAccel([0, 499.9, 0], rim)).toEqual([0, 0, 0]);
    expect(rimAccel([0, 9000, 0], null)).toEqual([0, 0, 0]);
    const p = rimAccel([0, 0, -505], rim);
    expect(p[2]).toBeGreaterThan(0);
    expect(Math.hypot(p[0], p[1])).toBe(0);
    const pull = (d: number) => -rimAccel([500 + d, 0, 0], rim)[0];
    const height = (d: number) => rimPotential([500 + d, 0, 0], rim);
    expect(pull(1e-4)).toBeLessThan(1e-6);
    for (const d of [1, 3, 5, 8, 9.5]) expect((height(d + 1e-5) - height(d - 1e-5)) / 2e-5).toBeCloseTo(pull(d), 4);
    // It peaks at 1.875·D/width, far above any engine (6 to 14), and is level beyond.
    expect(pull(5)).toBeCloseTo((1.875 * rim.depth) / rim.width, 6);
    expect(pull(5)).toBeGreaterThan(10 * Math.max(...Object.values(UNIT_STATS).map((s) => s.accel)));
    expect(pull(10.5)).toBe(0);
    expect(height(50)).toBe(rim.depth);
  });

  it('its depth is what the escape speed needs: c²(γ − 1), or v²/2 with no light speed', () => {
    expect(rimDepth(40, 100)).toBeCloseTo(910.9, 1);
    expect(rimEscape(rimDepth(40, 100), 100)).toBeCloseTo(40, 9);
    expect(rimDepth(40, Infinity)).toBe(800);
    expect(rimEscape(800, Infinity)).toBeCloseTo(40, 9);
  });

  it('turns every weight back alike, a negative one too, on the same path', () => {
    const paths = [1, 50, 18000, -50].map((m) => throwOut(20, m).trail);
    for (const p of paths) expect(p).toEqual(paths[0]);
  });

  it('keeps energy through a bounce, slow or fast', () => {
    for (const v of [1, 5, 20, 30, 39]) {
      const r = throwOut(v);
      expect(r.left).toBe(false);
      expect(r.drift, `${v} u/s`).toBeLessThan(1e-5);
      expect(r.worst, `${v} u/s, on the way`).toBeLessThan(5e-4);
      expect(r.vel[0]).toBeCloseTo(-v, 2);
      expect(r.seconds).toBeLessThan(2);
    }
  });

  it('lets out exactly what coasts faster than its escape speed, with light speed or without', () => {
    for (const laws of [LIT, NONE]) {
      expect(throwOut(39.8, 1, laws).left).toBe(false);
      expect(throwOut(40.2, 1, laws).left).toBe(true);
    }
  });

  it('a thin place lets a slower body out at its centre', () => {
    const w = new World(SECTOR_01);
    const lobes = w.rim()!.lobes;
    expect(lobes).toHaveLength(RIM.lobes);
    for (let i = 0; i < lobes.length; i++) for (let j = i + 1; j < lobes.length; j++) expect(dot3(lobes[i].dir, lobes[j].dir)).toBeLessThanOrEqual(RIM.apart);
    const rim = rimOf(LIT, lobes);
    const centre = lobes[0].dir;
    expect(throwOut(31.5, 1, LIT, rim, centre).left).toBe(false);
    expect(throwOut(32.1, 1, LIT, rim, centre).left).toBe(true);
    // Away from every thin place, the same speed comes back.
    const away = scale3(lobes.reduce<Vec3>((s, l) => [s[0] + l.dir[0], s[1] + l.dir[1], s[2] + l.dir[2]], [0, 0, 0]), -1);
    expect(throwOut(32.1, 1, LIT, rim, scale3(away, 1 / len3(away))).left).toBe(false);
  });
});

const SHAPE = { mirrors: 4, m1: 3, m2: 3, m3: 3, off: 1, omega1: 0.35, omega2: 0.21 };
const TESSERACT = { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 };
const shape = (id: string, pos: Vec3, vel?: Vec3): AnomalyDef => ({ id, generator: 'mirrorShape', params: SHAPE, pos, radius: 20, ...(vel ? { vel } : {}) });
/** A lab world with its rim 500 out (no thin places unless asked), everything found from the start. */
const sector = (anomalies: AnomalyDef[], units: SectorDef['units'] = [], laws: Laws = LIT, thin = false): SectorDef => ({
  id: 'edge', name: 'Edge', seed: 'edge', radius: 200, edge: 500, rim: { thin }, units, anomalies, landmarks: [], laws, lab: true, revealAll: true,
});
const ship = (id: string, kind: UnitKind, pos: Vec3, vel?: Vec3) => ({ id, kind, name: id, pos, ...(vel ? { vel } : {}) });
const run = (wd: World, ticks: number, each?: () => void) => {
  for (let t = 0; t < ticks; t++) {
    wd.step();
    each?.();
  }
};
const said = (wd: World, type: string) => wd.events.filter((e) => e.type === type);

describe('sightings at the rim', () => {
  it('one thrown outward turns back, is never lost, and its turning back is said once, without naming the rim', () => {
    const wd = new World(sector([shape('an-a', [0, 0, 400], [0, 0, 20])]));
    run(wd, 300);
    const a = wd.anomaly('an-a')!;
    expect(a.faded).toBe(false);
    expect(len3(a.pos)).toBeLessThan(500);
    expect(a.vel[2]).toBeCloseTo(-20, 0);
    expect(said(wd, 'edge_bounce')).toHaveLength(1);
    expect(said(wd, 'edge_bounce')[0]).toMatchObject({ refs: { anomalyId: 'an-a' } });
    expect(said(wd, 'edge_bounce')[0].text).toBe(`${a.designation} turned back sharply, as if pulled from outside.`);
    expect(wd.edgeBounces.map((b) => b.anomalyId)).toEqual(['an-a']);
  });

  it('one nobody has found says nothing, though the honest record notes it', () => {
    const wd = new World({ ...sector([shape('an-a', [0, 0, 400], [0, 0, 20])]), revealAll: false });
    run(wd, 300);
    expect(said(wd, 'edge_bounce')).toHaveLength(0);
    expect(wd.edgeBounces).toHaveLength(0);
    expect(wd.log.some((l) => l.type === 'edge')).toBe(true);
  });

  it('one coasting out faster than the escape speed leaves for good: said, its ships released, its record kept', () => {
    const wd = new World(sector([shape('an-a', [0, 0, 300], [0, 0, 45])], [ship('wf-1', 'witness_frame', [0, 40, 300])]));
    wd.step();
    expect(wd.submit({ type: 'scan', unitId: 'wf-1', anomalyId: 'an-a' }).ok).toBe(true);
    run(wd, 300);
    const a = wd.anomaly('an-a')!;
    expect(a.faded && a.left).toBe(true);
    const left = said(wd, 'anomaly_left');
    expect(left).toHaveLength(1);
    expect(left[0].text).toMatch(new RegExp(`^${a.designation} has left the galaxy; wf-1 released\\.$`));
    expect(wd.unit('wf-1')!.order).toBeNull();
    expect(wd.leftSightings.map((l) => l.anomalyId)).toEqual(['an-a']);
    expect(said(wd, 'anomaly_faded')).toHaveLength(0);
    expect(buildSnapshot(wd, 1).anomalies.find((x) => x.id === 'an-a')?.state).toBe('left');
    expect(wd.logbook.entryOf('an-a')).toBeDefined();
    expect(wd.submit({ type: 'scan', unitId: 'wf-1', anomalyId: 'an-a' })).toEqual({ ok: false, error: `${a.designation} has left the galaxy` });
  });

  it('one nobody has found leaves without a word; the honest record has it', () => {
    const wd = new World({ ...sector([shape('an-a', [0, 0, 300], [0, 0, 45])]), revealAll: false });
    run(wd, 300);
    expect(wd.anomaly('an-a')!.left).toBe(true);
    expect(said(wd, 'anomaly_left')).toHaveLength(0);
    expect(wd.log.some((l) => l.type === 'left')).toBe(true);
  });

  it('a bound pair leaves as one', () => {
    const heavy: Laws = { G: 1, massScale: 50, c: 100 };
    const t = (id: string, pos: Vec3): AnomalyDef => ({ id, generator: 'mirrorShape', params: TESSERACT, pos, radius: 24, vel: [0, 0, 48] });
    const wd = new World(sector([t('an-a', [0, 0, 300]), t('an-b', [0, 30, 300])], [], heavy));
    run(wd, 600);
    expect(wd.anomaly('an-a')!.left && wd.anomaly('an-b')!.left).toBe(true);
    const ticks = wd.log.filter((l) => l.type === 'left').map((l) => l.tick);
    expect(ticks).toHaveLength(2);
    expect(ticks[0]).toBe(ticks[1]);
  });

  it('the books close across a leaving: what it carried off stays on them', () => {
    const wd = new World(sector([shape('an-a', [0, 0, 300], [0, 0, 45]), shape('an-b', [0, 0, -100])]));
    const before = worldTotals(wd).energy;
    run(wd, 300);
    expect(wd.anomaly('an-a')!.left).toBe(true);
    expect(Math.abs(worldTotals(wd).energy - before) / before).toBeLessThan(1e-5);
  });
});

describe('ships at the rim', () => {
  const kinds = Object.keys(UNIT_STATS) as UnitKind[];

  it('a move past the rim is accepted; no ship climbs it, at full depth or at a thin place, and each says so once', () => {
    const probe = new World(sector([], [], LIT, true));
    for (const dir of [[0, 0, 1] as Vec3, probe.rim()!.lobes[0].dir]) {
      for (const kind of kinds) {
        const wd = new World(sector([], [ship('s', kind, scale3(dir, 470))], LIT, true));
        wd.step();
        expect(wd.submit({ type: 'move', unitIds: ['s'], target: scale3(dir, 700) }).ok).toBe(true);
        let farthest = 0;
        run(wd, 900, () => (farthest = Math.max(farthest, len3(wd.unit('s')!.pos))));
        expect(farthest, kind).toBeLessThan(500 + RIM.width);
        expect(wd.unit('s')!.order, kind).toBeNull();
        const stall = said(wd, 'cant_hold');
        expect(stall, kind).toHaveLength(1);
        expect(stall[0].text).toBe("s can't go further: something drags it back harder than its engines can push.");
      }
    }
  });

  it('an idle ship that drifts into the rim is turned back and holds at its foot, with nothing to say', () => {
    const wd = new World(sector([], [ship('ps-1', 'parallax_scout', [0, 0, 490], [0, 0, 26])]));
    let farthest = 0;
    run(wd, 300, () => (farthest = Math.max(farthest, len3(wd.unit('ps-1')!.pos))));
    expect(farthest).toBeGreaterThan(500);
    expect(farthest).toBeLessThan(500 + RIM.width);
    expect(len3(wd.unit('ps-1')!.vel)).toBeLessThan(0.1);
    expect(said(wd, 'cant_hold')).toHaveLength(0);
    expect(said(wd, 'edge_bounce')).toHaveLength(0);
  });

  it('a ship only slower than the one it follows has not stalled', () => {
    const wd = new World(sector([], [ship('ps-1', 'parallax_scout', [0, 0, -300]), ship('wf-1', 'witness_frame', [0, 0, -320])]));
    wd.step();
    expect(wd.submit({ type: 'move', unitIds: ['ps-1'], target: [0, 0, 400] }).ok).toBe(true);
    expect(wd.submit({ type: 'follow', unitIds: ['wf-1'], targetId: 'ps-1' }).ok).toBe(true);
    run(wd, 300);
    expect(wd.unit('wf-1')!.order?.type).toBe('follow');
    expect(said(wd, 'cant_hold')).toHaveLength(0);
  });

  it('work whose station lies past the rim stops once the ship can get no nearer, and says why', () => {
    const wd = new World(sector([shape('an-a', [0, 0, 470])], [ship('fp-1', 'flow_probe', [0, 0, 498])]));
    wd.step();
    expect(wd.submit({ type: 'probe', unitId: 'fp-1', anomalyId: 'an-a' }).ok).toBe(true);
    run(wd, 300);
    expect(wd.unit('fp-1')!.order).toBeNull();
    const stop = said(wd, 'cant_hold');
    expect(stop).toHaveLength(1);
    expect(stop[0].text).toMatch(/^fp-1: stopped work beside .+: can't reach its station, something drags it back harder than its engines can push\.$/);
  });

  it('a pair whose view would put a scout past the rim stops together', () => {
    const wd = new World(sector([shape('an-a', [0, 0, 460])], [ship('ps-1', 'parallax_scout', [10, 0, 495]), ship('ps-2', 'parallax_scout', [-10, 0, 495])]));
    wd.step();
    expect(wd.submit({ type: 'projectionScan', unitIds: ['ps-1', 'ps-2'], anomalyId: 'an-a' }).ok).toBe(true);
    run(wd, 300);
    expect(wd.unit('ps-1')!.order).toBeNull();
    expect(wd.unit('ps-2')!.order).toBeNull();
    const stops = said(wd, 'cant_hold');
    expect(stops).toHaveLength(1);
    expect(stops[0].refs.unitIds).toHaveLength(2);
  });

  it('a ship waiting where it is dragged harder than its engines says it can’t hold its place, once', () => {
    const heavy: Laws = { G: 1, massScale: 50, c: Infinity };
    const wd = new World(sector([{ id: 'an-t', generator: 'mirrorShape', params: TESSERACT, pos: [0, 0, 0], radius: 24 }], [ship('wf-1', 'witness_frame', [0, 0, 200])], heavy));
    const M = wd.anomaly('an-t')!.mass;
    // Where the pull is three times what its engines give.
    const r = Math.sqrt(M / (3 * UNIT_STATS.witness_frame.accel));
    expect(r).toBeGreaterThan(24);
    wd.unit('wf-1')!.pos = [0, 0, r];
    run(wd, 60);
    const held = said(wd, 'cant_hold');
    expect(held).toHaveLength(1);
    expect(held[0].text).toBe("wf-1 can't hold its place: something drags it harder than its engines can push.");
  });

  it('a weighing whose orbit reaches the rim says the rim pulled on it', () => {
    const heavy: Laws = { G: 1, massScale: 50, c: Infinity };
    const tesseract: AnomalyDef = { id: 'an-t', generator: 'mirrorShape', params: TESSERACT, pos: [0, 0, 460], radius: 24 };
    const wd = new World(sector([tesseract], [ship('gm-1', 'gravimeter', [0, 0, 350])], heavy));
    wd.step();
    expect(wd.submit({ type: 'weigh', unitId: 'gm-1', anomalyId: 'an-t' }).ok).toBe(true);
    for (let i = 0; i < 6000 && !wd.observations.length; i++) wd.step();
    const m = wd.anomaly('an-t')!.evidence.mass!;
    expect(m.grade).toBe('weak');
    expect(m.reasons.some((x) => x.startsWith("the galaxy's rim pulled on it too"))).toBe(true);
  });
});

describe('the rim in the game', () => {
  it('begins 3,500 from the centre in every sector, with the game’s escape speed and thin places', () => {
    for (const s of [SECTOR_01, FIXTURE_01]) {
      const wd = new World(s);
      expect(wd.edge).toBe(3500);
      expect(wd.rimSettings).toEqual({ escape: RIM.escape, width: RIM.width, thin: true });
      expect(wd.rim()!.lobes).toHaveLength(RIM.lobes);
    }
  });

  it('nothing tells a player where it is: a move or a sounding past it is accepted, and the layout leaves it out', () => {
    const wd = new World(FIXTURE_01);
    wd.step();
    expect(wd.submit({ type: 'move', unitIds: ['ps-1'], target: [0, 0, 3600] }).ok).toBe(true);
    expect(wd.submit({ type: 'sense', unitId: 'gm-1', target: [5000, 0, 0] }).ok).toBe(true);
    const sent: ServerMessage[] = [];
    const host = new GameHost((m) => sent.push(m), SECTOR_01);
    host.handle({ kind: 'hello' });
    const welcome = sent.find((m) => m.kind === 'welcome');
    expect(welcome && welcome.kind === 'welcome' && welcome.layout).toBeDefined();
    expect(welcome && welcome.kind === 'welcome' && 'edge' in welcome.layout).toBe(false);
  });
});

describe('the rim in the lab', () => {
  it('a scenario has its edge, or one 2.5 times its radius out; the lab moves it and changes the rim, and Save as keeps both', () => {
    expect(new World(scenarioSector(file('edge-bounce'))).edge).toBe(500);
    expect(new World(scenarioSector(file('empty'))).edge).toBe(3500);
    const wd = new World(scenarioSector(file('edge-bounce')));
    expect(applyEdit(wd, { kind: 'edge', radius: 800 })).toBeNull();
    expect(applyEdit(wd, { kind: 'rim', escape: 55, width: 20, thin: true })).toBeNull();
    expect(wd.edge).toBe(800);
    expect(wd.rimSettings).toEqual({ escape: 55, width: 20, thin: true });
    const saved = JSON.parse(JSON.stringify(scenarioFromWorld(wd))) as Scenario;
    expect(saved.edge).toBe(800);
    expect(saved.rim).toEqual({ escape: 55, width: 20, thin: true });
    const back = new World(scenarioSector(saved));
    expect(back.edge).toBe(800);
    expect(back.rimSettings).toEqual({ escape: 55, width: 20, thin: true });
    expect(applyEdit(wd, { kind: 'edge', radius: -1 })).toMatch(/above 0/);
    expect(applyEdit(wd, { kind: 'rim', escape: 0 })).toMatch(/above 0/);
    expect(applyEdit(wd, { kind: 'rim', width: -3 })).toMatch(/above 0/);
    expect(wd.edge).toBe(800);
    // A world with the game's rim saves none.
    expect(scenarioFromWorld(new World(scenarioSector(file('empty')))).rim).toBeUndefined();
  });

  it('moving the edge in never removes what is already past it', () => {
    const wd = new World(sector([shape('an-a', [0, 0, 450], [0, 0, 1])]));
    expect(applyEdit(wd, { kind: 'edge', radius: 300 })).toBeNull();
    run(wd, 200);
    expect(wd.anomaly('an-a')!.faded).toBe(false);
  });
});
