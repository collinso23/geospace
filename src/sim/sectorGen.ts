import type { Landmark, UnitKind, Vec3 } from '../shared/protocol';
import type { AnomalyDef, GeneratorId } from './anomalies/spec';
import { dist3, len3, round } from './math/vec';
import { forkRng, type Rng } from './rng';
import type { SectorDef } from './world';

/** A kind of hidden object a sector can contain. */
export interface CatalogEntry {
  generator: GeneratorId;
  params: Record<string, number>;
  radius: number;
}

export interface SectorSpec {
  id: string;
  name: string;
  seed: string;
  radius: number;
  units: { id: string; kind: UnitKind; name: string; pos: Vec3 }[];
  catalog: CatalogEntry[];
  /** Nothing spawns closer than this to the origin (the fleet's start). */
  clearZone: number;
  /** Minimum distance between any two anomalies. */
  separation: number;
}

const DESIGNATIONS = ['α', 'β', 'γ', 'δ', 'ε', 'ζ', 'η', 'θ', 'ι', 'κ', 'λ', 'μ'];
const LANDMARK_KINDS: Landmark['kind'][] = ['lattice', 'ring', 'nebula'];

/** Uniform point inside a ball (rejection-free: direction × radius·∛u). */
function pointInBall(rng: Rng, radius: number): Vec3 {
  const u = rng.range(-1, 1);
  const th = rng.range(0, Math.PI * 2);
  const s = Math.sqrt(1 - u * u);
  const r = radius * Math.cbrt(rng.next());
  return [r * s * Math.cos(th), r * u, r * s * Math.sin(th)];
}

function pointOnShell(rng: Rng, r0: number, r1: number): Vec3 {
  const u = rng.range(-1, 1);
  const th = rng.range(0, Math.PI * 2);
  const s = Math.sqrt(1 - u * u);
  const r = rng.range(r0, r1);
  return [r * s * Math.cos(th), r * u, r * s * Math.sin(th)];
}

/**
 * Seeded sector layout: every catalog entry becomes one anomaly somewhere in the full 3D
 * ball (no preferred plane), plus distant landmarks for orientation. Same seed, same sector.
 */
export function generateSector(spec: SectorSpec): SectorDef {
  const rng = forkRng(spec.seed, 'sector');
  // Shuffle which object goes where.
  const order = spec.catalog.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const anomalies: AnomalyDef[] = [];
  for (const [k, ci] of order.entries()) {
    const entry = spec.catalog[ci];
    let pos: Vec3 = [0, 0, 0];
    for (let attempt = 0; attempt < 500; attempt++) {
      pos = pointInBall(rng, spec.radius - entry.radius);
      if (len3(pos) < spec.clearZone) continue;
      if (anomalies.some((a) => dist3(a.pos, pos) < spec.separation)) continue;
      break;
    }
    anomalies.push({
      id: `an-${k + 1}`,
      designation: `Anomaly ${DESIGNATIONS[k] ?? k + 1}`,
      generator: entry.generator,
      params: { ...entry.params },
      pos: pos.map((x) => round(x, 1)) as Vec3,
      radius: entry.radius,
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
  };
}
