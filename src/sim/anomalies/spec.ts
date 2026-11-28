import type { Vec3 } from '../../shared/protocol';

// Hidden truth. An AnomalyDef lives only on the authoritative side; clients learn about
// it exclusively through instrument observations, and see the generator only after a
// rule classifies the anomaly.

/** Every anomaly is a body of a rule family (src/sim/ruleFamilies.ts). */
export type GeneratorId = 'mirrorShape' | 'coupledRhythms' | 'ringFlow' | 'phaseFlow' | 'triadFlow' | 'settlingPoints' | 'shrinkingMaps';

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
   * it). What the object weighs follows from this, so a recurrence weighs the same (unless tides heat it).
   */
  size?: number;
  /** Seconds of the object's own motion before the sector begins: where in its turning or flowing this sighting starts. */
  phase?: number;
  /** The force lab changed its motion's rates (dev only; `params` holds the rates it has now). */
  motion?: AnomalyMotion;
  /** Hand-placed sightings (lab scenarios, tests): how it is moving at the start, and how long its clock lasts. */
  vel?: Vec3;
  life?: number;
  /** A lab world picked up again: what its clock began with, before the `life` it has left. */
  lifeMax?: number;
  /** A lab world picked up again: the sector's spawner made it (it counts toward the sightings alive). */
  spawned?: boolean;
  /**
   * Tides changed how fast its own motion runs: from each `step` of its motion on (0.1 s each,
   * counted as `phase` is), it runs at `pace`. A world picked up again replays them (createModel), so
   * it is exactly where it was. Absent: its pace is 1.
   */
  paces?: { step: number; pace: number }[];
  /**
   * Build order step 9: 'null' puts it in Nullspace, the hidden second layer whose sightings push
   * ours where ours pull (physics.ts Body.layer). Absent: Realspace. Hidden always: ships never find
   * it, it gives no faint signal, and no order reaches it.
   */
  layer?: 'null';
  /**
   * It weighs minus what its motion gives (a negative weight): placed in the force lab (build order
   * step 9), or one of the game's rare arrivals (step 10a, Part 4; Realspace only). Unlike a Nullspace
   * sighting it is in plain sight, in whichever layer it is. The sign is the sighting's, not its
   * object's: another sighting of the same object may weigh above zero.
   */
  negative?: true;
}

/**
 * A sighting's rate changes (the force lab, dev only): the rates it began with, and each change with
 * the step of its own motion (0.1 s each) when it was made, so a world picked up again replays them
 * exactly where they happened.
 */
export interface AnomalyMotion {
  start: Record<string, number>;
  edits: { step: number; params: Record<string, number> }[];
}

export type StructureShape =
  | { kind: 'discrete'; vertices: number[][]; edges: [number, number][] }
  | { kind: 'continuous'; trail: number[][] }
  /**
   * A cloud of points made by shrinking maps: `part` says which map made each point (the first copy
   * of the whole it lies in), `parts` how many maps there are, `ratio` each copy's size against the
   * whole's. Hidden: only what a view shows of them leaves the sim.
   */
  | { kind: 'cloud'; points: number[][]; part: number[]; parts: number; ratio: number };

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
  /** Carry on from where another of its kind is in its motion: its state, and its trail where it has one (the force lab's rate changes). */
  takeMotion(from: AnomalyModel): void;
  /** How each of its parts moves, in its own units per game second (rigid shapes: the Spin preview). */
  partVelocities?(): number[][];
}

export interface GeneratorReveal {
  label: string;
  equation: string;
}
