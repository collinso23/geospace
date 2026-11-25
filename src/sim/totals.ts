import type { Vec3 } from '../shared/protocol';
import { add3, len3, scale3 } from './math/vec';
import { internalEnergy, kineticEnergy, potentialAt, properVelocity, rimPotential, type Body } from './physics';
import type { World } from './world';

/**
 * What a world's sightings add up to (dev only: the force lab's scenario checks): their momentum
 * and their energy. Ships are left out: they fly by thrust, which keeps neither, so the book closes
 * only in a world where no ship pulls or is pulled.
 */
export interface Totals {
  /** Σ m·γv (m·v with no light speed). */
  momentum: Vec3;
  /** Their motion, every pull between two of them, the heat in their own motion, their height on the rim, and what left carried off. */
  energy: number;
  /**
   * How much there is to keep: the size of each sighting's momentum, and of each part of the energy
   * that changes hands (motion, pulls, the rim), added up. A matched pair of opposite weights
   * totals nothing, so a drift is judged against these, never against the totals themselves.
   */
  momentumScale: number;
  energyScale: number;
}

export function worldTotals(w: World): Totals {
  return layerTotals(w).all;
}

/** The totals of each layer's sightings, and of all of them, with the pulls between the layers, together. */
export type LayerTotals = Record<'real' | 'null' | 'all', Totals>;

/**
 * Each layer's sightings on their own (their motion, heat and wall, and the pulls within the layer),
 * and all of them together, the pulls between the layers included (they belong to neither alone).
 */
export function layerTotals(w: World): LayerTotals {
  const c = w.laws.c;
  const live = w.anomalies.filter((a) => !a.faded);
  const bodies = w.sightingBodies();
  const empty = (): Totals => ({ momentum: [0, 0, 0], energy: 0, momentumScale: 0, energyScale: 0 });
  const out: LayerTotals = { real: empty(), null: empty(), all: empty() };
  const layerOf = (b: Body) => (b.layer === 'null' ? out.null : out.real);
  const rim = w.rim();
  // What sightings that left the galaxy carried off (build order step 10a): still on the books.
  for (const [k, book] of [['real', w.carriedOff.real], ['null', w.carriedOff.null]] as const)
    for (const t of [out.all, out[k]]) {
      t.momentum = add3(t.momentum, book.momentum);
      t.energy += book.energy;
    }
  out.all.energy += w.carriedOff.cross;
  live.forEach((an, i) => {
    const b = bodies[i];
    const own = layerOf(b);
    const p = scale3(properVelocity(b.vel, c), b.mass);
    const motion = kineticEnergy(b.mass, b.vel, c);
    const wall = b.mass * rimPotential(b.pos, rim);
    const heat = internalEnergy({ mass: an.mass, size: an.def.size ?? an.def.radius, energy: an.meanEnergy, pace: an.pace, rest: an.restMass });
    for (const t of [out.all, own]) {
      t.momentum = add3(t.momentum, p);
      t.momentumScale += len3(p);
      t.energy += motion + wall + heat;
      t.energyScale += Math.abs(motion) + Math.abs(wall);
    }
    // Each pair once: the pull between two is minus one's weight × the well the other makes where it is.
    for (let j = i + 1; j < bodies.length; j++) {
      const pull = -b.mass * potentialAt(b.pos, [bodies[j]], w.laws, { radius: b.radius, layer: b.layer });
      for (const t of layerOf(bodies[j]) === own ? [out.all, own] : [out.all]) {
        t.energy += pull;
        t.energyScale += Math.abs(pull);
      }
    }
  });
  return out;
}
