import type { InstrumentKind, OrderPhase, UnitKind, Vec3, ViewAngles } from '../shared/protocol';
import { add3, len3, norm3, scale3, sub3 } from './math/vec';

export interface UnitStats {
  maxSpeed: number;
  accel: number;
  /** Surface distance at which an anomaly is resolved. */
  detectRange: number;
  /** Bearing-only sensing of unresolved disturbances (0 = none). */
  faintRange: number;
  /** What it measures (the Anchor measures nothing). */
  instrument: InstrumentKind | null;
  /** Surface distance within which the instrument operates. */
  instrumentRange: number;
  /** Seconds of game time the measurement takes. */
  duration: number;
  /** Hull radius: formations keep this much room round each ship, and the HUD draws it. */
  radius: number;
}

export const UNIT_STATS: Record<UnitKind, UnitStats> = {
  witness_frame: {
    maxSpeed: 14, accel: 6, detectRange: 400, faintRange: 950,
    instrument: 'spatial_analyzer', instrumentRange: 150, duration: 10, radius: 7,
  },
  parallax_scout: {
    maxSpeed: 26, accel: 14, detectRange: 160, faintRange: 0,
    instrument: 'projection', instrumentRange: 80, duration: 8, radius: 4,
  },
  flow_probe: {
    maxSpeed: 18, accel: 9, detectRange: 120, faintRange: 0,
    instrument: 'dynamics_probe', instrumentRange: 30, duration: 20, radius: 4.5,
  },
  anchor: {
    maxSpeed: 16, accel: 7, detectRange: 120, faintRange: 0,
    instrument: null, instrumentRange: 0, duration: 0, radius: 6,
  },
};

/**
 * The Anchor: a full charge holds a sighting for `drainSeconds`, an empty one refills in
 * `rechargeSeconds` while not holding, and it won't start with less than `minCharge`. It
 * holds from `standoff` beyond the sighting's surface.
 */
export const ANCHOR = { drainSeconds: 120, rechargeSeconds: 240, minCharge: 0.1, standoff: 40 } as const;

export type Order =
  | { type: 'move'; target: Vec3 }
  /** `station` rides with the sighting: it is the sighting's position plus `offset`, every tick. */
  | { type: 'scan'; anomalyId: string; station: Vec3; offset: Vec3; phase: OrderPhase; ticks: number; depth: 'quick' | 'deep'; seconds: number }
  | { type: 'probe'; anomalyId: string; station: Vec3; offset: Vec3; phase: OrderPhase; ticks: number; partsBefore?: number[][]; series: number[] }
  /** The Anchor holding a sighting steady: to a station beside it (riding along), then holding while its charge lasts. */
  | { type: 'stabilize'; anomalyId: string; station: Vec3; offset: Vec3; phase: OrderPhase }
  | {
      /** A parallax pair holding a view of an anomaly. The leader drives both ships. */
      type: 'pair';
      issuedAs: 'projectionScan' | 'positionPair';
      anomalyId: string;
      view: ViewAngles;
      station: Vec3;
      phase: OrderPhase;
      ticks: number;
      partnerId: string;
      leader: boolean;
      /** projectionScan: capture once on going live, then release. */
      autoCapture: boolean;
      /** Tick the pair started watching from this view (set when calibration begins). */
      watchFrom: number;
    };

/** Where a ship will come to rest: its move's slot, its instrument's station, or where it is. */
export function restPoint(u: Unit): Vec3 {
  const o = u.order;
  return !o ? u.pos : o.type === 'move' ? o.target : o.station;
}

/** Seconds a pair needs on station before its shadow is usable. */
export const CALIBRATE_SECONDS = 3;

export interface Unit {
  id: string;
  kind: UnitKind;
  name: string;
  pos: Vec3;
  vel: Vec3;
  forward: Vec3;
  order: Order | null;
  /** The Anchor's charge, 0..1 (other ships have none). */
  charge?: number;
}

function limit(v: Vec3, max: number): Vec3 {
  const l = len3(v);
  return l > max ? scale3(v, max / l) : v;
}

function face(u: Unit, dt: number): void {
  const speed = len3(u.vel);
  if (speed < 0.3) return;
  const want = scale3(u.vel, 1 / speed);
  const k = Math.min(1, dt * 3);
  u.forward = norm3(add3(u.forward, scale3(sub3(want, u.forward), k)), u.forward);
}

/**
 * Steer toward a point with arrival braking. A moving point (a station beside a drifting
 * sighting) passes its velocity, which the ship matches. Returns true once settled there.
 */
export function steer(u: Unit, target: Vec3, dt: number, targetVel: Vec3 = [0, 0, 0]): boolean {
  const s = UNIT_STATS[u.kind];
  const to = sub3(target, u.pos);
  const dist = len3(to);
  if (dist < 0.6 && len3(sub3(u.vel, targetVel)) < 1.5) {
    u.pos = [...target];
    u.vel = [...targetVel];
    return true;
  }
  const desiredSpeed = Math.min(s.maxSpeed, Math.sqrt(2 * s.accel * dist) * 0.9);
  const desired = add3(targetVel, scale3(to, desiredSpeed / Math.max(dist, 1e-9)));
  u.vel = add3(u.vel, limit(sub3(desired, u.vel), s.accel * dt));
  u.pos = add3(u.pos, scale3(u.vel, dt));
  face(u, dt);
  return false;
}

/** Decelerate to rest in place. */
export function brake(u: Unit, dt: number): void {
  const s = UNIT_STATS[u.kind];
  u.vel = add3(u.vel, limit(scale3(u.vel, -1), s.accel * dt));
  if (len3(u.vel) < 0.05) u.vel = [0, 0, 0];
  u.pos = add3(u.pos, scale3(u.vel, dt));
}
