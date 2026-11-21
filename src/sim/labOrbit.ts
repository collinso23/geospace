import type { LabBody } from '../shared/lab';
import type { Vec3 } from '../shared/protocol';
import { add3, cross3, dot3, len3, scale3, sub3 } from './math/vec';
import { accelAt, layerFactor, type Laws } from './physics';

// The force lab's orbits (dev only): what a body orbits, and the velocity that circles it. Shared by
// the lab's Selected panel (its readout and the Orbit row's label) and the host, which works out an
// Orbit edit from the world as it stands when the edit applies, so the circle is exact while the
// world runs.

export interface OrbitBody {
  pos: Vec3;
  vel: Vec3;
  mass: number;
  radius: number;
  /** Its layer (build order step 9): absent, Realspace. */
  layer?: 'null';
}

/** What an orbit needs of the laws: gravity's strength and the push between layers. A number is G alone. */
export type OrbitLaws = number | { G: number; cross?: number };

export const orbitLaws = (l: OrbitLaws): Laws => (typeof l === 'number' ? { G: l, massScale: 0, c: Infinity } : { G: l.G, massScale: 0, c: Infinity, ...(l.cross !== undefined ? { cross: l.cross } : {}) });

/** How `o` acts on `b`, as a weight: above zero it pulls, below zero it pushes (another layer, or a negative weight). */
export const pullingWeight = (b: OrbitBody, o: OrbitBody, laws: Laws): number => layerFactor(b.layer, o.layer, laws) * o.mass;

/** The pair's G·(M + m), counted as each acts on the other: above zero they can circle each other. */
export const pairMu = (b: OrbitBody, o: OrbitBody, laws: Laws): number => laws.G * layerFactor(b.layer, o.layer, laws) * (b.mass + o.mass);

/**
 * The velocity that puts `b` on a circular orbit about `o` (the lab's Orbit buttons): a relative
 * speed of √(G(M + m)/r) (both masses: the two circle their shared centre), across the line between
 * them. An orbit's plane always holds that line, so the only choice is which way across it the body
 * sets off. **Flat:** sideways along the ground (r × up), the most level orbit through that line.
 * **Upright:** the part of straight up that lies across the line, so the orbit is the vertical one
 * through the two. Neither depends on the camera. A reason instead when there is no such orbit:
 * nothing orbits what pushes it, and a negative weight that pushes as hard as it is pulled runs away
 * with its partner, or from it.
 */
export function circularOrbit(b: OrbitBody, o: OrbitBody, G: OrbitLaws, plane: 'flat' | 'upright'): Vec3 | string {
  const laws = orbitLaws(G);
  const r = sub3(b.pos, o.pos);
  const d = len3(r);
  if (!(d > 0)) return 'it sits at the very centre of it';
  const mu = pairMu(b, o, laws);
  if (laws.G > 0 && pullingWeight(b, o, laws) < 0) return 'it pushes, and nothing orbits what pushes it';
  if (laws.G > 0 && pullingWeight(b, o, laws) > 0 && !(mu > 0)) return 'this one pushes it away at least as hard as it is pulled: no orbit, they run away';
  if (laws.G > 0 && b.layer !== o.layer && layerFactor(b.layer, o.layer, laws) === 0) return 'nothing passes between the two layers (the push between them is 0)';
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
export function orbitCentre(b: LabBody, bodies: readonly LabBody[], G: OrbitLaws): { centre: LabBody; hardest: LabBody; held: boolean } | null {
  const laws = orbitLaws(G);
  const on = (who: LabBody, from: readonly LabBody[]) => accelAt(who.pos, from, laws, { radius: who.radius, layer: who.layer });
  let centre: LabBody | null = null, hardest: LabBody | null = null;
  let best = 1, bestHold = 0, most = 0;
  for (const c of bodies) {
    if (c.id === b.id || c.kind !== 'anomaly' || c.mass === 0) continue;
    // The hardest may push it (build order step 9); only what pulls it can hold it, and only one at least as heavy.
    const pull = len3(on(b, [c]));
    if (pull > most) (most = pull), (hardest = c);
    if (!(pullingWeight(b, c, laws) > 0) || Math.abs(c.mass) < Math.abs(b.mass)) continue;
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
