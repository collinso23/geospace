import type { LabBody } from '../../shared/lab';
import { orbitCentre, orbitLaws, pairMu, pullingWeight, type OrbitBody, type OrbitLaws } from '../../sim/labOrbit';
import { cross3, dot3, len3, scale3, sub3 } from '../../sim/math/vec';

export { circularOrbit, orbitCentre, type OrbitBody, type OrbitLaws } from '../../sim/labOrbit';

// The force lab's orbit readout (dev only): where the selected body is headed about the body whose
// sphere of influence it is in, as if only those two existed. It is the textbook two-body answer
// (Kepler's orbits, from position and velocity with μ = G(M + m)), so it is an estimate: other
// bodies, and passing through one another, change what really happens. The readout says so.

export type OrbitEstimate =
  /** Overlapping the other body: its pull there is the inside-ball law, not Kepler's. */
  | { kind: 'inside' }
  /** A closed orbit. Distances are between the centres; tilt is the orbit's plane against flat, in degrees. */
  | { kind: 'held'; period: number; closest: number; farthest: number; tilt: number; passesInside: boolean }
  /** Fast enough to leave for good, at `leaving` units a second once far away. */
  | { kind: 'escaping'; closest: number; leaving: number; tilt: number; passesInside: boolean }
  /** Moving straight toward or away from it (no sideways motion): no plane to speak of. */
  | { kind: 'straight'; bound: boolean; farthest: number; leaving: number };

/** `b`'s path about `o` as if only these two existed. Null when nothing pulls (G or both masses zero), or the pair pushes apart. */
export function twoBody(b: OrbitBody, o: OrbitBody, G: OrbitLaws): OrbitEstimate | null {
  const r = sub3(b.pos, o.pos);
  const v = sub3(b.vel, o.vel);
  const d = len3(r);
  const overlap = Math.max(b.radius, o.radius);
  if (d < overlap) return { kind: 'inside' };
  const mu = pairMu(b, o, orbitLaws(G));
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

const dist = (x: number) => (x >= 1e5 ? x.toExponential(1) : x.toFixed(x < 10 ? 1 : 0));
const time = (s: number) => (s < 600 ? `${s.toFixed(0)} s` : s < 36_000 ? `${(s / 60).toFixed(1)} min` : `${(s / 3600).toFixed(1)} h`);

/** The readout's line for the selected body, in plain words, or null when nothing pulls on it. */
export function orbitLine(b: LabBody, bodies: readonly LabBody[], G: OrbitLaws): string | null {
  const found = orbitCentre(b, bodies, G);
  if (!found) return null;
  const o = found.centre;
  const laws = orbitLaws(G);
  // What pushes it is never orbited (build order step 9), nor a partner it pushes as hard as it is pulled.
  if (pullingWeight(b, o, laws) < 0) return `pushed away by ${o.label}: nothing orbits what pushes it`;
  const est = twoBody(b, o, G);
  if (!est) return pullingWeight(b, o, laws) > 0 && laws.G > 0 ? `no orbit about ${o.label}: it pushes ${o.label} away at least as hard as it is pulled` : null;
  const only = '(as if only these two)';
  const inside = (yes: boolean) => (yes ? ' · it would pass inside it' : '');
  // Why this body, when another pulls (or pushes) harder.
  const why = found.hardest.id !== o.id ? ` · in ${o.label}’s sphere of influence (${found.hardest.label} ${pullingWeight(b, found.hardest, laws) < 0 ? 'pushes' : 'pulls'} harder)` : '';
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
