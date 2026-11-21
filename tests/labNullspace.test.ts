// The force lab's layers and signs (build order step 9a, Part 2; dev only): the layer and sign
// edits, each an Undo step; Save as with both; the layer view, which only draws; the lab's marks on
// a sighting's view (a lab world only, pillar 5); the totals for each layer; Orbit about what pushes.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LAWS_01, START_FLEET } from '../src/content/sector01';
import type { LabEdit, LabOp, LabState, LayerView, Scenario } from '../src/shared/lab';
import type { ServerMessage } from '../src/shared/protocol';
import type { AnomalyDef } from '../src/sim/anomalies/spec';
import { buildLabState, runLabOp } from '../src/sim/labView';
import { add3, len3, sub3 } from '../src/sim/math/vec';
import { potentialAt } from '../src/sim/physics';
import { scenarioSector } from '../src/sim/scenario';
import { layerTotals, worldTotals } from '../src/sim/totals';
import { buildSnapshot } from '../src/sim/visibility';
import { World, type SectorDef } from '../src/sim/world';

const file = (name: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../lab/scenarios/${name}.json`), 'utf8')) as Scenario;
const ring = { generator: 'ringFlow', params: { N: 5, F: 8.5 }, radius: 34 };
const tess = { generator: 'mirrorShape', params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 }, radius: 24 };
const cell = { generator: 'mirrorShape', params: { mirrors: 4, m1: 3, m2: 3, m3: 3, off: 1, omega1: 0.35, omega2: 0.21 }, radius: 20 };
const LAWS = { G: 1, massScale: 0.15, c: 100 };

/** One sighting of each kind: Realspace, Nullspace, a negative weight, and a negative weight in Nullspace, apart. */
const mixed = (extra: Partial<Scenario> = {}): Scenario => ({
  name: 'mixed',
  laws: LAWS,
  anomalies: [
    { id: 'an-r', ...ring, pos: [-500, 0, 0] },
    { id: 'an-n', ...ring, pos: [500, 0, 0], layer: 'null' },
    { id: 'an-m', ...tess, pos: [0, 0, 500], negative: true },
    { id: 'an-x', ...cell, pos: [0, 0, -500], layer: 'null', negative: true },
  ],
  units: [],
  ...extra,
});

/** A lab world behind the lab's own message path, with Undo and Save as the panel makes them. */
function lab(s: Scenario) {
  let world = new World(scenarioSector(s));
  world.step();
  const sent: ServerMessage[] = [];
  const host = { world: () => world, setWorld: (w: World) => (world = w), send: (m: ServerMessage) => void sent.push(m), restart: () => {}, snapshot: () => {} };
  const op = (o: LabOp) => runLabOp(o, host);
  const asItStands = (purpose: 'undo' | 'save') => {
    op({ type: 'scenario', purpose });
    const m = sent.filter((x) => x.kind === 'labScenario').at(-1)!;
    return JSON.parse(JSON.stringify((m as Extract<ServerMessage, { kind: 'labScenario' }>).scenario)) as Scenario;
  };
  const undos: Scenario[] = [];
  return {
    get world() {
      return world;
    },
    op,
    run: (ticks: number) => {
      for (let i = 0; i < ticks; i++) world.step();
    },
    /** An edit as the panel makes it: the world as it stands is kept first, for Undo. A reason if refused. */
    edit: (e: LabEdit): string | null => {
      undos.push(asItStands('undo'));
      const before = sent.length;
      op({ type: 'edit', edit: e });
      const r = sent.slice(before).find((m) => m.kind === 'commandResult' && !m.ok);
      return r && r.kind === 'commandResult' && !r.ok ? (r.error ?? '') : null;
    },
    undo: () => op({ type: 'load', scenario: undos.pop()! }),
    save: () => asItStands('save'),
    state: (): LabState => buildLabState(world, { type: 'state' }),
    refusals: () => sent.flatMap((m) => (m.kind === 'commandResult' && !m.ok ? [m.error ?? ''] : [])),
  };
}

/** Each sighting: its id, layer, sign, place, motion and weight. */
const truth = (w: World) => w.anomalies.map((a) => [a.def.id, a.def.layer ?? 'real', !!a.def.negative, a.pos, a.vel, a.mass]);

describe('the layer edit', () => {
  it('moves a sighting into Nullspace and back, keeping its place and motion; ships at work on it are released; Undo goes back exactly', () => {
    const l = lab({ ...mixed(), units: [{ id: 'wf-1', kind: 'witness_frame', pos: [-500, 0, 200] }] });
    expect(l.world.submit({ type: 'scan', unitId: 'wf-1', anomalyId: 'an-r' }).ok).toBe(true);
    l.run(20);
    expect(l.world.unit('wf-1')!.order?.type).toBe('scan');
    const before = truth(l.world);
    expect(l.edit({ kind: 'layer', id: 'an-r', layer: 'null' })).toBeNull();
    const an = l.world.anomaly('an-r')!;
    expect(an.def.layer).toBe('null');
    expect([an.pos, an.vel, an.mass]).toEqual(before[0].slice(3));
    expect(l.world.unit('wf-1')!.order).toBeNull();
    expect(l.state().bodies.find((b) => b.id === 'an-r')!.layer).toBe('null');
    // In Nullspace it pushes the Realspace ship beside it, and no order reaches it.
    expect(l.world.submit({ type: 'scan', unitId: 'wf-1', anomalyId: 'an-r' }).ok).toBe(false);
    l.undo();
    expect(truth(l.world)).toEqual(before);
    expect(l.world.anomaly('an-r')!.def.layer).toBeUndefined();
    // There and back by the edit itself.
    l.edit({ kind: 'layer', id: 'an-r', layer: 'null' });
    l.edit({ kind: 'layer', id: 'an-r', layer: null });
    expect(l.world.anomaly('an-r')!.def.layer).toBeUndefined();
    expect('layer' in l.world.anomaly('an-r')!.def).toBe(false);
  });

  it('refuses a body that isn’t a sighting here, and a layer that isn’t one', () => {
    const l = lab(mixed());
    expect(l.edit({ kind: 'layer', id: 'an-nowhere', layer: 'null' })).toBe('lab: an-nowhere is not a sighting in this world');
    expect(l.edit({ kind: 'layer', id: 'an-r', layer: 'other' as 'null' })).toContain("a layer is 'null' (Nullspace) or null (Realspace)");
    expect(l.edit({ kind: 'add', sightings: [{ id: 'an-bad', ...ring, pos: [0, 300, 0], layer: 'other' as 'null' }] })).toContain("its layer is 'null'");
    expect(l.edit({ kind: 'add', sightings: [{ id: 'an-bad', ...ring, pos: [0, 300, 0], negative: false as unknown as true }] })).toContain('negative is true or left out');
    expect(l.world.anomaly('an-bad')).toBeUndefined();
  });
});

describe('the sign edit', () => {
  it('makes a weight negative and positive again, exactly; a Gravimeter weighing it and an Anchor holding its place are released; Undo goes back', () => {
    const l = lab({
      name: 'sign', laws: LAWS,
      anomalies: [{ id: 'an-a', ...ring, pos: [0, 0, 0] }],
      units: [{ id: 'gm-1', kind: 'gravimeter', pos: [0, 0, 160] }, { id: 'anc-1', kind: 'anchor', pos: [160, 0, 0] }, { id: 'wf-1', kind: 'witness_frame', pos: [0, 160, 0] }],
    });
    for (const c of [
      { type: 'weigh', unitId: 'gm-1', anomalyId: 'an-a' },
      { type: 'stabilize', unitId: 'anc-1', anomalyId: 'an-a' },
      { type: 'scan', unitId: 'wf-1', anomalyId: 'an-a' },
    ] as const)
      expect(l.world.submit(c).ok, c.type).toBe(true);
    l.run(60);
    const weight = l.world.anomaly('an-a')!.mass;
    const before = truth(l.world);
    expect(l.edit({ kind: 'sign', id: 'an-a', negative: true })).toBeNull();
    expect(l.world.anomaly('an-a')!.mass).toBe(-weight);
    expect(l.world.unit('gm-1')!.order).toBeNull();
    expect(l.world.unit('anc-1')!.order).toBeNull();
    // A scan works by no pull: it carries on.
    expect(l.world.unit('wf-1')!.order?.type).toBe('scan');
    expect(l.state().bodies.find((b) => b.id === 'an-a')).toMatchObject({ mass: -weight, negative: true });
    l.undo();
    expect(truth(l.world)).toEqual(before);
    l.edit({ kind: 'sign', id: 'an-a', negative: true });
    l.edit({ kind: 'sign', id: 'an-a', negative: false });
    expect(l.world.anomaly('an-a')!.mass).toBe(weight);
    expect(l.edit({ kind: 'sign', id: 'an-nowhere', negative: true })).toBe('lab: an-nowhere is not a sighting in this world');
    expect(l.edit({ kind: 'sign', id: 'an-a', negative: 'yes' as unknown as boolean })).toBe('lab: negative is true or false');
  });

  it('a weighing taken before is marked as from before the change', () => {
    const l = lab({ name: 'weighed', laws: LAWS, anomalies: [{ id: 'an-a', ...ring, pos: [0, 0, 0] }], units: [{ id: 'gm-1', kind: 'gravimeter', pos: [0, 0, 160] }] });
    l.world.submit({ type: 'weigh', unitId: 'gm-1', anomalyId: 'an-a' });
    for (let t = 0; t < 3000 && !l.world.anomaly('an-a')!.evidence.mass; t++) l.world.step();
    expect(l.world.anomaly('an-a')!.evidence.mass?.changedSince).toBeUndefined();
    l.edit({ kind: 'sign', id: 'an-a', negative: true });
    expect(l.world.anomaly('an-a')!.evidence.mass?.changedSince).toBe(l.world.tick);
  });
});

describe('Save as with layers and signs', () => {
  it('keeps both fields and the push between layers, after edits mid-run, and the world picked up again carries on exactly', () => {
    const l = lab(mixed({ laws: { ...LAWS, cross: -0.6 } }));
    l.run(40);
    l.edit({ kind: 'layer', id: 'an-r', layer: 'null' });
    l.edit({ kind: 'sign', id: 'an-n', negative: true });
    l.edit({ kind: 'layer', id: 'an-x', layer: null });
    l.run(25);
    const saved = l.save();
    expect(saved.laws.cross).toBe(-0.6);
    expect(saved.anomalies.map((a) => [a.id, a.layer ?? 'real', a.negative ?? false])).toEqual([
      ['an-r', 'null', false],
      ['an-n', 'null', true],
      ['an-m', 'real', true],
      ['an-x', 'real', true],
    ]);
    const again = new World(scenarioSector(saved));
    again.labFindAll();
    l.run(150);
    for (let i = 0; i < 150; i++) again.step();
    expect(truth(again)).toEqual(truth(l.world));
  });
});

describe('the layer view', () => {
  const shownIds = (w: World) => buildSnapshot(w, 1).anomalies.map((a) => a.id).sort();
  const marks = (w: World) => Object.fromEntries(buildSnapshot(w, 1).anomalies.map((a) => [a.id, `${a.labLayer ?? ''}${a.labNegative ? '−' : ''}`]));
  const filed = (w: World) => buildSnapshot(w, 1).logbook.entries.flatMap((e) => e.anomalyIds).sort();

  it('both (the default): every sighting, Nullspace’s and the negative weights marked', () => {
    const l = lab(mixed());
    expect(l.state().layerView).toBe('both');
    expect(shownIds(l.world)).toEqual(['an-m', 'an-n', 'an-r', 'an-x']);
    expect(marks(l.world)).toEqual({ 'an-r': '', 'an-n': 'null', 'an-m': '−', 'an-x': 'null−' });
    expect(filed(l.world)).toEqual(['an-m', 'an-n', 'an-r', 'an-x']);
  });

  it('Realspace, as the game shows it: no Nullspace sighting, in space or in the logbook, and no lab marks at all', () => {
    const l = lab(mixed());
    l.op({ type: 'layerView', show: 'real' });
    expect(l.state().layerView).toBe('real');
    expect(shownIds(l.world)).toEqual(['an-m', 'an-r']);
    expect(filed(l.world)).toEqual(['an-m', 'an-r']);
    const json = JSON.stringify(buildSnapshot(l.world, 1));
    expect(json).not.toContain('labLayer');
    expect(json).not.toContain('labNegative');
    expect(json).not.toContain('an-n');
  });

  it('Nullspace: only Nullspace’s sightings, marked', () => {
    const l = lab(mixed());
    l.op({ type: 'layerView', show: 'null' });
    expect(shownIds(l.world)).toEqual(['an-n', 'an-x']);
    expect(marks(l.world)).toEqual({ 'an-n': 'null', 'an-x': 'null−' });
    expect(filed(l.world)).toEqual(['an-n', 'an-x']);
  });

  it('only draws: the truth still has every body, and the world runs exactly as with the view never touched', () => {
    const l = lab(mixed()), plain = lab(mixed());
    const views: LayerView[] = ['real', 'null', 'both'];
    for (let i = 0; i < 30; i++) {
      l.op({ type: 'layerView', show: views[i % 3] });
      expect(l.state().bodies.map((b) => b.id).sort()).toEqual(['an-m', 'an-n', 'an-r', 'an-x']);
      l.run(10);
      plain.run(10);
    }
    expect(truth(l.world)).toEqual(truth(plain.world));
    expect(l.world.logHash()).toBe(plain.world.logHash());
  });

  it('refuses a view that isn’t one, and keeps the one it had', () => {
    const l = lab(mixed());
    l.op({ type: 'layerView', show: 'null' });
    l.op({ type: 'layerView', show: 'everything' as LayerView });
    expect(l.refusals()).toEqual(["lab: the layer view is 'real', 'null' or 'both'"]);
    expect(l.world.labLayerView).toBe('null');
  });
});

describe('the lab’s marks never reach a game world (pillar 5)', () => {
  it('a negative weight a game world found is shown with no mark, whatever the layer view says', () => {
    const neg: AnomalyDef = { id: 'an-neg', ...(tess as Pick<AnomalyDef, 'generator' | 'params' | 'radius'>), pos: [0, 0, 120], negative: true };
    const hid: AnomalyDef = { id: 'an-hid', ...(ring as Pick<AnomalyDef, 'generator' | 'params' | 'radius'>), pos: [300, 0, 0], layer: 'null' };
    const sector: SectorDef = { id: 'marks-test', name: 'Marks test', seed: 'marks-test', radius: 1400, units: START_FLEET, anomalies: [neg, hid], landmarks: [], laws: LAWS_01 };
    for (const view of ['both', 'null', 'real'] as LayerView[]) {
      const w = new World(sector);
      w.labLayerView = view;
      for (let t = 0; t < 20; t++) w.step();
      const snap = buildSnapshot(w, 1);
      expect(snap.anomalies.map((a) => a.id), view).toEqual(['an-neg']);
      const json = JSON.stringify(snap);
      expect(json).not.toContain('labLayer');
      expect(json).not.toContain('labNegative');
      expect(json).not.toContain('an-hid');
    }
  });
});

describe('the totals', () => {
  it('split by layer: momentum adds up, and together counts the pulls between the layers, which belong to neither', () => {
    const w = new World(scenarioSector(mixed()));
    for (let t = 0; t < 50; t++) w.step();
    const t = layerTotals(w);
    expect(len3(sub3(t.all.momentum, add3(t.real.momentum, t.null.momentum)))).toBeLessThan(1e-9 * t.all.momentumScale);
    const bodies = w.sightingBodies();
    let across = 0;
    for (let i = 0; i < bodies.length; i++)
      for (let j = i + 1; j < bodies.length; j++)
        if ((bodies[i].layer ?? 'real') !== (bodies[j].layer ?? 'real')) across += -bodies[i].mass * potentialAt(bodies[i].pos, [bodies[j]], w.laws, { radius: bodies[i].radius, layer: bodies[i].layer });
    expect(across).not.toBe(0);
    expect(t.all.energy - t.real.energy - t.null.energy - across).toBeCloseTo(0, 6);
    expect(worldTotals(w)).toEqual(t.all);
  });

  it('stay steady in a quiet world: two layers pushing apart drift by parts in a million', () => {
    const l = lab(file('layers-push'));
    for (let i = 0; i < 30; i++) {
      l.run(10);
      const t = l.state().totals;
      // Together, nothing is gained or lost.
      expect(t.all.drift.momentum).toBeLessThanOrEqual(1e-9 * t.all.momentumScale);
      expect(Math.abs(t.all.drift.energy)).toBeLessThan(1e-5 * t.all.energyScale);
    }
    // Each layer alone is not kept: the push between them hands momentum from one to the other, equal
    // and opposite, and gives each the same energy of motion, which their pull on each other pays for.
    const t = l.state().totals;
    expect(t.real.drift.momentum).toBeGreaterThan(1000);
    expect(t.real.drift.momentum).toBeCloseTo(t.null.drift.momentum, 6);
    expect(len3(add3(t.real.momentum, t.null.momentum))).toBeLessThan(1e-6);
    expect(t.real.drift.energy).toBeGreaterThan(1000);
    expect(t.real.drift.energy).toBeCloseTo(t.null.drift.energy, 6);
  });

  it('count from the world as edited, and from new laws', () => {
    const l = lab(file('layers-push'));
    l.run(50);
    l.state();
    l.edit({ kind: 'velocity', id: 'an-r', vel: [0, 0, 20] });
    expect(l.state().totals.all.drift).toEqual({ momentum: 0, energy: 0 });
    l.run(20);
    expect(Math.abs(l.state().totals.all.drift.energy)).toBeGreaterThan(0);
    l.op({ type: 'laws', laws: { G: 2 } });
    expect(l.state().totals.all.drift).toEqual({ momentum: 0, energy: 0 });
  });

  it('a push between layers that isn’t a number from −1 to +1 is refused', () => {
    const l = lab(mixed());
    l.op({ type: 'laws', laws: { cross: 2 } });
    l.op({ type: 'laws', laws: { cross: Number.NaN } });
    expect(l.refusals()).toEqual(['lab: the push between layers is a number from −1 to +1', 'lab: the push between layers is a number from −1 to +1']);
    expect(l.world.laws.cross).toBeUndefined();
    l.op({ type: 'laws', laws: { cross: 0.4 } });
    expect(l.world.laws.cross).toBe(0.4);
  });
});

describe('Orbit, with layers and signs', () => {
  const pair = (heavy: Record<string, unknown>, light: Record<string, unknown> = {}) =>
    lab({ name: 'orbit', laws: LAWS, anomalies: [{ id: 'an-h', ...ring, pos: [0, 0, 0], ...heavy }, { id: 'an-l', ...cell, pos: [200, 0, 0], ...light }], units: [] });

  it('is refused about a body that pushes: one in the other layer, or a negative weight', () => {
    for (const heavy of [{ layer: 'null' }, { negative: true }]) {
      const l = pair(heavy);
      const vel = [...l.world.anomaly('an-l')!.vel];
      expect(l.edit({ kind: 'orbit', id: 'an-l', plane: 'flat' }), JSON.stringify(heavy)).toContain('it pushes, and nothing orbits what pushes it');
      expect(l.world.anomaly('an-l')!.vel).toEqual(vel);
      // Pushed: it moves away from the heavy one.
      expect(vel[0]).toBeGreaterThan(0);
    }
  });

  it('within Nullspace two sightings circle each other as two in Realspace do', () => {
    const real = pair({}), both = pair({ layer: 'null' }, { layer: 'null' });
    expect(real.edit({ kind: 'orbit', id: 'an-l', plane: 'flat' })).toBeNull();
    expect(both.edit({ kind: 'orbit', id: 'an-l', plane: 'flat' })).toBeNull();
    expect(both.world.anomaly('an-l')!.vel).toEqual(real.world.anomaly('an-l')!.vel);
    expect(len3(both.world.anomaly('an-l')!.vel)).toBeGreaterThan(1);
  });

  it('a negative weight that pushes its partner as hard as it is pulled can’t circle it; the push at 0 between layers, nothing passes', () => {
    const heavyNeg = lab({ name: 'orbit', laws: LAWS, anomalies: [{ id: 'an-h', ...cell, pos: [0, 0, 0] }, { id: 'an-l', ...ring, pos: [200, 0, 0], negative: true }], units: [] });
    expect(heavyNeg.edit({ kind: 'orbit', id: 'an-l', plane: 'flat' })).toContain('no orbit, they run away');
    const quiet = lab({ name: 'orbit', laws: { ...LAWS, cross: 0 }, anomalies: [{ id: 'an-h', ...ring, pos: [0, 0, 0], layer: 'null' }, { id: 'an-l', ...cell, pos: [200, 0, 0] }], units: [] });
    expect(quiet.edit({ kind: 'orbit', id: 'an-l', plane: 'flat' })).toContain('nothing pulls on it');
  });

  it('what the Truth readout says of a body pushed away', async () => {
    const { orbitLine } = await import('../src/client/lab/orbit');
    const l = pair({ layer: 'null' });
    const s = l.state();
    expect(orbitLine(s.bodies.find((b) => b.id === 'an-l')!, s.bodies, s.laws)).toBe(`pushed away by ${l.world.anomaly('an-h')!.designation}: nothing orbits what pushes it`);
  });
});

describe('the lab state', () => {
  it('names each sighting’s layer and sign, and leaves both off a plain one and every ship', () => {
    const l = lab({ ...mixed(), units: [{ id: 'wf-1', kind: 'witness_frame', pos: [0, 300, 0] }] });
    const s = l.state();
    const of = (id: string) => s.bodies.find((b) => b.id === id)!;
    expect([of('an-r').layer, of('an-r').negative]).toEqual([undefined, undefined]);
    expect([of('an-n').layer, of('an-n').negative]).toEqual(['null', undefined]);
    expect([of('an-m').layer, of('an-m').negative]).toEqual([undefined, true]);
    expect([of('an-x').layer, of('an-x').negative]).toEqual(['null', true]);
    expect('layer' in of('wf-1') || 'negative' in of('wf-1')).toBe(false);
    // Its pull is what it feels in its own layer: the Nullspace ring is pushed by the Realspace one.
    const r = of('an-r'), n = of('an-n');
    expect(Math.sign(n.pull[0])).toBe(Math.sign(sub3(n.pos, r.pos)[0]));
  });
});

describe('a world with no layers', () => {
  it('its lab state and snapshot carry nothing new but the view and the totals', () => {
    const w = new World(scenarioSector(file('tidal-pass')));
    for (let t = 0; t < 30; t++) w.step();
    const s = buildLabState(w, { type: 'state' });
    expect(s.bodies.some((b) => 'layer' in b || 'negative' in b)).toBe(false);
    expect(s.totals.null).toMatchObject({ momentum: [0, 0, 0], energy: 0 });
    expect(s.totals.real.energy).toBe(s.totals.all.energy);
    const json = JSON.stringify(buildSnapshot(w, 1));
    expect(json).not.toContain('labLayer');
    expect(json).not.toContain('labNegative');
  });
});

