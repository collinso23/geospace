import { familyOf, numbersInUse, ruleLabel, ruleProblem } from './ruleFamilies';

// The force lab's motion rates (dev only): which of a body's numbers only set how fast it moves, so
// a change keeps its place in its motion. Shared by the lab's Selected panel and the host.

/** Why these new rates can't be set (a number that isn't a rate, or a value the family can't use); null if they can. */
export function rateProblem(generator: string, params: Record<string, number>, rates: Record<string, number>): string | null {
  // A rule family's body: only its rate numbers keep its place, and the family must take the result.
  const family = familyOf(generator);
  if (family) {
    const inUse = numbersInUse(family, params);
    for (const key of Object.keys(rates)) {
      const x = inUse.find((n) => n.key === key);
      if (!x?.rate) return `${x?.label ?? key} is not one of its motion's rates: changing it makes another object`;
    }
    return Object.keys(rates).length ? ruleProblem(generator, { ...params, ...rates }) : 'no rates given';
  }
  return `${generator} is not a rule family`;
}

/** A body in plain words: what its rule makes with its numbers. */
export function kindLabel(e: { generator: string; params: Record<string, number> }): string {
  return familyOf(e.generator) ? ruleLabel(e.generator, e.params) : e.generator;
}

/** One full turn at this rate (radians a second), in words: "27.3 s" or "12.5 min". */
export function turnTime(radPerSecond: number): string {
  const s = (2 * Math.PI) / radPerSecond;
  return s < 600 ? `${s.toFixed(1)} s` : `${(s / 60).toFixed(1)} min`;
}
