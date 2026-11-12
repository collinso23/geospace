import { SECTOR_01_RECIPE } from '../../content/recipes';
import { recipeEntryFor } from '../../sim/recipe';
import { familyOf } from '../../sim/ruleFamilies';

// What an anomaly weighs, in the force lab's terms: against its standard size. The game's rule is
// weight = mass scale × size³ × the energy of its own motion, so a factor on weight is a cube root
// on size (dev only).

/** Its standard size: the sector recipe's, when it is one of the recipe's objects, else its family's. */
export function standardSize(generator: string, params: Record<string, number>): number | null {
  return recipeEntryFor(SECTOR_01_RECIPE, generator, params)?.entry.radius ?? familyOf(generator)?.radius ?? null;
}

/** What an anomaly weighs against its standard size (weight goes as size³). */
export function weightFactor(a: { generator: string; params: Record<string, number>; radius: number; size?: number }): number {
  const size = a.size ?? a.radius;
  return (size / (standardSize(a.generator, a.params) ?? size)) ** 3;
}
