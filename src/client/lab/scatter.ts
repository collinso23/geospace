import { SECTOR_01_RECIPE } from '../../content/recipes';
import type { Scenario } from '../../shared/lab';
import type { Vec3 } from '../../shared/protocol';
import { objectTraits, pointInBall } from '../../sim/lifecycle';
import { dist3, len3, round, scale3 } from '../../sim/math/vec';
import { forkRng } from '../../sim/rng';

// The force lab's Scatter (dev only): random objects from the sector's recipe, of varied weights, placed through the
// whole ball of the sector, from a seed. Each object draws from its own stream, never the browser's
// random numbers, so a seed always gives the same scatter and asking for more keeps the first ones.

export type ScatterBody = Scenario['anomalies'][number];

export interface ScatterOptions {
  count: number;
  /** Weight range, against each object's standard size (log-uniform between them). */
  lightest: number;
  heaviest: number;
  seed: string;
  /** A slow random drift (the game's arrival speeds, 0.5–1 u/s) instead of at rest. */
  drift: boolean;
  sectorRadius: number;
  /** Where the ships are: objects keep clear of them. */
  ships: readonly Vec3[];
  /** Bodies already there: objects keep clear of them, and of each other. */
  taken: readonly { pos: Vec3; radius: number }[];
  /** Ids already in use. */
  ids: ReadonlySet<string>;
}

/** Clear of a ship by this much beyond its own radius. */
const SHIP_CLEARANCE = 60;
/** Tries to find room for each object, as the game's spawner allows. */
const TRIES = 400;

/** The objects scattered; fewer than asked if the sector has no room left for some. */
export function scatter(o: ScatterOptions): ScatterBody[] {
  const out: ScatterBody[] = [];
  const placed = [...o.taken];
  const ids = new Set(o.ids);
  let k = 0;
  const fresh = () => {
    let id = '';
    do id = `an-s${++k}`;
    while (ids.has(id));
    ids.add(id);
    return id;
  };
  const [lo, hi] = [Math.log(o.lightest), Math.log(o.heaviest)];
  for (let i = 0; i < o.count; i++) {
    const rng = forkRng(o.seed, `scatter/${i}`);
    const ci = Math.floor(rng.next() * SECTOR_01_RECIPE.length);
    const entry = SECTOR_01_RECIPE[ci];
    // Its numbers drawn as the game draws an object's; its weight from the range, through size.
    const { generator, params } = objectTraits(`${o.seed}/${i}`, ci, entry);
    const factor = Math.exp(lo + (hi - lo) * rng.next());
    const size = round(entry.radius * Math.cbrt(factor), 3);
    let pos: Vec3 | null = null;
    for (let t = 0; t < TRIES && !pos; t++) {
      const p = pointInBall(rng, o.sectorRadius - size).map((x) => round(x, 1)) as Vec3;
      if (o.ships.some((s) => dist3(s, p) < size + SHIP_CLEARANCE)) continue;
      if (placed.some((b) => dist3(b.pos, p) < 2 * Math.max(b.radius, size))) continue;
      pos = p;
    }
    if (!pos) continue;
    let vel: Vec3 | undefined;
    if (o.drift) {
      const dir = pointInBall(rng, 1);
      vel = scale3(dir, rng.range(0.5, 1) / Math.max(len3(dir), 1e-9)).map((x) => round(x, 3)) as Vec3;
    }
    out.push({ id: fresh(), generator, params, radius: size, size, pos, ...(vel ? { vel } : {}) });
    placed.push({ pos, radius: size });
  }
  return out;
}
