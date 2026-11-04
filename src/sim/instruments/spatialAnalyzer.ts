import { covariance, matVec, symmetricEigen } from '../math/linalg';
import { round, subN } from '../math/vec';
import type { AnomalyModel } from '../anomalies/spec';
import type { Rng } from '../rng';

/** The analyzer measures in a fixed 8-dimensional sensor space; objects occupy a subspace of it. */
export const SENSOR_DIM = 8;
/** Best possible sensitivity: a direction carrying this share of the strongest one's variance. */
export const DIMENSION_THRESHOLD = 1e-2;
/** Sensor noise, relative to the object's strongest direction. */
const NOISE = 0.045;
/** A direction must stand this far above the noise variance to be told from noise. */
const NOISE_MARGIN = 9;
/**
 * An unheard direction louder than this share of the bar is at the edge of hearing: something is
 * there, but it can't be told from noise, so the count may be one short. Pure sensor noise stays
 * near 0.1% of the strongest direction; a faint direction drifting in step with the others over
 * the listening window shows from about 0.4%. The edge sits between them (0.25% at full
 * sensitivity).
 */
const EDGE_SHARE = 0.25;

export type ScanDepth = 'quick' | 'deep';

/** Quick scans are short and from standoff; deep scans come close and listen longer. */
export const SCAN_MODES: Record<ScanDepth, { standoff: number; seconds: number }> = {
  quick: { standoff: 90, seconds: 10 },
  deep: { standoff: 30, seconds: 25 },
};

export interface SpatialReading {
  eigenvalues: number[];
  dimension: number;
  /** The threshold actually achieved: faint directions below it could not be heard. */
  threshold: number;
  /** True when the scan reached the instrument's best sensitivity. */
  fullSensitivity: boolean;
  /** An unheard direction sat at the edge of hearing: the count may be one short. */
  atEdge: boolean;
  /**
   * Its edge of hearing is fine enough that any direction of the best sensitivity's share or more
   * would have shown there. With nothing at the edge, such a direction is ruled out even when
   * the scan was too noisy to count it: ruling out is easier than hearing.
   */
  rulesOut: boolean;
}

/**
 * Sample the object's cloud through its sensor-space embedding with noise that falls with
 * proximity and listening time, then count the directions that stand clear of the noise.
 * A noisy scan can't hear a faint direction — it undercounts, honestly, and says so.
 */
export function runSpatialAnalyzer(model: AnomalyModel, embedding: number[][], quality: number, seconds: number, rng: Rng): SpatialReading {
  const clean = model.cloud().map((p) => matVec(embedding, subN(p, model.center)));
  const top = symmetricEigen(covariance(clean)).values[0];
  const sigma = Math.sqrt(top) * NOISE * (2 - quality) * Math.sqrt(10 / seconds);
  const sensed = clean.map((s) => s.map((x) => x + sigma * rng.normal()));
  const { values } = symmetricEigen(covariance(sensed));
  const max = Math.max(values[0], 1e-12);
  const rel = values.map((v) => Math.max(v, 0) / max);
  const threshold = Math.max(DIMENSION_THRESHOLD, (NOISE_MARGIN * sigma * sigma) / max);
  const unheard = rel.filter((v) => v <= threshold);
  return {
    eigenvalues: rel.map((v) => Number(v.toPrecision(4))),
    dimension: rel.length - unheard.length,
    threshold: round(threshold, 5),
    fullSensitivity: threshold <= DIMENSION_THRESHOLD * 1.0001,
    atEdge: unheard.some((v) => v > threshold * EDGE_SHARE),
    rulesOut: threshold * EDGE_SHARE <= DIMENSION_THRESHOLD * 1.0001,
  };
}
