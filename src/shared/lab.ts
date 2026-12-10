import type { RecipeEntry } from '../sim/recipe';
import type { Command, Discovery, Evidence, Observation, Stores, UnitKind, Vec3, ViewAngles } from './protocol';

// The force lab's messages and files. Dev only: the game never sends these, and the host only
// answers them on the dev server. A lab world shows the hidden truth (masses, pulls), so it is
// a tool for building the game, never part of playing it.

/** Extra speeds a lab world allows beyond the game's (SPEEDS): long orbits and pile-ups are slow to watch. */
export const LAB_SPEEDS = [16, 32] as const;

/** One kind of object the lab's spawner draws: a recipe entry (src/sim/recipe.ts), on or off; `added` in the lab, so it can be taken out. */
export type SpawnEntry = RecipeEntry & { on: boolean; added?: boolean };

/**
 * The force lab's spawn settings (build order step 8b; src/sim/labSpawn.ts): how many sightings, how
 * often, where, for how long and what. The game's values are `gameSpawnSettings()`; the clock factors
 * apply to every sighting in the lab world, spawned or placed.
 */
export interface SpawnSettings {
  startAlive: number;
  minAlive: number;
  maxAlive: number;
  /** Seconds between new sightings, on average, and how much each varies either way (0.25: ±25%). */
  spawnEvery: number;
  gapSpread: number;
  /** Seeds which object comes when, where and for how long (absent: the world's seed). */
  seed?: string;
  /** New sightings appear within this of the centre. */
  radius: number;
  clearOfShips: number;
  separation: number;
  /** The speed a new sighting coasts in at, units a second. */
  arrival: [number, number];
  /** Seconds of its own clock a sighting lasts unwatched, and how much each varies either way. */
  lifetime: number;
  lifeSpread: number;
  /** How much its weight stretches a sighting's life (lifecycle.ts lifeByWeight; build order step 10a). Absent (settings saved before): 0. */
  lifeWeight?: number;
  /** The last share of its life, when it is said to be fading. */
  fading: number;
  /** Each watching ship, and the Anchor's hold, multiply a clock by these; it never runs slower than `floor`. */
  witness: number;
  anchor: number;
  floor: number;
  recipe: SpawnEntry[];
  /** How much each object's size, and each sighting's apparent size, varies either way (0.1: ±10%). */
  sizeSpread: number;
  /** Every entry once first, in a shuffled order. */
  opening: boolean;
  /** The check at spawn (src/sim/spawnCheck.ts): off, each object keeps its first numbers. */
  check: boolean;
  /**
   * Build order step 9, the force lab only: Nullspace's own spawner. It draws the same objects from
   * the same entries, with the lifetimes, arrival speeds and spacing above, but counts, times and
   * places its own, within its own zone (`radius`). Switched on, it tops up to its fewest at once.
   * It runs while spawning is on and the layers act on each other (a push between layers that
   * isn't 0). Absent: off.
   */
  nullspace?: NullspaceSpawn;
  /**
   * Rare negative weight (build order step 10a, Part 4): a share of Realspace's own arrivals weighs
   * below zero, never more than `most` alive at once. Absent (settings saved before): none.
   */
  negative?: NegativeSpawn;
  /**
   * Fed by what it holds (the refill, rules v43; lifecycle.ts FEED): each companion in a true orbit
   * slows a sighting's clock, and enough of them run it back up. Absent (settings saved before): none.
   */
  feed?: FeedSettings;
}

/** Nullspace's spawner (SpawnSettings.nullspace): on or off, fewest and most alive, the gap, and its zone. */
export interface NullspaceSpawn {
  on: boolean;
  minAlive: number;
  maxAlive: number;
  spawnEvery: number;
  radius: number;
}

/**
 * Negative arrivals (SpawnSettings.negative and SectorLife.negative; build order step 10a, Part 4): on
 * or off, the share of Realspace's arrivals that weigh below zero, and the most alive at once. Never
 * in Nullspace.
 */
export interface NegativeSpawn {
  on: boolean;
  share: number;
  most: number;
}

/**
 * What feeds a sighting's clock (SpawnSettings.feed and SectorLife.feed; the refill, rules v43): each
 * companion it holds in a true orbit multiplies how fast its clock drains by `each`; with `refillAt`
 * or more its clock runs back up instead, empty to full in `refillSeconds` of its own time.
 */
export interface FeedSettings {
  each: number;
  refillAt: number;
  refillSeconds: number;
}

/**
 * A spawner's timing in a world picked up again (ticks): when its next sighting is due, and when it
 * last made one (too few alive, the next comes a short gap after that).
 */
export interface SpawnDue {
  next: number;
  last: number;
}

/**
 * A galaxy's rim (build order step 10a; src/sim/physics.ts RIM): the speed that just leaves where
 * it is deepest (units/s), its shell's thickness (units), and whether it has thin places.
 */
export interface RimSettings {
  escape: number;
  width: number;
  thin: boolean;
}

/** Light speed `c: null` means none of its effects (JSON has no Infinity). */
export interface ScenarioLaws {
  G: number;
  massScale: number;
  c: number | null;
  /** The pull between the two layers (physics.ts Laws.cross): −1 (absent) they push, 0 nothing, +1 they pull. */
  cross?: number;
}

/** A hand-placed world: lab/scenarios/*.json. Also run as an automated test (tests/scenarios.test.ts). */
export interface Scenario {
  name: string;
  note?: string;
  seed?: string;
  laws: ScenarioLaws;
  /** Where the spawner and Scatter place sightings: within this of the centre (default 1400). */
  radius?: number;
  /** Where the galaxy's rim begins, from the centre (default 2.5 × `radius`). */
  edge?: number;
  /** The rim's escape speed, thickness and thin places (absent: the game's). */
  rim?: Partial<RimSettings>;
  /** Lab only: false turns tides off, to check the stepping alone (in the game tides always act). */
  tides?: false;
  /**
   * How sightings are found. Absent: every one from the start, wherever the ships are (a lab
   * convenience). 'game': as in the game: by a ship within its range, after a faint signal, and a
   * Nullspace sighting never. The Bodies panel still lists every body; the views draw only found ones.
   */
  finding?: 'game';
  /** A world picked up again (Undo, Save as): the tick its clock starts at. Absent: 0, and the lab runs one tick to place everything. */
  tick?: number;
  /** Sightings come and go, as in the game (the sector's own spawner, counting only its own sightings). */
  spawning?: boolean;
  /** A world picked up again: how many the spawner had made, so it carries on from there. */
  spawnedSoFar?: number;
  /** The lab's own spawn settings (absent: the game's). */
  spawn?: SpawnSettings;
  /** A world picked up again: how many its current spawner had made, since its settings last changed (absent: spawnedSoFar). */
  spawnDrawn?: number;
  /** The same two counts for Nullspace's spawner (SpawnSettings.nullspace). */
  nullSpawnedSoFar?: number;
  nullSpawnDrawn?: number;
  /**
   * A world picked up again: each spawner's timing, so it carries on exactly (no fresh top-up, the
   * same next arrival). Absent (an older file): worked out afresh, a full gap from the start, topped
   * up to the starting few.
   */
  spawnDue?: SpawnDue;
  nullSpawnDue?: SpawnDue;
  anomalies: {
    id: string;
    generator: string;
    params: Record<string, number>;
    radius: number;
    size?: number;
    pos: Vec3;
    vel?: Vec3;
    phase?: number;
    /** The lab changed its motion's rates: those it began with and each change, at its step (0.1 s each). */
    motion?: { start: Record<string, number>; edits: { step: number; params: Record<string, number> }[] };
    /** Seconds of its own clock (absent: it lasts). */
    life?: number;
    /** What its clock began with, if it has run since (a world picked up again). */
    lifeMax?: number;
    /** The spawner made it (it counts toward the 3 to 6 alive). */
    spawned?: boolean;
    /** Tides changed how fast its own motion runs: from each step of its motion on, its pace (AnomalyDef.paces). */
    paces?: { step: number; pace: number }[];
    /** 'null': it is in Nullspace, the hidden layer whose sightings push ours (AnomalyDef.layer). Absent: Realspace. */
    layer?: 'null';
    /** It weighs minus what its motion gives (AnomalyDef.negative). */
    negative?: true;
  }[];
  /** Ships; a Mothership's `stores` is its store (build order step 11a). */
  /** `placed`: a structure set down in place (build order step 11c, Part 1), engines off from the start. */
  units: { id: string; kind: UnitKind; name?: string; pos: Vec3; vel?: Vec3; stores?: Stores; placed?: boolean; ballast?: number }[];
  /** The economy on (build order step 11a): charges are drawn from a Mothership's store. */
  economy?: true;
  /** Research points so far (build order step 11a). */
  research?: number;
  /**
   * A second galaxy (lab only, 2026-12-04): a copy of this one (its laws, size and rim, so it needs
   * a finite `edge`), with bodies of its own, `UNIVERSE.gap` beyond this one's rim toward `toward`
   * (default +x). Ships and a riding pair cross to it as in the game; its id is `lab-<name>-2`, for a
   * ride's `galaxy`. Both galaxies always run; the lab's own tools act on the first.
   */
  second?: { toward?: Vec3; anomalies?: Scenario['anomalies']; units?: Scenario['units'] };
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
  /**
   * On the first tick, a sighting's clock runs at √(1 − 2GM/(rc²)) next to the one mass `around`.
   * Beside one in the other layer it runs at √(1 − cross·2GM/(rc²)): fast, at the default push.
   */
  | { type: 'clockRate'; anomaly: string; around: string; within: number }
  /** `body`'s orbit turns about `around`'s spin at 2GJ/(c²a³) (Lense–Thirring), within a share. */
  | { type: 'nodePrecession'; body: string; around: string; within: number }
  /** `body`'s heading ends at least this many degrees from where it began (a slingshot). */
  | { type: 'turns'; body: string; atLeast: number }
  /** Two bodies (ships or anomalies) end no farther apart than this. */
  | { type: 'near'; a: string; b: string; within: number }
  /** A body ends no farther than this from where it began. */
  | { type: 'stays'; body: string; within: number }
  /** A sighting ends moving slower than this, units a second. */
  | { type: 'slows'; anomaly: string; below: number }
  /** From `after` seconds to the end, a sighting never moves faster than this, units a second. */
  | { type: 'staysSlow'; anomaly: string; after: number; below: number }
  /** An Anchor is still holding at the end: its charge lasted the run. */
  | { type: 'holds'; unit: string }
  /** On every tick, `body` is never more than `within` sideways from the vertical line through where it began. */
  | { type: 'staysOnLine'; body: string; within: number }
  /** Through the run `body` stays under `share` of light speed, and at its fastest reaches at least `reaches` of it, if given. */
  | { type: 'under'; body: string; share: number; reaches?: number }
  /** A sighting's own motion ends running at least `atLeast` times as fast as it began (tides heated it), and, if given, it weighs less than `weighsUnder` times what it did. */
  | { type: 'heated'; anomaly: string; atLeast: number; weighsUnder?: number }
  /** Some tick after `after` seconds brings `body` back within `within` of where it began. */
  | { type: 'returns'; body: string; after: number; within: number }
  /** `body` leaves the galaxy (coasts out past the rim faster than its escape speed there), by `by` seconds if given. */
  | { type: 'leaves'; body: string; by?: number }
  /** Through the run, `body`'s orbit about `around` keeps its plane: its angular momentum stays within `within` degrees of `normal` (either way round). */
  | { type: 'orbitPlane'; body: string; around: string; normal: Vec3; within: number }
  /**
   * Through the run, the sightings' total momentum and energy (motion, pulls, heat and the edge:
   * src/sim/totals.ts) never drift by more than `within` of how much there is to keep. For a world
   * without ships (they fly by thrust). `energyOnly`: a bounce off the edge keeps the energy but not
   * the momentum, which the wall takes.
   */
  | { type: 'conserved'; within: number; energyOnly?: true }
  /** On every tick, two bodies are within a share `within` of their starting distance apart. */
  | { type: 'gap'; a: string; b: string; within: number }
  /** A body ends in this galaxy (a scenario with `second`): the first, the second, or the gap beyond the first. */
  | { type: 'endsIn'; body: string; galaxy: 'first' | 'second' | 'gap' }
  /** A body ends within `within` of `at`, in the frame of the galaxy it ends in. */
  | { type: 'endsNear'; body: string; at: Vec3; within: number };

/** Which sightings a lab world's snapshots carry (build order step 9): Realspace's, as the game shows it; Nullspace's; or both. */
export type LayerView = 'real' | 'null' | 'both';

export type LabOp =
  | { type: 'load'; scenario: Scenario }
  | { type: 'laws'; laws: Partial<ScenarioLaws> }
  | { type: 'step'; ticks?: number }
  /** Ask for the truth: optionally spheres of pull round bodies (GravitySpheres), and free-fall paths ahead. */
  | { type: 'state'; field?: GravitySpheres; paths?: number }
  /** Ask for one sighting's hidden truth (answered with `labTruth`); while truth shadows are on, it also shows its hologram. */
  | { type: 'truth'; anomalyId: string }
  /** Show each sighting whose truth is known as a live hologram from its clearest view (marked as lab truth), or stop. */
  | { type: 'truthShadows'; on: boolean }
  /** Change the running world (the clock runs on). */
  | { type: 'edit'; edit: LabEdit }
  /** Which sightings the snapshots carry (LayerView). It only draws: the world is untouched. */
  | { type: 'layerView'; show: LayerView }
  /** Ask for the world as it stands, as a scenario (answered with `labScenario`): for Undo, or to save. */
  | { type: 'scenario'; purpose: 'undo' | 'save' };

/**
 * The gravity view: a sphere of `n` arrows spread evenly round each body named, at `scale` × its
 * radius (at least 30 units). Each arrow is the pull at that point of everything but the body
 * itself; `own` adds its own pull; `tides` takes away what the rest pull at its centre, leaving
 * the stretch and squeeze across it.
 */
export interface GravitySpheres {
  around: string[];
  scale: number;
  n: number;
  own: boolean;
  tides: boolean;
}

/** A force-lab edit to the running world (dev only). */
export type LabEdit =
  /** Bodies placed by hand (sightings are found at once). */
  | { kind: 'add'; sightings?: Scenario['anomalies']; ships?: Scenario['units'] }
  /** Take bodies out; ships working with them are released. */
  | { kind: 'remove'; ids: string[] }
  | { kind: 'velocity'; id: string; vel: Vec3 }
  /**
   * A sighting on a circular orbit about what it orbits (src/sim/labOrbit.ts), setting off flat or
   * upright: worked out from the world as it stands when the edit applies, so it is exact while the
   * world runs (the panel's numbers are a moment old, and the body it circles moves on).
   */
  | { kind: 'orbit'; id: string; plane: 'flat' | 'upright' }
  /** Put a sighting or a ship somewhere else (how it moves is unchanged). */
  | { kind: 'position'; id: string; pos: Vec3 }
  /** A sighting's clock: seconds left, or null to last. */
  | { kind: 'clock'; id: string; seconds: number | null }
  /** A sighting's hidden size and apparent radius (what it weighs follows). */
  | { kind: 'resize'; id: string; size: number; radius: number }
  /** New values for a body's rate numbers (src/sim/ruleFamilies.ts, rate: true): it keeps its place in its motion. */
  | { kind: 'motion'; id: string; rates: Record<string, number> }
  /**
   * Make a sighting a body of a rule family with these numbers (src/sim/ruleFamilies.ts), keeping its
   * place, velocity, name and size: it is another object, so what was learned about it is cleared.
   */
  | { kind: 'rule'; id: string; generator: string; params: Record<string, number> }
  /** Take every sighting and ship out. */
  | { kind: 'clear' }
  /** Sightings come and go (by the world's spawn settings), or no new ones. */
  | { kind: 'spawning'; on: boolean }
  /** The lab's own spawn settings, or null for the game's: with spawning on, they take over at once. */
  | { kind: 'spawnSettings'; settings: SpawnSettings | null }
  /** Set a Mothership's store (build order step 11a), turning the economy on for this world. */
  | { kind: 'stores'; unitId: string; stores: Stores }
  /** Set the research points so far (build order step 11a). */
  | { kind: 'research'; points: number }
  /** Move the rim's edge, from the centre (bodies already past its shell stay there). */
  | { kind: 'edge'; radius: number }
  /** The rim's escape speed, thickness, or thin places on or off (build order step 10a). */
  | { kind: 'rim'; escape?: number; width?: number; thin?: boolean }
  /** Move a sighting into Nullspace ('null') or back to Realspace (null). Ships at work on it are released. */
  | { kind: 'layer'; id: string; layer: 'null' | null }
  /** Make a sighting's weight negative (minus what its motion gives) or positive again. */
  | { kind: 'sign'; id: string; negative: boolean }
  /**
   * The pair maker (build order step 9): a partner for a sighting, a copy of it as Save as writes it
   * (its numbers, size, rates, heat and clock) with its weight's sign turned, so the two weights
   * match exactly. It is placed `offset` from it, in its layer, moving as it moves.
   */
  | { kind: 'partner'; id: string; newId: string; offset: Vec3 }
  /** Swap two sightings' places, each keeping how it moves (Flip pair: a runaway pair's drive turns round). */
  | { kind: 'swap'; a: string; b: string };

/**
 * The force lab's hidden truth about one sighting (dev only): what perfect instruments would record
 * now, graded by the game's own bars, and what the rules make of it. Never a discovery: the lab shows
 * it marked as hidden truth.
 */
export interface LabTruth {
  anomalyId: string;
  /** What it is, and its equation (as a confirmed discovery reveals them). */
  label: string;
  equation: string;
  generator: string;
  params: Record<string, number>;
  /** Its true dimension. */
  dimension: number;
  /** What it weighs now. */
  mass: number;
  /** The perfect readings: a deep scan, the clearest shadow watched a full watch, a full probe. */
  observations: Observation[];
  /** The clearest view found (the hologram's). */
  view: ViewAngles;
  evidence: Evidence;
  /** What the rules make of the perfect evidence (null if they can't classify it). */
  discovery: Discovery | null;
  /** Why even perfect readings fall short, if they do. */
  shortfall: string[];
}

export interface LabBody {
  id: string;
  /** 'anomaly', or the ship's kind. */
  kind: string;
  label: string;
  generator?: string;
  /** A sighting's numbers and hidden size (what the lab's Weight and Save work from). */
  params?: Record<string, number>;
  size?: number;
  mass: number;
  radius: number;
  pos: Vec3;
  vel: Vec3;
  /** Gravity where it is (and past the edge, its wall's push), units/s². */
  pull: Vec3;
  /** A sighting's steps last tick: 1 in open space, up to 256 in a close pass (ships always take whole ticks). */
  steps?: number;
  strain?: number;
  /** How fast its clock runs (1 without light-speed effects). */
  clockRate: number;
  /** Angular momentum of a spinning shape (the Spin preview). */
  spin?: Vec3;
  /** A sighting's clock: seconds left, and what it began with (absent: it lasts). */
  life?: number;
  lifeMax?: number;
  /** A sighting in Nullspace (build order step 9); absent, Realspace (ships always are). */
  layer?: 'null';
  /** A sighting whose weight is negative. */
  negative?: true;
  /**
   * The refill (rules v43): companions it holds in a true orbit, and what its clock's drain is
   * multiplied by for them (0 while they run it back up). Absent: none.
   */
  companions?: number;
  feed?: number;
}

/**
 * Momentum and energy (src/sim/totals.ts), and how far each has drifted since the lab last counted
 * from (a load, an edit, a change of laws, or a sighting arriving or going).
 */
export interface LabTotal {
  momentum: Vec3;
  energy: number;
  /** How much there is to keep: each part's size, added up (a drift is judged against these). */
  momentumScale: number;
  energyScale: number;
  /** The size of the momentum's change, and the energy's change, since the lab last counted from. */
  drift: { momentum: number; energy: number };
}

export interface LabState {
  tick: number;
  laws: ScenarioLaws;
  /** Sightings come and go (the spawner is on). */
  spawning: boolean;
  /** The lab's own spawn settings (null: the game's). */
  spawn: SpawnSettings | null;
  /** Where the rim begins, from the centre. */
  edge: number;
  /** The rim's escape speed, thickness and thin places. */
  rim: RimSettings;
  /** Which sightings the snapshots carry (the layer view). */
  layerView: LayerView;
  /**
   * The sightings' momentum and energy (their motion, the pulls between them, the heat in their own
   * motion, their height on the rim, and what sightings that left carried off): Realspace's, Nullspace's, and together (with the pulls between the
   * layers). Ships are left out: they fly by thrust, which keeps neither.
   */
  totals: Record<'real' | 'null' | 'all', LabTotal>;
  bodies: LabBody[];
  /** The gravity view: per sphere, its points and the pull at each (xyz triples), and its strongest arrow (units/s²). */
  field?: { spheres: { id: string; center: Vec3; radius: number; strongest: number; points: number[]; vectors: number[] }[] };
  /** Where each body would fall with no thrust: xyz triples, one a second. */
  paths?: { id: string; points: number[] }[];
}
