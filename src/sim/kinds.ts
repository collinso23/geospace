import type { Command, EnergyForm, InstrumentKind, UnitKind } from '../shared/protocol';

// The kinds of ship and structure (build order step 11c, Part 1; design/GAME_01_FRAMEWORK_PLAN.md): one
// definition each, on the sim's side. The page's side (its Ships page, model, icon and card) is its own
// file in src/client/kinds/. A new kind is its name in `UnitKind`, its entry here, its client file, and
// its own behaviour. This file imports nothing from the rest of the sim but types, so nothing loops.

export interface UnitStats {
  /** How fast it closes on where it is going under its own power, units a second, on top of that place's own speed when it moves (a ship it follows): what pilots won't exceed so they can still stop. Gravity can carry it faster, never to light speed (Laws.c). */
  maxSpeed: number;
  /** Thrust ÷ mass: the most its engines can change its velocity, units/s². Gravity stronger than this, it can't hold. */
  accel: number;
  /** What it weighs. Like any spacecraft its pull is slight, except the Anchor's: that one is built heavy. */
  mass: number;
  /** Surface distance at which an anomaly is resolved. */
  detectRange: number;
  /** Bearing-only sensing of unresolved disturbances (0 = none). */
  faintRange: number;
  /** What it measures (the Anchor measures nothing). */
  instrument: InstrumentKind | null;
  /** Surface distance within which the instrument operates. */
  instrumentRange: number;
  /** Seconds of game time the measurement takes. */
  duration: number;
  /** Hull radius: formations keep this much room round each ship, and the HUD draws it. */
  radius: number;
}

/**
 * The orders every unit takes. A structure takes `undock`, `move` and `stop` only until it is in place,
 * and never `follow` or `dock` (see `takes`).
 */
export const UNIT_ORDERS = ['move', 'stop', 'follow', 'dock', 'undock'] as const;
export type UnitOrder = (typeof UNIT_ORDERS)[number];
/** The orders only some kinds take: each kind lists its own. (The logbook's link and unlink are the player's, not a ship's.) */
export type KindOrder = Exclude<Command['type'], UnitOrder | 'link' | 'unlink'>;

export interface KindDef {
  /** Its name in a fleet, when a scenario or the lab gives none. */
  name: string;
  /** Its ids' start: a ship the yard builds is this, a dash and its number (`wf-2`; build order step 11c, Part 2). */
  tag: string;
  /** The one line under its name on its fleet card. */
  role: string;
  /**
   * A unit moves under its own power and takes orders. A structure is flown one way to its place, and
   * once there its engines are off for good: it drifts under gravity unless something holds it, and
   * takes only its own orders (the charter in CLAUDE.md, point 7).
   */
  category: 'unit' | 'structure';
  stats: UnitStats;
  /** The orders only it takes. */
  orders: readonly KindOrder[];
  /** The others dock in it: the fleet's home (build order step 10b). */
  home?: true;
  /**
   * It has a charge (its card's bar). With an economy (build order step 11a) a full one holds `full` of
   * `form`, drawn from the store; an empty one refills in `seconds`. A tenth of 11a's amounts since step
   * 11f, as every spin and rhythm amount is (sim/economy.ts).
   */
  charge?: { form: EnergyForm; full: number; seconds: number };
  /** It carries a store of energy, at most this much in all (build order step 11b). */
  carry?: number;
  /** The yard can build it (build order step 11c, Part 2), for its weight × c² in heat (`buildCost`). */
  buildable: boolean;
}

/** Every kind, in the Ships page's order: finding, seeing, probing, holding, powering, weighing, mining, home. */
export const KINDS: Record<UnitKind, KindDef> = {
  witness_frame: {
    name: 'Witness Frame',
    tag: 'wf',
    role: 'Spatial Analyzer',
    category: 'unit',
    stats: {
      maxSpeed: 14, accel: 6, mass: 6, detectRange: 400, faintRange: 950,
      instrument: 'spatial_analyzer', instrumentRange: 150, duration: 10, radius: 7,
    },
    orders: ['scan'],
    buildable: true,
  },
  parallax_scout: {
    name: 'Parallax Scout',
    tag: 'ps',
    role: 'Parallax projection',
    category: 'unit',
    stats: {
      maxSpeed: 26, accel: 14, mass: 1.2, detectRange: 160, faintRange: 0,
      instrument: 'projection', instrumentRange: 80, duration: 8, radius: 4,
    },
    orders: ['projectionScan'],
    buildable: true,
  },
  flow_probe: {
    name: 'Flow Probe',
    tag: 'fp',
    role: 'Dynamics probe',
    category: 'unit',
    stats: {
      maxSpeed: 18, accel: 9, mass: 1.5, detectRange: 120, faintRange: 0,
      instrument: 'dynamics_probe', instrumentRange: 30, duration: 20, radius: 4.5,
    },
    orders: ['probe'],
    buildable: true,
  },
  anchor: {
    name: 'Anchor',
    tag: 'anc',
    role: 'Stabilizer',
    category: 'unit',
    stats: {
      // Heavy, and big enough that its pull at its own hull (2.5) stays well under its engines.
      maxSpeed: 16, accel: 7, mass: 250, detectRange: 120, faintRange: 0,
      instrument: null, instrumentRange: 0, duration: 0, radius: 10,
    },
    orders: ['stabilize', 'setAnchor', 'tow'],
    charge: { form: 'rhythm', full: 60, seconds: 240 },
    buildable: true,
  },
  tender: {
    name: 'Tender',
    tag: 'tnd',
    role: 'Power tender',
    category: 'unit',
    // Built for its load (build order step 11f): a full store weighs 30 (energy weighs, E/c²), so its hull
    // weighs as much, with engines to match. Full, it keeps half its push, enough to hold beside a Miner at
    // a heavy flow; at 8 it kept a fifth.
    stats: {
      maxSpeed: 16, accel: 7, mass: 30, detectRange: 120, faintRange: 0,
      instrument: null, instrumentRange: 0, duration: 0, radius: 6,
    },
    orders: ['beam', 'transfer'],
    charge: { form: 'rhythm', full: 30, seconds: 240 },
    carry: 300_000,
    buildable: true,
  },
  gravimeter: {
    name: 'Gravimeter',
    tag: 'gm',
    role: 'Weighing',
    category: 'unit',
    stats: {
      maxSpeed: 20, accel: 10, mass: 1, detectRange: 120, faintRange: 0,
      instrument: 'gravimeter', instrumentRange: 100, duration: 0, radius: 4,
    },
    orders: ['weigh', 'sense', 'soundRim'],
    buildable: true,
  },
  miner: {
    name: 'Miner',
    tag: 'mn',
    role: 'Miner',
    category: 'unit',
    // The miner (build order step 11b): its weight is mostly its resonator, which raises the tide it
    // draws by (sim/mining.ts); slow and short-sighted, it works up close beside a sighting.
    stats: {
      maxSpeed: 10, accel: 5, mass: 40, detectRange: 120, faintRange: 0,
      instrument: null, instrumentRange: 0, duration: 0, radius: 6,
    },
    orders: ['mine'],
    carry: 200_000,
    buildable: true,
  },
  mothership: {
    name: 'Mothership',
    tag: 'ms',
    role: 'Home',
    category: 'unit',
    // The fleet's home (build order step 10b), built heavy (the first invented premise, as the
    // Anchor is): 1,500 (10c Part 0: from the middle of the galaxy a ride with a light partner reaches
    // the rim at about 53 u/s, a margin over its escape speed), so its pull on a ship 50 out (0.6
    // u/s²) stays under every engine. Its weight is its hull's plus every ship docked in it, and its
    // engines give 4 u/s² to the hull alone. Slow, and the largest hull.
    stats: {
      maxSpeed: 12, accel: 4, mass: 1500, detectRange: 150, faintRange: 0,
      instrument: null, instrumentRange: 0, duration: 0, radius: 20,
    },
    orders: ['ride', 'stopRide', 'convert', 'build', 'ballast', 'cancelBuild'],
    home: true,
    charge: { form: 'spin', full: 300, seconds: 240 },
    buildable: false,
  },
  // The first structure (build order step 11c, Part 3): built by the yard, flown out once, then at work
  // where it is, engines off for good. Its engines (5) fly it away from a Mothership at its maximum of
  // 3,800, whose pull at its docking reach is 4.2.
  research_station: {
    name: 'Research Station',
    tag: 'rs',
    role: 'Research',
    category: 'structure',
    stats: {
      maxSpeed: 8, accel: 5, mass: 30, detectRange: 60, faintRange: 0,
      instrument: null, instrumentRange: 0, duration: 0, radius: 8,
    },
    orders: ['research', 'cancelResearch'],
    charge: { form: 'rhythm', full: 400, seconds: 240 },
    buildable: true,
  },
  // The second structure (build order step 11c, Part 4): a cheap picket that hears arrivals by bearing,
  // as the Witness Frame does, and resolves nothing (detection 0). It hears to 1,000 (step 11e, the
  // operator, 2026-12-09): arrivals keep 500 from every ship and structure, so at 475 it heard nothing;
  // a bearing with no distance is only a hint. A radioisotope
  // source keeps it listening, so it has no charge (the operator, 2026-12-07). Its engines (8) fly it
  // away from a Mothership at its 3,800 maximum, whose pull at its docking reach is 6.1.
  listening_buoy: {
    name: 'Listening Buoy',
    tag: 'lb',
    role: 'Listening',
    category: 'structure',
    stats: {
      maxSpeed: 20, accel: 8, mass: 2, detectRange: 0, faintRange: 1000,
      instrument: null, instrumentRange: 0, duration: 0, radius: 3,
    },
    orders: [],
    buildable: true,
  },
};

/** Every kind, in the table's order. */
export const KIND_LIST = Object.keys(KINDS) as UnitKind[];

/** Each kind's name, for the game's sentences: `${KIND_NAME.anchor}` (CLAUDE.md › One source for every game fact). */
export const KIND_NAME = Object.fromEntries(KIND_LIST.map((k) => [k, KINDS[k].name])) as Record<UnitKind, string>;

/** Each kind's stats (`units.ts` passes these on as UNIT_STATS, where most of the sim reads them). */
export const UNIT_STATS = Object.fromEntries(KIND_LIST.map((k) => [k, KINDS[k].stats])) as Record<UnitKind, UnitStats>;

export const isUnitKind = (x: unknown): x is UnitKind => typeof x === 'string' && Object.prototype.hasOwnProperty.call(KINDS, x);

const isUnitOrder = (o: string): o is UnitOrder => (UNIT_ORDERS as readonly string[]).includes(o);

/**
 * Whether a ship of this kind takes this order. A unit takes the orders every unit takes (but the
 * home doesn't dock) and its own. A structure takes `undock`, `move` and `stop` until it is in place,
 * then only its own; it never follows or docks.
 */
/**
 * Whether it senses anything now (step 12): docked, nothing does, and a structure only once placed, so
 * one still flying to its place hears and sees nothing (a buoy kept in flight was a cheap scout). One
 * source for the sim's senses and the client's coverage.
 */
export function senses(u: { kind: UnitKind; dockedIn?: string; placed?: boolean }): boolean {
  return !u.dockedIn && (KINDS[u.kind].category !== 'structure' || !!u.placed);
}

export function takes(u: { kind: UnitKind; placed?: boolean }, order: UnitOrder | KindOrder): boolean {
  const k = KINDS[u.kind];
  if (!isUnitOrder(order)) return k.orders.includes(order);
  if (k.category === 'structure') return !u.placed && (order === 'undock' || order === 'move' || order === 'stop');
  return !(order === 'dock' && k.home);
}

/** The first kind that takes this order of its own (for a refusal's words: "needs a gravimeter"). */
export function takerOf(order: KindOrder): UnitKind | undefined {
  return KIND_LIST.find((k) => KINDS[k].orders.includes(order));
}

/**
 * What its own engines give with everything it can hold aboard, its store and its charge full, units/s²
 * (build order step 11f: energy weighs E/c², and slows whatever holds it). A store researched bigger
 * (step 11h) brings engines to match (thrustMass, below), so full it keeps the push it had. With no light speed, its own.
 */
export function fullEngines(kind: UnitKind, c: number, carry = KINDS[kind].carry ?? 0, chargeFull = KINDS[kind].charge?.full ?? 0): number {
  const s = KINDS[kind].stats;
  const perEnergy = Number.isFinite(c) && c > 0 ? 1 / (c * c) : 0;
  return (s.accel * thrustMass(kind, c, carry)) / (s.mass + (carry + chargeFull) * perEnergy);
}

/**
 * The weight a ship's thrust is sized for (build order step 11h): its hull's, or with a store researched
 * bigger, engines to match: enough that, full, it keeps the push it had full before (empty, it is quicker).
 */
export function thrustMass(kind: UnitKind, c: number, carry: number): number {
  const k = KINDS[kind], s = k.stats, base = k.carry ?? 0;
  if (!(carry > base) || !(Number.isFinite(c) && c > 0)) return s.mass;
  const e = 1 / (c * c);
  return (s.mass * (s.mass + carry * e)) / (s.mass + base * e);
}

/** What the yard asks to build one (step 11's point 20): its weight × c², in heat. With no light speed, nothing. */
export function buildCost(kind: UnitKind, c: number): number {
  return Number.isFinite(c) && c > 0 ? KINDS[kind].stats.mass * c * c : 0;
}
