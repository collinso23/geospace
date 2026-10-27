export type Deriv = (x: number[]) => number[];

/** One classical Runge–Kutta step. */
export function rk4(f: Deriv, x: number[], h: number): number[] {
  const k1 = f(x);
  const k2 = f(x.map((v, i) => v + 0.5 * h * k1[i]));
  const k3 = f(x.map((v, i) => v + 0.5 * h * k2[i]));
  const k4 = f(x.map((v, i) => v + h * k3[i]));
  return x.map((v, i) => v + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

/** Integrate over `dt` with sub-steps no larger than `maxH`. */
export function integrate(f: Deriv, x: number[], dt: number, maxH: number): number[] {
  const steps = Math.max(1, Math.ceil(dt / maxH - 1e-9));
  const h = dt / steps;
  let y = x;
  for (let s = 0; s < steps; s++) y = rk4(f, y, h);
  return y;
}
