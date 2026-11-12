import type { Discovery } from '../../shared/protocol';

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

export function numberWord(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n >= 100) return String(n);
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** A short verse templated from the discovery's measured facts — never free-written. */
export function verseFor(d: Discovery): string[] {
  if (d.ruleId === 'regular-polytope') {
    const V = Number(d.facts['Vertices']);
    const epv = Number(d.facts['Edges per vertex']);
    const k = Number(d.facts['Dimension']);
    return [
      `${cap(numberWord(V))} vertices, each with ${numberWord(epv)} neighbours.`,
      `It turns through ${numberWord(k)} directions and loses nothing —`,
      'every shadow differs; every distance holds.',
    ];
  }
  if (d.ruleId === 'chaotic-flow') {
    const k = Number(d.facts['Ambient dimension']);
    const l = Number(d.facts['Largest Lyapunov exponent']);
    return [
      `${cap(numberWord(k))} quantities feed one another and never settle.`,
      `Two paths begun a hair apart part at ${l.toFixed(2)} per unit of time —`,
      'bounded, lawful, never the same twice.',
    ];
  }
  return [];
}
