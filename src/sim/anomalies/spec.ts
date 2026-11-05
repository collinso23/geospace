import type { Vec3 } from '../../shared/protocol';

// Hidden truth. An AnomalyDef lives only on the authoritative side; clients learn about
// it exclusively through instrument observations, and see the generator only after a
// rule classifies the anomaly.

export type GeneratorId = 'polytope24' | 'polytope16cell' | 'tesseract' | 'simplex5' | 'lorenz96' | 'torusFlow' | 'periodicOrbit';

export interface AnomalyDef {
  /** A sighting's id: fresh and non-sequential, so nothing ties two sightings of one thing together. */
  id: string;
  /** Hidden: which object this sighting is. Two sightings with one identity are the same thing seen twice. */
  identity?: string;
  generator: GeneratorId;
  params: Record<string, number>;
  pos: Vec3;
  /** How big this sighting appears in our space. */
  radius: number;
  /**
   * Hidden: the object's own size, the same for every sighting of it (its radius varies around
   * it). What the object weighs follows from this, so a recurrence weighs the same.
   */
  size?: number;
  /** Seconds of the object's own motion before the sector begins: where in its turning or flowing this sighting starts. */
  phase?: number;
  /** Hand-placed sightings (lab scenarios, tests): how it is moving at the start, and how long its clock lasts. */
  vel?: Vec3;
  life?: number;
  /** A lab world picked up again: what its clock began with, before the `life` it has left. */
  lifeMax?: number;
  /** A lab world picked up again: the sector's spawner made it (it counts toward the sightings alive). */
  spawned?: boolean;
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
  /**
   * The energy of its own motion: the mean of ½|v|² over its body, in its own units (its body
   * has size 1) per game second squared. Constant for motion that conserves energy; a forced,
   * damped flow's rises and falls. What it weighs follows from this (physics.ts anomalyMass).
   */
  energy(): number;
  /** How each of its parts moves, in its own units per game second (rigid shapes: the Spin preview). */
  partVelocities?(): number[][];
}

export interface GeneratorReveal {
  label: string;
  equation: string;
}
