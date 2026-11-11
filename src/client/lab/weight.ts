import { CATALOG_P2 } from '../../content/catalog';
import { familyOf } from '../../sim/ruleFamilies';

// What an anomaly weighs, in the force lab's terms: against its kind at catalogue size. The game's
// rule is weight = mass scale × size³ × the energy of its own motion, so a factor on weight is a
// cube root on size (dev only).

/** Its kind at catalogue size: the catalogue entry with its generator (and its N, for flows of several sizes). */
export function catalogueSize(generator: string, params: Record<string, number>): number | null {
  const family = familyOf(generator);
  if (family) return family.radius;
  const kinds = CATALOG_P2.filter((e) => e.generator === generator);
  return (kinds.find((e) => e.params.N === params.N) ?? kinds[0])?.radius ?? null;
}

/** What an anomaly weighs against its kind at catalogue size (weight goes as size³). */
export function weightFactor(a: { generator: string; params: Record<string, number>; radius: number; size?: number }): number {
  const size = a.size ?? a.radius;
  return (size / (catalogueSize(a.generator, a.params) ?? size)) ** 3;
}
