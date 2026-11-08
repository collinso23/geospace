// How the force lab's panels write a number (dev only).

/**
 * `d` decimals, or powers of ten when that would hide the number: 1000 and over ("2.75e+4"), or too
 * small for `d` decimals to show ("7.5e-7", never "0.00"). Exactly 0 stays "0.00".
 */
export function fmt(x: number, d = 2): string {
  const a = Math.abs(x);
  if (a >= 1000) return x.toExponential(2);
  if (a > 0 && a < 10 ** -d) return x.toExponential(1);
  return x.toFixed(d);
}
