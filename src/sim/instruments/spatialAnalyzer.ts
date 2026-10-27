import { covariance, matVec, symmetricEigen } from '../math/linalg';
import { subN } from '../math/vec';
import type { AnomalyModel } from '../anomalies/spec';
import type { Rng } from '../rng';

/** The analyzer measures in a fixed 8-dimensional sensor space; objects occupy a subspace of it. */
export const SENSOR_DIM = 8;
/** Relative eigenvalue above which a direction counts as occupied. */
export const DIMENSION_THRESHOLD = 1e-2;

export interface SpatialReading {
  eigenvalues: number[];
  dimension: number;
  threshold: number;
}

/**
 * Sample the object's cloud through its sensor-space embedding with quality-dependent noise,
 * then count the principal directions that carry variance.
 */
export function runSpatialAnalyzer(model: AnomalyModel, embedding: number[][], quality: number, rng: Rng): SpatialReading {
  const sigma = model.scale * 0.004 * (2 - quality);
  const sensed = model.cloud().map((p) => {
    const s = matVec(embedding, subN(p, model.center));
    return s.map((x) => x + sigma * rng.normal());
  });
  const { values } = symmetricEigen(covariance(sensed));
  const max = Math.max(values[0], 1e-12);
  const rel = values.map((v) => Math.max(v, 0) / max);
  const dimension = rel.filter((v) => v > DIMENSION_THRESHOLD).length;
  return { eigenvalues: rel.map((v) => Number(v.toPrecision(4))), dimension, threshold: DIMENSION_THRESHOLD };
}
