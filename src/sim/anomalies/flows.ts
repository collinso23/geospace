import { meanOf } from '../math/linalg';
import { distN } from '../math/vec';
import { LORENZ96_HISTORY } from './lorenz96';
import type { AnomalyModel, GeneratorReveal, StructureShape } from './spec';

const PARTS = 64;

/**
 * A calm flow traced in ℝ⁵ by phase angles that advance at constant rates. Its body is the
 * recent trail. With incommensurate rates it never repeats (quasi-periodic); with
 * commensurate rates it closes into a loop (periodic). Either way nothing diverges: λ = 0.
 */
abstract class PhaseFlow implements AnomalyModel {
  readonly timeScale = 1;
  center: number[];
  scale = 1;
  protected phase: number[];
  private history: number[][] = [];
  private motionEnergy: number | null = null;

  constructor(readonly n: number, protected readonly rates: number[], phase?: number[]) {
    this.center = new Array<number>(n).fill(0);
    this.phase = phase ? phase.slice() : rates.map(() => 0);
  }

  /** Pre-fill the visible trail. Subclasses call this once their own fields are set. */
  protected spinUp(): void {
    for (let k = 0; k < LORENZ96_HISTORY; k++) {
      this.stepModel(0.1);
      this.history.push(this.embed(this.phase));
    }
    this.center = meanOf(this.history);
    this.scale = Math.max(...this.history.map((p) => distN(p, this.center)));
  }

  /** Map phases to a point in ℝ⁵ (non-linear, so the body spans all five directions). */
  protected abstract embed(phase: number[]): number[];
  abstract clone(): AnomalyModel;

  protected copyInto<T extends PhaseFlow>(c: T): T {
    c.center = this.center;
    c.scale = this.scale;
    return c;
  }

  advance(gameDt: number): void {
    this.stepModel(gameDt * this.timeScale);
    this.history.push(this.embed(this.phase));
    if (this.history.length > LORENZ96_HISTORY) this.history.shift();
  }

  stepModel(dt: number): void {
    this.phase = this.phase.map((p, i) => p + this.rates[i] * dt);
  }

  state(): number[] {
    return this.phase.slice();
  }

  setState(s: number[]): void {
    this.phase = s.slice();
  }

  takeMotion(from: AnomalyModel): void {
    if (!(from instanceof PhaseFlow)) throw new Error('takeMotion: another kind of flow');
    this.phase = from.phase.slice();
    this.history = from.history.map((p) => p.slice());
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
    return this.embed(this.phase);
  }

  /**
   * Its motion conserves energy, so this is the mean over its whole motion: the whole loop, or
   * the whole torus (a never-repeating flow covers it evenly, so its long-run mean is the torus
   * mean). Velocity by a central difference along the flow.
   */
  energy(): number {
    if (this.motionEnergy !== null) return this.motionEnergy;
    const k = this.rates.length;
    const steps = k === 1 ? 720 : 72;
    const h = 1e-4;
    let sum = 0, count = 0;
    const at = (angles: number[]) => {
      const p = this.embed(angles.map((a, i) => a + this.rates[i] * h));
      const q = this.embed(angles.map((a, i) => a - this.rates[i] * h));
      sum += 0.5 * p.reduce((s, x, j) => s + ((x - q[j]) / (2 * h)) ** 2, 0);
      count++;
    };
    for (let i = 0; i < steps; i++) {
      const a = (2 * Math.PI * i) / steps;
      if (k === 1) at([a]);
      else for (let j = 0; j < steps; j++) at([a, (2 * Math.PI * j) / steps]);
    }
    this.motionEnergy = (sum / count) * this.timeScale * this.timeScale / (this.scale * this.scale);
    return this.motionEnergy;
  }
}

/**
 * Two incommensurate rotations wound on a torus and lifted into ℝ⁵. Never repeats.
 * With `faint` > 0 it is lifted into ℝ⁶ by one more, very small, direction — a sixth
 * dimension that only a sensitive scan can tell from noise.
 */
export class TorusFlow extends PhaseFlow {
  constructor(private readonly w1: number, private readonly w2: number, private readonly faint = 0, phase?: number[], spinUp = true) {
    super(faint > 0 ? 6 : 5, [w1, w2], phase);
    if (spinUp) this.spinUp();
  }

  protected embed([a, b]: number[]): number[] {
    const R = 2 + Math.cos(b);
    const p = [R * Math.cos(a), R * Math.sin(a), Math.sin(b), 0.8 * Math.cos(a + b), 0.7 * Math.sin(2 * b - a)];
    if (this.faint > 0) p.push(this.faint * Math.sin(3 * a - b));
    return p;
  }

  clone(): TorusFlow {
    return this.copyInto(new TorusFlow(this.w1, this.w2, this.faint, this.phase, false));
  }
}

/** A single closed knotted loop in ℝ⁵ with period 2π/ω. Repeats exactly. */
export class PeriodicOrbit extends PhaseFlow {
  constructor(private readonly omega: number, phase?: number[], spinUp = true) {
    super(5, [omega], phase);
    if (spinUp) this.spinUp();
  }

  protected embed([t]: number[]): number[] {
    const R = 2 + Math.cos(3 * t);
    return [R * Math.cos(2 * t), R * Math.sin(2 * t), Math.sin(3 * t), 0.8 * Math.cos(5 * t), 0.7 * Math.sin(t)];
  }

  clone(): PeriodicOrbit {
    return this.copyInto(new PeriodicOrbit(this.omega, this.phase, false));
  }
}

export const TORUS_REVEAL: GeneratorReveal = {
  label: 'quasi-periodic flow on a 2-torus',
  equation: 'θ̇₁ = ω₁, θ̇₂ = ω₂ with ω₂/ω₁ irrational, wound on a torus and lifted into ℝ⁵',
};

export const ORBIT_REVEAL: GeneratorReveal = {
  label: 'periodic orbit (a (2,3) torus knot lifted into ℝ⁵)',
  equation: 'θ̇ = ω: one closed loop, period 2π/ω, traced again and again',
};
