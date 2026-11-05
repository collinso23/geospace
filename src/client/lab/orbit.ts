import type { LabBody } from '../../shared/lab';
import type { Vec3 } from '../../shared/protocol';
import { add3, cross3, dot3, len3, scale3, sub3 } from '../../sim/math/vec';

// The force lab's orbit readout (dev only): where the selected body is headed about the body that
// pulls on it hardest, as if only those two existed. It is the textbook two-body answer (Kepler's
// orbits, from position and velocity with μ = G(M + m)), so it is an estimate: other bodies, and
// passing through one another, change what really happens. The readout says so.

export interface OrbitBody {
  pos: Vec3;
  vel: Vec3;
  mass: number;
  radius: number;
}

export type OrbitEstimate =
  /** Overlapping the other body: its pull there is the inside-ball law, not Kepler's. */
  | { kind: 'inside' }
  /** A closed orbit. Distances are between the centres; tilt is the orbit's plane against flat, in degrees. */
  | { kind: 'held'; period: number; closest: number; farthest: number; tilt: number; passesInside: boolean }
  /** Fast enough to leave for good, at `leaving` units a second once far away. */
  | { kind: 'escaping'; closest: number; leaving: number; tilt: number; passesInside: boolean }
  /** Moving straight toward or away from it (no sideways motion): no plane to speak of. */
  | { kind: 'straight'; bound: boolean; farthest: number; leaving: number };

/** `b`'s path about `o` as if only these two existed. Null when nothing pulls (G or both masses zero). */
export function twoBody(b: OrbitBody, o: OrbitBody, G: number): OrbitEstimate | null {
  const r = sub3(b.pos, o.pos);
  const v = sub3(b.vel, o.vel);
  const d = len3(r);
  const overlap = Math.max(b.radius, o.radius);
  if (d < overlap) return { kind: 'inside' };
  const mu = G * (b.mass + o.mass);
  if (!(mu > 0)) return null;
  const v2 = dot3(v, v);
  const energy = v2 / 2 - mu / d;
  const h = cross3(r, v);
  const hl = len3(h);
  const leaving = energy >= 0 ? Math.sqrt(2 * energy) : 0;
  // Next to no sideways motion: a straight fall (or flight) along the line between them.
  if (hl <= 1e-6 * d * Math.sqrt(v2 + mu / d)) return { kind: 'straight', bound: energy < 0, farthest: energy < 0 ? mu / -energy : Infinity, leaving };
  // The eccentricity vector, and the semi-latus rectum p = h²/μ: closest = p/(1+e), farthest = p/(1−e).
  const e = len3(scale3(sub3(scale3(r, v2 - mu / d), scale3(v, dot3(r, v))), 1 / mu));
  const p = (hl * hl) / mu;
  const closest = p / (1 + e);
  const tilt = (Math.acos(Math.min(1, Math.abs(h[1]) / hl)) * 180) / Math.PI;
  const passesInside = closest < overlap;
  if (energy < 0) {
    const a = -mu / (2 * energy);
    return { kind: 'held', period: 2 * Math.PI * Math.sqrt((a * a * a) / mu), closest, farthest: p / (1 - e), tilt, passesInside };
  }
  return { kind: 'escaping', closest, leaving, tilt, passesInside };
}

/**
 * The velocity that puts `b` on a circular orbit about `o` (the lab's Orbit buttons): a relative
 * speed of √(G(M + m)/r) (both masses: the two circle their shared centre), across the line between
 * them. An orbit's plane always holds that line, so the only choice is which way across it the body
 * sets off. **Flat:** sideways along the ground (r × up), the most level orbit through that line.
 * **Upright:** the part of straight up that lies across the line, so the orbit is the vertical one
 * through the two. Neither depends on the camera. A reason instead when there is no such orbit.
 */
export function circularOrbit(b: OrbitBody, o: OrbitBody, G: number, plane: 'flat' | 'upright'): Vec3 | string {
  const r = sub3(b.pos, o.pos);
  const d = len3(r);
  if (!(d > 0)) return 'it sits at the very centre of it';
  const mu = G * (b.mass + o.mass);
  if (!(mu > 0)) return 'nothing pulls (G, or both weights, are zero)';
  let across: Vec3;
  if (plane === 'flat') {
    across = cross3(r, [0, 1, 0]);
    if (len3(across) < 0.05 * d) return 'it sits straight above or below, so no orbit through it can be flat: use Orbit upright';
  } else {
    /** `u` less its part along the line. */
    const off = (u: Vec3) => sub3(u, scale3(r, dot3(u, r) / (d * d)));
    across = off([0, 1, 0]);
    // Straight above or below: every orbit through the line is upright; it sets off along x.
    if (len3(across) < 0.05) across = off([1, 0, 0]);
  }
  return add3(o.vel, scale3(across, Math.sqrt(mu / d) / len3(across)));
}

/** The body pulling hardest on `b` (G·M/r²), other than itself. */
export function strongestPull(b: LabBody, bodies: readonly LabBody[]): LabBody | null {
  let best: LabBody | null = null;
  let most = 0;
  for (const o of bodies) {
    if (o.id === b.id || o.mass <= 0) continue;
    const d2 = Math.max(dot3(sub3(o.pos, b.pos), sub3(o.pos, b.pos)), 1e-9);
    if (o.mass / d2 > most) (most = o.mass / d2), (best = o);
  }
  return best;
}

const dist = (x: number) => (x >= 1e5 ? x.toExponential(1) : x.toFixed(x < 10 ? 1 : 0));
const time = (s: number) => (s < 600 ? `${s.toFixed(0)} s` : s < 36_000 ? `${(s / 60).toFixed(1)} min` : `${(s / 3600).toFixed(1)} h`);

/** The readout's line for the selected body, in plain words, or null when nothing pulls on it. */
export function orbitLine(b: LabBody, bodies: readonly LabBody[], G: number): string | null {
  const o = strongestPull(b, bodies);
  if (!o) return null;
  const est = twoBody(b, o, G);
  if (!est) return null;
  const only = '(as if only these two)';
  const inside = (yes: boolean) => (yes ? ' · it would pass inside it' : '');
  switch (est.kind) {
    case 'inside':
      return `inside ${o.label}: no orbit estimate`;
    case 'held':
      return `orbit about ${o.label} ${only}: held · one turn ${time(est.period)} · closest ${dist(est.closest)} · farthest ${dist(est.farthest)} · tilted ${est.tilt.toFixed(0)}°${inside(est.passesInside)}`;
    case 'escaping':
      return `escaping ${o.label} ${only}: closest pass ${dist(est.closest)} · leaves at ${est.leaving.toFixed(2)} u/s · tilted ${est.tilt.toFixed(0)}°${inside(est.passesInside)}`;
    case 'straight':
      return est.bound
        ? `falling straight through ${o.label} and back ${only}: out to ${dist(est.farthest)} each way`
        : `flying straight past ${o.label} ${only}: leaves at ${est.leaving.toFixed(2)} u/s`;
  }
}
