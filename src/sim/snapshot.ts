import { TorusFlow, PeriodicOrbit } from './anomalies/flows';
import { Lorenz96, lorenz96Deriv } from './anomalies/lorenz96';
import { Polytope24, RegularPolytope, RigidShape } from './anomalies/polytope24';
import { CoupledRhythms, rhythmsDeriv } from './anomalies/rhythms';
import { SettlingPoints } from './anomalies/settle';
import { ShrinkingMaps } from './anomalies/shrinkingMaps';
import { TriadFlow, triadDeriv } from './anomalies/triad';
import { SightingSource } from './lifecycle';
import { Logbook } from './logbook';
import { PlayerRecord } from './record';
import { Rng } from './rng';
import { Universe } from './universe';
import { World } from './world';

/**
 * Saves as snapshots (build order step 10c, Part 6): the universe whole at one tick, written out as
 * text and read back exactly, so a long game loads at once instead of replaying every order from the
 * start. Generic, so nothing new in the sim is ever left out of a save: it walks every object the
 * universe reaches, naming each class it knows (an object of a class it doesn't know is an error,
 * never half saved), keeping numbers exactly (NaN, ±Infinity and −0 too), keys that hold nothing,
 * Maps, Sets and typed arrays, and an object reached twice as one object. The few functions the sim
 * keeps are made again on reading: the universe's wiring (Universe.wire) and three flows' equations.
 *
 * Server side only: a snapshot holds every hidden fact, so it never crosses the protocol (pillar 5).
 */

/** Every class a universe holds, by the name a snapshot gives it. */
const CLASSES: Record<string, { prototype: object }> = {
  Universe, World, PlayerRecord, Logbook, Rng, SightingSource,
  TorusFlow, PeriodicOrbit, Lorenz96, RigidShape, RegularPolytope, Polytope24, CoupledRhythms, SettlingPoints, ShrinkingMaps, TriadFlow,
};
const NAMES = new Map<object, string>(Object.entries(CLASSES).map(([name, c]) => [c.prototype, name]));

/** The functions a universe holds, by class and field: made again on reading, never written. */
const REMADE: Record<string, readonly string[]> = { PlayerRecord: ['find', 'fleet'], World: ['rimAhead', 'rimIn'], Lorenz96: ['f'], CoupledRhythms: ['f'], TriadFlow: ['f'] };

/** Each class's own repairs once read (after every object is back). */
const REPAIR: Record<string, (o: Record<string, unknown>) => void> = {
  Lorenz96: (o) => (o.f = lorenz96Deriv(o.F as number)),
  CoupledRhythms: (o) => (o.f = rhythmsDeriv(o.rates as number[], o.K as number)),
  TriadFlow: (o) => (o.f = triadDeriv(o.rule as Parameters<typeof triadDeriv>[0])),
};

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

const TYPED: [string, new (xs: number[]) => ArrayLike<number>][] = [
  ['$f64', Float64Array as unknown as new (xs: number[]) => ArrayLike<number>],
  ['$f32', Float32Array as unknown as new (xs: number[]) => ArrayLike<number>],
  ['$i32', Int32Array as unknown as new (xs: number[]) => ArrayLike<number>],
  ['$u8', Uint8Array as unknown as new (xs: number[]) => ArrayLike<number>],
];

function num(x: number): Json {
  if (Number.isNaN(x)) return { $n: 'NaN' };
  if (x === Infinity) return { $n: 'Inf' };
  if (x === -Infinity) return { $n: '-Inf' };
  if (x === 0 && 1 / x < 0) return { $n: '-0' };
  return x;
}

function unnum(j: { $n: string }): number {
  return j.$n === 'NaN' ? NaN : j.$n === 'Inf' ? Infinity : j.$n === '-Inf' ? -Infinity : -0;
}

/** The universe whole, as text. */
export function freezeUniverse(u: Universe): string {
  // First pass: which objects are reached more than once (they are written once, then referred to).
  const count = new Map<object, number>();
  const visit = (v: unknown): void => {
    if (v === null || typeof v !== 'object') return;
    const n = count.get(v) ?? 0;
    count.set(v, n + 1);
    if (n > 0 || v instanceof WeakMap || ArrayBuffer.isView(v)) return;
    if (v instanceof Map) for (const [k, x] of v) visit(k), visit(x);
    else if (v instanceof Set) for (const x of v) visit(x);
    else if (Array.isArray(v)) v.forEach(visit);
    else for (const k of Object.keys(v)) visit((v as Record<string, unknown>)[k]);
  };
  visit(u);
  const ids = new Map<object, number>();
  const write = (v: unknown, where: string, cls?: string, key?: string): Json => {
    if (v === undefined) return { $u: 0 };
    if (v === null || typeof v === 'boolean' || typeof v === 'string') return v;
    if (typeof v === 'number') return num(v);
    if (typeof v === 'function') {
      if (cls && key && REMADE[cls]?.includes(key)) return { $f: 0 };
      throw new Error(`snapshot: a function at ${where} can't be saved`);
    }
    if (typeof v !== 'object') throw new Error(`snapshot: a ${typeof v} at ${where} can't be saved`);
    const seen = ids.get(v);
    if (seen !== undefined) return { $r: seen };
    const shared = (count.get(v) ?? 0) > 1;
    const tag: Record<string, Json> = {};
    if (shared) {
      const id = ids.size;
      ids.set(v, id);
      tag.$i = id;
    }
    if (v instanceof WeakMap) return { ...tag, $weak: 0 };
    if (ArrayBuffer.isView(v)) {
      const t = TYPED.find(([, C]) => v instanceof C);
      if (!t) throw new Error(`snapshot: a typed array at ${where} can't be saved`);
      return { ...tag, [t[0]]: Array.from(v as unknown as ArrayLike<number>, num) };
    }
    if (v instanceof Map) return { ...tag, $map: [...v].map(([k, x], i) => [write(k, `${where}<key ${i}>`), write(x, `${where}<${i}>`)]) };
    if (v instanceof Set) return { ...tag, $set: [...v].map((x, i) => write(x, `${where}{${i}}`)) };
    if (Array.isArray(v)) {
      const items = v.map((x, i) => write(x, `${where}[${i}]`));
      return shared ? { ...tag, $a: items } : items;
    }
    const proto = Object.getPrototypeOf(v);
    const name = proto === Object.prototype || proto === null ? undefined : NAMES.get(proto);
    if (proto !== Object.prototype && proto !== null && !name) throw new Error(`snapshot: an object of class ${proto?.constructor?.name ?? '?'} at ${where} isn't known`);
    const out: Record<string, Json> = { ...tag, ...(name ? { $c: name } : {}) };
    for (const k of Object.keys(v)) {
      if (k.startsWith('$')) throw new Error(`snapshot: a key beginning with $ at ${where}.${k}`);
      out[k] = write((v as Record<string, unknown>)[k], `${where}.${k}`, name, k);
    }
    return out;
  };
  return JSON.stringify(write(u, 'universe'));
}

/** A universe read back from its text, exactly as it was, its wiring made again. */
export function thawUniverse(text: string): Universe {
  const byId = new Map<number, unknown>();
  const repairs: [string, Record<string, unknown>][] = [];
  const read = (j: Json): unknown => {
    if (j === null || typeof j !== 'object') return j;
    if (Array.isArray(j)) return j.map(read);
    if ('$u' in j) return undefined;
    if ('$n' in j) return unnum(j as { $n: string });
    if ('$r' in j) {
      if (!byId.has(j.$r as number)) throw new Error('snapshot: a reference to nothing');
      return byId.get(j.$r as number);
    }
    if ('$f' in j) return null;
    const keep = <T>(x: T): T => {
      if (typeof j.$i === 'number') byId.set(j.$i, x);
      return x;
    };
    if ('$weak' in j) return keep(new WeakMap());
    for (const [mark, C] of TYPED) if (mark in j) return keep(new C((j[mark] as Json[]).map((x) => read(x) as number)));
    if ('$map' in j) {
      const m = keep(new Map());
      for (const [k, x] of j.$map as [Json, Json][]) m.set(read(k), read(x));
      return m;
    }
    if ('$set' in j) {
      const s = keep(new Set());
      for (const x of j.$set as Json[]) s.add(read(x));
      return s;
    }
    if ('$a' in j) {
      const a = keep([] as unknown[]);
      for (const x of j.$a as Json[]) a.push(read(x));
      return a;
    }
    const name = typeof j.$c === 'string' ? j.$c : undefined;
    if (name && !CLASSES[name]) throw new Error(`snapshot: no class ${name}`);
    const o = keep((name ? Object.create(CLASSES[name].prototype) : {}) as Record<string, unknown>);
    for (const k of Object.keys(j)) if (k !== '$i' && k !== '$c') o[k] = read(j[k]);
    if (name && REPAIR[name]) repairs.push([name, o]);
    return o;
  };
  const u = read(JSON.parse(text) as Json);
  if (!(u instanceof Universe)) throw new Error('snapshot: not a universe');
  for (const [name, o] of repairs) REPAIR[name](o);
  u.wire();
  return u;
}
