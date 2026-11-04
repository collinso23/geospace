import type { Command, UnitKind, Vec3 } from './protocol';

// The force lab's messages and files. Dev only: the game never sends these, and the host only
// answers them on the dev server. A lab world shows the hidden truth (masses, pulls), so it is
// a tool for building the game, never part of playing it.

/** Extra speeds a lab world allows beyond the game's (SPEEDS): long orbits and pile-ups are slow to watch. */
export const LAB_SPEEDS = [16, 32] as const;

/** Light speed `c: null` means none of its effects (JSON has no Infinity). */
export interface ScenarioLaws {
  G: number;
  massScale: number;
  c: number | null;
}

/** A hand-placed world: lab/scenarios/*.json. Also run as an automated test (tests/scenarios.test.ts). */
export interface Scenario {
  name: string;
  note?: string;
  seed?: string;
  laws: ScenarioLaws;
  /** Sector radius (default 1400): past it a sighting has left. */
  radius?: number;
  anomalies: {
    id: string;
    generator: string;
    params: Record<string, number>;
    radius: number;
    size?: number;
    pos: Vec3;
    vel?: Vec3;
    phase?: number;
    /** Seconds of its own clock (absent: it lasts). */
    life?: number;
  }[];
  units: { id: string; kind: UnitKind; name?: string; pos: Vec3; vel?: Vec3 }[];
  /** Orders given by themselves at set ticks, in the lab and in the test. */
  commands?: { tick: number; command: Command }[];
  /** How long the test runs, in ticks. */
  ticks?: number;
  /** What the test checks at the end (see tests/scenarios.test.ts). */
  expect?: Expectation[];
}

export type Expectation =
  /** `body` orbits `around` in the time Kepler's third law gives, within a share. */
  | { type: 'kepler'; body: string; around: string; within: number }
  /** An evidence slot's grade, and optionally a reason it must (or must not) give. */
  | { type: 'reading'; anomaly: string; slot: 'dimension' | 'structure' | 'dynamics' | 'mass'; grade: 'good' | 'weak'; reason?: string; noReason?: string }
  /** A weighing came within this share of what the sighting truly weighs. */
  | { type: 'weighs'; anomaly: string; within: number }
  /** Two bodies end farther apart (grows) or closer (shrinks), by at least `by`. */
  | { type: 'separation'; a: string; b: string; change: 'grows' | 'shrinks'; by: number }
  /** On the first tick, a sighting's clock runs at √(1 − 2GM/(rc²)) next to the one mass `around`. */
  | { type: 'clockRate'; anomaly: string; around: string; within: number }
  /** `body`'s orbit turns about `around`'s spin at 2GJ/(c²a³) (Lense–Thirring), within a share. */
  | { type: 'nodePrecession'; body: string; around: string; within: number }
  /** `body`'s heading ends at least this many degrees from where it began (a slingshot). */
  | { type: 'turns'; body: string; atLeast: number }
  /** A sighting coasted out of the sector and is gone. */
  | { type: 'left'; anomaly: string }
  /** Two bodies (ships or anomalies) end no farther apart than this. */
  | { type: 'near'; a: string; b: string; within: number }
  /** A body ends no farther than this from where it began. */
  | { type: 'stays'; body: string; within: number }
  /** A sighting ends moving slower than this, units a second. */
  | { type: 'slows'; anomaly: string; below: number }
  /** From `after` seconds to the end, a sighting never moves faster than this, units a second. */
  | { type: 'staysSlow'; anomaly: string; after: number; below: number }
  /** An Anchor is still holding at the end: its charge lasted the run. */
  | { type: 'holds'; unit: string };

export type LabOp =
  | { type: 'load'; scenario: Scenario }
  | { type: 'laws'; laws: Partial<ScenarioLaws> }
  | { type: 'step'; ticks?: number }
  /** Ask for the truth: optionally a field of pulls on a flat grid, and free-fall paths ahead. */
  | { type: 'state'; field?: { center: Vec3; half: number; n: number }; paths?: number };

export interface LabBody {
  id: string;
  /** 'anomaly', or the ship's kind. */
  kind: string;
  label: string;
  generator?: string;
  mass: number;
  radius: number;
  pos: Vec3;
  vel: Vec3;
  /** Gravity where it is, units/s². */
  pull: Vec3;
  strain?: number;
  /** How fast its clock runs (1 without light-speed effects). */
  clockRate: number;
  /** Angular momentum of a spinning shape (the Spin preview). */
  spin?: Vec3;
}

export interface LabState {
  tick: number;
  laws: ScenarioLaws;
  bodies: LabBody[];
  /** Pulls on an n × n grid across a horizontal plane, row by row: ax, ay, az per point. */
  field?: { center: Vec3; half: number; n: number; vectors: number[] };
  /** Where each body would fall with no thrust: xyz triples, one a second. */
  paths?: { id: string; points: number[] }[];
}
