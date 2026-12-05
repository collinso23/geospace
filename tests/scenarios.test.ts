// Every force-lab scenario (lab/scenarios/*.json) runs here as a test: deterministic, finite,
// and each of its stated expectations met. Saving a scenario in the lab adds a test.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Expectation, Scenario } from '../src/shared/lab';
import { cross3, dist3, dot3, len3, scale3, sub3 } from '../src/sim/math/vec';
import { layerFactor } from '../src/sim/physics';
import { lightProblem, scenarioSector, scenarioUniverse } from '../src/sim/scenario';
import type { Universe } from '../src/sim/universe';
import { worldTotals, type Totals } from '../src/sim/totals';
import { World } from '../src/sim/world';
import type { Vec3 } from '../src/shared/protocol';

const DIR = path.resolve(__dirname, '../lab/scenarios');
const scenarios: Scenario[] = fs
  .readdirSync(DIR)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')) as Scenario);

interface Trace {
  pos: Map<string, Vec3[]>;
  vel: Map<string, Vec3[]>;
  life: Map<string, number[]>;
  /** The sightings' momentum and energy on each tick (only for a scenario that checks them). */
  totals: Totals[];
}

function run(s: Scenario): { world: World; start: World; trace: Trace; universe: Universe } {
  // A scenario with a second galaxy runs as the lab runs it, a universe; a lone galaxy as its world.
  const universe = scenarioUniverse(s);
  const world = universe.home;
  const start = new World(scenarioSector(s));
  const trace: Trace = { pos: new Map(), vel: new Map(), life: new Map(), totals: [] };
  const book = (s.expect ?? []).some((e) => e.type === 'conserved');
  const note = () => {
    if (book) trace.totals.push(worldTotals(world));
    // Each body where it is now (in a galaxy's frame, or its gap's): a crossing body's trace jumps frames.
    for (const a of universe.worlds().flatMap((w) => w.anomalies)) {
      if (!trace.pos.has(a.def.id)) trace.pos.set(a.def.id, []), trace.vel.set(a.def.id, []), trace.life.set(a.def.id, []);
      trace.pos.get(a.def.id)!.push([...a.pos] as Vec3);
      trace.vel.get(a.def.id)!.push([...a.vel] as Vec3);
      trace.life.get(a.def.id)!.push(a.life);
    }
    for (const u of universe.worlds().flatMap((w) => w.units)) {
      if (!trace.pos.has(u.id)) trace.pos.set(u.id, []), trace.vel.set(u.id, []);
      trace.pos.get(u.id)!.push([...u.pos] as Vec3);
      trace.vel.get(u.id)!.push([...u.vel] as Vec3);
    }
  };
  note();
  for (let t = 0; t < (s.ticks ?? 300); t++) {
    if (s.second) universe.step();
    else world.step();
    note();
  }
  // The scenario's own orders were given, and accepted.
  expect(universe.player.commandLog.length).toBe((s.commands ?? []).filter((c) => c.tick < (s.ticks ?? 300)).length);
  return { world, start, trace, universe };
}

const G = (w: World) => w.laws.G;
const mass = (w: World, id: string) => w.anomaly(id)!.mass;

function check(e: Expectation, s: Scenario, r: ReturnType<typeof run>): void {
  const { world, start, trace } = r;
  switch (e.type) {
    case 'kepler': {
      // Kepler's third law for two bodies, with the orbit's size from its energy (vis-viva).
      const p = trace.pos, v = trace.vel;
      const M = G(world) * (mass(start, e.body) + mass(start, e.around));
      const r0 = sub3(p.get(e.body)![0], p.get(e.around)![0]);
      const v0 = sub3(v.get(e.body)![0], v.get(e.around)![0]);
      const a = 1 / (2 / len3(r0) - dot3(v0, v0) / M);
      const expected = 2 * Math.PI * Math.sqrt((a * a * a) / M);
      // The time to sweep a full turn about the other body.
      let swept = 0;
      let seconds = 0;
      const rel = p.get(e.body)!.map((x, i) => sub3(x, p.get(e.around)![i]));
      const n = cross3(rel[0], v0);
      for (let i = 1; i < rel.length && swept < 2 * Math.PI; i++) {
        const c = cross3(rel[i - 1], rel[i]);
        swept += Math.sign(dot3(c, n)) * Math.atan2(len3(c), dot3(rel[i - 1], rel[i]));
        seconds = i * 0.1;
      }
      expect(swept, 'the run is long enough for a full orbit').toBeGreaterThanOrEqual(2 * Math.PI);
      expect(Math.abs(seconds - expected) / expected).toBeLessThan(e.within);
      return;
    }
    case 'reading': {
      const slot = world.anomaly(e.anomaly)!.evidence[e.slot];
      expect(slot, `a ${e.slot} reading of ${e.anomaly}`).toBeDefined();
      expect(slot!.grade).toBe(e.grade);
      if (e.reason) expect(slot!.reasons.some((x) => x.includes(e.reason!))).toBe(true);
      if (e.noReason) expect(slot!.reasons.some((x) => x.includes(e.noReason!))).toBe(false);
      return;
    }
    case 'separation': {
      const p = trace.pos;
      const d0 = dist3(p.get(e.a)![0], p.get(e.b)![0]);
      const d1 = dist3(p.get(e.a)!.at(-1)!, p.get(e.b)!.at(-1)!);
      if (e.change === 'grows') expect(d1).toBeGreaterThan(d0 + e.by);
      else expect(d1).toBeLessThan(d0 - e.by);
      return;
    }
    case 'clockRate': {
      // Beside one heavy mass, at rest: √(1 − 2GM/(rc²)). The clock drains its own seconds. A mass
      // in the other layer counts by `cross` (−1 unless set): a hill, not a well, and a fast clock.
      const l = trace.life.get(e.anomaly)!;
      const measured = (l[0] - l[1]) / 0.1;
      const rr = dist3(start.anomaly(e.anomaly)!.pos, start.anomaly(e.around)!.pos);
      const c = s.laws.c!;
      const counts = (id: string) => layerFactor(start.anomaly(e.anomaly)!.def.layer, start.anomaly(id)!.def.layer, start.laws);
      const others = start.anomalies.filter((a) => a.def.id !== e.anomaly && a.def.id !== e.around);
      const phiOthers = others.reduce((sum, a) => sum + (counts(a.def.id) * G(start) * a.mass) / dist3(a.pos, start.anomaly(e.anomaly)!.pos), 0);
      const expected = Math.sqrt(1 - (2 * ((counts(e.around) * G(start) * mass(start, e.around)) / rr + phiOthers)) / (c * c));
      expect(Math.abs(measured - expected)).toBeLessThan(e.within);
      return;
    }
    case 'nodePrecession': {
      // The orbit's plane (its angular momentum h) turns about the spin J at 2GJ/(c²a³).
      const p = trace.pos, v = trace.vel;
      const J = world.anomaly(e.around)!.spin!;
      const jHat = scale3(J, 1 / len3(J));
      const h = (i: number) => cross3(sub3(p.get(e.body)![i], p.get(e.around)![i]), sub3(v.get(e.body)![i], v.get(e.around)![i]));
      // Angle of h's part across J, in a fixed frame across J.
      const ex = (() => {
        const t: Vec3 = Math.abs(jHat[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
        const x = sub3(t, scale3(jHat, dot3(t, jHat)));
        return scale3(x, 1 / len3(x));
      })();
      const ey = cross3(jHat, ex);
      const angle = (i: number) => Math.atan2(dot3(h(i), ey), dot3(h(i), ex));
      const n = p.get(e.body)!.length - 1;
      let turned = 0;
      for (let i = 1; i <= n; i++) {
        let d = angle(i) - angle(i - 1);
        if (d > Math.PI) d -= 2 * Math.PI;
        if (d < -Math.PI) d += 2 * Math.PI;
        turned += d;
      }
      const rate = turned / (n * 0.1);
      const a = len3(sub3(p.get(e.body)![0], p.get(e.around)![0]));
      const c = s.laws.c!;
      const expected = (2 * G(world) * len3(J)) / (c * c * a * a * a);
      // Same sense as the spin, and the textbook size.
      expect(rate).toBeGreaterThan(0);
      expect(Math.abs(rate - expected) / expected).toBeLessThan(e.within);
      return;
    }
    case 'turns': {
      const v = trace.vel.get(e.body)!;
      const a = v[0], b = v.at(-1)!;
      const deg = (Math.acos(Math.max(-1, Math.min(1, dot3(a, b) / (len3(a) * len3(b))))) * 180) / Math.PI;
      expect(deg).toBeGreaterThanOrEqual(e.atLeast);
      return;
    }
    case 'endsIn': {
      const u = r.universe;
      const at = u.worlds().find((w) => w.unit(e.body) || (w.anomaly(e.body) && !w.anomaly(e.body)!.faded));
      const want = e.galaxy === 'first' ? u.galaxies[0].world : e.galaxy === 'second' ? u.galaxies[1]?.world : u.galaxies[0].gap;
      expect(at?.sector.id, `${e.body} ends in the ${e.galaxy} galaxy`).toBe(want?.sector.id);
      return;
    }
    case 'endsNear': {
      expect(dist3(trace.pos.get(e.body)!.at(-1)!, e.at), `${e.body} ends near [${e.at}]`).toBeLessThanOrEqual(e.within);
      return;
    }
    case 'near': {
      expect(dist3(trace.pos.get(e.a)!.at(-1)!, trace.pos.get(e.b)!.at(-1)!)).toBeLessThanOrEqual(e.within);
      return;
    }
    case 'stays': {
      const p = trace.pos.get(e.body)!;
      expect(dist3(p[0], p.at(-1)!)).toBeLessThanOrEqual(e.within);
      return;
    }
    case 'weighs': {
      const a = world.anomaly(e.anomaly)!;
      expect(a.evidence.mass, `a weighing of ${e.anomaly}`).toBeDefined();
      expect(Math.abs(a.evidence.mass!.value - a.mass) / a.mass).toBeLessThan(e.within);
      return;
    }
    case 'slows': {
      expect(len3(trace.vel.get(e.anomaly)!.at(-1)!)).toBeLessThan(e.below);
      return;
    }
    case 'staysSlow': {
      // One velocity per tick, the first before any step.
      const later = trace.vel.get(e.anomaly)!.slice(Math.round(e.after * 10));
      expect(later.length, 'the run lasts past `after`').toBeGreaterThan(0);
      expect(Math.max(...later.map(len3))).toBeLessThan(e.below);
      return;
    }
    case 'holds': {
      const o = world.unit(e.unit)!.order;
      expect(o?.type === 'stabilize' && o.phase, `${e.unit} still holding at the end (charge ${world.unit(e.unit)!.charge?.toFixed(2)})`).toBe('holding');
      return;
    }
    case 'staysOnLine': {
      const p = trace.pos.get(e.body)!;
      const sideways = Math.max(...p.map((x) => Math.hypot(x[0] - p[0][0], x[2] - p[0][2])));
      expect(sideways, `${e.body} strays sideways`).toBeLessThanOrEqual(e.within);
      return;
    }
    case 'under': {
      const c = s.laws.c!;
      const fastest = Math.max(...trace.vel.get(e.body)!.map(len3));
      expect(fastest / c, `${e.body} at its fastest, as a share of light speed`).toBeLessThan(e.share);
      if (e.reaches !== undefined) expect(fastest / c).toBeGreaterThanOrEqual(e.reaches);
      return;
    }
    case 'heated': {
      const a = world.anomaly(e.anomaly)!, b = start.anomaly(e.anomaly)!;
      expect(a.pace / b.pace, `${e.anomaly}'s motion sped up`).toBeGreaterThanOrEqual(e.atLeast);
      if (e.weighsUnder !== undefined) expect(a.mass / b.mass, `${e.anomaly}'s weight`).toBeLessThan(e.weighsUnder);
      return;
    }
    case 'leaves': {
      expect(world.anomaly(e.body)!.left, `${e.body} leaves the galaxy`).toBe(true);
      const tick = world.log.find((l) => l.type === 'left' && (l.data as { anomaly: string }).anomaly === e.body)!.tick;
      if (e.by !== undefined) expect(tick / 10, `${e.body} leaves by ${e.by} s`).toBeLessThanOrEqual(e.by);
      return;
    }
    case 'returns': {
      const p = trace.pos.get(e.body)!;
      const later = p.slice(Math.round(e.after * 10));
      expect(later.length, 'the run lasts past `after`').toBeGreaterThan(0);
      expect(Math.min(...later.map((x) => dist3(x, p[0]))), `${e.body} comes back`).toBeLessThanOrEqual(e.within);
      return;
    }
    case 'orbitPlane': {
      const p = trace.pos, v = trace.vel;
      const n = scale3(e.normal, 1 / len3(e.normal));
      let worst = 0;
      for (let i = 0; i < p.get(e.body)!.length; i++) {
        const h = cross3(sub3(p.get(e.body)![i], p.get(e.around)![i]), sub3(v.get(e.body)![i], v.get(e.around)![i]));
        const deg = (Math.acos(Math.min(1, Math.abs(dot3(h, n)) / len3(h))) * 180) / Math.PI;
        worst = Math.max(worst, deg);
      }
      expect(worst, 'the orbit keeps its plane').toBeLessThanOrEqual(e.within);
      return;
    }
    case 'conserved': {
      // Judged against how much there is to keep: a matched pair of opposite weights totals nothing.
      const t = trace.totals;
      const energyScale = Math.max(...t.map((x) => x.energyScale));
      const drift = Math.max(...t.map((x) => Math.abs(x.energy - t[0].energy)));
      expect(drift, `the energy drifts by ${drift}, of ${energyScale} to keep`).toBeLessThanOrEqual(e.within * energyScale);
      if (e.energyOnly) return;
      const momentumScale = Math.max(...t.map((x) => x.momentumScale));
      const gained = Math.max(...t.map((x) => len3(sub3(x.momentum, t[0].momentum))));
      expect(gained, `the momentum drifts by ${gained}, of ${momentumScale} to keep`).toBeLessThanOrEqual(e.within * momentumScale);
      return;
    }
    case 'gap': {
      const a = trace.pos.get(e.a)!, b = trace.pos.get(e.b)!;
      const d0 = dist3(a[0], b[0]);
      const worst = Math.max(...a.map((x, i) => Math.abs(dist3(x, b[i]) - d0)));
      expect(worst / d0, `the gap between ${e.a} and ${e.b} moves`).toBeLessThanOrEqual(e.within);
      return;
    }
  }
}

describe('force lab scenarios', () => {
  it('there are scenarios', () => expect(scenarios.length).toBeGreaterThan(0));
  for (const s of scenarios) {
    describe(s.name, () => {
      const r = run(s);
      it('is deterministic and finite', () => {
        const again = run(s);
        for (const [w, i] of r.universe.worlds().map((x, k) => [x, k] as const)) {
          for (const a of w.anomalies) {
            expect(a.pos.every(Number.isFinite)).toBe(true);
            expect(again.universe.worlds()[i].anomaly(a.def.id)!.pos).toEqual(a.pos);
          }
          for (const u of w.units) expect(u.pos.every(Number.isFinite)).toBe(true);
        }
      });
      for (const [i, e] of (s.expect ?? []).entries()) it(`expectation ${i + 1}: ${e.type}`, () => check(e, s, r));
    });
  }
});

describe('light speed in the scenarios', () => {
  it('every scenario starts its bodies below its own light speed', () => {
    for (const s of scenarios) expect(lightProblem(s), s.name).toBeNull();
  });
});

describe('with no light speed', () => {
  it('clocks and work run exactly as Newton', () => {
    const s = scenarios.find((x) => x.name === 'probe-holds')!;
    const w = new World(scenarioSector(s));
    expect(w.properRate([0, 0, 0], [10, 0, 0], [])).toBe(1);
  });
});
