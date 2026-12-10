import { SECTOR_01 } from '../content/sector01';
import type { FeedSettings, GravitySpheres, LabBody, LabEdit, LabOp, LabState } from '../shared/lab';
import type { ServerMessage, Vec3 } from '../shared/protocol';
import { ENERGY_FORMS } from '../shared/protocol';
import { ENERGY } from './economy';
import { accelAt, clockRate, rimAccel, stepFree, type Body, type Laws } from './physics';
import { add3, len3, sub3 } from './math/vec';
import { layerTotals, type LayerTotals } from './totals';
import { circularOrbit, orbitCentre } from './labOrbit';
import type { AnomalyDef } from './anomalies/spec';
import { rateProblem } from './labRates';
import { ruleProblem } from './ruleFamilies';
import { labTruth } from './labTruth';
import { lifeOf, nullLifeOf, settingsProblem } from './labSpawn';
import { lawsOf, lightProblem, scenarioFromUniverse, scenarioFromWorld, scenarioLaws, scenarioSector, scenarioUniverse, shipDef, sightingDef, tooFast } from './scenario';
import { Universe } from './universe';
import { UNIT_STATS } from './units';
import { KINDS } from './kinds';
import { LAB_LIGHT_CAP, World } from './world';
import { sin, cos, hypot, powInt } from './math/strict';

/** The refill's truth (rules v43): companions in a true orbit, and what its drain is multiplied by (0 while it runs back up). */
function feedTruth(n: number, feed: FeedSettings | null): { companions: number; feed?: number } {
  if (!feed) return { companions: n };
  return { companions: n, feed: n >= feed.refillAt ? 0 : powInt(feed.each, n) };
}

/** What the lab needs from the host it runs in. */
export interface LabHost {
  /** The first galaxy: the lab's tools act on it. */
  world(): World;
  setWorld(w: World): void;
  /** The whole lab world: one galaxy, or two (a scenario with `second`). Absent (a test's host): its one world. */
  universe?(): Universe;
  setUniverse?(u: Universe): void;
  send(m: ServerMessage): void;
  /** Tell the client a new world began (welcome and resync). */
  restart(): void;
  snapshot(): void;
}

/** One force-lab request (dev server only). */
export function runLabOp(op: LabOp, host: LabHost): void {
  switch (op.type) {
    case 'load': {
      const fast = lightProblem(op.scenario);
      if (fast) return host.send({ kind: 'commandResult', ok: false, error: `scenario: ${fast}` });
      try {
        // A world picked up again resumes at its own tick; a scenario from its start runs one tick to
        // place and find everything.
        if (op.scenario.second) {
          if (!host.setUniverse) throw new Error('this host runs one galaxy');
          const u = scenarioUniverse(op.scenario);
          if (op.scenario.tick !== undefined) for (const g of u.galaxies) g.world.labFindAll();
          else u.step();
          host.setUniverse(u);
        } else {
          const w = new World(scenarioSector(op.scenario));
          if (op.scenario.tick !== undefined) w.labFindAll();
          else w.step();
          host.setWorld(w);
        }
        host.restart();
      } catch (e) {
        host.send({ kind: 'commandResult', ok: false, error: `scenario: ${(e as Error).message}` });
      }
      return;
    }
    case 'laws': {
      const w = host.world();
      const now = w.laws;
      if (op.laws.cross !== undefined && !(Number.isFinite(op.laws.cross) && Math.abs(op.laws.cross) <= 1)) return host.send({ kind: 'commandResult', ok: false, error: 'lab: the push between layers is a number from −1 to +1' });
      const cross = op.laws.cross ?? now.cross;
      const slowed = w.labSetLaws(lawsOf({ G: op.laws.G ?? now.G, massScale: op.laws.massScale ?? now.massScale, c: op.laws.c === undefined ? (Number.isFinite(now.c) ? now.c : null) : op.laws.c, ...(cross !== undefined ? { cross } : {}) }));
      // New laws change the pulls' energy: the totals' drift is counted from here.
      rebase(w);
      // Nothing can move at or above light speed: what did is slowed, and the lab says so.
      if (slowed.length) {
        const who = slowed.length > 1 ? `${slowed.slice(0, -1).join(', ')} and ${slowed.at(-1)} were` : `${slowed[0]} was`;
        host.send({ kind: 'commandResult', ok: false, error: `lab: ${who} faster than the new light speed: slowed to ${LAB_LIGHT_CAP} of it` });
        host.snapshot();
      }
      return;
    }
    case 'step': {
      const u = host.universe?.() ?? Universe.single(host.world());
      for (let i = 0; i < (op.ticks ?? 1); i++) u.step();
      for (const m of u.drainOutbox()) host.send(m);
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
      // The totals' drift is counted from the world as edited.
      rebase(w);
      if (refused) host.send({ kind: 'commandResult', ok: false, error: `lab: ${refused}` });
      // A sighting changed in itself is no longer what was measured: the client forgets its readings too.
      else if (op.edit.kind === 'resize' || op.edit.kind === 'motion' || op.edit.kind === 'rule') host.send({ kind: 'labForget', anomalyId: op.edit.id });
      for (const m of w.drainOutbox()) host.send(m);
      host.snapshot();
      return;
    }
    case 'layerView': {
      const w = host.world();
      if (op.show !== 'real' && op.show !== 'null' && op.show !== 'both') return host.send({ kind: 'commandResult', ok: false, error: "lab: the layer view is 'real', 'null' or 'both'" });
      w.labLayerView = op.show;
      host.snapshot();
      return;
    }
    case 'scenario':
      host.send({ kind: 'labScenario', purpose: op.purpose, scenario: host.universe ? scenarioFromUniverse(host.universe()) : scenarioFromWorld(host.world()) });
      return;
  }
}

/** Each lab world's totals when the lab last counted from them (dev only). */
const bases = new WeakMap<World, { ids: string; totals: LayerTotals }>();
const liveIds = (w: World) => w.anomalies.filter((a) => !a.faded).map((a) => a.def.id).join(',');

/** The totals' drift is counted from the world as it is now. */
function rebase(w: World): void {
  bases.set(w, { ids: liveIds(w), totals: layerTotals(w) });
}

/**
 * The totals of each layer and together, with how far each has drifted since the lab last counted
 * from them: the world's first state, an edit, new laws, or a sighting arriving or going.
 */
function labTotals(w: World): LabState['totals'] {
  const now = layerTotals(w);
  const ids = liveIds(w);
  let base = bases.get(w);
  if (!base || base.ids !== ids) bases.set(w, (base = { ids, totals: now }));
  const from = base.totals;
  const one = (k: keyof LayerTotals) => ({ ...now[k], drift: { momentum: len3(sub3(now[k].momentum, from[k].momentum)), energy: now[k].energy - from[k].energy } });
  return { real: one('real'), null: one('null'), all: one('all') };
}

/** Points spread evenly over a unit sphere (a Fibonacci spiral). */
export function spherePoints(n: number): Vec3[] {
  const golden = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: n }, (_, k) => {
    const y = 1 - (2 * (k + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    return [r * cos(k * golden), y, r * sin(k * golden)] as Vec3;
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
      strongest = Math.max(strongest, hypot(v[0], v[1], v[2]));
      points.push(...p);
      vectors.push(...v);
    }
    return [{ id, center: [...b.pos] as Vec3, radius, strongest, points, vectors }];
  });
}

/** One edit to the running lab world; a reason if it was refused (an id already taken, an unknown body, a number that isn't one). */
export function applyEdit(w: World, e: LabEdit): string | null {
  switch (e.kind) {
    case 'add': {
      const taken = new Set([...w.anomalies.map((a) => a.def.id), ...w.units.map((u) => u.id)]);
      for (const b of [...(e.sightings ?? []), ...(e.ships ?? [])]) {
        if (taken.has(b.id)) return `${b.id} is already in this world`;
        taken.add(b.id);
      }
      for (const a of e.sightings ?? []) {
        const problem = ruleProblem(a.generator, a.params);
        if (problem) return `${a.id}: ${problem}`;
        if (a.layer !== undefined && a.layer !== 'null') return `${a.id}: its layer is 'null' (Nullspace) or left out (Realspace)`;
        if (a.negative !== undefined && a.negative !== true) return `${a.id}: negative is true or left out`;
      }
      const c = scenarioLaws(w.laws).c;
      for (const b of [...(e.sightings ?? []), ...(e.ships ?? [])]) {
        const fast = tooFast(b.id, b.vel, c);
        if (fast) return fast;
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
      if (tooFast(e.id, e.vel, scenarioLaws(w.laws).c)) return `at or above light speed (${w.laws.c} u/s here): set it moving slower`;
      w.labSetVelocity(e.id, e.vel);
      return null;
    case 'orbit': {
      if (e.plane !== 'flat' && e.plane !== 'upright') return 'an orbit sets off flat or upright';
      const { bodies } = buildLabState(w, { type: 'state' });
      const b = bodies.find((x) => x.id === e.id && x.kind === 'anomaly');
      if (!b) return `${e.id} is not a sighting in this world`;
      const found = orbitCentre(b, bodies, w.laws);
      if (!found) return bodies.some((x) => x.id !== e.id && x.kind === 'anomaly') ? 'nothing pulls on it (G, or the weights, are zero)' : 'there is no other sighting here to orbit (ships fly on their engines, so none can be orbited)';
      const vel = circularOrbit(b, found.centre, w.laws, e.plane);
      if (typeof vel === 'string') return `can’t orbit ${found.centre.label}: ${vel}`;
      if (tooFast(e.id, vel, scenarioLaws(w.laws).c)) return `can’t orbit ${found.centre.label}: a circle there would need light speed or more`;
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
      // The lab's own settings, or the sector's: 3 to 6 alive, one about every 2 minutes, each lasting about 10.
      w.labSetSpawning(e.on ? (w.labSpawnSettings ? lifeOf(w.labSpawnSettings) : SECTOR_01.life!) : null);
      return null;
    case 'spawnSettings': {
      if (e.settings) {
        const problem = settingsProblem(e.settings, w.laws.c, w.edge);
        if (problem) return problem;
      }
      // No settings of its own: the game's, its Nullspace spawner included (build order step 9b).
      w.labSetSpawnSettings(e.settings, e.settings ? lifeOf(e.settings) : SECTOR_01.life!, e.settings ? nullLifeOf(e.settings) : (SECTOR_01.nullLife ?? null));
      return null;
    }
    case 'stores': {
      // A Mothership's store (build order step 11a): set as given, within its limits, and the economy on.
      const m = w.unit(e.unitId);
      if (!m || !KINDS[m.kind].home) return `${e.unitId} is not a Mothership here`;
      for (const f of ENERGY_FORMS) if (!(Number.isFinite(e.stores?.[f]) && e.stores[f] >= 0)) return `${f} needs an amount of 0 or more`;
      m.stores = { spin: Math.min(e.stores.spin, ENERGY.capacity.spin), rhythm: Math.min(e.stores.rhythm, ENERGY.capacity.rhythm), heat: Math.min(e.stores.heat, ENERGY.capacity.heat) };
      w.player.economy = true;
      return null;
    }
    case 'research':
      if (!(Number.isFinite(e.points) && e.points >= 0)) return 'research points need an amount of 0 or more';
      w.player.research = Math.round(e.points);
      return null;
    case 'edge':
      if (!(Number.isFinite(e.radius) && e.radius > 0)) return 'an edge needs a distance above 0';
      w.labSetEdge(e.radius);
      return null;
    case 'rim': {
      if (e.escape !== undefined && !(Number.isFinite(e.escape) && e.escape > 0)) return 'an escape speed needs to be above 0';
      if (e.width !== undefined && !(Number.isFinite(e.width) && e.width > 0)) return 'a rim needs a thickness above 0';
      w.labSetRim({ ...(e.escape !== undefined ? { escape: e.escape } : {}), ...(e.width !== undefined ? { width: e.width } : {}), ...(e.thin !== undefined ? { thin: e.thin } : {}) });
      return null;
    }
    case 'layer': {
      const an = w.anomaly(e.id);
      if (!an || an.faded) return `${e.id} is not a sighting in this world`;
      if (e.layer !== null && e.layer !== 'null') return "a layer is 'null' (Nullspace) or null (Realspace)";
      w.labSetLayer(e.id, e.layer);
      return null;
    }
    case 'sign': {
      const an = w.anomaly(e.id);
      if (!an || an.faded) return `${e.id} is not a sighting in this world`;
      if (typeof e.negative !== 'boolean') return 'negative is true or false';
      w.labSetSign(e.id, e.negative);
      return null;
    }
    case 'partner': {
      // Copied as Save as writes it (numbers, size, rates, heat, clock), so the two weights match exactly.
      const an = w.anomaly(e.id);
      if (!an || an.faded) return `${e.id} is not a sighting in this world`;
      if (typeof e.newId !== 'string' || !e.newId) return 'a partner needs an id';
      if (w.anomaly(e.newId) || w.unit(e.newId)) return `${e.newId} is already in this world`;
      if (!Array.isArray(e.offset) || e.offset.length !== 3 || !e.offset.every(Number.isFinite)) return 'an offset needs three numbers';
      const entry = scenarioFromWorld(w).anomalies.find((a) => a.id === e.id)!;
      const { spawned: _spawned, negative, ...rest } = entry;
      w.labAddSighting(sightingDef({ ...rest, id: e.newId, pos: add3(entry.pos, e.offset), ...(negative ? {} : { negative: true as const }) }));
      return null;
    }
    case 'swap': {
      const a = w.anomaly(e.a), b = w.anomaly(e.b);
      if (!a || a.faded) return `${e.a} is not a sighting in this world`;
      if (!b || b.faded) return `${e.b} is not a sighting in this world`;
      if (e.a === e.b) return 'a swap needs two different sightings';
      const at = [...a.pos] as Vec3;
      w.labSetPosition(e.a, b.pos);
      w.labSetPosition(e.b, at);
      return null;
    }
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
      // A sighting nobody has found yet (a world that finds as the game does) has no designation: its id.
      label: an ? an.designation || `${an.def.id} (not found)` : u!.name,
      ...(an ? { generator: an.def.generator, params: { ...an.def.params }, size: an.def.size ?? an.def.radius, steps: an.steps ?? 1 } : {}),
      mass: b.mass,
      radius: b.radius,
      pos: b.pos,
      vel: b.vel,
      pull: add3(accelAt(b.pos, bodies, laws, { exclude: b.id, radius: b.radius, vel: b.vel, layer: b.layer }), rimAccel(b.pos, world.rim())),
      ...(u ? { strain: u.strain ?? 0 } : {}),
      clockRate: clockRate(b.pos, b.vel, bodies, laws, { exclude: b.id, radius: b.radius, layer: b.layer }, world.rim()),
      ...(b.spin ? { spin: b.spin } : {}),
      ...(an && Number.isFinite(an.life) ? { life: an.life, lifeMax: an.lifeMax } : {}),
      ...(b.layer ? { layer: b.layer } : {}),
      ...(an?.def.negative ? { negative: true as const } : {}),
      ...(an && (an.companions ?? 0) > 0 ? feedTruth(an.companions!, world.feedRule) : {}),
    };
  });
  const state: LabState = {
    tick: world.tick, laws: scenarioLaws(laws), spawning: !!world.sector.life, spawn: world.labSpawnSettings, edge: world.edge, rim: { ...world.rimSettings },
    layerView: world.labLayerView, totals: labTotals(world), bodies: out,
  };
  if (op.field) state.field = { spheres: gravitySpheres(bodies, laws, op.field) };
  if (op.paths) {
    // Everything coasting with engines off, sampled once a second.
    const free: Body[] = bodies.map((b) => ({ ...b, pos: [...b.pos] as Vec3, vel: [...b.vel] as Vec3, mass: world.unit(b.id) ? UNIT_STATS[world.unit(b.id)!.kind].mass : b.mass }));
    const paths = free.map((b) => ({ id: b.id, points: [...b.pos] }));
    for (let s = 0; s < op.paths; s++) {
      for (let k = 0; k < 10; k++) stepFree(free, [], laws, 0.1, world.rim());
      free.forEach((b, i) => paths[i].points.push(...b.pos));
    }
    state.paths = paths;
  }
  return state;
}
