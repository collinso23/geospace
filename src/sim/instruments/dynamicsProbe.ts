import type { DynamicsRegime } from '../../shared/protocol';
import { distN, normN, round } from '../math/vec';
import type { AnomalyModel } from '../anomalies/spec';
import type { Rng } from '../rng';
import { log } from '../math/strict';

const EPS = 1e-8;

/** Where the Flow Probe works from: this far beyond the surface. */
export const PROBE = { standoff: 15 } as const;

function perturbed(model: AnomalyModel): AnomalyModel {
  const twin = model.clone();
  const s = twin.state();
  // A fixed, generic perturbation direction keeps the estimate deterministic.
  const dir = s.map((_, i) => 1 / (i + 1.5));
  const l = normN(dir);
  twin.setState(s.map((x, i) => x + (EPS * dir[i]) / l));
  return twin;
}

/** Largest Lyapunov exponent by Benettin's twin-trajectory method (per unit model time). */
export function lyapunovBenettin(model: AnomalyModel, totalTime = 40, renormEvery = 0.5): number {
  const a = model.clone();
  const b = perturbed(model);
  const steps = Math.round(totalTime / renormEvery);
  let sum = 0;
  for (let k = 0; k < steps; k++) {
    a.stepModel(renormEvery);
    b.stepModel(renormEvery);
    const sa = a.state(), sb = b.state();
    const d = Math.max(distN(sa, sb), 1e-300);
    sum += log(d / EPS);
    b.setState(sa.map((x, i) => x + ((sb[i] - x) * EPS) / d));
  }
  return sum / (steps * renormEvery);
}

/** Un-renormalized separation of two nearby twins: the plate's divergence curve. */
export function divergenceCurve(model: AnomalyModel, totalTime = 12, sampleEvery = 0.25): { t: number[]; logDelta: number[] } {
  const a = model.clone();
  const b = perturbed(model);
  const t: number[] = [0];
  const logDelta: number[] = [0];
  const steps = Math.round(totalTime / sampleEvery);
  for (let k = 1; k <= steps; k++) {
    a.stepModel(sampleEvery);
    b.stepModel(sampleEvery);
    t.push(round(k * sampleEvery, 3));
    logDelta.push(round(log(Math.max(distN(a.state(), b.state()), 1e-300) / EPS), 4));
  }
  return { t, logDelta };
}

/** Largest relative change in pairwise distances among index-stable parts. 0 = rigid. */
export function rigidity(before: number[][], after: number[][]): number {
  let maxChange = 0, sum = 0, count = 0;
  for (let i = 0; i < before.length; i++)
    for (let j = i + 1; j < before.length; j++) {
      const d0 = distN(before[i], before[j]);
      const d1 = distN(after[i], after[j]);
      maxChange = Math.max(maxChange, Math.abs(d1 - d0));
      sum += d0;
      count++;
    }
  return count ? maxChange / (sum / count) : 0;
}

/**
 * How much the energy of its motion swings through a watch: the 95th over the 5th percentile of
 * what was sampled (1 for motion that never changes). What it weighs follows its long-run average
 * instead, so its weight holds steady however much this swings.
 */
export function energySwing(samples: readonly number[]): number {
  if (samples.length < 2) return 1;
  const s = [...samples].sort((a, b) => a - b);
  const at = (q: number) => s[Math.min(s.length - 1, Math.floor(q * s.length))];
  const hi = at(0.95), lo = at(0.05);
  if (!(hi > 0)) return 1;
  return Math.min(999, Math.max(1, round(hi / Math.max(lo, hi * 1e-6), 2)));
}

export interface DynamicsReading {
  lambda: number;
  lambdaSigma: number;
  regime: DynamicsRegime;
  rigidity: number;
  rigid: boolean;
  divergence: { t: number[]; logDelta: number[] };
}

export function measureDynamics(
  model: AnomalyModel,
  partsBefore: number[][],
  quality: number,
  rng: Rng,
): DynamicsReading {
  const lambdaSigma = 0.03 * (2 - quality);
  const lambda = lyapunovBenettin(model) + lambdaSigma * rng.normal();
  let regime: DynamicsRegime = 'ambiguous';
  if (lambda > 4 * lambdaSigma) regime = 'chaotic';
  else if (Math.abs(lambda) < 3 * lambdaSigma) regime = 'neutral';
  const r = rigidity(partsBefore, model.parts()) + Math.abs(0.005 * (2 - quality) * rng.normal());
  return {
    lambda: round(lambda, 4),
    lambdaSigma: round(lambdaSigma, 4),
    regime,
    rigidity: round(r, 4),
    rigid: r < 0.05,
    divergence: divergenceCurve(model),
  };
}
