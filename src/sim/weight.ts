import { TICK_DT, TICK_HZ } from '../shared/version';
import { createModel } from './anomalies/create';
import type { AnomalyDef } from './anomalies/spec';

/** Seconds of its own motion an object's weight is averaged over. */
export const WEIGHT_WINDOW = 600;

const averages = new Map<string, number>();

/**
 * The energy of an object's own motion, averaged over its first WEIGHT_WINDOW seconds from its
 * starting state: what it weighs follows from this (physics.ts anomalyMass), so its weight holds
 * steady however its motion surges and ebbs, and every sighting of one object weighs the same (the
 * start is the object's, not the sighting's). Ten minutes puts a chaotic flow within 2–4% of its
 * average over hours. Motion whose energy never changes (rigid shapes, clouds) is found at once.
 * Cached by family and numbers.
 */
export function meanEnergy(def: Pick<AnomalyDef, 'generator' | 'params'>): number {
  const key = def.generator + JSON.stringify(def.params);
  let mean = averages.get(key);
  if (mean === undefined) {
    const model = createModel({ id: 'weight', generator: def.generator, params: def.params, pos: [0, 0, 0], radius: 1 });
    const ticks = WEIGHT_WINDOW * TICK_HZ;
    let sum = 0;
    let first = NaN;
    let still = true;
    for (let k = 0; k < ticks; k++) {
      model.advance(TICK_DT);
      const e = model.energy();
      sum += e;
      if (k === 0) first = e;
      else if (e !== first) still = false;
      // Unchanged for its first 10 s: its energy is fixed (a rigid turn), so the average is that.
      if (still && k === 10 * TICK_HZ) {
        sum = first * ticks;
        break;
      }
    }
    mean = sum / ticks;
    averages.set(key, mean);
  }
  return mean;
}
