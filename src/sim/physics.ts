import type { Vec3 } from '../shared/protocol';
import { add3, cross3, dot3, len3, scale3, sub3 } from './math/vec';

/**
 * Real vacuum physics, Newtonian for now: everything with mass pulls everything else, bodies
 * coast, and nothing slows for free. Pure and deterministic: bodies are summed in the order
 * given. Nothing here knows about sectors, so the same rules hold anywhere; a sector only says
 * where its edge is, a soft wall that turns everything back (WALL).
 */
export interface Laws {
  /** Gravity's strength: the game's G. */
  G: number;
  /** Mass per unit of an anomaly's motion energy × size³ (see anomalyMass). */
  massScale: number;
  /** Light speed: Infinity in the game; finite only in the force lab's relativity preview. */
  c: number;
}

/** No gravity at all: the hand-placed test fixtures, where nothing moves unless sent. */
export const NO_GRAVITY: Laws = { G: 0, massScale: 0, c: Infinity };

export interface Body {
  id: string;
  pos: Vec3;
  vel: Vec3;
  mass: number;
  /** Inside this the body's pull falls toward its centre (a uniform ball). */
  radius: number;
  /** Its angular momentum, for the Spin preview (rigid shapes, finite light speed only). */
  spin?: Vec3;
}

const relativity = (laws: Laws) => Number.isFinite(laws.c) && laws.c > 0;

/** Who is being pulled: itself (never pulled by itself), its size, and how it moves (the Spin preview). */
export interface Receiver {
  exclude?: string;
  /** Its radius: two bodies that overlap pull each other by the inside-ball law of the larger. */
  radius?: number;
  vel?: Vec3;
  /** Bodies farther than this are skipped (Infinity in a sector; a chunked world will need less). */
  cutoff?: number;
}

/**
 * Gravity at a point from every body except `excludeId`: G·M/r² toward each. Inside a body
 * (r < R) the pull is G·M·r/R³, the inside of a uniform ball (Newton's shell theorem), so it is
 * continuous at the surface and zero at the centre.
 *
 * Action and reaction: for two bodies that overlap, the inside-ball law of the larger one sets the
 * pull both ways, so each pulls the other with equal and opposite force (a ship deep inside an
 * anomaly is pulled toward its centre, and pulls the anomaly back just as hard, which for a light
 * ship is next to nothing).
 */
export function accelAt(pos: Vec3, bodies: readonly Body[], laws: Laws, who: Receiver = {}): Vec3 {
  if (laws.G === 0) return [0, 0, 0];
  const { exclude, radius = 0, vel, cutoff = Infinity } = who;
  let ax = 0, ay = 0, az = 0;
  if (vel && relativity(laws)) {
    const s = spinPull(pos, vel, bodies, laws, exclude);
    ax += s[0];
    ay += s[1];
    az += s[2];
  }
  for (const b of bodies) {
    if (b.id === exclude || b.mass === 0) continue;
    const dx = b.pos[0] - pos[0], dy = b.pos[1] - pos[1], dz = b.pos[2] - pos[2];
    const r2 = dx * dx + dy * dy + dz * dz;
    if (r2 > cutoff * cutoff) continue;
    const R = Math.max(b.radius, radius, 1e-6);
    const r = Math.sqrt(r2);
    const k = (laws.G * b.mass) / (r >= R ? r2 * r : R * R * R);
    ax += k * dx;
    ay += k * dy;
    az += k * dz;
  }
  return [ax, ay, az];
}

/**
 * The Spin preview (frame-dragging; finite light speed only): a spinning mass drags moving things
 * sideways. The Lense–Thirring acceleration of general relativity's weak-field limit, as used in
 * satellite geodesy (IERS Conventions 2010, eq. 10.12 with γ = 1):
 *   a = (2G / (c² r³)) · [ (3/r²)(r × v)(r · J) + v × J ]
 * with r from the spinning body, v relative to it and J its angular momentum. It turns an
 * orbit's plane about J at 2GJ / (c² a³) (tested in lab/scenarios/lense-thirring.json).
 */
export function spinPull(pos: Vec3, vel: Vec3, bodies: readonly Body[], laws: Laws, excludeId?: string): Vec3 {
  let out: Vec3 = [0, 0, 0];
  for (const b of bodies) {
    if (b.id === excludeId || !b.spin) continue;
    const r = sub3(pos, b.pos);
    const d = Math.max(len3(r), b.radius);
    const v = sub3(vel, b.vel);
    const k = (2 * laws.G) / (laws.c * laws.c * d * d * d);
    const term = add3(scale3(cross3(r, v), (3 * dot3(r, b.spin)) / (d * d)), cross3(v, b.spin));
    out = add3(out, scale3(term, k));
  }
  return out;
}

/**
 * How deep a point sits in the gravity well (positive): Σ G·M/r, and G·M·(3R² − r²)/(2R³) inside
 * a body. Clocks deep in a well run slow (the lab's relativity preview).
 */
export function potentialAt(pos: Vec3, bodies: readonly Body[], laws: Laws, who: Receiver = {}): number {
  if (laws.G === 0) return 0;
  let phi = 0;
  for (const b of bodies) {
    if (b.id === who.exclude || b.mass === 0) continue;
    const r = Math.hypot(b.pos[0] - pos[0], b.pos[1] - pos[1], b.pos[2] - pos[2]);
    const R = Math.max(b.radius, who.radius ?? 0, 1e-6);
    phi += r >= R ? (laws.G * b.mass) / r : (laws.G * b.mass * (3 * R * R - r * r)) / (2 * R * R * R);
  }
  return phi;
}

/**
 * One step for bodies that move under gravity alone (sightings), by velocity Verlet: half a kick,
 * a drift, half a kick. It keeps orbits from creeping (energy stays bounded). `sources` pull on
 * them but are moved elsewhere (ships fly by thrust). Past `edge` the wall pushes them back.
 */
export function stepFree(bodies: Body[], sources: readonly Body[], laws: Laws, dt: number, edge = Infinity): void {
  const all = [...bodies, ...sources];
  const kick = (h: number) => {
    const a = bodies.map((b) => add3(accelAt(b.pos, all, laws, { exclude: b.id, radius: b.radius, vel: b.vel }), wallPush(b.pos, b.mass, edge)));
    bodies.forEach((b, i) => (b.vel = add3(b.vel, scale3(a[i], h))));
  };
  kick(dt / 2);
  for (const b of bodies) b.pos = add3(b.pos, scale3(b.vel, dt));
  kick(dt / 2);
}

/**
 * How fast a clock runs here, against one far away and at rest (finite light speed only; 1
 * otherwise): deep in a gravity well and moving fast, time passes slower. The weak-field form
 * √(1 − 2Φ/c² − v²/c²), floored at 5% so a clock never stops.
 */
export function clockRate(pos: Vec3, vel: Vec3, bodies: readonly Body[], laws: Laws, who: Receiver = {}): number {
  if (!relativity(laws)) return 1;
  const c2 = laws.c * laws.c;
  const phi = potentialAt(pos, bodies, laws, who);
  return Math.sqrt(Math.max(0.0025, 1 - (2 * phi) / c2 - dot3(vel, vel) / c2));
}

/**
 * What an anomaly weighs. Energy has weight (E = mc²): its mass is the energy of its own motion,
 * per unit size, times its size³ (how much of it there is), times one law. The whole object
 * counts, hidden directions included.
 */
export function anomalyMass(energy: number, size: number, laws: Laws): number {
  return laws.massScale * size * size * size * energy;
}

/**
 * The edge of the map: a soft wall that turns everything back. A spring (Hooke's law): past the
 * edge it pushes toward the centre with `stiffness` × the depth, so no energy is lost (the wall
 * stores it and gives it all back) and each body's bounce follows from its own weight: a heavier one
 * sinks deeper (about v·√(m/k) + onset/2) and takes longer to turn round (about π√(m/k)).
 *
 * Over its first `onset` units it stiffens smoothly from nothing. A push that starts at full
 * stiffness loses energy at the 0.1 s step (about 0.1% a bounce for the lightest cloud); this way
 * it keeps every sighting within 0.01%. Anything lighter than `lightest` meets it as if it
 * weighed that much (a softer wall for it), so no bounce is quicker than a tick can follow: a limit
 * of the step, not a law. Only weightless test bodies and the lab's extreme mass scales are that
 * light.
 */
export const WALL = { stiffness: 9, onset: 10, lightest: 1 } as const;

/** The wall's push (a force) at depth `d` past the edge. */
function wallForce(d: number): number {
  const { stiffness: k, onset: w } = WALL;
  if (d <= 0) return 0;
  return d < w ? (k * d * d) / (2 * w) : k * (d - w / 2);
}

/** The wall's acceleration on a body of this mass here: toward the centre, and none inside the edge. */
export function wallPush(pos: Vec3, mass: number, edge: number): Vec3 {
  if (!Number.isFinite(edge)) return [0, 0, 0];
  const r = len3(pos);
  const f = wallForce(r - edge);
  if (f === 0) return [0, 0, 0];
  return scale3(pos, -f / (Math.max(mass, WALL.lightest) * r));
}

/** The energy a body this deep past the edge has stored in the wall (all of it comes back as it leaves). */
export function wallEnergy(pos: Vec3, mass: number, edge: number): number {
  if (!Number.isFinite(edge)) return 0;
  const { stiffness: k, onset: w } = WALL;
  const d = len3(pos) - edge;
  const e = d <= 0 ? 0 : d < w ? (k * d * d * d) / (6 * w) : (k / 2) * (d - w / 2) ** 2 + (k * w * w) / 24;
  return e * Math.min(1, mass / WALL.lightest);
}

/** A point kept at least `margin` inside the edge: pulled straight in toward the centre if it lies beyond. */
export function insideEdge(pos: Vec3, edge: number, margin = 0): Vec3 {
  const r = len3(pos), most = Math.max(0, edge - margin);
  return r > most ? scale3(pos, most / r) : pos;
}
