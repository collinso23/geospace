import { CATALOG_P2 } from '../content/catalog';
import { SECTOR_01 } from '../content/sector01';
import type { GravitySpheres, LabBody, LabEdit, LabOp, LabState } from '../shared/lab';
import type { ServerMessage, Vec3 } from '../shared/protocol';
import { accelAt, clockRate, stepFree, type Body, type Laws } from './physics';
import { circularOrbit, orbitCentre } from './labOrbit';
import type { AnomalyDef } from './anomalies/spec';
import { rateProblem } from './labRates';
import { familyOf, ruleProblem } from './ruleFamilies';
import { labTruth } from './labTruth';
import { lawsOf, scenarioFromWorld, scenarioLaws, scenarioSector, shipDef, sightingDef } from './scenario';
import { UNIT_STATS } from './units';
import { World } from './world';

/** What the lab needs from the host it runs in. */
export interface LabHost {
  world(): World;
  setWorld(w: World): void;
  send(m: ServerMessage): void;
  /** Tell the client a new world began (welcome and resync). */
  restart(): void;
  snapshot(): void;
}

/** One force-lab request (dev server only). */
export function runLabOp(op: LabOp, host: LabHost): void {
  switch (op.type) {
    case 'load':
      try {
        const w = new World(scenarioSector(op.scenario));
        // A world picked up again resumes at its own tick; a scenario from its start runs one tick to
        // place and find everything.
        if (op.scenario.tick !== undefined) w.labFindAll();
        else w.step();
        host.setWorld(w);
        host.restart();
      } catch (e) {
        host.send({ kind: 'commandResult', ok: false, error: `scenario: ${(e as Error).message}` });
      }
      return;
    case 'laws': {
      const w = host.world();
      const now = w.laws;
      w.laws = lawsOf({ G: op.laws.G ?? now.G, massScale: op.laws.massScale ?? now.massScale, c: op.laws.c === undefined ? (Number.isFinite(now.c) ? now.c : null) : op.laws.c });
      return;
    }
    case 'step': {
      const w = host.world();
      for (let i = 0; i < (op.ticks ?? 1); i++) w.step();
      for (const m of w.drainOutbox()) host.send(m);
      host.snapshot();
      return;
    }
    case 'state':
      host.send({ kind: 'labState', state: buildLabState(host.world(), op) });
      return;
    case 'truth': {
      const w = host.world();
      const truth = labTruth(w, op.anomalyId);
      host.send({ kind: 'labTruth', anomalyId: op.anomalyId, truth });
      // Its hologram shows at once, even while paused.
      if (truth && w.labTruthViews) {
        w.labTruthViews.set(op.anomalyId, truth.view);
        host.snapshot();
      }
      return;
    }
    case 'truthShadows': {
      const w = host.world();
      w.labTruthViews = op.on ? (w.labTruthViews ?? new Map()) : null;
      host.snapshot();
      return;
    }
    case 'edit': {
      const w = host.world();
      const refused = applyEdit(w, op.edit);
      if (refused) host.send({ kind: 'commandResult', ok: false, error: `lab: ${refused}` });
      // A sighting changed in itself is no longer what was measured: the client forgets its readings too.
      else if (op.edit.kind === 'resize' || op.edit.kind === 'motion' || op.edit.kind === 'kind' || op.edit.kind === 'rule') host.send({ kind: 'labForget', anomalyId: op.edit.id });
      for (const m of w.drainOutbox()) host.send(m);
      host.snapshot();
      return;
    }
    case 'scenario':
      host.send({ kind: 'labScenario', purpose: op.purpose, scenario: scenarioFromWorld(host.world()) });
      return;
  }
}

/** Points spread evenly over a unit sphere (a Fibonacci spiral). */
export function spherePoints(n: number): Vec3[] {
  const golden = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: n }, (_, k) => {
    const y = 1 - (2 * (k + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    return [r * Math.cos(k * golden), y, r * Math.sin(k * golden)] as Vec3;
  });
}

/**
 * The gravity view's spheres (dev only): round each body named, the pull at evenly spread points of
 * everything but the body itself, its own added if asked, and with `tides` the rest's pull at its
 * centre taken away (what is left is the tide: a stretch along the line to a heavy neighbour and a
 * squeeze across it).
 */
export function gravitySpheres(bodies: readonly Body[], laws: Laws, o: GravitySpheres) {
  const dirs = spherePoints(o.n);
  return o.around.flatMap((id) => {
    const b = bodies.find((x) => x.id === id);
    if (!b) return [];
    const rest = bodies.filter((x) => x.id !== id);
    const radius = Math.max(30, b.radius * o.scale);
    const atCentre = o.tides ? accelAt(b.pos, rest, laws) : ([0, 0, 0] as Vec3);
    const points: number[] = [], vectors: number[] = [];
    let strongest = 0;
    for (const d of dirs) {
      const p: Vec3 = [b.pos[0] + radius * d[0], b.pos[1] + radius * d[1], b.pos[2] + radius * d[2]];
      const a = accelAt(p, rest, laws);
      const own = o.own ? accelAt(p, [b], laws) : ([0, 0, 0] as Vec3);
      const v: Vec3 = [0, 1, 2].map((k) => a[k] - atCentre[k] + own[k]) as Vec3;
      strongest = Math.max(strongest, Math.hypot(v[0], v[1], v[2]));
      points.push(...p);
      vectors.push(...v);
    }
    return [{ id, center: [...b.pos] as Vec3, radius, strongest, points, vectors }];
  });
}

/** One edit to the running lab world; a reason if it was refused (an id already taken, an unknown body, a number that isn't one). */
function applyEdit(w: World, e: LabEdit): string | null {
  switch (e.kind) {
    case 'add': {
      const taken = new Set([...w.anomalies.map((a) => a.def.id), ...w.units.map((u) => u.id)]);
      for (const b of [...(e.sightings ?? []), ...(e.ships ?? [])]) {
        if (taken.has(b.id)) return `${b.id} is already in this world`;
        taken.add(b.id);
      }
      for (const a of e.sightings ?? []) {
        const problem = familyOf(a.generator) ? ruleProblem(a.generator, a.params) : null;
        if (problem) return `${a.id}: ${problem}`;
      }
      for (const a of e.sightings ?? []) w.labAddSighting(sightingDef(a));
      for (const u of e.ships ?? []) w.labAddShip(shipDef(u));
      return null;
    }
    case 'remove':
      w.labRemove(e.ids);
      return null;
    case 'velocity':
      if (!w.anomaly(e.id) && !w.unit(e.id)) return `${e.id} is not in this world`;
      if (!e.vel.every(Number.isFinite)) return 'a velocity needs three numbers';
      w.labSetVelocity(e.id, e.vel);
      return null;
    case 'orbit': {
      if (e.plane !== 'flat' && e.plane !== 'upright') return 'an orbit sets off flat or upright';
      const { bodies } = buildLabState(w, { type: 'state' });
      const b = bodies.find((x) => x.id === e.id && x.kind === 'anomaly');
      if (!b) return `${e.id} is not a sighting in this world`;
      const found = orbitCentre(b, bodies, w.laws.G);
      if (!found) return bodies.some((x) => x.id !== e.id && x.kind === 'anomaly') ? 'nothing pulls on it (G, or the weights, are zero)' : 'there is no other sighting here to orbit (ships fly on their engines, so none can be orbited)';
      const vel = circularOrbit(b, found.centre, w.laws.G, e.plane);
      if (typeof vel === 'string') return `can’t orbit ${found.centre.label}: ${vel}`;
      w.labSetVelocity(e.id, vel);
      return null;
    }
    case 'position':
      if (!w.anomaly(e.id) && !w.unit(e.id)) return `${e.id} is not in this world`;
      if (!e.pos.every(Number.isFinite)) return 'a position needs three numbers';
      w.labSetPosition(e.id, e.pos);
      return null;
    case 'clock':
      if (!w.anomaly(e.id)) return `${e.id} is not a sighting in this world`;
      if (e.seconds !== null && !(Number.isFinite(e.seconds) && e.seconds > 0)) return 'a clock needs a number of seconds above 0';
      w.labSetClock(e.id, e.seconds);
      return null;
    case 'resize':
      if (!w.anomaly(e.id)) return `${e.id} is not a sighting in this world`;
      if (!(e.size > 0 && e.radius > 0 && Number.isFinite(e.size) && Number.isFinite(e.radius))) return 'a size needs a number above 0';
      w.labResize(e.id, e.size, e.radius);
      return null;
    case 'motion': {
      const an = w.anomaly(e.id);
      if (!an || an.faded) return `${e.id} is not a sighting in this world`;
      const problem = rateProblem(an.def.generator, an.def.params, e.rates);
      if (problem) return problem;
      w.labSetMotion(e.id, e.rates);
      return null;
    }
    case 'kind': {
      const an = w.anomaly(e.id);
      const entry = CATALOG_P2[e.entry];
      if (!an || an.faded) return `${e.id} is not a sighting in this world`;
      if (!entry) return `there is no catalogue object ${e.entry}`;
      w.labChangeKind(e.id, entry.generator, entry.params);
      return null;
    }
    case 'rule': {
      const an = w.anomaly(e.id);
      if (!an || an.faded) return `${e.id} is not a sighting in this world`;
      const problem = ruleProblem(e.generator, e.params);
      if (problem) return problem;
      w.labChangeKind(e.id, e.generator as AnomalyDef['generator'], e.params);
      return null;
    }
    case 'clear':
      w.labClear();
      return null;
    case 'spawning':
      // The sector's own rules: 3–5 alive, one about every 2 minutes, each lasting about 8.
      w.labSetSpawning(e.on ? SECTOR_01.life! : null);
      return null;
  }
}

/** The force lab's view: the hidden truth about every body, the field of pulls, free-fall paths. Dev only. */
export function buildLabState(world: World, op: Extract<LabOp, { type: 'state' }>): LabState {
  const bodies: Body[] = [...world.sightingBodies(), ...world.unitBodies()];
  const laws = world.laws;
  const out: LabBody[] = bodies.map((b) => {
    const an = world.anomaly(b.id);
    const u = an ? undefined : world.unit(b.id);
    return {
      id: b.id,
      kind: an ? 'anomaly' : u!.kind,
      label: an ? an.designation : u!.name,
      ...(an ? { generator: an.def.generator, params: { ...an.def.params }, size: an.def.size ?? an.def.radius } : {}),
      mass: b.mass,
      radius: b.radius,
      pos: b.pos,
      vel: b.vel,
      pull: accelAt(b.pos, bodies, laws, { exclude: b.id, radius: b.radius, vel: b.vel }),
      ...(u ? { strain: u.strain ?? 0 } : {}),
      clockRate: clockRate(b.pos, b.vel, bodies, laws, { exclude: b.id, radius: b.radius }),
      ...(b.spin ? { spin: b.spin } : {}),
      ...(an && Number.isFinite(an.life) ? { life: an.life, lifeMax: an.lifeMax } : {}),
    };
  });
  const state: LabState = { tick: world.tick, laws: scenarioLaws(laws), spawning: !!world.sector.life, bodies: out };
  if (op.field) state.field = { spheres: gravitySpheres(bodies, laws, op.field) };
  if (op.paths) {
    // Everything coasting with engines off, sampled once a second.
    const free: Body[] = bodies.map((b) => ({ ...b, pos: [...b.pos] as Vec3, vel: [...b.vel] as Vec3, mass: world.unit(b.id) ? UNIT_STATS[world.unit(b.id)!.kind].mass : b.mass }));
    const paths = free.map((b) => ({ id: b.id, points: [...b.pos] }));
    for (let s = 0; s < op.paths; s++) {
      for (let k = 0; k < 10; k++) stepFree(free, [], laws, 0.1);
      free.forEach((b, i) => paths[i].points.push(...b.pos));
    }
    state.paths = paths;
  }
  return state;
}
