import { integrate } from '../math/integrate';
import { LORENZ96_HISTORY } from './lorenz96';
import type { AnomalyModel, StructureShape } from './spec';
import { sin, cos } from '../math/strict';

// The Coupled rhythms rule family (force lab, dev only): k rhythms, each nudged toward the others
// (the Kuramoto model, 1975):
//   dθᵢ/dt = ωᵢ + (K/k) Σⱼ sin(θⱼ − θᵢ)
// Each rhythm turns in a plane of its own, (cos θᵢ, sin θᵢ), so the body lives in 2k dimensions.
// Nothing about the outcome is chosen: weakly coupled, the rhythms never fall in step and the path
// winds round a torus without repeating, across all 2k directions; coupled harder than their
// difference, they lock to one rhythm and the path is a single circle in one plane, which repeats
// and spans only 2. Two rhythms lock exactly when K ≥ |ω₁ − ω₂|.

const PARTS = 64;
const MAX_H = 0.05;

export function rhythmsDeriv(rates: readonly number[], K: number) {
  const k = rates.length;
  return (theta: number[]): number[] =>
    theta.map((ti, i) => {
      let pull = 0;
      for (let j = 0; j < k; j++) if (j !== i) pull += sin(theta[j] - ti);
      return rates[i] + (K / k) * pull;
    });
}

export class CoupledRhythms implements AnomalyModel {
  readonly n: number;
  readonly timeScale = 1;
  /** Every point sits √k from the centre (k unit circles), whatever the rhythms do. */
  readonly center: number[];
  readonly scale: number;
  private theta: number[];
  private history: number[][] = [];
  /** The phases behind the body's last parts, for the energy of its motion. */
  private recent: number[][] = [];
  private readonly f: (x: number[]) => number[];

  constructor(
    private readonly rates: readonly number[],
    private readonly K: number,
    phases: readonly number[],
    spinUp = true,
  ) {
    this.n = 2 * rates.length;
    this.center = new Array<number>(this.n).fill(0);
    this.scale = Math.sqrt(rates.length);
    this.f = rhythmsDeriv(rates, K);
    this.theta = phases.slice();
    // A body from tick 0: the path of its last minute, from where it starts.
    if (spinUp) for (let i = 0; i < LORENZ96_HISTORY; i++) this.advance(0.1);
  }

  /** Each rhythm as a point on a circle in a plane of its own. */
  private embed(theta: readonly number[]): number[] {
    return theta.flatMap((t) => [cos(t), sin(t)]);
  }

  advance(gameDt: number): void {
    this.stepModel(gameDt);
    this.history.push(this.embed(this.theta));
    this.recent.push(this.theta.slice());
    if (this.history.length > LORENZ96_HISTORY) this.history.shift();
    if (this.recent.length > PARTS) this.recent.shift();
  }

  stepModel(dt: number): void {
    this.theta = integrate(this.f, this.theta, dt, MAX_H);
  }

  state(): number[] {
    return this.theta.slice();
  }

  setState(s: number[]): void {
    this.theta = s.slice();
  }

  /** The phases now, as numbers anyone can read: what the lab's tests watch for locking. */
  phases(): number[] {
    return this.theta.slice();
  }

  takeMotion(from: AnomalyModel): void {
    if (!(from instanceof CoupledRhythms) || from.rates.length !== this.rates.length) throw new Error('takeMotion: another kind of flow');
    this.theta = from.theta.slice();
    this.history = from.history.map((p) => p.slice());
    this.recent = from.recent.map((p) => p.slice());
  }

  clone(): CoupledRhythms {
    return new CoupledRhythms(this.rates, this.K, this.theta, false);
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
    return this.embed(this.theta);
  }

  /**
   * The mean of ½|v|² over its body: each point moves at θ̇ᵢ round its own circle, so |v|² = Σ θ̇ᵢ².
   * Steady once the rhythms lock or settle into their drift; it shifts while they are falling in step.
   */
  energy(): number {
    const body = this.recent.length ? this.recent : [this.theta];
    let sum = 0;
    for (const t of body) sum += 0.5 * this.f(t).reduce((s, v) => s + v * v, 0);
    return sum / body.length / (this.scale * this.scale);
  }
}
