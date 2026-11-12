// The force lab's edits act on the running world: the clock runs on, and nothing else is lost.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { twoBody } from '../src/client/lab/orbit';
import type { LabOp, Scenario } from '../src/shared/lab';
import type { ServerMessage } from '../src/shared/protocol';
import { runLabOp } from '../src/sim/labView';
import { scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';

const file = (name: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../lab/scenarios/${name}.json`), 'utf8')) as Scenario;

/** A lab world behind the lab's own message path, as the dev server runs it. */
function lab(s: Scenario) {
  let world = new World(scenarioSector(s));
  world.step();
  const sent: ServerMessage[] = [];
  const host = { world: () => world, setWorld: (w: World) => (world = w), send: (m: ServerMessage) => void sent.push(m), restart: () => {}, snapshot: () => {} };
  return {
    get world() {
      return world;
    },
    sent,
    op: (op: LabOp) => runLabOp(op, host),
    run: (ticks: number) => {
      for (let i = 0; i < ticks; i++) world.step();
    },
  };
}

const far = { id: 'an-new', generator: 'mirrorShape', params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 }, radius: 24, pos: [900, 0, 0] as [number, number, number] };

describe('lab edits on the running world', () => {
  it('an edit keeps the tick, the orders and the charges', () => {
    const l = lab(file('gravity-tractor'));
    l.run(300);
    const anchor = l.world.unit('anc-1')!;
    const before = { tick: l.world.tick, order: anchor.order?.type, phase: (anchor.order as { phase?: string })?.phase, charge: anchor.charge };
    l.op({ type: 'edit', edit: { kind: 'add', sightings: [far] } });
    l.op({ type: 'edit', edit: { kind: 'velocity', id: 'an-new', vel: [0, 0, 1] } });
    expect(l.world.tick).toBe(before.tick);
    expect(anchor.order?.type).toBe(before.order);
    expect((anchor.order as { phase?: string })?.phase).toBe(before.phase);
    expect(anchor.charge).toBe(before.charge);
    l.run(10);
    expect(l.world.tick).toBe(before.tick + 10);
  });

  it('an added sighting is found at once and sets off as given; an id already taken is refused', () => {
    const l = lab(file('two-body-orbit'));
    l.op({ type: 'edit', edit: { kind: 'add', sightings: [{ ...far, vel: [0, 1, 0] }] } });
    const an = l.world.anomaly('an-new')!;
    expect(an.detected).toBe(true);
    expect(l.world.logbook.entryOf('an-new')).toBeDefined();
    expect(an.vel).toEqual([0, 1, 0]);
    l.op({ type: 'edit', edit: { kind: 'add', sightings: [far] } });
    expect(l.sent.some((m) => m.kind === 'commandResult' && !m.ok && m.error?.includes('already'))).toBe(true);
    expect(l.world.anomalies.filter((a) => a.def.id === 'an-new')).toHaveLength(1);
  });

  it('removing a sighting releases the ships working it and takes it out of the logbook', () => {
    const l = lab(file('gravity-tractor'));
    l.run(100);
    expect(l.world.unit('anc-1')!.order?.type).toBe('stabilize');
    l.op({ type: 'edit', edit: { kind: 'remove', ids: ['an-a'] } });
    expect(l.world.anomaly('an-a')).toBeUndefined();
    expect(l.world.logbook.entryOf('an-a')).toBeUndefined();
    expect(l.world.unit('anc-1')!.order).toBeNull();
    l.run(50); // and the world runs on
    expect(l.world.tick).toBe(151);
  });

  it('removing a ship releases its follower, its pair partner and a narrow beam on it', () => {
    const s = file('sandbox');
    const l = lab(s);
    const sight = l.world.anomalies[0].def.id;
    const [a, b] = l.world.units.filter((u) => u.kind === 'parallax_scout').map((u) => u.id);
    const wf = l.world.units.find((u) => u.kind === 'witness_frame')!.id;
    const fp = l.world.units.find((u) => u.kind === 'flow_probe')!.id;
    const tender = l.world.units.find((u) => u.kind === 'tender')!;
    l.world.submit({ type: 'projectionScan', unitIds: [a, b], anomalyId: sight });
    l.world.submit({ type: 'follow', unitIds: [fp], targetId: wf });
    l.run(2);
    expect(l.world.unit(b)!.order?.type).toBe('pair');
    expect(l.world.unit(fp)!.order?.type).toBe('follow');
    tender.beam = { mode: 'narrow', targetId: wf };
    l.op({ type: 'edit', edit: { kind: 'remove', ids: [a, wf] } });
    expect(l.world.unit(a)).toBeUndefined();
    expect(l.world.unit(b)!.order).toBeNull();
    expect(l.world.unit(fp)!.order).toBeNull();
    expect(tender.beam).toEqual({ mode: 'narrow' });
    l.run(20);
  });

  it('resizing scales what it weighs by the factor (size cubed)', () => {
    const l = lab(file('two-body-orbit'));
    const an = l.world.anomaly('an-s')!;
    const m0 = an.mass;
    l.op({ type: 'edit', edit: { kind: 'resize', id: 'an-s', size: an.def.radius * 2, radius: an.def.radius * 2 } });
    expect(an.mass / m0).toBeCloseTo(8, 6);
    l.run(5);
    expect(l.world.anomaly('an-s')!.mass / m0).toBeCloseTo(8, 6);
  });

  it('clear takes everything out, and the clock runs on', () => {
    const l = lab(file('sandbox'));
    l.run(40);
    l.op({ type: 'edit', edit: { kind: 'clear' } });
    expect(l.world.anomalies).toHaveLength(0);
    expect(l.world.units).toHaveLength(0);
    expect(l.world.tick).toBe(41);
    l.run(10);
    expect(l.world.tick).toBe(51);
  });

  it('the world as it stands comes back as a scenario, with the world’s own seed', () => {
    const l = lab(file('two-body-orbit'));
    l.run(100);
    l.op({ type: 'scenario', purpose: 'undo' });
    const m = l.sent.find((x) => x.kind === 'labScenario');
    expect(m?.kind === 'labScenario' && m.scenario.seed).toBe(l.world.seed);
    if (m?.kind === 'labScenario') expect(m.scenario.anomalies.find((a) => a.id === 'an-s')!.pos).toEqual(l.world.anomaly('an-s')!.pos);
  });
});

describe('Orbit, worked out as it applies', () => {
  it('while the world runs, the circle is exact about what it orbits as the world stands then; a ship, or a sighting alone, is refused', () => {
    const l = lab(file('moon'));
    l.run(40);
    // Knocked off course first: at rest, it is leaving its neighbour at the neighbour's own speed.
    l.op({ type: 'edit', edit: { kind: 'velocity', id: 'an-moon', vel: [0, 0, 0] } });
    l.run(3);
    l.op({ type: 'edit', edit: { kind: 'orbit', id: 'an-moon', plane: 'flat' } });
    const m = l.world.anomaly('an-moon')!, p = l.world.anomaly('an-planet')!;
    const e = twoBody({ pos: m.pos, vel: m.vel, mass: m.mass, radius: m.def.radius }, { pos: p.pos, vel: p.vel, mass: p.mass, radius: p.def.radius }, l.world.laws.G);
    expect(e?.kind).toBe('held');
    if (e?.kind === 'held') {
      expect(e.farthest / e.closest).toBeCloseTo(1, 9);
      expect(e.tilt).toBeCloseTo(0, 6);
    }
    const refused = () => l.sent.filter((s) => s.kind === 'commandResult' && !s.ok).map((s) => (s as { error?: string }).error);
    const alone = lab({ ...file('moon'), anomalies: file('moon').anomalies.slice(0, 1), units: [{ id: 'ps-1', kind: 'parallax_scout', pos: [100, 0, 0] }] });
    alone.op({ type: 'edit', edit: { kind: 'orbit', id: 'an-star', plane: 'flat' } });
    alone.op({ type: 'edit', edit: { kind: 'orbit', id: 'ps-1', plane: 'flat' } });
    expect(alone.sent.filter((s) => s.kind === 'commandResult' && !s.ok).map((s) => (s as { error?: string }).error)).toEqual([
      'lab: there is no other sighting here to orbit (ships fly on their engines, so none can be orbited)',
      'lab: ps-1 is not a sighting in this world',
    ]);
    expect(refused()).toEqual([]);
  });
});

describe('exact place, velocity and the clock', () => {
  it('a body moved by number keeps how it moves, a ship its order; the clock runs on', () => {
    const l = lab(file('gravity-tractor'));
    l.run(100);
    const tick = l.world.tick;
    const vel = [...l.world.anomaly('an-a')!.vel];
    l.op({ type: 'edit', edit: { kind: 'position', id: 'an-a', pos: [50, 20, -10] } });
    l.op({ type: 'edit', edit: { kind: 'position', id: 'anc-1', pos: [50, 20, -100] } });
    expect(l.world.anomaly('an-a')!.pos).toEqual([50, 20, -10]);
    expect(l.world.anomaly('an-a')!.vel).toEqual(vel);
    expect(l.world.unit('anc-1')!.pos).toEqual([50, 20, -100]);
    expect(l.world.unit('anc-1')!.order?.type).toBe('stabilize');
    expect(l.world.tick).toBe(tick);
    l.op({ type: 'edit', edit: { kind: 'position', id: 'nobody', pos: [0, 0, 0] } });
    l.op({ type: 'edit', edit: { kind: 'velocity', id: 'an-a', vel: [Number.NaN, 0, 0] } });
    expect(l.sent.filter((m) => m.kind === 'commandResult' && !m.ok)).toHaveLength(2);
    expect(l.world.anomaly('an-a')!.vel).toEqual(vel);
  });

  it('a clock set to 30 s fades an unwatched sighting at 30 s; null makes it last again', () => {
    const l = lab(file('two-body-orbit'));
    l.op({ type: 'edit', edit: { kind: 'clock', id: 'an-s', seconds: 30 } });
    expect(l.world.anomaly('an-s')).toMatchObject({ life: 30, lifeMax: 30 });
    l.run(299);
    expect(l.world.anomaly('an-s')!.faded).toBe(false);
    l.run(2);
    expect(l.world.anomaly('an-s')!.faded).toBe(true);
    l.op({ type: 'edit', edit: { kind: 'clock', id: 'an-t', seconds: 30 } });
    l.op({ type: 'edit', edit: { kind: 'clock', id: 'an-t', seconds: null } });
    l.run(400);
    expect(l.world.anomaly('an-t')).toMatchObject({ faded: false, life: Infinity });
    l.op({ type: 'edit', edit: { kind: 'clock', id: 'an-t', seconds: 0 } });
    expect(l.sent.some((m) => m.kind === 'commandResult' && !m.ok && m.error?.includes('above 0'))).toBe(true);
  });

  it('a sighting whose clock runs out releases the ship holding it, and Save as keeps a clock', () => {
    const l = lab(file('gravity-tractor'));
    l.run(50);
    expect(l.world.unit('anc-1')!.order?.type).toBe('stabilize');
    l.op({ type: 'edit', edit: { kind: 'clock', id: 'an-a', seconds: 1 } });
    l.run(100);
    expect(l.world.anomaly('an-a')!.faded).toBe(true);
    expect(l.world.unit('anc-1')!.order).toBeNull();
    const k = lab(file('two-body-orbit'));
    k.op({ type: 'edit', edit: { kind: 'clock', id: 'an-s', seconds: 90 } });
    k.run(100);
    k.op({ type: 'scenario', purpose: 'save' });
    const m = k.sent.find((x) => x.kind === 'labScenario');
    const saved = m?.kind === 'labScenario' ? m.scenario.anomalies.find((a) => a.id === 'an-s') : undefined;
    expect(saved?.lifeMax).toBe(90);
    expect(saved?.life).toBeCloseTo(80, 6);
  });
});

describe('changing a sighting clears what was learned about it', () => {
  it('a resize after quick scans: its readings, discovery and identity go, it keeps its name in a fresh logbook entry, its ships are released; the other keeps its own', () => {
    const sandbox = file('sandbox');
    const pick = (id: string) => sandbox.anomalies.find((x) => x.id === id)!; // an-1 the 24-cell, an-3 the 16-cell
    const l = lab({
      ...sandbox,
      anomalies: [{ ...pick('an-3'), id: 'an-a', pos: [0, 0, 0] }, { ...pick('an-1'), id: 'an-b', pos: [400, 0, 0] }],
      units: [{ id: 'wf-1', kind: 'witness_frame', pos: [0, 0, 150] }, { id: 'wf-2', kind: 'witness_frame', pos: [400, 0, 150] }],
    });
    const w = () => l.world;
    w().submit({ type: 'scan', unitId: 'wf-1', anomalyId: 'an-a', depth: 'quick' });
    w().submit({ type: 'scan', unitId: 'wf-2', anomalyId: 'an-b', depth: 'quick' });
    w().step();
    for (let i = 0; i < 1500 && (w().unit('wf-1')!.order || w().unit('wf-2')!.order); i++) w().step();
    const ofA = () => w().observations.filter((o) => o.anomalyId === 'an-a');
    const ofB = () => w().observations.filter((o) => o.anomalyId === 'an-b');
    expect(ofA().length).toBeGreaterThan(0);
    const bBefore = ofB().length;
    expect(bBefore).toBeGreaterThan(0);
    w().submit({ type: 'scan', unitId: 'wf-1', anomalyId: 'an-a', depth: 'deep' });
    l.run(5);
    expect(w().unit('wf-1')!.order).not.toBeNull();
    const a = w().anomaly('an-a')!;
    a.def = { ...a.def, identity: 'object-3' };
    const name = a.designation;
    w().logbook.link('an-a', w().logbook.entryOf('an-b')!.id);
    l.op({ type: 'edit', edit: { kind: 'resize', id: 'an-a', size: 30, radius: 30 } });
    expect(ofA()).toHaveLength(0);
    expect(w().discoveries.filter((d) => d.anomalyId === 'an-a')).toHaveLength(0);
    expect(w().anomaly('an-a')!.evidence).toEqual({});
    expect(w().anomaly('an-a')!.def.identity).toBeUndefined();
    expect(w().anomaly('an-a')!.designation).toBe(name);
    expect(w().logbook.entryOf('an-a')!.anomalyIds).toEqual(['an-a']);
    expect(w().logbook.entryOf('an-b')!.anomalyIds).toEqual(['an-b']);
    expect(w().unit('wf-1')!.order).toBeNull();
    expect(ofB()).toHaveLength(bBefore);
    expect(l.sent.some((m) => m.kind === 'labForget' && m.anomalyId === 'an-a')).toBe(true);
    l.op({ type: 'edit', edit: { kind: 'resize', id: 'an-a', size: -1, radius: 30 } });
    expect(l.sent.some((m) => m.kind === 'commandResult' && !m.ok && m.error?.includes('above 0'))).toBe(true);
  });
});
