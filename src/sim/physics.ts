import type { Vec3 } from '../shared/protocol';
import { add3, scale3 } from './math/vec';

/**
 * Real vacuum physics, Newtonian for now: everything with mass pulls everything else, bodies
 * coast, and nothing slows for free. Pure and deterministic: bodies are summed in the order
 * given. Nothing here knows about sectors, so the same rules hold anywhere; a sector's edge is
 * the sector's own rule.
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
}

/**
 * Gravity at a point from every body except `excludeId`: G·M/r² toward each. Inside a body
 * (r < R) the pull is G·M·r/R³, the inside of a uniform ball (Newton's shell theorem), so it is
 * continuous at the surface and zero at the centre. Bodies farther than `cutoff` are skipped
 * (Infinity in a sector; a chunked world will need a finite one).
 */
export function accelAt(pos: Vec3, bodies: readonly Body[], laws: Laws, excludeId?: string, cutoff = Infinity): Vec3 {
  if (laws.G === 0) return [0, 0, 0];
  let ax = 0, ay = 0, az = 0;
  for (const b of bodies) {
    if (b.id === excludeId || b.mass === 0) continue;
    const dx = b.pos[0] - pos[0], dy = b.pos[1] - pos[1], dz = b.pos[2] - pos[2];
    const r2 = dx * dx + dy * dy + dz * dz;
    if (r2 > cutoff * cutoff) continue;
    const R = Math.max(b.radius, 1e-6);
    const r = Math.sqrt(r2);
    const k = (laws.G * b.mass) / (r >= R ? r2 * r : R * R * R);
    ax += k * dx;
    ay += k * dy;
    az += k * dz;
  }
  return [ax, ay, az];
}

/**
 * How deep a point sits in the gravity well (positive): Σ G·M/r, and G·M·(3R² − r²)/(2R³) inside
 * a body. Clocks deep in a well run slow (the lab's relativity preview).
 */
export function potentialAt(pos: Vec3, bodies: readonly Body[], laws: Laws, excludeId?: string): number {
  if (laws.G === 0) return 0;
  let phi = 0;
  for (const b of bodies) {
    if (b.id === excludeId || b.mass === 0) continue;
    const r = Math.hypot(b.pos[0] - pos[0], b.pos[1] - pos[1], b.pos[2] - pos[2]);
    const R = Math.max(b.radius, 1e-6);
    phi += r >= R ? (laws.G * b.mass) / r : (laws.G * b.mass * (3 * R * R - r * r)) / (2 * R * R * R);
  }
  return phi;
}

/**
 * One step for bodies that move under gravity alone (sightings), by velocity Verlet: half a kick,
 * a drift, half a kick. It keeps orbits from creeping (energy stays bounded). `sources` pull on
 * them but are moved elsewhere (ships fly by thrust).
 */
export function stepFree(bodies: Body[], sources: readonly Body[], laws: Laws, dt: number): void {
  const all = [...bodies, ...sources];
  const kick = (h: number) => {
    const a = bodies.map((b) => accelAt(b.pos, all, laws, b.id));
    bodies.forEach((b, i) => (b.vel = add3(b.vel, scale3(a[i], h))));
  };
  kick(dt / 2);
  for (const b of bodies) b.pos = add3(b.pos, scale3(b.vel, dt));
  kick(dt / 2);
}

/**
 * What an anomaly weighs. Energy has weight (E = mc²): its mass is the energy of its own motion,
 * per unit size, times its size³ (how much of it there is), times one law. The whole object
 * counts, hidden directions included.
 */
export function anomalyMass(energy: number, size: number, laws: Laws): number {
  return laws.massScale * size * size * size * energy;
}
