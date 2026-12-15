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

/** "half", "a quarter", "a tenth": a share in words where it has a short one, else the number. */
export function shareWord(x: number): string {
  const words: Record<string, string> = { '0.5': 'half', '0.25': 'a quarter', '0.75': 'three quarters', '0.1': 'a tenth', '0.2': 'a fifth' };
  return words[String(x)] ?? String(x);
}

/** "30 s", "1 minute", "4 minutes", "2 min 30 s", "1 hour". */
export function durationWords(seconds: number): string {
  const s = Math.round(seconds);
  if (s < 60) return `${s} s`;
  if (s % 3600 === 0) return `${s / 3600} hour${s === 3600 ? '' : 's'}`;
  if (s % 60 === 0) return `${s / 60} minute${s === 60 ? '' : 's'}`;
  return `${Math.floor(s / 60)} min ${s % 60} s`;
}

/** "minute", "2 minutes", "30 s": how often, after "every". */
export function everyWords(seconds: number): string {
  const s = Math.round(seconds);
  if (s === 1) return 'second';
  const d = durationWords(s);
  return d.startsWith('1 ') ? d.slice(2) : d;
}

/** "once", "twice", "3 times". */
export const timesWord = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
