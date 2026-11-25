import type { Vec3 } from '../../shared/protocol';
import { powInt, POW10 } from './strict';

export const add3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale3 = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot3 = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len3 = (a: Vec3): number => Math.sqrt(dot3(a, a));
export const dist3 = (a: Vec3, b: Vec3): number => len3(sub3(a, b));
export const cross3 = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export function norm3(a: Vec3, fallback: Vec3 = [0, 0, 1]): Vec3 {
  const l = len3(a);
  return l > 1e-9 ? scale3(a, 1 / l) : fallback;
}

export const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

// ---- n-dimensional

export function subN(a: number[], b: number[]): number[] {
  return a.map((x, i) => x - (b[i] ?? 0));
}

export function normN(a: number[]): number {
  let s = 0;
  for (const x of a) s += x * x;
  return Math.sqrt(s);
}

export function distN(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    s += d * d;
  }
  return Math.sqrt(s);
}

export const round = (x: number, places = 3): number => {
  // An exact power of ten (src/sim/math/strict.ts), not `10 ** places`, which engines may round apart.
  const k = POW10[places] ?? powInt(10, places);
  return Math.round(x * k) / k;
};
