// Negative weight (build order step 9a in the force lab; in the game since step 10a, Part 4): a body
// in plain sight whose weight is below zero. It pushes whatever it would pull, and still falls as
// everything does, so beside a positive weight the two run away together (Bondi 1957). The rim turns
// it back as it does a positive weight of its size. The Gravimeter weighs it below zero, by its fall
// alone; an Anchor may hold its place. In the game a few of Realspace's arrivals weigh below zero,
// drawn apart, and nothing gives the sign away before a weighing.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { LabEdit, LabOp, Scenario } from '../src/shared/lab';
import type { Command, ServerMessage, Vec3 } from '../src/shared/protocol';
import { applyEdit, buildLabState, runLabOp } from '../src/sim/labView';
import { labTruth } from '../src/sim/labTruth';
import { add3, dot3, len3, scale3, sub3 } from '../src/sim/math/vec';
import { RIM, accelAt, kineticEnergy, pairLevel, rimAccel, rimDepth, rimPotential, stepFree, tidalPass, type Body, type Laws, type Rim, type TidalBody } from '../src/sim/physics';
import { scenarioSector } from '../src/sim/scenario';
import { worldTotals } from '../src/sim/totals';
import { buildSnapshot } from '../src/sim/visibility';
import { World, type SectorDef } from '../src/sim/world';
import { SECTOR_01 } from '../src/content/sector01';
import { SightingSource } from '../src/sim/lifecycle';
import { forkRng } from '../src/sim/rng';

const file = (name: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../lab/scenarios/${name}.json`), 'utf8')) as Scenario;
const NEWTON: Laws = { G: 1, massScale: 1, c: Infinity };
const body = (id: string, pos: Vec3, mass: number, layer?: 'null', radius = 10, vel: Vec3 = [0, 0, 0]): Body => ({ id, pos, vel, mass, radius, ...(layer ? { layer } : {}) });
const run = (w: World, ticks: number) => {
  for (let i = 0; i < ticks; i++) w.step();
};

describe('a negative weight under gravity', () => {
  it('pushes a positive one away and falls after it: both speed up the same way, equal and opposite in force', () => {
    const pos = body('p', [40, 0, 0], 5000), neg = body('n', [-40, 0, 0], -5000);
    const onPos = accelAt(pos.pos, [neg], NEWTON), onNeg = accelAt(neg.pos, [pos], NEWTON);
    // Both point from the negative one to the positive one, and for a matched pair they are the same.
    expect(onPos[0]).toBeGreaterThan(0);
    expect(onNeg[0]).toBe(onPos[0]);
    expect(pos.mass * onPos[0] + neg.mass * onNeg[0]).toBe(0);
    // Two negative weights push each other apart.
    const other = body('o', [40, 0, 0], -5000);
    expect(accelAt(other.pos, [neg], NEWTON)[0]).toBeGreaterThan(0);
    expect(accelAt(neg.pos, [other], NEWTON)[0]).toBeLessThan(0);
  });

  it('in Nullspace the two factors multiply: it attracts a Realspace body and pushes its own layer', () => {
    const odd = body('odd', [0, 0, 0], -5000, 'null');
    expect(accelAt([100, 0, 0], [odd], NEWTON)[0]).toBeCloseTo(-0.5, 12); // toward it
    expect(accelAt([100, 0, 0], [odd], NEWTON, { layer: 'null' })[0]).toBeCloseTo(0.5, 12); // away
  });

  it('a matched pair gets its fine steps, though its weights add to nothing', () => {
    const a = body('a', [0, 0, 0], 13000, undefined, 34), b = body('b', [60, 0, 0], -13000, undefined, 34);
    const level = pairLevel(a, b, NEWTON, 0.1);
    expect(level).toBeGreaterThan(0);
    expect(level).toBe(pairLevel(a, { ...b, mass: 13000 }, NEWTON, 0.1));
  });

  it('a matched pair runs away together: its gap never changes, and its momentum and energy stay at nothing', () => {
    const laws: Laws = { G: 1, massScale: 1, c: 100 };
    const bodies = [body('p', [40, 0, 0], 13000, undefined, 34), body('n', [-40, 0, 0], -13000, undefined, 34)];
    for (let t = 0; t < 600; t++) stepFree(bodies, [], laws, 0.1);
    const [p, n] = bodies;
    expect(p.pos[0] - n.pos[0]).toBe(80);
    expect(p.vel).toEqual(n.vel);
    expect(p.vel[0]).toBeGreaterThan(70);
    expect(p.vel[0]).toBeLessThan(100);
    expect(kineticEnergy(p.mass, p.vel, 100) + kineticEnergy(n.mass, n.vel, 100)).toBe(0);
    expect(p.steps).toBeGreaterThan(1);
  });

  it('tides leave a weight that is not above zero alone', () => {
    const tb = (id: string, pos: Vec3, vel: Vec3, mass: number, radius: number, energy: number): TidalBody => ({ id, pos, vel, mass, radius, size: radius, energy, pace: 1 });
    const heavy = tb('h', [0, 0, 0], [0, 0, 0], 13000, 34, 2.2);
    expect(tidalPass(tb('l', [-5, 0, 18], [50, 0, 0], 28, 20, 0.023), heavy, [], NEWTON, 18)).not.toBeNull();
    expect(tidalPass(tb('l', [-5, 0, 18], [50, 0, 0], -28, 20, 0.023), heavy, [], NEWTON, 18)).toBeNull();
    expect(tidalPass(tb('l', [-5, 0, 18], [50, 0, 0], 28, 20, 0.023), { ...heavy, mass: -13000 }, [], NEWTON, 18)).toBeNull();
  });
});

describe('a negative weight at the rim', () => {
  const NONE: Laws = { G: 0, massScale: 0.15, c: Infinity };
  const RIM_500: Rim = { edge: 500, width: RIM.width, depth: rimDepth(RIM.escape, Infinity), lobes: [] };

  it('is pulled back as any weight is: the rim’s pull is the same for every weight, sign included', () => {
    // No weight goes into it: what a body of any weight, either sign, feels there.
    expect(rimAccel([505, 0, 0], RIM_500)[0]).toBeLessThan(0);
    for (const m of [0.2, 50, 7000]) {
      const a = { id: 'n', pos: [480, 0, 0] as Vec3, vel: [10, 0, 0] as Vec3, mass: -m, radius: 1 }, b = { ...a, id: 'p', vel: [10, 0, 0] as Vec3, mass: m };
      for (let t = 0; t < 40; t++) stepFree([a, b], [], NONE, 0.1, RIM_500);
      expect(a.pos).toEqual(b.pos);
    }
  });

  it('its height on the rim, as energy, carries the weight’s sign', () => {
    for (const m of [0.2, 50, 7000]) expect(-m * rimPotential([505, 0, 0], RIM_500)).toBe(-(m * rimPotential([505, 0, 0], RIM_500)));
    expect(-50 * rimPotential([505, 0, 0], RIM_500)).toBeLessThan(0);
  });

  it('bounces exactly as its positive twin, and its energy is kept through the bounce', () => {
    for (const [mass, speed] of [[50, 10], [7000, 10], [50, 30]]) {
      const neg = body('n', [480, 0, 0], -mass, undefined, 1, [speed, 0, 0]), pos = body('p', [480, 0, 0], mass, undefined, 1, [speed, 0, 0]);
      const energy = () => 0.5 * neg.mass * len3(neg.vel) ** 2 + neg.mass * rimPotential(neg.pos, RIM_500);
      const before = energy();
      expect(before).toBeLessThan(0);
      let worst = 0, deepest = 0, entered = false;
      // Until it is back inside the edge.
      for (let t = 0; t < 5000 && !(entered && neg.pos[0] <= 500); t++) {
        stepFree([neg], [], NONE, 0.1, RIM_500);
        stepFree([pos], [], NONE, 0.1, RIM_500);
        entered ||= neg.pos[0] > 500;
        worst = Math.max(worst, Math.abs(energy() - before) / Math.abs(before));
        deepest = Math.max(deepest, neg.pos[0] - 500);
      }
      expect(neg.pos).toEqual(pos.pos);
      expect(neg.vel).toEqual(pos.vel);
      expect(deepest).toBeGreaterThan(0.5);
      expect(neg.vel[0]).toBeCloseTo(-speed, 2);
      // As for a positive weight (edge.test.ts): within a millionth once it is out again, and never far off on the way.
      expect(Math.abs(energy() - before) / Math.abs(before), `weight −${mass} at ${speed} u/s`).toBeLessThan(1e-5);
      expect(worst, `weight −${mass} at ${speed} u/s, on the way`).toBeLessThan(5e-4);
      // At its deepest it has stopped, and all of its energy is its height on the rim: below zero, as it began.
      // Counted without the weight's sign, the height would hold as much above zero, and the book would not close.
      // (Taken once a tick, the deepest point falls a little short of the turn: the rim turns it in under a second.)
      const held = (-mass * rimPotential([500 + deepest, 0, 0], RIM_500)) / before;
      expect(held).toBeGreaterThan(0.85);
      expect(held).toBeLessThanOrEqual(1 + 1e-6);
      expect((mass * rimPotential([500 + deepest, 0, 0], RIM_500)) / before).toBeCloseTo(-held, 12);
    }
  });
});

// ---------------------------------------------------------------- in a world

const ring = { generator: 'ringFlow', params: { N: 5, F: 8.5 }, radius: 34 };
const tess = { generator: 'mirrorShape', params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 }, radius: 24 };
const FLEET: Scenario['units'] = [
  { id: 'wf-1', kind: 'witness_frame', pos: [0, 0, 200] },
  { id: 'ps-1', kind: 'parallax_scout', pos: [20, 2, 214] },
  { id: 'ps-2', kind: 'parallax_scout', pos: [-20, 2, 214] },
  { id: 'fp-1', kind: 'flow_probe', pos: [0, 5, 182] },
  { id: 'anc-1', kind: 'anchor', pos: [0, -4, 232] },
  { id: 'tnd-1', kind: 'tender', pos: [0, 6, 160] },
  { id: 'gm-1', kind: 'gravimeter', pos: [18, -6, 170] },
];
/** A lab world: a heavy negative weight, a light positive sighting far off, and one of every ship. */
const world = (units = FLEET) => {
  const w = new World(scenarioSector({ name: 'negative', laws: { G: 1, massScale: 0.15, c: 100 }, anomalies: [{ id: 'an-neg', ...ring, pos: [0, 0, 0], negative: true }, { id: 'an-pos', ...tess, pos: [600, 0, 0] }], units }));
  w.step();
  return w;
};

/** Every number in what the world holds and in what it sends: paths to any that is not finite. */
function notFinite(x: unknown, at = ''): string[] {
  if (typeof x === 'number') return Number.isFinite(x) ? [] : [at];
  if (x === null || typeof x !== 'object') return [];
  return Object.entries(x).flatMap(([k, v]) => notFinite(v, `${at}.${k}`));
}
function audit(w: World): string[] {
  const held = {
    sightings: w.anomalies.map((a) => ({ pos: a.pos, vel: a.vel, mass: a.mass, rest: a.restMass, pace: a.pace, rate: a.rate, life: Number.isFinite(a.life) ? a.life : 0, evidence: a.evidence })),
    ships: w.units.map((u) => ({ pos: u.pos, vel: u.vel, charge: u.charge ?? 0, strain: u.strain ?? 0, clock: u.clock ?? 1 })),
    observations: w.observations,
  };
  const lab = buildLabState(w, { type: 'state', paths: 2, field: { around: w.anomalies.map((a) => a.def.id), scale: 2, n: 12, own: true, tides: true } });
  return [...notFinite(held, 'world'), ...notFinite(buildSnapshot(w, 1), 'snapshot'), ...notFinite(lab, 'lab')];
}

describe('a negative weight in a world', () => {
  it('weighs minus what its motion gives, and keeps its sign when the lab changes its size, rates, rule or the laws', () => {
    const w = world();
    const twin = new World(scenarioSector({ name: 'twin', laws: { G: 1, massScale: 0.15, c: 100 }, anomalies: [{ id: 'an-neg', ...ring, pos: [0, 0, 0] }], units: [] }));
    const an = () => w.anomaly('an-neg')!;
    expect(an().mass).toBe(-twin.anomaly('an-neg')!.mass);
    expect(an().restMass).toBe(an().mass);
    expect(applyEdit(w, { kind: 'resize', id: 'an-neg', size: 20, radius: 20 })).toBeNull();
    expect(an().mass).toBeLessThan(0);
    expect(applyEdit(w, { kind: 'motion', id: 'an-neg', rates: { F: 8.2 } })).toBeNull();
    expect(an().mass).toBeLessThan(0);
    w.labSetLaws({ G: 1, massScale: 0.3, c: 100 });
    expect(an().mass).toBeLessThan(0);
    expect(applyEdit(w, { kind: 'rule', id: 'an-neg', generator: 'mirrorShape', params: tess.params })).toBeNull();
    expect(an().mass).toBeLessThan(0);
    expect(w.anomaly('an-pos')!.mass).toBeGreaterThan(0);
  });

  it('is in plain sight: found, scanned, probed and surveyed as any sighting, every reading finite', () => {
    const w = world();
    expect(w.anomaly('an-neg')!.detected).toBe(true);
    const given: Command[] = [
      { type: 'scan', unitId: 'wf-1', anomalyId: 'an-neg' },
      { type: 'probe', unitId: 'fp-1', anomalyId: 'an-neg' },
      { type: 'projectionScan', unitIds: ['ps-1', 'ps-2'], anomalyId: 'an-neg' },
      { type: 'link', anomalyId: 'an-neg', entryId: w.logbook.entryOf('an-pos')!.id },
      { type: 'unlink', anomalyId: 'an-neg' },
      { type: 'move', unitIds: ['tnd-1'], target: [0, 0, 80] },
      { type: 'follow', unitIds: ['gm-1'], targetId: 'tnd-1' },
      { type: 'beam', unitId: 'tnd-1', mode: 'narrow', targetId: 'wf-1' },
      { type: 'stop', unitIds: ['gm-1'] },
    ];
    for (const cmd of given) expect(w.submit(cmd), cmd.type).toEqual({ ok: true });
    run(w, 900);
    expect(w.observations.filter((o) => o.anomalyId === 'an-neg').map((o) => o.instrument).sort()).toEqual(['dynamics_probe', 'projection', 'spatial_analyzer']);
    expect(audit(w)).toEqual([]);
  });

  it('weighs below zero (step 10a, Part 4): pushed away, the Gravimeter weighs it by its fall alone, within a few percent, and says why', () => {
    for (const light of [false, true]) {
      const w = light
        ? new World(scenarioSector({ name: 'light', laws: { G: 1, massScale: 0.15, c: 100 }, anomalies: [{ id: 'an-neg', ...tess, pos: [0, 0, 0], negative: true }], units: FLEET.filter((u) => u.kind === 'gravimeter') }))
        : world();
      if (light) w.step();
      const an = w.anomaly('an-neg')!;
      expect(w.submit({ type: 'weigh', unitId: 'gm-1', anomalyId: 'an-neg' })).toEqual({ ok: true });
      run(w, 1);
      for (let t = 0; t < 3000 && w.unit('gm-1')!.order; t++) w.step();
      const m = an.evidence.mass!;
      expect(m.value, light ? 'light' : 'heavy').toBeLessThan(0);
      expect(Math.abs(m.value / an.mass - 1), light ? 'light' : 'heavy').toBeLessThan(0.03);
      expect(m.sigma).toBeGreaterThan(0);
      expect(m).toMatchObject({ orbits: 0, grade: 'weak' });
      expect(m.reasons).toContain('it pushes, and nothing orbits a push: weighed by its fall alone, away from it, which other masses sway');
      expect(w.events.some((e) => /^Gravimeter → .*: mass ≈ -[\d,.]+ ± [\d,.]+ \(its fall alone: it pushes\)\.$/.test(e.text))).toBe(true);
      expect(w.fieldNotes.map((n) => n.id)).toEqual(expect.arrayContaining(['weigh-1', 'weigh-2']));
      expect(audit(w)).toEqual([]);
    }
  });

  it('an Anchor may hold its place (step 10a, Part 4), from the start or switched to from its clock or a follow, and brings it to rest', () => {
    for (const start of ['place', 'time', 'follow'] as const) {
      // No Tender: built heavy for its load (step 11f), held still 160 away it draws the negative weight after
      // it (the runaway pair), and the Anchor's hold, circling, can't settle it below 0.1.
      const w = world(FLEET.filter((u) => u.kind !== 'tender'));
      applyEdit(w, { kind: 'velocity', id: 'an-neg', vel: [0.75, 0, 0] });
      expect(w.submit({ type: 'stabilize', unitId: 'anc-1', anomalyId: 'an-neg', time: start === 'time', place: start === 'place' }).ok, start).toBe(true);
      run(w, 300);
      if (start !== 'place') expect(w.submit({ type: 'setAnchor', unitId: 'anc-1', time: false, place: true }).ok, start).toBe(true);
      run(w, 1200);
      expect(w.unit('anc-1')!.order, start).toMatchObject({ type: 'stabilize', phase: 'holding', place: true });
      expect(len3(w.anomaly('an-neg')!.vel), start).toBeLessThan(0.1);
      expect(audit(w), start).toEqual([]);
    }
  });

  it('a close pass with one logs no tide', () => {
    const w = new World(scenarioSector({ name: 'pass', laws: { G: 1, massScale: 0.15, c: 100 }, anomalies: [{ id: 'an-neg', ...ring, pos: [0, 0, 0], negative: true }, { id: 'an-l', generator: 'phaseFlow', params: { paths: 2, w1: 0.21, w2: 0.34, faint: 0 }, radius: 20, pos: [-300, 0, 15], vel: [50, 0, 0] }], units: [] }));
    run(w, 200);
    expect(w.log.some((l) => l.type === 'tide')).toBe(false);
    expect(w.anomaly('an-l')!.pace).toBe(1);
    expect(audit(w)).toEqual([]);
  });

  it('every lab edit on one leaves every number finite, and it stays negative', () => {
    const edits: LabEdit[] = [
      { kind: 'add', sightings: [{ id: 'an-neg2', ...ring, pos: [0, 300, 0], negative: true }] },
      { kind: 'add', sightings: [{ id: 'an-both', ...tess, pos: [0, -300, 0], negative: true, layer: 'null' }] },
      { kind: 'velocity', id: 'an-neg', vel: [3, 0, 0] },
      { kind: 'orbit', id: 'an-neg', plane: 'flat' },
      { kind: 'orbit', id: 'an-pos', plane: 'upright' },
      { kind: 'position', id: 'an-neg', pos: [10, 0, 0] },
      { kind: 'clock', id: 'an-neg', seconds: 200 },
      { kind: 'resize', id: 'an-neg', size: 20, radius: 20 },
      { kind: 'motion', id: 'an-neg', rates: { F: 8.2 } },
      { kind: 'rule', id: 'an-neg', generator: 'mirrorShape', params: tess.params },
      { kind: 'edge', radius: 900 },
      { kind: 'spawning', on: true },
      { kind: 'spawning', on: false },
      { kind: 'spawnSettings', settings: null },
    ];
    for (const edit of edits) {
      const w = world();
      applyEdit(w, edit);
      run(w, 60);
      expect(audit(w), edit.kind).toEqual([]);
      expect(w.anomaly('an-neg')!.mass, edit.kind).toBeLessThan(0);
      expect(notFinite(labTruth(w, 'an-neg')), edit.kind).toEqual([]);
      if (edit.kind === 'add') expect(w.anomaly(edit.sightings![0].id)!.mass).toBeLessThan(0);
    }
    const w = world();
    applyEdit(w, { kind: 'remove', ids: ['an-neg'] });
    applyEdit(w, { kind: 'clear' });
    run(w, 5);
    expect(audit(w)).toEqual([]);
  });

  it('picked up again (Undo, Save as), it is still negative, under laws changed through the lab’s own messages', () => {
    let w = world();
    const sent: ServerMessage[] = [];
    const host = { world: () => w, setWorld: (x: World) => (w = x), send: (m: ServerMessage) => void sent.push(m), restart: () => {}, snapshot: () => {} };
    const op = (o: LabOp) => runLabOp(o, host);
    op({ type: 'laws', laws: { cross: 0.5 } });
    op({ type: 'laws', laws: { massScale: 0.3 } });
    expect(w.laws).toEqual({ G: 1, massScale: 0.3, c: 100, cross: 0.5 });
    expect(w.anomaly('an-neg')!.mass).toBeLessThan(0);
    run(w, 30);
    op({ type: 'scenario', purpose: 'save' });
    const saved = sent.flatMap((m) => (m.kind === 'labScenario' ? [m.scenario] : []))[0];
    expect(saved.anomalies.find((a) => a.id === 'an-neg')!.negative).toBe(true);
    expect(saved.anomalies.find((a) => a.id === 'an-pos')!.negative).toBeUndefined();
    const again = new World(scenarioSector(JSON.parse(JSON.stringify(saved)) as Scenario));
    again.labFindAll();
    run(w, 100);
    run(again, 100);
    expect(again.anomalies.map((a) => [a.pos, a.vel, a.mass])).toEqual(w.anomalies.map((a) => [a.pos, a.vel, a.mass]));
  });
});

describe('negative weight in the game (build order step 10a, Part 4)', () => {
  const life = SECTOR_01.life!;
  const withShare = (share: number, on = true): SectorDef => ({ ...SECTOR_01, life: { ...life, negative: { on, share, most: 1 } } });
  const real = (w: World) => w.anomalies.filter((a) => a.spawned && a.def.layer !== 'null');

  it('the game’s: 25% of Realspace’s arrivals, at most two alive; one line turns it off', () => {
    expect(life.negative).toEqual({ on: true, share: 0.25, most: 2 });
    // Every draw under the share: the first arrival weighs below zero, the next two (alive with it) don't.
    const all = new World(withShare(1), 'neg-first');
    expect(real(all).map((a) => !!a.def.negative)).toEqual([true, false, false]);
    expect(real(all)[0].mass).toBeLessThan(0);
    // Off: none, whatever the share.
    const none = new World(withShare(1, false), 'neg-first');
    run(none, 6000);
    expect(none.anomalies.some((a) => a.def.negative)).toBe(false);
  });

  // Long: about 14 s alone, past 20 s when another program loads the machine (operator, 2026-12-14: 40 s).
  it('drawn apart from everything else: the same objects in the same order, never more than one alive, never in Nullspace', () => {
    const seed = 'neg-arrivals';
    const w = new World(withShare(0.5), seed);
    let most = 0;
    for (let t = 0; t < 36000; t++) {
      w.step();
      most = Math.max(most, w.anomalies.filter((a) => !a.faded && a.def.negative).length);
    }
    const arrived = real(w);
    expect(arrived.length).toBeGreaterThan(20);
    // Which object, its id and its size come from the sightings' own streams, as with none.
    const source = new SightingSource(seed, life.recipe);
    expect(arrived.map((a) => [a.def.id, a.def.identity, a.def.radius])).toEqual(arrived.map(() => source.next()).map((d) => [d.id, d.identity, d.radius]));
    const negative = arrived.filter((a) => a.def.negative);
    expect(negative.length).toBeGreaterThan(2);
    expect(most).toBe(1);
    // Each is the k-th arrival whose own draw fell under the share, and weighs minus what its motion gives.
    arrived.forEach((a, k) => a.def.negative && expect(forkRng(seed, `sign/${k}`).next()).toBeLessThan(0.5));
    for (const a of negative) expect(a.restMass).toBeLessThan(0);
    expect(w.anomalies.some((a) => a.def.layer === 'null' && a.def.negative)).toBe(false);
    expect(audit(w)).toEqual([]);
  }, 40_000);

  it('gives its sign away to nothing a player is sent until it is weighed: its id, designation and view are as any', () => {
    const play = (on: boolean) => {
      const w = new World(withShare(1, on), 'neg-leak');
      const target = real(w)[0];
      const messages: ServerMessage[] = [];
      // Not the Mothership: its weight beside a sighting that weighs below zero makes a pair (build
      // order step 10b), which flings the sighting about and holds up the weighing.
      const fleet = w.units.filter((u) => u.kind !== 'gravimeter' && u.kind !== 'mothership').map((u) => u.id);
      expect(w.submit({ type: 'move', unitIds: fleet, target: target.pos.map((x) => x * 0.8) as Vec3 })).toEqual({ ok: true });
      let views = '';
      let weighedAt = -1;
      for (let t = 0; t < 4000; t++) {
        if (target.detected && t % 100 === 0 && weighedAt < 0) {
          const v = buildSnapshot(w, 1).anomalies.find((a) => a.id === target.def.id)!;
          views += JSON.stringify(Object.keys(v).sort());
        }
        if (target.detected && weighedAt < 0 && t > 2500) {
          expect(w.submit({ type: 'weigh', unitId: 'gm-1', anomalyId: target.def.id })).toEqual({ ok: true });
          weighedAt = messages.length;
        }
        w.step();
        messages.push(...w.drainOutbox());
      }
      return { w, target, messages, views, weighedAt };
    };
    const neg = play(true), pos = play(false);
    expect(neg.target.mass).toBeLessThan(0);
    expect(neg.target.detected).toBe(true);
    expect(neg.target.def.id).toBe(pos.target.def.id);
    expect(neg.target.designation).toBe(pos.target.designation);
    expect(neg.views).not.toBe('');
    expect(neg.views).toBe(pos.views);
    const before = JSON.stringify(neg.messages.slice(0, neg.weighedAt));
    expect(before).not.toMatch(/negative|below zero|labNegative|it pushes/i);
    // The weighing tells it.
    expect(neg.target.evidence.mass!.value).toBeLessThan(0);
    expect(JSON.stringify(neg.messages.slice(neg.weighedAt))).toMatch(/it pushes/);
  });
});

describe('the pair scenarios', () => {
  it('pair-overtake: the lighter negative weight catches the positive one up and passes through it, at fine steps, with the totals kept', () => {
    const w = new World(scenarioSector(file('pair-overtake')));
    const p = w.anomaly('an-p')!, m = w.anomaly('an-m')!;
    const start = worldTotals(w);
    let ahead = 0, finest = 1, inside = false, drift = 0, scale = start.energyScale;
    for (let t = 0; t < 600; t++) {
      w.step();
      const gap = m.pos[0] - p.pos[0];
      if (gap > 0) ahead++;
      inside ||= Math.abs(gap) < 5;
      finest = Math.max(finest, p.steps ?? 1);
      const now = worldTotals(w);
      scale = Math.max(scale, now.energyScale);
      drift = Math.max(drift, Math.abs(now.energy - start.energy));
      expect(len3(sub3(now.momentum, start.momentum))).toBeLessThan(1e-6);
    }
    expect(inside).toBe(true);
    expect(ahead).toBeGreaterThan(100);
    expect(finest).toBeGreaterThanOrEqual(8);
    expect(drift / scale).toBeLessThan(1e-5);
  });

  it('edge-negative: the negative 5-cell mirrors its positive twin on every tick', () => {
    const w = new World(scenarioSector(file('edge-negative')));
    for (let t = 0; t < 1000; t++) {
      w.step();
      expect(w.anomaly('an-n')!.pos[2]).toBe(-w.anomaly('an-p')!.pos[2]);
    }
    expect(w.log.filter((l) => l.type === 'edge').length).toBeGreaterThanOrEqual(3);
  });

  it('runaway-pair: the positive one’s momentum and the negative one’s are exactly opposite all the way', () => {
    const w = new World(scenarioSector(file('runaway-pair')));
    run(w, 1100);
    const t = worldTotals(w);
    expect(t.momentum).toEqual([0, 0, 0]);
    expect(t.momentumScale).toBeGreaterThan(1e6);
    expect(dot3(w.anomaly('an-p')!.vel, [1, 0, 0])).toBeGreaterThan(90);
    expect(add3(scale3(w.anomaly('an-p')!.vel, 1), scale3(w.anomaly('an-m')!.vel, -1))).toEqual([0, 0, 0]);
  });
});
