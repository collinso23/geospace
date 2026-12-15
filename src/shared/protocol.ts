// The only contract between a client (human UI or AI agent) and the authoritative
// simulation. Everything here is player-visible by construction: hidden anomaly specs
// never appear in a ServerMessage until a Discovery reveals them.

import type { LabOp, LabState, LabTruth, Scenario } from './lab';

export type Vec3 = [number, number, number];

export type UnitKind = 'witness_frame' | 'parallax_scout' | 'flow_probe' | 'anchor' | 'tender' | 'gravimeter' | 'mothership' | 'miner' | 'research_station' | 'listening_buoy';

/**
 * The three forms energy comes in (build order step 11a): spin (from shapes and clouds), rhythm (from
 * tori and the loop) and heat (from chaos, and the Mothership's reactor).
 */
export type EnergyForm = 'spin' | 'rhythm' | 'heat';
export const ENERGY_FORMS: readonly EnergyForm[] = ['spin', 'rhythm', 'heat'];
/** Energy in each form: a Mothership's store, in units of energy (at light speed 100, 10,000 weigh one unit). */
export type Stores = Record<EnergyForm, number>;
export type InstrumentKind = 'spatial_analyzer' | 'projection' | 'dynamics_probe' | 'gravimeter';

// ---------------------------------------------------------------- commands (high-level orders)

/** Where a parallax pair looks from, in radians. Different views show different shadows. */
export interface ViewAngles {
  azimuth: number;
  elevation: number;
  roll: number;
}

/**
 * Every order that gives a ship something to do takes `queue` (step 11's playtest; src/shared/queue.ts):
 * true adds it to the end of each named ship's queue, to start once the ship has nothing left to do
 * (the order before it ended, for any reason), checked again then; false or absent, it replaces what the
 * ship does and clears its queue, as before. A ship with nothing to do and nothing queued starts it at
 * once. An order naming two or more ships starts once each has it next and nothing to do. A docked or
 * launching ship's queue waits. A crossing ride isn't queued (its route is worked out when given).
 */
export type Command =
  /** Absent formation: the default, even spacing (src/sim/formation.ts). */
  | { type: 'move'; queue?: boolean; unitIds: string[]; target: Vec3; formation?: FormationId }
  | { type: 'stop'; unitIds: string[] }
  /**
   * Follow another ship: each takes a place beside it (clear of its hull, as a move would place
   * it) and keeps that place as it flies, matching its pace, until given another order.
   */
  | { type: 'follow'; queue?: boolean; unitIds: string[]; targetId: string; formation?: FormationId }
  /** quick (default): short, from standoff. deep: closer and longer — hears faint directions. */
  | { type: 'scan'; queue?: boolean; unitId: string; anomalyId: string; depth?: 'quick' | 'deep' }
  /**
   * A survey: the pair finds a clear view by itself, reading the clarity meter warmer or colder,
   * and captures the first good reading, then lets the scouts go. quick (default): up to 4 views,
   * a path captured as soon as it is clear. deep: up to 10 views, a clear path watched 50 s first.
   * Out of views, it captures the clearest it saw (weak, saying why). It starts from the clearest
   * view an earlier survey of this sighting read, or from where the scouts come in.
   */
  | { type: 'projectionScan'; queue?: boolean; unitIds: [string, string]; anomalyId: string; depth?: 'quick' | 'deep' }
  | { type: 'probe'; queue?: boolean; unitId: string; anomalyId: string }
  /** The Anchor holds a sighting steady (its clock slows a lot) while its charge lasts. */
  /**
   * The Anchor goes beside a sighting. `time` (default on) slows its clock; `place` (default on)
   * brings it to rest as a gravity tractor. Both off: it follows the sighting, free, recharging.
   */
  | { type: 'stabilize'; queue?: boolean; unitId: string; anomalyId: string; time?: boolean; place?: boolean }
  /**
   * The Anchor tows a sighting (build order step 10b): it goes beside it and pulls it by gravity
   * toward `target`, at up to 6 u/s, slowing to bring it to rest there, then holds its place. With
   * `orbit` (a found sighting you have weighed above zero) it brings it instead onto a round orbit
   * about that one, as far out as `target` is, and lets go: the orbit's speed comes from your
   * weighing. Its charge drains with the thrust it spends, as Place's does.
   *
   * Name `structureId` in place of `anomalyId` (step 11's playtest) to tow a structure in place
   * (a Research Station, a buoy) the same way: one adrift is brought back, and held. Its weight is
   * stated, so nothing needs weighing. Exactly one of the two.
   */
  | { type: 'tow'; queue?: boolean; unitId: string; anomalyId?: string; structureId?: string; target: Vec3; orbit?: string }
  /** The Gravimeter weighs a sighting: a short free fall beside it, then one timed orbit. */
  | { type: 'weigh'; queue?: boolean; unitId: string; anomalyId: string }
  /**
   * The Gravimeter senses the pull at a point (build order step 9b): it flies to `target` (where it
   * is if left out), comes to rest, and drifts with its engines off for a short while. Its fall, less
   * what the known masses give there (found sightings at their weighed values, every ship, the edge),
   * is a sounding: what is left, and its error. One sounding can't tell a pull from a push.
   */
  | { type: 'sense'; queue?: boolean; unitId: string; target?: Vec3 }
  /**
   * The Gravimeter sounds the galaxy's rim (build order step 10b): it flies out along `direction`
   * (from the centre; its own bearing out if left out) until it feels the rim, comes to rest just
   * inside, then throws itself outward at a known speed, engines off. How high it climbs, and the pull
   * it feels at the top, give where the rim begins that way and how deep it is there, as an escape
   * speed: a `rimSounding` message.
   */
  | { type: 'soundRim'; queue?: boolean; unitId: string; direction?: Vec3 }
  /**
   * Ships dock in the Mothership (build order step 10b): each flies to it and, alongside, docks.
   * Docked, a ship does nothing (it sees nothing, and every order but undock is refused) and rides as
   * part of the Mothership's weight.
   */
  | { type: 'dock'; queue?: boolean; unitIds: string[]; mothershipId: string }
  /** Docked ships come out beside their Mothership, moving with it. */
  | { type: 'undock'; unitIds: string[] }
  /**
   * The Mothership rides a sighting the player has weighed below zero to `target` (build order steps
   * 10b and 10c): it parks beyond it on that side, its hull 10 out from the sighting's surface, and
   * the two speed up that way together (a weight below zero falls toward a weight above zero, which
   * it pushes away). Its engines hold the gap, spending charge by how far the two weights differ.
   * It flips by itself when the pair must start slowing, and lets go at the target. `galaxy`: the
   * galaxy the target lies in, in its own frame (absent: the Mothership's own; build order step 10c).
   * In another galaxy, the pair crosses: out past this galaxy's rim, over the gap, and in through the
   * other's, which a departure reaches only within 30° of the line to it.
   */
  | { type: 'ride'; queue?: boolean; unitId: string; anomalyId: string; target: Vec3; galaxy?: string }
  /** Stop a ride now: the Mothership flips at once, and the pair slows to rest wherever that takes it. */
  | { type: 'stopRide'; unitId: string }
  /**
   * Convert energy in a Mothership's store from one form to another (build order step 11a), over
   * time and at a loss (the operator, 2026-12-07: no conversion is instant). Its converter takes in
   * at most 100 heat, or 20 spin or rhythm, a second; spin and rhythm swap keeping 90%, either
   * becomes heat whole, heat becomes either keeping 0.5% (step 11f: spin and rhythm come mainly from
   * mining). What is lost is radiated away as waste
   * heat; it stops when the store it fills is full. A new conversion replaces one under way.
   */
  | { type: 'convert'; unitId: string; from: EnergyForm; to: EnergyForm; amount: number }
  /**
   * The miner drains a confirmed sighting's motion by tides (build order step 11b): to its working
   * range beside it (as close as its engines hold against the pull), tuning, then drawing into its
   * store in the sighting's form (spin from shapes and clouds, rhythm from tori and the loop, heat
   * from chaos). The sighting slows and lightens; readings after a noted change are marked.
   */
  | { type: 'mine'; queue?: boolean; unitId: string; anomalyId: string }
  /**
   * The Tender's transfer (build order step 11b): alongside another ship, it takes a miner's store,
   * gives its own to a Mothership, or tops up an Anchor's or a Tender's charge from its rhythm.
   */
  | { type: 'transfer'; queue?: boolean; unitId: string; targetId: string; load?: { form: EnergyForm; amount: number } }
  /**
   * The Mothership's yard (build order step 11c, Part 2): build a ship of this kind, for its weight × c²
   * in heat (10,000 a unit of weight), at the yard's pace; done, it is docked in the Mothership.
   */
  | { type: 'build'; unitId: string; kind: UnitKind }
  /** Ballast (build order step 11c, Part 2): build this much weight into the Mothership's hold from heat (above 0), or clear it back to heat (below 0). */
  | { type: 'ballast'; unitId: string; amount: number }
  /**
   * Stop whatever the Mothership's yard is doing (build order step 11c, Part 2): a ship half built gives its
   * heat back. `job` (step 12): 0 or none, the job at work; 1, 2...: one waiting in its queue, for nothing.
   */
  | { type: 'cancelBuild'; unitId: string; job?: number }
  /**
   * A Research Station in place researches an upgrade's next level (build order step 11c, Part 3): its
   * research points paid now, its rhythm drawn from the station's charge over its time.
   */
  | { type: 'research'; unitId: string; upgrade: string }
  /**
   * A station stops researching: the points come back; the rhythm spent stays spent. `job` (step 12): 0 or
   * none, the research at work; 1, 2...: one waiting in its queue, for nothing (it isn't paid yet).
   */
  | { type: 'cancelResearch'; unitId: string; job?: number }
  /** Switch an Anchor's holds while it is with a sighting. */
  | { type: 'setAnchor'; unitId: string; time: boolean; place: boolean }
  /**
   * The Tender beams power: 'wide' shares it among every ship near the Tender, 'narrow' gives it
   * all to one ship farther off (`targetId`), 'off' stops. A standing setting: the Tender can move
   * while it beams. On 'narrow' it also follows the ship it powers, so that ship never flies out
   * of reach; 'off' or 'wide' ends that follow.
   */
  | { type: 'beam'; unitId: string; mode: 'wide' | 'narrow' | 'off'; targetId?: string }
  /** Logbook: file this sighting under an existing entry — a guess that both are one thing. Instant. */
  | { type: 'link'; anomalyId: string; entryId: string }
  /** Logbook: give a linked sighting an entry of its own again. Instant. */
  | { type: 'unlink'; anomalyId: string };

export type OrderPhase = 'travel' | 'positioning' | 'calibrating' | 'live' | 'measuring' | 'holding' | 'following' | 'falling' | 'orbiting' | 'drifting' | 'riding' | 'flipping' | 'slowing' | 'leaving' | 'tuning' | 'working' | 'clearing' | 'transferring';

/** How a group move places its ships (src/sim/formation.ts). */
export type FormationId = 'even';

/** A queued order as the view shows it (step 11's playtest): enough to say it and draw its leg. */
export interface QueuedView {
  type: Command['type'];
  target?: Vec3;
  anomalyId?: string;
  targetId?: string;
}

export interface OrderView {
  type: Command['type'];
  phase: OrderPhase;
  anomalyId?: string;
  /** The ship it follows, docks in or transfers with; the structure an Anchor tows or holds (step 11's playtest). */
  targetId?: string;
  target?: Vec3;
  /** Where the ship comes to rest under this order (a move's slot, an instrument's station); formations keep clear of it. */
  restAt?: Vec3;
  view?: ViewAngles;
  /** 0..1 progress of the measuring / calibrating phase (0 while travelling). */
  progress: number;
  /** An Anchor's holds: its clock (time) and its motion (place). */
  holds?: { time: boolean; place: boolean };
  /** A tow into orbit (build order step 10b): the sighting it is putting it in orbit round. */
  orbitOf?: string;
  /**
   * A ride (build order step 10b): the pair's speed (units/s), the gap from the Mothership's hull to
   * its partner's surface, how far the pair has come along the way since the ride began, and how
   * far it still is to the target, along the way. Riding, `flipIn`: how much farther it goes
   * before it flips by itself (the flip takes it on at speed, then the pair slows over as far as it
   * sped up), so that it comes to rest at the target.
   */
  ride?: { speed: number; gap: number; from: number; toGo: number; flipIn?: number };
  /** A crossing ride (build order step 10c): the galaxy its target lies in, and the point in that galaxy's frame. */
  goal?: { galaxy: string; target: Vec3 };
  /** A miner at work (build order step 11b): the form it draws, what reaches its store a second, and what it has gathered on this order. */
  mine?: { form: EnergyForm; rate: number; gathered: number };
  /**
   * A surveying pair: the view it is on (`view` of `of`), the clearest clarity it has read
   * (null: none yet), and whether it is watching a clear path before capturing it.
   */
  survey?: { depth: 'quick' | 'deep'; view: number; of: number; clearest: number | null; watching: boolean };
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
  /**
   * Where the galaxy's rim begins, from the centre: the force lab only. The game never sends it
   * (build order step 10a): ships find the rim by going there.
   */
  edge?: number;
  /** Light speed, units a second: nothing with weight reaches it, and clocks run slow deep in a pull or moving fast (absent: none). */
  lightSpeed?: number;
  /**
   * Gravity's strength, the game's G: a weight M pulls at G × M ÷ distance² (build order step 10c,
   * for the path ahead; a law of the game, as light speed is). Absent: 1.
   */
  gravity?: number;
  landmarks: Landmark[];
}

/**
 * A galaxy of the universe (build order step 10c): its id and name, where its centre lies (the
 * first galaxy's at the origin) and its layout. Public, as the landmarks are: each galaxy shows in
 * the other's sky as a smudge, so a crossing can be aimed; what is in it is known only where ships go.
 */
export interface GalaxyInfo {
  id: string;
  name: string;
  at: Vec3;
  layout: SectorLayout;
}

/**
 * The galaxy whose frame a galaxy tag is in: the gap beyond a galaxy (`<galaxy>:gap`) shares its
 * frame (build order step 10c). Untagged (one galaxy): `home`.
 */
export function frameOf(galaxy: string | undefined, home: string): string {
  const tag = galaxy ?? home;
  return tag.endsWith(':gap') ? tag.slice(0, -4) : tag;
}

// ---------------------------------------------------------------- world view

/** A job waiting in a yard's or a Research Station's queue (step 12). */
export type JobView = { type: 'build'; kind: UnitKind } | { type: 'ballast'; amount: number } | { type: 'research'; upgrade: string; label: string; level: number };

export interface UnitView {
  id: string;
  kind: UnitKind;
  name: string;
  /** The galaxy it is in (build order step 10c). */
  galaxy?: string;
  /** Docked in this Mothership (build order step 10b): out of space, doing nothing, part of its weight. */
  dockedIn?: string;
  /** Its queued orders, next first (step 11's playtest): each one's type, and its point, sighting or ship. */
  queue?: QueuedView[];
  /** Launching (step 11's playtest): just out of its Mothership, flying straight out until clear of its pull; its order waits. */
  launching?: true;
  /** A structure in place (build order step 11c, Part 1): its engines are off for good, and it drifts under gravity unless something holds it. */
  placed?: true;
  /** What it measures; the Anchor measures nothing (null). */
  instrument: InstrumentKind | null;
  pos: Vec3;
  vel: Vec3;
  forward: Vec3;
  order: OrderView | null;
  /**
   * Its charge, 0..1, for a kind that has one (`charge` in `KINDS`). With an economy (build order
   * step 11a) the Mothership's refills from its spin while it isn't riding, and the others' only
   * docked, from its store in their own form; without, each refills on its own.
   */
  charge?: number;
  /** A store (build order steps 11a and 11b): a Mothership's, a miner's or a Tender's energy in each form, the player's own. */
  stores?: Stores;
  /** A Mothership's conversion under way (build order step 11a): from, to, how much is still to go in, and how much went in so far. */
  converting?: { from: EnergyForm; to: EnergyForm; left: number; done: number };
  /**
   * A Mothership's yard at work (build order step 11c, Part 2): a ship being built (`kind`, `name`), or
   * ballast built or cleared. Heat `done` and `need`ed in all, seconds `left`; `waiting`: short of heat.
   */
  yard?: { job: 'ship' | 'ballast' | 'clear'; kind?: UnitKind; name?: string; done: number; need: number; left: number; waiting?: true };
  /** Ballast in a Mothership's hold (build order step 11c, Part 2): dead weight, to balance a heavy partner. */
  ballast?: number;
  /**
   * A Research Station at work (build order step 11c, Part 3): the upgrade and the level it is reaching,
   * the rhythm drawn and needed, seconds left; `waiting`: its charge is spent.
   */
  researching?: { upgrade: string; label: string; level: number; done: number; need: number; left: number; waiting?: true };
  /**
   * Jobs waiting in a yard's or a Research Station's queue (step 12), next first: what it will build, the
   * ballast it will add (above 0) or clear (below 0), or the research and the level it will reach.
   */
  jobs?: JobView[];
  /** Its next job waits for research points (step 12). */
  jobWaiting?: true;
  /** How much of its engines' thrust it spent last tick, 0..1: against gravity and to steer. At 1 it can give no more. */
  strain: number;
  /** A ship that carries a store (a Miner, a Tender): the most it holds now; research raises it (build order step 11h). */
  carry?: number;
  /**
   * What its own engines give now, units/s², when what it carries slows them by 1% or more (build order
   * step 11f): energy weighs, so a full store, docked ships or ballast add to what its thrust must move.
   * Absent: its kind's `accel`.
   */
  engines?: number;
  /** Extra acceleration its engines can give from a Tender's beamed power, units/s² (absent: none). */
  boost?: number;
  /** A Tender's beam: its mode, the ships it reaches now, and the share of its output they draw (0..1). */
  beam?: { mode: 'wide' | 'narrow'; targetId?: string; to: string[]; drawing: number };
  /**
   * How fast its clock runs against one far away and at rest, when 1% off or more: slow deep in a
   * heavy pull or moving fast, fast where something pushes it away (a hill rather than a well). Its
   * work takes that much longer, or ends that much sooner. Absent: within 1%.
   */
  clock?: number;
}

export interface ProjectionFeed {
  kind: 'discrete' | 'continuous' | 'cloud';
  /** Flat xyz triples in unit-radius object coordinates (scale by the anomaly radius to draw). */
  points: number[];
  /** Flat index pairs into `points` (discrete only). */
  edges?: number[];
  /** Set when this is the live preview from a pair on station, not a captured shadow. */
  live?: boolean;
  /**
   * Seen points (indices into `points`) that hide more than one of the object's points in this view;
   * for a cloud, the points where its parts meet.
   */
  stacked?: number[];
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
  /** Game seconds this view has been watched, from calibration start; restarts when the view moves. */
  watchedSeconds?: number;
  /**
   * The clarity at this anomaly over the last while (CLARITY_HISTORY), sampled while a pair watched
   * it, oldest first. `view` steps each time the view was moved: warmer or colder.
   */
  history?: { tick: number; clarity: number; view: number }[];
}

/** The clarity history a pair's view carries (LivePair.history): a sample every `every` ticks, the last `ticks` kept. */
export const CLARITY_HISTORY = { every: 5, ticks: 300 } as const;

export type StructureReading =
  | {
      kind: 'discrete';
      vertexCount: number;
      edgeCount: number;
      edgeCV: number;
      /** Every edge seen has one length. */
      regular: boolean;
      /** The distinct edge lengths seen, over the shortest (one entry when every edge is equal). */
      lengths: number[];
      /** Every corner seen has the same number of edges, of the same lengths. */
      sameCorners: boolean;
      /** Every distinct distance between the corners seen, over the shortest edge: the shape's fingerprint. */
      spectrum: number[];
    }
  | { kind: 'continuous'; periodicityResidual: number; nonRepeating: boolean }
  | {
      kind: 'cloud';
      /** Its parts (the biggest copies of the whole) as seen: parts whose shadows meet count as one. */
      parts: number;
      /** Every part stands apart from the others in this view, so none can hide in another. */
      apart: boolean;
      /** Each part's size against the whole's (true lengths, as for corners told apart); only when the parts stand apart. */
      partSize: number | null;
      /** The dimension it fills, log parts / log(1/size): exact, since parts seen apart are apart. Only when they stand apart. */
      dimension: number | null;
    };

export type DynamicsRegime = 'chaotic' | 'neutral' | 'ambiguous';

/**
 * good: the reading cannot be misleading. weak: it might be — `reasons` says why, in plain
 * words, so the player knows what to do differently next time.
 */
export type EvidenceGrade = 'good' | 'weak';

interface Slot {
  confidence: number;
  observationId: string;
  grade: EvidenceGrade;
  reasons: string[];
  /**
   * The tick of a change one of your ships saw after this reading was taken, a change that touched
   * what it measured: it is from before the change, kept but no longer used by the rules, and any
   * fresh reading replaces it. Absent: nothing your ships saw has changed it.
   */
  changedSince?: number;
}

/** The evidence slots a change can touch. */
export type EvidenceSlot = 'dimension' | 'structure' | 'dynamics' | 'mass';

export interface Evidence {
  dimension?: Slot & { value: number };
  structure?: Slot & { reading: StructureReading };
  dynamics?: Slot & {
    regime: DynamicsRegime;
    lambda: number;
    rigid: boolean;
    rigidity: number;
    /** How much the energy of its motion swung while watched (×; 1: it held steady). */
    swing?: number;
  };
  /** What it weighs (the Gravimeter). Evidence to read and compare; the rules don't use it. */
  mass?: Slot & { value: number; sigma: number; orbits: number };
}

/** The measured properties the rules read (`src/sim/classify.ts`), each one a facet you can filter by. */
export type FacetKey =
  | 'dimensions'
  | 'form'
  | 'corners'
  | 'edges'
  | 'edgeLengths'
  | 'sameCorners'
  | 'distances'
  | 'parts'
  | 'partSize'
  | 'fillDimension'
  | 'motion'
  | 'divergence';
export type FacetForm = 'rigid shape' | 'shifting shape' | 'flow' | 'cloud';
export type FacetMotion = 'turns rigidly' | 'closes on itself' | 'never repeats' | 'chaotic' | 'corners shift' | 'too close to call';

/** One measured property, with its own tier: confirmed when every reading it rests on is good. */
export interface Facet {
  key: FacetKey;
  value: number | string | boolean;
  /** The value in plain words. */
  text: string;
  tier: 'provisional' | 'confirmed';
  /** The evidence slots it rests on. */
  from: ('dimension' | 'structure' | 'dynamics')[];
  /** Why it could mislead (empty once confirmed). */
  reasons: string[];
}

export interface AnomalyView {
  id: string;
  designation: string;
  /** The galaxy it is in (build order step 10c). */
  galaxy?: string;
  pos: Vec3;
  /** Units a second: it coasts, curved only by gravity. */
  vel: Vec3;
  radius: number;
  /** provisional: named from evidence that might mislead. classified: confirmed. faded: its clock ran out; gone from space, kept in the logbook. */
  /** `faded`: its clock ran out; `left`: it coasted out of the galaxy (build order step 10a). Either way, gone from space (goneFromSpace). */
  state: 'detected' | 'projected' | 'provisional' | 'classified' | 'faded' | 'left';
  evidence: Evidence;
  /**
   * Its clock, in sectors where sightings come and go: `left` is the share of its life
   * remaining (0..1), `rate` how fast that drains now (1 unwatched, down to 0.25 while
   * watched or held, slower still while it holds companions in orbit; 0 while it runs back up).
   * `held`: an Anchor holds its clock. `fed`: it holds something in a true orbit, so it drains more
   * slowly; `refilling`: it holds enough that its clock runs back up (the refill, rules v43). Never
   * seconds. Absent for sightings that last.
   */
  clock?: { left: number; rate: number; held?: true; fed?: true; refilling?: true };
  /** In the last part of its life. */
  fading?: boolean;
  projection?: ProjectionFeed;
  /** Dev only: `projection` is the force lab's hidden truth (Show hidden truth), not an earned shadow. */
  labTruth?: true;
  /** Dev only, a lab world's hidden truth: it is in Nullspace. Never set in a game world (pillar 5). */
  labLayer?: 'null';
  /** Dev only, a lab world's hidden truth: its weight is negative. Never set in a game world (pillar 5). */
  labNegative?: true;
  pair?: LivePair;
  discoveryId?: string;
  /** The logbook entry this sighting is filed under. */
  entryId: string;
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
  /** Sightings in the order they were found — list position says nothing about what they are. */
  anomalies: AnomalyView[];
  signals: Signal[];
  logbook: LogbookView;
  /** Fixes on something unseen, from the player's own soundings (build order step 9b). */
  unseen: UnseenView[];
  /**
   * The economy (build order step 11a), present when the world has one: research points so far; the
   * most ships and structures the player may have, and the most a Mothership's hull and hold may weigh
   * (build order step 11c, Part 2; research raises both).
   */
  economy?: { research: number; fleetLimit: number; maximum: number; upgrades: UpgradeView[] };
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
  depth: 'quick' | 'deep';
  /** False when noise kept faint directions from being heard. */
  fullSensitivity: boolean;
  /** A direction sat at the edge of hearing: there may be one more than was counted. */
  atEdge: boolean;
  /**
   * Fine enough that any direction worth counting (1% of the strongest or more) would have shown
   * at the edge of hearing: with nothing there, the count is settled even by a quick scan.
   */
  rulesOut: boolean;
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
  /** How many seen points hid more than one of the object's points in this view (the amber dots). */
  stackedSpots: number;
  /** Seconds the pair had been watching from this view when it captured. */
  watchedSeconds: number;
  structure: StructureReading;
  /** The shadow captured at scan time (same encoding as ProjectionFeed). */
  points: number[];
  edges?: number[];
  kind: 'discrete' | 'continuous' | 'cloud';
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
  /**
   * How much the energy of its motion swung through the watch: its 95th over its 5th percentile
   * (1: it held steady). Its weight follows the long-run average, so it holds steady regardless.
   */
  swing?: number;
}

export interface GravimeterObservation extends ObservationBase {
  instrument: 'gravimeter';
  /** What it weighs, ± how far its readings spread. */
  mass: number;
  sigma: number;
  /** Whole orbits timed (0: weighed by its fall alone). */
  orbits: number;
  /** How hard other masses pulled or pushed there, against this one's pull (0..). */
  perturbation: number;
  seconds: number;
  /** The orbit's mean radius (or the fall's start), units. */
  radius: number;
}

export type Observation = SpatialObservation | ProjectionObservation | DynamicsObservation | GravimeterObservation;

/**
 * A rim sounding (build order step 10b): the Gravimeter threw itself outward into the galaxy's rim at
 * a known speed and ranged its climb. Its highest point and the pull it felt there give where the rim
 * begins that way and how deep it is there, read as the speed that would just leave: only what the
 * climb measured, by the rim's law (a smooth rise across its width).
 */
export interface RimSounding {
  id: string;
  tick: number;
  unitId: string;
  /** The way it sounded, out from the centre (a unit vector). */
  direction: Vec3;
  /** Where the rim begins that way: its distance from the centre, and the point. */
  begins: number;
  at: Vec3;
  /** The speed that would just leave that way, units/s, and its error. */
  escape: number;
  sigma: number;
  /** Shallower than the rim's usual depth: a thin place. */
  thin: boolean;
  /** The throw's speed, and how far into the rim it climbed. */
  speed: number;
  climbed: number;
  /** The galaxy whose rim it sounded (build order step 10c). */
  galaxy?: string;
}

/**
 * A sounding (build order step 9b): the Gravimeter drifted with its engines off, ranged its own fall,
 * and took away what the known masses give there. What is left is a pull nothing known accounts
 * for: whatever gives it lies along its line, ahead if it pulls, behind if it pushes. Units/s².
 */
export interface Sounding {
  id: string;
  tick: number;
  unitId: string;
  /** The galaxy it drifted in (build order step 10c). */
  galaxy?: string;
  /** Where it drifted: the middle of its drift. */
  pos: Vec3;
  /** How long it drifted, in game seconds (its own clock may have run slower or faster). */
  seconds: number;
  /** The pull left over: its fall less what the known masses give, averaged over the drift. */
  residual: Vec3;
  /** Its size. */
  size: number;
  /** Its error: the instrument's floor and each weighing's own ± as it carries to here. */
  sigma: number;
  /** At least twice its error: something unaccounted for pulls or pushes here. */
  unexplained: boolean;
  /** Found sightings taken away, at the weights used. */
  weighed: { anomalyId: string; mass: number }[];
  /** Found sightings with no weighing: their pull is in what is left. */
  unweighed: string[];
  /** It drifted inside the galaxy's rim, whose pull (as the galaxy's law gives it, without thin places) was taken away too. */
  rim?: true;
}

/**
 * A fix on something unseen (build order step 9b): the rules' deduction from the player's own
 * soundings alone (sim/unseen.ts), never from the world. `fix`: two soundings' lines cross;
 * `confirmed`: a third agrees; `disagree`: they don't fit one mass. Its id is the player's own, never
 * a hidden one.
 */
export interface UnseenView {
  id: string;
  /** The galaxy it lies in (build order step 10c). */
  galaxy?: string;
  tier: 'fix' | 'confirmed' | 'disagree';
  /** As of the newest sounding in its group. */
  tick: number;
  soundingIds: string[];
  /** Found sightings unweighed in its soundings: their pull is in it too. */
  unweighed: string[];
  /** Where it is, ± (absent when the soundings disagree). */
  pos?: Vec3;
  posError?: number;
  /** About how heavy, ±. */
  weight?: number;
  weightError?: number;
  /** It pushes (a body in Nullspace, or a sighting of negative weight nobody has found) or pulls (a sighting nobody has found). */
  pushes?: boolean;
  text: string;
}

// ---------------------------------------------------------------- discoveries (rules decide)

export interface Discovery {
  id: string;
  anomalyId: string;
  designation: string;
  tick: number;
  /**
   * provisional: the rules fit the evidence, but some evidence might mislead — the name is
   * plain words and can be wrong. confirmed: all evidence is good; the name is real and final.
   */
  tier: 'provisional' | 'confirmed';
  ruleId: string;
  /** Real name once confirmed; the plain description while provisional. */
  name: string;
  /** Plain-words description, always present. */
  plainName: string;
  title: string;
  family: string;
  taxonomy: string;
  facts: Record<string, string | number>;
  /** Why it is still provisional (empty once confirmed). */
  weakReasons: string[];
  /** Only a confirmed discovery reveals the hidden object. */
  reveal?: { generator: string; label: string; dimension: number; params: Record<string, number>; equation: string };
  evidence: { dimension: string; structure: string; dynamics: string };
  /** What was measured, property by property, each with its own tier. */
  facets: Facet[];
  /**
   * Once confirmed: what the instruments can tell apart, as one string. Two confirmations of one
   * kind can't be told apart by any reading; two of different kinds are different things.
   */
  kind?: string;
  /** Once confirmed: the first confirmation of its kind in this world. */
  firstOfKind?: boolean;
  /** Where it was when the verdict was reached. */
  foundAt: Vec3;
  /** Research points this confirmation earned, and why (build order step 11a; only with an economy). */
  research?: { points: number; why: string };
  /** Set when a confirmation overturned an earlier provisional reading. */
  revisedFrom?: string;
  /** The tick of a change one of your ships saw after it was confirmed: it is kept, dated, never cleared ("it has changed since"). */
  changedSince?: number;
  rulesVersion: number;
}

// ---------------------------------------------------------------- logbook (the player's own record)

/** trace: found, nothing measured · partial: some readings · provisional: a verdict that could be wrong · confirmed */
export type EntryState = 'trace' | 'partial' | 'provisional' | 'confirmed';

/** Two good readings that disagree: they cannot both be true of one thing. */
export interface Contradiction {
  slot: 'dimension' | 'structure' | 'dynamics';
  text: string;
  observationIds: [string, string];
}

export interface EntryView {
  id: string;
  /** Sightings the player filed under this entry, in the order they were found. */
  anomalyIds: string[];
  state: EntryState;
  /** The best reading per slot across the entry's sightings. */
  evidence: Evidence;
  /** Plain words from the pooled readings. Never a real name: confirmation needs one sighting's own evidence. */
  pooled?: string;
  /** The facets the pooled readings show, all provisional: a link is a guess, so pooling confirms nothing. */
  facets?: Facet[];
  /** Confirmed discoveries among the entry's sightings. */
  confirmed: string[];
  contradictions: Contradiction[];
}

/** seen = entries, completed = entries with a confirmed sighting. Never how many exist. */
export interface LogbookView {
  seen: number;
  completed: number;
  entries: EntryView[];
}

// ---------------------------------------------------------------- field guide (unlocked by experience)

export type FieldPage = 'dimension' | 'shadow' | 'dynamics' | 'sightings' | 'forces';

export interface FieldNote {
  id: string;
  page: FieldPage;
  depth: number;
  title: string;
  /** Written from the player's own data when it unlocked. */
  text: string;
  /** Observation ids the note is grounded in. */
  cites: string[];
  tick: number;
}

/** How many lines each page has, so a client can draw the guide blacked out. No note text. */
export interface FieldGuideLayout {
  pages: { id: FieldPage; title: string; notes: number }[];
}

/** A sighting no longer in space: its clock ran out, or it left the galaxy. The logbook keeps it either way. */
export function goneFromSpace(a: { state: AnomalyView['state'] }): boolean {
  return a.state === 'faded' || a.state === 'left';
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
  | 'evidence_inconsistent'
  | 'linked'
  | 'unlinked'
  | 'link_contradicted'
  /** Two sightings confirmed as the same object were filed as one entry. */
  | 'auto_linked'
  /** A sighting confirmed as something else than its entry-mate was given an entry of its own. */
  | 'auto_split'
  | 'field_note'
  /** A sighting the player found has little life left. */
  | 'anomaly_fading'
  /** A fading sighting the player found ran back up past the fading line (the refill, rules v43). Says no why. */
  | 'anomaly_no_longer_fading'
  /** A sighting the player found is gone; work on it stopped. */
  | 'anomaly_faded'
  /** A ship saw a sighting change: what it touched is marked "before the change", work in progress starts again. */
  | 'anomaly_changed'
  /** A found sighting left the galaxy (build order step 10a): gone for good; work on it stopped. */
  | 'anomaly_left'
  /** A found sighting turned back sharply from something unseen outside (the galaxy's rim, which the map doesn't show). */
  | 'edge_bounce'
  /**
   * A ship can't go further, or can't hold its place: something drags it harder than its engines can
   * push (the rim, which no engine climbs; a deep well; a push). An order it was on ends.
   */
  | 'cant_hold'
  /** The Gravimeter sensed the pull at a point (build order step 9b). */
  | 'sounding'
  /** Soundings crossed into a fix on something unseen, or a fix was confirmed, or they disagree (build order step 9b). */
  | 'unseen'
  /** The Mothership's ride (build order step 10b): the pair moving off, the flip done, letting go, out of charge. */
  | 'ride'
  /** A confirmation earned research points (build order step 11a): how many, and why. */
  | 'research'
  /** Energy converted in a Mothership's store (build order step 11a). */
  | 'converted'
  /** A miner tuned to a sighting and drawing on it (build order step 11b). */
  | 'mining'
  /** The Mothership's yard (build order step 11c, Part 2): a build or ballast started, done, cancelled, or waiting for heat. */
  | 'yard'
  /** Ships (and a ridden partner) crossed a galaxy's rim (build order step 10c): out into the gap, back, or in to another galaxy. */
  | 'crossing'
  /**
   * An order went ahead that may fall short (build order step 11e: refuse the impossible, warn the
   * uncertain): what may, and why, from the player's own view, in the words its reply's note gave.
   */
  | 'warning';

/**
 * An upgrade the player may research (build order step 11c, Part 3): only those whose requirements are
 * met (pillar 5). `now`: what it gives now; `next`: the next level's cost and what it sets, absent at the
 * last level.
 */
export interface UpgradeView {
  id: string;
  label: string;
  what: string;
  level: number;
  levels: number;
  now: number;
  next?: { points: number; rhythm: number; seconds: number; value: number };
}

export interface GameEvent {
  id: string;
  tick: number;
  type: GameEventType;
  text: string;
  refs: { unitIds?: string[]; anomalyId?: string; observationId?: string; discoveryId?: string; entryId?: string; noteId?: string };
  /** The galaxy it happened in (build order step 10c). */
  galaxy?: string;
}

// ---------------------------------------------------------------- save files (replayable)

/**
 * A link of the fingerprint chain (decision 36; build order step 10c, Part 6): at `tick`, with the
 * first `orders` orders of the command log given, the fingerprint of everything so far: the link
 * before, the orders given since it, and the honest record as it stands. A changed past changes its
 * link and every one after.
 */
export interface ChainLink {
  tick: number;
  orders: number;
  fingerprint: string;
}

/**
 * A save as a file: the seed and every order given, each at its tick; loading replays them exactly.
 * It carries the fingerprint chain, so a replay whose past was changed is refused. (The game's own
 * saves are snapshots, kept by the server: build order step 10c, Part 6.)
 */
export interface SaveFile {
  format: 'geometrica-save';
  rulesVersion: number;
  sectorId: string;
  seed: string;
  /** The player chose the seed (step 11): the world replayed is marked custom too. */
  customSeed?: true;
  tick: number;
  commandLog: { tick: number; command: Command }[];
  chain?: ChainLink[];
  savedAt?: string;
}

/** Where the server keeps a snapshot save (build order step 10c, Part 6): the player's own, and the autosave. */
export type SaveSlot = 'browser' | 'auto';

// ---------------------------------------------------------------- messages

export type ClientMessage =
  /**
   * `resume`: pick up the autosave, if there is one from these rules, else a new world (and why, if
   * there was one): opening the game after a reload or a crash loses nothing (the step 10 playtest).
   */
  | { kind: 'hello'; resume?: boolean }
  | { kind: 'command'; requestId?: number; command: Command }
  | { kind: 'setSpeed'; speed: number }
  | { kind: 'requestSave' }
  | { kind: 'load'; save: SaveFile }
  /** Snapshot saves (build order step 10c, Part 6): the server keeps them; the client names the slot. */
  | { kind: 'saveSlot'; slot: SaveSlot }
  | { kind: 'loadSlot'; slot: SaveSlot }
  | { kind: 'listSlots' }
  /**
   * A new world (step 11): with `seed` (at most 64 characters), that seed's world, marked custom and
   * stated as such; without, a fresh seed the server picks and never sends (pillar 5).
   */
  | { kind: 'newGame'; seed?: string }
  /** Dev only: the force lab. */
  | { kind: 'lab'; op: LabOp };

export type ServerMessage =
  | {
      kind: 'welcome';
      rulesVersion: number;
      protocolVersion: number;
      sectorId: string;
      sectorName: string;
      tickHz: number;
      layout: SectorLayout;
      fieldGuide: FieldGuideLayout;
      /** Every galaxy, the first the one the player starts in (build order step 10c). */
      galaxies?: GalaxyInfo[];
      /** The world's seed, only when the player chose it (step 11): a fresh seed is never sent. */
      customSeed?: string;
    }
  | { kind: 'snapshot'; snapshot: Snapshot }
  | { kind: 'event'; event: GameEvent }
  | { kind: 'observation'; observation: Observation }
  | { kind: 'sounding'; sounding: Sounding }
  /** A rim sounding (build order step 10b). */
  | { kind: 'rimSounding'; rimSounding: RimSounding }
  | { kind: 'discovery'; discovery: Discovery }
  | { kind: 'fieldNote'; note: FieldNote }
  /** `note`: accepted, what the order says beyond its chronicle line's start (a crossing ride: its charge, the rim), and what it may fall short of (step 11e). */
  | { kind: 'commandResult'; requestId?: number; ok: boolean; error?: string; note?: string }
  | { kind: 'save'; save: SaveFile }
  /** A snapshot save made (or not, saying why); an autosave with no order given yet is skipped. */
  | { kind: 'slotSaved'; slot: SaveSlot; ok: boolean; tick?: number; skipped?: boolean; error?: string }
  /** The snapshot saves the server keeps: the tick and time of each. */
  | { kind: 'slots'; slots: Partial<Record<SaveSlot, { tick: number; savedAt: string }>> }
  /** Dev only: the force lab's view of the truth. */
  | { kind: 'labState'; state: LabState }
  /** Dev only: one sighting's hidden truth, for the force lab's Show hidden truth. */
  | { kind: 'labTruth'; anomalyId: string; truth: LabTruth | null }
  /** Dev only: the force-lab world as it stands, as a scenario (for Undo, or to save). */
  | { kind: 'labScenario'; purpose: 'undo' | 'save'; scenario: Scenario }
  /** Dev only: the force lab changed a sighting (its size, rates or kind), so what was learned about it is gone. */
  | { kind: 'labForget'; anomalyId: string }
  | {
      kind: 'resync';
      snapshot: Snapshot;
      observations: Observation[];
      soundings: Sounding[];
      rimSoundings: RimSounding[];
      discoveries: Discovery[];
      events: GameEvent[];
      fieldNotes: FieldNote[];
    };

export const SPEEDS = [0, 0.5, 1, 2, 4] as const;

/** A unit's clock is in its view (UnitView.clock) once it is this far off 1. */
export const CLOCK_SHOWN = 0.01;

/** How often the page asks the server for an autosave, seconds. */
export const AUTOSAVE_SECONDS = 60;
