import type {
  Command,
  Discovery,
  DynamicsObservation,
  Evidence,
  GameEvent,
  GameEventType,
  Landmark,
  Observation,
  ProjectionObservation,
  SaveFile,
  ServerMessage,
  SpatialObservation,
  UnitKind,
  Vec3,
} from '../shared/protocol';
import { RULES_VERSION, TICK_DT, TICK_HZ } from '../shared/version';
import { createModel, revealFor } from './anomalies/create';
import type { AnomalyDef, AnomalyModel } from './anomalies/spec';
import { classify } from './classify';
import { measureDynamics } from './instruments/dynamicsProbe';
import { castShadow, measureStructure, projectionBasis } from './instruments/projection';
import { SENSOR_DIM, runSpatialAnalyzer } from './instruments/spatialAnalyzer';
import { randomOrthonormalColumns } from './math/linalg';
import { add3, cross3, dist3, len3, norm3, round, scale3, sub3 } from './math/vec';
import { forkRng, hashString } from './rng';
import { UNIT_STATS, brake, steer, type Order, type Unit } from './units';

export interface SectorDef {
  id: string;
  name: string;
  seed: string;
  /** Playable radius around the origin. */
  radius: number;
  units: { id: string; kind: UnitKind; name: string; pos: Vec3 }[];
  anomalies: AnomalyDef[];
  /** Public, visual-only orientation structures. */
  landmarks: Landmark[];
}

export interface AnomalyRuntime {
  def: AnomalyDef;
  model: AnomalyModel;
  /** Sensor-space embedding (8×n, orthonormal columns). */
  embedding: number[][];
  detected: boolean;
  signalled: boolean;
  basis?: number[][];
  projectionObservationId?: string;
  evidence: Evidence;
  discovery?: Discovery;
  inconsistentReported: boolean;
}

/** One entry of the honest record. Never sent to clients. */
export interface LogEntry {
  tick: number;
  type: string;
  data: unknown;
}

const BOUNDS = 5000;

/**
 * The authoritative world. Each tick runs in fixed phases:
 *   1. apply queued commands   2. advance anomaly dynamics
 *   3. units move / measure    4. detection
 * Snapshots for players are built separately (visibility.ts) and are read-only.
 */
export class World {
  tick = 0;
  readonly units: Unit[];
  readonly anomalies: AnomalyRuntime[];
  readonly observations: Observation[] = [];
  readonly discoveries: Discovery[] = [];
  readonly events: GameEvent[] = [];
  readonly log: LogEntry[] = [];
  readonly commandLog: { tick: number; command: Command }[] = [];
  private pending: Command[] = [];
  private outbox: ServerMessage[] = [];
  private obsCounter = 0;
  private eventCounter = 0;

  constructor(readonly sector: SectorDef, readonly seed: string = sector.seed) {
    this.units = sector.units.map((u) => ({
      id: u.id,
      kind: u.kind,
      name: u.name,
      pos: [...u.pos] as Vec3,
      vel: [0, 0, 0] as Vec3,
      forward: [0, 0, 1] as Vec3,
      order: null,
    }));
    this.anomalies = sector.anomalies.map((def) => {
      const model = createModel(def);
      return {
        def,
        model,
        embedding: randomOrthonormalColumns(SENSOR_DIM, model.n, forkRng(seed, 'embed/' + def.id)),
        detected: false,
        signalled: false,
        evidence: {},
        inconsistentReported: false,
      };
    });
    this.log.push({ tick: 0, type: 'world_created', data: { sector: sector.id, seed, rulesVersion: RULES_VERSION } });
  }

  get time(): number {
    return round(this.tick * TICK_DT, 2);
  }

  unit(id: string): Unit | undefined {
    return this.units.find((u) => u.id === id);
  }

  anomaly(id: string): AnomalyRuntime | undefined {
    return this.anomalies.find((a) => a.def.id === id);
  }

  // ------------------------------------------------------------------ commands

  submit(cmd: Command): { ok: true } | { ok: false; error: string } {
    const error = this.validate(cmd);
    if (error) return { ok: false, error };
    this.pending.push(cmd);
    this.commandLog.push({ tick: this.tick, command: cmd });
    return { ok: true };
  }

  private validate(cmd: Command): string | null {
    const needUnit = (id: string, kind?: UnitKind): string | null => {
      const u = this.unit(id);
      if (!u) return `unknown unit ${id}`;
      if (kind && u.kind !== kind) return `${u.name} cannot do that (needs a ${kind.replace('_', ' ')})`;
      return null;
    };
    const needAnomaly = (id: string): string | null => {
      const a = this.anomaly(id);
      return a && a.detected ? null : `no resolved anomaly ${id}`;
    };
    switch (cmd.type) {
      case 'move': {
        if (!Array.isArray(cmd.unitIds) || cmd.unitIds.length === 0) return 'no units';
        if (!Array.isArray(cmd.target) || cmd.target.length !== 3 || !cmd.target.every((x) => Number.isFinite(x) && Math.abs(x) < BOUNDS))
          return 'target must be three finite numbers within sector bounds';
        for (const id of cmd.unitIds) if (needUnit(id)) return needUnit(id);
        return null;
      }
      case 'stop': {
        if (!Array.isArray(cmd.unitIds) || cmd.unitIds.length === 0) return 'no units';
        for (const id of cmd.unitIds) if (needUnit(id)) return needUnit(id);
        return null;
      }
      case 'scan':
        return needUnit(cmd.unitId, 'witness_frame') ?? needAnomaly(cmd.anomalyId);
      case 'probe':
        return needUnit(cmd.unitId, 'flow_probe') ?? needAnomaly(cmd.anomalyId);
      case 'projectionScan': {
        if (!Array.isArray(cmd.unitIds) || cmd.unitIds.length !== 2 || cmd.unitIds[0] === cmd.unitIds[1])
          return 'projection scans need two different parallax scouts';
        return needUnit(cmd.unitIds[0], 'parallax_scout') ?? needUnit(cmd.unitIds[1], 'parallax_scout') ?? needAnomaly(cmd.anomalyId);
      }
      default:
        return 'unknown command';
    }
  }

  private apply(cmd: Command): void {
    this.log.push({ tick: this.tick, type: 'command', data: cmd });
    switch (cmd.type) {
      case 'move': {
        const units = cmd.unitIds.map((id) => this.unit(id)!);
        const center = scale3(units.reduce<Vec3>((s, u) => add3(s, u.pos), [0, 0, 0]), 1 / units.length);
        for (const u of units) {
          this.cancel(u);
          // Keep the group's shape, compressed so it doesn't sprawl.
          let offset = scale3(sub3(u.pos, center), 0.6);
          if (len3(offset) > 30) offset = scale3(norm3(offset), 30);
          u.order = { type: 'move', target: add3(cmd.target, units.length > 1 ? offset : [0, 0, 0]) };
        }
        this.emit('order_issued', `${names(units)}: move.`, { unitIds: cmd.unitIds });
        return;
      }
      case 'stop': {
        const units = cmd.unitIds.map((id) => this.unit(id)!);
        for (const u of units) this.cancel(u);
        this.emit('order_issued', `${names(units)}: hold position.`, { unitIds: cmd.unitIds });
        return;
      }
      case 'scan':
      case 'probe': {
        const u = this.unit(cmd.unitId)!;
        const an = this.anomaly(cmd.anomalyId)!;
        this.cancel(u);
        const standoff = cmd.type === 'scan' ? 0.6 * UNIT_STATS.witness_frame.instrumentRange : 15;
        const dir = norm3(sub3(u.pos, an.def.pos), [1, 0, 0]);
        const station = add3(an.def.pos, scale3(dir, an.def.radius + standoff));
        u.order =
          cmd.type === 'scan'
            ? { type: 'scan', anomalyId: an.def.id, station, phase: 'travel', ticks: 0 }
            : { type: 'probe', anomalyId: an.def.id, station, phase: 'travel', ticks: 0, series: [] };
        const verb = cmd.type === 'scan' ? 'spatial scan of' : 'dynamics probe of';
        this.emit('order_issued', `${u.name}: ${verb} ${an.def.designation}.`, { unitIds: [u.id], anomalyId: an.def.id });
        return;
      }
      case 'projectionScan': {
        const [a, b] = cmd.unitIds.map((id) => this.unit(id)!);
        const an = this.anomaly(cmd.anomalyId)!;
        this.cancel(a);
        this.cancel(b);
        const mid = scale3(add3(a.pos, b.pos), 0.5);
        const d = norm3(sub3(mid, an.def.pos), [1, 0, 0]);
        let side = cross3(d, [0, 1, 0]);
        side = len3(side) < 1e-6 ? [1, 0, 0] : norm3(side);
        const center = add3(an.def.pos, scale3(d, an.def.radius + 45));
        const half = 35; // baseline 70 ≥ 40 required
        a.order = { type: 'projectionScan', anomalyId: an.def.id, station: add3(center, scale3(side, half)), phase: 'travel', ticks: 0, partnerId: b.id, leader: true };
        b.order = { type: 'projectionScan', anomalyId: an.def.id, station: add3(center, scale3(side, -half)), phase: 'travel', ticks: 0, partnerId: a.id, leader: false };
        this.emit('order_issued', `${a.name} + ${b.name}: projection scan of ${an.def.designation}.`, {
          unitIds: [a.id, b.id],
          anomalyId: an.def.id,
        });
        return;
      }
    }
  }

  private cancel(u: Unit): void {
    const o = u.order;
    u.order = null;
    if (o?.type === 'projectionScan') {
      const p = this.unit(o.partnerId);
      if (p?.order?.type === 'projectionScan' && p.order.partnerId === u.id) {
        p.order = null;
        this.emit('order_cancelled', `${p.name}: projection scan cancelled (partner reassigned).`, { unitIds: [p.id] });
      }
    }
  }

  // ------------------------------------------------------------------ the tick

  step(): void {
    for (const c of this.pending) this.apply(c);
    this.pending = [];
    for (const a of this.anomalies) a.model.advance(TICK_DT);
    for (const u of this.units) this.updateUnit(u);
    this.detect();
    this.tick++;
  }

  private updateUnit(u: Unit): void {
    const dt = TICK_DT;
    const o = u.order;
    if (!o) {
      brake(u, dt);
      return;
    }
    if (o.type === 'move') {
      if (steer(u, o.target, dt)) {
        u.order = null;
        this.emit('order_completed', `${u.name} arrived.`, { unitIds: [u.id] });
      }
      return;
    }
    const an = this.anomaly(o.anomalyId)!;
    const need = Math.round(UNIT_STATS[u.kind].duration * TICK_HZ);
    if (o.phase === 'travel') {
      if (steer(u, o.station, dt)) {
        if (o.type === 'projectionScan') o.phase = 'positioning';
        else {
          o.phase = 'measuring';
          o.ticks = 0;
          if (o.type === 'probe') {
            o.partsBefore = an.model.parts();
            o.series = [];
          }
        }
      }
      return;
    }
    brake(u, dt);
    if (o.type === 'projectionScan') {
      if (!o.leader) return; // the leader drives the pair
      const partner = this.unit(o.partnerId);
      const po = partner?.order;
      if (!partner || po?.type !== 'projectionScan' || po.partnerId !== u.id) {
        u.order = null;
        this.emit('order_cancelled', `${u.name}: projection scan cancelled (no partner).`, { unitIds: [u.id] });
        return;
      }
      if (o.phase === 'positioning') {
        if (po.phase === 'travel') return;
        o.phase = 'measuring';
        po.phase = 'measuring';
        o.ticks = 0;
      }
      o.ticks++;
      po.ticks = o.ticks;
      if (o.ticks >= need) this.finishProjection(u, partner, an);
      return;
    }
    o.ticks++;
    if (o.type === 'probe') {
      const p = an.model.observable();
      o.series.push(round((p[0] - an.model.center[0]) / an.model.scale, 4));
    }
    if (o.ticks >= need) {
      if (o.type === 'scan') this.finishScan(u, an);
      else this.finishProbe(u, an, o);
    }
  }

  private quality(u: Unit, an: AnomalyRuntime): number {
    const surface = Math.max(0, dist3(u.pos, an.def.pos) - an.def.radius);
    const range = UNIT_STATS[u.kind].instrumentRange;
    return round(Math.min(1, Math.max(0.5, 1 - (0.5 * surface) / range)), 3);
  }

  private nextObservationId(): string {
    this.obsCounter++;
    return `obs-${this.obsCounter}`;
  }

  private finishScan(u: Unit, an: AnomalyRuntime): void {
    const q = this.quality(u, an);
    const id = this.nextObservationId();
    const r = runSpatialAnalyzer(an.model, an.embedding, q, forkRng(this.seed, 'obs/' + id));
    const obs: SpatialObservation = {
      id, tick: this.tick, anomalyId: an.def.id, unitIds: [u.id], quality: q,
      instrument: 'spatial_analyzer', sensorDim: SENSOR_DIM,
      eigenvalues: r.eigenvalues, threshold: r.threshold, dimension: r.dimension,
    };
    u.order = null;
    if (!an.evidence.dimension || q >= an.evidence.dimension.confidence) {
      an.evidence = { ...an.evidence, dimension: { value: r.dimension, confidence: q, observationId: id } };
    }
    this.record(obs, an, `Spatial Analyzer → ${an.def.designation}: variance in ${r.dimension} of ${SENSOR_DIM} sensor directions.`);
  }

  private finishProjection(leader: Unit, follower: Unit, an: AnomalyRuntime): void {
    const q = Math.min(this.quality(leader, an), this.quality(follower, an));
    const id = this.nextObservationId();
    const baseline = sub3(follower.pos, leader.pos);
    const basis = projectionBasis(an.model.n, norm3(baseline, [1, 0, 0]));
    const shadow = castShadow(an.model, basis);
    const reading = measureStructure(an.model, q, forkRng(this.seed, 'obs/' + id));
    const obs: ProjectionObservation = {
      id, tick: this.tick, anomalyId: an.def.id, unitIds: [leader.id, follower.id], quality: q,
      instrument: 'projection', baseline: round(len3(baseline), 2), structure: reading,
      kind: shadow.kind, points: shadow.points, edges: shadow.edges,
    };
    leader.order = null;
    follower.order = null;
    an.basis = basis;
    an.projectionObservationId = id;
    if (!an.evidence.structure || q >= an.evidence.structure.confidence) {
      an.evidence = { ...an.evidence, structure: { reading, confidence: q, observationId: id } };
    }
    const text =
      reading.kind === 'discrete'
        ? `Parallax pair → ${an.def.designation}: shadow resolved — ${reading.vertexCount} vertices, ${reading.edgeCount} edges, edge spread ${reading.edgeCV}.`
        : `Parallax pair → ${an.def.designation}: shadow is a continuous path; closest self-repeat ${reading.periodicityResidual}.`;
    this.record(obs, an, text);
  }

  private finishProbe(u: Unit, an: AnomalyRuntime, o: Extract<Order, { type: 'probe' }>): void {
    const q = this.quality(u, an);
    const id = this.nextObservationId();
    const r = measureDynamics(an.model, o.partsBefore ?? an.model.parts(), q, forkRng(this.seed, 'obs/' + id));
    const obs: DynamicsObservation = {
      id, tick: this.tick, anomalyId: an.def.id, unitIds: [u.id], quality: q,
      instrument: 'dynamics_probe', lambda: r.lambda, lambdaSigma: r.lambdaSigma, regime: r.regime,
      rigidity: r.rigidity, rigid: r.rigid, divergence: r.divergence, series: o.series, seriesDt: TICK_DT,
    };
    u.order = null;
    const confidence = r.regime === 'ambiguous' ? 0.3 : q;
    if (!an.evidence.dynamics || confidence >= an.evidence.dynamics.confidence) {
      an.evidence = {
        ...an.evidence,
        dynamics: { regime: r.regime, lambda: r.lambda, rigid: r.rigid, rigidity: r.rigidity, confidence, observationId: id },
      };
    }
    this.record(obs, an, `Flow Probe → ${an.def.designation}: λ ≈ ${r.lambda} (${r.regime}); rigidity ${r.rigidity}.`);
  }

  private record(obs: Observation, an: AnomalyRuntime, text: string): void {
    this.observations.push(obs);
    this.log.push({ tick: this.tick, type: 'observation', data: obs });
    this.outbox.push({ kind: 'observation', observation: obs });
    this.emit('observation', text, { anomalyId: an.def.id, observationId: obs.id, unitIds: obs.unitIds });
    an.inconsistentReported = false;
    this.evaluate(an);
  }

  private evaluate(an: AnomalyRuntime): void {
    if (an.discovery) return;
    const r = classify(an.evidence);
    if (r.status === 'inconsistent' && !an.inconsistentReported) {
      an.inconsistentReported = true;
      this.emit('evidence_inconsistent', `${an.def.designation}: the evidence does not fit any known rule. Measure again.`, {
        anomalyId: an.def.id,
      });
    }
    if (r.status !== 'classified') return;
    const reveal = revealFor(an.def);
    const e = an.evidence;
    const discovery: Discovery = {
      id: `disc-${an.def.id}`,
      anomalyId: an.def.id,
      designation: an.def.designation,
      tick: this.tick,
      ruleId: r.ruleId,
      name: r.name,
      title: r.title,
      family: r.family,
      taxonomy: r.taxonomy,
      facts: r.facts,
      reveal: {
        generator: an.def.generator,
        label: reveal.label,
        dimension: an.model.n,
        params: { ...an.def.params },
        equation: reveal.equation,
      },
      evidence: { dimension: e.dimension!.observationId, structure: e.structure!.observationId, dynamics: e.dynamics!.observationId },
      rulesVersion: RULES_VERSION,
    };
    an.discovery = discovery;
    this.discoveries.push(discovery);
    this.log.push({ tick: this.tick, type: 'classified', data: discovery });
    this.outbox.push({ kind: 'discovery', discovery });
    this.emit('classified', `${an.def.designation} classified: ${r.title}.`, { anomalyId: an.def.id, discoveryId: discovery.id });
  }

  private detect(): void {
    for (const an of this.anomalies) {
      if (an.detected) continue;
      for (const u of this.units) {
        const surface = dist3(u.pos, an.def.pos) - an.def.radius;
        if (surface <= UNIT_STATS[u.kind].detectRange) {
          an.detected = true;
          this.log.push({ tick: this.tick, type: 'detected', data: { anomaly: an.def.id, by: u.id } });
          this.emit('anomaly_detected', `${u.name} resolved a contact: ${an.def.designation}.`, { unitIds: [u.id], anomalyId: an.def.id });
          break;
        }
        const faint = UNIT_STATS[u.kind].faintRange;
        if (!an.signalled && faint > 0 && surface <= faint) {
          an.signalled = true;
          this.log.push({ tick: this.tick, type: 'signal', data: { anomaly: an.def.id, by: u.id } });
          const to = sub3(an.def.pos, u.pos);
          const bearing = Math.round(((Math.atan2(to[0], to[2]) * 180) / Math.PI + 360) % 360);
          this.emit('signal_detected', `${u.name} senses a faint distortion on bearing ${bearing}°. Distance unknown.`, { unitIds: [u.id] });
        }
      }
    }
  }

  // ------------------------------------------------------------------ io

  private emit(type: GameEventType, text: string, refs: GameEvent['refs']): void {
    this.eventCounter++;
    const event: GameEvent = { id: `ev-${this.eventCounter}`, tick: this.tick, type, text, refs };
    this.events.push(event);
    this.outbox.push({ kind: 'event', event });
  }

  drainOutbox(): ServerMessage[] {
    const out = this.outbox;
    this.outbox = [];
    return out;
  }

  toSave(): SaveFile {
    return {
      format: 'geometrica-save',
      rulesVersion: RULES_VERSION,
      sectorId: this.sector.id,
      seed: this.seed,
      tick: this.tick,
      commandLog: this.commandLog.map((c) => ({ tick: c.tick, command: c.command })),
    };
  }

  /** Fingerprint of the honest record — identical runs produce identical hashes. */
  logHash(): string {
    return hashString(JSON.stringify(this.log)).toString(16).padStart(8, '0');
  }
}

function names(units: Unit[]): string {
  return units.map((u) => u.name).join(', ');
}
