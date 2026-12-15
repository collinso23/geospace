// What world.ts and its parts share: types and small helpers (moved from world.ts, step 12, Part 1).

import type { Command, Discovery, Evidence, Landmark, UnitKind, Vec3, ViewAngles } from '../../shared/protocol';
import type { EnergyForm, Stores } from '../../shared/protocol';
import { ENERGY_FORMS } from '../../shared/protocol';
import { TICK_DT } from '../../shared/version';
import type { AnomalyDef, AnomalyModel } from '../anomalies/spec';
import type { RimSettings, SpawnDue, SpawnSettings } from '../../shared/lab';
import { SightingSource, type SectorLife } from '../lifecycle';
import { type Laws } from '../physics';
import { add3, cross3, dot3, len3, norm3, round, scale3, sub3 } from '../math/vec';
import { type Order, type Unit } from '../units';
import { KINDS, KIND_NAME } from '../kinds';
import { fmtEnergy } from '../economy';
import { UPGRADES } from '../research';
import { sin, cos, acos } from '../math/strict';

export type PairOrder = Extract<Order, { type: 'pair' }>;
/** An order at a sighting: anything but a move, following a ship, or sensing the pull at a point. */
export type AtSighting = Exclude<Order, { type: 'move' | 'follow' | 'sense' | 'soundRim' | 'dock' | 'ride' | 'transfer' }>;
export type MineOrder = Extract<Order, { type: 'mine' }>;
export type RideOrder = Extract<Order, { type: 'ride' }>;
export type RimOrder = Extract<Order, { type: 'soundRim' }>;
export type SenseOrder = Extract<Order, { type: 'sense' }>;
export type StabilizeOrder = Extract<Order, { type: 'stabilize' }>;
/** The sighting an order works on, if any (a move, a follow or a sounding works on none; an Anchor with a structure neither). */
export const sightingOf = (o: Order | null): string | undefined => (o && 'anomalyId' in o && !(o.type === 'stabilize' && o.structure) ? o.anomalyId : undefined);
/** What else an order names: the ship it follows, the Mothership it docks in, its parallax partner, the structure an Anchor tows. */
export const shipOf = (o: Order | null): string | undefined =>
  !o ? undefined : o.type === 'follow' || o.type === 'transfer' ? o.targetId : o.type === 'dock' ? o.mothershipId : o.type === 'pair' ? o.partnerId : o.type === 'stabilize' && o.structure ? o.anomalyId : undefined;

/**
 * What an Anchor holds or tows (step 11's playtest): a sighting, or a structure in place, read the
 * same way. `unit`: a structure, whose weight is stated and whose events name it as a ship.
 */
export interface Towed {
  def: Pick<AnomalyDef, 'id' | 'radius' | 'layer'>;
  pos: Vec3;
  vel: Vec3;
  designation: string;
  faded: boolean;
  left?: boolean;
  unit?: Unit;
}

/**
 * A crossing ride's plan (build order step 10c), worked out by the universe: the point in this
 * galaxy's frame the pair rides for, which the crossing carries to the goal in the other galaxy, and
 * the words the order adds.
 */
export interface RidePlan {
  target: Vec3;
  goal: { galaxy: string; target: Vec3 };
  words: string;
}

export const GREEK = ['α', 'β', 'γ', 'δ', 'ε', 'ζ', 'η', 'θ', 'ι', 'κ', 'λ', 'μ', 'ν', 'ξ', 'ο', 'π', 'ρ', 'σ', 'τ', 'υ', 'φ', 'χ', 'ψ', 'ω'];
/** Sightings are named in the order they are found, so names say nothing about what is still out there. */
export const designationFor = (k: number) => `Anomaly ${GREEK[k] ?? k + 1}`;
/** 'first', 'second', … (step 11's playtest: a queued order's place). */
export const ordinal = (n: number) => ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'][n - 1] ?? `${n}th`;

export interface SectorDef {
  id: string;
  name: string;
  seed: string;
  /** Where sightings spawn (and the lab's Scatter places them): within this of the origin. */
  radius: number;
  /**
   * Where the galaxy's rim begins, from the origin (physics.ts RIM): past it a steep hill holds
   * whatever coasts slower than its escape speed. Absent: EDGE_FACTOR × `radius`.
   */
  edge?: number;
  /** The rim's escape speed, thickness and thin places (absent: RIM's, with its thin places). */
  rim?: Partial<RimSettings>;
  /** Lab only: false turns tides off, to check the stepping alone (in the game tides always act). */
  tides?: false;
  /** Its ships; a Mothership may bring its own store (`stores`, build order step 11a: a world picked up again). */
  units: { id: string; kind: UnitKind; name: string; pos: Vec3; vel?: Vec3; stores?: Stores; placed?: boolean; ballast?: number }[];
  anomalies: AnomalyDef[];
  /** Public, visual-only orientation structures. */
  landmarks: Landmark[];
  /** Put before the ids of the sightings it spawns and of its fixes (build order step 10c: galaxy 2's are `g2-`), so ids never meet across galaxies. */
  idPrefix?: string;
  /**
   * The gap beyond a galaxy's rim (build order step 10c): the galaxy whose frame it uses. Travellers
   * there keep that galaxy's coordinates, nothing pulls but themselves, and there is no rim.
   */
  frameOf?: string;
  /** Sightings come and go (absent: every sighting is in place for good, as in the test fixtures). */
  life?: SectorLife;
  /** Its physics (absent: no gravity, as in the test fixtures). */
  laws?: Laws;
  /** The force lab: every sighting is found from the start, wherever the ships are. */
  revealAll?: boolean;
  /** A force-lab world (dev only): the host lets its time run faster (LAB_SPEEDS). */
  lab?: boolean;
  /** A force-lab world picked up again (Undo, a saved world): the tick its clock starts at. */
  startTick?: number;
  /** A force-lab world picked up again: how many sightings its spawner had made, so it carries on from there. */
  spawnedSoFar?: number;
  /** A force-lab world: the lab's own spawn settings (absent: the game's). Their clock factors apply to every sighting. */
  labSpawn?: SpawnSettings;
  /** A force-lab world picked up again: how many sightings its current spawner had made (absent: spawnedSoFar). */
  spawnDrawn?: number;
  /**
   * The life Nullspace's spawner runs on (build order step 9): the game's own, rare and hidden (Sector
   * 01, step 9b), or a force-lab world's, from its spawn settings with the group on (labSpawn.ts
   * nullLifeOf). Absent: no Nullspace spawner.
   */
  nullLife?: SectorLife;
  /** A force-lab world picked up again: the same two counts for Nullspace's spawner. */
  nullSpawnedSoFar?: number;
  nullSpawnDrawn?: number;
  /** A force-lab world picked up again: each spawner's timing (absent: worked out afresh). */
  spawnDue?: SpawnDue;
  nullSpawnDue?: SpawnDue;
  /** The force lab: orders given by themselves at set ticks (a scenario's script). */
  script?: { tick: number; command: Command }[];
  /**
   * The economy (build order step 11a): each Mothership starts with `start` in its store (unless it
   * brings its own), the fleet's charges are drawn from it, and confirmations earn research points.
   * Absent: charges refill on their own, as before (the fixtures, the lab's scenarios).
   */
  economy?: { start: Stores };
  /** A force-lab world picked up again: the research points so far. */
  research?: number;
}

export interface AnomalyRuntime {
  def: AnomalyDef;
  model: AnomalyModel;
  /** Where it is now: sightings coast and fall (`def.pos` is where it appeared). */
  pos: Vec3;
  /** Units a second. In a vacuum it keeps this; only gravity changes it. */
  vel: Vec3;
  /**
   * Hidden: what it weighs: its weight by the weight law (restMass), plus the heat tides have put
   * into its own motion, which weighs ΔE/c² (physics.ts heatedMass). Steady: it changes only when
   * something pays for it.
   */
  mass: number;
  /** Hidden: its weight by the weight law alone: mass scale × size³ × the long-run average energy of its motion (weight.ts, physics.ts anomalyMass). */
  restMass: number;
  /** What miners have drawn from its motion and not yet taken out of it (build order step 11b; drainSightings). */
  drainPending?: number;
  /** Hidden: the long-run average energy of its motion, at its own pace (weight.ts meanEnergy). */
  meanEnergy: number;
  /** Hidden: how fast its own motion runs against its rule's (1 unless tides have heated it). */
  pace: number;
  /** Hidden: what it weighed at its last noted change (a change counts once its weight moves TIDES.notice.weight from this). */
  notedMass: number;
  /** Hidden: its pace at its last noted change (a change counts once its pace moves TIDES.notice.pace from this). */
  notedPace: number;
  /** Spin preview only (finite light speed): a rigid shape's angular momentum in our space. */
  spin?: Vec3;
  /** Hidden: how many steps it took last tick (1 in open space, more in a close pass; physics.ts CLOSE_PASS). */
  steps?: number;
  /** Hidden: how it sits in our space (n × 3, orthonormal columns), for its spin. Drawn when first needed. */
  orientation?: number[][];
  /** Seconds of its own clock left, and what it began with (Infinity: it lasts). */
  life: number;
  lifeMax: number;
  /**
   * How fast its clock drains now: 1 unwatched, slower while ships work on it (never below the
   * floor for that), slower still for each companion it holds in a true orbit; 0 while they run it
   * back up (the refill, rules v43).
   */
  rate: number;
  /** Companions it holds in a true orbit now (orbits.ts companionsOf; the refill). */
  companions?: number;
  /** Ticks in a row it has been found and fed with a companion found too (the field guide's "Held in orbit"). */
  fedFound?: number;
  /** An Anchor holds its clock now. */
  clockHeld?: boolean;
  /** Gone from space, kept in the record and the logbook: its clock ran out, or it left the galaxy (`left`). */
  faded: boolean;
  /** It coasted out past the rim (build order step 10a): gone for good, as `faded` is. */
  left?: boolean;
  fadingWarned: boolean;
  /** Given when first detected, in the order sightings are found ('' until then). */
  designation: string;
  /** 0 for the first sighting found, 1 for the next, … (-1 until detected). */
  foundOrder: number;
  /** Sensor-space embedding (8×n, orthonormal columns). */
  embedding: number[][];
  /**
   * Hidden: how it is turned in its own space (n×n, orthogonal), drawn for each sighting. A view's
   * angles pass through it, so what a view shows of one sighting says nothing about another.
   */
  frame: number[][];
  detected: boolean;
  signalled: boolean;
  basis?: number[][];
  projectionObservationId?: string;
  evidence: Evidence;
  discovery?: Discovery;
  inconsistentReported: boolean;
  /** How many views the player has held here; each new view starts a new stretch of history. */
  views: number;
  /** Clarity while a pair worked here, newest last (interface aid; derived, never logged). */
  shadowHistory: { tick: number; clarity: number; view: number }[];
  /** The clearest view any survey here has read: where the next survey starts. */
  surveyBest?: { view: ViewAngles; clarity: number };
  /**
   * The tick its motion is counted from: it advances one 0.1 s step a tick until it fades, so it is
   * `def.phase` + (tick − born) × 0.1 s into its own motion (the lab saves that, to pick it up again).
   */
  born: number;
  /** The spawner made it (a lab world counts only these toward its 3 to 6 alive). */
  spawned?: boolean;
}

/** One entry of the honest record. Never sent to clients. */
export interface LogEntry {
  tick: number;
  type: string;
  data: unknown;
}

/** How long a found sighting is fed by a found companion before the field guide's "Held in orbit" (seconds). */
export const FED_NOTE_SECONDS = 60;

/** A sector without an edge of its own has one this many times its spawning radius out. */
export const EDGE_FACTOR = 2.5;
/** Too few sightings alive: the next one comes this soon after the last (seconds). */
export const SHORT_GAP_SECONDS = 20;

/**
 * One spawner's bookkeeping: where its sightings come from and when the next is due. A world has
 * Realspace's, and in the force lab Nullspace's too (build order step 9), each counting, timing and
 * placing only its own layer's sightings.
 */
export interface Spawner {
  /** Its layer: absent, Realspace; 'null', Nullspace. */
  layer?: 'null';
  source: SightingSource | null;
  /**
   * A sighting drawn that found nowhere clear to appear: it tries again before any other. A world
   * picked up again needs nothing saved for it: `drawn` counts only what appeared, so its source is
   * caught up to just before this one and draws it again first.
   */
  waiting: Omit<AnomalyDef, 'pos'> | null;
  /** Sightings it has made, and those from its current source (since the lab's spawn settings last changed). */
  spawned: number;
  drawn: number;
  nextTick: number;
  lastTick: number;
}
export const newSpawner = (layer?: 'null'): Spawner => ({ ...(layer ? { layer } : {}), source: null, waiting: null, spawned: 0, drawn: 0, nextTick: 0, lastTick: 0 });
/** Nullspace's spawner draws its picks, ids, places and gaps from streams of its own (the world's objects stay the same). */
export const NULL_STREAM = '|nullspace';

/**
 * Lab: light speed switched on or lowered past something already moving at or above it, a speed no
 * body can have: it is slowed to this share of light speed, its direction kept, and the lab says so.
 */
export const LAB_LIGHT_CAP = 0.99;

/** A ship at work on a sighting from its station: it witnesses it, slowing its clock. */
export function witnessing(o: Order): o is AtSighting {
  if (o.type === 'scan' || o.type === 'probe') return o.phase === 'measuring';
  if (o.type === 'pair') return o.phase === 'calibrating' || o.phase === 'live';
  if (o.type === 'weigh') return o.phase === 'falling' || o.phase === 'orbiting';
  return false;
}

/** The side a ride's flip goes round toward: across the way, in the level (straight up or down, along x). */
export function flipSide(from: Vec3): Vec3 {
  return norm3(cross3(from, Math.abs(from[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]), [0, 0, 1]);
}

/** Turn the unit vector `a` toward `b` by at most `most` radians, in the plane of the two (any plane, if they point opposite ways). */
export function turnToward(a: Vec3, b: Vec3, most: number): Vec3 {
  const angle = acos(Math.max(-1, Math.min(1, dot3(a, b))));
  if (angle <= most) return b;
  let across = sub3(b, scale3(a, dot3(a, b)));
  if (len3(across) < 1e-9) across = cross3(a, Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
  return norm3(add3(scale3(a, cos(most)), scale3(norm3(across), sin(most))), b);
}

/**
 * The authoritative world. Each tick runs in fixed phases:
 *   1. apply queued commands   2. advance anomaly dynamics, clocks and motion
 *   3. units move / measure    4. detection
 * Snapshots for players are built separately (visibility.ts) and are read-only.
 */


/** One tick of easing `from` toward `to`, over about `seconds`. */
export function ease(from: Vec3, to: Vec3, seconds: number): Vec3 {
  return add3(from, scale3(sub3(to, from), Math.min(1, TICK_DT / seconds)));
}

/** `v` turned by `angle` about the unit axis `k` (Rodrigues). */
export function rotateAbout(v: Vec3, k: Vec3, angle: number): Vec3 {
  const c = cos(angle), s = sin(angle);
  return add3(add3(scale3(v, c), scale3(cross3(k, v), s)), scale3(k, dot3(k, v) * (1 - c)));
}

/** The axis an Anchor circles about: it sets off from `from` against the sighting's drift `vel`. */
export function circleAxis(from: Vec3, vel: Vec3): Vec3 {
  let way = sub3(scale3(vel, -1), scale3(from, -dot3(vel, from)));
  if (len3(way) < 1e-9) way = cross3(from, Math.abs(from[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
  return norm3(cross3(from, way));
}

/**
 * Which way a Tender's transfer goes with this ship (build order step 11b), by its kind: into the home's
 * store, topping up a charge, or taking a store it carries; null, nothing to transfer.
 */
export function transferWay(to: Unit): 'unload' | 'topUp' | 'take' | null {
  const k = KINDS[to.kind];
  return k.home ? 'unload' : k.charge ? 'topUp' : k.carry ? 'take' : null;
}

/** What a station is researching, in words (build order step 11c, Part 3). */
export function researchWords(r: NonNullable<Unit['researching']>): string {
  return `${UPGRADES[r.upgrade].label} ${r.level}`;
}

/** What a yard is doing, in words (build order step 11c, Part 2). */
export function yardWords(y: NonNullable<Unit['yard']>): string {
  return y.job === 'ship' ? `building ${y.name}` : y.job === 'ballast' ? 'building ballast' : 'clearing ballast';
}

/** A weight as the player reads it: whole units, with tenths below 10. */
export function fmtWeight(w: number): string {
  return w >= 10 ? fmtEnergy(w) : String(round(w, 1));
}

/** What a Tender's finished transfer says (build order step 11b). */
export function transferDone(t: Unit, to: Unit, moved: Stores, load?: { form: EnergyForm; amount: number }): string {
  const parts = ENERGY_FORMS.filter((f) => moved[f] >= 0.5).map((f) => `${fmtEnergy(moved[f])} ${f}`);
  if (!parts.length) return load ? `${t.name}: nothing to load from ${to.name} (its store has no ${load.form}, or the ${KIND_NAME.tender} has no room).` : `${t.name}: nothing to transfer with ${to.name}.`;
  const what = parts.join(' and ');
  if (load) return `${t.name} loaded ${what} from ${to.name}.`;
  const way = transferWay(to);
  if (way === 'take') return `${t.name} took ${what} from ${to.name}.`;
  if (way === 'unload') return `${t.name} unloaded ${what} into ${to.name}.`;
  return `${t.name} topped up ${to.name}'s charge with ${what} (${Math.round((to.charge ?? 0) * 100)}%).`;
}

/** Ships still on their way to dock in `m`, as they say it when it is ordered to ride (step 11). */
export function notAboardWords(m: Unit, coming: Unit[]): string {
  return `${names(coming)}: still on ${coming.length > 1 ? 'their' : 'its'} way to dock in ${m.name}, not yet aboard.`;
}

export function names(units: Unit[]): string {
  return units.map((u) => u.name).join(', ');
}

/**
 * What a throw into the rim reads (build order step 10b): thrown outward at `speed` from inside, its
 * highest point at `peak` from the centre, where it felt the rim pull it back at `pull`. Its energy
 * there, (γ − 1)c² (½v² without light speed), is the rim's height D·S(x), and the pull its slope
 * D·S′(x)/width, x being how far across the width it climbed. Their ratio, S′(x)/S(x) = width × pull ÷
 * energy, falls steadily with x, so x is found by halving; then the depth D, where the rim begins
 * (peak − x × width), and the depth as the speed that would just leave, c√(1 − 1/(1 + D/c²)²).
 */
export function rimReading(speed: number, peak: number, pull: number, width: number, c: number): { begins: number; escape: number } {
  const energy = Number.isFinite(c) ? (1 / Math.sqrt(1 - (speed * speed) / (c * c)) - 1) * c * c : (speed * speed) / 2;
  const S = (x: number) => x * x * x * (10 + x * (-15 + 6 * x));
  const slope = (x: number) => 30 * x * x * (1 - x) * (1 - x);
  const want = (width * Math.max(pull, 0)) / energy;
  let lo = 1e-9, hi = 1;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (slope(mid) / S(mid) > want) lo = mid;
    else hi = mid;
  }
  const x = (lo + hi) / 2;
  const depth = energy / S(x);
  const escape = Number.isFinite(c) ? c * Math.sqrt(1 - 1 / ((1 + depth / (c * c)) * (1 + depth / (c * c)))) : Math.sqrt(2 * depth);
  return { begins: peak - x * width, escape };
}

/** What an Anchor's holds do, said before the sighting's name. */
export function holdWords(time: boolean, place: boolean): string {
  return time && place ? 'hold the clock and place of' : time ? 'hold the clock of' : place ? 'hold the place of' : 'follow';
}

/** A share as a whole percentage, for warnings. */
export const pct = (x: number) => `${Math.round(x * 100)}%`;
