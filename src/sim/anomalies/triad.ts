import { integrate, type Deriv } from '../math/integrate';
import { meanOf } from '../math/linalg';
import { distN } from '../math/vec';
import type { AnomalyModel, StructureShape } from './spec';

// Triad flows: polynomial flows whose quadratic terms only trade energy between parts, three at a
// time, while each part is damped by its own size and driven by its own drive. It is the shape of
// the fluid and weather models (Lorenz 1963, Obukhov's hydrodynamic-type systems), and Lorenz-96 is
// one: every cyclic triad (p, p+1, p+2) with numbers (0, 1, −1). Because the quadratic terms only
// trade energy, d½|x|²/dt = −|x|² + F·x, so every one stays bounded: the energy can't grow past
// what the drive feeds in.

const MAX_H = 0.01;
/** Model time it runs before its trail begins, to settle onto what it does. */
const SPIN_UP = 50;
export const TRIAD_HISTORY = 600;
const PARTS = 64;

/** Every triad i<j<k of d parts, numbered from 1, in order. */
export function triadsOf(d: number): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let i = 1; i <= d; i++) for (let j = i + 1; j <= d; j++) for (let k = j + 1; k <= d; k++) out.push([i, j, k]);
  return out;
}

/** Every pair i<j of d parts, numbered from 1, in order. */
export function pairsOf(d: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 1; i <= d; i++) for (let j = i + 1; j <= d; j++) out.push([i, j]);
  return out;
}

/** A triad's first (a) or second (b) number in a body's params: `t123a`. */
export const triadKey = (t: readonly number[], which: 'a' | 'b') => `t${t.join('')}${which}`;
/** A turning pair's number: `w12`. */
export const pairKey = (p: readonly number[]) => `w${p.join('')}`;
/** A part's drive: `F1`. */
export const driveKey = (i: number) => `F${i}`;

/** A triad flow's rule, from a body's numbers. Parts are numbered from 0 here. */
export interface TriadRule {
  d: number;
  /** Each triad's parts and its three numbers, which sum to zero: part i gains a·xⱼxₖ, j gains b·xᵢxₖ, k gains c·xᵢxⱼ. */
  triads: { parts: [number, number, number]; coef: [number, number, number] }[];
  /** Each turning pair and its number: part i gains w·xⱼ, part j loses w·xᵢ (a rotation, so it only trades energy too). */
  turning: { parts: [number, number]; w: number }[];
  drive: number[];
}

/** The rule a body's numbers make (missing numbers are 0). */
export function triadRule(params: Record<string, number>): TriadRule {
  const d = params.dims ?? 4;
  const triads = triadsOf(d)
    .map((t) => {
      const a = params[triadKey(t, 'a')] ?? 0;
      const b = params[triadKey(t, 'b')] ?? 0;
      return { parts: t.map((i) => i - 1) as [number, number, number], coef: [a, b, -a - b] as [number, number, number] };
    })
    .filter((t) => t.coef[0] !== 0 || t.coef[1] !== 0);
  const turning = pairsOf(d)
    .map((p) => ({ parts: p.map((i) => i - 1) as [number, number], w: params[pairKey(p)] ?? 0 }))
    .filter((p) => p.w !== 0);
  const drive = Array.from({ length: d }, (_, i) => params[driveKey(i + 1)] ?? 0);
  return { d, triads, turning, drive };
}

/** dxᵢ/dt = Fᵢ − xᵢ + its triads' terms + its turning terms. */
export function triadDeriv(r: TriadRule): Deriv {
  const n = r.d;
  // Flat arrays and plain loops: it runs millions of times when a world draws its flows.
  const nt = r.triads.length;
  const nw = r.turning.length;
  const TI = new Int32Array(nt * 3);
  const TC = new Float64Array(nt * 3);
  r.triads.forEach((t, q) => {
    TI.set(t.parts, q * 3);
    TC.set(t.coef, q * 3);
  });
  const WI = new Int32Array(nw * 2);
  const WC = new Float64Array(nw);
  r.turning.forEach((p, q) => {
    WI.set(p.parts, q * 2);
    WC[q] = p.w;
  });
  const F = Float64Array.from(r.drive);
  return (x: number[]): number[] => {
    const out = new Array<number>(n);
    for (let i = 0; i < n; i++) out[i] = F[i] - x[i];
    for (let o = 0; o < nt * 3; o += 3) {
      const i = TI[o], j = TI[o + 1], k = TI[o + 2];
      const xi = x[i], xj = x[j], xk = x[k];
      out[i] += TC[o] * xj * xk;
      out[j] += TC[o + 1] * xi * xk;
      out[k] += TC[o + 2] * xi * xj;
    }
    for (let q = 0; q < nw; q++) {
      const i = WI[2 * q], j = WI[2 * q + 1], w = WC[q];
      out[i] += w * x[j];
      out[j] -= w * x[i];
    }
    return out;
  };
}

/** A flow in Rᵈ made by a triad rule. Its body is the recent trail of its state. */
export class TriadFlow implements AnomalyModel {
  readonly n: number;
  readonly timeScale: number;
  center: number[];
  scale: number;
  private x: number[];
  private history: number[][];
  private readonly f: Deriv;

  constructor(
    private readonly rule: TriadRule,
    pace: number,
    seedState?: number[],
    spinUp = true,
  ) {
    this.n = rule.d;
    this.timeScale = pace;
    this.f = triadDeriv(rule);
    // It starts at the middle of where its energy can reach (half its drive), nudged off it by a
    // fixed, uneven amount: the same numbers always make the same flow.
    this.x = seedState ? seedState.slice() : rule.drive.map((F, i) => 0.5 * F + 0.1 * (i + 1));
    this.history = [];
    this.center = new Array<number>(this.n).fill(0);
    this.scale = 1;
    if (spinUp) {
      // Settle onto what it does, then pre-fill the visible trail so the object has a body from tick 0.
      this.x = integrate(this.f, this.x, SPIN_UP, MAX_H);
      const tickModelDt = 0.1 * pace;
      for (let k = 0; k < TRIAD_HISTORY; k++) {
        this.x = integrate(this.f, this.x, tickModelDt, MAX_H);
        this.history.push(this.x.slice());
      }
      this.center = meanOf(this.history);
      // A flow that has come to rest has no spread at all: never divide by zero.
      this.scale = Math.max(1e-30, ...this.history.map((p) => distN(p, this.center)));
    }
  }

  advance(gameDt: number): void {
    this.stepModel(gameDt * this.timeScale);
    this.history.push(this.x.slice());
    if (this.history.length > TRIAD_HISTORY) this.history.shift();
  }

  stepModel(dt: number): void {
    this.x = integrate(this.f, this.x, dt, MAX_H);
  }

  state(): number[] {
    return this.x.slice();
  }

  setState(s: number[]): void {
    this.x = s.slice();
  }

  takeMotion(from: AnomalyModel): void {
    if (!(from instanceof TriadFlow) || from.n !== this.n) throw new Error('takeMotion: another kind of flow');
    this.x = from.x.slice();
    this.history = from.history.map((p) => p.slice());
  }

  clone(): TriadFlow {
    const c = new TriadFlow(this.rule, this.timeScale, this.x, false);
    c.center = this.center;
    c.scale = this.scale;
    return c;
  }

  cloud(): number[][] {
    return this.history;
  }

  parts(): number[][] {
    return this.history.slice(-PARTS).map((p) => p.slice());
  }

  structure(): StructureShape {
    return { kind: 'continuous', trail: this.history };
  }

  observable(): number[] {
    return this.x.slice();
  }

  /**
   * Driven and damped, so its energy rises and falls. The mean of ½|ẋ|² over its body (the last
   * parts of its trail), in its own units (its body has size 1) per game second squared.
   */
  energy(): number {
    const body = this.history.length ? this.history.slice(-PARTS) : [this.x];
    let sum = 0;
    for (const p of body) sum += 0.5 * this.f(p).reduce((s, v) => s + v * v, 0);
    return (sum / body.length) * this.timeScale * this.timeScale / (this.scale * this.scale);
  }
}
