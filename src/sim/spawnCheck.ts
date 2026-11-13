import { createModel } from './anomalies/create';
import type { AnomalyDef } from './anomalies/spec';
import { flowProblem, judgeFlow } from './flowJudge';
import { viewIsClear } from './instruments/projection';
import { SENSOR_DIM } from './instruments/spatialAnalyzer';
import { identity } from './math/linalg';
import type { RecipeEntry } from './recipe';
import type { Rng } from './rng';

// The check at spawn: a drawn object can be sighted only if the game can read it. It must hold
// together, move (so it has weight), span no more directions than the sensor hears, and show a
// clear view from some angle. A recipe entry marked hard is let be on that last count, like the
// 600-cell, whose shadows are crowded from every side. An entry may ask more: a flow that is chaos
// (or calm) at every moment it could be watched, read cleanly by every instrument
// (src/sim/flowJudge.ts), a weight within a reach, and clear views about as common as the rest's.

/** Below this motion energy it barely moves, and weighs almost nothing. */
export const ENERGY_FLOOR = 1e-4;
/** How many angles the check tries for a clear view (unless its entry asks for more). */
export const CHECK_VIEWS = 24;

/** What an entry asks of its objects beyond holding together, moving and being seen. */
export type SpawnChecks = Pick<RecipeEntry, 'hard' | 'want' | 'clearShare' | 'clearViews' | 'energy'>;

/** Why a drawn object can't be sighted, in plain words; null when it can. */
export function spawnProblem(def: Pick<AnomalyDef, 'id' | 'generator' | 'params' | 'radius'>, rng: Rng, check: SpawnChecks = {}): string | null {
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
  if (check.want) {
    // Most draws are plainly not the wanted kind at a glance, and cost little; only the rest are watched ahead.
    const j = judgeFlow(model, check.want);
    const problem = flowProblem(j, check.want);
    if (problem) return problem;
    if (check.energy) {
      const mean = j.energies.reduce((s, e) => s + e, 0) / j.energies.length;
      if (mean < check.energy[0]) return 'it weighs less than its entry allows';
      if (mean > check.energy[1]) return 'it weighs more than its entry allows';
    }
  }
  if (check.hard) return null;
  const frame = identity(model.n);
  const views = check.clearViews ?? CHECK_VIEWS;
  let clear = 0;
  for (let k = 0; k < views; k++) {
    const view = { azimuth: rng.range(-Math.PI, Math.PI), elevation: rng.range(-1.4, 1.4), roll: rng.range(-Math.PI, Math.PI) };
    if (viewIsClear(model, frame, view)) {
      if (!check.clearShare) return null;
      clear++;
    }
  }
  if (!check.clearShare) return `no clear view from ${views} angles`;
  if (clear < check.clearShare[0] * views) return `clear from too few angles (${clear} of ${views})`;
  if (clear > check.clearShare[1] * views) return `clear from too many angles (${clear} of ${views})`;
  return null;
}
