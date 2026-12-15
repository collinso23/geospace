// The words the game builds its sentences from, in one place (design/GAME_01_SCRUB_UNIFY_PLAN.md), so
// a list or a name reads the same way wherever it is shown.

/** "a", "a and b", "a, b and c". */
export function andList(items: readonly string[]): string {
  return items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : (items[0] ?? '');
}

/** The first letter a capital: the start of a sentence. */
export const upperFirst = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** "a Miner", "an Anchor". */
export const aOrAn = (name: string): string => `a${/^[aeiou]/i.test(name) ? 'n' : ''} ${name}`;

/** "once", "twice", "3 times". */
export const timesWord = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
