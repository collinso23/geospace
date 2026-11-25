// Numbers in words the sim writes (events, readings, fixes), so the same on every machine: no locale
// data (`toLocaleString` may differ between engines), no approximated maths (build order step 10a).

/** 10^k exactly, for whole k from 0 to 22. */
const POW10 = [1, 10, 100, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15, 1e16, 1e17, 1e18, 1e19, 1e20, 1e21, 1e22];

/** Digits grouped by threes with commas, as en-US writes them (3500 → 3,500). */
function grouped(digits: string): string {
  let out = '';
  for (let i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ',';
    out += digits[i];
  }
  return out;
}

/** x with at most `places` decimals (trailing zeros dropped), its whole part grouped. */
function plain(x: number, places: number): string {
  let s = x.toFixed(places);
  if (places > 0) s = s.replace(/\.?0+$/, '');
  const negative = s.startsWith('-');
  if (negative) s = s.slice(1);
  const [whole, frac] = s.split('.');
  const out = grouped(whole) + (frac ? '.' + frac : '');
  return negative && out !== '0' ? '-' + out : out;
}

/** A pull in plain figures, units/s²: a few significant digits, never a power of ten (build order step 9b). */
export function fmtPull(x: number): string {
  return x >= 0.1 ? x.toFixed(2) : x >= 0.01 ? x.toFixed(3) : x.toFixed(4);
}

/** A whole number, grouped (3,500). */
export const fmtWhole = (x: number): string => plain(Math.round(x), 0);

/** A mass in plain digits: three significant figures, grouped (11,100; 56.5). */
export function fmtMass(m: number): string {
  if (m === 0) return '0';
  const a = Math.abs(m);
  // Its power of ten, ⌊log₁₀ a⌋, found against exact powers of ten.
  let e = 0;
  if (a >= 1) while (e < 22 && a >= POW10[e + 1]) e++;
  else while (e > -22 && a * POW10[-e] < 1) e--;
  const d = e - 2;
  if (d >= 0) return plain(Math.round(m / POW10[d]) * POW10[d], 0);
  return plain(Math.round(m * POW10[-d]) / POW10[-d], -d);
}
