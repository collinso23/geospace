import type { Vec3 } from '../shared/protocol';
import { add3, len3, scale3 } from './math/vec';
import { internalEnergy, kineticEnergy, potentialAt, properVelocity, wallEnergy } from './physics';
import type { World } from './world';

/**
 * What a world's sightings add up to (dev only: the force lab's scenario checks): their momentum
 * and their energy. Ships are left out: they fly by thrust, which keeps neither, so the book closes
 * only in a world where no ship pulls or is pulled.
 */
export interface Totals {
  /** Σ m·γv (m·v with no light speed). */
  momentum: Vec3;
  /** Their motion, every pull between two of them, the heat in their own motion, and what the edge's wall holds. */
  energy: number;
  /**
   * How much there is to keep: the size of each sighting's momentum, and of each part of the energy
   * that changes hands (motion, pulls, the wall), added up. A matched pair of opposite weights
   * totals nothing, so a drift is judged against these, never against the totals themselves.
   */
  momentumScale: number;
  energyScale: number;
}

export function worldTotals(w: World): Totals {
  const c = w.laws.c;
  const live = w.anomalies.filter((a) => !a.faded);
  const bodies = w.sightingBodies();
  let momentum: Vec3 = [0, 0, 0];
  let energy = 0, momentumScale = 0, energyScale = 0;
  live.forEach((an, i) => {
    const b = bodies[i];
    const p = scale3(properVelocity(b.vel, c), b.mass);
    momentum = add3(momentum, p);
    momentumScale += len3(p);
    const motion = kineticEnergy(b.mass, b.vel, c);
    const wall = wallEnergy(b.pos, b.mass, w.edge);
    const heat = internalEnergy({ mass: an.mass, size: an.def.size ?? an.def.radius, energy: an.meanEnergy, pace: an.pace, rest: an.restMass });
    energy += motion + wall + heat;
    energyScale += Math.abs(motion) + Math.abs(wall);
    // Each pair once: the pull between two is minus one's weight × the well the other makes where it is.
    for (let j = i + 1; j < bodies.length; j++) {
      const pull = -b.mass * potentialAt(b.pos, [bodies[j]], w.laws, { radius: b.radius, layer: b.layer });
      energy += pull;
      energyScale += Math.abs(pull);
    }
  });
  return { momentum, energy, momentumScale, energyScale };
}
