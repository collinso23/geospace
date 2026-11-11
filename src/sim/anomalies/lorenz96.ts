import { integrate } from '../math/integrate';
import { meanOf } from '../math/linalg';
import { distN } from '../math/vec';
import type { AnomalyModel, GeneratorReveal, StructureShape } from './spec';

const MAX_H = 0.01;
export const LORENZ96_HISTORY = 600;
const PARTS = 64;

/** dxᵢ/dt = (xᵢ₊₁ − xᵢ₋₂)·xᵢ₋₁ − xᵢ + F, indices cyclic. */
export function lorenz96Deriv(F: number) {
  return (x: number[]): number[] => {
    const n = x.length;
    const out = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      out[i] = (x[(i + 1) % n] - x[(i - 2 + n) % n]) * x[(i - 1 + n) % n] - x[i] + F;
    }
    return out;
  };
}

/** A chaotic flow in Rᴺ. Its body is the recent trail of its state. */
export class Lorenz96 implements AnomalyModel {
  readonly n: number;
  readonly timeScale: number;
  center: number[];
  scale: number;
  private x: number[];
  private history: number[][];
  private readonly f: (x: number[]) => number[];

  constructor(
    private readonly N: number,
    private readonly F: number,
    timeScale: number,
    seedState?: number[],
    spinUp = true,
  ) {
    this.n = N;
    this.timeScale = timeScale;
    this.f = lorenz96Deriv(F);
    this.x = seedState ? seedState.slice() : Array.from({ length: N }, (_, i) => (i === 0 ? F + 0.01 : F));
    this.history = [];
    this.center = new Array<number>(N).fill(0);
    this.scale = 1;
    if (spinUp) {
      // Settle onto the attractor, then pre-fill the visible trail so the object has a body from tick 0.
      this.x = integrate(this.f, this.x, 50, MAX_H);
      const tickModelDt = 0.1 * timeScale;
      for (let k = 0; k < LORENZ96_HISTORY; k++) {
        this.x = integrate(this.f, this.x, tickModelDt, MAX_H);
        this.history.push(this.x.slice());
      }
      this.center = meanOf(this.history);
      // A ring that has come to rest has no spread at all: never divide by zero (no catalogue flow comes near).
      this.scale = Math.max(1e-30, ...this.history.map((p) => distN(p, this.center)));
    }
  }

  advance(gameDt: number): void {
    this.stepModel(gameDt * this.timeScale);
    this.history.push(this.x.slice());
    if (this.history.length > LORENZ96_HISTORY) this.history.shift();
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
    if (!(from instanceof Lorenz96)) throw new Error('takeMotion: another kind of flow');
    this.x = from.x.slice();
    this.history = from.history.map((p) => p.slice());
  }

  clone(): Lorenz96 {
    const c = new Lorenz96(this.N, this.F, this.timeScale, this.x, false);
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
   * Forced and damped (an open system: F feeds it, the −xᵢ term drains it), so its energy rises
   * and falls. The mean of ½|ẋ|² over its body (the last parts of its trail), in game time.
   */
  energy(): number {
    const body = this.history.length ? this.history.slice(-PARTS) : [this.x];
    let sum = 0;
    for (const p of body) sum += 0.5 * this.f(p).reduce((s, v) => s + v * v, 0);
    return (sum / body.length) * this.timeScale * this.timeScale / (this.scale * this.scale);
  }
}

export const LORENZ96_REVEAL: GeneratorReveal = {
  label: 'Lorenz-96',
  equation: 'dxᵢ/dt = (xᵢ₊₁ − xᵢ₋₂)·xᵢ₋₁ − xᵢ + F   (i cyclic)',
};
