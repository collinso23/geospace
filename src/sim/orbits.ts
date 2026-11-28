import type { Vec3 } from '../shared/protocol';
import { cross3, dot3, len3, sub3 } from './math/vec';
import { accelAt, layerFactor, type Laws } from './physics';

// What a body orbits, and what a sighting holds in orbit. Laplace's sphere-of-influence test, first
// the force lab's (its readout and Orbit edit, src/sim/labOrbit.ts), and since the refill (rules v43)
// the game's too: a sighting holding companions in a true orbit drains more slowly
// (design/done/GAME_01_REFILL_PLAN.md).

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

/** A body as the orbit test sees it: a sighting (`kind` 'anomaly') or a ship (its kind), by id. */
export interface CentreBody extends OrbitBody {
  id: string;
  kind: string;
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
export function orbitCentre<B extends CentreBody>(b: B, bodies: readonly B[], G: OrbitLaws): { centre: B; hardest: B; held: boolean } | null {
  const laws = orbitLaws(G);
  const on = (who: B, from: readonly B[]) => accelAt(who.pos, from, laws, { radius: who.radius, layer: who.layer });
  let centre: B | null = null, hardest: B | null = null;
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

/**
 * The companions each sighting holds in a true orbit, by id (the refill, rules v43). A companion is a
 * sighting with weight above zero whose centre it is by `orbitCentre` (held, weight above zero, in
 * the same layer), bound to it as a pair (½|Δv|² − G(M + m)/r below zero, r at least the centre's
 * radius), with the nearest point of that two-body orbit, a(1 − e), outside both radii. So a sighting
 * falling through it doesn't count, a negative weight neither holds nor is held, nothing counts across
 * the layers, and ships count only in the disturbance. Physics decides what is bound and in orbit;
 * what that does to a clock is a game rule. A sighting that could orbit nothing is skipped before the
 * full test, which changes no answer.
 */
export function companionsOf(bodies: readonly CentreBody[], G: OrbitLaws): Map<string, string[]> {
  const laws = orbitLaws(G);
  const held = new Map<string, string[]>();
  /** The two-body orbit of `b` about `c`: bound, and its nearest point outside both. */
  const inOrbit = (b: CentreBody, c: CentreBody): boolean => {
    const mu = pairMu(b, c, laws);
    if (!(mu > 0)) return false;
    const r = sub3(b.pos, c.pos), v = sub3(b.vel, c.vel);
    const d = len3(r);
    const E = 0.5 * dot3(v, v) - mu / Math.max(d, c.radius);
    if (!(E < 0)) return false;
    const h = len3(cross3(r, v));
    const e = Math.sqrt(Math.max(0, 1 + (2 * E * h * h) / (mu * mu)));
    return (-mu / (2 * E)) * (1 - e) > c.radius + b.radius;
  };
  const candidate = (b: CentreBody, c: CentreBody): boolean => c !== b && c.kind === 'anomaly' && c.mass > 0 && c.mass >= b.mass && c.layer === b.layer;
  for (const b of bodies) {
    if (b.kind !== 'anomaly' || !(b.mass > 0)) continue;
    if (!bodies.some((c) => candidate(b, c) && inOrbit(b, c))) continue;
    const oc = orbitCentre(b, bodies, G);
    if (!oc?.held || !candidate(b, oc.centre) || !inOrbit(b, oc.centre)) continue;
    held.set(oc.centre.id, [...(held.get(oc.centre.id) ?? []), b.id]);
  }
  return held;
}
