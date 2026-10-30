import type { Landmark, UnitKind, Vec3 } from '../shared/protocol';
import type { AnomalyDef, GeneratorId } from './anomalies/spec';
import { pointInBall, type SectorLife } from './lifecycle';
import type { Laws } from './physics';
import { dist3, len3, round } from './math/vec';
import { forkRng, type Rng } from './rng';
import type { SectorDef } from './world';

/** A kind of hidden object a sector can contain. */
export interface CatalogEntry {
  generator: GeneratorId;
  params: Record<string, number>;
  radius: number;
  /**
   * Natural variation: each object in a world multiplies these params by a factor drawn once from
   * its range, so no two worlds' objects are quite alike and no single number names a kind.
   */
  vary?: Record<string, [number, number]>;
}

export interface SectorSpec {
  id: string;
  name: string;
  seed: string;
  radius: number;
  units: { id: string; kind: UnitKind; name: string; pos: Vec3 }[];
  catalog: CatalogEntry[];
  /** How many sightings to place (default: one per catalogue entry). Extras repeat catalogue objects. */
  sightings?: number;
  /** Nothing spawns closer than this to the origin (the fleet's start). */
  clearZone: number;
  /** Minimum distance between any two anomalies. */
  separation: number;
  /** Sightings come and go on a seeded schedule instead of being placed up front. */
  life?: SectorLife;
  /** The sector's physics (absent: no gravity). */
  laws?: Laws;
}

const LANDMARK_KINDS: Landmark['kind'][] = ['lattice', 'ring', 'nebula'];


function pointOnShell(rng: Rng, r0: number, r1: number): Vec3 {
  const u = rng.range(-1, 1);
  const th = rng.range(0, Math.PI * 2);
  const s = Math.sqrt(1 - u * u);
  const r = rng.range(r0, r1);
  return [r * s * Math.cos(th), r * u, r * s * Math.sin(th)];
}

/** Fresh, non-sequential sighting ids: an id says nothing about order or identity. */
function sightingIds(seed: string, n: number): string[] {
  const rng = forkRng(seed, 'sighting-ids');
  const ids = new Set<string>();
  while (ids.size < n) ids.add(`an-${Math.floor(rng.next() * 0x10000).toString(16).padStart(4, '0')}`);
  return [...ids];
}

/**
 * Seeded sector layout: every catalog entry is sighted at least once, some more than once,
 * anywhere in the full 3D ball (no preferred plane), plus distant landmarks for orientation.
 * Same seed, same sector. Designations are not given here: sightings are named in the order
 * the player finds them. With a `life`, nothing is placed up front: the world spawns sightings
 * as it runs (src/sim/lifecycle.ts).
 */
export function generateSector(spec: SectorSpec): SectorDef {
  const rng = forkRng(spec.seed, 'sector');
  // Every catalogue object at least once; extra sightings repeat objects the seed picks.
  const order = spec.life ? [] : spec.catalog.map((_, i) => i);
  if (!spec.life) for (let k = spec.catalog.length; k < (spec.sightings ?? spec.catalog.length); k++) order.push(Math.floor(rng.next() * spec.catalog.length));
  // Shuffle which sighting goes where, so list order says nothing about what a sighting is.
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const ids = sightingIds(spec.seed, order.length);
  const anomalies: AnomalyDef[] = [];
  for (const [k, ci] of order.entries()) {
    const entry = spec.catalog[ci];
    // Size and starting phase vary per sighting: the same thing seen twice need not look identical.
    const radius = round(entry.radius * rng.range(0.85, 1.15), 1);
    let pos: Vec3 = [0, 0, 0];
    for (let attempt = 0; attempt < 500; attempt++) {
      pos = pointInBall(rng, spec.radius - radius);
      if (len3(pos) < spec.clearZone) continue;
      if (anomalies.some((a) => dist3(a.pos, pos) < spec.separation)) continue;
      break;
    }
    anomalies.push({
      id: ids[k],
      identity: `object-${ci}`,
      generator: entry.generator,
      params: { ...entry.params },
      pos: pos.map((x) => round(x, 1)) as Vec3,
      radius,
      phase: round(rng.range(0, 120), 1),
    });
  }
  const landmarks: Landmark[] = Array.from({ length: 6 }, (_, i) => ({
    id: `lm-${i + 1}`,
    kind: LANDMARK_KINDS[i % LANDMARK_KINDS.length],
    pos: pointOnShell(rng, spec.radius * 1.7, spec.radius * 2.3).map((x) => round(x, 1)) as Vec3,
    size: round(rng.range(180, 420), 1),
    hue: round(rng.next(), 3),
  }));
  return {
    id: spec.id,
    name: spec.name,
    seed: spec.seed,
    radius: spec.radius,
    units: spec.units,
    anomalies,
    landmarks,
    ...(spec.life ? { life: spec.life } : {}),
    ...(spec.laws ? { laws: spec.laws } : {}),
  };
}
