import type { Vec3 } from '../../shared/protocol';

// Hidden truth. An AnomalyDef lives only on the authoritative side; clients learn about
// it exclusively through instrument observations, and see the generator only after a
// rule classifies the anomaly.

export type GeneratorId = 'polytope24' | 'polytope16cell' | 'tesseract' | 'simplex5' | 'lorenz96' | 'torusFlow' | 'periodicOrbit';

export interface AnomalyDef {
  id: string;
  /** Neutral, player-facing name — must not leak the generator. */
  designation: string;
  generator: GeneratorId;
  params: Record<string, number>;
  pos: Vec3;
  radius: number;
}

export type StructureShape =
  | { kind: 'discrete'; vertices: number[][]; edges: [number, number][] }
  | { kind: 'continuous'; trail: number[][] };

/** A runnable mathematical object in Rⁿ. */
export interface AnomalyModel {
  readonly n: number;
  /** Model time units per game second. */
  readonly timeScale: number;
  /** Centre and radius used to normalize projections to unit size. */
  readonly center: number[];
  readonly scale: number;
  /** Advance by game time (records history where relevant). */
  advance(gameDt: number): void;
  /** Advance raw dynamics by model time (no history) — used by Lyapunov clones. */
  stepModel(modelDt: number): void;
  state(): number[];
  setState(s: number[]): void;
  clone(): AnomalyModel;
  /** Representative point cloud in Rⁿ (what the Spatial Analyzer samples). */
  cloud(): number[][];
  /** Index-stable parts; a rigid object preserves their pairwise distances. */
  parts(): number[][];
  structure(): StructureShape;
  /** The object's current representative state point in Rⁿ. */
  observable(): number[];
}

export interface GeneratorReveal {
  label: string;
  equation: string;
}
