import { createModel } from './anomalies/create';
import type { AnomalyDef } from './anomalies/spec';
import { CLEAR, viewClarityOf } from './instruments/projection';
import { SENSOR_DIM } from './instruments/spatialAnalyzer';
import { identity } from './math/linalg';
import type { Rng } from './rng';

// The check at spawn: a drawn object can be sighted only if the game can read it. It must hold
// together, move (so it has weight), span no more directions than the sensor hears, and show a
// clear view from some angle. A recipe entry marked hard is let be on that last count, like the
// 600-cell, whose shadows are crowded from every side.

/** Below this motion energy it barely moves, and weighs almost nothing. */
export const ENERGY_FLOOR = 1e-4;
/** How many angles the check tries for a clear view. */
export const CHECK_VIEWS = 24;

/** Why a drawn object can't be sighted, in plain words; null when it can. */
export function spawnProblem(def: Pick<AnomalyDef, 'id' | 'generator' | 'params' | 'radius'>, rng: Rng, hard = false): string | null {
  let model;
  try {
    model = createModel({ ...def, pos: [0, 0, 0] });
  } catch (e) {
    return (e as Error).message;
  }
  if (!Number.isFinite(model.scale) || model.scale <= 0) return 'it has no extent';
  const energy = model.energy();
  if (!Number.isFinite(energy) || energy < ENERGY_FLOOR) return 'it barely moves';
  if (model.n > SENSOR_DIM) return `it spans ${model.n} directions, more than the sensor hears`;
  if (hard) return null;
  const frame = identity(model.n);
  for (let k = 0; k < CHECK_VIEWS; k++) {
    const view = { azimuth: rng.range(-Math.PI, Math.PI), elevation: rng.range(-1.4, 1.4), roll: rng.range(-Math.PI, Math.PI) };
    if (viewClarityOf(model, frame, view).clarity >= CLEAR) return null;
  }
  return `no clear view from ${CHECK_VIEWS} angles`;
}
