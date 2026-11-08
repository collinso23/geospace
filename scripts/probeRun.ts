// The probe's core: run a world headless and sample each body's hidden truth as time passes.
// Dev only, like the force lab: it shows masses and pulls the game never sends a player.
// The command line is scripts/probe.ts.

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { sectorById } from '../src/content/sector01';
import type { Scenario, ScenarioLaws } from '../src/shared/lab';
import type { Command, SaveFile, Vec3 } from '../src/shared/protocol';
import { TICK_HZ } from '../src/shared/version';
import { buildLabState } from '../src/sim/labView';
import { len3, sub3 } from '../src/sim/math/vec';
import { lawsOf, scenarioLaws, scenarioSector } from '../src/sim/scenario';
import { replay } from '../src/sim/session';
import { engines, type Unit } from '../src/sim/units';
import { World } from '../src/sim/world';

export interface ProbeSpec {
  /** A scenario: its name in lab/scenarios, a file, or the scenario itself. */
  scenario?: string | Scenario;
  /** Or a real sector ('sector-01', 'fixture-01'), with an optional seed. */
  sector?: string;
  seed?: string;
  /** Or a save file (or its contents): replayed to its tick, then carried on. */
  save?: string | SaveFile;
  /** Laws changed from the start. */
  laws?: Partial<ScenarioLaws>;
  /** Orders, at seconds from the start of the probe. */
  orders?: { at: number; command: Command }[];
  /** How long to run (default 60 s) and how often to sample (default every 5 s). */
  seconds?: number;
  every?: number;
  /** Only these bodies (default: all). */
  only?: string[];
  /** Add the chronicle's lines as they happen. */
  events?: boolean;
}

export interface BodySample {
  id: string;
  kind: string;
  pos: Vec3;
  vel: Vec3;
  speed: number;
  /** Gravity where it is, units/s², and its size. */
  pull: Vec3;
  pullMag: number;
  mass: number;
  /** Ships: engine strain 0..1, what the engines can give and what they gave, units/s². */
  strain?: number;
  engines?: number;
  thrust?: number;
  charge?: number;
  order?: string | null;
  /** Sightings: seconds of its own clock left (null: it lasts), and how fast that clock runs. */
  life?: number | null;
  rate?: number;
  /** Only with light-speed effects on. */
  clockRate?: number;
}

export interface BodySummary {
  from: Vec3;
  to: Vec3;
  /** Path length, and the straight distance from start to end. */
  moved: number;
  net: number;
  maxSpeed: number;
  maxPull: number;
  maxStrain?: number;
  order?: string | null;
}

export type ProbeLine =
  | { t: number; tick: number; bodies: BodySample[] }
  | { event: string; tick: number; text: string }
  | { rejected: string; tick: number; command: Command }
  | { summary: Record<string, BodySummary>; seconds: number; ticks: number; rejected: number };

const r = (x: number) => Math.round(x * 1000) / 1000;
const r3 = (v: Vec3): Vec3 => [r(v[0]), r(v[1]), r(v[2])];

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(file, 'utf8')) as T;
}

/** A scenario by name (lab/scenarios/<name>.json) or by file. */
export function loadScenario(ref: string): Scenario {
  const file = existsSync(ref) ? ref : path.resolve('lab/scenarios', ref.replace(/\.json$/, '') + '.json');
  if (!existsSync(file)) throw new Error(`no scenario "${ref}" (not a file, nor in lab/scenarios)`);
  return readJson<Scenario>(file);
}

function startWorld(spec: ProbeSpec): World {
  if (spec.save) {
    const save = typeof spec.save === 'string' ? readJson<SaveFile>(spec.save) : spec.save;
    return replay(save);
  }
  if (spec.sector) {
    const sector = sectorById(spec.sector);
    return new World(sector, spec.seed ?? sector.seed);
  }
  if (!spec.scenario) throw new Error('a probe needs a scenario, a sector or a save');
  const world = new World(scenarioSector(typeof spec.scenario === 'string' ? loadScenario(spec.scenario) : spec.scenario));
  // As the lab does: one tick places and finds everything, so orders at 0 s have their targets.
  world.step();
  world.drainOutbox();
  return world;
}

/** A ship's order in a few words: its type, phase and what it works on. */
function orderLabel(u: Unit): string | null {
  const o = u.order;
  if (!o) return null;
  const words: string[] = [o.type === 'pair' ? 'projectionScan' : o.type];
  if ('phase' in o) words.push(o.phase);
  if ('anomalyId' in o) words.push(o.anomalyId);
  if (o.type === 'follow') words.push(o.targetId);
  if (o.type === 'stabilize') words.push(o.time && o.place ? 'time+place' : o.time ? 'time' : o.place ? 'place' : 'following');
  return words.join(' ');
}

/** Run the probe and return its lines: samples, rejected orders, events if asked, and a summary. */
export function probe(spec: ProbeSpec): ProbeLine[] {
  const world = startWorld(spec);
  if (spec.laws) world.laws = lawsOf({ ...scenarioLaws(world.laws), ...spec.laws });
  const start = world.tick;
  const ticks = Math.round((spec.seconds ?? 60) * TICK_HZ);
  const every = Math.max(1, Math.round((spec.every ?? 5) * TICK_HZ));
  const only = spec.only?.length ? new Set(spec.only) : null;
  const orders = [...(spec.orders ?? [])].map((o) => ({ tick: start + Math.round(o.at * TICK_HZ), command: o.command })).sort((a, b) => a.tick - b.tick);
  const lines: ProbeLine[] = [];
  const summary: Record<string, BodySummary> = {};
  let rejected = 0;
  let seen = world.events.length;
  let next = 0;

  const look = (): BodySample[] =>
    buildLabState(world, { type: 'state' })
      .bodies.filter((b) => !only || only.has(b.id))
      .map((b) => {
        const u = world.unit(b.id);
        const a = u ? undefined : world.anomaly(b.id);
        const s: BodySample = { id: b.id, kind: b.kind, pos: r3(b.pos), vel: r3(b.vel), speed: r(len3(b.vel)), pull: r3(b.pull), pullMag: r(len3(b.pull)), mass: r(b.mass) };
        if (u) {
          s.strain = r(u.strain ?? 0);
          s.engines = r(engines(u));
          s.thrust = r(u.thrustUsed ?? 0);
          if (u.charge !== undefined) s.charge = r(u.charge);
          s.order = orderLabel(u);
        }
        if (a) {
          s.life = Number.isFinite(a.life) ? r(a.life) : null;
          s.rate = r(a.rate);
        }
        if (b.clockRate !== 1) s.clockRate = r(b.clockRate);
        return s;
      });

  const note = (bodies: BodySample[]) => {
    for (const b of bodies) {
      const m = summary[b.id];
      if (!m) {
        summary[b.id] = { from: b.pos, to: b.pos, moved: 0, net: 0, maxSpeed: b.speed, maxPull: b.pullMag, ...(b.strain !== undefined ? { maxStrain: b.strain, order: b.order } : {}) };
        continue;
      }
      m.moved = r(m.moved + len3(sub3(b.pos, m.to)));
      m.to = b.pos;
      m.net = r(len3(sub3(b.pos, m.from)));
      m.maxSpeed = Math.max(m.maxSpeed, b.speed);
      m.maxPull = Math.max(m.maxPull, b.pullMag);
      if (b.strain !== undefined) {
        m.maxStrain = Math.max(m.maxStrain ?? 0, b.strain);
        m.order = b.order;
      }
    }
  };

  const first = look();
  note(first);
  lines.push({ t: 0, tick: world.tick, bodies: first });
  for (let i = 1; i <= ticks; i++) {
    while (next < orders.length && orders[next].tick <= world.tick) {
      const { command } = orders[next++];
      const res = world.submit(command);
      if (!res.ok) {
        rejected++;
        lines.push({ rejected: res.error, tick: world.tick, command });
      }
    }
    world.step();
    world.drainOutbox();
    if (spec.events) for (; seen < world.events.length; seen++) lines.push({ event: world.events[seen].type, tick: world.events[seen].tick, text: world.events[seen].text });
    const bodies = look();
    note(bodies);
    if (i % every === 0 || i === ticks) lines.push({ t: r((world.tick - start) / TICK_HZ), tick: world.tick, bodies });
  }
  lines.push({ summary, seconds: r(ticks / TICK_HZ), ticks, rejected });
  return lines;
}
