import type { InstrumentKind, OrderPhase, UnitKind, Vec3, ViewAngles } from '../shared/protocol';
import { add3, dot3, len3, norm3, scale3, sub3 } from './math/vec';

export interface UnitStats {
  /** Cruise limit, units a second: the speed pilots won't exceed so they can still stop (a vacuum has no top speed). */
  maxSpeed: number;
  /** Thrust ÷ mass: the most its engines can change its velocity, units/s². Gravity stronger than this, it can't hold. */
  accel: number;
  /** What it weighs (it pulls on everything else, very slightly). */
  mass: number;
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
    maxSpeed: 14, accel: 6, mass: 60, detectRange: 400, faintRange: 950,
    instrument: 'spatial_analyzer', instrumentRange: 150, duration: 10, radius: 7,
  },
  parallax_scout: {
    maxSpeed: 26, accel: 14, mass: 12, detectRange: 160, faintRange: 0,
    instrument: 'projection', instrumentRange: 80, duration: 8, radius: 4,
  },
  flow_probe: {
    maxSpeed: 18, accel: 9, mass: 15, detectRange: 120, faintRange: 0,
    instrument: 'dynamics_probe', instrumentRange: 30, duration: 20, radius: 4.5,
  },
  anchor: {
    maxSpeed: 16, accel: 7, mass: 250, detectRange: 120, faintRange: 0,
    instrument: null, instrumentRange: 0, duration: 0, radius: 6,
  },
};

/**
 * The Anchor. A full charge holds a sighting's clock (time) for `drainSeconds`, and gives
 * `placeSeconds` of full thrust to hold it in place; an empty one refills in `rechargeSeconds`
 * while not holding, and it won't start with less than `minCharge`. It sits `standoff` beyond the
 * sighting's surface. Holding place it is a gravity tractor: its own mass (heavy, for its size)
 * pulls the sighting toward wherever it hovers, between `closest` and `farthest` beyond the
 * surface, to bring the sighting to rest in about `settle` seconds.
 */
export const ANCHOR = {
  drainSeconds: 120,
  placeSeconds: 60,
  rechargeSeconds: 240,
  minCharge: 0.1,
  standoff: 40,
  closest: 25,
  farthest: 400,
  settle: 10,
} as const;

export type Order =
  | { type: 'move'; target: Vec3 }
  /** `station` rides with the sighting: it is the sighting's position plus `offset`, every tick. */
  /** `pushedTicks`: ticks spent pulled off its station since the work began (gravity it couldn't hold against). */
  | { type: 'scan'; anomalyId: string; station: Vec3; offset: Vec3; phase: OrderPhase; ticks: number; depth: 'quick' | 'deep'; seconds: number; pushedTicks?: number }
  | { type: 'probe'; anomalyId: string; station: Vec3; offset: Vec3; phase: OrderPhase; ticks: number; partsBefore?: number[][]; series: number[]; pushedTicks?: number }
  /**
   * The Anchor with a sighting: to a station beside it (riding along), then holding its clock
   * (`time`) and its motion (`place`) while its charge lasts, or following it with both off.
   */
  | { type: 'stabilize'; anomalyId: string; station: Vec3; offset: Vec3; phase: OrderPhase; pushedTicks?: number; time: boolean; place: boolean }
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
      pushedTicks?: number;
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
  /** How much of its engines' thrust it spent last tick, 0..1 (against gravity and to steer). */
  strain?: number;
}

/** A ship farther than this from its station is off it: the work there suffers. */
export const OFF_STATION = 3;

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
 * Fly with the engines, in a vacuum and under gravity `g`: the engines give the change of
 * velocity wanted, less what gravity already gives, but never more than their thrust allows.
 * Gravity always acts in full, so a pull stronger than the engines carries the ship away.
 */
function thrust(u: Unit, want: Vec3, g: Vec3, dt: number): void {
  const s = UNIT_STATS[u.kind];
  const engines = limit(sub3(scale3(want, 1 / dt), g), s.accel);
  u.strain = round4(len3(engines) / s.accel);
  u.vel = add3(u.vel, scale3(add3(engines, g), dt));
  u.pos = add3(u.pos, scale3(u.vel, dt));
}

const round4 = (x: number) => Math.round(x * 1e4) / 1e4;

/**
 * Steer toward a point with arrival braking (the ship turns its thrust round to stop: nothing
 * slows it for free). A moving point (a station beside a moving sighting) passes its velocity,
 * which the ship matches. Under gravity `g` the engines also hold against the pull. Returns true
 * once settled there, which takes engines strong enough to hold against the pull.
 */
export function steer(u: Unit, target: Vec3, dt: number, targetVel: Vec3 = [0, 0, 0], g: Vec3 = [0, 0, 0]): boolean {
  const s = UNIT_STATS[u.kind];
  const to = sub3(target, u.pos);
  const dist = len3(to);
  if (dist < 0.6 && len3(sub3(u.vel, targetVel)) < 1.5 && len3(g) <= s.accel) {
    u.pos = [...target];
    u.vel = [...targetVel];
    u.strain = round4(len3(g) / s.accel);
    return true;
  }
  // Plan to stop on the thrust that's left: a pull toward the target eats into braking, so the
  // ship comes in slower downhill (never planning on less than a quarter of its thrust).
  const downhill = Math.max(0, dot3(g, to) / Math.max(dist, 1e-9));
  const braking = Math.max(0.25 * s.accel, s.accel - downhill);
  const desiredSpeed = Math.min(s.maxSpeed, Math.sqrt(2 * braking * dist) * 0.9);
  const desired = add3(targetVel, scale3(to, desiredSpeed / Math.max(dist, 1e-9)));
  thrust(u, sub3(desired, u.vel), g, dt);
  face(u, dt);
  return false;
}

/** Come to rest and hold position (against gravity `g`, as far as the engines can). */
export function brake(u: Unit, dt: number, g: Vec3 = [0, 0, 0]): void {
  thrust(u, scale3(u.vel, -1), g, dt);
  if (len3(u.vel) < 0.05 && len3(g) === 0) u.vel = [0, 0, 0];
}
