import { normN } from '../math/vec';
import type { Rng } from '../rng';
import type { AnomalyModel, StructureShape } from './spec';
import { sin, cos, pow, hypot, sq } from '../math/strict';

// The Settling points rule family (force lab, dev only): P points on a sphere in d dimensions push
// each other apart (each pair with 1/rˢ), and slide until the pushing balances: the Thomson problem.
// The shape is not chosen; it settles in front of you. In 3D, 4 points become a tetrahedron, 6 an
// octahedron, 12 an icosahedron, but 5 settle into a triangular bipyramid (not a regular shape) and 8
// into a square antiprism (not a cube). With many points it can stop in a nearby arrangement that is
// not the best one: a real property of the rule. On top of the settling it turns rigidly, which never
// disturbs it, since turning keeps every distance.

/** Small steps of the push each tick (fixed, so it is the same every run). */
const SUBSTEPS = 10;
/** Pairs this close to the closest pair, relatively, count as edges. */
const EDGE_SHARE = 0.01;

export class SettlingPoints implements AnomalyModel {
  readonly n: number;
  readonly timeScale = 1;
  readonly center: number[];
  readonly scale = 1;
  private x: number[][];
  private theta1 = 0;
  private theta2 = 0;
  private edges: [number, number][] = [];
  /** How far each point slid in the last step, per second: the settling's own motion. */
  private slide = 0;

  constructor(
    private readonly count: number,
    readonly dims: number,
    private readonly push: number,
    private readonly rate: number,
    private readonly omega1: number,
    private readonly omega2: number,
    start: number[][] | Rng,
  ) {
    this.n = dims;
    this.center = new Array<number>(dims).fill(0);
    if (Array.isArray(start)) this.x = start.map((p) => p.slice());
    else {
      const rng = start;
      this.x = Array.from({ length: count }, () => {
        const p = Array.from({ length: dims }, () => rng.normal());
        const l = normN(p) || 1;
        return p.map((v) => v / l);
      });
    }
    this.findEdges();
  }

  /** One small slide of every point along its push, kept on the sphere. */
  private settleStep(dt: number): void {
    const P = this.x.length, d = this.dims, s = this.push;
    const force = this.x.map(() => new Array<number>(d).fill(0));
    for (let i = 0; i < P; i++)
      for (let j = i + 1; j < P; j++) {
        const diff = this.x[i].map((v, k) => v - this.x[j][k]);
        const r2 = Math.max(diff.reduce((acc, v) => acc + v * v, 0), 1e-12);
        const k = s / pow(r2, s / 2 + 1);
        for (let c = 0; c < d; c++) {
          force[i][c] += k * diff[c];
          force[j][c] -= k * diff[c];
        }
      }
    let moved = 0;
    this.x = this.x.map((p, i) => {
      const f = force[i];
      const along = f.reduce((acc, v, c) => acc + v * p[c], 0);
      // Only the push along the sphere moves it; divided by the count, so a step means the same for any P.
      const q = p.map((v, c) => v + (this.rate * dt * (f[c] - along * v)) / P);
      const l = normN(q);
      const out = q.map((v) => v / l);
      moved = Math.max(moved, hypot(...out.map((v, c) => v - p[c])));
      return out;
    });
    this.slide = moved / Math.max(dt, 1e-9);
  }

  /** Corners joined when they are (within 1%) as close as the closest pair. */
  private findEdges(): void {
    const P = this.x.length;
    const d2: number[][] = [];
    let min = Infinity;
    for (let i = 0; i < P; i++) {
      d2[i] = [];
      for (let j = i + 1; j < P; j++) {
        d2[i][j] = this.x[i].reduce((acc, v, k) => acc + sq(v - this.x[j][k]), 0);
        min = Math.min(min, d2[i][j]);
      }
    }
    const edges: [number, number][] = [];
    const limit = min * sq(1 + EDGE_SHARE);
    for (let i = 0; i < P; i++) for (let j = i + 1; j < P; j++) if (d2[i][j] <= limit) edges.push([i, j]);
    this.edges = edges;
  }

  private turned(): number[][] {
    const c1 = cos(this.theta1), s1 = sin(this.theta1);
    const c2 = cos(this.theta2), s2 = sin(this.theta2);
    const four = this.dims >= 4;
    return this.x.map((p) => {
      const v = p.slice();
      v[0] = c1 * p[0] - s1 * p[1];
      v[1] = s1 * p[0] + c1 * p[1];
      if (four) {
        v[2] = c2 * p[2] - s2 * p[3];
        v[3] = s2 * p[2] + c2 * p[3];
      }
      return v;
    });
  }

  advance(gameDt: number): void {
    this.stepModel(gameDt);
    this.findEdges();
  }

  stepModel(dt: number): void {
    const h = dt / SUBSTEPS;
    for (let k = 0; k < SUBSTEPS; k++) this.settleStep(h);
    this.theta1 += this.omega1 * dt;
    this.theta2 += this.omega2 * dt;
  }

  state(): number[] {
    return [this.theta1, this.theta2, ...this.x.flat()];
  }

  setState(s: number[]): void {
    this.theta1 = s[0];
    this.theta2 = s[1];
    this.x = this.x.map((_, i) => s.slice(2 + i * this.dims, 2 + (i + 1) * this.dims));
  }

  takeMotion(from: AnomalyModel): void {
    if (!(from instanceof SettlingPoints) || from.x.length !== this.x.length || from.dims !== this.dims) throw new Error('takeMotion: another kind of shape');
    this.setState(from.state());
    this.findEdges();
  }

  clone(): SettlingPoints {
    const c = new SettlingPoints(this.count, this.dims, this.push, this.rate, this.omega1, this.omega2, this.x);
    c.theta1 = this.theta1;
    c.theta2 = this.theta2;
    return c;
  }

  cloud(): number[][] {
    return this.turned();
  }

  parts(): number[][] {
    return this.turned();
  }

  structure(): StructureShape {
    return { kind: 'discrete', vertices: this.turned(), edges: this.edges };
  }

  observable(): number[] {
    return this.turned()[0];
  }

  partVelocities(): number[][] {
    const w1 = this.omega1, w2 = this.omega2, four = this.dims >= 4;
    return this.turned().map((v) => {
      const out = new Array<number>(this.dims).fill(0);
      out[0] = -w1 * v[1];
      out[1] = w1 * v[0];
      if (four) {
        out[2] = -w2 * v[3];
        out[3] = w2 * v[2];
      }
      return out;
    });
  }

  /** Its turning, as for any rigid shape, plus the last slide of its settling (small, and gone once settled). */
  energy(): number {
    const four = this.dims >= 4;
    const spin = this.x.reduce((acc, p) => acc + sq(this.omega1) * (sq(p[0]) + sq(p[1])) + (four ? sq(this.omega2) * (sq(p[2]) + sq(p[3])) : 0), 0) / this.x.length;
    return 0.5 * spin + 0.5 * this.slide * this.slide;
  }

  /** How far the points still slide per second (0 once settled). */
  settling(): number {
    return this.slide;
  }
}
