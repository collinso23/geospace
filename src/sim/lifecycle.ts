import type { FeedSettings, NegativeSpawn } from '../shared/lab';
import type { Vec3 } from '../shared/protocol';
import type { AnomalyDef, GeneratorId } from './anomalies/spec';
import { dist3, len3, round, scale3 } from './math/vec';
import { forkRng, type Rng } from './rng';
import { baseNumbers, drawNumbers, identityOf, type Recipe, type RecipeEntry } from './recipe';
import { spawnProblem } from './spawnCheck';
import { sin, cos, cbrt, pow, powInt } from './math/strict';

/**
 * Sightings that come and go. A sector with a `life` spawns sightings on a seeded schedule;
 * each lasts a while on its own clock, coasts in through the vacuum (curved by gravity, see
 * physics.ts), and fades when the clock runs out or it leaves the sector. Ships
 * working on a sighting slow its clock (witnessing); nothing stops it. Sectors without one
 * (the test fixtures) keep every sighting in place for good.
 */
export interface SectorLife {
  /** What can be sighted (src/content/recipes.ts). Every object appears once early on, then they recur. */
  recipe: Recipe;
  /** Seconds of its own clock a sighting lasts unwatched (each one varies by ±15%). */
  lifetime: number;
  /** Sightings alive when the world begins. */
  startAlive: number;
  /**
   * Fewer places than this taken and the next one comes soon; never more than `maxAlive`. A place is a
   * live sighting no one holds in a true orbit, with whatever it holds: a system takes one (step 11,
   * rules v54).
   */
  minAlive: number;
  maxAlive: number;
  /** Seconds between new sightings, on average. */
  spawnEvery: number;
  /** The speed a new sighting coasts in at, units a second; after that only gravity changes it. */
  arrival: [number, number];
  /** A new sighting appears at least this far from every ship, so it is found by bearing. */
  clearOfShips: number;
  /** And at least this far from every other live sighting. */
  separation: number;
  /**
   * Rare negative weight (build order step 10a, Part 4; invented: the second premise): a share of
   * Realspace's own arrivals weighs below zero, drawn from a stream of its own (`sign/k`), so no other
   * draw shifts and nothing about a sighting gives its sign away; never more than `most` alive, never
   * in Nullspace. Off, or absent: none.
   */
  negative?: NegativeSpawn;
  /** What feeds a sighting's clock (the refill, rules v43; FEED). Absent: nothing does. */
  feed?: FeedSettings;
  // The force lab's own settings (src/sim/labSpawn.ts). The game leaves them out, and every draw is then
  // exactly as written below (the values in brackets).
  /** How much each gap between spawns varies either way (0.25). */
  gapSpread?: number;
  /** How much each lifetime varies either way (LIFE_SPREAD when not set). */
  lifeSpread?: number;
  /**
   * How much its weight stretches a sighting's life (build order step 10a, Part 3): the lifetime
   * drawn × (|weight| ÷ LIFE_WEIGHT_REF) to this power (lifeByWeight). The game's is 0.1; absent, 0:
   * weight counts for nothing.
   */
  lifeWeight?: number;
  /** How much each object's size, and each sighting's apparent size, varies either way (0.1). */
  sizeSpread?: number;
  /** New sightings appear within this of the centre (the sector's radius). */
  zone?: number;
  /** Seeds which object comes when and where (the world's seed). */
  seed?: string;
  /** Every entry once first, in a shuffled order (on). */
  opening?: boolean;
  /** The check at spawn (on). */
  check?: boolean;
}

/** How much watching slows a clock: each watching ship, the Anchor's hold, and the slowest it may run. */
export interface ClockFactors {
  witness: number;
  anchor: number;
  floor: number;
}

/** Each ship working on a sighting from its station multiplies its clock by this. */
export const WITNESS_FACTOR = 0.85;
/** The Anchor holding it multiplies the clock by this as well. */
export const ANCHOR_FACTOR = 0.4;
/** However many watch, a clock never runs slower than this. */
export const RATE_FLOOR = 0.25;
/** How much each sighting's drawn lifetime varies either way, unless its sector says otherwise. */
export const LIFE_SPREAD = 0.15;
/** The last part of a sighting's life, when it is fading. */
export const FADING_BELOW = 0.2;

/**
 * Fed by what it holds (the refill, rules v43; design/done/GAME_01_REFILL_PLAN.md): each companion in a
 * true orbit (orbits.ts companionsOf) halves how fast a sighting's clock drains, and with three or
 * more it runs back up, empty to full in 3 minutes of its own time, never past full. The same share
 * a second for every weight, so a climbing ring gives no weight away. Physics says what is bound and
 * in orbit; what that does to a clock is a game rule, as fading is. Measured in Sector 01 (8 worlds
 * of 2 hours): heavyweights live 1.17× their drawn life at the median, the longest 3.4×, none for
 * good unaided; a core kept with three companions stays full.
 */
export const FEED: FeedSettings = { each: 0.5, refillAt: 3, refillSeconds: 180 };

/**
 * The weight a sighting's life is measured against (lifeByWeight): at it the lifetime drawn stands;
 * the light shapes (12 to 275) come out at 0.8 to 1.1 of it, the heavy flows (about 1,900 to
 * 20,000) at 1.3 to 1.7 (build order step 10a, Part 0 measured it).
 */
export const LIFE_WEIGHT_REF = 100;

/**
 * Heavier lasts longer (build order step 10a, Part 3): the lifetime drawn × (|weight| ÷
 * LIFE_WEIGHT_REF) to the power `power`. Grounded in the heaviest things in the sky lasting longest
 * (a black hole above about the Moon's weight takes in more than it gives off), a game rule all
 * the same. At 0.1, within each class the weight moves a life less than its ±15% spread, so a
 * ring that empties slowly hints at a heavy sighting and never measures it. The size of the weight:
 * a negative one lasts as a positive one of its size. No weight, or no power: the lifetime as drawn.
 */
export function lifeByWeight(lifetime: number, weight: number, power = 0): number {
  const w = Math.abs(weight);
  if (!(power > 0) || !(w > 0) || !Number.isFinite(lifetime)) return lifetime;
  return round(lifetime * pow(w / LIFE_WEIGHT_REF, power), 1);
}

/** How fast a sighting's clock runs: diminishing returns per watcher, a floor, never zero. */
export function clockRate(watchers: number, anchored: boolean, f?: ClockFactors): number {
  if (f) return Math.max(f.floor, powInt(f.witness, watchers) * (anchored ? f.anchor : 1));
  return Math.max(RATE_FLOOR, powInt(WITNESS_FACTOR, watchers) * (anchored ? ANCHOR_FACTOR : 1));
}

/** Uniform point inside a ball (direction × radius·∛u). */
export function pointInBall(rng: Rng, radius: number): Vec3 {
  const u = rng.range(-1, 1);
  const th = rng.range(0, Math.PI * 2);
  const s = Math.sqrt(1 - u * u);
  const r = radius * cbrt(rng.next());
  return [r * s * cos(th), r * u, r * s * sin(th)];
}

/** Numbers drawn again at most this many times (unless its entry says) before an object falls back to its entry's base. */
export const REDRAWS = 8;

type Traits = { generator: GeneratorId; params: Record<string, number>; size: number };

/** The lab's ways to draw an object (src/sim/labSpawn.ts): the check at spawn off, and how much sizes vary. */
export interface DrawOptions {
  check?: boolean;
  sizeSpread?: number;
}
const traitsSeen = new Map<string, Traits>();

/**
 * One object's own nature in this world (hidden): its family, its numbers (each range drawn once on
 * its grid) and its size. Numbers the game couldn't read (src/sim/spawnCheck.ts) are drawn again, up
 * to REDRAWS times or its entry's own count, then the entry's base is used (its base numbers, or the
 * middle of each range). Drawn from its own streams, so every sighting of
 * the object shares them, and other draws never shift them.
 */
export function objectTraits(seed: string, index: number, entry: RecipeEntry, opts: DrawOptions = {}): Traits {
  const lab = opts.check === false || opts.sizeSpread !== undefined;
  const key = `${seed}|${index}|${entry.label}|${JSON.stringify(entry.numbers)}${lab ? `|${opts.check}|${opts.sizeSpread}|${JSON.stringify(entry)}` : ''}`;
  let t = traitsSeen.get(key);
  if (!t) {
    const rng = forkRng(seed, `object/${index}`);
    const check = forkRng(seed, `check/${index}`);
    const ok = (params: Record<string, number>) => !spawnProblem({ id: `object-${index}`, generator: entry.family, params, radius: entry.radius }, check, entry);
    let params = drawNumbers(entry, rng);
    if (opts.check !== false) {
      let passed = ok(params);
      for (let k = 0; k < (entry.redraws ?? REDRAWS) && !passed; k++) passed = ok((params = drawNumbers(entry, rng)));
      if (!passed) params = baseNumbers(entry);
    }
    const s = opts.sizeSpread;
    t = { generator: entry.family, params, size: round(entry.radius * (s === undefined ? rng.range(0.9, 1.1) : rng.range(1 - s, 1 + s)), 2) };
    traitsSeen.set(key, t);
  }
  return { ...t, params: { ...t.params } };
}

/**
 * A second sequence from the same world (build order step 9: Nullspace's spawner, the force lab
 * only): its picks and ids come from streams of their own (`stream` added to their names), and its
 * ids start with `idPrefix` (absent: 'an'). Each object's nature stays the world's, so a Nullspace
 * sighting of an object is the same object as a Realspace one.
 */
export interface SourceStream {
  stream?: string;
  idPrefix?: string;
}

/**
 * The endless, seeded sequence of sightings: which object each one is (hidden), how big it
 * appears and its starting phase, and a fresh id. The recipe comes first in a shuffled order, every
 * object once; after that the seed picks, by each entry's weight,
 * so every object appears early; after that the seed picks. Nothing about a sighting's timing,
 * place, lifetime or drift is drawn from this stream, so none of it says what the sighting is
 * (its weight then stretches the lifetime drawn, on purpose: lifeByWeight).
 */
export class SightingSource {
  private readonly rng: Rng;
  private readonly idRng: Rng;
  private readonly used = new Set<string>();
  private readonly opening: number[];

  constructor(private readonly seed: string, private readonly recipe: Recipe, private readonly opts: DrawOptions & SourceStream & { opening?: boolean } = {}) {
    this.rng = forkRng(seed, `sightings${opts.stream ?? ''}`);
    this.idRng = forkRng(seed, `sighting-ids${opts.stream ?? ''}`);
    this.opening = recipe.map((_, i) => i);
    for (let i = this.opening.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng.next() * (i + 1));
      [this.opening[i], this.opening[j]] = [this.opening[j], this.opening[i]];
    }
    // The lab can leave the opening out: every pick is then by weight from the first.
    if (opts.opening === false) this.opening = [];
  }

  /** An entry picked by weight: one draw from the stream, whatever the weights. */
  private byWeight(): number {
    const total = this.recipe.reduce((s, e) => s + e.weight, 0);
    let x = this.rng.next() * total;
    for (let i = 0; i < this.recipe.length; i++) {
      x -= this.recipe[i].weight;
      if (x < 0) return i;
    }
    return this.recipe.length - 1;
  }

  next(): Omit<AnomalyDef, 'pos'> {
    const ci = this.opening.length ? this.opening.shift()! : this.byWeight();
    const entry = this.recipe[ci];
    let id = '';
    do id = `${this.opts.idPrefix ?? 'an'}-${Math.floor(this.idRng.next() * 0x10000).toString(16).padStart(4, '0')}`;
    while (this.used.has(id));
    this.used.add(id);
    const { generator, params, size } = objectTraits(this.seed, ci, entry, this.opts);
    const s = this.opts.sizeSpread;
    return {
      id,
      identity: identityOf(generator, params),
      generator,
      params,
      size,
      // How big it appears and its starting phase vary per sighting: the same thing seen twice need not look identical.
      radius: round(size * (s === undefined ? this.rng.range(0.9, 1.1) : this.rng.range(1 - s, 1 + s)), 1),
      phase: round(this.rng.range(0, 120), 1),
    };
  }
}

/**
 * Where, how long and how a new sighting lives: drawn from its own stream (the k-th spawn),
 * never from what it is (its weight stretches the lifetime afterwards, on purpose: lifeByWeight).
 * Null if no place in the sector is clear enough (it tries again later).
 */
export function spawnPlan(
  seed: string,
  k: number,
  life: SectorLife,
  sectorRadius: number,
  radius: number,
  ships: readonly Vec3[],
  sightings: readonly Vec3[],
): { pos: Vec3; lifetime: number; vel: Vec3 } | null {
  const rng = forkRng(seed, `spawn/${k}`);
  const ls = life.lifeSpread ?? LIFE_SPREAD;
  const lifetime = round(life.lifetime * rng.range(1 - ls, 1 + ls), 1);
  const dir = pointInBall(rng, 1);
  const speed = rng.range(life.arrival[0], life.arrival[1]);
  const vel = scale3(dir, speed / Math.max(len3(dir), 1e-6));
  for (let attempt = 0; attempt < 400; attempt++) {
    const pos = pointInBall(rng, Math.max(0, (life.zone ?? sectorRadius) - radius));
    if (ships.some((s) => dist3(s, pos) < life.clearOfShips)) continue;
    if (sightings.some((s) => dist3(s, pos) < life.separation)) continue;
    return { pos: pos.map((x) => round(x, 1)) as Vec3, lifetime, vel: vel.map((x) => round(x, 3)) as Vec3 };
  }
  return null;
}

/** Seconds until the k-th spawn after the last one: about `spawnEvery`, give or take a quarter. */
export function spawnGap(seed: string, k: number, life: SectorLife): number {
  const s = life.gapSpread;
  return (s === undefined ? forkRng(seed, `gap/${k}`).range(0.75, 1.25) : forkRng(seed, `gap/${k}`).range(1 - s, 1 + s)) * life.spawnEvery;
}
