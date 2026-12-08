import type { EnergyForm, InstrumentKind, OrderPhase, Stores, UnitKind, Vec3, ViewAngles } from '../shared/protocol';
import type { SurveyState } from './instruments/survey';
import { add3, dot3, len3, norm3, scale3, sub3 } from './math/vec';
import { kickVelocity, properVelocity } from './physics';

export interface UnitStats {
  /** Its top speed under its own power, units a second: what pilots won't exceed so they can still stop. Gravity can carry it faster, never to light speed (Laws.c). */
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

export const UNIT_STATS: Record<UnitKind, UnitStats> = {
  witness_frame: {
    maxSpeed: 14, accel: 6, mass: 6, detectRange: 400, faintRange: 950,
    instrument: 'spatial_analyzer', instrumentRange: 150, duration: 10, radius: 7,
  },
  parallax_scout: {
    maxSpeed: 26, accel: 14, mass: 1.2, detectRange: 160, faintRange: 0,
    instrument: 'projection', instrumentRange: 80, duration: 8, radius: 4,
  },
  flow_probe: {
    maxSpeed: 18, accel: 9, mass: 1.5, detectRange: 120, faintRange: 0,
    instrument: 'dynamics_probe', instrumentRange: 30, duration: 20, radius: 4.5,
  },
  anchor: {
    // Heavy, and big enough that its pull at its own hull (2.5) stays well under its engines.
    maxSpeed: 16, accel: 7, mass: 250, detectRange: 120, faintRange: 0,
    instrument: null, instrumentRange: 0, duration: 0, radius: 10,
  },
  tender: {
    maxSpeed: 16, accel: 7, mass: 8, detectRange: 120, faintRange: 0,
    instrument: null, instrumentRange: 0, duration: 0, radius: 6,
  },
  gravimeter: {
    maxSpeed: 20, accel: 10, mass: 1, detectRange: 120, faintRange: 0,
    instrument: 'gravimeter', instrumentRange: 100, duration: 0, radius: 4,
  },
  mothership: {
    // The fleet's home (build order step 10b), built heavy (the first invented premise, as the
    // Anchor is): 1,500 (10c Part 0: from the middle of the galaxy a ride with a light partner reaches
    // the rim at about 53 u/s, a margin over its escape speed), so its pull on a ship 50 out (0.6
    // u/s²) stays under every engine. Its weight is its hull's plus every ship docked in it, and its
    // engines give 4 u/s² to the hull alone. Slow, and the largest hull.
    maxSpeed: 12, accel: 4, mass: 1500, detectRange: 150, faintRange: 0,
    instrument: null, instrumentRange: 0, duration: 0, radius: 20,
  },
  // The miner (build order step 11b): its weight is mostly its resonator, which raises the tide it
  // draws by (sim/mining.ts); slow and short-sighted, it works up close beside a sighting.
  miner: {
    maxSpeed: 10, accel: 5, mass: 40, detectRange: 120, faintRange: 0,
    instrument: null, instrumentRange: 0, duration: 0, radius: 6,
  },
};

/** The ride's phases in which the Mothership holds its partner: the pair is one, and crosses as one (build order step 10c). */
export const RIDING: ReadonlySet<OrderPhase> = new Set<OrderPhase>(['riding', 'flipping', 'slowing']);

/** Docking (build order step 10b): alongside, within `reach` of the Mothership's hull and slower than `speed` against it, a ship docks. */
export const DOCK = { reach: 4, speed: 3 } as const;

/**
 * The Mothership's charge (build order step 10b): a full one gives `rideSeconds` of full thrust
 * holding a ride's gap; it refills in `rechargeSeconds` while not riding, and it won't start a ride
 * with less than `minCharge`.
 */
export const MOTHERSHIP = { rideSeconds: 300, rechargeSeconds: 240, minCharge: 0.1 } as const;

/**
 * The ride (build order step 10b). The Mothership's hull rides `standoff` beyond its partner's
 * surface. It holds that place, closing any error over `lag` seconds at up to `close` u/s against
 * it, and the ride begins once it is within `arrive` of it and slower than `match` against it.
 * More than `lost` of the gap off its place for `lostSeconds` while not closing on it, the pair has parted. The flip goes
 * round at `flipSpeed`. Done, it backs away to `clear` from its partner. It won't start a ride whose
 * gap would take more than `most` of its engines to hold (by the player's weighing). Riding and
 * slowing, its place's bearing from the sighting steers the pair (the pull points that way), turning
 * at most `turn` radians a second: riding, it leans off the line by what would bring the pair back
 * onto it (`steer`: how briskly, per second; `lean`: the most of its pull turned across the way);
 * slowing, it brakes against the pair's motion and leans toward the line too (the flip's half
 * circle throws the pair to the side it goes round), the lean fading out below `ease` times the
 * speed it lets go at, so the last of the motion points away from it and backing away takes it off.
 * It flips by itself when the pair, braked against its whole motion after the half circle has
 * thrown it sideways, would come to rest at the target along the way. It steers back onto the line
 * at `steer` near the end, gentler (to `steerLeast`) while the pair has far to go to rest, settling
 * in `settle` times the time it takes to stop; its bearing never turns so fast that its place swings
 * round the sighting faster than `swing`. Its order's estimate (World.rideEstimate) allows
 * `gettingRound` seconds to get round to its partner, `slack` more for the corrections on the way,
 * and `perRim` of a charge for each rim a crossing climbs through (the step 10 playtest, measured
 * in the lab's `cross`).
 */
export const RIDE = { standoff: 10, lag: 2, close: 6, arrive: 4, match: 1, lost: 0.3, lostSeconds: 3, flipSpeed: 5, clear: 400, most: 0.9, steer: 0.1, steerLeast: 0.01, settle: 8, lean: 0.5, turn: 0.1, swing: 3, ease: 3, gettingRound: 15, slack: 0.012, perRim: 0.015 } as const;

/**
 * The Gravimeter weighs a sighting the way astronomers weigh a planet by its moon. From
 * `standoff` beyond the surface it cuts its engines and falls a little (a `fallShare` of the way
 * in, or for `fallSeconds`, whichever comes first), a rough mass from how far it fell in how long,
 * then burns once into a circular orbit for that mass and times one whole
 * orbit: Kepler's third law, M = 4π²a³ / (G T²). An orbit that would take longer than
 * `maxOrbitSeconds` isn't flown. Other masses pulling on it, at more than `clean` of the
 * sighting's own pull, make a weak reading.
 *
 * It also senses the pull at a point (build order step 9b), the way gravity is mapped by tracking a
 * spacecraft in free fall (GRACE, GRAIL) and taking away the known masses' pull, as Le Verrier did
 * when Uranus's drift pointed at Neptune (1846). `sense.seconds`: the drift, on its own clock (at 20 s a
 * ship beside a heavy flow would fall 400 units). `sense.floor`: the smallest pull its ranging tells
 * apart from nothing over that drift, units/s², so a sounding stands clear at twice that: the heaviest
 * hidden bodies read from beyond 2,000 units, a light one from about 250 (measured, step 9b Part 0).
 */
export const GRAVIMETER = {
  standoff: 40, fallSeconds: 10, fallShare: 0.05, maxOrbitSeconds: 240, clean: 0.05, sense: { seconds: 10, floor: 0.0003 },
  /**
   * Its rim sounding (build order step 10b): out until it feels the rim pull it back harder than
   * `contact` u/s², to rest `standoff` inside, then a throw outward at its top speed (at most `share`
   * of the rim's law's escape speed, so it never leaves), engines off. A reading under `thinShare` of
   * that escape speed is a thin place; its error is `sigma` u/s (the ranging). No rim felt in
   * `maxSeconds` out: it gives up.
   */
  rim: { contact: 1, standoff: 20, share: 0.6, thinShare: 0.975, sigma: 0.05, maxSeconds: 1200 },
} as const;

/** A sounding in progress: the ship's last two positions, and the pull left over so far. */
export interface Sensing {
  /** Its position a tick ago, and two ticks ago (its ranging). */
  p1: Vec3;
  p2?: Vec3;
  /** The pull left over each tick, summed, and how many ticks. */
  sum: Vec3;
  samples: number;
  /** The known masses' error at each tick (the variance), summed. */
  variance: number;
  /** Where it drifted, summed over the ticks, and how many. */
  posSum: Vec3;
  positions: number;
  /** The tick its drift began. */
  from: number;
}

/** A Gravimeter's weighing in progress: what it has measured so far. */
export interface Weighing {
  r0: number;
  coarse?: number;
  prev?: Vec3;
  prev2?: Vec3;
  normal?: Vec3;
  swept: number;
  rMin: number;
  rMax: number;
  orbitTicks: number;
  /** Mass from each tick's ranging: its acceleration toward the sighting × r² / G. */
  samples: number[];
  /** The most that other masses pulled or pushed there, against the sighting's own pull. */
  worst: number;
  /** At that moment, how much of it the player's own ships gave, against the sighting's own pull. */
  worstShips?: number;
  /** The most the rim pulled there, against the sighting's own pull (absent: none yet). */
  walled?: number;
}

/**
 * The Tender. Ships fly on ion drives, whose thrust grows with the power they get (ESA: ion
 * thrusters are power-limited); the Tender beams power to them. Its output, as thrust, is `thrust`
 * (mass × units/s²): 'wide' shares it equally among every ship within `wideRange`, 'narrow' gives
 * it all to one ship within `narrowRange`. A ship draws only what its engines need beyond their
 * own. A full charge gives `drainSeconds` of full output; it refills in `rechargeSeconds` while
 * nothing draws, and won't switch on with less than `minCharge`.
 */
export const TENDER = { thrust: 20, wideRange: 50, narrowRange: 250, drainSeconds: 90, rechargeSeconds: 240, minCharge: 0.1 } as const;

/**
 * The Anchor. A full charge holds a sighting's clock (time) for `drainSeconds`, and gives
 * `placeSeconds` of full thrust to hold it in place; an empty one refills in `rechargeSeconds`
 * while not holding, and it won't start with less than `minCharge`. It sits `standoff` beyond the
 * sighting's surface. Holding place it is a gravity tractor: its own mass (it is built heavy)
 * pulls the sighting toward wherever it hovers, between `closest` and `farthest` beyond the
 * surface, to bring the sighting to rest in about `settle` seconds. Once it is at rest the
 * Anchor circles it at `farthest`, at `circleSpeed`: its pull can't be switched off, but a pull
 * that keeps turning mostly cancels itself out. Against other masses' steady pull it hovers on the
 * far side for as long as that pull lasts. Several Anchors holding one sighting share the work.
 */
export const ANCHOR = {
  drainSeconds: 120,
  placeSeconds: 60,
  rechargeSeconds: 240,
  minCharge: 0.1,
  standoff: 40,
  closest: 25,
  farthest: 400,
  settle: 10,
  circleSpeed: 12,
  /** Seconds over which it smooths the pull it means to give: it settles in `settle` anyway. */
  smooth: 3,
  /**
   * Seconds over which it averages the pull of other masses on the sighting. A chaotic flow's mass
   * rises and falls within seconds; chasing that wobble would burn its charge for nothing.
   */
  outside: 20,
} as const;

export type Order =
  | { type: 'move'; target: Vec3 }
  /** Flying to a Mothership to dock (build order step 10b): `station`, alongside it. */
  | { type: 'dock'; mothershipId: string; station: Vec3; phase: OrderPhase }
  /**
   * The Mothership riding a sighting that weighs below zero (build order steps 10b and 10c): `travel`
   * to its place beyond it along `dir` (from the sighting toward `target`); `riding`, holding the gap
   * as the pair speeds up; `flipping` round it at the gap (`angle` so far, turning toward `side`),
   * by itself when the countdown says, or at once when stopped (`stopped`);
   * `slowing` on the other side as the pair slows; `leaving`: let go, backing away to `away`.
   * `start`: where the sighting was when the ride began; `last`: its velocity a tick ago (how it is
   * speeding up, as seen); `release`: how slow the pair is when it lets go; `off`: ticks off its
   * place; `aim`: its place's bearing from the sighting, riding and slowing; flipping, its bearing is
   * at `angle` from `flipFrom` (the way) toward `side`, turning on to `flipTo`; `seen`: the numbers
   * its card shows. `goal`: a crossing ride's (build order step 10c), the point in the other galaxy,
   * in its frame; `target` is then the point in this frame the crossing carries there.
   */
  | { type: 'ride'; anomalyId: string; target: Vec3; stopped?: boolean; dir: Vec3; station: Vec3; phase: OrderPhase; off: number; offBy?: number; start?: Vec3; last?: Vec3; side?: Vec3; angle?: number; release?: number; away?: Vec3; aim?: Vec3; flipFrom?: Vec3; flipTo?: number; seen?: { speed: number; gap: number; from: number; toGo: number; flipIn?: number }; goal?: { galaxy: string; target: Vec3 } }
  /**
   * Following another ship: `station` is that ship's position plus `offset`, every tick.
   * `byBeam`: a Tender's narrow beam started it, and turning the beam off or wide ends it.
   */
  | { type: 'follow'; targetId: string; station: Vec3; offset: Vec3; byBeam?: boolean }
  /** `station` rides with the sighting: it is the sighting's position plus `offset`, every tick. */
  /** `pushedTicks`: ticks spent pulled off its station since the work began (gravity it couldn't hold against). */
  | { type: 'scan'; anomalyId: string; station: Vec3; offset: Vec3; phase: OrderPhase; ticks: number; depth: 'quick' | 'deep'; seconds: number; pushedTicks?: number }
  | { type: 'probe'; anomalyId: string; station: Vec3; offset: Vec3; phase: OrderPhase; ticks: number; partsBefore?: number[][]; series: number[]; energies?: number[]; pushedTicks?: number }
  /**
   * The Anchor with a sighting: to a station beside it (riding along), then holding its clock
   * (`time`) and its motion (`place`) while its charge lasts, or following it with both off.
   * `circling`: holding place with nothing left to correct, it circles the sighting about `axis`.
   * `want`: holding place, the pull it means to give the sighting, smoothed over a few seconds;
   * `outside`: the pull of other masses on the sighting, averaged.
   */
  | { type: 'stabilize'; anomalyId: string; station: Vec3; offset: Vec3; phase: OrderPhase; pushedTicks?: number; time: boolean; place: boolean; circling?: { axis: Vec3 }; want?: Vec3; outside?: Vec3; tow?: Tow }
  /**
   * The miner (build order step 11b): to its working range beside a confirmed sighting (`offset`),
   * `tuning` to its motion, then `working`: drawing it into its store in `form`. On station it circles
   * the sighting about `axis`, so its own pull keeps turning and mostly cancels (held still beside a
   * light sighting it would tow it away, as the Anchor's gravity tractor does). `gathered`: what
   * reached its store on this order; `rate`: what reached it a second, last tick.
   */
  | { type: 'mine'; anomalyId: string; station: Vec3; offset: Vec3; axis: Vec3; phase: OrderPhase; ticks: number; pushedTicks?: number; form: EnergyForm; gathered: number; rate?: number }
  /**
   * The Tender's transfer (build order step 11b): flying alongside `targetId`, then `transferring`:
   * taking a miner's store, giving its own to a Mothership, or topping up a charge. `moved`: so far.
   */
  | { type: 'transfer'; targetId: string; station: Vec3; phase: OrderPhase; moved: Stores }
  /** The Gravimeter: to a station beside the sighting, then falling and orbiting free. */
  | { type: 'weigh'; anomalyId: string; station: Vec3; offset: Vec3; phase: OrderPhase; ticks: number; pushedTicks?: number; w?: Weighing }
  /** The Gravimeter sensing the pull at a point: to `station` and to rest, then drifting with its engines off (build order step 9b). */
  | { type: 'sense'; station: Vec3; phase: OrderPhase; ticks: number; s?: Sensing }
  /**
   * The Gravimeter sounding the rim (build order step 10b): `travel` out along `dir` until it feels
   * the rim (`contact`, its distance from the centre), then back to rest at `station` just inside;
   * `measuring`: the throw, engines off, its highest point and the pull felt there kept.
   */
  | { type: 'soundRim'; dir: Vec3; station: Vec3; phase: OrderPhase; ticks: number; contact?: number; climb?: { speed: number; peak: number; pull: number } }
  | {
      /** A parallax pair holding a view of an anomaly. The leader drives both ships. */
      type: 'pair';
      anomalyId: string;
      view: ViewAngles;
      station: Vec3;
      phase: OrderPhase;
      ticks: number;
      partnerId: string;
      leader: boolean;
      /** The pair surveys for a clear view by itself (both orders share it). */
      survey: SurveyState;
      /** Tick the pair started watching from this view (set when calibration begins). */
      watchFrom: number;
      pushedTicks?: number;
    };

/** Where a ship will come to rest: its move's slot, its instrument's station, or where it is. */
export function restPoint(u: Unit): Vec3 {
  const o = u.order;
  return !o ? u.pos : o.type === 'move' ? o.target : o.station;
}

/** Seconds a pair needs on station before its shadow is usable. */
export const CALIBRATE_SECONDS = 3;

export interface Unit {
  id: string;
  kind: UnitKind;
  name: string;
  /** Docked in this Mothership (build order step 10b): it follows it, does nothing, and adds its weight. */
  dockedIn?: string;
  /** A Mothership: the weight of the ships docked in it, worked out every tick (build order step 10c). */
  carried?: number;
  pos: Vec3;
  vel: Vec3;
  forward: Vec3;
  order: Order | null;
  /** The Anchor's, the Tender's or the Mothership's charge, 0..1 (other ships have none). */
  charge?: number;
  /** A store (build order steps 11a and 11b): a Mothership's, a miner's or a Tender's energy in each form (sim/economy.ts). */
  stores?: Stores;
  /** A Mothership's conversion under way (build order step 11a): how much is still to go in, and what went in and came out so far. */
  converting?: { from: EnergyForm; to: EnergyForm; left: number; taken: number; added: number };
  /** How much of its engines' thrust it spent last tick, 0..1 (against gravity and to steer). */
  strain?: number;
  /** On its way under an order: the nearest it has come to its goal, ticks since, and the strongest pull against it since, over its engines (STALL). */
  stall?: { order: Order; best: number; ticks: number; felt: number };
  /** Waiting: ticks dragged harder than its engines can push, whether it has said so, and ticks since it held well within them. */
  overpowered?: number;
  holdWarned?: boolean;
  calm?: number;
  /** What its engines gave last tick, units/s² (how much of a Tender's power it drew follows from this). */
  thrustUsed?: number;
  /** Extra acceleration from beamed power this tick, units/s². */
  boost?: number;
  /** How fast its clock ran last tick against one far away and at rest (1 with no light speed). */
  clock?: number;
  /** A Tender's standing beam setting, the ships it reaches now, and the share of its output drawn. */
  beam?: { mode: 'wide' | 'narrow'; targetId?: string };
  beamTo?: string[];
  beamDrawing?: number;
}

/** The most a ship's engines can give now: their own, plus any beamed power. */
/**
 * What a ship's engines give, units/s²: their thrust over everything they move, so a Mothership with
 * ships docked in it speeds up and brakes more slowly (build order step 10c), plus a Tender's boost.
 */
export const engines = (u: Unit): number => {
  const s = UNIT_STATS[u.kind];
  return (s.accel * s.mass) / (s.mass + (u.carried ?? 0)) + (u.boost ?? 0);
};

/** A ship farther than this from its station is off it: the work there suffers. */
export const OFF_STATION = 3;

/**
 * When a ship has stalled (build order step 10a): no `headway` nearer its goal for `seconds`,
 * having felt a pull against its way of at least `against` of what its engines give. Waiting, it
 * says it can't hold its place after `holdSeconds` dragged harder than its engines, and says it
 * again only once the pull has stayed below `rearm` of them for `calmSeconds` (a heavy sighting
 * drifting through an idle fleet swings each ship through its well for a minute or more: one word
 * each, not one a swing).
 */
export const STALL = { seconds: 3, headway: 0.5, against: 0.9, holdSeconds: 1, rearm: 0.9, calmSeconds: 30 } as const;

/**
 * The Anchor's tow (build order step 10b): its Place with a destination. It heads the sighting for
 * its target at up to `speed` u/s, braking in time to stop it there, counting on `margin` of its
 * tractor's strongest pull on that sighting (G × its weight ÷ (radius + closest)²: about 0.1 u/s² on a
 * light one, 0.07 on a heavy one, whatever it weighs; holding beside a heavy one costs far more
 * charge), and leaving room for its swing round to the braking side. It corrects the sighting's
 * speed over `lag` seconds (Place's is gentler). Within `arrive` units of its target (or a quarter
 * of its radius) and under `rest` u/s, it hands over to Place, which stops it within a few units and
 * holds it. Into orbit, once within `within` of the round orbit's distance and speed for `settle`
 * seconds, Into orbit it then circles out, still correcting, and lets go
 * once at least `letGo` of its farthest away (its own pull close by, 250 at 75 units, out-pulls a
 * heavyweight at 600, and would throw the new orbit off as the sighting left it), the orbit still
 * within twice `within`. An orbit is refused nearer than where the core, at its weighed weight,
 * pulls harder than `orbitShare` of the tractor's strongest pull (about 530 units from a 13,000
 * core; at 500 a charge runs out before it settles, measured).
 */
export const TOW = { speed: 6, margin: 0.6, lag: 4, arrive: 6, rest: 1, within: 0.05, settle: 5, letGo: 0.9, orbitShare: 0.45 } as const;

/** A tow under way: its target; into orbit, the core, the distance and the weighed weight it uses, and the orbit's plane. */
export interface Tow {
  target: Vec3;
  orbit?: string;
  radius?: number;
  mass?: number;
  normal?: Vec3;
  /** Into orbit: ticks in a row it has been on the round orbit. */
  settled: number;
  /** Into orbit: on it, the Anchor circles out to let go. */
  leaving?: boolean;
}

function limit(v: Vec3, max: number): Vec3 {
  const l = len3(v);
  return l > max ? scale3(v, max / l) : v;
}

function face(u: Unit, dt: number): void {
  const speed = len3(u.vel);
  if (speed < 0.3) return;
  const want = scale3(u.vel, 1 / speed);
  const k = Math.min(1, dt * 3);
  u.forward = norm3(add3(u.forward, scale3(sub3(want, u.forward), k)), u.forward);
}

/**
 * Fly with the engines, in a vacuum and under gravity `g`: the engines give the change of
 * velocity wanted, less what gravity already gives, but never more than their thrust allows.
 * Gravity always acts in full, so a pull stronger than the engines carries the ship away. Under
 * light speed `c` both change its momentum, not its velocity (kickVelocity): the same thrust gains
 * less speed the nearer it is to light, so no ship reaches it.
 */
function thrust(u: Unit, want: Vec3, g: Vec3, dt: number, c: number): void {
  const most = engines(u);
  // The change of momentum (per unit weight) that brings the velocity wanted: the change of velocity itself with no light speed.
  const change = Number.isFinite(c) ? sub3(properVelocity(add3(u.vel, want), c), properVelocity(u.vel, c)) : want;
  const given = limit(sub3(scale3(change, 1 / dt), g), most);
  u.thrustUsed = len3(given);
  u.strain = round4(u.thrustUsed / most);
  u.vel = kickVelocity(u.vel, add3(given, g), dt, c);
  u.pos = add3(u.pos, scale3(u.vel, dt));
}

const round4 = (x: number) => Math.round(x * 1e4) / 1e4;

/**
 * Steer toward a point with arrival braking (the ship turns its thrust round to stop: nothing
 * slows it for free). A moving point (a station beside a moving sighting) passes its velocity,
 * which the ship matches. Under gravity `g` the engines also hold against the pull; `gThere` is
 * the pull at the target (pulls grow steeply toward a mass). Returns true once settled there,
 * which takes engines strong enough to hold against the pull. `c`: light speed (thrust).
 */
export function steer(u: Unit, target: Vec3, dt: number, targetVel: Vec3 = [0, 0, 0], g: Vec3 = [0, 0, 0], gThere: Vec3 = g, c = Infinity): boolean {
  const s = UNIT_STATS[u.kind];
  const most = engines(u);
  const to = sub3(target, u.pos);
  const dist = len3(to);
  if (dist < 0.6 && len3(sub3(u.vel, targetVel)) < 1.5 && len3(g) <= most) {
    u.pos = [...target];
    u.vel = [...targetVel];
    u.thrustUsed = len3(g);
    u.strain = round4(u.thrustUsed / most);
    return true;
  }
  // Plan to stop on the thrust that's left: a pull toward the target eats into braking, and it is
  // strongest at the bottom, so plan on the stronger of here and there. The ship comes in slower
  // downhill (never planning on less than a quarter of its thrust).
  const downhill = Math.max(0, dot3(g, to), dot3(gThere, to)) / Math.max(dist, 1e-9);
  const braking = Math.max(0.25 * most, most - downhill);
  const desiredSpeed = Math.min(s.maxSpeed, Math.sqrt(2 * braking * dist) * 0.9);
  const desired = add3(targetVel, scale3(to, desiredSpeed / Math.max(dist, 1e-9)));
  thrust(u, sub3(desired, u.vel), g, dt, c);
  face(u, dt);
  return false;
}

/**
 * Hold a place that moves and speeds up (a ride's place beside its partner, build order step 10b):
 * match its velocity and how it is speeding up, closing any error over RIDE.lag seconds at up to
 * RIDE.close u/s, with no top speed (the pair carries it), as far as the engines allow.
 */
export function hold(u: Unit, place: Vec3, placeVel: Vec3, placeAcc: Vec3, dt: number, g: Vec3 = [0, 0, 0], c = Infinity, ahead = 0): void {
  // `ahead`: how far into the coming step `place` already is (the partner moved before the ship
  // does): it is measured against where the ship is now from where the place was then, or the ship
  // would sit a step's travel off it (8 units at 80 u/s; build order step 10c).
  const closing = limit(scale3(sub3(sub3(place, scale3(placeVel, ahead)), u.pos), 1 / RIDE.lag), RIDE.close);
  thrust(u, sub3(add3(add3(placeVel, scale3(placeAcc, dt)), closing), u.vel), g, dt, c);
  face(u, dt);
}

/** Come to rest and hold position (against gravity `g`, as far as the engines can). */
export function brake(u: Unit, dt: number, g: Vec3 = [0, 0, 0], c = Infinity): void {
  thrust(u, scale3(u.vel, -1), g, dt, c);
  if (len3(u.vel) < 0.05 && len3(g) === 0) u.vel = [0, 0, 0];
}
