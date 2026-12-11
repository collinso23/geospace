import type {
  Command,
  Contradiction,
  Discovery,
  DynamicsObservation,
  GravimeterObservation,
  Evidence,
  Facet,
  FieldNote,
  EvidenceSlot,
  GameEvent,
  GameEventType,
  Landmark,
  Observation,
  ProjectionObservation,
  SaveFile,
  ServerMessage,
  RimSounding,
  Sounding,
  SpatialObservation,
  UnseenView,
  UnitKind,
  Vec3,
  ViewAngles,
} from '../shared/protocol';
import type { EnergyForm, Stores } from '../shared/protocol';
import { ENERGY_FORMS } from '../shared/protocol';
import { MINING, clearRange, drawPower, formOf, motionRate, workingRange } from './mining';
import { fmtMass, fmtPull } from '../shared/format';
import { RULES_VERSION, TICK_DT, TICK_HZ } from '../shared/version';
import { createModel, withRates } from './anomalies/create';
import type { AnomalyDef, AnomalyModel } from './anomalies/spec';
import type { FeedSettings, LayerView, RimSettings, SpawnDue, SpawnSettings } from '../shared/lab';
import { classify } from './classify';
import { captureReasons, discoveryOf, freshEvidence, probeReasons, scanReasons } from './evidence';
import { unlockNotes, type GuideContext } from './fieldGuide';
import { DEFAULT_FORMATION, FORMATIONS, FORMATION_CLEARANCE, formationSlots, isFormation } from './formation';
import { FADING_BELOW, FEED, SightingSource, clockRate, lifeByWeight, spawnGap, spawnPlan, type SectorLife } from './lifecycle';
import { companionsOf, type CentreBody } from './orbits';
import { energySwing, measureDynamics } from './instruments/dynamicsProbe';
import { NO_GRAVITY, RIM, TIDES, closePass, accelAt, anomalyMass, circularSpeed, heatedMass, clockRate as relativeClock, internalEnergy, kickVelocity, kineticEnergy, layerFactor, lorentzFactor, potentialAt, properVelocity, rimAccel, rimDepth, rimLevel, rimLobes, rimPotential, stepFree, tidalPass, type Body, type Laws, type Rim, type RimLobe, type TidalBody } from './physics';
import {
  CLEAR,
  PAIR_HALF_BASELINE,
  PAIR_STANDOFF,
  WATCH_SECONDS,
  castShadow,
  pairStations,
  readShadow,
  seenShadow,
  sightingBasis,
  viewClarityOf,
  viewFrom,
} from './instruments/projection';
import { SURVEY, nextView, noteClarity, sameView, startSurvey, type SurveyState } from './instruments/survey';
import { SCAN_MODES, SENSOR_DIM, runSpatialAnalyzer } from './instruments/spatialAnalyzer';
import { better, contradictions, type Member } from './logbook';
import { PlayerRecord } from './record';
import { randomOrthonormalColumns } from './math/linalg';
import { add3, cross3, dist3, dot3, len3, norm3, round, scale3, sub3, subN } from './math/vec';
import { forkRng, hashString } from './rng';
import { findUnseen, nameUnweighed } from './unseen';
import { meanEnergy } from './weight';
import { QUEUEABLE, isQueued, orderWords, unitsOf } from '../shared/queue';
import { ANCHOR, CALIBRATE_SECONDS, DOCK, GRAVIMETER, LAUNCH, MOTHERSHIP, OFF_STATION, RIDE, RIDING, STALL, TENDER, TOW, TOW_COST, UNIT_STATS, brake, engines, hold, ownEngines, restPoint, steer, type Order, type Tow, type Unit } from './units';
import { KINDS, KIND_LIST, buildCost, fullEngines, isUnitKind, takerOf, takes, thrustMass, type KindOrder, type UnitOrder } from './kinds';
import { ENERGY, convertStartWords, convertWords, fmtDuration, fmtEnergy, isEnergyForm, noStores, researchFor, storeTotal, storeWeight } from './economy';
import { YARD, buildSeconds } from './yard';
import { UPGRADES, UPGRADE_IDS, available, isUpgradeId, levelOf, type UpgradeId } from './research';
import { sin, cos, atan2, acos, hypot, sq, pow, powInt, log } from './math/strict';

type PairOrder = Extract<Order, { type: 'pair' }>;
/** An order at a sighting: anything but a move, following a ship, or sensing the pull at a point. */
type AtSighting = Exclude<Order, { type: 'move' | 'follow' | 'sense' | 'soundRim' | 'dock' | 'ride' | 'transfer' }>;
type MineOrder = Extract<Order, { type: 'mine' }>;
type RideOrder = Extract<Order, { type: 'ride' }>;
type RimOrder = Extract<Order, { type: 'soundRim' }>;
type SenseOrder = Extract<Order, { type: 'sense' }>;
type StabilizeOrder = Extract<Order, { type: 'stabilize' }>;
/** The sighting an order works on, if any (a move, a follow or a sounding works on none; an Anchor with a structure neither). */
const sightingOf = (o: Order | null): string | undefined => (o && 'anomalyId' in o && !(o.type === 'stabilize' && o.structure) ? o.anomalyId : undefined);
/** What else an order names: the ship it follows, the Mothership it docks in, its parallax partner, the structure an Anchor tows. */
const shipOf = (o: Order | null): string | undefined =>
  !o ? undefined : o.type === 'follow' || o.type === 'transfer' ? o.targetId : o.type === 'dock' ? o.mothershipId : o.type === 'pair' ? o.partnerId : o.type === 'stabilize' && o.structure ? o.anomalyId : undefined;

/**
 * What an Anchor holds or tows (step 11's playtest): a sighting, or a structure in place, read the
 * same way. `unit`: a structure, whose weight is stated and whose events name it as a ship.
 */
interface Towed {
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

/** The clarity history behind the meter: a sample every half second, the last 30 seconds kept. */
const HISTORY_EVERY = 5;
const HISTORY_TICKS = 300;

const GREEK = ['α', 'β', 'γ', 'δ', 'ε', 'ζ', 'η', 'θ', 'ι', 'κ', 'λ', 'μ', 'ν', 'ξ', 'ο', 'π', 'ρ', 'σ', 'τ', 'υ', 'φ', 'χ', 'ψ', 'ω'];
/** Sightings are named in the order they are found, so names say nothing about what is still out there. */
const designationFor = (k: number) => `Anomaly ${GREEK[k] ?? k + 1}`;
/** 'first', 'second', … (step 11's playtest: a queued order's place). */
const ordinal = (n: number) => ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'][n - 1] ?? `${n}th`;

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
const FED_NOTE_SECONDS = 60;

/** A sector without an edge of its own has one this many times its spawning radius out. */
export const EDGE_FACTOR = 2.5;
/** Too few sightings alive: the next one comes this soon after the last (seconds). */
const SHORT_GAP_SECONDS = 20;

/**
 * One spawner's bookkeeping: where its sightings come from and when the next is due. A world has
 * Realspace's, and in the force lab Nullspace's too (build order step 9), each counting, timing and
 * placing only its own layer's sightings.
 */
interface Spawner {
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
const newSpawner = (layer?: 'null'): Spawner => ({ ...(layer ? { layer } : {}), source: null, waiting: null, spawned: 0, drawn: 0, nextTick: 0, lastTick: 0 });
/** Nullspace's spawner draws its picks, ids, places and gaps from streams of its own (the world's objects stay the same). */
const NULL_STREAM = '|nullspace';

/**
 * Lab: light speed switched on or lowered past something already moving at or above it, a speed no
 * body can have: it is slowed to this share of light speed, its direction kept, and the lab says so.
 */
export const LAB_LIGHT_CAP = 0.99;

/** A ship at work on a sighting from its station: it witnesses it, slowing its clock. */
function witnessing(o: Order): o is AtSighting {
  if (o.type === 'scan' || o.type === 'probe') return o.phase === 'measuring';
  if (o.type === 'pair') return o.phase === 'calibrating' || o.phase === 'live';
  if (o.type === 'weigh') return o.phase === 'falling' || o.phase === 'orbiting';
  return false;
}

/** The side a ride's flip goes round toward: across the way, in the level (straight up or down, along x). */
function flipSide(from: Vec3): Vec3 {
  return norm3(cross3(from, Math.abs(from[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]), [0, 0, 1]);
}

/** Turn the unit vector `a` toward `b` by at most `most` radians, in the plane of the two (any plane, if they point opposite ways). */
function turnToward(a: Vec3, b: Vec3, most: number): Vec3 {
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
export class World {
  tick = 0;
  readonly units: Unit[];
  readonly anomalies: AnomalyRuntime[];
  // The player's own record spans galaxies (build order step 10c): it lives in `player`, shared by
  // every galaxy of a universe, and these read it.
  get observations(): Observation[] {
    return this.player.observations;
  }
  /** The Gravimeter's soundings of the pull (build order step 9b), oldest first, every galaxy's. */
  get soundings(): Sounding[] {
    return this.player.soundings;
  }
  /** Its rim soundings (build order step 10b), oldest first, every galaxy's. */
  get rimSoundings(): RimSounding[] {
    return this.player.rimSoundings;
  }
  /** Fixes on something unseen in this galaxy, the rules' deduction from its soundings alone (sim/unseen.ts). */
  unseen: UnseenView[] = [];
  get discoveries(): Discovery[] {
    return this.player.discoveries;
  }
  get events(): GameEvent[] {
    return this.player.events;
  }
  /** This galaxy's honest record (never sent). */
  readonly log: LogEntry[] = [];
  get commandLog(): { tick: number; command: Command }[] {
    return this.player.commandLog;
  }
  /** The player's own record: which sightings they believe are one thing. */
  get logbook() {
    return this.player.logbook;
  }
  get links(): { tick: number; anomalyId: string; entryId: string }[] {
    return this.player.links;
  }
  get fieldNotes(): FieldNote[] {
    return this.player.fieldNotes;
  }
  /** Sightings the player found that have faded since. */
  readonly fadedSightings: { anomalyId: string; tick: number }[] = [];
  /** Found sightings that reached the rim and were turned back, oldest first. */
  readonly edgeBounces: { anomalyId: string; tick: number }[] = [];
  /** Found sightings that left the galaxy, oldest first. */
  readonly leftSightings: { anomalyId: string; tick: number }[] = [];
  /**
   * What the sightings that left carried off (build order step 10a, decision 23), so the galaxy's
   * books still close: each layer's own (its motion, its height on the rim, its heat, and the pulls
   * within the layer it no longer feels) and the pulls between the layers.
   */
  readonly carriedOff = { real: { momentum: [0, 0, 0] as Vec3, energy: 0 }, null: { momentum: [0, 0, 0] as Vec3, energy: 0 }, cross: 0 };
  /** For the field guide: the first time something the player sees nears light speed, and the first time one of their ships' clocks runs 1% slow. */
  readonly lightMoments: { tick: number; kind: 'fast' | 'slow' | 'pushed'; who: string; anomalyId?: string; share: number; lightSpeed: number }[] = [];
  /** For the field guide: the first found sighting fed a minute with a companion found too, and the found ones (the refill). */
  readonly fedMoments: { tick: number; anomalyId: string; companionIds: string[] }[] = [];
  /** Changes a ship saw, oldest first. */
  readonly seenChanges: { anomalyId: string; tick: number; why: string }[] = [];
  /** Readings taken while gravity pulled the ship off its station. */
  readonly pulledOff: { anomalyId: string; observationId: string; seconds: number }[] = [];
  /** The sector's physics (the force lab changes it live). */
  laws: Laws;
  /** Where the rim begins, from the origin (the force lab moves it live). */
  edge: number;
  /** The rim's escape speed, thickness and thin places (the force lab changes them live). */
  rimSettings: RimSettings;
  /** The thin places' directions, from the seed (worked out once). */
  private lobes: RimLobe[] | null = null;
  /**
   * The force lab's Show hidden truth (dev only): each sighting's clearest view, for a live
   * hologram in a lab world's snapshots (null: off, and always in the game).
   */
  labTruthViews: Map<string, ViewAngles> | null = null;
  /**
   * The force lab's layer view (dev only): which sightings a lab world's snapshots carry, Realspace's
   * (as the game shows it), Nullspace's, or both. It only draws; a game world never reads it.
   */
  labLayerView: LayerView = 'both';
  /** Where new sightings come from (sectors with a life), and when the next is due. */
  private readonly real: Spawner = newSpawner();
  /** The force lab's Nullspace spawner (build order step 9), and the life it runs on while its group is on. */
  private readonly nullSpawner: Spawner = newSpawner('null');
  private nullSettingsLife: SectorLife | null = null;
  /** The force lab's own spawn settings (null: the game's). */
  private labSpawn: SpawnSettings | null = null;
  private pending: Command[] = [];
  /** Bodies past the edge now, in the rim: a found sighting turning back from it is said once it is back inside. */
  private readonly inWall = new Set<string>();
  /**
   * Bodies past the rim's shell when the world was made or the lab moved the edge: they leave only
   * once they have come back inside and gone out again (the lab never removes what it placed).
   */
  private readonly startedOutside = new Set<string>();
  /** Bodies that came in from the gap (build order step 10c): crossing the rim inward isn't turning back from it. */
  private readonly crossedIn = new Set<string>();
  /** Crossing rides' plans, by the command carrying one, until it is applied (a Map, so a snapshot keeps one waiting). */
  private readonly plans = new Map<Command, RidePlan>();
  /** The warning an order went ahead with (refuse the impossible, warn the uncertain: step 11e), for apply's chronicle line. */
  private readonly warnings = new Map<Command, string>();
  /** Checking an order that goes into a queue (step 11's playtest): what the ship's state now says waits for its start. */
  private queuing = false;
  /**
   * In a universe of more than one galaxy (build order step 10c): a partner a Mothership is riding
   * goes past the rim with it, into the gap, rather than leaving for good.
   */
  crossing = false;
  /**
   * In a universe of more than one galaxy: what the rims ahead give a ride from its partner's place
   * to a point (both in this world's frame) in a galaxy (its id): what a rim it goes in
   * through gives, less what one it goes out through takes. Bound for another galaxy, both rims at
   * their usual depth (public, as the speed that leaves is); within one, only a rim the player has
   * sounded on the way, at the depth sounded (where a rim begins is never given away).
   */
  rimAhead: ((galaxy: string, from: Vec3, target: Vec3) => number) | null = null;
  /** In a gap (step 11's playtest): how far from the centre the far galaxy's rim begins, for a ride bound there (the universe wires it). */
  rimIn: ((galaxy: string) => number | null) | null = null;

  constructor(
    readonly sector: SectorDef,
    readonly seed: string = sector.seed,
    /** The player's own record, shared by every galaxy of a universe (build order step 10c). */
    readonly player: PlayerRecord = new PlayerRecord(),
  ) {
    this.tick = sector.startTick ?? 0;
    this.laws = sector.laws ?? NO_GRAVITY;
    this.edge = sector.edge ?? EDGE_FACTOR * sector.radius;
    this.rimSettings = { escape: RIM.escape, width: RIM.width, thin: true, ...sector.rim };
    this.units = sector.units.map((u) => this.makeUnit(u));
    // The economy (build order step 11a): on for the player once any galaxy of theirs has one.
    if (sector.economy) this.player.economy = true;
    if (sector.research !== undefined) this.player.research = sector.research;
    this.anomalies = sector.anomalies.map((def) => {
      const an = this.runtime(def, def.life ?? Infinity, [...(def.vel ?? [0, 0, 0])] as Vec3);
      if (def.lifeMax !== undefined) an.lifeMax = def.lifeMax;
      if (def.spawned) an.spawned = true;
      return an;
    });
    // Whatever starts past the edge (a world picked up again) is already in the rim: nothing to say.
    for (const b of [...this.anomalies.map((a) => ({ id: a.def.id, pos: a.pos })), ...this.units]) if (len3(b.pos) > this.edge) this.inWall.add(b.id);
    this.noteStartedOutside();
    this.log.push({ tick: 0, type: 'world_created', data: { sector: sector.id, seed, rulesVersion: RULES_VERSION } });
    this.labSpawn = sector.labSpawn ? (JSON.parse(JSON.stringify(sector.labSpawn)) as SpawnSettings) : null;
    this.real.spawned = sector.spawnedSoFar ?? 0;
    this.real.drawn = sector.spawnDrawn ?? this.real.spawned;
    this.real.source = sector.life ? this.makeSource(this.real, sector.life) : null;
    if (sector.life) this.startSpawning(this.real, sector.life, sector.spawnDue);
    this.nullSettingsLife = sector.nullLife ?? null;
    this.nullSpawner.spawned = sector.nullSpawnedSoFar ?? 0;
    this.nullSpawner.drawn = sector.nullSpawnDrawn ?? this.nullSpawner.spawned;
    const nullLife = this.nullLife();
    if (nullLife) {
      // Built at load, as Realspace's is, rather than at its first arrival.
      this.nullSpawner.source = this.makeSource(this.nullSpawner, nullLife);
      this.startSpawning(this.nullSpawner, nullLife, sector.nullSpawnDue);
    } else if (sector.nullSpawnDue) this.keepTiming(this.nullSpawner, sector.nullSpawnDue); // paused by a push of 0
  }

  /**
   * A spawner's source for this life, caught up with the sightings it had already placed (a lab
   * world picked up again). The lab's settings may leave out the opening or the check, or change how
   * sizes vary; the game's life sets none of these. Nullspace's draws its picks and ids apart.
   */
  private makeSource(sp: Spawner, life: SectorLife): SightingSource {
    const lab = life.opening === false || life.check === false || life.sizeSpread !== undefined;
    const opts = { ...(lab ? { opening: life.opening, check: life.check, sizeSpread: life.sizeSpread } : {}), ...(sp.layer ? { stream: NULL_STREAM, idPrefix: 'null' } : {}) };
    const source = new SightingSource(life.seed ?? this.seed, life.recipe, opts);
    for (let i = 0; i < sp.drawn; i++) source.next();
    return source;
  }

  /** The seed a spawner's places, lifetimes and gaps are drawn from (Nullspace's apart from Realspace's). */
  private spawnSeed(sp: Spawner, life: SectorLife): string {
    return (life.seed ?? this.seed) + (sp.layer ? NULL_STREAM : '');
  }

  /**
   * The life Nullspace's spawner runs on now (build order step 9), or null: while the sector has
   * one and its spawning is on, and the layers act on each other (unticking the lab's Nullspace box
   * sets the push to 0, which pauses it). The game's is rare and hidden (Sector 01, step 9b); a lab
   * world's comes from its spawn settings.
   */
  private nullLife(): SectorLife | null {
    if (!this.nullSettingsLife || !this.sector.life || (this.laws.cross ?? -1) === 0) return null;
    return this.nullSettingsLife;
  }

  /**
   * A spawner's first sightings, staggered so they don't all fade together, then the schedule. A
   * lab world picked up again carries on: its source has skipped what it had already made
   * (makeSource). With its timing kept (`due`, from Save as and Undo) it carries on exactly, with no
   * top-up; from an older file without one, only the spawned sightings short of the starting few
   * arrive (none in a game world, which starts empty) and the next comes a full gap later.
   */
  private startSpawning(sp: Spawner, life: SectorLife, due?: SpawnDue): void {
    if (due) {
      this.keepTiming(sp, due);
      return;
    }
    const alive = this.anomalies.filter((a) => !a.faded && a.spawned && a.def.layer === sp.layer).length;
    for (let i = 0; i < life.startAlive - alive; i++) this.spawn(sp, life, 1 - 0.2 * i);
    sp.nextTick = this.tick + this.gapTicks(sp, life);
  }

  /** A spawner's timing as a world picked up again had it. */
  private keepTiming(sp: Spawner, due: SpawnDue): void {
    sp.nextTick = due.next;
    sp.lastTick = due.last;
  }

  /** How many sightings the sector's spawner has made. */
  get spawnedSoFar(): number {
    return this.real.spawned;
  }

  /** How many its current source has made, since the lab's spawn settings last changed. */
  get spawnDrawn(): number {
    return this.real.drawn;
  }

  /** The same two counts for the force lab's Nullspace spawner (build order step 9). */
  get nullSpawnedSoFar(): number {
    return this.nullSpawner.spawned;
  }
  get nullSpawnDrawn(): number {
    return this.nullSpawner.drawn;
  }

  /** The sector's spawner's timing while sightings come and go (null otherwise): Save as and Undo keep it. */
  get spawnTiming(): SpawnDue | null {
    return this.sector.life ? { next: this.real.nextTick, last: this.real.lastTick } : null;
  }

  /** The same for Nullspace's spawner, while the world has a life for it (kept while a push of 0 pauses it). */
  get nullSpawnTiming(): SpawnDue | null {
    return this.sector.life && this.nullSettingsLife ? { next: this.nullSpawner.nextTick, last: this.nullSpawner.lastTick } : null;
  }

  /** The force lab's own spawn settings (null: the game's). */
  get labSpawnSettings(): SpawnSettings | null {
    return this.labSpawn;
  }

  /** The share of its life left below which a sighting is fading: the lab's, or the game's (one line for the warning and the view). */
  get fadingBelow(): number {
    return this.labSpawn ? this.labSpawn.fading : FADING_BELOW;
  }

  /**
   * What feeds a sighting's clock (the refill, rules v43): the lab's own setting (none in settings
   * saved before it); in a lab world without its own, the game's; otherwise the sector's. Null:
   * nothing does.
   */
  get feedRule(): FeedSettings | null {
    if (this.labSpawn) return this.labSpawn.feed ?? null;
    return this.sector.lab ? FEED : (this.sector.life?.feed ?? null);
  }

  /** Sightings and ships as the orbit test sees them (ships count only in the disturbance). */
  private centreBodies(): CentreBody[] {
    const sightings = this.anomalies.filter((a) => !a.faded).map((a) => ({ id: a.def.id, kind: 'anomaly', pos: a.pos, vel: a.vel, mass: a.mass, radius: a.def.radius, ...(a.def.layer ? { layer: a.def.layer } : {}) }));
    return [...sightings, ...this.units.filter((u) => !u.dockedIn).map((u) => ({ id: u.id, kind: u.kind as string, pos: u.pos, vel: u.vel, mass: this.massOf(u), radius: UNIT_STATS[u.kind].radius }))];
  }

  /** A ship as the sector places it: at rest unless given a velocity, no orders, full charge. */
  private makeUnit(u: SectorDef['units'][number]): Unit {
    return {
      id: u.id,
      kind: u.kind,
      name: u.name,
      pos: [...u.pos] as Vec3,
      vel: [...(u.vel ?? [0, 0, 0])] as Vec3,
      forward: [0, 0, 1] as Vec3,
      order: null,
      ...(KINDS[u.kind].charge ? { charge: 1 } : {}),
      // A store (build order steps 11a and 11b): its own if it brings one, else the home the sector's
      // start, a kind that carries one (a miner, a Tender) an empty one.
      ...(u.stores
        ? { stores: { ...u.stores } }
        : KINDS[u.kind].home && this.sector.economy
          ? { stores: { ...this.sector.economy.start } }
          : KINDS[u.kind].carry && this.sector.economy
            ? { stores: noStores() }
            : {}),
      // A structure set down in place by hand (build order step 11c, Part 1).
      ...(u.placed && KINDS[u.kind].category === 'structure' ? { placed: true } : {}),
      // Ballast in a home's hold (build order step 11c, Part 2).
      ...(u.ballast && u.ballast > 0 && KINDS[u.kind].home ? { ballast: u.ballast } : {}),
    };
  }

  private runtime(def: AnomalyDef, life: number, vel: Vec3): AnomalyRuntime {
    const model = createModel(def);
    const mean = meanEnergy(def);
    const pace = def.paces?.at(-1)?.pace ?? 1;
    const size = def.size ?? def.radius;
    const restMass = this.restWeight(def, mean, size);
    const mass = heatedMass(restMass, size, mean, pace, this.laws.c);
    return {
      def,
      model,
      pos: [...def.pos] as Vec3,
      vel,
      meanEnergy: mean,
      pace,
      notedMass: mass,
      notedPace: pace,
      restMass,
      mass,
      life,
      lifeMax: life,
      rate: 1,
      faded: false,
      fadingWarned: false,
      designation: '',
      foundOrder: -1,
      embedding: randomOrthonormalColumns(SENSOR_DIM, model.n, forkRng(this.seed, 'embed/' + def.id)),
      frame: randomOrthonormalColumns(model.n, model.n, forkRng(this.seed, 'frame/' + def.id)),
      detected: false,
      signalled: false,
      evidence: {},
      inconsistentReported: false,
      views: 0,
      shadowHistory: [],
      born: this.tick,
    };
  }

  /**
   * A sighting's weight by the weight law (physics.ts anomalyMass), or minus that for a negative
   * weight (invented: the second premise; placed in the force lab since build order step 9, and the
   * game's rare arrivals since step 10a).
   */
  private restWeight(def: AnomalyDef, mean: number, size: number): number {
    const weight = anomalyMass(mean, size, this.laws);
    return def.negative ? -weight : weight;
  }

  get time(): number {
    return round(this.tick * TICK_DT, 2);
  }

  unit(id: string): Unit | undefined {
    return this.units.find((u) => u.id === id);
  }

  anomaly(id: string): AnomalyRuntime | undefined {
    return this.anomalies.find((a) => a.def.id === id);
  }

  /** The galaxy whose frame this world uses: its own, or for the gap beyond a galaxy, that galaxy's (build order step 10c). */
  get frameId(): string {
    return this.sector.frameOf ?? this.sector.id;
  }

  // ------------------------------------------------------------------ commands

  /** An order, with a crossing ride's plan if it has one (the universe's, build order step 10c). */
  submit(cmd: Command, plan?: RidePlan): { ok: true; note?: string } | { ok: false; error: string } {
    // Queued (step 11's playtest): only orders that give a ship something to do, and not a crossing ride.
    if ('queue' in cmd && cmd.queue === true && !QUEUEABLE.has(cmd.type)) return { ok: false, error: `${cmd.type} can't be queued: it acts at once (queue the orders that give a ship something to do)` };
    if (plan && isQueued(cmd)) return { ok: false, error: "a crossing ride can't be queued: its route is worked out when it is given, so give it when the Mothership is ready" };
    // It waits in the queue if any ship it names has something to do (or an order given this tick, still
    // to start), or orders queued, or is docked or launching.
    const waits = isQueued(cmd) && unitsOf(cmd).some((id) => {
      const u = this.unit(id);
      return !!u && (!!u.order || !!u.queue?.length || !!u.dockedIn || !!u.launch || this.pending.some((c) => QUEUEABLE.has(c.type) && unitsOf(c).includes(id)));
    });
    if (plan) this.plans.set(cmd, plan);
    // Queued, it is checked now only for what can't change before it starts (QUEUED_LATER waits).
    this.queuing = waits;
    const error = this.validate(cmd);
    this.queuing = false;
    if (error) {
      this.plans.delete(cmd);
      return { ok: false, error };
    }
    if (waits) {
      this.commandLog.push({ tick: this.tick, command: cmd });
      const ships = unitsOf(cmd).map((id) => this.unit(id)!);
      for (const u of ships) (u.queue ??= []).push(cmd);
      return { ok: true, note: this.queueNote(cmd, ships) };
    }
    // Not queued, an order replaces what each ship does, and clears its queue; so does stop.
    if (QUEUEABLE.has(cmd.type) || cmd.type === 'stop') for (const id of unitsOf(cmd)) delete this.unit(id)?.queue;
    // What it may fall short of, worked out now from the player's view (step 11e): said at once, and in
    // the chronicle when it is carried out.
    const warning = this.warnOf(cmd);
    if (warning) this.warnings.set(cmd, warning);
    this.commandLog.push({ tick: this.tick, command: cmd });
    // The logbook is the player's own notebook: filing a sighting takes no game time.
    if (cmd.type === 'link' || cmd.type === 'unlink') this.apply(cmd);
    else this.pending.push(cmd);
    // A ship still launching flies clear first (step 11's playtest): said in the reply, not as a warning.
    const note = [this.launchNote(cmd), warning].filter((x): x is string => !!x).join(' ');
    return note ? { ok: true, note } : { ok: true };
  }

  /**
   * What a queued order says (step 11's playtest): where it is in each ship's queue, that it is checked
   * again when it starts, and when the order before it never ends by itself (a hold, a follow), that it
   * waits until that one is stopped.
   */
  private queueNote(cmd: Command, ships: Unit[]): string {
    const words = orderWords(cmd, (id) => this.nameOf(id));
    const where = ships.map((u) => `${u.name}'s ${ordinal(u.queue!.length)}`).join(', ');
    const said = [`Queued: ${words}, ${where} in the queue; checked again when it starts.`];
    for (const u of ships) {
      const o = u.order;
      if (o?.type === 'follow' || o?.type === 'stabilize') said.push(`${u.name} ${o.type === 'follow' ? 'follows' : 'holds'} until stopped, so the queue waits until then.`);
    }
    return said.join(' ');
  }

  /** A sighting's designation or a ship's name, by id. */
  private nameOf(id: string): string {
    return this.anomaly(id)?.designation ?? this.unit(id)?.name ?? id;
  }

  /**
   * Each ship with nothing to do and orders queued starts the next (step 11's playtest), after the
   * tick's own orders: checked in full now, its warning said as any order's is; impossible by now, it is
   * skipped with a line, and the next tried. A docked or launching ship's queue waits; an order for two
   * or more ships waits until each has it next and nothing to do (one of them gone, or no longer holding
   * it, it is skipped).
   */
  private startQueued(): void {
    const idle = (u: Unit | undefined) => !!u && !u.order && !u.dockedIn && !u.launch;
    for (const u of this.units) {
      while (u.queue?.length && idle(u)) {
        const cmd = u.queue[0];
        const ships = unitsOf(cmd).map((id) => this.unit(id));
        const lost = ships.some((s) => !s || !s.queue?.includes(cmd));
        if (!lost && ships.some((s) => s!.queue![0] !== cmd || !idle(s))) break;
        for (const s of ships) if (s?.queue) s.queue = s.queue.filter((c) => c !== cmd);
        const error = lost ? 'one of the ships it names no longer has it' : this.validate(cmd);
        const who = ships.filter((s): s is Unit => !!s);
        if (error) {
          this.emit('order_cancelled', `${names(who)}: skipped a queued order, ${orderWords(cmd, (id) => this.nameOf(id))}: ${error}.`, { unitIds: who.map((s) => s.id) });
          continue;
        }
        const warning = this.warnOf(cmd);
        if (warning) this.warnings.set(cmd, warning);
        this.apply(cmd);
        break;
      }
      if (u.queue && !u.queue.length) delete u.queue;
    }
  }

  private validate(cmd: Command): string | null {
    /** "needs a gravimeter": the kind that does it, in words. */
    const needs = (u: Unit, kind: UnitKind | undefined) => {
      const name = kind ? KINDS[kind].name.toLowerCase() : 'another kind of ship';
      return `${u.name} cannot do that (needs a${/^[aeiou]/.test(name) ? 'n' : ''} ${name})`;
    };
    // Every order goes through its ship's kind (build order step 11c, Part 1; sim/kinds.ts).
    const needUnit = (id: string, order?: KindOrder | UnitOrder): string | null => {
      const u = this.unit(id);
      if (!u) return `unknown unit ${id}`;
      // Docked (build order step 10b), it does nothing until it undocks.
      if (u.dockedIn && cmd.type !== 'undock' && !this.queuing) return `${u.name} is docked in ${this.unit(u.dockedIn)?.name ?? 'the Mothership'}: undock it first`;
      if (!order || takes(u, order)) return null;
      if (KINDS[u.kind].category === 'structure') {
        if (order === 'follow' || order === 'dock') return `${u.name} is a structure: it doesn't follow or dock`;
        if (order === 'move' || order === 'stop' || order === 'undock') return `${u.name} is in place: a structure's engines are off for good`;
      }
      // The home's own refusal to dock is the dock order's to say.
      if (order === 'dock') return null;
      return needs(u, takerOf(order as KindOrder));
    };
    /** The ship others dock in (build order step 10b). */
    const needHome = (id: string): string | null => needUnit(id) ?? (KINDS[this.unit(id)!.kind].home ? null : needs(this.unit(id)!, KIND_LIST.find((k) => KINDS[k].home)));
    const needAnomaly = (id: string): string | null => {
      const a = this.anomaly(id);
      // A Nullspace sighting (build order step 9) is out of reach of everything. In a game world it
      // is refused word for word as an id that doesn't exist, so a guessed id tells nothing (pillar 5).
      if (!a || !a.detected || (a.def.layer === 'null' && !this.sector.lab)) return `no resolved anomaly ${id}`;
      return a.def.layer === 'null' ? `${a.designation} is in Nullspace: nothing of ours reaches it` : null;
    };
    // Instruments need it in space; the logbook works on faded sightings too.
    const needLive = (id: string): string | null => {
      const err = needAnomaly(id);
      const an = this.anomaly(id)!;
      return err ?? (an.left ? `${an.designation} has left the galaxy` : an.faded ? `${an.designation} has faded` : null);
    };
    switch (cmd.type) {
      case 'move': {
        if (!Array.isArray(cmd.unitIds) || cmd.unitIds.length === 0) return 'no units';
        if (new Set(cmd.unitIds).size !== cmd.unitIds.length) return 'each ship can be named only once';
        if (!Array.isArray(cmd.target) || cmd.target.length !== 3 || !cmd.target.every((x) => Number.isFinite(x))) return 'target must be three finite numbers';
        if (cmd.formation !== undefined && !isFormation(cmd.formation)) return `unknown formation (known: ${Object.keys(FORMATIONS).join(', ')})`;
        for (const id of cmd.unitIds) if (needUnit(id, 'move')) return needUnit(id, 'move');
        return null;
      }
      case 'stop': {
        if (!Array.isArray(cmd.unitIds) || cmd.unitIds.length === 0) return 'no units';
        for (const id of cmd.unitIds) if (needUnit(id, 'stop')) return needUnit(id, 'stop');
        return null;
      }
      case 'follow': {
        if (!Array.isArray(cmd.unitIds) || cmd.unitIds.length === 0) return 'no units';
        if (new Set(cmd.unitIds).size !== cmd.unitIds.length) return 'each ship can be named only once';
        if (cmd.formation !== undefined && !isFormation(cmd.formation)) return `unknown formation (known: ${Object.keys(FORMATIONS).join(', ')})`;
        for (const id of cmd.unitIds) if (needUnit(id, 'follow')) return needUnit(id, 'follow');
        const err = needUnit(cmd.targetId);
        if (err) return err;
        if (cmd.unitIds.includes(cmd.targetId)) return 'a ship cannot follow itself';
        const loop = this.leaders(cmd.targetId).find((u) => cmd.unitIds.includes(u.id));
        return loop ? `${this.unit(cmd.targetId)!.name} follows ${loop.name}: a ship can't follow its own follower` : null;
      }
      case 'scan':
        return needUnit(cmd.unitId, cmd.type) ?? needLive(cmd.anomalyId);
      case 'probe':
        return needUnit(cmd.unitId, cmd.type) ?? needLive(cmd.anomalyId);
      case 'weigh': {
        return needUnit(cmd.unitId, cmd.type) ?? needLive(cmd.anomalyId);
      }
      case 'sense': {
        const err = needUnit(cmd.unitId, cmd.type);
        if (err) return err;
        if (cmd.target === undefined) return null;
        if (!Array.isArray(cmd.target) || cmd.target.length !== 3 || !cmd.target.every((x) => Number.isFinite(x))) return 'target must be three finite numbers';
        return null;
      }
      case 'dock': {
        if (!Array.isArray(cmd.unitIds) || cmd.unitIds.length === 0) return 'no units';
        if (new Set(cmd.unitIds).size !== cmd.unitIds.length) return 'each ship can be named only once';
        const err = needHome(cmd.mothershipId);
        if (err) return err;
        const home = this.unit(cmd.mothershipId)!;
        if (!this.queuing && home.order?.type === 'ride' && ['riding', 'flipping', 'slowing'].includes(home.order.phase)) return `${home.name} is riding: dock before the ride or after it`;
        for (const id of cmd.unitIds) {
          const e = needUnit(id, 'dock');
          if (e) return e;
          if (KINDS[this.unit(id)!.kind].home) return `${this.unit(id)!.name} can't dock: it is the home the others dock in`;
        }
        // The hold's maximum (build order step 11c, Part 2): the ships coming in must fit.
        const coming = cmd.unitIds.map((id) => this.unit(id)!).filter((u) => !this.boundFor(u, home));
        const after = this.holdWeight(home) + coming.reduce((s, u) => s + UNIT_STATS[u.kind].mass, 0);
        if (after > this.player.maximum + 1e-9) return `${home.name}'s hold is full: its hull and hold would weigh ${fmtEnergy(after)}, and may weigh at most ${fmtEnergy(this.player.maximum)}. Clear some ballast first`;
        return null;
      }
      case 'ride': {
        const err = needUnit(cmd.unitId, cmd.type) ?? needLive(cmd.anomalyId);
        if (err) return err;
        // It can't ride while building (build order step 11c, Part 2).
        const busy = this.queuing ? undefined : this.unit(cmd.unitId)!.yard;
        if (busy) return `${this.unit(cmd.unitId)!.name} is ${yardWords(busy)}: it can't ride until its yard is done (or cancelled)`;
        if (!Array.isArray(cmd.target) || cmd.target.length !== 3 || !cmd.target.every((x) => Number.isFinite(x))) return 'target must be three finite numbers';
        const plan = this.plans.get(cmd);
        if (cmd.galaxy !== undefined && cmd.galaxy !== this.frameId && !plan) return `unknown galaxy ${cmd.galaxy}`;
        const m = this.unit(cmd.unitId)!, an = this.anomaly(cmd.anomalyId)!;
        if (dist3(plan?.target ?? cmd.target, an.pos) < 1) return 'target must be away from the sighting: where the pair goes';
        if (!this.queuing && (m.charge ?? 0) < MOTHERSHIP.minCharge) return `${m.name} needs more charge to ride; it refills while not riding`;
        // Only the player's own weighing says whether it pushes (nothing reads a hidden weight).
        const w = an.evidence.mass;
        if (!w) return `weigh ${an.designation} first: only a weight below zero pushes, and a pair needs a push`;
        if (w.value >= 0) return `${an.designation} weighs above zero (by your weighing): it pulls, and a pair needs a push`;
        // Past what its engines can give at all (by the player's weighing), it can't hold the gap (step
        // 11e). A light partner is held farther out, where its fall takes half the engines (step 11's
        // playtest), so it is too light only where that would be past RIDE.widest gaps; round a heavy one
        // the flip must still be held, as slowly as it may go, or the pair could never be brought to rest.
        const n = this.rideNumbers(m, an, w.value);
        if (n.rel > n.engines) return `${an.designation} pushes too hard to hold the gap (about ${n.rel.toFixed(1)} u/s² by your weighing, against engines of ${n.engines.toFixed(1)})`;
        if (-n.rel > n.engines) return `${an.designation} is too light for ${m.name} as it is: it would fall onto it faster than its engines can keep ahead (about ${(-n.rel).toFixed(1)} u/s² by your weighing, against engines of ${n.engines.toFixed(1)})`;
        if (n.rel + sq(RIDE.flipLeast) / (n.gap * RIDE.flipShare) > RIDE.most * n.engines)
          return `${an.designation} pushes so hard that ${m.name} couldn't hold the gap going round it to slow the pair (about ${n.rel.toFixed(1)} u/s² by your weighing, against engines of ${n.engines.toFixed(1)}): the pair could never be brought to rest`;
        return null;
      }
      case 'mine': {
        // A confirmed sighting only (step 11's point E): the miner must be tuned to its motion (build order step 11b).
        const err = needUnit(cmd.unitId, cmd.type) ?? needLive(cmd.anomalyId);
        if (err) return err;
        const an = this.anomaly(cmd.anomalyId)!;
        if (!this.player.economy) return 'there is nowhere to keep what it draws: this world has no economy';
        if (an.discovery?.tier !== 'confirmed') return `confirm ${an.designation} first: a miner has to be tuned to its motion, and only a confirmed sighting's motion is known`;
        if ((an.evidence.mass?.value ?? 0) < 0) return `${an.designation} weighs below zero (by your weighing): its motion gives nothing to draw`;
        if (!formOf(an.def.generator)) return `${an.designation}'s motion can't be drawn on`;
        return null;
      }
      case 'transfer': {
        // The Tender carries energy (build order step 11b).
        const err = needUnit(cmd.unitId, cmd.type);
        if (err) return err;
        const t = this.unit(cmd.unitId)!, to = this.unit(cmd.targetId);
        if (!this.player.economy) return 'there is nothing to transfer: this world has no economy';
        if (!to || to.id === t.id) return 'a transfer needs another ship (targetId)';
        if (to.dockedIn && !this.queuing) return `${to.name} is docked: undock it first`;
        if (!transferWay(to)) return `${to.name} has nothing to transfer: a Tender takes a miner's store, unloads into a Mothership, or tops up an Anchor's or a Tender's charge`;
        // A load (build order step 11c, Part 3): energy taken from a home's store.
        if (cmd.load === undefined) return null;
        if (!KINDS[to.kind].home || !to.stores) return `a Tender loads only from a Mothership's store, not from ${to.name}`;
        if (!cmd.load || !isEnergyForm(cmd.load.form)) return 'forms are spin, rhythm or heat';
        return typeof cmd.load.amount === 'number' && Number.isFinite(cmd.load.amount) && cmd.load.amount > 0 ? null : 'an amount above 0 to load';
      }
      case 'build': {
        // The yard (build order step 11c, Part 2): one of a kind it builds, at the fleet's limit or under.
        const err = needUnit(cmd.unitId, cmd.type);
        if (err) return err;
        const m = this.unit(cmd.unitId)!;
        const busy = this.yardProblem(m);
        if (busy) return busy;
        if (!isUnitKind(cmd.kind)) return `unknown kind (the yard builds ${KIND_LIST.filter((k) => KINDS[k].buildable).join(', ')})`;
        const k = KINDS[cmd.kind];
        if (!k.buildable) return `${m.name} can't build a${/^[aeiou]/i.test(k.name) ? 'n' : ''} ${k.name}: the yard builds ships and structures, not homes`;
        if (this.fleetCount() >= this.player.fleetLimit) return `the fleet is at its limit: ${this.player.fleetLimit} ships and structures, counting any being built; ${this.fleetRaise()}`;
        return null;
      }
      case 'ballast': {
        // Ballast (build order step 11c, Part 2): built up to the hold's maximum, or cleared back to heat.
        const err = needUnit(cmd.unitId, cmd.type);
        if (err) return err;
        const m = this.unit(cmd.unitId)!;
        const busy = this.yardProblem(m);
        if (busy) return busy;
        if (!(typeof cmd.amount === 'number' && Number.isFinite(cmd.amount) && cmd.amount !== 0)) return 'an amount of weight: above 0 builds ballast, below 0 clears it';
        // Clearing what it shows it carries is accepted (step 11's playtest: 2,259.95 shown as 2,260, and
        // clearing 2,260 refused): within what the figure rounds away, it clears all of it.
        if (cmd.amount < 0) return -cmd.amount > (m.ballast ?? 0) + ((m.ballast ?? 0) >= 10 ? 0.5 : 0.05) + 1e-9 ? `${m.name} carries ${fmtWeight(m.ballast ?? 0)} of ballast` : null;
        const room = this.player.maximum - this.holdWeight(m);
        if (cmd.amount > room + 1e-9) return `${m.name}'s hold has room for ${fmtWeight(Math.max(0, room))} more: its hull and hold may weigh at most ${fmtEnergy(this.player.maximum)}`;
        return null;
      }
      case 'cancelBuild': {
        const err = needUnit(cmd.unitId, cmd.type);
        if (err) return err;
        const m = this.unit(cmd.unitId)!;
        return m.yard ? null : `${m.name}'s yard is idle`;
      }
      case 'research': {
        // A Research Station in place (build order step 11c, Part 3): one level at a time.
        const err = needUnit(cmd.unitId, cmd.type);
        if (err) return err;
        const st = this.unit(cmd.unitId)!;
        if (!this.player.economy) return 'there is nothing to research with: this world has no economy';
        if (!st.placed) return `${st.name} isn't in place: undock it and fly it to where it will work`;
        if (st.researching) return `${st.name} is researching ${researchWords(st.researching)}: cancel it first`;
        if (this.pending.some((c) => c.type === 'research' && c.unitId === st.id)) return `${st.name} already has research ordered: one level at a time`;
        // An upgrade whose kind isn't found yet is refused in an unknown one's words (pillar 5).
        if (!isUpgradeId(cmd.upgrade) || !available(this.player, cmd.upgrade)) return `unknown upgrade (known: ${UPGRADE_IDS.filter((id) => available(this.player, id)).join(', ')})`;
        const id = cmd.upgrade, up = UPGRADES[id], level = levelOf(this.player, id);
        if (level >= up.levels.length) return `${up.label} is at its last level`;
        const elsewhere = this.fleetUnits().find((u) => u.researching?.upgrade === id);
        if (elsewhere || this.pending.some((c) => c.type === 'research' && c.upgrade === id)) return `${up.label} is already being researched${elsewhere ? ` at ${elsewhere.name}` : ''}`;
        const next = up.levels[level];
        return this.player.research < next.points ? `${up.label} ${level + 1} takes ${next.points} research points, and you have ${this.player.research}` : null;
      }
      case 'cancelResearch': {
        const err = needUnit(cmd.unitId, cmd.type);
        if (err) return err;
        const st = this.unit(cmd.unitId)!;
        return st.researching ? null : `${st.name} isn't researching anything`;
      }
      case 'convert': {
        // Energy from one form to another, at a loss (build order step 11a).
        const err = needUnit(cmd.unitId, cmd.type);
        if (err) return err;
        const m = this.unit(cmd.unitId)!;
        if (!this.player.economy || !m.stores) return 'there is no store to convert in: this world has no economy';
        if (!isEnergyForm(cmd.from) || !isEnergyForm(cmd.to)) return 'forms are spin, rhythm or heat';
        if (cmd.from === cmd.to) return 'convert from one form to another';
        if (!(typeof cmd.amount === 'number' && Number.isFinite(cmd.amount) && cmd.amount > 0)) return 'an amount above 0';
        return null;
      }
      case 'stopRide': {
        const err = needUnit(cmd.unitId, cmd.type);
        if (err) return err;
        const m = this.unit(cmd.unitId)!, o = m.order;
        if (o?.type !== 'ride') return `${m.name} isn't riding`;
        if (o.phase === 'travel') return `${m.name} isn't riding yet: it is still on its way (Hold cancels the order)`;
        if (o.phase !== 'riding') return `${m.name} is already bringing the pair to rest`;
        return null;
      }
      case 'undock': {
        if (!Array.isArray(cmd.unitIds) || cmd.unitIds.length === 0) return 'no units';
        for (const id of cmd.unitIds) {
          const e = needUnit(id, 'undock');
          if (e) return e;
          if (!this.unit(id)!.dockedIn) return `${this.unit(id)!.name} isn't docked`;
        }
        return null;
      }
      case 'soundRim': {
        const err = needUnit(cmd.unitId, cmd.type);
        if (err) return err;
        if (!this.rim()) return 'this galaxy has no rim to sound';
        if (cmd.direction === undefined) return null;
        if (!Array.isArray(cmd.direction) || cmd.direction.length !== 3 || !cmd.direction.every((x) => Number.isFinite(x))) return 'direction must be three finite numbers';
        return len3(cmd.direction) > 0 ? null : 'direction must point somewhere';
      }
      case 'projectionScan': {
        if (!Array.isArray(cmd.unitIds) || cmd.unitIds.length !== 2 || cmd.unitIds[0] === cmd.unitIds[1])
          return 'projection needs two different parallax scouts';
        return needUnit(cmd.unitIds[0], cmd.type) ?? needUnit(cmd.unitIds[1], cmd.type) ?? needLive(cmd.anomalyId);
      }
      case 'stabilize': {
        const err = needUnit(cmd.unitId, cmd.type) ?? needLive(cmd.anomalyId);
        if (err) return err;
        const u = this.unit(cmd.unitId)!;
        const holds = (cmd.time ?? true) || (cmd.place ?? true);
        return holds && !this.queuing && (u.charge ?? 0) < ANCHOR.minCharge ? `${u.name} needs more charge to hold anything; ${this.anchorRefills()}` : null;
      }
      case 'tow': {
        // A sighting, or a structure in place (step 11's playtest): exactly one of the two.
        if ((cmd.anomalyId === undefined) === (cmd.structureId === undefined)) return 'tow needs anomalyId or structureId (one of them)';
        const err = needUnit(cmd.unitId, cmd.type) ?? (cmd.structureId !== undefined ? this.towableStructure(cmd.structureId) : needLive(cmd.anomalyId!));
        if (err) return err;
        if (!Array.isArray(cmd.target) || cmd.target.length !== 3 || !cmd.target.every((x) => Number.isFinite(x))) return 'target must be three finite numbers';
        if (!this.queuing && (this.unit(cmd.unitId)!.charge ?? 0) < ANCHOR.minCharge) return `${this.unit(cmd.unitId)!.name} needs more charge to tow; ${this.anchorRefills()}`;
        return cmd.orbit === undefined ? null : this.orbitProblem(this.towedFor(cmd)!, cmd.orbit, cmd.target);
      }
      case 'beam': {
        const err = needUnit(cmd.unitId, cmd.type);
        if (err) return err;
        if (cmd.mode !== 'wide' && cmd.mode !== 'narrow' && cmd.mode !== 'off') return "beam mode is 'wide', 'narrow' or 'off'";
        if (cmd.mode === 'narrow') {
          const t = cmd.targetId ? this.unit(cmd.targetId) : undefined;
          if (!t || t.id === cmd.unitId || t.dockedIn) return 'a narrow beam needs another ship to beam to (targetId), not one docked';
        }
        const u = this.unit(cmd.unitId)!;
        return cmd.mode !== 'off' && (u.charge ?? 0) < TENDER.minCharge ? `${u.name} needs more charge to beam; it refills while nothing draws` : null;
      }
      case 'setAnchor': {
        const err = needUnit(cmd.unitId, cmd.type);
        if (err) return err;
        const u = this.unit(cmd.unitId)!;
        if (u.order?.type !== 'stabilize') return `${u.name} isn't with a sighting (send it with stabilize first)`;
        if (typeof cmd.time !== 'boolean' || typeof cmd.place !== 'boolean') return 'setAnchor needs time and place, each true or false';
        if (cmd.time && u.order.structure) return `${this.unit(u.order.anomalyId)?.name ?? 'A structure'} has no clock to hold: a structure only drifts`;
        const more = (cmd.time && !u.order.time) || (cmd.place && !u.order.place);
        return more && (u.charge ?? 0) < ANCHOR.minCharge ? `${u.name} needs more charge to hold anything; ${this.anchorRefills()}` : null;
      }
      case 'link': {
        const err = needAnomaly(cmd.anomalyId);
        if (err) return err;
        if (!this.logbook.entry(cmd.entryId)) return `no logbook entry ${cmd.entryId}`;
        if (this.logbook.entryOf(cmd.anomalyId)?.id === cmd.entryId) return 'that sighting is already in this entry';
        const an = this.anomaly(cmd.anomalyId)!;
        return this.keptTogether(an) ?? this.keptApart(an, cmd.entryId);
      }
      case 'unlink': {
        const err = needAnomaly(cmd.anomalyId);
        if (err) return err;
        if ((this.logbook.entryOf(cmd.anomalyId)?.anomalyIds.length ?? 0) <= 1) return 'that sighting is not linked to anything';
        return this.keptTogether(this.anomaly(cmd.anomalyId)!);
      }
      default:
        return 'unknown command';
    }
  }

  private apply(cmd: Command): void {
    this.applyOrder(cmd);
    // The warning it went ahead with (step 11e), after the order's own line, in the words its reply gave.
    const warning = this.warnings.get(cmd);
    if (warning === undefined) return;
    this.warnings.delete(cmd);
    const refs: GameEvent['refs'] = {};
    if ('unitId' in cmd) refs.unitIds = [cmd.unitId];
    else if ('unitIds' in cmd) refs.unitIds = [...cmd.unitIds];
    if ('anomalyId' in cmd) refs.anomalyId = cmd.anomalyId;
    this.emit('warning', warning, refs);
  }

  /**
   * What an accepted order may fall short of (refuse the impossible, warn the uncertain: build order
   * step 11e), worked out from the player's own view, for its reply's note and a chronicle line; null
   * when nothing is uncertain. Where the view can't tell (a sighting not weighed), it says so.
   */
  private warnOf(cmd: Command): string | null {
    const pct = (x: number) => `${Math.round(x * 100)}%`;
    const a = (name: string) => `a${/^[aeiou]/i.test(name) ? 'n' : ''} ${name}`;
    switch (cmd.type) {
      case 'ride': {
        const m = this.unit(cmd.unitId)!, an = this.anomaly(cmd.anomalyId)!, w = an.evidence.mass!.value;
        const plan = this.plans.get(cmd), target = plan?.target ?? cmd.target;
        const said: string[] = [];
        const n = this.rideNumbers(m, an, w);
        if (n.rel > RIDE.heavyShare * RIDE.most * n.engines)
          said.push(`${an.designation} pushes nearly as hard as ${m.name}'s engines can hold the gap (about ${n.rel.toFixed(1)} u/s² by your weighing, against engines of ${n.engines.toFixed(1)}): if it weighs more than you measured, the gap may not hold.`);
        // What the order can foresee of the flip (step 11's playtest): its throw sideways against the
        // pair's speed, and whether the pair is held below the speed it would reach.
        const look = this.rideOutlook(m, an, target, w);
        if (look.topped)
          said.push(`With these weights ${m.name} can hold the pair only to about ${Math.round(look.peak)} u/s, so it flips early and glides the rest of the way: it may come to rest short of the point${plan ? ', and if that is slower than the rim lets out, the pair turns back at the rim and parts' : ''}.`);
        if (look.thrown >= RIDE.throwShare * look.peak)
          said.push(`Going round ${an.designation} to slow the pair, ${m.name} will throw it sideways at about ${Math.round(look.thrown)} u/s against about ${Math.round(look.peak)} along the way, so it may come to rest short of the point or off to one side: a longer ride throws less for its speed, and so does a lighter Mothership.`);
        // Its partner should last the ride (the step 10 playtest). Its clock shows how long it has: the
        // share left, and how fast that drains. Getting round to it, its clock runs as it runs now;
        // riding, the Mothership and each ship docked in it (or on its way to dock) count as at work
        // on it, and at speed its clock runs slow. (Measured in the lab's cross: every ride it lets go lasts,
        // the heaviest crossing partners with the least to spare, about 7% of their lives.)
        if (Number.isFinite(an.life) && an.lifeMax > 0) {
          const ride = this.rideEstimate(m, an, target, w);
          const lab = this.labSpawn;
          const aboard = this.units.filter((d) => d.dockedIn === m.id || (d.order?.type === 'dock' && d.order.mothershipId === m.id)).length;
          const riding = clockRate(1 + aboard, false, lab ? { witness: lab.witness, anchor: lab.anchor, floor: lab.floor } : undefined);
          const round = dist3(m.pos, an.pos) / UNIT_STATS.mothership.maxSpeed + RIDE.gettingRound;
          const takes = round * an.rate + ride.proper * riding;
          const share = (x: number) => `${Math.min(100, Math.round((x / an.lifeMax) * 100))}%`;
          if (an.life < takes) said.push(`${an.designation} may fade before the pair comes to rest: the ride would take about ${share(takes)} of its life, and it has ${share(an.life)} left.`);
        }
        // A ride within the galaxy: its charge, as a crossing's is (a crossing says so in its plan's words).
        if (!plan) {
          const need = this.rideEstimate(m, an, cmd.target, w).charge, has = m.charge ?? 0;
          if (need > has) said.push(`Holding the gap would take about ${pct(need)} of ${m.name}'s charge (by your weighing), and it has ${pct(has)}: it may run out, and then the pair parts.`);
        }
        return said.length ? said.join(' ') : null;
      }
      case 'mine': {
        const u = this.unit(cmd.unitId)!;
        return u.stores && storeTotal(u.stores) >= this.carryOf(u) ? `${u.name}'s store is full: once tuned it stops at once, unless it is emptied first (dock it, or send a Tender).` : null;
      }
      case 'transfer':
        return this.transferWarning(cmd);
      case 'build': {
        const m = this.unit(cmd.unitId)!, k = KINDS[cmd.kind], cost = buildCost(cmd.kind, this.laws.c);
        return m.stores!.heat < cost ? `${m.name}'s store holds ${fmtEnergy(m.stores!.heat)} heat, and ${a(k.name)} takes ${fmtEnergy(cost)}: the yard builds as heat comes in (the reactor makes ${ENERGY.reactor} a second), and ${m.name} can't ride until it is done.` : null;
      }
      case 'ballast': {
        if (cmd.amount < 0) {
          // What the store has no room for radiates away (step 11's playtest): the reactor fills it too
          // while the yard works.
          const m = this.unit(cmd.unitId)!, clearing = Math.min(-cmd.amount, m.ballast ?? 0), back = clearing * this.laws.c * this.laws.c;
          const room = Math.max(0, ENERGY.capacity.heat - m.stores!.heat - ENERGY.reactor * (back / YARD.rate)), lost = back - room;
          if (lost <= 1) return null;
          return `${m.name}'s store has room for about ${fmtEnergy(room)} more heat, and clearing ${fmtWeight(clearing)} of ballast gives back ${fmtEnergy(back)}: about ${fmtEnergy(lost)} radiates away${m.converting ? ' (a conversion under way changes how much)' : ''}.`;
        }
        const m = this.unit(cmd.unitId)!, heat = cmd.amount * this.laws.c * this.laws.c;
        return heat > m.stores!.heat ? `${m.name}'s store holds ${fmtEnergy(m.stores!.heat)} heat, and ${fmtWeight(cmd.amount)} of ballast takes ${fmtEnergy(heat)}: the yard builds it as heat comes in (the reactor makes ${ENERGY.reactor} a second), and ${m.name} can't ride until it is done.` : null;
      }
      case 'convert': {
        const m = this.unit(cmd.unitId)!, have = m.stores![cmd.from];
        return cmd.amount > have ? `${m.name}'s store holds only ${Math.floor(have)} ${cmd.from}: it converts what there is, and stops when its ${cmd.from} runs out.` : null;
      }
      case 'research': {
        const st = this.unit(cmd.unitId)!, c = this.chargeOf(st), id = cmd.upgrade as UpgradeId;
        const level = levelOf(this.player, id), lv = UPGRADES[id].levels[level], has = (st.charge ?? 0) * (c?.full ?? 0);
        return c && lv.rhythm > has + 1e-6 ? `${st.name} holds ${fmtEnergy(has)} rhythm, and ${UPGRADES[id].label} ${level + 1} draws ${fmtEnergy(lv.rhythm)} as it goes: once its charge is spent it stops, and waits for a Tender to top it up.` : null;
      }
      case 'tow': {
        const u = this.unit(cmd.unitId)!, an = this.towedFor(cmd)!;
        // A structure's weight is stated (step 11's playtest); a sighting's is the player's weighing.
        const w = an.unit ? this.massOf(an.unit) : this.anomaly(an.def.id)!.evidence.mass?.value;
        const said: string[] = [];
        if (w === undefined) said.push(`${an.designation} isn't weighed, so what the tow takes of ${u.name}'s charge can't be told: a heavy sighting can run it dry before it gets there, and out of charge it lets go.`);
        else {
          const need = this.towCost(an, cmd.target, w, u) * this.chargeScale(u), has = u.charge ?? 0, moving = this.towWrongWay(an, cmd.target, u);
          if (need >= has) said.push(`${u.name} may run out of charge before it gets ${an.designation} there: by ${an.unit ? 'its stated weight' : 'your weighing'} the tow takes roughly ${pct(need)} of a full charge${moving >= TOW_COST.moving ? `, ${an.designation}'s own motion of about ${Math.round(moving)} u/s off the way taken off first` : ''}, and it has ${pct(has)}. Out of charge, it lets go, and ${an.designation} coasts on.`);
        }
        if (cmd.orbit !== undefined) {
          const core = this.anomaly(cmd.orbit)!, safe = this.orbitLeast(an, core, core.evidence.mass!.value, TOW.orbitShare);
          if (dist3(cmd.target, core.pos) < safe) said.push(`That orbit is close to ${core.designation}: at the weight you measured it pulls there more than ${pct(TOW.orbitShare)} of what the Anchor can, so its charge may run out before the orbit settles. At least ${Math.ceil(safe)} from it is safe.`);
        }
        return said.length ? said.join(' ') : null;
      }
      case 'move': {
        // A move ends a ride (step 11's playtest, measured: its partner flew on at the pair's speed,
        // falling toward the Mothership as it passed, as near as 8, and was lost as a partner).
        const said: string[] = [];
        for (const id of cmd.unitIds) {
          const m = this.unit(id), o = m?.order;
          if (!m || o?.type !== 'ride' || !RIDING.has(o.phase)) continue;
          const an = this.anomaly(o.anomalyId);
          if (!an) continue;
          said.push(`${m.name} is riding ${an.designation}: a move ends the ride, and ${an.designation} flies on at about ${Math.round(len3(an.vel))} u/s, falling toward ${m.name} as it passes, perhaps close. ${o.phase === 'riding' ? 'Stop the ride instead to bring the pair to rest.' : 'The pair is already slowing: let the ride finish to bring it to rest.'}`);
        }
        return said.length ? said.join(' ') : null;
      }
      default:
        return null;
    }
  }

  /** A transfer that moves less than it might (step 11e): what fits, or what there is, from the stores as they are now. */
  private transferWarning(cmd: Extract<Command, { type: 'transfer' }>): string | null {
    const t = this.unit(cmd.unitId)!, to = this.unit(cmd.targetId)!, s = t.stores ?? noStores();
    const room = Math.max(0, this.carryOf(t) - storeTotal(s));
    if (cmd.load) {
      const have = to.stores?.[cmd.load.form] ?? 0, can = Math.min(have, room);
      if (cmd.load.amount <= can + 1e-6) return null;
      return `${t.name} can load only ${fmtEnergy(can)} ${cmd.load.form} of the ${fmtEnergy(cmd.load.amount)} asked: ${room < have ? `it has room for ${fmtEnergy(room)} more` : `${to.name}'s store holds ${fmtEnergy(have)}`}.`;
    }
    const way = transferWay(to);
    if (way === 'take') {
      const there = storeTotal(to.stores ?? noStores());
      return there > room + 1e-6 ? `${t.name} has room for ${fmtEnergy(room)}, and ${to.name} carries ${fmtEnergy(there)}: the rest stays in ${to.name}.` : null;
    }
    if (way === 'unload') {
      const free = (f: EnergyForm) => Math.max(0, ENERGY.capacity[f] - (to.stores?.[f] ?? 0));
      const over = ENERGY_FORMS.filter((f) => s[f] > free(f) + 1e-6);
      return over.length ? `${to.name}'s store has room for only ${over.map((f) => `${fmtEnergy(free(f))} more ${f}`).join(' and ')}: the rest stays in ${t.name}.` : null;
    }
    const c = this.chargeOf(to);
    if (!c) return null;
    const lacks = (1 - (to.charge ?? 0)) * c.full, has = s[c.form];
    if (lacks <= 1e-6) return null;
    if (has <= 1e-6) return `${t.name} carries no ${c.form}: it has nothing to top up ${to.name}'s charge with.`;
    return has < lacks - 1e-6 ? `${t.name} carries ${fmtEnergy(has)} ${c.form}, and ${to.name}'s charge lacks ${fmtEnergy(lacks)}: it fills ${Math.round((has / lacks) * 100)}% of what is missing.` : null;
  }

  /**
   * Why a structure can't be towed (step 11's playtest), or null: only one in place, drifting with its
   * engines off for good. A ship flies itself; a structure still docked or on its way to its place is
   * under orders of its own.
   */
  private towableStructure(id: string): string | null {
    const s = this.unit(id);
    if (!s) return `unknown unit ${id}`;
    if (KINDS[s.kind].category !== 'structure') return `${s.name} flies itself: the Anchor tows sightings and structures in place`;
    if (s.dockedIn) return `${s.name} is docked: it can't be towed until it is in place`;
    if (!s.placed) return `${s.name} isn't in place yet: it is still flying to its place under its own orders`;
    return null;
  }

  /** A structure as the Anchor reads it (step 11's playtest): where it is and how big, its name, and itself. */
  private structureTowed(s: Unit): Towed {
    // It keeps its distance as from a small sighting (TOW.structureRadius), so its pull stays as gentle.
    return { def: { id: s.id, radius: Math.max(UNIT_STATS[s.kind].radius, TOW.structureRadius) }, pos: s.pos, vel: s.vel, designation: s.name, faded: false, unit: s };
  }

  /** What an Anchor's order holds or tows: its sighting, or its structure in place. */
  private towedOf(o: StabilizeOrder): Towed | undefined {
    if (!o.structure) return this.anomaly(o.anomalyId);
    const s = this.unit(o.anomalyId);
    return s ? this.structureTowed(s) : undefined;
  }

  /** What a tow command names: its sighting, or its structure. */
  private towedFor(cmd: Extract<Command, { type: 'tow' }>): Towed | undefined {
    if (cmd.structureId === undefined) return this.anomaly(cmd.anomalyId ?? '');
    const s = this.unit(cmd.structureId);
    return s ? this.structureTowed(s) : undefined;
  }

  /** Who an Anchor's line names: the Anchor and its sighting, or the Anchor and its structure. */
  private towRefs(u: Unit, t: Towed): GameEvent['refs'] {
    return t.unit ? { unitIds: [u.id, t.unit.id] } : { unitIds: [u.id], anomalyId: t.def.id };
  }

  /**
   * Roughly what a tow takes of the Anchor's charge, from the player's weighing (step 11e; TOW_COST).
   * It counts the target's own motion (step 11's playtest: a flow moving at 11 u/s took the whole charge
   * and ended farther off): where it will be once the Anchor (`by`) reaches it, and what of its motion
   * points off the way, which the tractor takes off first at its strongest pull, carried on meanwhile.
   */
  private towCost(an: Towed, target: Vec3, weighed: number, by?: Unit): number {
    const gap = an.def.radius + ANCHOR.closest;
    const strain = Math.max(TOW_COST.least, (this.laws.G * Math.abs(weighed)) / (gap * gap) / UNIT_STATS.anchor.accel + TOW_COST.extra);
    const at = add3(an.pos, scale3(an.vel, by ? dist3(by.pos, an.pos) / UNIT_STATS.anchor.maxSpeed : 0));
    const wrong = this.towWrongWay(an, target, by), most = (TOW.margin * this.laws.G * UNIT_STATS.anchor.mass) / (gap * gap);
    return (strain * (TOW_COST.seconds + (dist3(target, at) + (wrong * wrong) / (2 * most)) / TOW.speed + wrong / most)) / ANCHOR.placeSeconds;
  }

  /** How fast a towed thing moves off the way to its target (step 11's playtest): away from it, or across. */
  private towWrongWay(an: Towed, target: Vec3, by?: Unit): number {
    const at = add3(an.pos, scale3(an.vel, by ? dist3(by.pos, an.pos) / UNIT_STATS.anchor.maxSpeed : 0));
    const dir = norm3(sub3(target, at), [1, 0, 0]), along = dot3(an.vel, dir);
    return hypot(Math.max(0, -along), len3(sub3(an.vel, scale3(dir, along))));
  }

  /** How near a tow may put a sighting in orbit round a core weighed at `weighed`: where the core pulls `share` of the tractor's strongest pull on it. */
  private orbitLeast(an: Towed, core: AnomalyRuntime, weighed: number, share: number): number {
    const near = an.def.radius + ANCHOR.closest;
    const most = (share * UNIT_STATS.anchor.mass) / (near * near);
    return Math.max(core.def.radius + an.def.radius, Math.sqrt(weighed / most));
  }

  /** Where an Anchor's charge comes back: docked, from the Mothership's rhythm, in a world with an economy. */
  private anchorRefills(): string {
    return this.player.economy ? 'it refills docked in the Mothership, from its rhythm' : 'it refills while not holding';
  }

  private applyOrder(cmd: Command): void {
    this.log.push({ tick: this.tick, type: 'command', data: cmd });
    switch (cmd.type) {
      case 'move': {
        const units = cmd.unitIds.map((id) => this.unit(id)!);
        // The formation places each ship, clear of where every other ship will come to rest.
        // The HUD's move preview runs the same function on the same view of the fleet.
        const slots = formationSlots(cmd.formation ?? DEFAULT_FORMATION, {
          ships: units.map((u) => ({ id: u.id, pos: u.pos, radius: UNIT_STATS[u.kind].radius })),
          target: cmd.target,
          others: this.units.filter((u) => !cmd.unitIds.includes(u.id) && !u.dockedIn).map((u) => ({ pos: restPoint(u), radius: UNIT_STATS[u.kind].radius })),
        });
        units.forEach((u, i) => {
          this.cancel(u);
          u.order = { type: 'move', target: slots[i] };
        });
        this.emit('order_issued', `${names(units)}: move.`, { unitIds: cmd.unitIds });
        return;
      }
      case 'follow': {
        const lead = this.unit(cmd.targetId)!;
        const units = cmd.unitIds.map((id) => this.unit(id)!);
        // Each takes a place beside it as a move would (clear of its hull and of where the other
        // ships rest), then keeps that place relative to it.
        const slots = formationSlots(cmd.formation ?? DEFAULT_FORMATION, {
          ships: units.map((u) => ({ id: u.id, pos: u.pos, radius: UNIT_STATS[u.kind].radius })),
          target: lead.pos,
          others: this.units
            .filter((u) => !cmd.unitIds.includes(u.id) && !u.dockedIn)
            .map((u) => ({ pos: u === lead ? lead.pos : restPoint(u), radius: UNIT_STATS[u.kind].radius })),
        });
        units.forEach((u, i) => {
          this.cancel(u);
          u.order = { type: 'follow', targetId: lead.id, station: slots[i], offset: sub3(slots[i], lead.pos) };
        });
        this.emit('order_issued', `${names(units)}: follow ${lead.name}.`, { unitIds: [...cmd.unitIds, lead.id] });
        return;
      }
      case 'stop': {
        const units = cmd.unitIds.map((id) => this.unit(id)!);
        // A miner at work stops drawing; beside a heavy sighting it backs out first (step 11e).
        const mining = units.filter((u) => u.order?.type === 'mine' && (u.order.phase === 'tuning' || u.order.phase === 'working'));
        const held = units.filter((u) => !mining.includes(u));
        for (const u of held) this.cancel(u);
        if (held.length) this.emit('order_issued', `${names(held)}: hold position.`, { unitIds: held.map((u) => u.id) });
        for (const u of mining) {
          const o = u.order as MineOrder;
          this.stopMining(u, this.anomaly(o.anomalyId)!, o, 'told to stop');
        }
        return;
      }
      case 'scan':
      case 'probe': {
        const u = this.unit(cmd.unitId)!;
        const an = this.anomaly(cmd.anomalyId)!;
        this.cancel(u);
        const depth = cmd.type === 'scan' && cmd.depth === 'deep' ? 'deep' : 'quick';
        const standoff = cmd.type === 'scan' ? SCAN_MODES[depth].standoff : 15;
        const dir = norm3(sub3(u.pos, an.pos), [1, 0, 0]);
        const offset = scale3(dir, an.def.radius + standoff);
        const station = add3(an.pos, offset);
        u.order =
          cmd.type === 'scan'
            ? { type: 'scan', anomalyId: an.def.id, station, offset, phase: 'travel', ticks: 0, depth, seconds: SCAN_MODES[depth].seconds }
            : { type: 'probe', anomalyId: an.def.id, station, offset, phase: 'travel', ticks: 0, series: [] };
        const verb = cmd.type === 'scan' ? `${depth} spatial scan of` : 'dynamics probe of';
        this.emit('order_issued', `${u.name}: ${verb} ${an.designation}.`, { unitIds: [u.id], anomalyId: an.def.id });
        return;
      }
      case 'projectionScan': {
        const [a, b] = cmd.unitIds.map((id) => this.unit(id)!);
        const an = this.anomaly(cmd.anomalyId)!;
        // Surveying again with the same pair is not a cancellation worth announcing.
        if (a.order?.type === 'pair' && a.order.partnerId === b.id) a.order = b.order = null;
        this.cancel(a);
        this.cancel(b);
        // A survey starts from the clearest view an earlier one read here, or from where the scouts come in.
        const view = an.surveyBest?.view ?? viewFrom(an.pos, scale3(add3(a.pos, b.pos), 0.5));
        const [sa, sb] = pairStations(an.pos, an.def.radius, view);
        an.views++;
        const survey = startSurvey(cmd.depth === 'deep' ? 'deep' : 'quick', view);
        const base = {
          type: 'pair' as const,
          anomalyId: an.def.id,
          view,
          phase: 'travel' as const,
          ticks: 0,
          watchFrom: this.tick,
          survey,
        };
        a.order = { ...base, station: sa, partnerId: b.id, leader: true };
        b.order = { ...base, station: sb, partnerId: a.id, leader: false };
        const what = survey.depth === 'deep' ? 'deep survey of' : 'survey of';
        this.emit('order_issued', `${a.name} + ${b.name}: ${what} ${an.designation}.`, {
          unitIds: [a.id, b.id],
          anomalyId: an.def.id,
        });
        return;
      }
      case 'stabilize': {
        const u = this.unit(cmd.unitId)!;
        const an = this.anomaly(cmd.anomalyId)!;
        this.cancel(u);
        const dir = norm3(sub3(u.pos, an.pos), [1, 0, 0]);
        const offset = scale3(dir, an.def.radius + ANCHOR.standoff);
        const time = cmd.time ?? true, place = cmd.place ?? true;
        u.order = { type: 'stabilize', anomalyId: an.def.id, station: add3(an.pos, offset), offset, phase: 'travel', time, place };
        this.emit('order_issued', `${u.name}: ${holdWords(time, place)} ${an.designation}.`, { unitIds: [u.id], anomalyId: an.def.id });
        return;
      }
      case 'tow': {
        // Its Place with a destination (build order step 10b): to the sighting first, then the tractor
        // heads it there. A structure in place is towed the same way (step 11's playtest).
        const u = this.unit(cmd.unitId)!;
        const an = this.towedFor(cmd)!;
        this.cancel(u);
        const offset = scale3(norm3(sub3(u.pos, an.pos), [1, 0, 0]), an.def.radius + ANCHOR.standoff);
        const target = [...cmd.target] as Vec3;
        let tow: Tow = { target, settled: 0 };
        const core = cmd.orbit ? this.anomaly(cmd.orbit)! : undefined;
        if (core) {
          // The orbit's plane holds the core, the target and where the sighting is now (flat, if those line up).
          const out = sub3(target, core.pos);
          let normal = cross3(out, sub3(an.pos, core.pos));
          if (!(len3(normal) > 1e-6 * len3(out) * Math.max(len3(sub3(an.pos, core.pos)), 1))) normal = cross3(out, Math.abs(out[1]) < 0.9 * len3(out) ? [0, 1, 0] : [1, 0, 0]);
          tow = { target, orbit: core.def.id, radius: len3(out), mass: core.evidence.mass!.value, normal: norm3(normal, [0, 1, 0]), settled: 0 };
        }
        u.order = { type: 'stabilize', anomalyId: an.def.id, ...(an.unit ? { structure: true } : {}), station: add3(an.pos, offset), offset, phase: 'travel', time: false, place: true, tow };
        this.emit('order_issued', `${u.name}: tow ${an.designation}${core ? ` into orbit round ${core.designation}` : ' there'}.`, this.towRefs(u, an));
        return;
      }
      case 'weigh': {
        const u = this.unit(cmd.unitId)!;
        const an = this.anomaly(cmd.anomalyId)!;
        this.cancel(u);
        const offset = scale3(norm3(sub3(u.pos, an.pos), [1, 0, 0]), an.def.radius + GRAVIMETER.standoff);
        u.order = { type: 'weigh', anomalyId: an.def.id, station: add3(an.pos, offset), offset, phase: 'travel', ticks: 0 };
        this.emit('order_issued', `${u.name}: weigh ${an.designation}.`, { unitIds: [u.id], anomalyId: an.def.id });
        return;
      }
      case 'sense': {
        const u = this.unit(cmd.unitId)!;
        this.cancel(u);
        u.order = { type: 'sense', station: cmd.target ? ([...cmd.target] as Vec3) : ([...u.pos] as Vec3), phase: 'travel', ticks: 0 };
        this.emit('order_issued', `${u.name}: sense the pull ${cmd.target ? 'there' : 'here'}.`, { unitIds: [u.id] });
        return;
      }
      case 'dock': {
        const m = this.unit(cmd.mothershipId)!;
        const units = cmd.unitIds.map((id) => this.unit(id)!);
        for (const u of units) {
          this.cancel(u);
          u.order = { type: 'dock', mothershipId: m.id, station: [...m.pos] as Vec3, phase: 'travel' };
        }
        this.emit('order_issued', `${names(units)}: dock in ${m.name}.`, { unitIds: cmd.unitIds });
        return;
      }
      case 'ride': {
        const m = this.unit(cmd.unitId)!, an = this.anomaly(cmd.anomalyId)!;
        this.cancel(m);
        // A crossing ride (build order step 10c) rides for the point the crossing carries to its goal.
        const plan = this.plans.get(cmd);
        const target = plan?.target ?? cmd.target;
        const dir = norm3(sub3(target, an.pos), [1, 0, 0]);
        m.order = { type: 'ride', anomalyId: an.def.id, target: [...target] as Vec3, dir, station: add3(an.pos, scale3(dir, this.rideGap(m, an))), phase: 'travel', off: 0, ...(plan ? { goal: { galaxy: plan.goal.galaxy, target: [...plan.goal.target] as Vec3 } } : {}) };
        this.emit('order_issued', `${m.name}: to ride ${an.designation} to the point chosen${plan?.words ?? '.'}`, { unitIds: [m.id], anomalyId: an.def.id });
        // Ships still on their way to dock say so (step 11): the ride doesn't wait for them.
        const coming = this.onTheirWay(m);
        if (coming.length) this.emit('ride', notAboardWords(m, coming), { unitIds: coming.map((u) => u.id), anomalyId: an.def.id });
        return;
      }
      case 'stopRide': {
        const m = this.unit(cmd.unitId)!;
        this.startFlip(m, m.order as RideOrder, true);
        return;
      }
      case 'build': {
        // The yard (economyTick), at its pace: named now, so its card can say what it builds.
        const m = this.unit(cmd.unitId)!, k = KINDS[cmd.kind], n = this.nextNumber(k.tag);
        const y = { job: 'ship' as const, kind: cmd.kind, id: `${k.tag}-${n}`, name: `${k.name} ${n}`, need: buildCost(cmd.kind, this.laws.c), done: 0 };
        m.yard = y;
        this.emit('yard', `${m.name}: building ${y.name}, ${fmtEnergy(y.need)} heat, about ${fmtDuration(buildSeconds(cmd.kind, this.laws.c))}.`, { unitIds: [m.id] });
        // The fleet at its limit says so (step 11's playtest), and how to raise it.
        if (this.fleetCount() >= this.player.fleetLimit) this.emit('yard', `The fleet is at its limit: ${this.player.fleetLimit} ships and structures, counting ${y.name}; ${this.fleetRaise()}.`, { unitIds: [m.id] });
        return;
      }
      case 'ballast': {
        const m = this.unit(cmd.unitId)!, c2 = this.laws.c * this.laws.c, now = m.ballast ?? 0;
        const amount = cmd.amount < 0 ? -Math.min(-cmd.amount, now) : cmd.amount;
        const need = Math.abs(amount) * c2, about = fmtDuration(need / YARD.rate);
        m.yard = { job: amount > 0 ? 'ballast' : 'clear', to: now + amount, need, done: 0, lost: 0 };
        this.emit(
          'yard',
          cmd.amount > 0
            ? `${m.name}: building ${fmtWeight(cmd.amount)} of ballast from ${fmtEnergy(need)} heat, about ${about}.`
            : `${m.name}: clearing ${fmtWeight(-amount)} of ballast back to heat, about ${about}.`,
          { unitIds: [m.id] },
        );
        return;
      }
      case 'cancelBuild':
        this.yardCancel(this.unit(cmd.unitId)!);
        return;
      case 'research': {
        // Its points paid now; its rhythm drawn as it works (economyTick).
        const st = this.unit(cmd.unitId)!, id = cmd.upgrade as keyof typeof UPGRADES, up = UPGRADES[id], level = levelOf(this.player, id) + 1, lv = up.levels[level - 1];
        this.player.research -= lv.points;
        st.researching = { upgrade: id, level, need: lv.rhythm, done: 0 };
        this.emit('research', `${st.name}: researching ${up.label} ${level} for ${lv.points} points and ${fmtEnergy(lv.rhythm)} rhythm, about ${fmtDuration(lv.seconds)}.`, { unitIds: [st.id] });
        return;
      }
      case 'cancelResearch': {
        const st = this.unit(cmd.unitId)!, r = st.researching!, up = UPGRADES[r.upgrade], lv = up.levels[r.level - 1];
        delete st.researching;
        this.player.research += lv.points;
        this.emit('research', `${st.name} stops researching ${up.label} ${r.level}: its ${lv.points} points come back; the ${fmtEnergy(r.done)} rhythm spent stays spent.`, { unitIds: [st.id] });
        return;
      }
      case 'convert': {
        // Over time, in its converter (economyTick): no conversion is instant (the operator, 2026-12-07).
        const m = this.unit(cmd.unitId)!;
        if (m.converting) this.endConversion(m, 'replaced by a new one');
        m.converting = { from: cmd.from, to: cmd.to, left: cmd.amount, taken: 0, added: 0 };
        this.emit('converted', convertStartWords(m.name, cmd.from, cmd.to, cmd.amount), { unitIds: [m.id] });
        return;
      }
      case 'mine': {
        const u = this.unit(cmd.unitId)!, an = this.anomaly(cmd.anomalyId)!;
        this.cancel(u);
        u.stores ??= noStores();
        // As close as its engines hold against the pull, with a quarter to spare: it feels the pull, as
        // any ship does. Its own engines, not a beam's boost, which can end, and as a full store leaves
        // them (step 11f: energy weighs), so the place holds as it fills.
        const dir = norm3(sub3(u.pos, an.pos), [1, 0, 0]);
        const offset = scale3(dir, workingRange(an.def.radius, an.mass, UNIT_STATS[u.kind].radius, fullEngines(u.kind, this.laws.c, this.carryOf(u), this.chargeOf(u)?.full), this.laws.G));
        const form = formOf(an.def.generator)!;
        u.order = { type: 'mine', anomalyId: an.def.id, station: add3(an.pos, offset), offset, axis: circleAxis(dir, an.vel), phase: 'travel', ticks: 0, form, gathered: 0 };
        this.emit('order_issued', `${u.name}: to mine ${an.designation} for its ${form}.`, { unitIds: [u.id], anomalyId: an.def.id });
        return;
      }
      case 'transfer': {
        const t = this.unit(cmd.unitId)!, to = this.unit(cmd.targetId)!;
        this.cancel(t);
        t.stores ??= noStores();
        const way = transferWay(to);
        if (way === 'take') to.stores ??= noStores();
        t.order = { type: 'transfer', targetId: to.id, station: [...t.pos] as Vec3, phase: 'travel', moved: noStores(), ...(cmd.load ? { load: { form: cmd.load.form, amount: cmd.load.amount } } : {}) };
        const what = cmd.load ? `load ${fmtEnergy(cmd.load.amount)} ${cmd.load.form} from ${to.name}` : way === 'take' ? `take ${to.name}'s store` : way === 'unload' ? `unload into ${to.name}` : `top up ${to.name}'s charge`;
        this.emit('order_issued', `${t.name}: to ${what}.`, { unitIds: [t.id, to.id] });
        return;
      }
      case 'undock': {
        // Out beside the Mothership, each clear of its hull and of where the others rest, at its pace.
        const units = cmd.unitIds.map((id) => this.unit(id)!);
        for (const m of new Set(units.map((u) => u.dockedIn!))) {
          const ship = this.unit(m)!;
          const out = units.filter((u) => u.dockedIn === m);
          const slots = formationSlots(DEFAULT_FORMATION, {
            ships: out.map((u) => ({ id: u.id, pos: ship.pos, radius: UNIT_STATS[u.kind].radius })),
            target: ship.pos,
            others: this.units.filter((u) => !u.dockedIn && !out.includes(u)).map((u) => ({ pos: u === ship ? ship.pos : restPoint(u), radius: UNIT_STATS[u.kind].radius })),
          });
          out.forEach((u, i) => {
            delete u.dockedIn;
            u.pos = [...slots[i]] as Vec3;
            u.vel = [...ship.vel] as Vec3;
            // It launches: straight out until clear of the Mothership's pull (step 11's playtest).
            u.launch = ship.id;
          });
          this.emit('order_completed', `${names(out)}: undocked from ${ship.name}, flying clear of its pull.`, { unitIds: out.map((u) => u.id) });
        }
        return;
      }
      case 'soundRim': {
        // Out along the way given (its own bearing out from the centre if none), until it feels the rim.
        const u = this.unit(cmd.unitId)!;
        this.cancel(u);
        const dir = norm3(cmd.direction ? ([...cmd.direction] as Vec3) : u.pos, [1, 0, 0]);
        u.order = { type: 'soundRim', dir, station: add3(u.pos, scale3(dir, 1e6)), phase: 'travel', ticks: 0 };
        this.emit('order_issued', `${u.name}: sound the rim that way.`, { unitIds: [u.id] });
        return;
      }
      case 'beam': {
        const u = this.unit(cmd.unitId)!;
        u.beam = cmd.mode === 'off' ? undefined : { mode: cmd.mode, ...(cmd.mode === 'narrow' ? { targetId: cmd.targetId } : {}) };
        // A narrow beam keeps the Tender with the ship it powers; off or wide, it stays where it is.
        const keeps = cmd.mode === 'narrow' && this.followBeam(u, this.unit(cmd.targetId!)!);
        if (cmd.mode !== 'narrow' && u.order?.type === 'follow' && u.order.byBeam) u.order = null;
        const words =
          cmd.mode === 'off'
            ? 'beam off'
            : cmd.mode === 'wide'
              ? `beaming power to every ship within ${TENDER.wideRange}`
              : `beaming power to ${this.unit(cmd.targetId!)!.name}${keeps ? ', and keeping with it' : ''}`;
        this.emit('order_issued', `${u.name}: ${words}.`, { unitIds: [u.id, ...(cmd.mode === 'narrow' ? [cmd.targetId!] : [])] });
        return;
      }
      case 'setAnchor': {
        const u = this.unit(cmd.unitId)!;
        const o = u.order as Extract<Order, { type: 'stabilize' }>;
        o.time = cmd.time;
        o.place = cmd.place;
        // Switching its holds ends a tow: it holds the sighting where it is.
        delete o.tow;
        if (o.phase !== 'travel') o.phase = o.time || o.place ? 'holding' : 'following';
        const t = this.towedOf(o)!;
        this.emit('order_issued', `${u.name}: ${holdWords(o.time, o.place)} ${t.designation}.`, this.towRefs(u, t));
        return;
      }
      case 'link': {
        const an = this.anomaly(cmd.anomalyId)!;
        const others = this.members(cmd.entryId).map((m) => m.designation);
        this.logbook.link(cmd.anomalyId, cmd.entryId);
        this.links.push({ tick: this.tick, anomalyId: cmd.anomalyId, entryId: cmd.entryId });
        this.emit('linked', `Logbook: ${an.designation} linked to ${others.join(', ')}.`, { anomalyId: an.def.id, entryId: cmd.entryId });
        this.checkLogbook();
        return;
      }
      case 'unlink': {
        const an = this.anomaly(cmd.anomalyId)!;
        const entry = this.logbook.unlink(cmd.anomalyId);
        this.emit('unlinked', `Logbook: ${an.designation} has an entry of its own again.`, { anomalyId: an.def.id, entryId: entry.id });
        this.checkLogbook();
        return;
      }
    }
  }

  /** The parallax pair working an anomaly, if any. */
  pairAt(anomalyId: string): { leader: Unit; follower: Unit; order: PairOrder } | null {
    for (const u of this.units) {
      const o = u.order;
      if (o?.type !== 'pair' || !o.leader || o.anomalyId !== anomalyId) continue;
      const follower = this.unit(o.partnerId);
      if (follower?.order?.type === 'pair' && follower.order.partnerId === u.id) return { leader: u, follower, order: o };
    }
    return null;
  }

  /** The ships this one follows, in turn: the ship it follows, the ship that one follows, and so on. */
  private leaders(id: string): Unit[] {
    const out: Unit[] = [];
    for (let u = this.unit(id); u?.order?.type === 'follow'; ) {
      const next = this.unit(u.order.targetId);
      if (!next || out.includes(next)) break;
      out.push(next);
      u = next;
    }
    return out;
  }

  /**
   * A Tender beaming narrow follows the ship it powers, so that ship never flies out of reach. It
   * keeps the side it is on, clear of the ship's hull and at most half its reach away (closing in
   * if farther). Not when that ship follows the Tender, which would be a loop. True if it follows.
   */
  private followBeam(t: Unit, ship: Unit): boolean {
    if (t.order?.type === 'follow' && t.order.targetId === ship.id) return true;
    if (this.leaders(ship.id).includes(t)) return false;
    const clear = UNIT_STATS[t.kind].radius + UNIT_STATS[ship.kind].radius + FORMATION_CLEARANCE;
    const side = sub3(t.pos, ship.pos);
    const offset = scale3(norm3(side, [1, 0, 0]), Math.min(TENDER.narrowRange / 2, Math.max(clear, len3(side))));
    this.cancel(t);
    t.order = { type: 'follow', targetId: ship.id, station: add3(ship.pos, offset), offset, byBeam: true };
    return true;
  }

  private cancel(u: Unit): void {
    const o = u.order;
    u.order = null;
    if (o?.type === 'pair') {
      const p = this.unit(o.partnerId);
      if (p?.order?.type === 'pair' && p.order.partnerId === u.id) {
        p.order = null;
        this.emit('order_cancelled', `${p.name}: view released (partner reassigned).`, { unitIds: [p.id] });
      }
    }
  }

  // ------------------------------------------------------------------ the tick

  step(): void {
    // A lone galaxy gives its own scenario's orders; in a universe of more than one the universe does (it plans crossings).
    if (!this.crossing) for (const s of this.sector.script ?? []) if (s.tick === this.tick) this.submit(s.command);
    for (const c of this.pending) this.apply(c);
    this.pending = [];
    this.plans.clear();
    // Ships with nothing left to do start their next queued order (step 11's playtest).
    this.startQueued();
    // Each runs its own motion at its own pace (faster once tides have heated it).
    for (const a of this.anomalies) if (!a.faded) a.model.advance(TICK_DT * a.pace);
    this.ageSightings();
    this.moveSightings();
    // Every ship feels the pull of everything else, where things stood at the start of this phase.
    const bodies = [...this.sightingBodies(), ...this.unitBodies()];
    // What each carries beyond its hull slows its engines: docked ships, ballast, and energy, which weighs (step 11f).
    // A store researched bigger brings engines to match: full, it keeps the push it had (step 11h).
    for (const u of this.units) {
      u.carried = this.massOf(u) - UNIT_STATS[u.kind].mass;
      const tm = thrustMass(u.kind, this.laws.c, this.carryOf(u));
      if (tm > UNIT_STATS[u.kind].mass) u.thrustMass = tm;
      else delete u.thrustMass;
    }
    this.beamPower();
    for (const u of this.units) this.updateUnit(u, bodies);
    this.drawPower();
    this.economyTick();
    this.drainSightings();
    this.noteLight();
    this.noteEdge();
    this.detect();
    this.sampleShadows();
    this.tick++;
  }

  // ------------------------------------------------------------------ sightings come and go

  /**
   * Each sighting's clock: ships at work on it from their stations slow it (witnessing). Its
   * life drains at that rate; it warns when fading and goes when the clock runs out. Then any new
   * sighting that is due appears.
   */
  private ageSightings(): void {
    const watchers = new Map<string, number>();
    const anchored = new Set<string>();
    for (const u of this.units) {
      if (u.order && witnessing(u.order)) watchers.set(u.order.anomalyId, (watchers.get(u.order.anomalyId) ?? 0) + 1);
      // Riding counts as work on the partner (build order step 10c), the riding Mothership and each
      // ship docked in it, as many ships at work.
      else if (u.order?.type === 'ride' && (u.order.phase === 'riding' || u.order.phase === 'flipping' || u.order.phase === 'slowing'))
        watchers.set(u.order.anomalyId, (watchers.get(u.order.anomalyId) ?? 0) + 1 + this.units.filter((d) => d.dockedIn === u.id).length);
      if (u.order?.type === 'stabilize' && u.order.phase === 'holding' && u.order.time) anchored.add(u.order.anomalyId);
    }
    // Where everything is, for clocks (built once, and only under light speed).
    const bodies = Number.isFinite(this.laws.c) ? [...this.sightingBodies(), ...this.unitBodies()] : [];
    // The lab's own clock factors, if it has set them (the game's otherwise).
    const lab = this.labSpawn;
    const clocks = lab ? { witness: lab.witness, anchor: lab.anchor, floor: lab.floor } : undefined;
    const fadingBelow = this.fadingBelow;
    // Fed by what it holds (the refill, rules v43): companions in a true orbit, counted from where
    // everything is now, so a world picked up again counts the same. Only while some clock runs.
    const feed = this.feedRule;
    const held = feed && this.anomalies.some((a) => !a.faded && Number.isFinite(a.life)) ? companionsOf(this.centreBodies(), { G: this.laws.G, cross: this.laws.cross }) : null;
    const fedBefore = this.fedMoments.length;
    for (const an of this.anomalies) {
      if (an.faded) continue;
      const ids = held?.get(an.def.id) ?? [];
      const n = ids.length;
      an.companions = n;
      // The field guide's "Held in orbit" (the first time only): found, and fed a minute by a companion found too.
      const found = an.detected ? ids.filter((id) => this.anomaly(id)?.detected) : [];
      an.fedFound = found.length ? (an.fedFound ?? 0) + 1 : 0;
      if (an.fedFound === FED_NOTE_SECONDS * TICK_HZ && !this.fedMoments.length) this.fedMoments.push({ tick: this.tick, anomalyId: an.def.id, companionIds: found });
      an.clockHeld = anchored.has(an.def.id);
      const refilling = !!feed && n >= feed.refillAt;
      an.rate = refilling ? 0 : clockRate(watchers.get(an.def.id) ?? 0, anchored.has(an.def.id), clocks) * (feed && n > 0 ? powInt(feed.each, n) : 1);
      if (!Number.isFinite(an.life)) continue;
      // Deep in a well or moving fast, its own clock runs slower still (its own pull aside).
      const own = this.properRate(an.pos, an.vel, bodies, an.def.id, an.def.radius, an.def.layer);
      // Holding enough in orbit, its clock runs back up: the same share of its life a second, whatever it weighs.
      an.life = refilling ? Math.min(an.lifeMax, an.life + (TICK_DT * own * an.lifeMax) / feed!.refillSeconds) : Math.max(0, an.life - TICK_DT * an.rate * own);
      if (an.detected && !an.fadingWarned && an.life < fadingBelow * an.lifeMax) {
        an.fadingWarned = true;
        this.emit('anomaly_fading', `${an.designation} is fading.`, { anomalyId: an.def.id });
      } else if (an.fadingWarned && an.life >= fadingBelow * an.lifeMax) {
        // Run back up past the fading line: said without why, so an unfound companion stays unnamed.
        an.fadingWarned = false;
        this.emit('anomaly_no_longer_fading', `${an.designation} is no longer fading.`, { anomalyId: an.def.id });
      }
      if (an.life <= 0) this.fade(an);
    }
    // A moment the field guide reads (as the light moments do).
    if (this.fedMoments.length > fedBefore) this.checkLogbook();
    // A system takes one place (step 11, rules v54): what a core holds in orbit counts with it.
    const companions = held ? new Set([...held.values()].flat()) : undefined;
    this.spawnDue(this.real, this.sector.life, companions);
    this.spawnDue(this.nullSpawner, this.nullLife(), companions);
  }

  /**
   * Sightings coast through the vacuum, each pulled by every other's gravity, in world time:
   * watching slows a clock, not motion. Each weighs what its long-run motion gives it, steady from
   * tick to tick. At the edge the rim turns them back, unless one coasts out fast enough to leave.
   */
  private moveSightings(): void {
    const live = this.anomalies.filter((a) => !a.faded);
    for (const an of live) an.spin = Number.isFinite(this.laws.c) ? this.spinOf(an) : undefined;
    const bodies = this.sightingBodies();
    // Ships pull on sightings too: slightly, unless one is built heavy.
    stepFree(bodies, this.unitBodies(), this.laws, TICK_DT, this.rim());
    live.forEach((an, i) => {
      an.pos = bodies[i].pos;
      an.vel = bodies[i].vel;
      an.steps = bodies[i].steps;
    });
    this.tides(live);
    this.leaveGalaxy();
  }

  /** The rim as the physics sees it now (null: a map with no edge). */
  rim(): Rim | null {
    if (!Number.isFinite(this.edge)) return null;
    const { escape, width, thin } = this.rimSettings;
    this.lobes ??= rimLobes(forkRng(this.seed, 'rim/lobes'));
    // Under a light speed below its escape speed nothing coasting could leave: the rim is then as
    // deep as a speed just under light (the lab can slow light that far).
    const c = this.laws.c;
    const speed = Number.isFinite(c) && c > 0 ? Math.min(escape, 0.99 * c) : escape;
    return { edge: this.edge, width, depth: rimDepth(speed, c), lobes: thin ? this.lobes : [] };
  }

  /** Bodies past the rim's shell now: they never count as leaving until they have come back inside. */
  private noteStartedOutside(): void {
    this.startedOutside.clear();
    const rim = this.rim();
    if (!rim) return;
    for (const a of this.anomalies) if (!a.faded && len3(a.pos) > rim.edge + rim.width) this.startedOutside.add(a.def.id);
  }

  /**
   * Who has left the galaxy: a sighting past the rim's shell, moving outward, whose motion beats
   * the pull of everything still inside. Sightings out there that hold each other are judged
   * together (their centre of weight and its motion), so a bound pair leaves as one. Gone for good;
   * what each carried off goes on the galaxy's books.
   */
  private leaveGalaxy(): void {
    const rim = this.rim();
    if (!rim) return;
    const live = this.anomalies.filter((a) => !a.faded);
    for (const a of live) if (this.startedOutside.has(a.def.id) && len3(a.pos) <= rim.edge) this.startedOutside.delete(a.def.id);
    // Crossing (build order step 10c), a partner being ridden goes into the gap with its Mothership.
    const ridden = this.crossing ? new Set(this.units.flatMap((u) => (u.order?.type === 'ride' && RIDING.has(u.order.phase) ? [u.order.anomalyId] : []))) : null;
    const beyond = live.filter((a) => len3(a.pos) > rim.edge + rim.width && !this.startedOutside.has(a.def.id) && !ridden?.has(a.def.id));
    if (beyond.length === 0) return;
    const out = new Set(beyond);
    const inside: Body[] = [...this.sightingBodies().filter((b) => !beyond.some((a) => a.def.id === b.id)), ...this.unitBodies()];
    // Which of them hold each other: two positive weights whose motion past each other is short of
    // what would part them.
    const group = beyond.map((_, i) => i);
    const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i])));
    const G = this.laws.G;
    for (let i = 0; i < beyond.length; i++)
      for (let j = i + 1; j < beyond.length; j++) {
        const a = beyond[i], b = beyond[j];
        const f = layerFactor(a.def.layer, b.def.layer, this.laws);
        if (!(G > 0 && a.mass > 0 && b.mass > 0 && f > 0)) continue;
        const v = sub3(a.vel, b.vel);
        if (0.5 * dot3(v, v) < (G * f * (a.mass + b.mass)) / Math.max(dist3(a.pos, b.pos), a.def.radius + b.def.radius)) group[root(i)] = root(j);
      }
    const groups = new Map<number, AnomalyRuntime[]>();
    beyond.forEach((a, i) => groups.set(root(i), [...(groups.get(root(i)) ?? []), a]));
    for (const members of groups.values()) {
      const m = members.reduce((s, a) => s + Math.abs(a.mass), 0) || members.length;
      const w = (a: AnomalyRuntime) => (m > 0 ? Math.abs(a.mass) / m : 1 / members.length);
      const pos = members.reduce<Vec3>((s, a) => add3(s, scale3(a.pos, w(a))), [0, 0, 0]);
      const vel = members.reduce<Vec3>((s, a) => add3(s, scale3(a.vel, w(a))), [0, 0, 0]);
      if (dot3(pos, vel) <= 0) continue;
      const c = this.laws.c;
      const motion = Number.isFinite(c) && c > 0 ? c * c * (lorentzFactor(len3(vel), c) - 1) : 0.5 * dot3(vel, vel);
      const well = potentialAt(pos, inside, this.laws, { layer: members[0].def.layer });
      if (motion <= well) continue;
      for (const a of members) this.leave(a, out);
    }
  }

  /**
   * A sighting's books as it goes (`sign` 1) or comes (-1; build order step 10c): its motion, its
   * height on the rim, its heat, and the pulls between it and the sightings here, so the galaxy's
   * totals close across it.
   */
  private book(an: AnomalyRuntime, leaving: ReadonlySet<AnomalyRuntime>, sign: 1 | -1): void {
    // The pulls between it and the sightings it leaves behind go with it.
    const c = this.laws.c;
    const book = an.def.layer === 'null' ? this.carriedOff.null : this.carriedOff.real;
    book.momentum = add3(book.momentum, scale3(properVelocity(an.vel, c), sign * an.mass));
    book.energy += sign * (kineticEnergy(an.mass, an.vel, c) + an.mass * rimPotential(an.pos, this.rim()));
    book.energy += sign * internalEnergy({ mass: an.mass, size: an.def.size ?? an.def.radius, energy: an.meanEnergy, pace: an.pace, rest: an.restMass });
    for (const o of this.anomalies) {
      if (o === an || o.faded || leaving.has(o)) continue;
      const pull = -an.mass * potentialAt(an.pos, [{ id: o.def.id, pos: o.pos, vel: o.vel, mass: o.mass, radius: o.def.radius, ...(o.def.layer ? { layer: o.def.layer } : {}) }], this.laws, { radius: an.def.radius, layer: an.def.layer });
      if ((o.def.layer ?? 'real') === (an.def.layer ?? 'real')) book.energy += sign * pull;
      else this.carriedOff.cross += sign * pull;
    }
    // Leaving with others (a bound pair): the pulls among them go too, each pair once, by the first.
    for (const o of leaving) {
      if (o === an || o.faded) continue;
      const pull = -an.mass * potentialAt(an.pos, [{ id: o.def.id, pos: o.pos, vel: o.vel, mass: o.mass, radius: o.def.radius, ...(o.def.layer ? { layer: o.def.layer } : {}) }], this.laws, { radius: an.def.radius, layer: an.def.layer });
      if ((o.def.layer ?? 'real') === (an.def.layer ?? 'real')) book.energy += sign * pull;
      else this.carriedOff.cross += sign * pull;
    }
  }

  /** A sighting leaves the galaxy: gone for good, ships at work on it released, what it carried off booked. */
  private leave(an: AnomalyRuntime, leaving: ReadonlySet<AnomalyRuntime>): void {
    this.book(an, leaving, 1);
    an.faded = true;
    an.left = true;
    this.inWall.delete(an.def.id);
    this.log.push({ tick: this.tick, type: 'left', data: { anomaly: an.def.id, pos: an.pos.map((x) => round(x, 1)), vel: an.vel.map((x) => round(x, 3)) } });
    const released = this.units.filter((u) => sightingOf(u.order) === an.def.id);
    for (const u of released) u.order = null;
    // Never found: nothing is said, so nothing hints it was there.
    if (!an.detected) return;
    this.leftSightings.push({ anomalyId: an.def.id, tick: this.tick });
    this.emit('anomaly_left', `${an.designation} has left the galaxy${released.length ? `; ${names(released)} released` : ''}.`, {
      anomalyId: an.def.id,
      unitIds: released.map((u) => u.id),
    });
    this.checkLogbook();
  }

  /**
   * What crosses out of this world (build order step 10c): ships (with any docked), and a partner
   * a Mothership rides, which the universe carries into the gap or another galaxy. The partner's
   * books go with it, as a sighting that leaves takes its own; ships here at work on what goes are
   * released.
   */
  takeOut(units: readonly Unit[], partner: AnomalyRuntime | null, to: string): void {
    if (partner) {
      this.book(partner, new Set([partner]), 1);
      this.anomalies.splice(this.anomalies.indexOf(partner), 1);
      this.inWall.delete(partner.def.id);
      this.startedOutside.delete(partner.def.id);
      this.crossedIn.delete(partner.def.id);
    }
    for (const u of units) {
      this.units.splice(this.units.indexOf(u), 1);
      this.inWall.delete(u.id);
      this.crossedIn.delete(u.id);
    }
    const gone = new Set([...units.map((u) => u.id), ...(partner ? [partner.def.id] : [])]);
    this.log.push({ tick: this.tick, type: 'crossed_out', data: { to, units: units.map((u) => u.id), ...(partner ? { anomaly: partner.def.id } : {}) } });
    const released = this.units.filter((u) => gone.has(sightingOf(u.order) ?? '') || gone.has(shipOf(u.order) ?? ''));
    for (const u of released) u.order = null;
    if (released.length) this.emit('order_cancelled', `${names(released)}: released; what ${released.length > 1 ? 'they were' : 'it was'} working with has left.`, { unitIds: released.map((u) => u.id) });
  }

  /** What crosses into this world (build order step 10c): crossing the rim inward isn't turning back from it, and the partner's books come with it. */
  bringIn(units: readonly Unit[], partner: AnomalyRuntime | null, from: string): void {
    for (const u of units) {
      this.units.push(u);
      this.crossedIn.add(u.id);
    }
    if (partner) {
      this.anomalies.push(partner);
      this.crossedIn.add(partner.def.id);
      this.book(partner, new Set(), -1);
    }
    this.log.push({ tick: this.tick, type: 'crossed_in', data: { from, units: units.map((u) => u.id), ...(partner ? { anomaly: partner.def.id } : {}) } });
  }

  /** Says something to the player from this world (the universe's crossings, build order step 10c). */
  announce(type: GameEventType, text: string, refs: GameEvent['refs']): void {
    this.emit(type, text, refs);
  }

  /** A sighting as tides see it: its weight, size, long-run motion and pace, and its layer. */
  private tidalBody(an: AnomalyRuntime): TidalBody {
    return { id: an.def.id, pos: an.pos, vel: an.vel, mass: an.mass, radius: an.def.radius, size: an.def.size ?? an.def.radius, energy: an.meanEnergy, pace: an.pace, rest: an.restMass, ...(an.def.layer ? { layer: an.def.layer } : {}) };
  }

  /**
   * Close passes heat both bodies (physics.ts tidalPass), fly-bys and falls alike, paid for by their
   * motion past each other, by how much the tide changes over the pass (tideChange: nothing on a
   * round orbit). A pass is taken in the tick its closest approach falls in, judged from where
   * things are now, so a world picked up again finds the same passes. A body whose own motion
   * runs TIDES.notice.pace faster, or whose weight has moved TIDES.notice.weight, since its last noted
   * change has changed: in the honest record, and said if a ship sees it. Only a weight change marks
   * a reading: no other depends on how fast its motion runs.
   */
  private tides(live: readonly AnomalyRuntime[]): void {
    if (!(this.laws.G > 0) || this.sector.tides === false) return;
    for (let i = 0; i < live.length; i++)
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i], b = live[j];
        const ta = this.tidalBody(a), tb = this.tidalBody(b);
        const near = closePass(ta, tb, this.laws, TICK_DT);
        if (!near || near.minDist > TIDES.reach) continue;
        const { minDist, change } = near;
        const others = [...this.sightingBodies().filter((x) => x.id !== a.def.id && x.id !== b.def.id), ...this.unitBodies()];
        const pass = tidalPass(ta, tb, others, this.laws, minDist, change);
        if (!pass) continue;
        this.log.push({ tick: this.tick, type: 'tide', data: { a: a.def.id, b: b.def.id, minDist: round(minDist, 3), heat: [pass.a.heat, pass.b.heat], weight: [pass.a.mass / a.mass, pass.b.mass / b.mass] } });
        for (const [an, out, other] of [[a, pass.a, b], [b, pass.b, a]] as const) {
          an.pace = out.pace;
          // From its next step on: a world picked up again replays it (createModel).
          const step = Math.round((an.def.phase ?? 0) * 10) + this.tick - an.born + 1;
          an.def = { ...an.def, paces: [...(an.def.paces ?? []), { step, pace: an.pace }] };
          an.mass = heatedMass(an.restMass, an.def.size ?? an.def.radius, an.meanEnergy, an.pace, this.laws.c);
          an.vel = out.vel;
          const weighs = Math.abs(an.mass / an.notedMass - 1) >= TIDES.notice.weight;
          const by = an.pace / an.notedPace;
          if (!weighs && Math.abs(by - 1) < TIDES.notice.pace) continue;
          an.notedPace = an.pace;
          if (weighs) an.notedMass = an.mass;
          this.noteChange(an, weighs ? ['mass'] : [], `its motion sped up ×${by.toFixed(2)} in a close pass${other.detected ? ` with ${other.designation}` : ''}${weighs ? ', and it weighs more' : ''}`);
        }
      }
  }

  /**
   * Who is in the rim. A found sighting that turns back from it is said once it is back inside
   * (pillar 2: nothing turns round unexplained), in words for what is seen: the map doesn't show
   * the rim, so nothing names it (build order step 10a). A sighting nobody has found says nothing,
   * so nothing hints it is there; a ship that can't go further says so itself (`cant_hold`). The
   * honest record notes every body entering it.
   */
  private noteEdge(): void {
    if (!Number.isFinite(this.edge)) return;
    const turned = (id: string, pos: Vec3): boolean => {
      // In from the gap (build order step 10c): through the rim, not turned back by it.
      if (this.crossedIn.has(id)) {
        if (len3(pos) <= this.edge) this.crossedIn.delete(id);
        return false;
      }
      if (len3(pos) > this.edge) {
        if (!this.inWall.has(id)) {
          this.inWall.add(id);
          this.log.push({ tick: this.tick, type: 'edge', data: { body: id } });
        }
        return false;
      }
      return this.inWall.delete(id);
    };
    for (const an of this.anomalies) {
      if (an.faded || !turned(an.def.id, an.pos) || !an.detected) continue;
      this.edgeBounces.push({ anomalyId: an.def.id, tick: this.tick });
      this.emit('edge_bounce', `${an.designation} turned back sharply, as if pulled from outside.`, { anomalyId: an.def.id });
      this.checkLogbook();
    }
    for (const u of this.units) turned(u.id, u.pos);
  }

  /**
   * For the field guide, once each: the first time one of the player's ships, or a sighting they
   * found, moves at a third of light speed or more, the first time a ship at work beside a sighting
   * has a clock 1% slow (deep in a heavy pull, or moving fast), so its work takes longer, and the
   * first time one has a clock 1% fast (something pushes there), so its work ends sooner.
   * (A ship in flight is slowed too, but nothing it does waits on its clock.)
   */
  private noteLight(): void {
    const c = this.laws.c;
    if (!Number.isFinite(c)) return;
    const has = (k: 'fast' | 'slow' | 'pushed') => this.lightMoments.some((m) => m.kind === k);
    let noted = false;
    if (!has('fast')) {
      const u = this.units.find((x) => !x.dockedIn && len3(x.vel) >= c / 3);
      const an = u ? undefined : this.anomalies.find((a) => !a.faded && a.detected && len3(a.vel) >= c / 3);
      if (u) this.lightMoments.push({ tick: this.tick, kind: 'fast', who: u.name, share: len3(u.vel) / c, lightSpeed: c });
      else if (an) this.lightMoments.push({ tick: this.tick, kind: 'fast', who: an.designation, anomalyId: an.def.id, share: len3(an.vel) / c, lightSpeed: c });
      noted ||= !!(u || an);
    }
    if (!has('slow')) {
      const u = this.units.find((x) => (x.clock ?? 1) <= 0.99 && x.order && x.order.type !== 'move' && x.order.type !== 'follow' && x.order.type !== 'ride' && x.order.phase !== 'travel');
      const o = u?.order;
      if (u && o && o.type !== 'move' && o.type !== 'follow') {
        const near = this.anomaly(sightingOf(o) ?? '');
        this.lightMoments.push({ tick: this.tick, kind: 'slow', who: u.name, ...(near?.detected ? { anomalyId: near.def.id } : {}), share: 1 - u.clock!, lightSpeed: c });
        noted = true;
      }
    }
    // A clock 1% fast at work: only a push does that, a hill rather than a well (build order step 9b).
    if (!has('pushed')) {
      const u = this.units.find((x) => (x.clock ?? 1) >= 1.01 && x.order && x.order.type !== 'move' && x.order.type !== 'follow' && x.order.type !== 'ride' && x.order.phase !== 'travel');
      const o = u?.order;
      if (u && o && o.type !== 'move' && o.type !== 'follow') {
        const near = this.anomaly(sightingOf(o) ?? '');
        this.lightMoments.push({ tick: this.tick, kind: 'pushed', who: u.name, ...(near?.detected ? { anomalyId: near.def.id } : {}), share: u.clock! - 1, lightSpeed: c });
        noted = true;
      }
    }
    if (noted) this.checkLogbook();
  }

  /** Is one of the player's ships near enough to see a sighting change: within its detection range of the surface, or at work on it? */
  private seenBy(an: AnomalyRuntime): boolean {
    return this.units.some(
      (u) =>
        !u.dockedIn &&
        // A kind with no detection range (the listening buoy) sees no change (build order step 11c, Part 4).
        (sightingOf(u.order) === an.def.id || (UNIT_STATS[u.kind].detectRange > 0 && dist3(u.pos, an.pos) - an.def.radius <= UNIT_STATS[u.kind].detectRange)),
    );
  }

  /**
   * A sighting changed during its life (tides; later, growth): `touches` are the readings it makes
   * stale, `why` says what happened in plain words. The honest record keeps every change. The player
   * learns of one only through their own ships: if one sees it, each touched reading is marked
   * "before the change" (kept, not used by the rules, replaced by any fresh one), a confirmed
   * discovery is dated (never cleared), and work in progress whose reading it would mix starts
   * again. Unseen, nothing is said and nothing marked: readings keep their age.
   */
  noteChange(an: AnomalyRuntime, touches: readonly EvidenceSlot[], why: string): void {
    this.log.push({ tick: this.tick, type: 'changed', data: { anomaly: an.def.id, touches: [...touches], why } });
    if (an.faded || !an.detected || !this.seenBy(an)) return;
    this.seenChanges.push({ anomalyId: an.def.id, tick: this.tick, why });
    const marked: EvidenceSlot[] = [];
    for (const k of touches) {
      const s = an.evidence[k];
      if (!s) continue;
      an.evidence = { ...an.evidence, [k]: { ...s, changedSince: this.tick } };
      marked.push(k);
    }
    if (an.discovery?.tier === 'confirmed') {
      const discovery = { ...an.discovery, changedSince: this.tick };
      an.discovery = discovery;
      const i = this.discoveries.findIndex((d) => d.id === discovery.id);
      if (i >= 0) this.discoveries[i] = discovery;
      this.player.outbox.push({ kind: 'discovery', discovery });
    }
    const restarted = this.restartWork(an, touches);
    const words: Record<EvidenceSlot, string> = { dimension: 'its scan', structure: 'its shadow', dynamics: 'its probe', mass: 'its weighing' };
    const what = marked.map((k) => words[k]);
    const list = what.length > 1 ? `${what.slice(0, -1).join(', ')} and ${what.at(-1)}` : what[0];
    this.emit(
      'anomaly_changed',
      `${an.designation} changed: ${why}.${list ? ` ${list[0].toUpperCase() + list.slice(1)} from before ${marked.length > 1 ? 'are' : 'is'} marked.` : ''}${restarted.length ? ` ${names(restarted)} start${restarted.length > 1 ? '' : 's'} again.` : ''}`,
      { anomalyId: an.def.id, unitIds: restarted.map((u) => u.id) },
    );
    this.evaluate(an);
    this.checkLogbook();
  }

  /** Work in progress at a changed sighting, whose reading would mix before and after, starts again. */
  private restartWork(an: AnomalyRuntime, touches: readonly EvidenceSlot[]): Unit[] {
    const out: Unit[] = [];
    for (const u of this.units) {
      const o = u.order;
      if (!o || o.type === 'move' || o.type === 'follow' || o.type === 'sense' || o.type === 'soundRim' || o.type === 'dock' || o.type === 'ride' || o.type === 'transfer' || o.anomalyId !== an.def.id) continue;
      if (o.type === 'weigh' && touches.includes('mass') && o.phase !== 'travel') {
        o.phase = 'travel';
        o.ticks = 0;
        delete o.w;
        out.push(u);
      } else if (o.type === 'scan' && touches.includes('dimension') && o.phase === 'measuring') {
        o.ticks = 0;
        o.pushedTicks = 0;
        out.push(u);
      } else if (o.type === 'probe' && touches.includes('dynamics') && o.phase === 'measuring') {
        o.ticks = 0;
        o.pushedTicks = 0;
        o.series = [];
        o.energies = [];
        o.partsBefore = an.model.parts();
        out.push(u);
      } else if (o.type === 'pair' && touches.includes('structure') && o.phase !== 'travel') {
        // The pair starts its survey afresh from the view it holds, both scouts together.
        const partner = this.unit(o.partnerId);
        const po = partner?.order?.type === 'pair' && partner.order.partnerId === u.id ? partner.order : null;
        const fresh = startSurvey(o.survey.depth, o.view);
        for (const x of [o, po]) if (x) Object.assign(x, { survey: fresh, phase: 'travel', ticks: 0, pushedTicks: 0 });
        out.push(u);
        if (partner && po) out.push(partner);
      }
    }
    return out;
  }

  /**
   * Whether a ship has stalled on its way: `STALL.seconds` without getting `STALL.headway` nearer
   * `goal`, having felt a pull against it of at least `STALL.against` of what its engines give (a
   * ship merely slower than the one it follows hasn't stalled). Pushing into the rim it bounces, as a
   * ball does on a floor, so it is judged over that time, not tick by tick. Something drags it back:
   * the rim (which no engine climbs), a deep well, or a push. Never said what, since a ship feels a
   * force, not what makes it.
   */
  private stalled(u: Unit, goal: Vec3, pull: Vec3): boolean {
    const d = dist3(u.pos, goal);
    let s = u.stall;
    if (!s || s.order !== u.order) s = u.stall = { order: u.order!, best: d, ticks: 0, felt: 0 };
    if (d < s.best - STALL.headway) {
      s.best = d;
      s.ticks = 0;
      s.felt = 0;
      return false;
    }
    s.felt = Math.max(s.felt, -dot3(pull, scale3(sub3(goal, u.pos), 1 / Math.max(d, 1e-9))) / engines(u));
    return ++s.ticks >= STALL.seconds * TICK_HZ && s.felt >= STALL.against;
  }

  /** A stalled ship's order ends, and it says why (`cant_hold`). */
  private stall(u: Unit, text: string, anomalyId?: string): void {
    const o = u.order;
    const partner = o?.type === 'pair' ? this.unit(o.partnerId) : undefined;
    u.order = null;
    u.stall = undefined;
    if (partner?.order?.type === 'pair' && partner.order.partnerId === u.id) partner.order = null;
    this.log.push({ tick: this.tick, type: 'stall', data: { unit: u.id } });
    this.emit('cant_hold', text, { unitIds: partner ? [u.id, partner.id] : [u.id], ...(anomalyId ? { anomalyId } : {}) });
  }

  /**
   * A ship waiting where it is, dragged harder than its engines can push for `STALL.holdSeconds`,
   * says it can't hold its place, once, until it holds again (beside a heavy push, say, or deep in a
   * well).
   */
  private holdCheck(u: Unit, pull: Vec3): void {
    const most = engines(u);
    if (len3(pull) <= most) {
      u.overpowered = 0;
      // It holds again once the pull has stayed well within its engines a while (not just while
      // it passes through a well).
      u.calm = len3(pull) <= STALL.rearm * most ? (u.calm ?? 0) + 1 : 0;
      if (u.calm >= STALL.calmSeconds * TICK_HZ) u.holdWarned = false;
      return;
    }
    u.calm = 0;
    u.overpowered = (u.overpowered ?? 0) + 1;
    if (u.holdWarned || u.overpowered < STALL.holdSeconds * TICK_HZ) return;
    u.holdWarned = true;
    this.log.push({ tick: this.tick, type: 'stall', data: { unit: u.id, idle: true } });
    this.emit('cant_hold', `${u.name} can't hold its place: something drags it harder than its engines can push.`, { unitIds: [u.id] });
  }

  /**
   * A ship's motion over one tick: `run` is given the step and the pull, in one step, or in
   * 2^RIM.level while its step touches the rim, whose pull is steeper than a tick can follow.
   * `g`: the pull of everything else, held over the tick; the rim's is added where the ship is.
   */
  /** Engines off: it coasts under gravity alone (the Gravimeter's drift, a structure in place). */
  private coast(u: Unit, g: Vec3): void {
    const c = this.laws.c;
    this.fly(u, g, (h, gNow) => {
      u.vel = kickVelocity(u.vel, gNow, h, c);
      u.pos = add3(u.pos, scale3(u.vel, h));
    });
    u.strain = 0;
    u.thrustUsed = 0;
  }

  private fly<T>(u: Unit, g: Vec3, run: (h: number, g: Vec3) => T): T {
    const rim = this.rim();
    const n = 1 << rimLevel(u.pos, u.vel, TICK_DT, rim);
    let out!: T;
    for (let k = 0; k < n; k++) out = run(TICK_DT / n, add3(g, rimAccel(u.pos, rim)));
    return out;
  }

  /**
   * The Mothership's ride (build order step 10b). On its way it goes round the sighting if it must
   * (by halves, a little wider than the gap), then holds its place beyond it: the sighting falls
   * after it (a weight below zero falls toward one above zero), it is pushed ahead, and its engines
   * hold the gap, spending charge by the thrust that takes. Flipping, its place goes round the
   * sighting to the other side, where the pair slows. Slowing, it checks every tick where the pair
   * would come to rest, and eases off by letting the gap widen when it would stop short (step 11's
   * playtest). Slow enough that backing away will take off the rest, it lets go and backs away. It
   * sees its partner speed up from one tick to the next, as anyone could; it never reads its weight,
   * only the player's weighing of it.
   */
  private rideStep(u: Unit, o: RideOrder, g: Vec3, there: (p: Vec3) => Vec3, pullHere: () => Vec3): void {
    const dt = TICK_DT, c = this.laws.c, G = this.laws.G;
    const an = this.anomaly(o.anomalyId);
    // A partner gone ends it through the fade (the lab can take one away as well).
    if (!an || an.faded) {
      u.order = null;
      return;
    }
    const acc: Vec3 = o.last ? scale3(sub3(an.vel, o.last), 1 / dt) : [0, 0, 0];
    o.last = [...an.vel] as Vec3;
    const N = this.rideNumbers(u, an), gap = N.gap;
    /** What slowing from `v` to rest takes, a unit of weight (near light speed, c² × (γ − 1)). */
    const kin = (v: number) => (Number.isFinite(c) ? c * c * (lorentzFactor(v, c) - 1) : 0.5 * v * v);
    // Crossing (build order step 10c), the rims on the way give or take speed: the far one, coming in
    // downhill, gives what the near one took, so from the gap the stop is that much longer.
    const ahead = () => (this.rimAhead ? this.rimAhead(o.goal?.galaxy ?? this.frameId, an.pos, o.target) : 0);
    let topping = false;
    const report = () => {
      const speed = len3(an.vel), toGo = dot3(sub3(o.target, an.pos), o.dir);
      // Riding: the flip takes it on at speed for its half circle, then the pair slows at what it plans
      // on, (1 − RIDE.reserve) of what its own weight gives at the gap (step 11's playtest: braking in
      // hand, so slowing can always correct), to the speed it lets go at, and its partner slides on
      // from there; so it can go on until those together reach the point. The half circle throws the
      // pair sideways (about 2 × pull × gap ÷ the flip's speed), and braked against its whole motion it
      // then slows along a slanting line, coming to rest sooner along the way.
      const r = dist3(u.pos, an.pos), pull = (G * N.M) / (r * r), plan = pull * (1 - RIDE.reserve);
      const flip = o.flipSpeed ?? N.flip(speed);
      const thrown = (2 * pull * gap) / flip, whole = Math.sqrt(speed * speed + thrown * thrown);
      const stopsWhole = Math.max(0, kin(whole) - kin(o.release ?? 0) + ahead()) / plan;
      const stops = (stopsWhole * speed) / Math.max(whole, 1e-9) + (o.slide ?? 0);
      // The half circle turns from where it leans to the mirror of that about the side (startFlip),
      // and through its first half the pull still speeds the pair up a little (its average, 2/π of
      // pull × gap ÷ the flip's speed), all given back in the second.
      const side = flipSide(o.dir), from = o.aim ?? o.dir;
      const turn = Math.PI - 2 * atan2(dot3(from, side), dot3(from, o.dir));
      const gained = ((2 / Math.PI) * pull * gap) / flip;
      let flipIn = toGo - (speed + gained) * ((turn * gap) / flip) - stops;
      // Near the fastest it can hold the gap round the flip, it flips anyway (step 11's playtest: past
      // 60 u/s a heavy Mothership's engines couldn't hold a light pair, and it parted).
      if (o.phase === 'riding' && flipIn > 0 && speed + gained >= RIDE.topShare * N.top) {
        topping = true;
        flipIn = 0;
      }
      o.seen = {
        speed: round(speed, 2),
        gap: round(dist3(u.pos, an.pos) - this.rideGap(u, an) + RIDE.standoff, 1),
        from: round(o.start ? dot3(sub3(an.pos, o.start), o.dir) : 0, 1),
        toGo: round(toGo, 1),
        ...(o.phase === 'riding' ? { flipIn: round(flipIn, 0) } : {}),
      };
    };
    if (o.phase === 'travel') {
      const onPlace = add3(an.pos, scale3(o.dir, gap));
      const sep = dist3(u.pos, an.pos);
      // On its side and close, it comes in as it will ride, its partner's fall counted: it holds a gap
      // that closes on the ride's at RIDE.widen a second (step 11's playtest: a heavy Mothership flying
      // straight in drew a light partner onto itself, and the pair ran off at light speed).
      const near = dot3(norm3(sub3(u.pos, an.pos), o.dir), o.dir) >= 0.5 && sep <= RIDE.closeIn * gap;
      if (near) {
        o.span = Math.max(gap, Math.min(o.span ?? sep, sep) - RIDE.widen * dt);
        o.station = add3(an.pos, scale3(o.dir, o.span));
        this.holdOn(u, g, o.station, an.vel, acc);
      } else {
        delete o.span;
        o.station = this.rideApproach(u, o, an, gap, N);
        const thereStation = there(o.station);
        this.fly(u, g, (h, gNow) => steer(u, o.station, h, an.vel, gNow, thereStation, c));
      }
      report();
      if (dist3(u.pos, onPlace) <= RIDE.arrive && len3(sub3(u.vel, an.vel)) < RIDE.match) {
        o.phase = 'riding';
        o.station = onPlace;
        delete o.span;
        o.start = [...an.pos] as Vec3;
        o.off = 0;
        const let_go = this.releasePlan(u, gap, N.weighed);
        o.release = let_go.release;
        o.slide = let_go.slide;
        this.log.push({ tick: this.tick, type: 'ride', data: { unit: u.id, anomaly: an.def.id, phase: 'riding' } });
        this.emit('ride', `${u.name} is beyond ${an.designation}: it pushes, and the pair is moving off. It flips by itself to come to rest at the point.`, { unitIds: [u.id], anomalyId: an.def.id });
        return;
      }
      // Its partner fallen in on it, nearer than the gap allows for long: it couldn't get round.
      o.off = dist3(u.pos, an.pos) < (1 - RIDE.lost) * gap ? o.off + 1 : 0;
      if (o.off >= RIDE.lostSeconds * TICK_HZ) {
        u.order = null;
        this.log.push({ tick: this.tick, type: 'stall', data: { unit: u.id, ride: an.def.id } });
        this.emit('cant_hold', `${u.name} couldn't get round ${an.designation}: it fell in on it faster than its engines could keep away, and the two are running off together.`, { unitIds: [u.id], anomalyId: an.def.id });
      } else if (!near && this.stalled(u, o.station, pullHere())) this.stall(u, `${u.name} can't reach ${an.designation}: something drags it back harder than its engines can push.`, an.def.id);
      return;
    }
    if (o.phase === 'leaving') {
      const away = o.away!;
      const thereAway = there(away);
      const done = this.fly(u, g, (h, gNow) => steer(u, away, h, [0, 0, 0], gNow, thereAway, c));
      report();
      if (done || dist3(u.pos, an.pos) >= RIDE.clear) {
        u.order = null;
        this.log.push({ tick: this.tick, type: 'ride', data: { unit: u.id, anomaly: an.def.id, phase: 'done' } });
        this.emit('order_completed', `${u.name} is clear of ${an.designation}: the ride is done${o.stopped ? '' : `, ${this.restWords(an, o)}`}.`, { unitIds: [u.id], anomalyId: an.def.id });
      }
      return;
    }
    // Slowing, the gap it holds (step 11's playtest): from the pair's speed and how far it is to the
    // point (less what its partner slides on once let go), the braking it needs; its pull falls with
    // the square of the gap, so it lets the gap widen to give no more than that, never past
    // RIDE.widest gaps, and changing it no faster than RIDE.widen a second so the hold keeps up.
    // Needing more than its closest gap gives, it brakes in full, and says once how far past it stops.
    if (o.phase === 'slowing') {
      const full = (G * N.M) / (gap * gap);
      let want = gap;
      const speed = len3(an.vel), last = RIDE.ease * (o.release ?? 0);
      if (!o.stopped && speed > last) {
        // The last stretch, from RIDE.ease times the speed it lets go at, it slows at the full gap, so
        // that its pull as it backs away is what the speed it lets go at counts on (measured: eased off
        // to a gap of 84 for 54, it let go with half the pull, and its partner drifted on at 5 u/s).
        const toGo = dot3(sub3(o.target, an.pos), o.dir), lastly = (kin(last) - kin(o.release ?? 0)) / full;
        // Braked against its whole motion it slows along a straight, slanting line (the half circle threw
        // it sideways), so the way it makes is the whole stop × the share of its speed along the way
        // (measured: counting the whole stop as made along the way, a heavy Mothership braked too hard
        // and came to rest 450 short).
        const share = Math.max(0, dot3(an.vel, o.dir)) / Math.max(speed, 1e-9);
        const left = toGo - (o.slide ?? 0) - lastly, energy = (kin(speed) - kin(last) + ahead()) * share;
        let need = energy <= 0 ? 0 : left > 1 ? energy / left : Infinity;
        // Crossing, in the gap: the far rim's push counts, but the pair must reach the rim still moving,
        // at the speed the last stretch begins at or RIDE.rimSpeed, whichever is more (measured in the
        // lab's cross: counting on the push from the gap, it slowed the pair almost to rest just short of
        // the rim, which never pushed it in; not counting it, the pair came to rest 1,300 past).
        const rimFar = o.goal && o.goal.galaxy !== this.frameId ? this.rimIn?.(o.goal.galaxy) : null;
        if (rimFar !== null && rimFar !== undefined) {
          const toRim = rimFar - len3(an.pos), slowest = Math.max(last, RIDE.rimSpeed);
          if (toRim > 1) need = Math.min(need, (Math.max(0, kin(speed) - kin(slowest)) * share) / toRim);
        }
        // Never wider than it can close again before the last stretch, at the pace it changes the gap
        // (measured: eased out to six gaps, it took 90 s to close again, slowing too little meanwhile,
        // and the pair came to rest 800 past the point).
        const widest = Math.min(RIDE.widest * gap, gap + (RIDE.widen * Math.max(0, left)) / Math.max(speed, 1) / 2);
        if (need < full) want = need > 0 ? Math.min(widest, Math.sqrt((G * N.M) / need)) : widest;
        else if (need > (1 + RIDE.reserve) * full && !o.past) {
          o.past = true;
          const past = Math.round(energy / full + lastly + (o.slide ?? 0) - toGo);
          if (past > RIDE.near) this.emit('ride', `${u.name} is slowing as hard as it can: the pair will come to rest about ${past} past the point.`, { unitIds: [u.id], anomalyId: an.def.id });
        }
      }
      // The gap changes at up to RIDE.widen a second, its pace speeding up and slowing down no harder
      // than RIDE.widenBend of its engines (γ³ less near light speed), so the Mothership keeps up with its
      // place (measured: widening at 6 u/s straight away at 50 u/s, a heavy Mothership fell behind it,
      // and the pair parted).
      const was = o.span ?? gap, pace = o.spanRate ?? 0;
      const bend = (RIDE.widenBend * N.engines) / powInt(lorentzFactor(speed, c), 3);
      const toward = want - was, wantPace = Math.sign(toward) * Math.min(RIDE.widen, Math.sqrt(2 * bend * Math.abs(toward)));
      const nowPace = pace + Math.max(-bend * dt, Math.min(bend * dt, wantPace - pace));
      o.span = Math.max(gap, was + nowPace * dt);
      o.spanRate = o.span > gap ? nowPace : Math.max(0, nowPace);
    }
    const span = o.phase === 'slowing' ? (o.span ?? gap) : gap;
    // Riding, flipping or slowing: it holds its place at the gap, wherever the pair goes. Riding and
    // slowing, the place's bearing from the sighting steers the pair (its own weight at the gap says
    // how hard it pulls). The bearing turns at most RIDE.turn a second, and never so fast that the
    // place swings round the sighting faster than RIDE.swing (the step 10 playtest: at a heavy
    // partner's wider gap the Mothership fell behind its swinging place, and the pair parted), but
    // at the end, slow, it turns as fast as it can, so the last of the motion points away from it.
    if (o.phase === 'riding' || o.phase === 'slowing') {
      const pull = (G * N.M) / (span * span);
      const across = (v: Vec3) => sub3(v, scale3(o.dir, dot3(v, o.dir)));
      const speed = len3(an.vel);
      // How briskly it steers back onto the line: RIDE.steer near the end, gentler while the pair has
      // far to go to rest (the time it takes to stop at its pull, RIDE.settle of those to settle), so
      // a long ride's corrections stay inside the lean and don't swing it side to side, braking less
      // than the countdown counts on (the playtest: a crossing came to rest 1,100 past its point).
      const g2 = lorentzFactor(speed, c);
      const stopIn = Number.isFinite(c) ? (c / pull) * Math.sqrt(Math.max(0, g2 * g2 - 1)) : speed / pull;
      const steer = Math.min(RIDE.steer, Math.max(RIDE.steerLeast, RIDE.settle / Math.max(stopIn, 1e-9)));
      // Across the way: what would bring the pair back onto the line, as a share of its pull.
      let lean = scale3(add3(scale3(across(an.vel), 2 * steer), scale3(across(sub3(an.pos, o.start!)), steer * steer)), -1 / pull);
      let want: Vec3;
      if (o.phase === 'riding') {
        if (len3(lean) > RIDE.lean) lean = scale3(lean, RIDE.lean / len3(lean));
        // The rest of its pull ahead along the way.
        want = add3(scale3(o.dir, Math.sqrt(Math.max(0, 1 - dot3(lean, lean)))), lean);
      } else {
        // Slowing, it brakes against the pair's whole motion and leans toward the line too, the lean
        // fading out as the pair comes down to the speed it lets go at, so the last of the motion
        // points away from it and backing away takes it off.
        if (len3(lean) > RIDE.lean) lean = scale3(lean, RIDE.lean / len3(lean));
        lean = scale3(lean, Math.max(0, Math.min(1, (speed - o.release!) / ((RIDE.ease - 1) * Math.max(o.release!, 1e-3)))));
        want = add3(scale3(norm3(an.vel, o.dir), -Math.sqrt(Math.max(0, 1 - dot3(lean, lean)))), lean);
      }
      const was = o.aim ?? o.dir;
      if (len3(want) > 0.05) o.aim = turnToward(was, norm3(want, was), (o.phase === 'slowing' && speed <= RIDE.ease * o.release! ? RIDE.turn : Math.min(RIDE.turn, RIDE.swing / span)) * dt);
    }
    let place: Vec3, placeVel: Vec3 = an.vel, placeAcc: Vec3 = acc;
    if (o.phase === 'flipping') {
      const flip = o.flipSpeed ?? RIDE.flipSpeed, w = flip / gap;
      o.angle = Math.min(o.flipTo!, o.angle! + w * dt);
      const ca = cos(o.angle), sa = sin(o.angle);
      const out = add3(scale3(o.flipFrom!, ca), scale3(o.side!, sa));
      place = add3(an.pos, scale3(out, gap));
      placeVel = add3(an.vel, scale3(add3(scale3(o.flipFrom!, -sa), scale3(o.side!, ca)), flip));
      placeAcc = add3(acc, scale3(out, -flip * w));
    } else place = add3(an.pos, scale3(o.aim ?? o.dir, span));
    o.station = place;
    this.holdOn(u, g, place, placeVel, placeAcc);
    report();
    u.charge = Math.max(0, (u.charge ?? 0) - ((u.strain ?? 0) * dt) / MOTHERSHIP.rideSeconds);
    if (u.charge === 0) {
      u.order = null;
      this.log.push({ tick: this.tick, type: 'ride', data: { unit: u.id, anomaly: an.def.id, phase: 'empty' } });
      this.emit('ride', `${u.name} ran out of charge holding the gap: it lets ${an.designation} go, and the pair parts.`, { unitIds: [u.id], anomalyId: an.def.id });
      return;
    }
    // Off its place by more than `lost` of the gap, and not closing on it (the step 10 playtest: a steep
    // rim kicks whichever of the pair reaches it first, seconds before the other, and the gap opens and
    // closes again; that isn't parting).
    // While the rim pulls on either of the pair, its kick isn't parting: they cross it one after the other,
    // seconds apart when slow and held wide (measured in the lab's cross: eased to a gap of 80 and slowed
    // to 13 u/s before the far rim, the two crossed it 6 s apart).
    const rim = this.rim(), kicked = len3(rimAccel(u.pos, rim)) > 0 || len3(rimAccel(an.pos, rim)) > 0;
    const offBy = dist3(u.pos, place);
    o.off = offBy <= RIDE.lost * (o.phase === 'flipping' ? gap : span) || kicked ? 0 : offBy < (o.offBy ?? Infinity) ? o.off : o.off + 1;
    o.offBy = offBy;
    if (o.off >= RIDE.lostSeconds * TICK_HZ) {
      u.order = null;
      this.log.push({ tick: this.tick, type: 'stall', data: { unit: u.id, ride: an.def.id } });
      this.emit('cant_hold', `${u.name} couldn't hold the gap to ${an.designation}: the pair parted.`, { unitIds: [u.id], anomalyId: an.def.id });
      return;
    }
    if (o.phase === 'riding' && o.seen?.flipIn !== undefined && o.seen.flipIn <= 0) this.startFlip(u, o, false, topping ? N.top : undefined);
    else if (o.phase === 'flipping' && o.angle! >= o.flipTo!) {
      o.phase = 'slowing';
      o.aim = norm3(add3(scale3(o.flipFrom!, cos(o.flipTo!)), scale3(o.side!, sin(o.flipTo!))), scale3(o.dir, -1));
      const let_go = this.releasePlan(u, gap, N.weighed);
      o.release = let_go.release;
      o.slide = let_go.slide;
      o.span = gap;
      o.spanRate = 0;
      this.log.push({ tick: this.tick, type: 'ride', data: { unit: u.id, anomaly: an.def.id, phase: 'slowing', release: round(o.release, 3) } });
      this.emit('ride', `${u.name} is round to the other side of ${an.designation}: the pair is slowing.`, { unitIds: [u.id], anomalyId: an.def.id });
    } else if (o.phase === 'slowing' && len3(an.vel) <= o.release!) {
      o.phase = 'leaving';
      // Straight back along the line it slowed on, so what its pull still gives takes off the rest.
      o.away = add3(an.pos, scale3(norm3(sub3(u.pos, an.pos), scale3(o.dir, -1)), RIDE.clear));
      this.log.push({ tick: this.tick, type: 'ride', data: { unit: u.id, anomaly: an.def.id, phase: 'leaving' } });
      this.emit('ride', `The pair has slowed almost to rest, ${Math.round(o.seen!.from)} units on: ${u.name} lets ${an.designation} go and backs away.`, { unitIds: [u.id], anomalyId: an.def.id });
    }
  }

  /**
   * Where a ride's partner came to rest against its point, in words (step 11's playtest: the last
   * words never said that a ride fell short): at it, or how far short of it or past it, along the way.
   */
  private restWords(an: AnomalyRuntime, o: RideOrder): string {
    const toGo = dot3(sub3(o.target, an.pos), o.dir);
    const speed = len3(an.vel);
    const drift = speed >= RIDE.drifting ? ` (still drifting at ${speed.toFixed(1)} u/s)` : '';
    if (Math.abs(toGo) <= RIDE.near) return `and ${an.designation} has come to rest at the point${drift}`;
    return `and ${an.designation} has come to rest about ${Math.round(Math.abs(toGo))} ${toGo > 0 ? 'short of the point' : 'past the point'}${drift}`;
  }

  /**
   * The Mothership holds a place that has already moved this tick with its partner (sightings move
   * first): over each part of the tick, measured from where the place was when that part began.
   */
  private holdOn(u: Unit, g: Vec3, place: Vec3, placeVel: Vec3, placeAcc: Vec3): void {
    let left = TICK_DT;
    this.fly(u, g, (h, gNow) => {
      hold(u, place, placeVel, placeAcc, h, gNow, this.laws.c, left);
      left -= h;
    });
  }

  /**
   * The flip (build order step 10c): round the partner from where the Mothership is, by itself when
   * the countdown reaches nothing, or at once when stopped; at the speed its engines can hold round
   * this partner (rideNumbers). `top`: it flips early, near the fastest it can hold the gap round the
   * flip (step 11's playtest), and slows gently from there.
   */
  private startFlip(u: Unit, o: RideOrder, stopped: boolean, top?: number): void {
    const an = this.anomaly(o.anomalyId)!, des = an.designation;
    // In the plane of the way and the level side: from where its place leans now to the mirror of
    // that about the side, so the pull's part along the way cancels over the turn (a turn in the
    // plane of a leaning start kept speeding the pair up) and only the throw across is left, which
    // the lean before it has met.
    const from = o.aim ?? o.dir;
    o.flipFrom = o.dir;
    o.side = flipSide(o.dir);
    o.angle = atan2(dot3(from, o.side), dot3(from, o.dir));
    o.flipTo = Math.PI - o.angle;
    o.flipSpeed = this.rideNumbers(u, an).flip(len3(an.vel));
    o.phase = 'flipping';
    if (stopped) o.stopped = true;
    this.log.push({ tick: this.tick, type: 'ride', data: { unit: u.id, anomaly: o.anomalyId, phase: 'flipping', stopped } });
    this.emit(
      'ride',
      stopped
        ? `${u.name} stops the ride: round ${des} now, and the pair slows to rest from here.`
        : top !== undefined
          ? `${u.name} flips round ${des} early: about ${Math.round(top)} u/s is the fastest it can hold the gap round the flip with these weights, so it slows gently from here, to come to rest at the point.`
          : `${u.name} flips round ${des}: the pair slows from here, to come to rest at the point.`,
      { unitIds: [u.id], anomalyId: o.anomalyId },
    );
  }

  /**
   * Where a Mothership on its way to ride goes next: straight to its place if it is already on that
   * side, otherwise round the sighting by halves, a little wider than the gap, and far enough out that
   * the partner's fall toward it is no more than RIDE.roundShare of its engines (step 11's playtest: a
   * heavy Mothership going round close drew a light partner onto itself before it got round).
   */
  private rideApproach(u: Unit, o: RideOrder, an: AnomalyRuntime, gap: number, n: { M: number; engines: number }): Vec3 {
    const from = norm3(sub3(u.pos, an.pos), o.dir);
    if (dot3(from, o.dir) >= 0.5) return add3(an.pos, scale3(o.dir, gap));
    let mid = add3(from, o.dir);
    if (len3(mid) < 0.2) mid = cross3(o.dir, Math.abs(o.dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
    const round = Math.max(1.5 * gap, Math.sqrt((this.laws.G * n.M) / (RIDE.roundShare * n.engines)));
    return add3(an.pos, scale3(norm3(mid, o.dir), round));
  }

  /**
   * What a ride comes to from the player's view (step 11's playtest): the Mothership's weight and
   * engines, its partner's weighing (below zero; `weighed` in place of it, for an order's estimate),
   * and the gap it holds. `rel`: what the pair's two pulls leave over at that gap, G(|w| − M)/gap².
   * Above zero, a heavy partner pushes the Mothership off faster than it falls after it, and the
   * engines brake; below zero, a light one falls onto it faster, and the engines push on ahead. A light
   * partner is held farther out than the hull allows, where its fall takes no more than RIDE.lightShare
   * of the engines: its fall grows as it closes, faster than the engines can answer (measured: −600
   * held 10 beyond its surface by a Mothership of 3,760, at 68% of its engines, fell onto it).
   * `flip(v)`: the half circle's speed with the pair at v, RIDE.flipSpeed, or slower round a heavy
   * partner, where going round takes flip²/gap more on top of `rel`: of what RIDE.most of its engines
   * leave over `rel`, it spends RIDE.flipShare going round (never under RIDE.flipLeast), and near
   * light speed holding the gap takes γ³ times as much (each push buys less speed); the rest is room for
   * turning the pair round at speed (measured: at 64 u/s a flip modelled at four fifths of the engines
   * took all of them, and the pair parted). `top`: the fastest the pair may go and the gap still be
   * held with what RIDE.most of its engines give, straight and, round a heavy partner, its slowest flip.
   */
  rideNumbers(m: Unit, an: AnomalyRuntime, weighed?: number): { M: number; engines: number; gap: number; weighed: number; rel: number; flip: (v: number) => number; top: number } {
    const G = this.laws.G, c = this.laws.c, M = this.massOf(m), E = engines(m), hull = this.rideGap(m, an);
    const w = weighed ?? an.evidence.mass?.value ?? -M;
    const gap = Math.min(RIDE.widest * hull, Math.max(hull, Math.sqrt(Math.max(0, G * (M + w)) / (RIDE.lightShare * E))));
    const rel = (G * (-w - M)) / (gap * gap);
    const g3 = (v: number) => (Number.isFinite(c) ? powInt(lorentzFactor(v, c), 3) : 1);
    const most = RIDE.most * E;
    const flip = (v: number) => Math.min(RIDE.flipSpeed, Math.max(RIDE.flipLeast, Math.sqrt(gap * RIDE.flipShare * Math.max(0, most / g3(v) - rel))));
    // Holding the gap straight, and round a heavy partner its slowest flip too.
    const roundIt = rel + (RIDE.flipLeast * RIDE.flipLeast) / (gap * RIDE.flipShare);
    const k = Math.min(Math.abs(rel) > 1e-9 ? pow(most / Math.abs(rel), 1 / 3) : Infinity, roundIt > 1e-9 ? pow(most / roundIt, 1 / 3) : Infinity);
    const top = !Number.isFinite(c) ? Infinity : k <= 1 ? 0 : Number.isFinite(k) ? c * Math.sqrt(1 - 1 / (k * k)) : c;
    return { M, engines: E, gap, weighed: w, rel, flip, top };
  }

  /**
   * How slow the pair should be when the Mothership lets go, and how far its partner then slides on
   * (build order step 10b; step 11's playtest). Backing away, its pull goes on slowing its partner (a
   * sighting falls toward a weight above zero whatever its own weight), so it lets go while the pair
   * still moves at about what that will take off. Its partner pushes it away as it goes, by the
   * player's weighing, so a heavy one sees it off fast and its pull takes off less (the playtest: let go
   * at 15 u/s beside a partner of −3,900, the sighting coasted on at 6). Worked out from its own weight,
   * its engines, its top speed and the gap, flying straight back to RIDE.clear.
   */
  private releasePlan(u: Unit, gap: number, weighed: number): { release: number; slide: number } {
    const G = this.laws.G, GM = G * this.massOf(u), push = G * Math.max(0, -weighed), a = engines(u), top = UNIT_STATS[u.kind].maxSpeed;
    let v = 0, slide = 0;
    for (let k = 0; k < 6; k++) {
      // The sighting from 0 and the Mothership from -gap, both moving at v, it backing away.
      let s = 0, vs = v, m = -gap, vm = v;
      for (let t = 0; t < 1200 && s - m < RIDE.clear; t++) {
        const r = s - m;
        vs -= (GM / (r * r)) * TICK_DT;
        // Its steering holds it to its top speed backing away, its partner's push and all.
        vm = Math.max(-top, vm - (a + push / (r * r)) * TICK_DT);
        s += vs * TICK_DT;
        m += vm * TICK_DT;
      }
      v -= vs;
      slide = s;
    }
    return { release: Math.max(0, v), slide: v > 0 ? Math.max(0, slide) : 0 };
  }

  /**
   * Each beaming Tender shares its output (as thrust) among the ships it reaches: as extra
   * acceleration, a light ship gains more from the same power than a heavy one.
   */
  private beamPower(): void {
    for (const u of this.units) u.boost = 0;
    for (const t of this.units) {
      if (!takes(t, 'beam') || !t.beam || (t.charge ?? 0) <= 0 || t.dockedIn) {
        t.beamTo = [];
        continue;
      }
      const to =
        t.beam.mode === 'wide'
          ? this.units.filter((u) => u.id !== t.id && !u.dockedIn && dist3(u.pos, t.pos) <= TENDER.wideRange)
          : this.units.filter((u) => u.id === t.beam!.targetId && !u.dockedIn && dist3(u.pos, t.pos) <= TENDER.narrowRange);
      t.beamTo = to.map((u) => u.id);
      for (const u of to) u.boost! += TENDER.thrust / to.length / this.massOf(u);
    }
  }

  /**
   * What each Tender's ships drew: only the thrust their engines gave beyond their own, shared
   * back among the Tenders by what each gave. That drains the charge; nothing drawn, it refills.
   */
  private drawPower(): void {
    const dt = TICK_DT;
    for (const t of this.units) {
      if (!takes(t, 'beam')) continue;
      let drawn = 0;
      for (const id of t.beamTo ?? []) {
        const u = this.unit(id)!;
        const extra = Math.max(0, (u.thrustUsed ?? 0) - ownEngines(u));
        const mine = TENDER.thrust / (t.beamTo!.length * this.massOf(u));
        drawn += extra * this.massOf(u) * (mine / Math.max(u.boost ?? 0, 1e-9));
      }
      t.beamDrawing = Math.min(1, drawn / TENDER.thrust);
      if (t.beamDrawing > 0) t.charge = Math.max(0, (t.charge ?? 0) - (t.beamDrawing * dt) / TENDER.drainSeconds);
      // With an economy (build order step 11a) it refills only docked, from the store (economyTick).
      else if (!this.player.economy) t.charge = Math.min(1, (t.charge ?? 0) + dt / KINDS[t.kind].charge!.seconds);
      if (t.beam && t.charge === 0) {
        t.beam = undefined;
        if (t.order?.type === 'follow' && t.order.byBeam) t.order = null;
        this.emit('order_cancelled', `${t.name}: charge spent; beam off.`, { unitIds: [t.id] });
      }
    }
  }

  /**
   * The economy, each tick (build order step 11a): every Mothership's reactor makes heat, up to its
   * store's limit; its ride charge refills from spin while it isn't riding; the Anchors and Tenders
   * docked in it refill from rhythm, each in its own recharge time, as far as the store holds out.
   */
  private economyTick(): void {
    if (!this.player.economy) return;
    const dt = TICK_DT;
    const built: Unit[] = [];
    for (const m of this.units) {
      if (!KINDS[m.kind].home || !m.stores) continue;
      const s = m.stores;
      s.heat = Math.min(ENERGY.capacity.heat, s.heat + ENERGY.reactor * dt);
      // Its converter, over time (no conversion is instant: the operator, 2026-12-07).
      if (m.converting) this.convertStep(m, s, dt);
      // Its yard (build order step 11c, Part 2).
      if (m.yard) {
        const ship = this.yardStep(m, s, dt);
        if (ship) built.push(ship);
      }
      if (!(m.order?.type === 'ride' && RIDING.has(m.order.phase))) this.refillFrom(m, s, dt);
      for (const d of this.units) {
        if (d.dockedIn !== m.id) continue;
        if (KINDS[d.kind].charge) this.refillFrom(d, s, dt);
        // A docked ship that carries a store (a miner, a Tender) unloads it (build order step 11b).
        if (d.stores && KINDS[d.kind].carry) this.unload(d.stores, s, ENERGY.transferRate * dt);
      }
    }
    this.units.push(...built);
    // Research Stations at work (build order step 11c, Part 3).
    for (const u of this.units) if (u.researching) this.researchStep(u, dt);
    // A ship out in the field that carries a store and has a charge (the Tender) refills it from what it carries, while nothing draws on it (build order step 11b).
    for (const t of this.units) if (KINDS[t.kind].carry && KINDS[t.kind].charge && !t.dockedIn && t.stores && !(t.beamDrawing ?? 0)) this.refillFrom(t, t.stores, dt);
  }

  /** What a ship carries into a Mothership's store, up to its limits and `budget` in all. */
  private unload(from: Stores, into: Stores, budget: number): void {
    let left = budget;
    for (const f of ENERGY_FORMS) {
      const a = Math.min(from[f], ENERGY.capacity[f] - into[f], left);
      if (!(a > 0)) continue;
      from[f] -= a;
      into[f] += a;
      left -= a;
    }
  }

  // ------------------------------------------------------------------ the yard (build order step 11c, Part 2)

  /** Every ship and structure of the player's, in every galaxy (the universe's), or else this world's. */
  private fleetUnits(): readonly Unit[] {
    return this.player.fleet?.() ?? this.units;
  }

  /** The fleet against its limit: every ship and structure, and each ship a yard is building. */
  fleetCount(): number {
    const all = this.fleetUnits();
    return all.length + all.filter((u) => u.yard?.job === 'ship').length;
  }

  /**
   * What a home's hull and hold will weigh once all that is under way is done: its hull, the ships
   * docked in it and on their way to dock, its ballast as its yard will leave it, and a ship it is
   * building. Its store doesn't count: the maximum is the hold's.
   */
  holdWeight(m: Unit): number {
    let w = UNIT_STATS[m.kind].mass;
    for (const d of this.units) if (this.boundFor(d, m)) w += UNIT_STATS[d.kind].mass;
    const y = m.yard;
    if (y && y.job !== 'ship') w += y.to;
    else w += m.ballast ?? 0;
    if (y?.job === 'ship') w += UNIT_STATS[y.kind].mass;
    // Ballast ordered this moment, not yet begun.
    for (const c of this.pending) if (c.type === 'ballast' && c.unitId === m.id && c.amount > 0) w += c.amount;
    return w;
  }

  /** A ship docked in this home, on its way to dock, or ordered to dock this moment (not yet applied). */
  private boundFor(d: Unit, m: Unit): boolean {
    if (d.dockedIn === m.id || (d.order?.type === 'dock' && d.order.mothershipId === m.id)) return true;
    return this.pending.some((c) => c.type === 'dock' && c.mothershipId === m.id && c.unitIds.includes(d.id));
  }

  /** Why a home's yard can't take a job now: no economy or light speed, busy, or riding. */
  private yardProblem(m: Unit): string | null {
    if (!this.player.economy || !m.stores) return 'there is nothing to build with: this world has no economy';
    if (!(Number.isFinite(this.laws.c) && this.laws.c > 0)) return 'the yard turns heat into weight by E = mc², and this world has no light speed';
    if (m.yard) return `${m.name}'s yard is busy ${yardWords(m.yard)}: cancel it first`;
    // A job ordered this moment is applied with the next tick: it counts already.
    if (this.pending.some((c) => (c.type === 'build' || c.type === 'ballast') && c.unitId === m.id)) return `${m.name}'s yard already has a job ordered: one at a time`;
    if (m.order?.type === 'ride') return `${m.name} is riding: its yard works before a ride or after it`;
    return null;
  }

  /** The next number for a ship the yard builds with this tag, among the player's ships in every galaxy and those being built. */
  private nextNumber(tag: string): number {
    const re = new RegExp(`^${tag}-(\\d+)$`);
    let most = 0;
    for (const u of this.fleetUnits()) {
      for (const id of [u.id, u.yard?.job === 'ship' ? u.yard.id : '']) {
        const hit = re.exec(id);
        if (hit) most = Math.max(most, Number(hit[1]));
      }
    }
    return most + 1;
  }

  /**
   * A tick of a home's yard: heat into a ship or into ballast at the yard's pace (a ship over at least
   * YARD.least seconds), waiting while the store runs short; or ballast back into heat, what the store
   * has no room for radiated away. A ship done is returned, docked in its home, to join the world.
   */
  private yardStep(m: Unit, s: Stores, dt: number): Unit | null {
    const y = m.yard!, c = this.laws.c, c2 = c * c;
    if (y.job === 'clear') {
      const step = Math.min(YARD.rate * dt, y.need - y.done);
      const back = Math.min(step, Math.max(0, ENERGY.capacity.heat - s.heat));
      s.heat += back;
      y.lost += step - back;
      y.done += step;
      m.ballast = (m.ballast ?? 0) - step / c2;
      if (y.done >= y.need - 1e-6) this.yardDone(m);
      return null;
    }
    const rate = y.job === 'ship' ? y.need / buildSeconds(y.kind, c) : YARD.rate;
    const want = Math.min(rate * dt, y.need - y.done);
    const take = Math.min(want, s.heat);
    if (take < want - 1e-9) {
      if (!y.waiting) this.emit('yard', `${m.name}'s yard waits for heat: ${yardWords(y)} needs ${fmtEnergy(y.need - y.done)} more.`, { unitIds: [m.id] });
      y.waiting = true;
    } else delete y.waiting;
    s.heat -= take;
    y.done += take;
    if (y.job === 'ballast') m.ballast = (m.ballast ?? 0) + take / c2;
    if (y.done < y.need - 1e-6) return null;
    if (y.job === 'ballast') {
      this.yardDone(m);
      return null;
    }
    // The ship: the heat that went in is its weight now, so its home weighs what it did.
    delete m.yard;
    const ship = this.makeUnit({ id: y.id, kind: y.kind, name: y.name, pos: [...m.pos] as Vec3, vel: [...m.vel] as Vec3 });
    ship.dockedIn = m.id;
    // Its charge comes from the store, as far as the store holds it (step 11f: a charge weighs, so it can't come from nothing).
    const ch = this.chargeOf(ship);
    if (ch) {
      const paid = Math.min(ch.full, s[ch.form]);
      s[ch.form] -= paid;
      ship.charge = paid / ch.full;
    }
    this.emit('yard', `${m.name} built ${y.name}: it is docked in ${m.name}.`, { unitIds: [m.id, y.id] });
    return ship;
  }

  /** Ballast built or cleared to the end: its weight set exactly to what was asked, and said. */
  private yardDone(m: Unit): void {
    const y = m.yard;
    if (!y || y.job === 'ship') return;
    delete m.yard;
    if (y.to > 1e-9) m.ballast = y.to;
    else delete m.ballast;
    const heat = y.done - y.lost;
    this.emit(
      'yard',
      y.job === 'ballast'
        ? `${m.name} built its ballast: it carries ${fmtWeight(y.to)} now.`
        : `${m.name} cleared its ballast: it carries ${fmtWeight(Math.max(0, y.to))} now, and ${fmtEnergy(heat)} heat came back to its store${y.lost >= 0.5 ? `; ${fmtEnergy(y.lost)} radiated away (the store was full)` : ''}.`,
      { unitIds: [m.id] },
    );
  }

  /** The yard stopped: a ship half built gives its heat back, as far as the store has room; ballast stays as it is. */
  private yardCancel(m: Unit): void {
    const y = m.yard;
    if (!y) return;
    delete m.yard;
    if (y.job === 'ship') {
      const s = (m.stores ??= noStores());
      const back = Math.min(y.done, Math.max(0, ENERGY.capacity.heat - s.heat));
      s.heat += back;
      const lost = y.done - back;
      this.emit('yard', `${m.name} stops building ${y.name}: ${fmtEnergy(back)} heat back in its store${lost >= 0.5 ? `, ${fmtEnergy(lost)} radiated away (the store was full)` : ''}.`, { unitIds: [m.id] });
      return;
    }
    if ((m.ballast ?? 0) <= 1e-9) delete m.ballast;
    this.emit('yard', `${m.name}'s yard stops: it carries ${fmtWeight(m.ballast ?? 0)} of ballast now.`, { unitIds: [m.id] });
  }

  /**
   * A tick of a Research Station's work (build order step 11c, Part 3): rhythm from its charge at the
   * level's pace, waiting while the charge is spent; the level reached takes effect at once.
   */
  private researchStep(u: Unit, dt: number): void {
    const r = u.researching!, up = UPGRADES[r.upgrade], lv = up.levels[r.level - 1], c = this.chargeOf(u);
    if (!c) return;
    const want = Math.min((lv.rhythm / lv.seconds) * dt, r.need - r.done);
    const take = Math.min(want, (u.charge ?? 0) * c.full);
    if (take < want - 1e-9) {
      if (!r.waiting) this.emit('research', `${u.name} waits for rhythm: its charge is spent, with ${fmtEnergy(r.need - r.done)} still to draw. Send a Tender to top it up.`, { unitIds: [u.id] });
      r.waiting = true;
    } else delete r.waiting;
    u.charge = Math.max(0, (u.charge ?? 0) - take / c.full);
    r.done += take;
    if (r.done < r.need - 1e-6) return;
    delete u.researching;
    this.player.upgrades[r.upgrade] = r.level;
    up.apply(this.player, lv.value);
    this.emit('research', `${u.name} finished ${up.label} ${r.level}: ${upgradeWords(r.upgrade, lv.value)}.`, { unitIds: [u.id] });
  }

  /** A tick of a Mothership's converter: in at its rate for the form, out at the loss table's share, until done, out of what it converts, or the store it fills is full. */
  private convertStep(m: Unit, s: Stores, dt: number): void {
    const cv = m.converting!;
    // Nowhere to put it: it stops before taking any more in.
    if (ENERGY.capacity[cv.to] - s[cv.to] <= 1e-9) return this.endConversion(m, `the ${cv.to} store is full`);
    const take = Math.min(ENERGY.convertRate[cv.from] * dt, cv.left, s[cv.from]);
    const out = take * ENERGY.keep[cv.from][cv.to];
    const add = Math.min(out, Math.max(0, ENERGY.capacity[cv.to] - s[cv.to]));
    s[cv.from] -= take;
    s[cv.to] += add;
    cv.left -= take;
    cv.taken += take;
    cv.added += add;
    if (add < out) return this.endConversion(m, `the ${cv.to} store is full`);
    if (cv.left <= 1e-9) return this.endConversion(m, '');
    if (s[cv.from] <= 1e-9) this.endConversion(m, `its ${cv.from} ran out`);
  }

  /** A conversion done, or stopped (`why`): said in the chronicle. */
  private endConversion(m: Unit, why: string): void {
    const cv = m.converting;
    if (!cv) return;
    delete m.converting;
    const said = convertWords(m.name, cv.from, cv.to, { taken: cv.taken, added: cv.added, lost: cv.taken - cv.added, capped: false });
    this.emit('converted', why ? `${said.slice(0, -1)} (${why}).` : said, { unitIds: [m.id] });
  }

  /**
   * Energy moving between a Tender and another ship (build order step 11b), up to `budget` this tick:
   * a miner's store into the Tender's (up to what it carries), the Tender's into a Mothership's (up
   * to its limits), or the Tender's rhythm into an Anchor's or a Tender's charge. What moved goes into
   * `moved`; the amount is returned (0: nothing left to move).
   */
  private exchange(t: Unit, to: Unit, moved: Stores, budget: number, load?: { form: EnergyForm; amount: number }): number {
    const s = (t.stores ??= noStores());
    let left = budget;
    const take = (from: Stores, into: Stores, f: EnergyForm, room: number) => {
      const a = Math.min(from[f], room, left);
      if (!(a > 1e-6)) return;
      from[f] -= a;
      into[f] += a;
      moved[f] += a;
      left -= a;
    };
    // A load (build order step 11c, Part 3): from the home's store, up to the amount and the Tender's room.
    if (load) {
      take((to.stores ??= noStores()), s, load.form, Math.min(load.amount - moved[load.form], this.carryOf(t) - storeTotal(s)));
      return budget - left;
    }
    const way = transferWay(to);
    if (way === 'take') for (const f of ENERGY_FORMS) take((to.stores ??= noStores()), s, f, this.carryOf(t) - storeTotal(s));
    else if (way === 'unload') for (const f of ENERGY_FORMS) take(s, (to.stores ??= noStores()), f, ENERGY.capacity[f] - (to.stores?.[f] ?? 0));
    else {
      const c = this.chargeOf(to);
      const a = c ? Math.min((1 - (to.charge ?? 0)) * c.full, s[c.form], left) : 0;
      if (c && a > 1e-6) {
        s[c.form] -= a;
        to.charge = Math.min(1, (to.charge ?? 0) + a / c.full);
        moved[c.form] += a;
        left -= a;
      }
    }
    return budget - left;
  }

  /**
   * The miner at work (build order step 11b): tuning to the sighting's motion, then drawing it each
   * tick into its store, in the sighting's form, until its store is full, its draw is too slow to be
   * worth it, or there is nothing to draw (a weight below zero). What it draws waits on the sighting
   * as `drainPending` until drainSightings takes it out of its motion.
   */
  private mineStep(u: Unit, an: AnomalyRuntime, o: MineOrder, tick: number): void {
    // It circles as it works: its pull turns, so the sighting only wobbles about where it was.
    o.offset = rotateAbout(o.offset, o.axis, this.mineSpin(an, o) * TICK_DT);
    if (o.phase === 'clearing') return this.clearStep(u, an, o, tick);
    o.spun = (o.spun ?? 0) + TICK_DT * tick;
    if (o.phase === 'tuning') {
      o.ticks += tick;
      if (o.ticks >= Math.round(MINING.tuneSeconds * TICK_HZ)) {
        o.phase = 'working';
        this.emit('mining', `${u.name} is tuned to ${an.designation}'s motion: drawing its ${o.form}.`, { unitIds: [u.id], anomalyId: an.def.id });
      }
      return;
    }
    const stop = (why: string) => this.stopMining(u, an, o, why);
    if (!(an.mass > 0)) return stop('it weighs below zero, so its motion gives nothing to draw');
    const s = (u.stores ??= noStores());
    const room = this.carryOf(u) - storeTotal(s);
    if (room <= 0) return stop('its store is full');
    const E = internalEnergy({ mass: an.mass, size: an.def.size ?? an.def.radius, energy: an.meanEnergy, pace: an.pace, rest: an.restMass });
    const left = Math.max(0, E - (an.drainPending ?? 0));
    const omega = E > 0 ? motionRate(an.meanEnergy, an.pace) * Math.sqrt(left / E) : 0;
    const drawn = Math.min(left, drawPower({ G: this.laws.G, R: an.def.radius, omega, r: dist3(u.pos, an.pos), E: left }) * TICK_DT * tick);
    const into = Math.min(drawn * MINING.share[o.form], room);
    s[o.form] += into;
    o.gathered += into;
    o.rate = into / TICK_DT;
    an.drainPending = (an.drainPending ?? 0) + drawn;
    if (into < MINING.least * TICK_DT) stop(`its motion has slowed too far to be worth drawing on (${o.rate.toFixed(2)} a second)`);
  }

  /**
   * How fast a miner circles the sighting it mines, radians a second: at the speed of a circular
   * orbit at its range (gravity then holds it on its circle, and its engines barely work), never
   * faster than most of its top speed.
   */
  private mineSpin(an: AnomalyRuntime, o: MineOrder): number {
    const r = Math.max(1, len3(o.offset));
    const v = Math.min(Math.sqrt((this.laws.G * Math.abs(an.mass)) / r), 0.8 * UNIT_STATS.miner.maxSpeed);
    // It speeds up by at most MINING.spinUp u/s² (step 11e): beside a heavy sighting most of its thrust
    // holds it in place, and a circle at full speed at once dragged it in.
    return Math.min(v, MINING.spinUp * (o.spun ?? 0)) / r;
  }

  /** How a miner's station moves: with the sighting, round its circle, and outward while it backs out (step 11e). */
  private mineStationVel(an: AnomalyRuntime, o: MineOrder): Vec3 {
    const v = add3(an.vel, scale3(cross3(o.axis, o.offset), this.mineSpin(an, o)));
    const r = len3(o.offset);
    return o.phase === 'clearing' && r < (o.clearTo ?? r) ? add3(v, scale3(o.offset, MINING.clearRate / Math.max(r, 1e-9))) : v;
  }

  /**
   * A miner stops drawing (build order step 11b): its store full, its draw too slow, nothing to draw, or
   * told to stop. Beside a sighting whose pull set its working range it backs out first (step 11e): let
   * go where it worked, it fell in.
   */
  private stopMining(u: Unit, an: AnomalyRuntime, o: MineOrder, why: string): void {
    const gathered = `It gathered ${fmtEnergy(o.gathered)} ${o.form}.`;
    const clearTo = clearRange(an.def.radius, an.mass, UNIT_STATS[u.kind].radius, ownEngines(u), this.laws.G);
    if (clearTo <= len3(o.offset) + 1) {
      u.order = null;
      this.emit('order_completed', `${u.name} stops mining ${an.designation}: ${why}. ${gathered}${this.drawsBack(u, an)}`, { unitIds: [u.id], anomalyId: an.def.id });
      return;
    }
    o.phase = 'clearing';
    o.clearTo = clearTo;
    o.turned = 0;
    o.rate = 0;
    this.emit('mining', `${u.name} stops mining ${an.designation}: ${why}. ${gathered} It backs out clear of its pull before it lets go.`, { unitIds: [u.id], anomalyId: an.def.id });
  }

  /**
   * Backing out (step 11e): its circle widens at MINING.clearRate to `clearTo`, then it lets go once it is
   * behind the sighting as it goes (or after a full turn there, or at once beside one that hardly moves),
   * so the sighting coasts away from it.
   */
  private clearStep(u: Unit, an: AnomalyRuntime, o: MineOrder, tick: number): void {
    const r = len3(o.offset), to = o.clearTo ?? r;
    if (r < to) {
      o.offset = scale3(o.offset, Math.min(to, r + MINING.clearRate * TICK_DT * tick) / Math.max(r, 1e-9));
      return;
    }
    o.turned = (o.turned ?? 0) + this.mineSpin(an, o) * TICK_DT * tick;
    if (dist3(u.pos, o.station) > OFF_STATION) return;
    const speed = len3(an.vel);
    const behind = speed < 0.05 || dot3(o.offset, an.vel) <= -0.5 * r * speed;
    if (!behind && o.turned < 2 * Math.PI) return;
    u.order = null;
    this.emit('order_completed', `${u.name} is clear of ${an.designation}, ${Math.round(dist3(u.pos, an.pos))} from it${behind && speed >= 0.05 ? ', behind it as it goes' : ''}: it lets go there.${this.drawsBack(u, an)}`, { unitIds: [u.id], anomalyId: an.def.id });
  }

  /**
   * Where a ship that worked beside a sighting moves off to (build order step 11f): straight out from it, to
   * where its pull takes at most a quarter of the ship's own engines as they are now (where a miner backs out
   * to), so the pull falls all the way. Step 11h measured it: moving off square to the sighting's path, the
   * straight line could cut close past a heavy flow, and a full Tender was dragged in 9 of 36 cases; straight
   * out, in none. Null when it is that far out already.
   */
  private clearOf(u: Unit, an: AnomalyRuntime): Vec3 | null {
    const r = clearRange(an.def.radius, an.mass, UNIT_STATS[u.kind].radius, ownEngines(u), this.laws.G);
    const out = sub3(u.pos, an.pos);
    if (len3(out) >= r) return null;
    return add3(an.pos, scale3(norm3(out, [1, 0, 0]), r));
  }

  /**
   * A warning as a miner lets go (step 11e): held still by its engines, its own weight pulls the
   * sighting toward it, as the Anchor's gravity tractor does. Too slow to get away from that pull, the
   * sighting comes back to it, in time.
   */
  private drawsBack(u: Unit, an: AnomalyRuntime): string {
    return this.draws(u, an, u.pos) ? ` Held still, its own weight draws ${an.designation} back to it, slowly: move it on before long.` : '';
  }

  /** Whether a ship held still at `at` draws the sighting to it: the sighting too slow to get away from its pull there. */
  private draws(u: Unit, an: AnomalyRuntime, at: Vec3): boolean {
    const r = Math.max(dist3(at, an.pos), 1), v = len3(an.vel);
    return v * v < (2 * this.laws.G * this.massOf(u)) / r;
  }

  /**
   * What miners have drawn comes out of each sighting's motion (build order step 11b): in steps of
   * MINING.step of its motion's energy while a miner is drawing, or at once when none is. Its pace
   * falls by √(1 − ΔE/E) and its weight by ΔE/c² (the reverse of tidal heat), its clock shortens by
   * the life-by-weight rule, the books record what left, and a change past TIDES.notice is noted, so
   * readings taken after are marked. The pace is recorded, so a world picked up again replays it.
   */
  private drainSightings(): void {
    for (const an of this.anomalies) {
      const pending = an.drainPending ?? 0;
      if (!(pending > 0)) continue;
      if (an.faded) {
        an.drainPending = 0;
        continue;
      }
      const E = internalEnergy({ mass: an.mass, size: an.def.size ?? an.def.radius, energy: an.meanEnergy, pace: an.pace, rest: an.restMass });
      const miner = this.units.find((u) => u.order?.type === 'mine' && u.order.anomalyId === an.def.id && u.order.phase === 'working');
      if (miner && pending < MINING.step * E) continue;
      an.drainPending = 0;
      if (!(E > 0)) continue;
      const dE = Math.min(pending, E);
      this.book(an, new Set(), 1);
      const before = an.mass;
      an.pace *= Math.sqrt(Math.max(0, 1 - dE / E));
      const step = Math.round((an.def.phase ?? 0) * 10) + this.tick - an.born + 1;
      an.def = { ...an.def, paces: [...(an.def.paces ?? []), { step, pace: an.pace }] };
      an.mass = heatedMass(an.restMass, an.def.size ?? an.def.radius, an.meanEnergy, an.pace, this.laws.c);
      this.book(an, new Set(), -1);
      // Lighter, it lasts less long (the life-by-weight rule).
      const lw = this.sector.life?.lifeWeight ?? 0;
      if (lw && before > 0 && an.mass > 0 && Number.isFinite(an.life)) {
        const f = pow(an.mass / before, lw);
        an.life *= f;
        an.lifeMax *= f;
      }
      this.log.push({ tick: this.tick, type: 'drained', data: { anomaly: an.def.id, energy: round(dE, 3), pace: round(an.pace, 6) } });
      const weighs = Math.abs(an.mass / an.notedMass - 1) >= TIDES.notice.weight;
      const by = an.pace / an.notedPace;
      if (!weighs && Math.abs(by - 1) < TIDES.notice.pace) continue;
      an.notedPace = an.pace;
      if (weighs) an.notedMass = an.mass;
      const who = miner ?? this.units.find((u) => takes(u, 'mine'));
      this.noteChange(an, weighs ? ['mass'] : [], `its motion slowed ×${by.toFixed(2)} as ${who?.name ?? 'a miner'} drew on it${weighs ? ', and it weighs less' : ''}`);
    }
  }

  /** A ship's charge refilled from a store: full in its kind's `charge.seconds`, as far as the store holds out (build order step 11a). */
  private refillFrom(u: Unit, s: Stores, dt: number): void {
    const c = this.chargeOf(u);
    const now = u.charge ?? 0;
    if (!c || now >= 1) return;
    const take = Math.min((1 - now) * c.full, (c.full * dt) / c.seconds, s[c.form]);
    if (!(take > 0)) return;
    s[c.form] -= take;
    u.charge = Math.min(1, now + take / c.full);
  }

  /** What a conversion says as it starts, as the chronicle will (build order step 11a): for the order's note, at once. */
  convertNote(cmd: Extract<Command, { type: 'convert' }>): string | null {
    const m = this.unit(cmd.unitId);
    if (!m?.stores) return null;
    return convertStartWords(m.name, cmd.from, cmd.to, cmd.amount);
  }

  /** Live sightings as bodies, each in its layer (copies: moving one doesn't move the sighting). Ships are always in Realspace. */
  sightingBodies(): Body[] {
    return this.anomalies
      .filter((a) => !a.faded)
      .map((an) => ({ id: an.def.id, pos: an.pos, vel: an.vel, mass: an.mass, radius: an.def.radius, ...(an.spin ? { spin: an.spin } : {}), ...(an.def.layer ? { layer: an.def.layer } : {}) }));
  }

  unitBodies(): Body[] {
    return this.units.filter((u) => !u.dockedIn).map((u) => ({ id: u.id, pos: u.pos, vel: u.vel, mass: this.massOf(u), radius: UNIT_STATS[u.kind].radius }));
  }

  /**
   * Where a ship coming out of `home` flies to get clear of its pull (step 11's playtest; LAUNCH): straight
   * out from it, to where its pull takes no more than LAUNCH.share of the ship's engines and both hulls
   * are clear; null once it is there.
   */
  private launchTo(u: Unit, home: Unit): Vec3 | null {
    const out = sub3(u.pos, home.pos), r = len3(out);
    const clear = Math.max(UNIT_STATS[home.kind].radius + UNIT_STATS[u.kind].radius + LAUNCH.hull, Math.sqrt((this.laws.G * this.massOf(home)) / (LAUNCH.share * Math.max(engines(u), 1e-9))));
    return r >= clear ? null : add3(home.pos, scale3(norm3(out, [1, 0, 0]), clear + LAUNCH.past));
  }

  /** What an order given to a ship still launching says (step 11's playtest): it flies clear first. */
  private launchNote(cmd: Command): string | null {
    const ids = 'unitIds' in cmd && Array.isArray(cmd.unitIds) ? cmd.unitIds : 'unitId' in cmd ? [cmd.unitId] : [];
    const out = ids.map((id) => this.unit(id)).filter((u): u is Unit => !!u?.launch);
    return out.length ? `${names(out)} ${out.length > 1 ? 'fly' : 'flies'} clear of ${this.unit(out[0].launch!)?.name ?? 'the Mothership'}'s pull first, then ${out.length > 1 ? 'turn' : 'turns'} to the order.` : null;
  }

  /** How the fleet limit is raised (step 11's playtest): by research, until it is at its most. */
  private fleetRaise(): string {
    return levelOf(this.player, 'fleet') < UPGRADES.fleet.levels.length ? `research the ${UPGRADES.fleet.label} at a Research Station to raise it` : 'research has raised it as far as it goes';
  }

  /** A ride's gap (build order step 10b), centre to centre: the partner's radius, the standoff and the Mothership's hull. */
  rideGap(m: Unit, an: AnomalyRuntime): number {
    return an.def.radius + RIDE.standoff + UNIT_STATS[m.kind].radius;
  }

  /** What a ship's store holds at most: its kind's, or more where research has raised it (build order step 11h). */
  carryOf(u: { kind: UnitKind }): number {
    return this.player.carry[u.kind] ?? KINDS[u.kind].carry ?? 0;
  }

  /** A ship's charge: its kind's, with a bigger full charge where research has raised it (build order step 11h). */
  chargeOf(u: { kind: UnitKind }): { form: EnergyForm; full: number; seconds: number } | undefined {
    const c = KINDS[u.kind].charge, full = this.player.chargeFull[u.kind];
    return c && full !== undefined ? { ...c, full } : c;
  }

  /** The standard charge over this ship's: what share of its charge a standard charge's worth of drain takes (build order step 11h). */
  chargeScale(u: { kind: UnitKind }): number {
    const base = KINDS[u.kind].charge?.full, now = this.chargeOf(u)?.full;
    return base && now ? base / now : 1;
  }

  /**
   * What a ship weighs: its own, and a Mothership's with every ship docked in it (build order step
   * 10b), and the energy in its store and its charge, which weighs E/c² as any energy does (steps 11a
   * and 11f).
   */
  massOf(u: Unit): number {
    let m = UNIT_STATS[u.kind].mass;
    if (KINDS[u.kind].home) for (const d of this.units) if (d.dockedIn === u.id) m += this.massOf(d);
    if (u.stores) m += storeWeight(u.stores, this.laws.c);
    const charge = this.chargeOf(u);
    if (charge && u.charge && Number.isFinite(this.laws.c) && this.laws.c > 0) m += (u.charge * charge.full) / (this.laws.c * this.laws.c);
    // Its ballast, and the heat a ship being built has taken so far, which weighs what it did in the store (build order step 11c, Part 2).
    if (u.ballast) m += u.ballast;
    if (u.yard?.job === 'ship') m += u.yard.done / (this.laws.c * this.laws.c);
    return m;
  }

  /**
   * Spin preview: a rigid shape's angular momentum in our space, from its parts' motion seen
   * through its fixed hidden orientation (its shadow's spin), times what it weighs.
   */
  private spinOf(an: AnomalyRuntime): Vec3 | undefined {
    const m = an.model;
    if (!m.partVelocities) return undefined;
    an.orientation ??= randomOrthonormalColumns(m.n, 3, forkRng(this.seed, 'orient/' + an.def.id));
    const q = an.orientation;
    const to3 = (p: number[]): Vec3 => [0, 1, 2].map((k) => p.reduce((s, x, j) => s + x * q[j][k], 0)) as Vec3;
    const size = (an.def.size ?? an.def.radius) / m.scale;
    const parts = m.parts(), vels = m.partVelocities();
    let j: Vec3 = [0, 0, 0];
    parts.forEach((p, i) => (j = add3(j, cross3(to3(subN(p, m.center)), to3(vels[i])))));
    return scale3(j, (an.mass * size * size * an.pace) / parts.length);
  }

  /**
   * How fast a clock here, moving so, runs against one far away and at rest, among `bodies` (the
   * tick's sightings and ships): 1 with no light speed. `layer`: the clock's own (absent:
   * Realspace); beside a body in the other layer it runs slightly fast.
   */
  properRate(pos: Vec3, vel: Vec3, bodies: readonly Body[], excludeId?: string, radius = 0, layer?: Body['layer']): number {
    if (!Number.isFinite(this.laws.c)) return 1;
    return relativeClock(pos, vel, bodies, this.laws, { exclude: excludeId, radius, layer }, this.rim());
  }

  /**
   * Ships ordered to dock in Mothership `m` that aren't aboard yet. `queued`: and those named in a dock
   * order given this tick, which is carried out on the next (as a ride given just after it is).
   */
  private onTheirWay(m: Unit, queued = false): Unit[] {
    const ids = new Set(this.units.filter((u) => u.order?.type === 'dock' && u.order.mothershipId === m.id).map((u) => u.id));
    if (queued) for (const c of this.pending) if (c.type === 'dock' && c.mothershipId === m.id) for (const id of c.unitIds) ids.add(id);
    return this.units.filter((u) => ids.has(u.id) && !u.dockedIn);
  }

  /**
   * What ships still on their way to dock in a Mothership say when it is ordered to ride (step 11, the
   * small pieces), at once, in the order's note: they aren't aboard, and the ride won't wait. Dock
   * orders given this tick count. Null when none is on its way.
   */
  notAboard(mothershipId: string): string | null {
    const m = this.unit(mothershipId);
    const coming = m ? this.onTheirWay(m, true) : [];
    return m && coming.length ? notAboardWords(m, coming) : null;
  }

  /** Its clock ran out: gone from space. Work on it stops; the logbook keeps what was learned. */
  private fade(an: AnomalyRuntime): void {
    an.faded = true;
    this.log.push({ tick: this.tick, type: 'faded', data: { anomaly: an.def.id } });
    const released = this.units.filter((u) => sightingOf(u.order) === an.def.id);
    for (const u of released) u.order = null;
    // Never found: it leaves no trace and nothing is said, so nothing hints it was there.
    if (!an.detected) return;
    this.fadedSightings.push({ anomalyId: an.def.id, tick: this.tick });
    this.emit('anomaly_faded', `${an.designation} has faded${released.length ? `; ${names(released)} released` : ''}.`, {
      anomalyId: an.def.id,
      unitIds: released.map((u) => u.id),
    });
    this.checkLogbook();
  }

  /**
   * A spawner's next sighting when one is due: on the schedule, sooner if too few places are taken,
   * never too many. Each spawner counts only its own layer's sightings, and counts places: a
   * sighting no one holds in orbit, with whatever it holds (step 11, rules v54), so a system takes
   * one place. `companions`: the ids held in a true orbit now (the refill's; absent, none are).
   */
  private spawnDue(sp: Spawner, life: SectorLife | null | undefined, companions?: ReadonlySet<string>): void {
    if (!life) return;
    // A lab world counts only the spawner's own: it adds the game's traffic to a hand-built scene.
    const alive = this.anomalies.filter((a) => !a.faded && (!this.sector.lab || a.spawned) && a.def.layer === sp.layer && !companions?.has(a.def.id)).length;
    if (alive >= life.maxAlive) return;
    const short = alive < life.minAlive && this.tick - sp.lastTick >= SHORT_GAP_SECONDS * TICK_HZ;
    if (this.tick < sp.nextTick && !short) return;
    if (this.spawn(sp, life, 1, true)) sp.nextTick = this.tick + this.gapTicks(sp, life);
  }

  private gapTicks(sp: Spawner, life: SectorLife): number {
    return Math.round(spawnGap(this.spawnSeed(sp, life), sp.spawned, life) * TICK_HZ);
  }

  /**
   * Whether a spawner's next arrival weighs below zero (build order step 10a, Part 4): a share of
   * them, drawn from a stream of its own (the k-th spawn's), so no other draw shifts and nothing
   * about it gives its sign away; never more than the most alive (a lab world counts only its
   * spawner's own). Off, or no setting: never.
   */
  private arrivesNegative(sp: Spawner, life: SectorLife): boolean {
    const n = life.negative;
    if (!n?.on || !(n.share > 0)) return false;
    if (forkRng(this.spawnSeed(sp, life), `sign/${sp.spawned}`).next() >= n.share) return false;
    const alive = this.anomalies.filter((a) => !a.faded && a.def.negative && a.def.layer === sp.layer && (!this.sector.lab || a.spawned)).length;
    return alive < n.most;
  }

  /**
   * A spawner's next sighting appears somewhere clear of ships and of its own layer's sightings;
   * `share` of its life left (staggered at the start). `afterMotion`: this tick's motion step has
   * already run, so it starts moving on the next.
   */
  private spawn(sp: Spawner, life: SectorLife, share = 1, afterMotion = false): boolean {
    sp.source ??= this.makeSource(sp, life);
    let next = sp.waiting ?? sp.source.next();
    // Its galaxy's own name for it (build order step 10c), so no two galaxies share an id.
    const prefix = this.sector.idPrefix ?? '';
    if (!next.id.startsWith(prefix)) next = { ...next, id: prefix + next.id };
    // A source rebuilt for new lab settings can draw an id already in use: it gets a fresh one.
    if (this.anomalies.some((a) => a.def.id === next.id)) next = { ...next, id: `${next.id}-${sp.spawned}` };
    const alive = this.anomalies.filter((a) => !a.faded && a.def.layer === sp.layer).map((a) => a.pos);
    const plan = spawnPlan(this.spawnSeed(sp, life), sp.spawned, life, this.sector.radius, next.radius, this.units.map((u) => u.pos), alive);
    // Nowhere clear right now: the same sighting tries again later.
    if (!plan) {
      sp.waiting = next;
      return false;
    }
    sp.waiting = null;
    // Rarely, it weighs below zero (build order step 10a, Part 4): Realspace's arrivals only.
    const sign = !sp.layer && this.arrivesNegative(sp, life) ? { negative: true as const } : {};
    const an = this.runtime({ ...next, pos: plan.pos, ...(sp.layer ? { layer: sp.layer } : {}), ...sign }, plan.lifetime, plan.vel);
    // Heavier lasts longer (build order step 10a, Part 3): its weight stretches the lifetime drawn.
    an.lifeMax = lifeByWeight(plan.lifetime, an.mass, life.lifeWeight);
    an.life = round(an.lifeMax * share, 1);
    an.born = this.tick + (afterMotion ? 1 : 0);
    an.spawned = true;
    this.anomalies.push(an);
    sp.spawned++;
    sp.drawn++;
    sp.lastTick = this.tick;
    this.log.push({ tick: this.tick, type: 'spawned', data: { anomaly: an.def.id } });
    return true;
  }

  /** Stations ride along with a moving sighting. */
  private follow(o: AtSighting, an: Towed): void {
    if (o.type === 'pair') {
      const [sa, sb] = pairStations(an.pos, an.def.radius, o.view);
      o.station = o.leader ? sa : sb;
    } else if (o.type === 'stabilize') {
      // It pulls from wherever it hovers, and nothing is measured from there.
      o.station = add3(an.pos, o.offset);
    } else o.station = add3(an.pos, o.offset);
  }

  /** Every half second, how clear each working pair's view is: the history strip under the meter. */
  private sampleShadows(): void {
    if (this.tick % HISTORY_EVERY !== 0) return;
    for (const an of this.anomalies) {
      if (an.faded) continue;
      const p = this.pairAt(an.def.id);
      if (!p || (p.order.phase !== 'calibrating' && p.order.phase !== 'live')) continue;
      const { clarity } = this.viewClarity(an, p.order.view);
      an.shadowHistory.push({ tick: this.tick, clarity, view: an.views });
      while (an.shadowHistory[0].tick <= this.tick - HISTORY_TICKS) an.shadowHistory.shift();
    }
  }

  /** How clear a view of a sighting is now, as the meter shows it, and whether its shadow shows points or a path. */
  private viewClarity(an: AnomalyRuntime, view: ViewAngles): ReturnType<typeof viewClarityOf> {
    return viewClarityOf(an.model, an.frame, view);
  }

  /**
   * A surveying pair, live at a view: it reads the meter twice a second, as a player would. A
   * clear view is captured (a path, on a deep survey, is watched first); a view that stays cloudy
   * for the look's length gives way to the next one, warmer or colder (instruments/survey.ts).
   */
  private surveyStep(u: Unit, partner: Unit, an: AnomalyRuntime, o: PairOrder, po: PairOrder, tick: number): void {
    const s = o.survey;
    // Back at its clearest view, its views spent: it takes that as it is.
    if (s.last) return this.endSurvey(u, partner, an, s, this.capture(u, partner, an, true) === 'good');
    o.ticks += tick;
    po.ticks = o.ticks;
    const looked = o.ticks >= Math.round(SURVEY[s.depth].lookSeconds * TICK_HZ);
    if (this.tick % HISTORY_EVERY !== 0 && !looked) return;
    const { clarity, kind } = this.viewClarity(an, o.view);
    if (noteClarity(s, o.view, clarity) && clarity > (an.surveyBest?.clarity ?? -1)) an.surveyBest = { view: { ...o.view }, clarity };
    const watched = (this.tick - o.watchFrom) / TICK_HZ;
    if (s.watching) {
      // Watched long enough, it waits a little for a clear moment, as a player would, then takes it as it is.
      if (watched < WATCH_SECONDS || (clarity < CLEAR && watched < WATCH_SECONDS + 2 * SURVEY[s.depth].lookSeconds)) return;
      s.watching = false;
      return this.surveyCapture(u, partner, an, o, po, s);
    }
    if (clarity >= CLEAR) {
      if (kind === 'continuous' && s.depth === 'deep' && watched < WATCH_SECONDS) s.watching = true;
      else this.surveyCapture(u, partner, an, o, po, s);
      return;
    }
    if (looked) this.surveyMove(u, partner, an, o, po, s);
  }

  /** A clear view, captured. A good reading, or any on a quick survey, ends it; else it looks on while views remain. */
  private surveyCapture(u: Unit, partner: Unit, an: AnomalyRuntime, o: PairOrder, po: PairOrder, s: SurveyState): void {
    const grade = this.capture(u, partner, an, false);
    if (grade === 'good' || s.depth === 'quick' || s.views >= SURVEY[s.depth].views) return this.endSurvey(u, partner, an, s, grade === 'good');
    this.surveyMove(u, partner, an, o, po, s);
  }

  /** On to the next view; its views spent, back to the clearest one it saw. */
  private surveyMove(u: Unit, partner: Unit, an: AnomalyRuntime, o: PairOrder, po: PairOrder, s: SurveyState): void {
    let view: ViewAngles;
    if (s.views >= SURVEY[s.depth].views) {
      s.last = true;
      view = s.clearest.view;
      if (sameView(view, o.view)) return this.endSurvey(u, partner, an, s, this.capture(u, partner, an, true) === 'good');
    } else view = nextView(s, o.view);
    o.view = po.view = view;
    o.phase = po.phase = 'travel';
    o.ticks = po.ticks = 0;
    an.views++;
  }

  private endSurvey(u: Unit, partner: Unit, an: AnomalyRuntime, s: SurveyState, good: boolean): void {
    u.order = partner.order = null;
    const views = `${s.views} view${s.views === 1 ? '' : 's'}`;
    const text = good
      ? `${u.name} + ${partner.name}: survey of ${an.designation} done, a clear view in ${views}.`
      : s.last
        ? `${u.name} + ${partner.name}: ${s.clearest.clarity >= CLEAR ? 'no good reading' : 'no clear view'} of ${an.designation} in ${views}; kept the clearest (clarity ${Math.round(s.clearest.clarity * 100)}%).`
        : `${u.name} + ${partner.name}: survey of ${an.designation} done after ${views}.`;
    this.emit('order_completed', text, { unitIds: [u.id, partner.id], anomalyId: an.def.id });
  }

  private updateUnit(u: Unit, bodies: readonly Body[]): void {
    const dt = TICK_DT;
    // Docked (build order step 10b): it rides inside its Mothership and does nothing. Its Mothership
    // gone (the lab), it is out where it was.
    if (u.dockedIn) {
      const m = this.unit(u.dockedIn);
      if (m) {
        u.pos = [...m.pos] as Vec3;
        u.vel = [...m.vel] as Vec3;
        u.strain = 0;
        u.thrustUsed = 0;
        return;
      }
      delete u.dockedIn;
    }
    const o = u.order;
    // The pull here, from every sighting and every other ship (and a spinning one's drag, in the preview).
    const radius = UNIT_STATS[u.kind].radius;
    const c = this.laws.c;
    // Every pull but the rim's, which fly() adds step by step (it is steeper than a tick can follow).
    const g = accelAt(u.pos, bodies, this.laws, { exclude: u.id, radius, vel: u.vel });
    /** The pull where it is going: it brakes for the strongest pull on the way in (of the masses it knows of; the rim isn't one). */
    const there = (p: Vec3) => accelAt(p, bodies, this.laws, { exclude: u.id, radius });
    /** Everything pulling on it where it is now, the rim included. */
    const pullHere = () => add3(g, rimAccel(u.pos, this.rim()));
    // The ship's own clock: its work takes longer deep in a well, or moving fast.
    const tick = this.properRate(u.pos, u.vel, bodies, u.id, radius);
    u.clock = tick;
    // The Anchor's charge refills whenever it isn't holding something; with an economy (build order
    // step 11a), only docked, from the store (economyTick).
    if (u.kind === 'anchor' && !this.player.economy && !(o?.type === 'stabilize' && o.phase === 'holding')) u.charge = Math.min(1, (u.charge ?? 0) + dt / KINDS.anchor.charge!.seconds);
    // The Mothership's whenever it isn't holding a ride's gap (build order step 10b); with an economy, from its spin.
    if (u.kind === 'mothership' && !this.player.economy && !(o?.type === 'ride' && (o.phase === 'riding' || o.phase === 'flipping' || o.phase === 'slowing'))) u.charge = Math.min(1, (u.charge ?? 0) + dt / KINDS.mothership.charge!.seconds);
    // Launching (step 11's playtest): out of its Mothership, it flies straight out until clear of its
    // pull, measured from the Mothership as it moves; its order, if any, waits.
    if (u.launch) {
      const home = this.unit(u.launch);
      const away = home && !home.dockedIn ? this.launchTo(u, home) : null;
      if (!home || !away) delete u.launch;
      else {
        const thereAway = there(away);
        this.fly(u, g, (h, gNow) => steer(u, away, h, home.vel, gNow, thereAway, c));
        return;
      }
    }
    if (!o) {
      // A structure in place (build order step 11c, Part 1): engines off for good, it drifts under gravity.
      if (u.placed) {
        this.coast(u, g);
        return;
      }
      // Nothing to do: it holds where it is, as far as its engines can.
      this.fly(u, g, (h, gNow) => brake(u, h, gNow, c));
      this.holdCheck(u, pullHere());
      return;
    }
    u.overpowered = 0;
    if (o.type === 'move') {
      const thereTarget = there(o.target);
      if (this.fly(u, g, (h, gNow) => steer(u, o.target, h, [0, 0, 0], gNow, thereTarget, c))) {
        u.order = null;
        // A structure flown one way (build order step 11c, Part 1): there, it is in place for good.
        if (KINDS[u.kind].category === 'structure') {
          u.placed = true;
          this.emit('order_completed', `${u.name} is in place: its engines are off for good, and it drifts under gravity unless something holds it.`, { unitIds: [u.id] });
        } else this.emit('order_completed', `${u.name} arrived.`, { unitIds: [u.id] });
      } else if (this.stalled(u, o.target, pullHere())) this.stall(u, `${u.name} can't go further: something drags it back harder than its engines can push.`);
      return;
    }
    if (o.type === 'dock') {
      // Alongside its Mothership, at its pace; within reach and slow enough against it, it docks.
      const m = this.unit(o.mothershipId);
      if (!m || m.dockedIn) {
        u.order = null;
        return;
      }
      const reach = UNIT_STATS[m.kind].radius + UNIT_STATS[u.kind].radius;
      o.station = add3(m.pos, scale3(norm3(sub3(u.pos, m.pos), [1, 0, 0]), reach + DOCK.reach / 2));
      const thereStation = there(o.station);
      this.fly(u, g, (h, gNow) => steer(u, o.station, h, m.vel, gNow, thereStation, c));
      if (dist3(u.pos, m.pos) <= reach + DOCK.reach && len3(sub3(u.vel, m.vel)) < DOCK.speed) {
        u.order = null;
        u.dockedIn = m.id;
        u.pos = [...m.pos] as Vec3;
        u.vel = [...m.vel] as Vec3;
        this.emit('order_completed', `${u.name} docked in ${m.name}.`, { unitIds: [u.id, m.id] });
      } else if (this.stalled(u, o.station, pullHere())) this.stall(u, `${u.name} can't reach ${m.name}: something drags it back harder than its engines can push.`);
      return;
    }
    if (o.type === 'follow') {
      const lead = this.unit(o.targetId);
      if (!lead || lead.dockedIn) {
        // The ship it followed is gone, or docked (build order step 10b): it holds where it is.
        if (lead) this.emit('order_cancelled', `${u.name} stops following: ${lead.name} docked.`, { unitIds: [u.id] });
        u.order = null;
        return;
      }
      // Its station rides with the ship it follows, at that ship's pace.
      o.station = add3(lead.pos, o.offset);
      const thereStation = there(o.station);
      this.fly(u, g, (h, gNow) => steer(u, o.station, h, lead.vel, gNow, thereStation, c));
      if (this.stalled(u, o.station, pullHere())) this.stall(u, `${u.name} can't keep up with ${lead.name}: something drags it back harder than its engines can push.`);
      return;
    }
    if (o.type === 'transfer') {
      // Alongside the other ship, at its pace; there, energy moves (build order step 11b).
      const to = this.unit(o.targetId);
      if (!to || to.dockedIn) {
        u.order = null;
        if (to) this.emit('order_cancelled', `${u.name} stops: ${to.name} docked.`, { unitIds: [u.id] });
        return;
      }
      const reach = UNIT_STATS[to.kind].radius + UNIT_STATS[u.kind].radius;
      // Beside a ship at work at a sighting (a miner, say), on its far side from it, where the pull is
      // weakest (build order step 11f): a loaded Tender's engines move its load too.
      const site = to.order && 'anomalyId' in to.order ? this.anomaly(to.order.anomalyId) : undefined;
      const side = site && !site.faded ? sub3(to.pos, site.pos) : sub3(u.pos, to.pos);
      o.station = add3(to.pos, scale3(norm3(side, [1, 0, 0]), reach + 4));
      const thereStation = there(o.station);
      this.fly(u, g, (h, gNow) => steer(u, o.station, h, to.vel, gNow, thereStation, c));
      if (dist3(u.pos, to.pos) <= reach + 8 && len3(sub3(u.vel, to.vel)) < DOCK.speed) {
        o.phase = 'transferring';
        // Done once next to nothing moves: a miner still at work keeps a trickle coming.
        if (this.exchange(u, to, o.moved, ENERGY.transferRate * dt * tick, o.load) < 0.5) {
          // Beside a sighting it moves off clear of its pull first (step 11f), as a miner backs out: held
          // still there, loaded, the sighting drifted onto it.
          const away = site && !site.faded ? this.clearOf(u, site) : null;
          u.order = away ? { type: 'move', target: away } : null;
          const done = transferDone(u, to, o.moved, o.load);
          const drawn = away && this.draws(u, site!, away) ? ` Held still there, its own weight draws ${site!.designation} to it, slowly: move it on before long.` : '';
          this.emit('order_completed', away ? `${done} It moves off straight out from ${site!.designation}, clear of its pull.${drawn}` : done, { unitIds: [u.id, to.id] });
        }
      } else if (this.stalled(u, o.station, pullHere())) this.stall(u, `${u.name} can't reach ${to.name}: something drags it back harder than its engines can push.`);
      return;
    }
    if (o.type === 'sense') return this.senseStep(u, o, g, tick, there(o.station), pullHere);
    if (o.type === 'ride') return this.rideStep(u, o, g, there, pullHere);
    if (o.type === 'soundRim') return this.rimStep(u, o, g, there(o.station), pullHere);
    if (o.type === 'stabilize' && o.structure) return this.structureHoldStep(u, o, g, there, pullHere, bodies);
    const an = this.anomaly(o.anomalyId)!;
    this.follow(o, an);
    // The station moves with the sighting; the ship matches its pace (a miner on station circling it too).
    const stationVel = o.type === 'mine' && o.phase !== 'travel' ? this.mineStationVel(an, o) : an.vel;
    const need = Math.round((o.type === 'scan' ? o.seconds : UNIT_STATS[u.kind].duration) * TICK_HZ);
    // Weighing: engines off, it falls and orbits free.
    if (o.type === 'weigh' && (o.phase === 'falling' || o.phase === 'orbiting')) {
      this.weighStep(u, an, o, g, bodies);
      return;
    }
    if (o.phase === 'travel') {
      // Settled there, or reached it where the pull beats its engines (it can't settle): the work
      // begins either way, and a ship that can't hold is pushed off its station while it works.
      const thereStation = there(o.station);
      const settled = this.fly(u, g, (h, gNow) => steer(u, o.station, h, stationVel, gNow, thereStation, c));
      if (!settled && dist3(u.pos, o.station) >= OFF_STATION && this.stalled(u, o.station, pullHere())) {
        const partner = o.type === 'pair' ? this.unit(o.partnerId) : undefined;
        const who = partner ? `${u.name} + ${partner.name}` : u.name;
        return this.stall(u, `${who}: stopped work beside ${an.designation}: can't reach its station, something drags it back harder than its engines can push.`, an.def.id);
      }
      if (settled || (dist3(u.pos, o.station) < OFF_STATION && len3(pullHere()) > engines(u))) {
        o.pushedTicks = 0;
        if (o.type === 'pair') o.phase = 'positioning';
        else if (o.type === 'stabilize') o.phase = o.time || o.place ? 'holding' : 'following';
        else if (o.type === 'mine') {
          o.phase = 'tuning';
          o.ticks = 0;
        } else if (o.type === 'weigh') {
          // Matched to the sighting's motion, it cuts its engines.
          u.vel = [...an.vel] as Vec3;
          o.phase = 'falling';
          o.ticks = 0;
          o.w = { r0: dist3(u.pos, an.pos), swept: 0, rMin: Infinity, rMax: 0, orbitTicks: 0, samples: [], worst: 0 };
        } else {
          o.phase = 'measuring';
          o.ticks = 0;
          if (o.type === 'probe') {
            o.partsBefore = an.model.parts();
            o.series = [];
            o.energies = [];
          }
        }
      }
      return;
    }
    // Holding place, the Anchor first picks where to hover: there its own mass pulls the sighting the right way.
    if (o.type === 'stabilize' && o.phase === 'holding' && o.place) {
      this.tractor(u, an, o, bodies);
      this.follow(o, an);
      if (o.tow && this.towDone(u, an, o)) return;
    }
    // On station: keep it, as the sighting moves. Pulled harder than its engines can give, it slides off.
    this.fly(u, g, (h, gNow) => steer(u, o.station, h, stationVel, gNow, gNow, c));
    if (dist3(u.pos, o.station) > OFF_STATION) o.pushedTicks = (o.pushedTicks ?? 0) + 1;
    if (o.type === 'mine') return this.mineStep(u, an, o, tick);
    if (o.type === 'stabilize') {
      if (o.phase === 'following') return;
      // Holding its clock costs a steady drain; holding its place costs the thrust spent hovering.
      // A bigger charge (build order step 11h) lasts longer: the holds spend the standard charge's amounts.
      const drain = ((o.time ? dt / ANCHOR.drainSeconds : 0) + (o.place ? ((u.strain ?? 0) * dt) / ANCHOR.placeSeconds : 0)) * this.chargeScale(u);
      u.charge = Math.max(0, (u.charge ?? 0) - drain);
      if (u.charge === 0) {
        u.order = null;
        this.emit('order_cancelled', `${u.name}: charge spent; released ${an.designation}.`, { unitIds: [u.id], anomalyId: an.def.id });
      }
      return;
    }
    if (o.type === 'pair') {
      if (!o.leader) return; // the leader drives the pair
      const partner = this.unit(o.partnerId);
      const po = partner?.order;
      if (!partner || po?.type !== 'pair' || po.partnerId !== u.id) {
        u.order = null;
        this.emit('order_cancelled', `${u.name}: view released (no partner).`, { unitIds: [u.id] });
        return;
      }
      if (o.phase === 'positioning') {
        if (po.phase === 'travel') return;
        o.phase = po.phase = 'calibrating';
        o.ticks = po.ticks = 0;
        o.pushedTicks = po.pushedTicks = 0;
        o.watchFrom = po.watchFrom = this.tick;
      }
      if (o.phase === 'calibrating') {
        o.ticks += tick;
        po.ticks = o.ticks;
        if (o.ticks >= Math.round(CALIBRATE_SECONDS * TICK_HZ)) {
          o.phase = po.phase = 'live';
          o.ticks = po.ticks = 0; // it starts looking
        }
      }
      if (o.phase === 'live') this.surveyStep(u, partner, an, o, po, tick);
      return;
    }
    o.ticks += tick;
    if (o.type === 'probe') {
      const p = an.model.observable();
      o.series.push(round((p[0] - an.model.center[0]) / an.model.scale, 4));
      (o.energies ??= []).push(an.model.energy());
    }
    if (o.ticks >= need) {
      if (o.type === 'scan') this.finishScan(u, an, o);
      else if (o.type === 'probe') this.finishProbe(u, an, o);
    }
  }

  /**
   * An Anchor with a structure in place (step 11's playtest): to its station beside it, then the
   * gravity tractor tows it to its point and holds it there, as with a sighting. The structure drifts
   * under every pull, the Anchor's among them (its own coast); the charge drains with the thrust spent.
   * The structure docked or gone from this galaxy, the order ends.
   */
  private structureHoldStep(u: Unit, o: StabilizeOrder, g: Vec3, there: (p: Vec3) => Vec3, pullHere: () => Vec3, bodies: readonly Body[]): void {
    const c = this.laws.c;
    const s = this.unit(o.anomalyId);
    if (!s || s.dockedIn || !s.placed) {
      u.order = null;
      this.emit('order_cancelled', `${u.name}: ${s ? `${s.name} is no longer in place` : 'the structure it held is gone from this galaxy'}; let go.`, { unitIds: [u.id] });
      return;
    }
    const t = this.structureTowed(s);
    this.follow(o, t);
    if (o.phase === 'travel') {
      const thereStation = there(o.station);
      const settled = this.fly(u, g, (h, gNow) => steer(u, o.station, h, t.vel, gNow, thereStation, c));
      if (!settled && dist3(u.pos, o.station) >= OFF_STATION && this.stalled(u, o.station, pullHere()))
        return this.stall(u, `${u.name}: stopped beside ${s.name}: can't reach its station, something drags it back harder than its engines can push.`);
      if (settled || (dist3(u.pos, o.station) < OFF_STATION && len3(pullHere()) > engines(u))) {
        o.pushedTicks = 0;
        o.phase = o.place ? 'holding' : 'following';
      }
      return;
    }
    if (o.phase === 'holding' && o.place) {
      this.tractor(u, t, o, bodies);
      this.follow(o, t);
      if (o.tow && this.towDone(u, t, o)) return;
    }
    this.fly(u, g, (h, gNow) => steer(u, o.station, h, t.vel, gNow, gNow, c));
    if (dist3(u.pos, o.station) > OFF_STATION) o.pushedTicks = (o.pushedTicks ?? 0) + 1;
    if (o.phase === 'following') return;
    u.charge = Math.max(0, (u.charge ?? 0) - (o.place ? ((u.strain ?? 0) * TICK_DT) / ANCHOR.placeSeconds : 0) * this.chargeScale(u));
    if (u.charge === 0) {
      u.order = null;
      this.emit('order_cancelled', `${u.name}: charge spent; released ${s.name}.`, this.towRefs(u, t));
    }
  }

  /**
   * The gravity tractor (a real NASA idea for moving asteroids): the Anchor can only pull, so to
   * bring a sighting to rest it hovers on the side it should go, nearer to pull harder and farther
   * to pull less. What the sighting should do: lose its speed in about `settle` seconds, and not
   * be carried off by other masses. It swings round the sighting, never through it. A structure in
   * place is held the same way (step 11's playtest).
   *
   * Once there is nothing left to correct, its pull still acts: parked, it would draw the sighting
   * after it. So it circles at `farthest` instead. A pull that keeps turning mostly cancels out,
   * leaving a wobble of about a/ω (a: its pull there; ω: how fast it goes round). Starting round
   * against the sighting's last drift lets the wobble's own drift cancel that. It takes over again
   * only if the sighting speeds up past twice the wobble, so it doesn't flip back every lap.
   */
  private tractor(u: Unit, an: Towed, o: StabilizeOrder, bodies: readonly Body[]): void {
    const G = this.laws.G;
    if (G === 0) return; // nothing to pull with
    const R = an.def.radius;
    // Anchors holding the same sighting share the work: none counts another's pull as one more mass
    // to fight (they would end in a tug of war, close in, at full cost), and each gives its share.
    const crew = this.units.filter((x) => x.order?.type === 'stabilize' && x.order.anomalyId === an.def.id && x.order.phase === 'holding' && x.order.place);
    const crewIds = new Set([u.id, ...crew.map((x) => x.id)]);
    // Other masses pull on it too (and in the rim, the rim). A chaotic flow's mass rises and falls
    // within seconds, so their pull wobbles; the Anchor answers its average, which moves slowly, not every wobble.
    const pulled = add3(accelAt(an.pos, bodies.filter((b) => !crewIds.has(b.id)), this.laws, { exclude: an.def.id, radius: R, layer: an.def.layer }), rimAccel(an.pos, this.rim()));
    const others = (o.outside = o.outside ? ease(o.outside, pulled, ANCHOR.outside) : pulled);
    // Its own pull nudges the sighting, which changes what is wanted, which moves where it hovers:
    // chasing that loop tick by tick only burns charge, so it smooths what it wants over a few seconds.
    // A tow (build order step 10b) wants a velocity toward its target, or round its core, in place of rest.
    const aim = o.tow ? this.towAim(an, o.tow) : null;
    const now = aim
      ? scale3(sub3(add3(scale3(sub3(aim.vel, an.vel), 1 / TOW.lag), aim.brake), sub3(others, aim.core)), 1 / crewIds.size)
      : scale3(sub3(scale3(an.vel, -1 / ANCHOR.settle), others), 1 / crewIds.size);
    const want = (o.want = o.want ? ease(o.want, now, ANCHOR.smooth) : now);
    const need = len3(want);
    const pull = G * UNIT_STATS.anchor.mass;
    const near = R + ANCHOR.closest, far = R + ANCHOR.farthest;
    const cur = Math.max(len3(o.offset), 1e-6);
    const from = scale3(o.offset, 1 / cur);
    // Swing round the sighting, never through it, and in or out, each at most 12 units a second.
    const most = ANCHOR.circleSpeed * TICK_DT;
    const least = pull / (far * far);
    const wobble = least / (ANCHOR.circleSpeed / far);
    // A tow into orbit, once on it, circles out to let go, however little it still corrects.
    const leaving = !!o.tow?.leaving;
    if (o.circling && !leaving && need > (3 * wobble) / ANCHOR.settle) delete o.circling;
    else if (!o.circling && (leaving || need < least)) o.circling = { axis: circleAxis(from, an.vel) };
    if (o.circling) {
      // Nearer on the side the sighting should go, farther across from it: a lap's pulls then
      // leave a little of what is wanted instead of cancelling exactly.
      const lean = dot3(from, scale3(want, 1 / Math.max(need, 1e-12)));
      const d = far * (1 + 0.5 * Math.min(1, need / least) * (1 - lean));
      const turned = rotateAbout(from, o.circling.axis, most / cur);
      o.offset = scale3(turned, cur + Math.min(most, Math.max(-most, d - cur)));
      return;
    }
    const dir = scale3(want, 1 / need);
    let d = Math.min(far, Math.max(near, Math.sqrt(pull / need)));
    const along = Math.min(1, Math.max(-1, dot3(from, dir)));
    const angle = acos(along);
    const turn = Math.min(angle, most / cur);
    const out = Math.min(most, Math.max(-most, d - cur));
    let side = sub3(dir, scale3(from, along));
    if (len3(side) < 1e-6) side = cross3(from, Math.abs(from[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
    side = scale3(side, 1 / len3(side));
    const heading = add3(scale3(from, cos(turn)), scale3(side, sin(turn)));
    o.offset = scale3(heading, Math.max(near, cur + out));
  }

  /**
   * What a tow wants the sighting to do (build order step 10b): head for its target at up to
   * TOW.speed, slowing so the tractor can stop it there (TOW.margin of its strongest pull on this
   * sighting); or, into orbit, close on the round orbit's distance from its core while taking up the
   * round orbit's speed, from the player's weighing of the core. `brake`: the slowing that following
   * that approach takes, given outright while it closes (waiting for the speed to lag behind would
   * brake too late). `core`: the core's own pull, which the orbit uses, so the tractor leaves it alone.
   */
  private towAim(an: Towed, tow: Tow): { vel: Vec3; brake: Vec3; core: Vec3 } {
    const near = an.def.radius + ANCHOR.closest;
    const most = (TOW.margin * this.laws.G * UNIT_STATS.anchor.mass) / (near * near);
    const toward = (gap: number) => Math.min(TOW.speed, Math.sqrt(2 * most * Math.abs(gap)));
    /** Closing on a goal `gap` away along `dir` at `closing`: the slowing the approach asks for (none while it is still speeding up to TOW.speed). */
    const slowing = (dir: Vec3, gap: number, closing: number): Vec3 => {
      const wanted = toward(gap);
      if (!(wanted < TOW.speed) || !(closing > 0) || !(wanted > 0)) return [0, 0, 0];
      return scale3(dir, -most * Math.min(1, closing / wanted));
    };
    const core = tow.orbit ? this.anomaly(tow.orbit) : undefined;
    if (!core || core.faded) {
      const d = sub3(tow.target, an.pos), dist = len3(d);
      if (!(dist > 1e-9)) return { vel: [0, 0, 0], brake: [0, 0, 0], core: [0, 0, 0] };
      const dir = scale3(d, 1 / dist);
      return { vel: scale3(dir, toward(dist)), brake: slowing(dir, dist, dot3(an.vel, dir)), core: [0, 0, 0] };
    }
    const rel = sub3(an.pos, core.pos), r = Math.max(len3(rel), 1e-9);
    const out = scale3(rel, 1 / r);
    const across = norm3(cross3(tow.normal!, out), [0, 0, 1]);
    const speed = Math.sqrt((this.laws.G * tow.mass!) / Math.max(r, tow.radius!));
    const gap = tow.radius! - r;
    const dir = gap >= 0 ? out : scale3(out, -1);
    const vel = add3(core.vel, add3(scale3(dir, toward(gap)), scale3(across, speed)));
    const body: Body = { id: core.def.id, pos: core.pos, vel: core.vel, mass: core.mass, radius: core.def.radius, ...(core.def.layer ? { layer: core.def.layer } : {}) };
    return { vel, brake: slowing(dir, Math.abs(gap), dot3(sub3(an.vel, core.vel), dir)), core: accelAt(an.pos, [body], this.laws, { radius: an.def.radius, layer: an.def.layer }) };
  }

  /**
   * Whether a tow is done (build order step 10b): nearly at its target and slow, it hands over to
   * Place, which brings the sighting to rest there and holds it; on its round orbit for TOW.settle
   * seconds, it circles out and lets go. True when the order ended. Its core gone, the tow ends and it
   * holds the sighting where it is.
   */
  private towDone(u: Unit, an: Towed, o: StabilizeOrder): boolean {
    const tow = o.tow!;
    const core = tow.orbit ? this.anomaly(tow.orbit) : undefined;
    if (tow.orbit && (!core || core.faded)) {
      delete o.tow;
      this.emit('order_cancelled', `${u.name}: what ${an.designation} was to circle is gone; holding it here.`, this.towRefs(u, an));
      return false;
    }
    if (core) {
      const rel = sub3(an.pos, core.pos), v = sub3(an.vel, core.vel);
      const r = len3(rel), speed = Math.sqrt((this.laws.G * tow.mass!) / tow.radius!);
      const radial = dot3(v, rel) / r;
      const along = len3(sub3(v, scale3(rel, radial / r)));
      const off = tow.leaving ? 2 * TOW.within : TOW.within;
      const onOrbit = Math.abs(r - tow.radius!) < off * tow.radius! && Math.abs(radial) < off * speed && Math.abs(along - speed) < off * speed;
      if (!tow.leaving) {
        // On it for a while: it circles out (the tractor), still correcting, to let go far off.
        tow.settled = onOrbit ? tow.settled + 1 : 0;
        if (tow.settled >= TOW.settle * TICK_HZ) {
          tow.leaving = true;
          tow.settled = 0;
        }
        return false;
      }
      if (!(onOrbit && dist3(u.pos, an.pos) >= an.def.radius + TOW.letGo * ANCHOR.farthest)) return false;
      // Let go, and out of the orbit's plane, so the sighting doesn't come round past it.
      u.order = { type: 'move', target: add3(u.pos, scale3(tow.normal!, ANCHOR.farthest)) };
      this.emit('order_completed', `${u.name}: ${an.designation} is in orbit round ${core.designation}; let go, and moving clear of its path.`, this.towRefs(u, an));
      return true;
    }
    // Nearly there and slow: Place takes over, gentler, and stops it within a few units (the tow's
    // brisker hand would only swing it to and fro across the target).
    if (!(dist3(an.pos, tow.target) < Math.max(TOW.arrive, 0.25 * an.def.radius) && len3(an.vel) < TOW.rest)) return false;
    delete o.tow;
    this.emit('order_completed', `${u.name}: brought ${an.designation} there; holding its place.`, this.towRefs(u, an));
    return false;
  }

  /**
   * Why a tow can't put `id` in orbit round `coreId` as far out as `target` (null: it can). The
   * orbit's speed comes from the player's own weighing of the core, so an unweighed one is refused,
   * and so is a place nearer than where the core, at that weight, pulls harder than the tractor's
   * strongest pull on this sighting (step 11e; nearer than where it pulls TOW.orbitShare of it, the order
   * goes ahead with a warning). Nothing here reads a hidden weight. A structure (step 11's playtest)
   * weighs what its kind states, above zero.
   */
  private orbitProblem(an: Towed, coreId: string, target: Vec3): string | null {
    const core = this.anomaly(coreId);
    if (!core || !core.detected || (core.def.layer === 'null' && !this.sector.lab)) return `no resolved anomaly ${coreId}`;
    if (core.faded) return `${core.designation} ${core.left ? 'has left the galaxy' : 'has faded'}`;
    if (coreId === an.def.id) return `${an.designation} can't orbit itself`;
    // A weight below zero holds no orbit: it falls toward what it pushes and chases it off (the step 10 playtest).
    if (!an.unit && (this.anomaly(an.def.id)?.evidence.mass?.value ?? 0) < 0) return `${an.designation} weighs below zero (by your weighing): it can't hold an orbit, it would chase ${core.designation} off`;
    const m = core.evidence.mass;
    if (!m) return `weigh ${core.designation} first: an orbit's speed comes from its weight`;
    if (!(m.value > 0)) return `${core.designation} weighs below zero: nothing orbits a push`;
    const least = this.orbitLeast(an, core, m.value, 1);
    return dist3(target, core.pos) < least ? `too close to ${core.designation}: at the weight you measured it pulls harder there than the Anchor can; aim at least ${Math.ceil(least)} from it` : null;
  }

  /**
   * One tick of weighing. Engines off, it falls free and ranges the sighting: each tick's
   * acceleration toward it (from three ranged positions in a row) gives a mass, G·M = a·r². After
   * the fall, one burn puts it on a circular orbit for the rough mass; one whole orbit gives the
   * mass by Kepler's third law. An orbit too slow to fly, or lost, leaves the fall's rough mass.
   * Under light speed its motion is relativistic too, so a circle needs γ·v²·r = G·M: its burn and
   * Kepler's law both carry the orbit's γ (about 1.008 at a ring flow's station). A weight below zero
   * (build order step 10a, Part 4) pushes it away: the fall goes outward, nothing orbits a push, and
   * the fall's mass, below zero, is the weighing.
   */
  private weighStep(u: Unit, an: AnomalyRuntime, o: Extract<Order, { type: 'weigh' }>, g: Vec3, bodies: readonly Body[]): void {
    const dt = TICK_DT;
    const w = o.w!;
    const G = Math.max(this.laws.G, 1e-12);
    this.fly(u, g, (h, gNow) => {
      u.vel = kickVelocity(u.vel, gNow, h, this.laws.c);
      u.pos = add3(u.pos, scale3(u.vel, h));
    });
    u.strain = 0;
    u.thrustUsed = 0;
    o.ticks++;
    const rel = sub3(u.pos, an.pos);
    const r = len3(rel);
    if (w.prev && w.prev2) {
      const a = scale3(add3(sub3(rel, scale3(w.prev, 2)), w.prev2), 1 / (dt * dt));
      // Signed: a fall toward it is a pull (above zero), away from it a push (below zero).
      w.samples.push((-dot3(a, rel) * r) / G);
    }
    w.prev2 = w.prev;
    w.prev = rel;
    // Other masses pulling here, and the rim, against the sighting's own pull.
    const radius = UNIT_STATS[u.kind].radius;
    const own = len3(accelAt(u.pos, bodies.filter((b) => b.id === an.def.id), this.laws, { radius }));
    const rest = len3(accelAt(u.pos, bodies.filter((b) => b.id !== an.def.id), this.laws, { exclude: u.id, radius }));
    if (rest / Math.max(own, 1e-12) > w.worst) {
      w.worst = rest / Math.max(own, 1e-12);
      // How much of that the player's own ships gave (their pull is the player's to work out anyway).
      w.worstShips = len3(accelAt(u.pos, bodies.filter((b) => b.id !== an.def.id && this.unit(b.id)), this.laws, { exclude: u.id, radius })) / Math.max(own, 1e-12);
    }
    w.walled = Math.max(w.walled ?? 0, len3(rimAccel(u.pos, this.rim())) / Math.max(own, 1e-12));
    if (o.phase === 'falling') {
      // A short fall: until it has moved a twentieth of the way in (or out, pushed), or the fall time is up.
      if (o.ticks < GRAVIMETER.fallSeconds * TICK_HZ && Math.abs(w.r0 - r) < GRAVIMETER.fallShare * w.r0) return;
      // From rest beside it: fallen = ½·a·t², at about the mean of the start and end distances. Fallen
      // outward, it was pushed: a weight below zero, and nothing orbits a push.
      const t = o.ticks * dt;
      const fallen = w.r0 - r || 1e-9;
      const mid = (w.r0 + r) / 2;
      w.coarse = ((2 * fallen) / (t * t)) * mid * mid / G;
      if (w.coarse < 0) {
        // Its weight is the middle of what each tick's fall gave: the whole fall's, taken a tick at a
        // time, comes out several percent over for a fall that speeds up outward.
        const s = [...w.samples].sort((a, b) => a - b);
        return this.weighed(u, an, o, s.length ? s[Math.floor(s.length / 2)] : w.coarse, 0, t, w.r0, 'push');
      }
      const period = 2 * Math.PI * Math.sqrt((r * r * r) / (G * w.coarse));
      if (period > GRAVIMETER.maxOrbitSeconds) return this.weighed(u, an, o, w.coarse, 0, t, w.r0, 'fall');
      // One burn: a circular orbit for the rough mass, across the line to it.
      const radial = scale3(rel, 1 / r);
      let across = cross3(radial, [0, 1, 0]);
      if (len3(across) < 0.2) across = cross3(radial, [1, 0, 0]);
      across = scale3(across, 1 / len3(across));
      u.vel = add3(an.vel, scale3(across, circularSpeed((G * w.coarse) / r, this.laws.c)));
      w.normal = cross3(radial, across);
      o.phase = 'orbiting';
      return;
    }
    // Orbiting: time one whole turn about the sighting.
    w.orbitTicks++;
    w.rMin = Math.min(w.rMin, r);
    w.rMax = Math.max(w.rMax, r);
    const prev = w.prev2!;
    const turn = cross3(prev, rel);
    w.swept += Math.sign(dot3(turn, w.normal!)) * atan2(len3(turn), dot3(prev, rel));
    const t = w.orbitTicks * dt;
    const fell = (o.ticks - w.orbitTicks) * dt;
    if (w.swept >= 2 * Math.PI) {
      const a = (w.rMin + w.rMax) / 2;
      const lorentz = lorentzFactor((2 * Math.PI * a) / t, this.laws.c);
      return this.weighed(u, an, o, (lorentz * 4 * Math.PI * Math.PI * a * a * a) / (G * t * t), 1, fell + t, a, null);
    }
    if (t > GRAVIMETER.maxOrbitSeconds || r < an.def.radius || r > 6 * w.r0)
      this.weighed(u, an, o, w.coarse!, 0, fell + t, w.r0, 'lost');
  }

  /**
   * Sensing the pull at a point (build order step 9b). To its station and to rest; then, engines off,
   * it drifts on its own clock and ranges its own fall each tick, from three positions in a row (as
   * a weighing does). From that it takes away what the known masses give there and then: found
   * sightings at their weighed values, every other ship at its known weight, and the rim without its
   * thin places (their velocity change under light speed, as its own). It never asks what is really
   * there: what is left is whatever nothing known accounts for, a hidden body's push, an unfound
   * sighting's pull, or a thin place in the rim.
   */
  private senseStep(u: Unit, o: SenseOrder, g: Vec3, clock: number, gThere: Vec3, pullHere: () => Vec3): void {
    const dt = TICK_DT;
    if (o.phase === 'travel') {
      const settled = this.fly(u, g, (h, gNow) => steer(u, o.station, h, [0, 0, 0], gNow, gThere, this.laws.c));
      if (!settled && dist3(u.pos, o.station) >= OFF_STATION && this.stalled(u, o.station, pullHere())) {
        return this.stall(u, `${u.name} can't reach the point: something drags it back harder than its engines can push.`);
      }
      // Come to rest there, or reached it where the pull beats its engines: the drift begins either way.
      if (settled || (dist3(u.pos, o.station) < OFF_STATION && len3(pullHere()) > engines(u))) {
        o.phase = 'drifting';
        o.ticks = 0;
        o.s = { p1: [...u.pos] as Vec3, sum: [0, 0, 0], samples: 0, variance: 0, posSum: [0, 0, 0], positions: 0, from: this.tick };
      }
      return;
    }
    const s = o.s!;
    const c = this.laws.c;
    const known = this.knownPull(u);
    this.coast(u, g);
    if (s.p2) {
      // Its fall this tick, from its last three positions; and what the known masses alone would have given.
      const fell = scale3(add3(sub3(u.pos, scale3(s.p1, 2)), s.p2), 1 / (dt * dt));
      const before = scale3(sub3(s.p1, s.p2), 1 / dt);
      const expected = scale3(sub3(kickVelocity(before, known.pull, dt, c), before), 1 / dt);
      s.sum = add3(s.sum, sub3(fell, expected));
      s.variance += known.variance;
      s.samples++;
    }
    s.p2 = s.p1;
    s.p1 = [...u.pos] as Vec3;
    s.posSum = add3(s.posSum, u.pos);
    s.positions++;
    o.ticks += clock;
    if (o.ticks >= GRAVIMETER.sense.seconds * TICK_HZ) this.sensed(u, o);
  }

  /**
   * One tick of a rim sounding (build order step 10b). Out along its way until the rim pulls it back
   * (it feels it: GRAVIMETER.rim.contact), then to rest just inside; then a throw outward at a known
   * speed, engines off, stepped finely in the rim as every ship is. At the true highest point it has
   * climbed by the throw's energy, (γ − 1)c², to where the rim's height is that, and the pull it feels
   * there is the rim's slope. By the rim's law (a smootherstep rise across its width), those two give
   * where the rim begins that way and how deep it is (`rimReading`). Only what the climb measured.
   */
  private rimStep(u: Unit, o: RimOrder, g: Vec3, gThere: Vec3, pullHere: () => Vec3): void {
    const c = this.laws.c;
    const rim = this.rim();
    const law = GRAVIMETER.rim;
    o.ticks++;
    if (!rim) {
      u.order = null;
      return;
    }
    if (o.phase === 'travel') {
      const settled = this.fly(u, g, (h, gNow) => steer(u, o.station, h, [0, 0, 0], gNow, gThere, c));
      if (o.contact === undefined) {
        // It feels the rim pull it back: where that begins, more or less, is where it stops.
        if (dot3(rimAccel(u.pos, rim), o.dir) < -law.contact) {
          o.contact = dot3(u.pos, o.dir);
          o.station = scale3(o.dir, o.contact - law.standoff);
        } else if (o.ticks > law.maxSeconds * TICK_HZ) {
          u.order = null;
          this.emit('order_completed', `${u.name}: found no rim that way.`, { unitIds: [u.id] });
        }
        return;
      }
      if (!settled) {
        if (this.stalled(u, o.station, pullHere())) this.stall(u, `${u.name} can't come back in from the rim: something drags it harder than its engines can push.`);
        return;
      }
      // At rest just inside: the throw, outward at its top speed (never fast enough to leave).
      const speed = Math.min(UNIT_STATS.gravimeter.maxSpeed, law.share * this.rimSettings.escape);
      u.vel = scale3(o.dir, speed);
      o.climb = { speed, peak: len3(u.pos), pull: 0 };
      o.phase = 'measuring';
      return;
    }
    // The throw: engines off; its highest point, and the pull felt there, kept as it climbs.
    const climb = o.climb!;
    this.fly(u, g, (h, gNow) => {
      u.vel = kickVelocity(u.vel, gNow, h, c);
      u.pos = add3(u.pos, scale3(u.vel, h));
      const r = len3(u.pos);
      if (r > climb.peak) {
        climb.peak = r;
        climb.pull = -dot3(gNow, scale3(u.pos, 1 / r));
      }
    });
    u.strain = 0;
    u.thrustUsed = 0;
    // Back in past where it began: the reading, and the order is done.
    if (dot3(u.vel, u.pos) >= 0 || len3(u.pos) > (o.contact ?? 0) - law.standoff / 2) return;
    u.order = null;
    const read = rimReading(climb.speed, climb.peak, climb.pull, rim.width, c);
    const escape = round(read.escape, 2);
    const s: RimSounding = {
      id: `rim-${this.rimSoundings.length + 1}`,
      tick: this.tick,
      unitId: u.id,
      direction: o.dir.map((x) => round(x, 4)) as Vec3,
      begins: round(read.begins, 1),
      at: scale3(o.dir, read.begins).map((x) => round(x, 1)) as Vec3,
      escape,
      sigma: law.sigma,
      thin: read.escape < law.thinShare * this.rimSettings.escape,
      speed: round(climb.speed, 2),
      climbed: round(climb.peak - read.begins, 2),
      galaxy: this.sector.id,
    };
    this.rimSoundings.push(s);
    this.player.outbox.push({ kind: 'rimSounding', rimSounding: s });
    this.log.push({ tick: this.tick, type: 'rimSounding', data: { unit: u.id, escape, begins: s.begins } });
    this.emit('sounding', `${u.name} sounded the rim: it begins ${fmtMass(s.begins)} from the centre that way, where the speed that would just leave is about ${escape.toFixed(1)} ± ${law.sigma} units/s${s.thin ? ': a thin place, shallower than the rim’s usual' : ''}.`, { unitIds: [u.id] });
  }

  /**
   * What the player's own knowledge says pulls at a ship: found sightings at their weighed values (a
   * push for one weighed below zero), every other ship at its known weight, and the rim without its
   * thin places; with the error the weighings carry
   * to here, G·σ/r² each, as a variance. A hidden or unfound body is never in it.
   */
  private knownPull(u: Unit): { pull: Vec3; variance: number } {
    const radius = UNIT_STATS[u.kind].radius;
    const weighed: Body[] = [];
    let variance = 0;
    for (const an of this.anomalies) {
      const m = an.evidence.mass;
      // A Nullspace sighting is never found in the game; the lab shows them all, but no ship can weigh
      // or reach one, so a sounding never counts one as known.
      if (an.faded || !an.detected || !m || an.def.layer === 'null') continue;
      weighed.push({ id: an.def.id, pos: an.pos, vel: an.vel, mass: m.value, radius: an.def.radius });
      const r = Math.max(dist3(u.pos, an.pos), an.def.radius);
      variance += sq((this.laws.G * m.sigma) / (r * r));
    }
    const ships = this.unitBodies().filter((b) => b.id !== u.id);
    // The rim as the galaxy's own law gives it, without the thin places nobody has charted.
    const rim = this.rim();
    const pull = add3(accelAt(u.pos, [...weighed, ...ships], this.laws, { exclude: u.id, radius }), rimAccel(u.pos, rim && { ...rim, lobes: [] }));
    return { pull, variance };
  }

  /** The drift is over: the pull left over, averaged, its error, and what couldn't be taken away. */
  private sensed(u: Unit, o: SenseOrder): void {
    const s = o.s!;
    const n = Math.max(1, s.samples);
    const residual = scale3(s.sum, 1 / n);
    const sigma = Math.sqrt(sq(GRAVIMETER.sense.floor) + s.variance / n);
    const size = len3(residual);
    const unexplained = size >= 2 * sigma;
    const found = this.anomalies.filter((a) => a.detected && !a.faded && a.def.layer !== 'null').sort((a, b) => a.foundOrder - b.foundOrder);
    // Every found sighting with no weighing, near or far: the heaviest pulls about 0.002 units/s² from
    // 3,000 units, several times the floor, so no distance would be safe to leave out.
    const unweighed = found.filter((a) => !a.evidence.mass);
    const sounding: Sounding = {
      id: `snd-${++this.player.soundingCounter}`,
      tick: this.tick,
      unitId: u.id,
      pos: scale3(s.posSum, 1 / Math.max(1, s.positions)).map((x) => round(x, 1)) as Vec3,
      seconds: round((this.tick - s.from) * TICK_DT, 1),
      residual: residual.map((x) => round(x, 6)) as Vec3,
      size: round(size, 6),
      sigma: round(sigma, 6),
      unexplained,
      weighed: found.filter((a) => a.evidence.mass).map((a) => ({ anomalyId: a.def.id, mass: a.evidence.mass!.value })),
      unweighed: unweighed.map((a) => a.def.id),
      galaxy: this.sector.id,
    };
    if (Number.isFinite(this.edge) && len3(sounding.pos) > this.edge) sounding.rim = true;
    this.soundings.push(sounding);
    this.player.outbox.push({ kind: 'sounding', sounding });
    this.log.push({ tick: this.tick, type: 'sounding', data: { unit: u.id, residual: sounding.residual, sigma: sounding.sigma } });
    u.order = null;
    const what = unexplained
      ? `an unexplained pull of ${fmtPull(size)} units/s², ${Math.round(size / sigma)} times its error, drawn as an arrow where it drifted: whatever gives it lies along that line, ahead if it pulls, behind if it pushes.`
      : `the pull: the known masses explain it, to within ${fmtPull(2 * sigma)} units/s².`;
    const left = unweighed.length
      ? ` ${unweighed.map((a) => a.designation).join(', ')} ${unweighed.length > 1 ? "aren't" : "isn't"} weighed, so ${unweighed.length > 1 ? 'their' : 'its'} pull is in this too.`
      : '';
    this.emit('sounding', `${u.name} sensed ${what}${left}`, { unitIds: [u.id] });
    // What the soundings now add up to: a new fix, or one confirmed, or soundings that disagree.
    const before = new Map(this.unseen.map((f) => [f.id, f.tier]));
    // This galaxy's soundings only, its fixes named as its own.
    const prefix = this.sector.idPrefix ?? '';
    this.unseen = findUnseen(this.soundings.filter((x) => (x.galaxy ?? this.sector.id) === this.sector.id), this.laws.G).map((f) => ({ ...f, id: prefix + f.id, galaxy: this.sector.id }));
    for (const f of this.unseen) {
      if (before.get(f.id) === f.tier) continue;
      this.log.push({ tick: this.tick, type: 'unseen', data: { id: f.id, tier: f.tier } });
      const text = nameUnweighed(f.text, f.unweighed.map((id) => this.anomaly(id)?.designation ?? id));
      this.emit('unseen', `Unseen: ${text}`, { unitIds: [u.id] });
    }
    this.checkLogbook();
  }

  /**
   * What a ride's order can foresee of it (step 11's playtest), from the player's weighing: the pair
   * speeding up at the pull the Mothership's weight gives at the gap and slowing at (1 − RIDE.reserve)
   * of it, it would flip where those meet; `peak`, the speed it reaches there, or, `topped`, held to
   * RIDE.topShare of the fastest the gap can be held round the flip (rideNumbers); `thrown`, how fast
   * the half circle at that speed throws it sideways (about 2 × pull × gap ÷ the flip's speed).
   */
  rideOutlook(m: Unit, an: AnomalyRuntime, target: Vec3, weighed: number): { peak: number; thrown: number; topped: boolean } {
    const c = this.laws.c, n = this.rideNumbers(m, an, weighed), push = (this.laws.G * n.M) / (n.gap * n.gap), brake = push * (1 - RIDE.reserve);
    const d1 = (len3(sub3(target, an.pos)) * brake) / (push + brake), e = push * d1;
    let peak = Number.isFinite(c) ? c * Math.sqrt(1 - 1 / sq(1 + e / (c * c))) : Math.sqrt(2 * e);
    const topped = peak > RIDE.topShare * n.top;
    if (topped) peak = RIDE.topShare * n.top;
    return { peak, thrown: (2 * push * n.gap) / n.flip(peak), topped };
  }

  /**
   * A ride's cost, as the order works it out (the step 10 playtest; step 11's playtest): from the
   * partner's place to `target` (in this frame), at the gap and pull the Mothership's weight gives
   * there and the strain the player's weighing says. `seconds`: speeding up to the flip at the pull,
   * the half circle at the speed its engines hold round this partner, and slowing over the rest of the
   * way, at (1 − RIDE.reserve) of the pull or, held below the speed it would reach, as gently as that
   * way allows. `charge`: the share of a full charge holding the gap takes, the steady hold speeding up
   * and round the flip, and slowing the same share less as it eases off (the gap wider, the strain
   * falls with the pull); the half circle at the top speed, where turning the pair round its partner
   * takes flip²/gap more, γ² as hard near light speed (a push across the motion turns it less); and
   * RIDE.slack more for the corrections on the way. A crossing adds its rims (universe.ts).
   * `proper`: the same ride by the pair's own clock, which runs slow at speed (at a steady push,
   * c/a × acosh γ where the world's clock reads c/a × √(γ² − 1)).
   */
  rideEstimate(m: Unit, an: AnomalyRuntime, target: Vec3, weighed: number): { seconds: number; proper: number; charge: number } {
    const c = this.laws.c, n = this.rideNumbers(m, an, weighed), push = (this.laws.G * n.M) / (n.gap * n.gap), brake = push * (1 - RIDE.reserve);
    // Its corrections on the way cost something even with the pulls balanced (RIDE.strainLeast; measured:
    // matched weights spent 8% of a charge on a ride of 8,000).
    const strain = Math.min(1, Math.max(RIDE.strainLeast, Math.abs(n.rel) / n.engines));
    const { peak } = this.rideOutlook(m, an, target, weighed);
    const g = Number.isFinite(c) ? lorentzFactor(peak, c) : 1;
    const kin = Number.isFinite(c) ? c * c * (g - 1) : 0.5 * peak * peak;
    const slow = Math.min(brake, kin / Math.max(len3(sub3(target, an.pos)) - kin / push, 1e-9));
    const flip = n.flip(peak), round = (Math.PI * n.gap) / flip;
    const clock = (a: number) => (Number.isFinite(c) ? (c / a) * Math.sqrt(g * g - 1) : peak / a);
    const own = (a: number) => (Number.isFinite(c) ? (c / a) * log(g + Math.sqrt(g * g - 1)) : peak / a);
    const seconds = clock(push) + clock(slow) + round;
    const proper = own(push) + own(slow) + round;
    const turning = (Math.PI * flip * g * g) / n.engines;
    const held = strain * (clock(push) + round) + strain * Math.max(RIDE.slowStrain, slow / push) * clock(slow);
    return { seconds, proper, charge: (held + turning + RIDE.slack * seconds) / MOTHERSHIP.rideSeconds };
  }

  /** The weighing is done: record what it weighs, how sure, and why not surer. */
  private weighed(u: Unit, an: AnomalyRuntime, o: Extract<Order, { type: 'weigh' }>, mass: number, orbits: number, seconds: number, radius: number, short: 'fall' | 'lost' | 'push' | null): void {
    const w = o.w!;
    const s = [...w.samples].sort((a, b) => a - b);
    const at = (q: number) => s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? mass;
    // On sizes: a weight below zero is as sure as one above it of the same size.
    const size = Math.abs(mass);
    const spread = s.length ? (at(0.9) - at(0.1)) / Math.max(Math.abs(at(0.5)), 1e-12) : 0;
    const sigma = Math.max(0.005 * size, (size * spread) / 2);
    const id = this.nextObservationId();
    const obs: GravimeterObservation = {
      id, tick: this.tick, anomalyId: an.def.id, unitIds: [u.id], quality: 1,
      instrument: 'gravimeter', mass: round(mass, 2), sigma: round(sigma, 2), orbits,
      perturbation: round(Math.max(w.worst, w.walled ?? 0), 4), seconds: round(seconds, 1), radius: round(radius, 1),
    };
    u.order = null;
    const reasons: string[] = [];
    if (short === 'fall') reasons.push(`too light to orbit in under ${GRAVIMETER.maxOrbitSeconds / 60} minutes: weighed by its fall alone, which other masses sway`);
    if (short === 'lost') reasons.push('lost its orbit (another mass pulled it off, or the rough mass was far out): weighed by its fall alone');
    if (short === 'push') reasons.push('it pushes, and nothing orbits a push: weighed by its fall alone, away from it, which other masses sway');
    const ships = w.worstShips ?? 0;
    if (w.worst > GRAVIMETER.clean) reasons.push(`other masses pulled or pushed there too (${Math.round(w.worst * 100)}% of this one's pull${ships >= 0.1 * w.worst ? `, ${ships >= 0.9 * w.worst ? 'nearly all of it' : `${Math.round(ships * 100)}% of it`} from your own ships` : ''}): weigh it farther from them`);
    // So near zero, for how sure it is, that it may weigh either side of it.
    if (Math.abs(mass) < 2 * sigma) reasons.push(`within twice its ± of zero: it may weigh either side of zero`);
    if ((w.walled ?? 0) > GRAVIMETER.clean) reasons.push(`the galaxy's rim pulled on it too (${Math.round(w.walled! * 100)}% of this one's pull): weigh it farther in`);
    const slot = {
      value: obs.mass, sigma: obs.sigma, orbits, observationId: id,
      confidence: round(Math.max(0.3, 1 - Math.min(0.7, Math.max(w.worst, w.walled ?? 0) * 5) - (orbits ? 0 : 0.3)), 3),
      grade: reasons.length ? ('weak' as const) : ('good' as const), reasons,
    };
    if (better(slot, an.evidence.mass)) an.evidence = { ...an.evidence, mass: slot };
    const how = orbits ? `one orbit in ${round(w.orbitTicks * TICK_DT, 0)} s` : short === 'push' ? 'its fall alone: it pushes' : 'its fall alone';
    this.record(obs, an, `Gravimeter → ${an.designation}: mass ≈ ${fmtMass(obs.mass)} ± ${fmtMass(obs.sigma)} (${how}).`);
  }

  /** 0.5..1 from distance to the surface; `onStation` is the distance that already counts as ideal. */
  private quality(u: Unit, an: AnomalyRuntime, onStation = 0): number {
    const surface = Math.max(0, dist3(u.pos, an.pos) - an.def.radius - onStation);
    const range = UNIT_STATS[u.kind].instrumentRange;
    return round(Math.min(1, Math.max(0.5, 1 - (0.5 * surface) / range)), 3);
  }

  /**
   * Work done while pulled off station: quality falls with the share of the time spent off it
   * (by up to half), and the reading says why.
   */
  private pushed(pushedTicks: number | undefined, workTicks: number): { factor: number; reason: string | null } {
    const t = pushedTicks ?? 0;
    if (t === 0) return { factor: 1, reason: null };
    const share = Math.min(1, t / Math.max(1, workTicks));
    return {
      factor: 1 - 0.5 * share,
      reason: `pulled off station by gravity for ${round(t / TICK_HZ, 1)} s — the engines couldn't hold against the pull there, so the reading is weaker`,
    };
  }

  private nextObservationId(): string {
    this.player.obsCounter++;
    return `obs-${this.player.obsCounter}`;
  }

  private finishScan(u: Unit, an: AnomalyRuntime, o: Extract<Order, { type: 'scan' }>): void {
    const push = this.pushed(o.pushedTicks, o.ticks);
    const q = round(this.quality(u, an) * push.factor, 3);
    const id = this.nextObservationId();
    const r = runSpatialAnalyzer(an.model, an.embedding, q, o.seconds, forkRng(this.seed, 'obs/' + id));
    const obs: SpatialObservation = {
      id, tick: this.tick, anomalyId: an.def.id, unitIds: [u.id], quality: q,
      instrument: 'spatial_analyzer', depth: o.depth, fullSensitivity: r.fullSensitivity, atEdge: r.atEdge, rulesOut: r.rulesOut,
      sensorDim: SENSOR_DIM, eigenvalues: r.eigenvalues, threshold: r.threshold, dimension: r.dimension,
    };
    u.order = null;
    // The count is settled when nothing sat at the edge of hearing and that edge is fine enough that
    // any direction worth counting would have shown there: a quick scan can't count a faint
    // direction, but it can rule one out.
    const reasons = scanReasons(r, o.depth);
    if (push.reason) {
      reasons.push(push.reason);
      this.pulledOff.push({ anomalyId: an.def.id, observationId: id, seconds: round((o.pushedTicks ?? 0) / TICK_HZ, 1) });
    }
    const slot = { value: r.dimension, confidence: q, observationId: id, grade: reasons.length ? ('weak' as const) : ('good' as const), reasons };
    if (better(slot, an.evidence.dimension)) an.evidence = { ...an.evidence, dimension: slot };
    const heard = r.atEdge
      ? ' (one more sat at the edge of hearing)'
      : !r.rulesOut
        ? ` (faint directions under ${(r.threshold * 100).toFixed(1)}% can't be heard)`
        : !r.fullSensitivity
          ? ' (nothing fainter stood out)'
          : '';
    this.record(obs, an, `Spatial Analyzer → ${an.designation}: variance in ${r.dimension} of ${SENSOR_DIM} sensor directions${heard}.`);
  }

  /** Record what the pair sees from its current view. Evidence weight follows the view's clarity. Returns the reading's grade. */
  private capture(leader: Unit, follower: Unit, an: AnomalyRuntime, release: boolean): 'good' | 'weak' {
    const o = leader.order as PairOrder;
    // A pair holding its station is ideally placed; what decides the evidence is the view.
    const onStation = hypot(PAIR_STANDOFF, PAIR_HALF_BASELINE) + 10;
    const watchedTicks = this.tick - o.watchFrom;
    const fo = follower.order?.type === 'pair' ? follower.order : null;
    const push = this.pushed(Math.max(o.pushedTicks ?? 0, fo?.pushedTicks ?? 0), watchedTicks);
    const q = round(Math.min(this.quality(leader, an, onStation), this.quality(follower, an, onStation)) * push.factor, 3);
    const id = this.nextObservationId();
    const basis = sightingBasis(an.frame, o.view);
    const shadow = castShadow(an.model, basis);
    const watchedSeconds = round(watchedTicks / TICK_HZ, 1);
    const sr = readShadow(an.model, shadow, q, forkRng(this.seed, 'obs/' + id), watchedTicks);
    const confidence = round(q * (0.3 + 0.7 * sr.clarity), 3);
    const reading = sr.reading;
    // The record keeps the shadow as seen: what the view hid is not in it.
    const seen = seenShadow(shadow, sr.clusters, sr.merged);
    const obs: ProjectionObservation = {
      id, tick: this.tick, anomalyId: an.def.id, unitIds: [leader.id, follower.id], quality: q,
      instrument: 'projection', baseline: round(dist3(leader.pos, follower.pos), 2), view: { ...o.view },
      clarity: sr.clarity, stackedSpots: seen.stacked.length, watchedSeconds, structure: reading,
      kind: seen.kind, points: seen.points, edges: seen.edges,
    };
    if (release) {
      leader.order = null;
      follower.order = null;
    }
    an.basis = basis;
    an.projectionObservationId = id;
    const reasons = captureReasons(reading.kind, seen.stacked.length, sr.clarity, watchedSeconds, sr.closeCall);
    if (push.reason) {
      reasons.push(push.reason);
      this.pulledOff.push({ anomalyId: an.def.id, observationId: id, seconds: round(Math.max(o.pushedTicks ?? 0, fo?.pushedTicks ?? 0) / TICK_HZ, 1) });
    }
    const slot = { reading, confidence, observationId: id, grade: reasons.length ? ('weak' as const) : ('good' as const), reasons };
    if (better(slot, an.evidence.structure)) an.evidence = { ...an.evidence, structure: slot };
    const clarity = `clarity ${Math.round(sr.clarity * 100)}%`;
    const text =
      reading.kind === 'discrete'
        ? `Parallax pair → ${an.designation}: ${reading.vertexCount} distinct points, ${reading.edgeCount} edges seen; ${clarity}` +
          (seen.stacked.length > 0 ? ' — some points overlapped in this view.' : '.')
        : reading.kind === 'cloud'
          ? reading.apart
            ? `Parallax pair → ${an.designation}: a cloud of ${reading.parts} parts standing apart, each ${(reading.partSize ?? 0).toFixed(2)} the size; it fills ${(reading.dimension ?? 0).toFixed(2)} dimensions; ${clarity}.`
            : `Parallax pair → ${an.designation}: a cloud; its parts meet in this view (${reading.parts} seen); ${clarity}.`
          : `Parallax pair → ${an.designation}: a continuous path; ${clarity}; closest self-repeat ${reading.periodicityResidual}.`;
    this.record(obs, an, text);
    return slot.grade;
  }

  private finishProbe(u: Unit, an: AnomalyRuntime, o: Extract<Order, { type: 'probe' }>): void {
    const push = this.pushed(o.pushedTicks, o.ticks);
    const q = round(this.quality(u, an) * push.factor, 3);
    const id = this.nextObservationId();
    const r = measureDynamics(an.model, o.partsBefore ?? an.model.parts(), q, forkRng(this.seed, 'obs/' + id));
    const swing = energySwing(o.energies ?? []);
    const obs: DynamicsObservation = {
      id, tick: this.tick, anomalyId: an.def.id, unitIds: [u.id], quality: q,
      instrument: 'dynamics_probe', lambda: r.lambda, lambdaSigma: r.lambdaSigma, regime: r.regime,
      rigidity: r.rigidity, rigid: r.rigid, divergence: r.divergence, series: o.series, seriesDt: TICK_DT, swing,
    };
    u.order = null;
    const ambiguous = r.regime === 'ambiguous';
    const reasons = probeReasons(r.regime);
    if (push.reason) {
      reasons.push(push.reason);
      this.pulledOff.push({ anomalyId: an.def.id, observationId: id, seconds: round((o.pushedTicks ?? 0) / TICK_HZ, 1) });
    }
    const slot = {
      regime: r.regime, lambda: r.lambda, rigid: r.rigid, rigidity: r.rigidity, swing,
      confidence: ambiguous ? 0.3 : q, observationId: id,
      grade: reasons.length ? ('weak' as const) : ('good' as const),
      reasons,
    };
    if (better(slot, an.evidence.dynamics)) an.evidence = { ...an.evidence, dynamics: slot };
    this.record(obs, an, `Flow Probe → ${an.designation}: λ ≈ ${r.lambda} (${r.regime}); rigidity ${r.rigidity}; ${swing >= 1.05 ? `its motion swings ×${swing}` : 'its motion holds steady'}.`);
  }

  private record(obs: Observation, an: AnomalyRuntime, text: string): void {
    this.observations.push(obs);
    this.log.push({ tick: this.tick, type: 'observation', data: obs });
    this.player.outbox.push({ kind: 'observation', observation: obs });
    this.emit('observation', text, { anomalyId: an.def.id, observationId: obs.id, unitIds: obs.unitIds });
    an.inconsistentReported = false;
    this.evaluate(an);
    this.checkLogbook();
  }

  /**
   * Re-run the rules whenever evidence changes. A provisional verdict can be refined or
   * overturned by better evidence; a confirmed one is final.
   */
  private evaluate(an: AnomalyRuntime): void {
    if (an.discovery?.tier === 'confirmed') return;
    // Readings from before a change a ship saw are kept, but the rules no longer use them.
    const r = classify(freshEvidence(an.evidence));
    if (r.status === 'inconsistent' && !an.inconsistentReported) {
      an.inconsistentReported = true;
      this.emit('evidence_inconsistent', `${an.designation}: the readings contradict each other — ${r.why}. Measure again.`, {
        anomalyId: an.def.id,
      });
    }
    if (r.status !== 'classified') return;
    const prev = an.discovery;
    const tiers = (facets: Facet[]) => facets.map((f) => `${f.key}:${f.tier}`).join('|');
    if (prev && prev.tier === r.tier && prev.ruleId === r.ruleId && prev.name === r.name && prev.title === r.title && tiers(prev.facets) === tiers(r.facets)) return;
    const e = an.evidence;
    const revisedFrom = prev && (prev.ruleId !== r.ruleId || prev.plainName !== r.plainName) ? prev.plainName : undefined;
    const discovery = discoveryOf({ def: an.def, designation: an.designation, n: an.model.n, pos: an.pos, pace: an.pace }, r, e, this.tick, revisedFrom);
    // The first confirmation of its kind in this world: the finder's credit.
    if (discovery.kind) {
      discovery.firstOfKind = !this.player.firstKinds.has(discovery.kind);
      this.player.firstKinds.add(discovery.kind);
    }
    // Research points (build order step 11a): once, when it is first confirmed, from its own facts.
    const earned = this.player.economy && r.tier === 'confirmed' ? researchFor(discovery) : null;
    if (earned) {
      discovery.research = earned;
      this.player.research += earned.points;
    }
    an.discovery = discovery;
    const i = this.discoveries.findIndex((d) => d.id === discovery.id);
    if (i >= 0) this.discoveries[i] = discovery;
    else this.discoveries.push(discovery);
    this.log.push({ tick: this.tick, type: 'classified', data: discovery });
    this.player.outbox.push({ kind: 'discovery', discovery });
    const text =
      r.tier === 'confirmed'
        ? `${an.designation} confirmed: ${r.title}.` + (revisedFrom ? ` The earlier reading — ${revisedFrom} — was wrong.` : '')
        : `${an.designation}, provisionally: ${r.plainName}. Some evidence could still mislead.`;
    this.emit('classified', text, { anomalyId: an.def.id, discoveryId: discovery.id });
    if (earned) this.emit('research', `+${earned.points} research: ${earned.why}.`, { anomalyId: an.def.id, discoveryId: discovery.id });
    if (r.tier === 'confirmed') this.fileConfirmed(an);
  }

  private found(an: AnomalyRuntime, by: Unit | null): void {
    an.detected = true;
    an.foundOrder = this.player.foundCount++;
    an.designation = designationFor(an.foundOrder);
    this.logbook.add(an.def.id);
    this.log.push({ tick: this.tick, type: 'detected', data: { anomaly: an.def.id, by: by?.id ?? null } });
    this.emit('anomaly_detected', by ? `${by.name} resolved a contact: ${an.designation}.` : `Lab: ${an.designation} placed.`, {
      unitIds: by ? [by.id] : [],
      anomalyId: an.def.id,
    });
  }

  private detect(): void {
    for (const an of this.anomalies) {
      if (an.detected || an.faded) continue;
      if (this.sector.revealAll) {
        this.found(an, null);
        continue;
      }
      // A Nullspace sighting (build order step 9) is never found and gives no faint signal: only
      // its push says it is there.
      if (an.def.layer === 'null') continue;
      for (const u of this.units) {
        if (u.dockedIn) continue; // docked, it sees nothing
        const surface = dist3(u.pos, an.pos) - an.def.radius;
        // A kind with no detection range (the listening buoy, build order step 11c, Part 4) resolves
        // nothing, even with a sighting right over it: it only hears.
        if (UNIT_STATS[u.kind].detectRange > 0 && surface <= UNIT_STATS[u.kind].detectRange) {
          this.found(an, u);
          break;
        }
        const faint = UNIT_STATS[u.kind].faintRange;
        if (!an.signalled && faint > 0 && surface <= faint) {
          an.signalled = true;
          this.log.push({ tick: this.tick, type: 'signal', data: { anomaly: an.def.id, by: u.id } });
          const to = sub3(an.pos, u.pos);
          const bearing = Math.round(((atan2(to[0], to[2]) * 180) / Math.PI + 360) % 360);
          this.emit('signal_detected', `${u.name} senses a faint distortion on bearing ${bearing}°. Distance unknown.`, { unitIds: [u.id] });
        }
      }
    }
  }

  // ------------------------------------------------------------------ logbook and field guide

  /** An entry's sightings, in the order they were found. */
  private members(entryId: string): AnomalyRuntime[] {
    const e = this.logbook.entry(entryId);
    return (e?.anomalyIds ?? []).map((id) => (this.anomaly(id) ?? this.player.find(id))!).sort((a, b) => a.foundOrder - b.foundOrder);
  }

  /** Both confirmed as the same object. Confirmed is never wrong, so the player knows this too. */
  private knownSame(a: AnomalyRuntime, b: AnomalyRuntime): boolean {
    return a !== b && a.discovery?.tier === 'confirmed' && b.discovery?.tier === 'confirmed' && !!a.def.identity && a.def.identity === b.def.identity;
  }

  /**
   * Both confirmed as different things: different kinds, or one kind whose revealed rules differ (no
   * reading tells chaos in 5D apart, but a confirmed discovery reveals the rule that made it).
   */
  private knownDifferent(a: AnomalyRuntime, b: AnomalyRuntime): boolean {
    return (
      a !== b &&
      a.discovery?.tier === 'confirmed' &&
      b.discovery?.tier === 'confirmed' &&
      (a.discovery.kind !== b.discovery.kind || a.discovery.reveal?.label !== b.discovery.reveal?.label)
    );
  }

  /** A confirmed sighting can't leave an entry that holds another confirmation of the same object. */
  private keptTogether(an: AnomalyRuntime): string | null {
    const twin = this.members(this.logbook.entryOf(an.def.id)!.id).find((m) => this.knownSame(an, m));
    return twin ? `${an.designation} and ${twin.designation} are both confirmed as ${an.discovery!.title}; they stay together` : null;
  }

  /** A confirmed sighting can't join an entry that holds something confirmed as a different thing. */
  private keptApart(an: AnomalyRuntime, entryId: string): string | null {
    const other = this.members(entryId).find((m) => this.knownDifferent(an, m));
    return other ? `${an.designation} and ${other.designation} are confirmed as different things` : null;
  }

  /**
   * Confirmed sightings file themselves. A second confirmation of the same object joins the
   * first one's entry, bringing the player's own guesses along; a sighting confirmed as something
   * else than an entry-mate leaves. Not a command: replays re-derive it, and the field guide's
   * notes about linking stay about the player's guesses.
   */
  private fileConfirmed(an: AnomalyRuntime): void {
    const from = this.logbook.entryOf(an.def.id)!;
    const twin = this.anomalies.filter((m) => this.knownSame(an, m)).sort((a, b) => a.foundOrder - b.foundOrder)[0];
    if (twin) {
      const into = this.logbook.entryOf(twin.def.id)!;
      if (into === from) return;
      const members = this.members(from.id);
      const stay = members.filter((m) => this.knownDifferent(an, m)).map((m) => m.def.id);
      const moved = members.map((m) => m.def.id).filter((id) => !stay.includes(id));
      this.logbook.merge(from.id, into.id, stay);
      this.log.push({ tick: this.tick, type: 'auto_linked', data: { anomalyIds: moved, entryId: into.id } });
      const along = moved.filter((id) => id !== an.def.id).map((id) => (this.anomaly(id) ?? this.player.find(id))!.designation);
      this.emit(
        'auto_linked',
        `Logbook: ${an.designation} and ${twin.designation} are both confirmed as ${an.discovery!.title} — one entry now` +
          (along.length ? `; ${along.join(' and ')} came along.` : '.'),
        { anomalyId: an.def.id, entryId: into.id },
      );
      return;
    }
    const other = this.members(from.id).find((m) => this.knownDifferent(an, m));
    if (!other) return;
    const entry = this.logbook.unlink(an.def.id);
    this.log.push({ tick: this.tick, type: 'auto_split', data: { anomalyId: an.def.id, entryId: entry.id } });
    // One kind told apart by the rules their discoveries revealed: name the rules.
    const sameTitle = an.discovery!.title === other.discovery!.title;
    const named = (x: AnomalyRuntime) => (sameTitle ? `${x.discovery!.title} (${x.discovery!.reveal?.label})` : x.discovery!.title);
    this.emit(
      'auto_split',
      `Logbook: ${an.designation} is confirmed as ${named(an)}, ${other.designation} as ${named(other)} — not one thing, so ${an.designation} has an entry of its own again.`,
      { anomalyId: an.def.id, entryId: entry.id },
    );
  }

  /** Good readings in one entry that cannot both be true of one thing. */
  entryContradictions(entryId: string): Contradiction[] {
    return contradictions(this.members(entryId).map((m): Member => ({ designation: m.designation, evidence: m.evidence })));
  }

  /** After evidence or links change: report new contradictions, unlock field-guide notes. */
  private checkLogbook(): void {
    const current = new Set<string>();
    for (const e of this.logbook.entries) {
      for (const k of this.entryContradictions(e.id)) {
        const key = k.observationIds.join('|');
        current.add(key);
        if (this.player.reportedContradictions.has(key)) continue;
        this.emit('link_contradicted', `Logbook: readings disagree — ${k.text}. These are not one thing.`, { entryId: e.id, observationId: k.observationIds[1] });
      }
    }
    this.player.reportedContradictions = current;
    const notes = unlockNotes(this.guideContext(), this.tick, (id) => this.fieldNotes.some((n) => n.id === id));
    for (const note of notes) {
      this.fieldNotes.push(note);
      this.log.push({ tick: this.tick, type: 'field_note', data: note.id });
      this.player.outbox.push({ kind: 'fieldNote', note });
      this.emit('field_note', `Field guide: a new note, “${note.title}”.`, { noteId: note.id });
    }
  }

  private guideContext(): GuideContext {
    return {
      observations: this.observations,
      discoveries: this.discoveries,
      links: this.links,
      entryOf: (id) => this.logbook.entryOf(id)?.id ?? '',
      members: (entryId) => this.members(entryId).map((m) => m.def.id),
      designation: (id) => this.anomaly(id)?.designation ?? id,
      contradictions: (entryId) => this.entryContradictions(entryId),
      unlockedAt: (noteId) => this.fieldNotes.find((n) => n.id === noteId)?.tick,
      faded: this.fadedSightings,
      edgeBounces: this.edgeBounces,
      light: this.lightMoments,
      fed: this.fedMoments,
      changes: this.seenChanges,
      pulledOff: this.pulledOff,
      soundings: this.soundings,
      unseen: this.unseen,
    };
  }

  // ------------------------------------------------------------------ io

  private emit(type: GameEventType, text: string, refs: GameEvent['refs']): void {
    this.player.eventCounter++;
    const event: GameEvent = { id: `ev-${this.player.eventCounter}`, tick: this.tick, type, text, refs, galaxy: this.sector.id };
    this.events.push(event);
    this.player.outbox.push({ kind: 'event', event });
  }

  drainOutbox(): ServerMessage[] {
    const out = this.player.outbox;
    this.player.outbox = [];
    return out;
  }

  toSave(): SaveFile {
    return {
      format: 'geometrica-save',
      rulesVersion: RULES_VERSION,
      sectorId: this.sector.id,
      seed: this.seed,
      tick: this.tick,
      commandLog: this.commandLog.map((c) => ({ tick: c.tick, command: c.command })),
    };
  }

  // ------------------------------------------------------------------ the force lab (dev only)
  // These change the world outside the command log, so a world edited this way is never saved or
  // replayed: only the dev server's force lab calls them (sim/labView.ts). The clock runs on.

  /** Lab: a sighting placed by hand, found at once (a lab sector finds everything). */
  labAddSighting(def: AnomalyDef): void {
    const an = this.runtime(def, def.life ?? Infinity, [...(def.vel ?? [0, 0, 0])] as Vec3);
    this.anomalies.push(an);
    if (this.sector.revealAll) this.found(an, null);
  }

  /** Lab: a ship placed by hand, without orders. */
  labAddShip(ship: SectorDef['units'][number]): void {
    this.units.push(this.makeUnit(ship));
  }

  /**
   * Lab: take bodies out of the world. A sighting leaves the logbook too. Any ship working a
   * sighting taken out, or tied to a ship taken out (following it, its pair partner, a Tender's
   * narrow beam on it), is released.
   */
  labRemove(ids: readonly string[]): void {
    const gone = new Set(ids);
    for (const id of gone) {
      const i = this.anomalies.findIndex((a) => a.def.id === id);
      if (i >= 0) {
        this.anomalies.splice(i, 1);
        this.logbook.remove(id);
      }
      const j = this.units.findIndex((u) => u.id === id);
      if (j >= 0) this.units.splice(j, 1);
      this.inWall.delete(id);
    }
    this.labRelease(gone);
  }

  /** Lab: release every ship working with these bodies (on a sighting, following, paired, beaming). */
  private labRelease(ids: ReadonlySet<string>): void {
    for (const u of this.units) {
      const o = u.order;
      if (o && (ids.has(sightingOf(o) ?? '') || (o.type === 'follow' && ids.has(o.targetId)) || (o.type === 'pair' && ids.has(o.partnerId)) || (o.type === 'stabilize' && o.structure && ids.has(o.anomalyId)))) u.order = null;
      if (u.beam?.targetId && ids.has(u.beam.targetId)) u.beam = { mode: u.beam.mode };
    }
  }

  /**
   * Lab: a sighting changed (its size, rates or kind) is no longer what was measured, so what was
   * learned about it goes: its evidence, discovery and records, and its logbook entry (it gets a
   * fresh one of its own and keeps its designation). It is no longer the same object as its repeats,
   * so its hidden identity goes too (it never auto-links with them). Its truth view is asked again,
   * and ships working it are released, so no reading mixes the old object with the new.
   */
  private labForget(an: AnomalyRuntime): void {
    const id = an.def.id;
    an.evidence = {};
    an.discovery = undefined;
    an.inconsistentReported = false;
    an.views = 0;
    an.shadowHistory = [];
    an.surveyBest = undefined;
    an.basis = undefined;
    an.projectionObservationId = undefined;
    if (an.def.identity) {
      const def = { ...an.def };
      delete def.identity;
      an.def = def;
    }
    for (let i = this.observations.length - 1; i >= 0; i--) if (this.observations[i].anomalyId === id) this.observations.splice(i, 1);
    for (let i = this.discoveries.length - 1; i >= 0; i--) if (this.discoveries[i].anomalyId === id) this.discoveries.splice(i, 1);
    if (this.logbook.entryOf(id)) this.logbook.unlink(id);
    this.labTruthViews?.delete(id);
    this.labRelease(new Set([id]));
  }

  /** Lab: put a sighting or a ship somewhere else; how it moves is unchanged. */
  labSetPosition(id: string, pos: Vec3): void {
    const b = this.anomaly(id) ?? this.unit(id);
    if (b) b.pos = [...pos] as Vec3;
  }

  /**
   * Lab: a sighting's clock, `seconds` left (and to begin with, so its clock ring reads full), or
   * null to last. Run out, it fades as in the game: its ships are released, and it stays in the
   * logbook. Ships working on it slow it, as always.
   */
  labSetClock(id: string, seconds: number | null): void {
    const an = this.anomaly(id);
    if (!an || an.faded) return;
    an.life = an.lifeMax = seconds ?? Infinity;
    an.fadingWarned = false;
  }

  /** Lab: set how a sighting or a ship is moving. */
  labSetVelocity(id: string, vel: Vec3): void {
    const b = this.anomaly(id) ?? this.unit(id);
    if (b) b.vel = [...vel] as Vec3;
  }

  /**
   * Lab: move a sighting into Nullspace ('null') or back to Realspace (null). It keeps its place,
   * motion and readings. Any ship at work on it is released: no order reaches Nullspace.
   */
  labSetLayer(id: string, layer: 'null' | null): void {
    const an = this.anomaly(id);
    if (!an) return;
    const def = { ...an.def };
    if (layer) def.layer = layer;
    else delete def.layer;
    an.def = def;
    this.labRelease(new Set([id]));
  }

  /**
   * Lab: make a sighting's weight negative (minus what its motion gives) or positive again, at once.
   * A Gravimeter weighing it and an Anchor holding its place are released, since both work by a pull,
   * and a weighing from before is marked as before the change.
   */
  labSetSign(id: string, negative: boolean): void {
    const an = this.anomaly(id);
    if (!an || !!an.def.negative === negative) return;
    const def = { ...an.def };
    if (negative) def.negative = true;
    else delete def.negative;
    an.def = def;
    this.reweigh(an);
    for (const u of this.units) {
      const o = u.order;
      if ((o?.type === 'weigh' || (o?.type === 'stabilize' && o.place)) && o.anomalyId === id) u.order = null;
    }
    const m = an.evidence.mass;
    if (m) an.evidence = { ...an.evidence, mass: { ...m, changedSince: this.tick } };
  }

  /**
   * Lab: a sighting's hidden size and apparent radius. What it weighs follows: mass scale × size³ ×
   * its long-run motion energy. It is no longer what was measured, so what was learned about it goes.
   */
  labResize(id: string, size: number, radius: number): void {
    const an = this.anomaly(id);
    if (!an) return;
    an.def = { ...an.def, size, radius };
    this.reweigh(an);
    this.labForget(an);
  }

  /**
   * Lab: new rates for a sighting's own motion, carrying on from where it is in its motion. The change
   * is recorded at its step, so a world picked up again replays it exactly (createModel). What it
   * weighs follows its new motion's long-run energy; it is another object now, so what was learned goes.
   */
  labSetMotion(id: string, rates: Record<string, number>): void {
    const an = this.anomaly(id);
    if (!an || an.faded) return;
    const params = { ...an.def.params, ...rates };
    const step = Math.round((an.def.phase ?? 0) * 10) + this.tick - an.born;
    const was = an.def.motion ?? { start: { ...an.def.params }, edits: [] };
    an.def = { ...an.def, params, motion: { start: was.start, edits: [...was.edits, { step, params }] } };
    an.model = withRates(an.model, an.def, params);
    this.reweigh(an);
    this.labForget(an);
  }

  /**
   * Lab: make a sighting a body of a rule family with these numbers, keeping its id and
   * name, its place, velocity and size (what it weighs follows the new kind's motion). Its model,
   * sensor embedding and frame are built afresh for its new dimension (the same seeded draws by id),
   * and its motion is counted from now. It is another object, so what was learned about it goes.
   */
  labChangeKind(id: string, generator: AnomalyDef['generator'], params: Record<string, number>): void {
    const an = this.anomaly(id);
    if (!an || an.faded) return;
    const def: AnomalyDef = { ...an.def, generator, params: { ...params }, phase: 0 };
    delete def.motion;
    delete def.paces;
    an.def = def;
    an.model = createModel(def);
    // Another object: whatever tides did to the old one is gone with it.
    an.pace = 1;
    this.reweigh(an);
    an.embedding = randomOrthonormalColumns(SENSOR_DIM, an.model.n, forkRng(this.seed, 'embed/' + id));
    an.frame = randomOrthonormalColumns(an.model.n, an.model.n, forkRng(this.seed, 'frame/' + id));
    an.orientation = undefined;
    an.born = this.tick;
    this.labForget(an);
  }

  /**
   * Lab: sightings come and go as in the game (the sector's `life`), or no new ones (null). Switched
   * on, it tops up to the starting few, counting only the spawner's own; its source carries on from
   * where it was, so no sighting comes twice. Off, the ones there fade on their own clocks.
   */
  labSetSpawning(life: SectorLife | null): void {
    if (!life) {
      this.sector.life = undefined;
      return;
    }
    if (this.sector.life) return;
    this.sector.life = life;
    this.real.source ??= this.makeSource(this.real, life);
    this.startSpawning(this.real, life);
    // Nullspace's too, if its group is on (build order step 9).
    const nullLife = this.nullLife();
    if (nullLife) this.startSpawning(this.nullSpawner, nullLife);
    // Found at once, even while paused (a lab sector finds everything).
    if (this.sector.revealAll) this.detect();
  }

  /**
   * Lab: the spawner's own settings (null: the game's) and the life they make, and Nullspace's (null
   * while its group is off). Their clock factors apply to every sighting at once. With spawning on,
   * the new lives take over now: fresh sources, counting their sightings from nought, topped up to
   * their starting few, on their own schedules.
   */
  labSetSpawnSettings(settings: SpawnSettings | null, life: SectorLife, nullLife: SectorLife | null = null): void {
    this.labSpawn = settings ? (JSON.parse(JSON.stringify(settings)) as SpawnSettings) : null;
    this.nullSettingsLife = nullLife;
    for (const sp of [this.real, this.nullSpawner]) {
      sp.source = null;
      sp.drawn = 0;
      sp.waiting = null;
    }
    if (!this.sector.life) return;
    this.sector.life = life;
    this.real.source = this.makeSource(this.real, life);
    this.startSpawning(this.real, life);
    const running = this.nullLife();
    if (running) this.startSpawning(this.nullSpawner, running);
    if (this.sector.revealAll) this.detect();
  }

  /** What a sighting weighs, from its long-run motion, its size, the laws and its pace (the heat in it). */
  private reweigh(an: AnomalyRuntime): void {
    an.meanEnergy = meanEnergy(an.def);
    const size = an.def.size ?? an.def.radius;
    an.restMass = this.restWeight(an.def, an.meanEnergy, size);
    an.mass = heatedMass(an.restMass, size, an.meanEnergy, an.pace, this.laws.c);
    an.notedMass = an.mass;
    an.notedPace = an.pace;
  }

  /**
   * Lab: new laws, live; every sighting is weighed again under them. Under a light speed, anything
   * already at or above it (it was set moving while light speed was off, or higher) is slowed to
   * LAB_LIGHT_CAP of it, its direction kept: who was slowed, by name.
   */
  labSetLaws(laws: Laws): string[] {
    this.laws = laws;
    for (const an of this.anomalies) this.reweigh(an);
    const slowed: string[] = [];
    if (!(Number.isFinite(laws.c) && laws.c > 0)) return slowed;
    const slow = (b: { vel: Vec3 }) => {
      const s = len3(b.vel);
      if (!(s >= laws.c)) return false;
      b.vel = scale3(b.vel, (LAB_LIGHT_CAP * laws.c) / s);
      return true;
    };
    for (const an of this.anomalies) if (!an.faded && slow(an)) slowed.push(an.designation || an.def.id);
    for (const u of this.units) if (slow(u)) slowed.push(u.name);
    return slowed;
  }

  /** Lab: move the rim's edge. Bodies already past its new shell stay (they never count as leaving until back inside). */
  labSetEdge(radius: number): void {
    this.edge = radius;
    this.noteStartedOutside();
  }

  /** Lab: the rim's escape speed, thickness and thin places. */
  labSetRim(settings: Partial<RimSettings>): void {
    this.rimSettings = { ...this.rimSettings, ...settings };
    this.noteStartedOutside();
  }

  /** Lab: find everything at once, without running a tick (a world picked up again resumes exactly). */
  labFindAll(): void {
    this.detect();
  }

  /** Lab: take every sighting and ship out of the world. */
  labClear(): void {
    this.labRemove([...this.anomalies.map((a) => a.def.id), ...this.units.map((u) => u.id)]);
  }

  /** Fingerprint of the honest record — identical runs produce identical hashes. */
  logHash(): string {
    return hashString(JSON.stringify(this.log)).toString(16).padStart(8, '0');
  }
}

/** One tick of easing `from` toward `to`, over about `seconds`. */
function ease(from: Vec3, to: Vec3, seconds: number): Vec3 {
  return add3(from, scale3(sub3(to, from), Math.min(1, TICK_DT / seconds)));
}

/** `v` turned by `angle` about the unit axis `k` (Rodrigues). */
function rotateAbout(v: Vec3, k: Vec3, angle: number): Vec3 {
  const c = cos(angle), s = sin(angle);
  return add3(add3(scale3(v, c), scale3(cross3(k, v), s)), scale3(k, dot3(k, v) * (1 - c)));
}

/** The axis an Anchor circles about: it sets off from `from` against the sighting's drift `vel`. */
function circleAxis(from: Vec3, vel: Vec3): Vec3 {
  let way = sub3(scale3(vel, -1), scale3(from, -dot3(vel, from)));
  if (len3(way) < 1e-9) way = cross3(from, Math.abs(from[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
  return norm3(cross3(from, way));
}

/**
 * Which way a Tender's transfer goes with this ship (build order step 11b), by its kind: into the home's
 * store, topping up a charge, or taking a store it carries; null, nothing to transfer.
 */
function transferWay(to: Unit): 'unload' | 'topUp' | 'take' | null {
  const k = KINDS[to.kind];
  return k.home ? 'unload' : k.charge ? 'topUp' : k.carry ? 'take' : null;
}

/** What a station is researching, in words (build order step 11c, Part 3). */
function researchWords(r: NonNullable<Unit['researching']>): string {
  return `${UPGRADES[r.upgrade].label} ${r.level}`;
}

/** What a level reached gives, in words. */
function upgradeWords(id: keyof typeof UPGRADES, value: number): string {
  switch (id) {
    case 'fleet':
      return `the fleet may have ${value} ships and structures`;
    case 'maximum':
      return `the Mothership's hull and hold may weigh ${fmtEnergy(value)}`;
    // Build order step 11h.
    case 'minerStore':
      return `every Miner's store holds ${fmtEnergy(value)}, with engines to move its weight`;
    case 'tenderStore':
      return `every Tender's store holds ${fmtEnergy(value)}, with engines to move its weight`;
    case 'anchorCharge':
      return `every Anchor's charge holds ${fmtEnergy(value)} rhythm, so its holds and tows last longer`;
  }
}

/** What a yard is doing, in words (build order step 11c, Part 2). */
function yardWords(y: NonNullable<Unit['yard']>): string {
  return y.job === 'ship' ? `building ${y.name}` : y.job === 'ballast' ? 'building ballast' : 'clearing ballast';
}

/** A weight as the player reads it: whole units, with tenths below 10. */
function fmtWeight(w: number): string {
  return w >= 10 ? fmtEnergy(w) : String(round(w, 1));
}

/** What a Tender's finished transfer says (build order step 11b). */
function transferDone(t: Unit, to: Unit, moved: Stores, load?: { form: EnergyForm; amount: number }): string {
  const parts = ENERGY_FORMS.filter((f) => moved[f] >= 0.5).map((f) => `${fmtEnergy(moved[f])} ${f}`);
  if (!parts.length) return load ? `${t.name}: nothing to load from ${to.name} (its store has no ${load.form}, or the Tender has no room).` : `${t.name}: nothing to transfer with ${to.name}.`;
  const what = parts.join(' and ');
  if (load) return `${t.name} loaded ${what} from ${to.name}.`;
  const way = transferWay(to);
  if (way === 'take') return `${t.name} took ${what} from ${to.name}.`;
  if (way === 'unload') return `${t.name} unloaded ${what} into ${to.name}.`;
  return `${t.name} topped up ${to.name}'s charge with ${what} (${Math.round((to.charge ?? 0) * 100)}%).`;
}

/** Ships still on their way to dock in `m`, as they say it when it is ordered to ride (step 11). */
function notAboardWords(m: Unit, coming: Unit[]): string {
  return `${names(coming)}: still on ${coming.length > 1 ? 'their' : 'its'} way to dock in ${m.name}, not yet aboard.`;
}

function names(units: Unit[]): string {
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
function rimReading(speed: number, peak: number, pull: number, width: number, c: number): { begins: number; escape: number } {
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
function holdWords(time: boolean, place: boolean): string {
  return time && place ? 'hold the clock and place of' : time ? 'hold the clock of' : place ? 'hold the place of' : 'follow';
}
