// The force lab's motion rates: a body carries on from where it is in its motion when a rate number
// changes, its weight follows its new motion energy, a world picked up again replays every change
// exactly, and every rate at either end of its reach runs clean. And changing what it is (a rule
// edit) keeps its place, speed, name and size.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CLASSIC, SECTOR_01_RECIPE } from '../src/content/recipes';
import type { LabEdit, LabOp, Scenario } from '../src/shared/lab';
import type { ServerMessage } from '../src/shared/protocol';
import { createModel } from '../src/sim/anomalies/create';
import { rateProblem, turnTime } from '../src/sim/labRates';
import { labTruth } from '../src/sim/labTruth';
import { anomalyMass } from '../src/sim/physics';
import { runLabOp } from '../src/sim/labView';
import { baseNumbers, settingOf } from '../src/sim/recipe';
import { familyOf, numbersInUse } from '../src/sim/ruleFamilies';
import { scenarioFromWorld, scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';

const file = (name: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../lab/scenarios/${name}.json`), 'utf8')) as Scenario;
const sandbox = file('sandbox');
/** A sandbox body by its id: an-3 is the 16-cell, an-5 Lorenz-96 with 5 cells, an-8 the faint torus. */
const pick = (id: string) => sandbox.anomalies.find((x) => x.id === id)!;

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

/** Three sightings far apart with no ships: a 4D shape, a chaotic flow and a faint torus. */
const three: Scenario = {
  ...sandbox,
  anomalies: [
    { ...pick('an-3'), id: 'an-p', pos: [0, 0, 0] },
    { ...pick('an-5'), id: 'an-l', pos: [500, 0, 0] },
    { ...pick('an-8'), id: 'an-t', pos: [0, 0, 500] },
  ],
  units: [],
};

describe('motion rates', () => {
  it('a 4D shape keeps its angles; both rates doubled, it weighs four times as much; one doubled, by the sum of the squares', () => {
    const l = lab(three);
    l.run(100);
    const p = () => l.world.anomaly('an-p')!;
    const angles = p().model.state();
    const m0 = p().mass;
    const { omega1: w1, omega2: w2 } = p().def.params;
    l.op({ type: 'edit', edit: { kind: 'motion', id: 'an-p', rates: { omega1: 2 * w1, omega2: 2 * w2 } } });
    expect(p().model.state()).toEqual(angles);
    expect(p().mass / m0).toBeCloseTo(4, 9);
    expect(p().def.params).toMatchObject({ omega1: 2 * w1, omega2: 2 * w2 });
    l.op({ type: 'edit', edit: { kind: 'motion', id: 'an-p', rates: { omega1: w1, omega2: w2 } } });
    expect(p().mass / m0).toBeCloseTo(1, 9);
    l.op({ type: 'edit', edit: { kind: 'motion', id: 'an-p', rates: { omega1: 2 * w1 } } });
    expect(p().mass / m0).toBeCloseTo((4 * w1 * w1 + w2 * w2) / (w1 * w1 + w2 * w2), 9);
    expect(l.sent.filter((m) => m.kind === 'labForget' && m.anomalyId === 'an-p')).toHaveLength(3);
  });

  it('a flow keeps its place and its trail; the change takes effect from there', () => {
    const l = lab(three);
    l.run(60);
    const t = l.world.anomaly('an-t')!;
    const phase = t.model.state();
    const trail = t.model.cloud().map((q) => q.slice());
    l.op({ type: 'edit', edit: { kind: 'motion', id: 'an-t', rates: { w1: 0.4 } } });
    const t2 = l.world.anomaly('an-t')!;
    expect(t2.model.state()).toEqual(phase);
    expect(t2.model.cloud()).toEqual(trail);
    l.run(10);
    expect(t2.model.state()[0] - phase[0]).toBeCloseTo(0.4 * 1, 9); // 10 ticks of 0.1 s at the new rate
  });

  it('a world with rate changes, picked up again, matches the original tick for tick', () => {
    const a = new World(scenarioSector(three));
    a.step();
    const edit = (id: string, rates: Record<string, number>) => runLabOp({ type: 'edit', edit: { kind: 'motion', id, rates } }, { world: () => a, setWorld: () => {}, send: () => {}, restart: () => {}, snapshot: () => {} });
    for (let t = 0; t < 50; t++) a.step();
    edit('an-l', { F: 10 });
    edit('an-t', { w1: 0.3 });
    for (let t = 0; t < 50; t++) a.step();
    edit('an-p', { omega2: 0.5 });
    edit('an-l', { F: 6 });
    for (let t = 0; t < 30; t++) a.step();
    const saved = JSON.parse(JSON.stringify(scenarioFromWorld(a))) as Scenario;
    expect(saved.anomalies.find((x) => x.id === 'an-l')!.motion!.edits.map((e) => e.params.F)).toEqual([10, 6]);
    const b = new World(scenarioSector(saved));
    b.labFindAll();
    const state = (w: World) => w.anomalies.map((x) => ({ id: x.def.id, pos: x.pos, vel: x.vel, mass: x.mass, model: x.model.state(), trail: x.model.cloud().length, params: x.def.params }));
    expect(state(b)).toEqual(state(a));
    for (let t = 0; t < 300; t++) {
      a.step();
      b.step();
    }
    expect(state(b)).toEqual(state(a));
  });

  it('every object the sector draws runs ten minutes clean at either end of each rate’s reach', () => {
    for (const entry of SECTOR_01_RECIPE) {
      const family = familyOf(entry.family)!;
      const base = baseNumbers(entry);
      for (const x of numbersInUse(family, base).filter((n) => n.rate)) {
        for (const v of [x.min, x.max]) {
          const model = createModel({ id: 'x', ...settingOf(entry), params: { ...base, [x.key]: v }, pos: [0, 0, 0] });
          for (let i = 0; i < 6000; i++) model.advance(0.1);
          const where = `${entry.label} ${x.key}=${v}`;
          expect(model.state().every(Number.isFinite), where).toBe(true);
          expect(Number.isFinite(model.energy()) && model.energy() >= 0, where).toBe(true);
          // A turn never sweeps more than half a radian in one 0.1 s tick, so every tick's view is fair.
          const turn = x.key === 'period' ? (2 * Math.PI) / v : /^(omega|w)/.test(x.key) ? v : 0;
          expect(turn * 0.1, where).toBeLessThan(0.5);
        }
      }
    }
  });

  it('only rate numbers keep a body’s place, within their reach', () => {
    const p16 = baseNumbers(CLASSIC.cell16);
    expect(rateProblem('mirrorShape', p16, { omega1: 10 })).toMatch(/reaches/);
    expect(rateProblem('ringFlow', { N: 5, F: 8 }, { N: 6 })).toMatch(/not one of its motion's rates/);
    expect(rateProblem('mirrorShape', p16, { omega1: 0.5 })).toBeNull();
    expect(rateProblem('mirrorShape', p16, {})).toBe('no rates given');
    expect(turnTime(0.23)).toBe('27.3 s');
    // The faint direction changes its dimension (5 or 6): not a rate.
    const l = lab(three);
    l.op({ type: 'edit', edit: { kind: 'motion', id: 'an-t', rates: { faint: 0 } } });
    expect(l.sent.some((m) => m.kind === 'commandResult' && !m.ok && /not one of its motion's rates/.test(m.error ?? ''))).toBe(true);
    expect(l.world.anomaly('an-t')!.model.n).toBe(6);
  });
});

describe('changing what it is', () => {
  const become = (id: string, e: (typeof CLASSIC)[keyof typeof CLASSIC]): LabEdit => ({ kind: 'rule', id, generator: e.family, params: baseNumbers(e) });

  it('a 6-torus made a 16-cell keeps its place, speed, name and size; it weighs what a 16-cell that size weighs, in four dimensions', () => {
    const l = lab(three);
    l.op({ type: 'edit', edit: { kind: 'velocity', id: 'an-t', vel: [0.5, 0, 0] } });
    l.run(40);
    const before = l.world.anomaly('an-t')!;
    const kept = { pos: [...before.pos], vel: [...before.vel], name: before.designation, size: before.def.size ?? before.def.radius, radius: before.def.radius };
    l.op({ type: 'edit', edit: become('an-t', CLASSIC.cell16) });
    const an = l.world.anomaly('an-t')!;
    expect(an.def.generator).toBe('mirrorShape');
    expect({ pos: an.pos, vel: an.vel, name: an.designation, size: an.def.size ?? an.def.radius, radius: an.def.radius }).toEqual(kept);
    const fresh = createModel({ id: 'x', ...settingOf(CLASSIC.cell16), pos: [0, 0, 0] });
    expect(an.mass).toBeCloseTo(anomalyMass(fresh.energy(), kept.size, l.world.laws), 9);
    expect(an.model.n).toBe(4);
    expect(an.frame).toHaveLength(4);
    expect(an.embedding[0]).toHaveLength(4);
    expect(l.sent.some((m) => m.kind === 'labForget' && m.anomalyId === 'an-t')).toBe(true);
    expect(labTruth(l.world, 'an-t')).toMatchObject({ dimension: 4 });
  });

  it('a world with a changed body, picked up again, matches the original; a 16-cell made a ring of 6 runs clean', () => {
    const a = new World(scenarioSector(three));
    a.step();
    const sent: ServerMessage[] = [];
    const op = (edit: LabEdit) => runLabOp({ type: 'edit', edit }, { world: () => a, setWorld: () => {}, send: (m) => void sent.push(m), restart: () => {}, snapshot: () => {} });
    for (let t = 0; t < 30; t++) a.step();
    op(become('an-p', CLASSIC.ring6));
    for (let t = 0; t < 40; t++) a.step();
    op({ kind: 'motion', id: 'an-p', rates: { F: 9 } });
    for (let t = 0; t < 20; t++) a.step();
    expect(a.anomaly('an-p')!.model.n).toBe(6);
    const b = new World(scenarioSector(JSON.parse(JSON.stringify(scenarioFromWorld(a))) as Scenario));
    b.labFindAll();
    const state = (w: World) => w.anomalies.map((x) => ({ id: x.def.id, gen: x.def.generator, pos: x.pos, vel: x.vel, mass: x.mass, model: x.model.state() }));
    expect(state(b)).toEqual(state(a));
    for (let t = 0; t < 300; t++) {
      a.step();
      b.step();
    }
    expect(state(b)).toEqual(state(a));
    expect(a.anomaly('an-p')!.model.state().every(Number.isFinite)).toBe(true);
    op({ kind: 'rule', id: 'an-p', generator: 'ringFlow', params: { N: 99, F: 8 } });
    expect(sent.some((m) => m.kind === 'commandResult' && !m.ok && /cells N reaches 4 to 8/.test(m.error ?? ''))).toBe(true);
    expect(a.anomaly('an-p')!.def.params.N).toBe(6);
  });
});
