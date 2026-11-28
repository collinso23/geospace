import type { Vec3 } from '../shared/protocol';
import { add3, cross3, dot3, len3, scale3, sub3 } from './math/vec';
import { layerFactor } from './physics';
import { orbitLaws, pairMu, pullingWeight, type OrbitBody, type OrbitLaws } from './orbits';

// The force lab's orbits (dev only): what a body orbits, and the velocity that circles it. Shared by
// the lab's Selected panel (its readout and the Orbit row's label) and the host, which works out an
// Orbit edit from the world as it stands when the edit applies, so the circle is exact while the
// world runs. What a body orbits is the sim's own (src/sim/orbits.ts), since the refill uses it too.

export { orbitCentre, orbitLaws, pairMu, pullingWeight, type CentreBody, type OrbitBody, type OrbitLaws } from './orbits';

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
