import type { AnomalyModel, GeneratorReveal, StructureShape } from './spec';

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

/** Edges join vertices at distance √2 (the edge length equals the circumradius). */
export function polytope24Edges(vertices: number[][]): [number, number][] {
  const edges: [number, number][] = [];
  for (let a = 0; a < vertices.length; a++)
    for (let b = a + 1; b < vertices.length; b++) {
      let d2 = 0;
      for (let k = 0; k < 4; k++) d2 += (vertices[a][k] - vertices[b][k]) ** 2;
      if (Math.abs(d2 - 2) < 1e-9) edges.push([a, b]);
    }
  return edges;
}

const BASE = polytope24Vertices();
const EDGES = polytope24Edges(BASE);

/** A rigid 24-cell under a double rotation: angle θ₁ in the xy-plane, θ₂ in the zw-plane. */
export class Polytope24 implements AnomalyModel {
  readonly n = 4;
  readonly timeScale = 1;
  readonly center = [0, 0, 0, 0];
  readonly scale = Math.SQRT2;
  private theta1: number;
  private theta2: number;

  constructor(private readonly omega1: number, private readonly omega2: number, theta1 = 0, theta2 = 0) {
    this.theta1 = theta1;
    this.theta2 = theta2;
  }

  private vertices(): number[][] {
    const c1 = Math.cos(this.theta1), s1 = Math.sin(this.theta1);
    const c2 = Math.cos(this.theta2), s2 = Math.sin(this.theta2);
    return BASE.map(([x, y, z, w]) => [c1 * x - s1 * y, s1 * x + c1 * y, c2 * z - s2 * w, s2 * z + c2 * w]);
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

  clone(): Polytope24 {
    return new Polytope24(this.omega1, this.omega2, this.theta1, this.theta2);
  }

  cloud(): number[][] {
    return this.vertices();
  }

  parts(): number[][] {
    return this.vertices();
  }

  structure(): StructureShape {
    return { kind: 'discrete', vertices: this.vertices(), edges: EDGES };
  }

  observable(): number[] {
    return this.vertices()[0];
  }
}

export const POLYTOPE24_REVEAL: GeneratorReveal = {
  label: '24-cell (icositetrachoron)',
  equation: 'vertices: all permutations of (±1, ±1, 0, 0); double rotation in the xy- and zw-planes',
};
