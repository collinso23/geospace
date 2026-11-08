import type { LabBody } from '../../shared/lab';
import type { Vec3 } from '../../shared/protocol';
import { add3, cross3, dot3, len3, scale3, sub3 } from '../../sim/math/vec';
import { accelAt, type Laws } from '../../sim/physics';

// The force lab's orbit readout (dev only): where the selected body is headed about the body whose
// sphere of influence it is in, as if only those two existed. It is the textbook two-body answer
// (Kepler's orbits, from position and velocity with μ = G(M + m)), so it is an estimate: other
// bodies, and passing through one another, change what really happens. The readout says so.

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

/**
 * What `b` orbits: Laplace's sphere-of-influence test (*Mécanique céleste*), the one the textbook
 * radius a·(m/M)^(2/5) comes from. For each other sighting C at least as heavy as `b` (a lighter one
 * orbits `b`, not the other way round):
 * - **its hold:** C's pull on `b` less `b`'s on C, so the pull relative to C;
 * - **the disturbance:** how differently everything else pulls on `b` and on C. When the rest pull
 *   on both alike, the two fall together and the rest barely matters (the Sun on Earth and the Moon).
 *
 * C **holds** `b` when its hold beats the disturbance (about: `b` is inside C's Hill sphere). Of the
 * ones that hold it, the **centre** is the one with the largest hold ÷ disturbance (ties: the
 * stronger hold), so the Moon's is Earth though the Sun pulls on it about 2.2× harder. When none
 * holds it (it is the heaviest about, or falls through a crowd or toward a close pair, held by no
 * single body), the centre is the one pulling hardest, as the readout always used. **Hardest** is the
 * one whose own pull is strongest. Both use the sim's own gravity (the inside-ball law included).
 * Ships are never either: they fly on their engines, so neither this test nor Kepler's estimate
 * applies to them (their pull still counts in the disturbance). Null when no sighting pulls on it.
 */
export function orbitCentre(b: LabBody, bodies: readonly LabBody[], G: number): { centre: LabBody; hardest: LabBody; held: boolean } | null {
  const laws: Laws = { G, massScale: 0, c: Infinity };
  const on = (who: LabBody, from: readonly LabBody[]) => accelAt(who.pos, from, laws, { radius: who.radius });
  let centre: LabBody | null = null, hardest: LabBody | null = null;
  let best = 1, bestHold = 0, most = 0;
  for (const c of bodies) {
    if (c.id === b.id || c.kind !== 'anomaly' || !(c.mass > 0)) continue;
    const pull = len3(on(b, [c]));
    if (pull > most) (most = pull), (hardest = c);
    if (c.mass < b.mass) continue;
    const hold = len3(sub3(on(b, [c]), on(c, [b])));
    if (!(hold > 0)) continue;
    const rest = bodies.filter((x) => x.id !== b.id && x.id !== c.id);
    const disturbance = len3(sub3(on(b, rest), on(c, rest)));
    const ratio = disturbance > 0 ? hold / disturbance : Infinity;
    if (ratio > best || (ratio === best && hold > bestHold)) (best = ratio), (bestHold = hold), (centre = c);
  }
  if (!hardest) return null;
  return centre ? { centre, hardest, held: true } : { centre: hardest, hardest, held: false };
}

const dist = (x: number) => (x >= 1e5 ? x.toExponential(1) : x.toFixed(x < 10 ? 1 : 0));
const time = (s: number) => (s < 600 ? `${s.toFixed(0)} s` : s < 36_000 ? `${(s / 60).toFixed(1)} min` : `${(s / 3600).toFixed(1)} h`);

/** The readout's line for the selected body, in plain words, or null when nothing pulls on it. */
export function orbitLine(b: LabBody, bodies: readonly LabBody[], G: number): string | null {
  const found = orbitCentre(b, bodies, G);
  if (!found) return null;
  const o = found.centre;
  const est = twoBody(b, o, G);
  if (!est) return null;
  const only = '(as if only these two)';
  const inside = (yes: boolean) => (yes ? ' · it would pass inside it' : '');
  // Why this body, when another pulls harder.
  const why = found.hardest.id !== o.id ? ` · in ${o.label}’s sphere of influence (${found.hardest.label} pulls harder)` : '';
  switch (est.kind) {
    case 'inside':
      return `inside ${o.label}: no orbit estimate${why}`;
    case 'held':
      return `orbit about ${o.label} ${only}: held · one turn ${time(est.period)} · closest ${dist(est.closest)} · farthest ${dist(est.farthest)} · tilted ${est.tilt.toFixed(0)}°${inside(est.passesInside)}${why}`;
    case 'escaping':
      return `escaping ${o.label} ${only}: closest pass ${dist(est.closest)} · leaves at ${est.leaving.toFixed(2)} u/s · tilted ${est.tilt.toFixed(0)}°${inside(est.passesInside)}${why}`;
    case 'straight':
      return est.bound
        ? `falling straight through ${o.label} and back ${only}: out to ${dist(est.farthest)} each way${why}`
        : `flying straight past ${o.label} ${only}: leaves at ${est.leaving.toFixed(2)} u/s${why}`;
  }
}
