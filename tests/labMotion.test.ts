// The force lab's motion rates: a sighting carries on from where it is in its motion, its weight
// follows its new motion energy, a world picked up again replays every change exactly, and every
// rate at either end of its slider runs clean.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CATALOG_P2 } from '../src/content/catalog';
import type { LabEdit, LabOp, Scenario } from '../src/shared/lab';
import type { ServerMessage } from '../src/shared/protocol';
import { createModel } from '../src/sim/anomalies/create';
import { FAINT_REACH, catalogEntryFor, kindLabel, rateProblem, rateSpecs, turnTime } from '../src/sim/labRates';
import { labTruth } from '../src/sim/labTruth';
import { anomalyMass } from '../src/sim/physics';
import { runLabOp } from '../src/sim/labView';
import { scenarioFromWorld, scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';

const file = (name: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../lab/scenarios/${name}.json`), 'utf8')) as Scenario;
const sandbox = file('sandbox');
const pick = (g: string, faint = false) => sandbox.anomalies.find((x) => x.generator === g && !!x.params.faint === faint)!;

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
    { ...pick('polytope16cell'), id: 'an-p', pos: [0, 0, 0] },
    { ...pick('lorenz96'), id: 'an-l', pos: [500, 0, 0] },
    { ...pick('torusFlow', true), id: 'an-t', pos: [0, 0, 500] },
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
    edit('an-t', { w1: 0.3, faint: 0.2 });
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

  it('every catalogue kind runs ten minutes clean at either end of every slider', () => {
    for (const entry of CATALOG_P2) {
      for (const s of rateSpecs(entry.generator, entry.params)) {
        for (const v of [s.min, s.max]) {
          const model = createModel({ id: 'x', generator: entry.generator, params: { ...entry.params, [s.key]: v }, pos: [0, 0, 0], radius: entry.radius });
          for (let i = 0; i < 6000; i++) model.advance(0.1);
          const where = `${entry.generator} ${s.key}=${v}`;
          expect(model.state().every(Number.isFinite), where).toBe(true);
          expect(Number.isFinite(model.energy()) && model.energy() > 0, where).toBe(true);
          // A turn rate never sweeps more than half a radian in one 0.1 s tick, so every tick's view is fair.
          if (s.unit === 'rad/s') expect(v * 0.1, where).toBeLessThan(0.5);
        }
      }
    }
  });

  it('the reach: the faint direction never reaches 0, rates out of reach or unknown are refused', () => {
    const faint = rateSpecs('torusFlow', { w1: 0.19, w2: 0.31, faint: 0.37 }).find((s) => s.key === 'faint')!;
    expect(faint.min).toBe(FAINT_REACH[0]);
    expect(faint.min).toBeGreaterThan(0);
    expect(faint.natural[0]).toBeCloseTo(0.37, 9);
    expect(rateSpecs('lorenz96', { N: 5, F: 8, timeScale: 0.5 }).map((s) => s.key)).toEqual(['F']);
    expect(catalogEntryFor('lorenz96', { N: 6 })!.entry.params.N).toBe(6);
    expect(rateProblem('polytope16cell', { omega1: 0.23, omega2: 0.29 }, { omega1: 10 })).toMatch(/reaches/);
    expect(rateProblem('lorenz96', { N: 5, F: 8 }, { N: 6 })).toMatch(/not one of/);
    expect(rateProblem('polytope16cell', { omega1: 0.23, omega2: 0.29 }, { omega1: 0.5 })).toBeNull();
    expect(turnTime(0.23)).toBe('27.3 s');
    const l = lab(three);
    l.op({ type: 'edit', edit: { kind: 'motion', id: 'an-t', rates: { faint: 0 } } });
    expect(l.sent.some((m) => m.kind === 'commandResult' && !m.ok && /reaches/.test(m.error ?? ''))).toBe(true);
    expect(l.world.anomaly('an-t')!.model.n).toBe(6);
  });
});

describe('change kind', () => {
  const index = (label: string) => CATALOG_P2.findIndex((e) => kindLabel(e) === label);

  it('a 6-torus turned into a 16-cell keeps its place, speed, name and size; it weighs what a 16-cell that size weighs, in four dimensions', () => {
    const l = lab(three);
    l.op({ type: 'edit', edit: { kind: 'velocity', id: 'an-t', vel: [0.5, 0, 0] } });
    l.run(40);
    const before = l.world.anomaly('an-t')!;
    const kept = { pos: [...before.pos], vel: [...before.vel], name: before.designation, size: before.def.size ?? before.def.radius, radius: before.def.radius };
    l.op({ type: 'edit', edit: { kind: 'kind', id: 'an-t', entry: index('16-cell') } });
    const an = l.world.anomaly('an-t')!;
    expect(an.def.generator).toBe('polytope16cell');
    expect({ pos: an.pos, vel: an.vel, name: an.designation, size: an.def.size ?? an.def.radius, radius: an.def.radius }).toEqual(kept);
    const fresh = createModel({ id: 'x', generator: 'polytope16cell', params: { ...CATALOG_P2[index('16-cell')].params }, pos: [0, 0, 0], radius: 22 });
    expect(an.mass).toBeCloseTo(anomalyMass(fresh.energy(), kept.size, l.world.laws), 9);
    expect(an.model.n).toBe(4);
    expect(an.frame).toHaveLength(4);
    expect(an.embedding[0]).toHaveLength(4);
    expect(l.sent.some((m) => m.kind === 'labForget' && m.anomalyId === 'an-t')).toBe(true);
    expect(labTruth(l.world, 'an-t')).toMatchObject({ dimension: 4 });
  });

  it('a world with a changed kind, picked up again, matches the original; a 16-cell turned into Lorenz-96 (N = 6) runs clean', () => {
    const a = new World(scenarioSector(three));
    a.step();
    const op = (edit: LabEdit) => runLabOp({ type: 'edit', edit }, { world: () => a, setWorld: () => {}, send: () => {}, restart: () => {}, snapshot: () => {} });
    for (let t = 0; t < 30; t++) a.step();
    op({ kind: 'kind', id: 'an-p', entry: index('Lorenz-96 (N = 6)') });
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
    op({ kind: 'kind', id: 'an-p', entry: 99 });
    expect(a.anomaly('an-p')!.def.generator).toBe('lorenz96');
  });
});
