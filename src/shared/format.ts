/** A whole number, grouped (3,500). */
export const fmtWhole = (x: number): string => Math.round(x).toLocaleString('en-US');

/** A mass in plain digits: three significant figures, grouped (11,100; 56.5). */
export function fmtMass(m: number): string {
  if (m === 0) return '0';
  const p = 10 ** (Math.floor(Math.log10(Math.abs(m))) - 2);
  const v = Math.round(m / p) * p;
  return v.toLocaleString('en-US', { maximumFractionDigits: Math.max(0, -Math.floor(Math.log10(p))) });
}
