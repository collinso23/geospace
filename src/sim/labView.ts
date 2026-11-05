import { SECTOR_01 } from '../content/sector01';
import type { LabBody, LabEdit, LabOp, LabState } from '../shared/lab';
import type { ServerMessage, Vec3 } from '../shared/protocol';
import { accelAt, clockRate, stepFree, type Body } from './physics';
import { labTruth } from './labTruth';
import { lawsOf, scenarioFromWorld, scenarioLaws, scenarioSector, shipDef, sightingDef } from './scenario';
import { UNIT_STATS } from './units';
import { World } from './world';

/** The gravity view's default plane: flat, along x and z. */
const FLAT: [Vec3, Vec3] = [
  [1, 0, 0],
  [0, 0, 1],
];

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
      for (const m of w.drainOutbox()) host.send(m);
      host.snapshot();
      return;
    }
    case 'scenario':
      host.send({ kind: 'labScenario', purpose: op.purpose, scenario: scenarioFromWorld(host.world()) });
      return;
  }
}

/** One edit to the running lab world; a reason if it was refused (an id already taken). */
function applyEdit(w: World, e: LabEdit): string | null {
  switch (e.kind) {
    case 'add': {
      const taken = new Set([...w.anomalies.map((a) => a.def.id), ...w.units.map((u) => u.id)]);
      for (const b of [...(e.sightings ?? []), ...(e.ships ?? [])]) {
        if (taken.has(b.id)) return `${b.id} is already in this world`;
        taken.add(b.id);
      }
      for (const a of e.sightings ?? []) w.labAddSighting(sightingDef(a));
      for (const u of e.ships ?? []) w.labAddShip(shipDef(u));
      return null;
    }
    case 'remove':
      w.labRemove(e.ids);
      return null;
    case 'velocity':
      w.labSetVelocity(e.id, e.vel);
      return null;
    case 'resize':
      w.labResize(e.id, e.size, e.radius);
      return null;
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
    };
  });
  const state: LabState = { tick: world.tick, laws: scenarioLaws(laws), spawning: !!world.sector.life, bodies: out };
  if (op.field) {
    const { center, half, n } = op.field;
    const [u, v] = op.field.axes ?? FLAT;
    const vectors: number[] = [];
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const a = -half + (2 * half * j) / (n - 1), b = -half + (2 * half * i) / (n - 1);
        const p: Vec3 = [0, 1, 2].map((k) => center[k] + a * u[k] + b * v[k]) as Vec3;
        vectors.push(...accelAt(p, bodies, laws));
      }
    state.field = { center, half, n, axes: [u, v], vectors };
  }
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
