// The only contract between a client (human UI or AI agent) and the authoritative
// simulation. Everything here is player-visible by construction: hidden anomaly specs
// never appear in a ServerMessage until a Discovery reveals them.

export type Vec3 = [number, number, number];

export type UnitKind = 'witness_frame' | 'parallax_scout' | 'flow_probe';
export type InstrumentKind = 'spatial_analyzer' | 'projection' | 'dynamics_probe';

// ---------------------------------------------------------------- commands (high-level orders)

/** Where a parallax pair looks from, in radians. Different views show different shadows. */
export interface ViewAngles {
  azimuth: number;
  elevation: number;
  roll: number;
}

export type Command =
  | { type: 'move'; unitIds: string[]; target: Vec3 }
  | { type: 'stop'; unitIds: string[] }
  | { type: 'scan'; unitId: string; anomalyId: string }
  /** Convenience: position the pair at the current bearing, then capture once. */
  | { type: 'projectionScan'; unitIds: [string, string]; anomalyId: string }
  /** Hold the pair at a chosen view; it stays live (previewing the shadow) until reassigned. */
  | { type: 'positionPair'; unitIds: [string, string]; anomalyId: string; view: ViewAngles }
  /** Record the live pair's current shadow as an observation. */
  | { type: 'capture'; anomalyId: string }
  | { type: 'probe'; unitId: string; anomalyId: string };

export type OrderPhase = 'travel' | 'positioning' | 'calibrating' | 'live' | 'measuring';

export interface OrderView {
  type: Command['type'];
  phase: OrderPhase;
  anomalyId?: string;
  target?: Vec3;
  view?: ViewAngles;
  /** 0..1 progress of the measuring / calibrating phase (0 while travelling). */
  progress: number;
}

// ---------------------------------------------------------------- public sector layout

/** Distant, purely visual structures that give orientation in open 3D space. */
export interface Landmark {
  id: string;
  kind: 'lattice' | 'ring' | 'nebula';
  pos: Vec3;
  size: number;
  hue: number;
}

export interface SectorLayout {
  radius: number;
  landmarks: Landmark[];
}

// ---------------------------------------------------------------- world view

export interface UnitView {
  id: string;
  kind: UnitKind;
  name: string;
  instrument: InstrumentKind;
  pos: Vec3;
  vel: Vec3;
  forward: Vec3;
  order: OrderView | null;
}

export interface ProjectionFeed {
  kind: 'discrete' | 'continuous';
  /** Flat xyz triples in unit-radius object coordinates (scale by the anomaly radius to draw). */
  points: number[];
  /** Flat index pairs into `points` (discrete only). */
  edges?: number[];
  /** Set when this is the live preview from a pair on station, not a captured shadow. */
  live?: boolean;
  /** Point indices that overlap another point in this view. */
  merged?: number[];
  observationId?: string;
}

/** A parallax pair on station at an anomaly. */
export interface LivePair {
  unitIds: [string, string];
  phase: 'travel' | 'calibrating' | 'live';
  view: ViewAngles;
  /** 0..1: how cleanly this view separates the object's parts. */
  clarity: number;
  /** Distinct points visible in this view (discrete objects). */
  apparentPoints?: number;
}

export type StructureReading =
  | { kind: 'discrete'; vertexCount: number; edgeCount: number; edgeCV: number; regular: boolean }
  | { kind: 'continuous'; periodicityResidual: number; nonRepeating: boolean };

export type DynamicsRegime = 'chaotic' | 'neutral' | 'ambiguous';

export interface Evidence {
  dimension?: { value: number; confidence: number; observationId: string };
  structure?: { reading: StructureReading; confidence: number; observationId: string };
  dynamics?: {
    regime: DynamicsRegime;
    lambda: number;
    rigid: boolean;
    rigidity: number;
    confidence: number;
    observationId: string;
  };
}

export interface AnomalyView {
  id: string;
  designation: string;
  pos: Vec3;
  radius: number;
  state: 'detected' | 'projected' | 'classified';
  evidence: Evidence;
  projection?: ProjectionFeed;
  pair?: LivePair;
  discoveryId?: string;
}

/** A bearing-only disturbance sensed beyond detection range. No position, no identity. */
export interface Signal {
  fromUnitId: string;
  bearing: Vec3;
  strength: number;
}

export interface Snapshot {
  tick: number;
  time: number;
  speed: number;
  units: UnitView[];
  anomalies: AnomalyView[];
  signals: Signal[];
}

// ---------------------------------------------------------------- observations (produced by instruments, never by players)

interface ObservationBase {
  id: string;
  tick: number;
  anomalyId: string;
  unitIds: string[];
  /** 0.5..1 — instrument quality at completion; noise falls as quality rises. */
  quality: number;
}

export interface SpatialObservation extends ObservationBase {
  instrument: 'spatial_analyzer';
  sensorDim: number;
  /** Covariance eigenvalues in sensor space, normalized to the largest, descending. */
  eigenvalues: number[];
  threshold: number;
  dimension: number;
}

export interface ProjectionObservation extends ObservationBase {
  instrument: 'projection';
  baseline: number;
  view: ViewAngles;
  /** 0..1 clarity of the view this shadow was captured from. */
  clarity: number;
  /** How many points overlapped another in this view. */
  mergedPoints: number;
  structure: StructureReading;
  /** The shadow captured at scan time (same encoding as ProjectionFeed). */
  points: number[];
  edges?: number[];
  kind: 'discrete' | 'continuous';
}

export interface DynamicsObservation extends ObservationBase {
  instrument: 'dynamics_probe';
  lambda: number;
  lambdaSigma: number;
  regime: DynamicsRegime;
  rigidity: number;
  rigid: boolean;
  divergence: { t: number[]; logDelta: number[] };
  /** One normalized coordinate sampled every tick of the measuring window. */
  series: number[];
  seriesDt: number;
}

export type Observation = SpatialObservation | ProjectionObservation | DynamicsObservation;

// ---------------------------------------------------------------- discoveries (rules decide)

export interface Discovery {
  id: string;
  anomalyId: string;
  designation: string;
  tick: number;
  ruleId: string;
  name: string;
  title: string;
  family: string;
  taxonomy: string;
  facts: Record<string, string | number>;
  reveal: { generator: string; label: string; dimension: number; params: Record<string, number>; equation: string };
  evidence: { dimension: string; structure: string; dynamics: string };
  rulesVersion: number;
}

// ---------------------------------------------------------------- events (player-visible chronicle)

export type GameEventType =
  | 'signal_detected'
  | 'anomaly_detected'
  | 'order_issued'
  | 'order_completed'
  | 'order_cancelled'
  | 'observation'
  | 'classified'
  | 'evidence_inconsistent';

export interface GameEvent {
  id: string;
  tick: number;
  type: GameEventType;
  text: string;
  refs: { unitIds?: string[]; anomalyId?: string; observationId?: string; discoveryId?: string };
}

// ---------------------------------------------------------------- save files (replayable)

export interface SaveFile {
  format: 'geometrica-save';
  rulesVersion: number;
  sectorId: string;
  seed: string;
  tick: number;
  commandLog: { tick: number; command: Command }[];
  savedAt?: string;
}

// ---------------------------------------------------------------- messages

export type ClientMessage =
  | { kind: 'hello' }
  | { kind: 'command'; requestId?: number; command: Command }
  | { kind: 'setSpeed'; speed: number }
  | { kind: 'requestSave' }
  | { kind: 'load'; save: SaveFile }
  | { kind: 'newGame' };

export type ServerMessage =
  | {
      kind: 'welcome';
      rulesVersion: number;
      protocolVersion: number;
      sectorId: string;
      sectorName: string;
      tickHz: number;
      layout: SectorLayout;
    }
  | { kind: 'snapshot'; snapshot: Snapshot }
  | { kind: 'event'; event: GameEvent }
  | { kind: 'observation'; observation: Observation }
  | { kind: 'discovery'; discovery: Discovery }
  | { kind: 'commandResult'; requestId?: number; ok: boolean; error?: string }
  | { kind: 'save'; save: SaveFile }
  | {
      kind: 'resync';
      snapshot: Snapshot;
      observations: Observation[];
      discoveries: Discovery[];
      events: GameEvent[];
    };

export const SPEEDS = [0, 0.5, 1, 2, 4] as const;
