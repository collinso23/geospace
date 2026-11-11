import { normN } from '../math/vec';
import type { AnomalyModel, GeneratorReveal, StructureShape } from './spec';

export type PolytopeKind = '5-cell' | '16-cell' | 'tesseract' | '24-cell';

/** The 24 vertices of the 24-cell: all permutations of (±1, ±1, 0, 0). */
export function polytope24Vertices(): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < 4; i++)
    for (let j = i + 1; j < 4; j++)
      for (const si of [1, -1])
        for (const sj of [1, -1]) {
          const v = [0, 0, 0, 0];
          v[i] = si;
          v[j] = sj;
          out.push(v);
        }
  return out;
}

/** Regular simplex: e₀…e₄ in ℝ⁵, centred, expressed in an orthonormal (Helmert) basis of its 4D hyperplane. */
function simplex5(): number[][] {
  const basis = [1, 2, 3, 4].map((k) => {
    const h = new Array<number>(5).fill(0);
    for (let i = 0; i < k; i++) h[i] = 1;
    h[k] = -k;
    const l = normN(h);
    return h.map((x) => x / l);
  });
  return Array.from({ length: 5 }, (_, i) => {
    const p = new Array<number>(5).fill(-0.2);
    p[i] += 1;
    return basis.map((h) => h.reduce((s, x, j) => s + x * p[j], 0) * 2.5);
  });
}

export function polytopeVertices(kind: PolytopeKind): number[][] {
  switch (kind) {
    case '24-cell':
      return polytope24Vertices();
    case '16-cell':
      return [0, 1, 2, 3].flatMap((i) => [1, -1].map((s) => [0, 1, 2, 3].map((j) => (j === i ? s : 0))));
    case 'tesseract': {
      const out: number[][] = [];
      for (let m = 0; m < 16; m++) out.push([0, 1, 2, 3].map((b) => ((m >> b) & 1 ? 1 : -1)));
      return out;
    }
    case '5-cell':
      return simplex5();
  }
}

/** Edges of a regular polytope join the nearest pairs of vertices. */
export function polytopeEdges(vertices: number[][]): [number, number][] {
  const d2 = (a: number[], b: number[]) => a.reduce((s, x, k) => s + (x - b[k]) ** 2, 0);
  let min = Infinity;
  for (let a = 0; a < vertices.length; a++)
    for (let b = a + 1; b < vertices.length; b++) min = Math.min(min, d2(vertices[a], vertices[b]));
  const edges: [number, number][] = [];
  for (let a = 0; a < vertices.length; a++)
    for (let b = a + 1; b < vertices.length; b++) if (Math.abs(d2(vertices[a], vertices[b]) - min) < 1e-6) edges.push([a, b]);
  return edges;
}

/** @deprecated kept for the original oracle tests */
export const polytope24Edges = polytopeEdges;

/**
 * A rigid shape under a double rotation: angle θ₁ in the xy-plane and θ₂ in the zw-plane. A 3D shape
 * turns in its xy-plane only; any directions past the fourth stay still.
 */
export class RigidShape implements AnomalyModel {
  readonly n: number;
  readonly timeScale = 1;
  readonly center: number[];
  readonly scale: number;
  private theta1: number;
  private theta2: number;
  /** Rotational energy: the same at every angle, since each plane's turning keeps its radius. */
  private readonly spin: number;

  constructor(
    private readonly base: number[][],
    private readonly omega1: number,
    private readonly omega2: number,
    theta1 = 0,
    theta2 = 0,
    private readonly edges: [number, number][] = polytopeEdges(base),
  ) {
    this.n = base[0].length;
    this.center = new Array<number>(this.n).fill(0);
    this.scale = Math.max(...base.map(normN));
    this.theta1 = theta1;
    this.theta2 = theta2;
    const four = this.n >= 4;
    // A vertex (x, y, z, w) moves at ω₁ in the xy-plane and ω₂ in the zw-plane: |v|² = ω₁²(x²+y²) + ω₂²(z²+w²).
    const v2 = base.map((p) => omega1 * omega1 * (p[0] * p[0] + p[1] * p[1]) + (four ? omega2 * omega2 * (p[2] * p[2] + p[3] * p[3]) : 0));
    this.spin = (0.5 * v2.reduce((s, v) => s + v, 0)) / v2.length / (this.scale * this.scale);
  }

  energy(): number {
    return this.spin;
  }

  partVelocities(): number[][] {
    const w1 = this.omega1, w2 = this.omega2, four = this.n >= 4;
    return this.vertices().map((v) => {
      const out = new Array<number>(this.n).fill(0);
      out[0] = -w1 * v[1];
      out[1] = w1 * v[0];
      if (four) {
        out[2] = -w2 * v[3];
        out[3] = w2 * v[2];
      }
      return out;
    });
  }

  private vertices(): number[][] {
    const c1 = Math.cos(this.theta1), s1 = Math.sin(this.theta1);
    const c2 = Math.cos(this.theta2), s2 = Math.sin(this.theta2);
    const four = this.n >= 4;
    return this.base.map((p) => {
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
    this.stepModel(gameDt * this.timeScale);
  }

  stepModel(dt: number): void {
    this.theta1 += this.omega1 * dt;
    this.theta2 += this.omega2 * dt;
  }

  state(): number[] {
    return [this.theta1, this.theta2];
  }

  setState(s: number[]): void {
    this.theta1 = s[0];
    this.theta2 = s[1];
  }

  /** Its angles in both planes (a rigid shape has no trail). */
  takeMotion(from: AnomalyModel): void {
    this.setState(from.state());
  }

  /** The same shape at the same angles (its corners and edges never change, so they are shared). */
  clone(): this {
    return Object.assign(Object.create(Object.getPrototypeOf(this)) as this, this);
  }

  cloud(): number[][] {
    return this.vertices();
  }

  parts(): number[][] {
    return this.vertices();
  }

  structure(): StructureShape {
    return { kind: 'discrete', vertices: this.vertices(), edges: this.edges };
  }

  observable(): number[] {
    return this.vertices()[0];
  }
}

/** A rigid regular 4-polytope under a double rotation: angle θ₁ in the xy-plane, θ₂ in the zw-plane. */
export class RegularPolytope extends RigidShape {
  constructor(
    readonly kind: PolytopeKind,
    omega1: number,
    omega2: number,
    theta1 = 0,
    theta2 = 0,
  ) {
    super(polytopeVertices(kind), omega1, omega2, theta1, theta2);
  }
}

/** The original prototype-1 object, kept as a named shorthand. */
export class Polytope24 extends RegularPolytope {
  constructor(omega1: number, omega2: number, theta1 = 0, theta2 = 0) {
    super('24-cell', omega1, omega2, theta1, theta2);
  }
}

const REVEALS: Record<PolytopeKind, GeneratorReveal> = {
  '5-cell': { label: '5-cell (pentachoron)', equation: 'the regular 4-simplex: five points, each joined to all the others; double rotation in the xy- and zw-planes' },
  '16-cell': { label: '16-cell (hexadecachoron)', equation: 'vertices ±eᵢ: the 4D cross-polytope; double rotation in the xy- and zw-planes' },
  tesseract: { label: 'tesseract (8-cell)', equation: 'vertices (±1, ±1, ±1, ±1): the 4D cube; double rotation in the xy- and zw-planes' },
  '24-cell': { label: '24-cell (icositetrachoron)', equation: 'vertices: all permutations of (±1, ±1, 0, 0); double rotation in the xy- and zw-planes' },
};

export const polytopeReveal = (kind: PolytopeKind): GeneratorReveal => REVEALS[kind];
export const POLYTOPE24_REVEAL = REVEALS['24-cell'];
