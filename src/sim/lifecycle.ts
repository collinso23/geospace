import type { Vec3 } from '../shared/protocol';
import type { AnomalyDef } from './anomalies/spec';
import { dist3, len3, round, scale3 } from './math/vec';
import { forkRng, type Rng } from './rng';
import type { CatalogEntry } from './sectorGen';

/**
 * Sightings that come and go. A sector with a `life` spawns sightings on a seeded schedule;
 * each lasts a while on its own clock, coasts in through the vacuum (curved by gravity, see
 * physics.ts), and fades when the clock runs out or it leaves the sector. Ships
 * working on a sighting slow its clock (witnessing); nothing stops it. Sectors without one
 * (the test fixtures) keep every sighting in place for good.
 */
export interface SectorLife {
  /** What can be sighted. Every object appears once early on, then they recur. */
  catalog: CatalogEntry[];
  /** Seconds of its own clock a sighting lasts unwatched (each one varies by ±15%). */
  lifetime: number;
  /** Sightings alive when the world begins. */
  startAlive: number;
  /** Fewer than this alive and the next one comes soon; never more than `maxAlive`. */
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
}

/** Each ship working on a sighting from its station multiplies its clock by this. */
export const WITNESS_FACTOR = 0.85;
/** The Anchor holding it multiplies the clock by this as well. */
export const ANCHOR_FACTOR = 0.4;
/** However many watch, a clock never runs slower than this. */
export const RATE_FLOOR = 0.25;
/** The last part of a sighting's life, when it is fading. */
export const FADING_BELOW = 0.2;

/** How fast a sighting's clock runs: diminishing returns per watcher, a floor, never zero. */
export function clockRate(watchers: number, anchored: boolean): number {
  return Math.max(RATE_FLOOR, WITNESS_FACTOR ** watchers * (anchored ? ANCHOR_FACTOR : 1));
}

/** Uniform point inside a ball (direction × radius·∛u). */
export function pointInBall(rng: Rng, radius: number): Vec3 {
  const u = rng.range(-1, 1);
  const th = rng.range(0, Math.PI * 2);
  const s = Math.sqrt(1 - u * u);
  const r = radius * Math.cbrt(rng.next());
  return [r * s * Math.cos(th), r * u, r * s * Math.sin(th)];
}

/**
 * One object's own nature in this world (hidden): its params, each varied once within the
 * catalogue's range, and its size. Drawn from its own stream, so every sighting of the object
 * shares them, and other draws never shift them.
 */
export function objectTraits(seed: string, index: number, entry: CatalogEntry): { params: Record<string, number>; size: number } {
  const rng = forkRng(seed, `object/${index}`);
  const params = { ...entry.params };
  for (const [key, [lo, hi]] of Object.entries(entry.vary ?? {})) params[key] = round(params[key] * rng.range(lo, hi), 5);
  return { params, size: round(entry.radius * rng.range(0.9, 1.1), 2) };
}

/**
 * The endless, seeded sequence of sightings: which object each one is (hidden), how big it
 * appears and its starting phase, and a fresh id. The catalogue comes first in a shuffled order,
 * so every object appears early; after that the seed picks. Nothing about a sighting's timing,
 * place, lifetime or drift is drawn from this stream, so none of it says what the sighting is.
 */
export class SightingSource {
  private readonly rng: Rng;
  private readonly idRng: Rng;
  private readonly used = new Set<string>();
  private readonly opening: number[];

  constructor(private readonly seed: string, private readonly catalog: readonly CatalogEntry[]) {
    this.rng = forkRng(seed, 'sightings');
    this.idRng = forkRng(seed, 'sighting-ids');
    this.opening = catalog.map((_, i) => i);
    for (let i = this.opening.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng.next() * (i + 1));
      [this.opening[i], this.opening[j]] = [this.opening[j], this.opening[i]];
    }
  }

  next(): Omit<AnomalyDef, 'pos'> {
    const ci = this.opening.length ? this.opening.shift()! : Math.floor(this.rng.next() * this.catalog.length);
    const entry = this.catalog[ci];
    let id = '';
    do id = `an-${Math.floor(this.idRng.next() * 0x10000).toString(16).padStart(4, '0')}`;
    while (this.used.has(id));
    this.used.add(id);
    const { params, size } = objectTraits(this.seed, ci, entry);
    return {
      id,
      identity: `object-${ci}`,
      generator: entry.generator,
      params,
      size,
      // How big it appears and its starting phase vary per sighting: the same thing seen twice need not look identical.
      radius: round(size * this.rng.range(0.9, 1.1), 1),
      phase: round(this.rng.range(0, 120), 1),
    };
  }
}

/**
 * Where, how long and how a new sighting lives: drawn from its own stream (the k-th spawn),
 * never from what it is. Null if no place in the sector is clear enough (it tries again later).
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
  const lifetime = round(life.lifetime * rng.range(0.85, 1.15), 1);
  const dir = pointInBall(rng, 1);
  const speed = rng.range(life.arrival[0], life.arrival[1]);
  const vel = scale3(dir, speed / Math.max(len3(dir), 1e-6));
  for (let attempt = 0; attempt < 400; attempt++) {
    const pos = pointInBall(rng, sectorRadius - radius);
    if (ships.some((s) => dist3(s, pos) < life.clearOfShips)) continue;
    if (sightings.some((s) => dist3(s, pos) < life.separation)) continue;
    return { pos: pos.map((x) => round(x, 1)) as Vec3, lifetime, vel: vel.map((x) => round(x, 3)) as Vec3 };
  }
  return null;
}

/** Seconds until the k-th spawn after the last one: about `spawnEvery`, give or take a quarter. */
export function spawnGap(seed: string, k: number, life: SectorLife): number {
  return forkRng(seed, `gap/${k}`).range(0.75, 1.25) * life.spawnEvery;
}
