// Two layers (build order step 9a): Realspace and Nullspace, the same space twice. Within a layer
// everything pulls; between the layers everything pushes, just as hard and equally both ways
// (Laws.cross sets how hard, in the lab). Nullspace is hidden: ships never find a sighting there,
// and no order reaches one. Nothing here changes a world that has only one layer.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LAWS_01, START_FLEET } from '../src/content/sector01';
import type { Scenario } from '../src/shared/lab';
import type { Command, ServerMessage, Vec3 } from '../src/shared/protocol';
import type { AnomalyDef } from '../src/sim/anomalies/spec';
import { add3, dot3, len3, scale3, sub3 } from '../src/sim/math/vec';
import { accelAt, clockRate, internalEnergy, kineticEnergy, pairLevel, potentialAt, properVelocity, stepFree, tidalPass, type Body, type Laws, type TidalBody } from '../src/sim/physics';
import { scenarioFromWorld, scenarioSector } from '../src/sim/scenario';
import { buildSnapshot } from '../src/sim/visibility';
import { World, type SectorDef } from '../src/sim/world';

const file = (name: string) => JSON.parse(fs.readFileSync(path.resolve(__dirname, `../lab/scenarios/${name}.json`), 'utf8')) as Scenario;
const NEWTON: Laws = { G: 1, massScale: 1, c: Infinity };
const body = (id: string, pos: Vec3, mass: number, layer?: 'null', radius = 10): Body => ({ id, pos, vel: [0, 0, 0], mass, radius, ...(layer ? { layer } : {}) });
const run = (w: World, ticks: number) => {
  for (let i = 0; i < ticks; i++) w.step();
};

describe('the pull between two layers', () => {
  const m = body('m', [0, 0, 0], 5000);

  it('within a layer attracts; across the layers it pushes, just as hard', () => {
    const same = accelAt([100, 0, 0], [m], NEWTON);
    const across = accelAt([100, 0, 0], [m], NEWTON, { layer: 'null' });
    expect(same[0]).toBeCloseTo(-0.5, 12);
    expect(across[0]).toBe(-same[0]);
    // Two bodies in Nullspace attract each other exactly as two in Realspace do.
    const bothNull = accelAt([100, 0, 0], [{ ...m, layer: 'null' }], NEWTON, { layer: 'null' });
    expect(bothNull[0]).toBe(same[0]);
    // The well is a hill across the layers.
    expect(potentialAt([100, 0, 0], [m], NEWTON)).toBeCloseTo(50, 12);
    expect(potentialAt([100, 0, 0], [m], NEWTON, { layer: 'null' })).toBeCloseTo(-50, 12);
  });

  it('the push strength: 0 is nothing at all, +1 a pull as within a layer, between them a share', () => {
    const at = (cross: number) => accelAt([100, 0, 0], [m], { ...NEWTON, cross }, { layer: 'null' })[0];
    expect(at(0)).toBe(0);
    expect(at(1)).toBe(accelAt([100, 0, 0], [m], NEWTON)[0]);
    expect(at(-1)).toBe(accelAt([100, 0, 0], [m], NEWTON, { layer: 'null' })[0]);
    expect(at(-0.5)).toBeCloseTo(0.25, 12);
    // A world with one layer never feels it.
    for (const cross of [-1, 0, 0.3, 1]) expect(accelAt([100, 0, 0], [m], { ...NEWTON, cross })[0]).toBe(accelAt([100, 0, 0], [m], NEWTON)[0]);
  });

  it('equal and opposite: one layer is pushed back exactly as hard as it pushes, apart or overlapping', () => {
    const a = body('a', [0, 0, 0], 5000, undefined, 30);
    for (const pos of [[70, 10, -5], [20, 3, 1]] as Vec3[]) {
      const b = body('b', pos, 800, 'null', 12);
      const onA = scale3(accelAt(a.pos, [b], NEWTON, { radius: a.radius, layer: a.layer }), a.mass);
      const onB = scale3(accelAt(b.pos, [a], NEWTON, { radius: b.radius, layer: b.layer }), b.mass);
      expect(len3(add3(onA, onB)) / len3(onA)).toBeLessThan(1e-12);
      // A push: each is driven away from the other.
      expect(dot3(onA, sub3(a.pos, b.pos))).toBeGreaterThan(0);
      expect(dot3(onB, sub3(b.pos, a.pos))).toBeGreaterThan(0);
    }
  });

  it('a clock beside a body in the other layer runs fast, by the same formula with its sign turned', () => {
    const laws: Laws = { G: 1, massScale: 1, c: 60 };
    const fast = clockRate([80, 0, 0], [0, 0, 0], [m], laws, { layer: 'null' });
    const slow = clockRate([80, 0, 0], [0, 0, 0], [m], laws);
    expect(fast).toBeCloseTo(Math.sqrt(1 + (2 * 5000) / (80 * 3600)), 12);
    expect(slow).toBeCloseTo(Math.sqrt(1 - (2 * 5000) / (80 * 3600)), 12);
    expect(fast).toBeGreaterThan(1);
  });
});

describe('moving under the push', () => {
  const pair = (layer?: 'null') => [body('a', [-60, 0, 0], 13000, undefined, 34), body('b', [60, 0, 0], 13000, layer, 34)];
  const stepped = (bodies: Body[], laws: Laws, ticks = 200) => {
    for (let t = 0; t < ticks; t++) stepFree(bodies, [], laws, 0.1);
    return bodies;
  };

  it('one body in each layer, at rest, move apart, and their momentum stays at nothing', () => {
    const [a, b] = stepped(pair('null'), NEWTON);
    expect(b.pos[0] - a.pos[0]).toBeGreaterThan(300);
    expect(a.vel[0]).toBeLessThan(-5);
    expect(len3(add3(scale3(a.vel, a.mass), scale3(b.vel, b.mass)))).toBeLessThan(1e-9);
  });

  it('push strength 0: they stay where they are; +1: they fall together exactly as two bodies in one layer', () => {
    const [a, b] = stepped(pair('null'), { ...NEWTON, cross: 0 });
    expect(a.pos).toEqual([-60, 0, 0]);
    expect(b.pos).toEqual([60, 0, 0]);
    const drawn = stepped(pair('null'), { ...NEWTON, cross: 1 }, 60);
    const one = stepped(pair(), NEWTON, 60);
    expect(drawn.map((x) => [x.pos, x.vel])).toEqual(one.map((x) => [x.pos, x.vel]));
    expect(drawn[1].pos[0] - drawn[0].pos[0]).toBeLessThan(120);
  });

  it('a close pass across the layers steps as fine as one within a layer, and not at all with the push at 0', () => {
    const a = body('a', [0, 0, 0], 13000, undefined, 34), b = body('b', [40, 0, 0], 50, 'null', 20);
    const within = pairLevel(a, { ...b, layer: undefined }, NEWTON, 0.1);
    expect(within).toBeGreaterThan(0);
    expect(pairLevel(a, b, NEWTON, 0.1)).toBe(within);
    expect(pairLevel(a, b, { ...NEWTON, cross: 0 }, 0.1)).toBe(0);
  });

  it('the layer is only relative: a world all in Nullspace, or with another push strength, steps bit for bit as it did', () => {
    const s = file('tidal-pass');
    const state = (w: World) => w.anomalies.map((a) => [a.pos, a.vel, a.mass, a.pace, a.steps]);
    const plain = new World(scenarioSector(s));
    const moved = new World(scenarioSector({ ...s, laws: { ...s.laws, cross: 0.3 }, anomalies: s.anomalies.map((a) => ({ ...a, layer: 'null' as const })) }));
    const other = new World(scenarioSector({ ...s, laws: { ...s.laws, cross: 0 } }));
    run(plain, 400);
    run(moved, 400);
    run(other, 400);
    expect(plain.anomaly('an-l')!.pace).toBeGreaterThan(1.4); // the pass, its fine steps and its tide all happened
    expect(state(moved)).toEqual(state(plain));
    expect(state(other)).toEqual(state(plain));
  });
});

describe('tides across the layers', () => {
  const tb = (id: string, pos: Vec3, vel: Vec3, mass: number, radius: number, energy: number, layer?: 'null'): TidalBody => ({ id, pos, vel, mass, radius, size: radius, energy, pace: 1, rest: mass, ...(layer ? { layer } : {}) });
  const heavy = tb('h', [0, 0, 0], [0, 0, 0], 13000, 34, 2.2);
  const light = tb('l', [-5, 0, 18], [50, 0, 0], 28, 20, 0.023, 'null');
  /** Everything the book counts for a pair: their motion, the pull (here a push) between them, and their own motion's energy. */
  const book = (a: TidalBody, b: TidalBody, laws: Laws) =>
    kineticEnergy(a.mass, a.vel, laws.c) + kineticEnergy(b.mass, b.vel, laws.c) - a.mass * potentialAt(a.pos, [b], laws, { radius: a.radius, layer: a.layer }) + internalEnergy(a) + internalEnergy(b);

  it('a fast pass heats both, and the book stays closed: motion, the push and both heats add up as before', () => {
    // Under light speed, where heat has weight, so the push between them changes with it too.
    const laws: Laws = { G: 1, massScale: 1, c: 100 };
    const out = tidalPass(light, heavy, [], laws, 18)!;
    expect(out).not.toBeNull();
    expect(out.a.heat).toBeGreaterThan(100);
    expect(out.b.heat).toBeGreaterThan(0);
    expect(out.a.mass).toBeGreaterThan(light.mass);
    const after = book({ ...light, vel: out.a.vel, mass: out.a.mass, pace: out.a.pace }, { ...heavy, vel: out.b.vel, mass: out.b.mass, pace: out.b.pace }, laws);
    expect(Math.abs(after - book(light, heavy, laws)) / kineticEnergy(light.mass, light.vel, 100)).toBeLessThan(1e-9);
    const p = (a: { vel: Vec3; mass: number }, b: { vel: Vec3; mass: number }) => add3(scale3(properVelocity(a.vel, 100), a.mass), scale3(properVelocity(b.vel, 100), b.mass));
    expect(len3(sub3(p(out.a, out.b), p(light, heavy))) / len3(p(light, heavy))).toBeLessThan(1e-12);
    // Between the layers the pull's energy is above zero: a hill.
    expect(-light.mass * potentialAt(light.pos, [heavy], laws, { radius: light.radius, layer: light.layer })).toBeGreaterThan(0);
  });

  it('with the push at 0 there is no tide; at +1 it is the tide of one layer', () => {
    expect(tidalPass(light, heavy, [], { ...NEWTON, cross: 0 }, 18)).toBeNull();
    expect(tidalPass(light, heavy, [], { ...NEWTON, cross: 1 }, 18)).toEqual(tidalPass({ ...light, layer: undefined }, heavy, [], NEWTON, 18));
  });

  it('nothing swings to and fro under a push: a slow pass deep inside the larger body is heated, where within a layer it is not', () => {
    const small = tb('s', [-1, 0, 2], [1, 0, 0], 28, 5, 0.023);
    expect(tidalPass(small, heavy, [], NEWTON, 2)).toBeNull();
    expect(tidalPass({ ...small, layer: 'null' }, heavy, [], NEWTON, 2)).not.toBeNull();
  });
});

// ---------------------------------------------------------------- hidden in a game world

const ring = { generator: 'ringFlow' as const, params: { N: 5, F: 8.5 }, radius: 34 };
const tess = { generator: 'mirrorShape' as const, params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 }, radius: 24 };
const hidden: AnomalyDef = { id: 'an-hid', ...ring, pos: [0, 0, 150], layer: 'null' };
const seen: AnomalyDef = { id: 'an-vis', ...tess, pos: [300, 0, 0] };
/**
 * A game world, not a lab one: nothing is revealed, and ships must find what they find. The fleet
 * without its Mothership, which waits where the hidden body is put and would pull against its push.
 */
const game = (anomalies: AnomalyDef[], laws: Laws = LAWS_01): SectorDef => ({ id: 'layers-test', name: 'Layers test', seed: 'layers-test', radius: 1400, units: START_FLEET.filter((u) => u.kind !== 'mothership'), anomalies, landmarks: [], laws });

/** Every order that names a sighting. */
const orders = (id: string, entryId: string): Command[] => [
  { type: 'scan', unitId: 'wf-1', anomalyId: id },
  { type: 'scan', unitId: 'wf-1', anomalyId: id, depth: 'deep' },
  { type: 'probe', unitId: 'fp-1', anomalyId: id },
  { type: 'weigh', unitId: 'gm-1', anomalyId: id },
  { type: 'projectionScan', unitIds: ['ps-1', 'ps-2'], anomalyId: id },
  { type: 'stabilize', unitId: 'anc-1', anomalyId: id },
  { type: 'stabilize', unitId: 'anc-1', anomalyId: id, time: false, place: false },
  { type: 'link', anomalyId: id, entryId },
  { type: 'unlink', anomalyId: id },
];

describe('a Nullspace sighting in a game world', () => {
  /** Run a world, keeping everything a player or an agent is ever sent. */
  function played(w: World, ticks: number, script: { tick: number; command: Command }[] = []) {
    const sent: ServerMessage[] = [];
    const views: string[] = [];
    for (let t = 0; t < ticks; t++) {
      for (const s of script) if (s.tick === t) expect(w.submit(s.command).ok, `${s.command.type} at ${t}`).toBe(true);
      w.step();
      sent.push(...w.drainOutbox());
      views.push(JSON.stringify(buildSnapshot(w, 1)));
    }
    return { sent, views };
  }

  it('is never found and gives no faint signal, though a ship sits beside it; the same sighting in Realspace is found at once', () => {
    const w = new World(game([hidden, seen]));
    const { sent, views } = played(w, 300);
    expect(w.anomaly('an-hid')).toMatchObject({ detected: false, signalled: false, designation: '' });
    expect(w.anomaly('an-vis')!.detected).toBe(true);
    expect(JSON.stringify(sent)).not.toContain('an-hid');
    for (const v of views) {
      expect(v).not.toContain('an-hid');
      expect(JSON.parse(v).signals).toEqual([]);
    }
    expect(w.events.some((e) => e.type === 'signal_detected')).toBe(false);
    const plain = new World(game([{ ...hidden, layer: undefined }, seen]));
    plain.step();
    expect(plain.anomaly('an-hid')!.detected).toBe(true);
  });

  it('tells of itself only by its push: the ships beside it strain to hold their place', () => {
    const w = new World(game([hidden]));
    run(w, 20);
    const wf = w.unit('wf-1')!;
    expect(wf.strain).toBeGreaterThan(0.05);
    // The push on it points away from the hidden body, which is at +z.
    const pull = accelAt(wf.pos, w.sightingBodies(), w.laws, { radius: 7 });
    expect(pull[2]).toBeLessThan(0);
  });

  it('with the push at 0, nothing a player is sent differs from a world without it', () => {
    const quiet = { ...LAWS_01, cross: 0 };
    const script: { tick: number; command: Command }[] = [
      { tick: 5, command: { type: 'scan', unitId: 'wf-1', anomalyId: 'an-vis' } },
      { tick: 5, command: { type: 'move', unitIds: ['ps-1', 'fp-1'], target: [0, 0, 150] } },
      { tick: 200, command: { type: 'weigh', unitId: 'gm-1', anomalyId: 'an-vis' } },
    ];
    const withIt = played(new World(game([hidden, seen], quiet)), 900, script);
    const without = played(new World(game([seen], quiet)), 900, script);
    expect(withIt.views).toEqual(without.views);
    expect(withIt.sent).toEqual(without.sent);
    expect(withIt.sent.some((m) => m.kind === 'observation')).toBe(true);
  });

  it('refuses every order on it word for word as it refuses an id that does not exist', () => {
    // As the game has it, never found; and even were one somehow found (here: a world told to find
    // everything, which only a lab world is), a game world says no more.
    for (const sector of [game([hidden, seen]), { ...game([hidden, seen]), revealAll: true }]) {
      const w = new World(sector);
      run(w, 5);
      expect(w.anomaly('an-hid')!.detected).toBe(!!sector.revealAll);
      const entry = w.logbook.entryOf('an-vis')!.id;
      const real = orders('an-hid', entry), made = orders('an-nowhere', entry);
      real.forEach((cmd, i) => {
        const a = w.submit(cmd), b = w.submit(made[i]);
        expect(a.ok, cmd.type).toBe(false);
        expect(b.ok, cmd.type).toBe(false);
        if (a.ok || b.ok) return;
        expect(a.error).toBe('no resolved anomaly an-hid');
        expect(a.error.replaceAll('an-hid', '?')).toBe(b.error.replaceAll('an-nowhere', '?'));
      });
      expect(w.commandLog).toEqual([]);
    }
  });
});

describe('a Nullspace sighting in a lab world', () => {
  const lab = () => {
    const w = new World(scenarioSector({ name: 'layers-lab', laws: { G: 1, massScale: 0.15, c: 100 }, anomalies: [{ ...hidden }, { ...seen }], units: START_FLEET.map((u) => ({ id: u.id, kind: u.kind, pos: u.pos })) }));
    w.step();
    return w;
  };

  it('is shown, as the lab shows every hidden truth, and every order on it is refused with its reason', () => {
    const w = lab();
    expect(w.anomaly('an-hid')!.detected).toBe(true);
    const name = w.anomaly('an-hid')!.designation;
    for (const cmd of orders('an-hid', w.logbook.entryOf('an-vis')!.id)) {
      const r = w.submit(cmd);
      expect(r.ok, cmd.type).toBe(false);
      if (!r.ok) expect(r.error).toBe(`${name} is in Nullspace: nothing of ours reaches it`);
    }
    // The Realspace sighting beside it takes orders as ever.
    expect(w.submit({ type: 'scan', unitId: 'wf-1', anomalyId: 'an-vis' }).ok).toBe(true);
  });

  it('picked up again (Undo, Save as), it keeps its layer and the push strength, and carries on exactly', () => {
    const s = file('layers-push');
    const w = new World(scenarioSector({ ...s, laws: { ...s.laws, cross: -0.5 } }));
    run(w, 50);
    const saved = scenarioFromWorld(w);
    expect(saved.laws.cross).toBe(-0.5);
    expect(saved.anomalies.map((a) => a.layer)).toEqual([undefined, 'null']);
    const again = new World(scenarioSector(JSON.parse(JSON.stringify(saved)) as Scenario));
    run(w, 100);
    run(again, 100);
    expect(again.anomalies.map((a) => [a.pos, a.vel])).toEqual(w.anomalies.map((a) => [a.pos, a.vel]));
    // A world with one layer saves no push strength and no layers: its files are as they were.
    const plain = scenarioFromWorld(new World(scenarioSector(file('tidal-pass'))));
    expect('cross' in plain.laws).toBe(false);
    expect(plain.anomalies.some((a) => 'layer' in a || 'negative' in a)).toBe(false);
  });
});
