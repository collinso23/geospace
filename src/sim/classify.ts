import type { Evidence } from '../shared/protocol';

// Rules decide. Classification is a deterministic function of evidence, never of the
// hidden spec: the same evidence always yields the same verdict, for every player.

export const CONFIDENCE_THRESHOLD = 0.6;

interface Polytope4 {
  name: string;
  schlafli: string;
  V: number;
  E: number;
  F: number;
  C: number;
}

/** The six convex regular 4-polytopes, keyed by vertex count. */
const REGULAR_4_POLYTOPES: Record<number, Polytope4> = {
  5: { name: '5-cell', schlafli: '{3,3,3}', V: 5, E: 10, F: 10, C: 5 },
  8: { name: '16-cell', schlafli: '{3,3,4}', V: 8, E: 24, F: 32, C: 16 },
  16: { name: 'tesseract', schlafli: '{4,3,3}', V: 16, E: 32, F: 24, C: 8 },
  24: { name: '24-cell', schlafli: '{3,4,3}', V: 24, E: 96, F: 96, C: 24 },
  120: { name: '600-cell', schlafli: '{3,3,5}', V: 120, E: 720, F: 1200, C: 600 },
  600: { name: '120-cell', schlafli: '{5,3,3}', V: 600, E: 1200, F: 720, C: 120 },
};

const DIM_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
export const dimWord = (k: number): string => DIM_WORDS[k] ?? String(k);

export type ClassifyResult =
  | { status: 'incomplete'; have: number }
  | { status: 'inconsistent' }
  | {
      status: 'classified';
      ruleId: string;
      name: string;
      title: string;
      family: string;
      taxonomy: string;
      facts: Record<string, string | number>;
    };

export function evidenceCount(e: Evidence): number {
  return [e.dimension, e.structure, e.dynamics].filter((s) => s && s.confidence >= CONFIDENCE_THRESHOLD).length;
}

export function classify(e: Evidence): ClassifyResult {
  const have = evidenceCount(e);
  if (have < 3 || !e.dimension || !e.structure || !e.dynamics) return { status: 'incomplete', have };
  const k = e.dimension.value;
  const s = e.structure.reading;
  const d = e.dynamics;

  // Rule: regular polytope — discrete, equal edges, rigid, non-divergent, and a known regular solid of that dimension.
  if (s.kind === 'discrete' && s.regular && d.rigid && d.regime === 'neutral' && k === 4) {
    const p = REGULAR_4_POLYTOPES[s.vertexCount];
    if (p && p.E === s.edgeCount) {
      return {
        status: 'classified',
        ruleId: 'regular-4-polytope',
        name: p.name,
        title: `Regular 4-polytope · ${p.name} ${p.schlafli}`,
        family: 'Symmetry / Polytope',
        taxonomy: 'SYMMETRY TAXONOMY',
        facts: {
          'Schläfli symbol': p.schlafli,
          Vertices: p.V,
          Edges: p.E,
          Faces: p.F,
          Cells: p.C,
          'Edges per vertex': (2 * p.E) / p.V,
          Dimension: k,
        },
      };
    }
  }

  // Rule: chaotic attractor — continuous, never repeating, divergent, not rigid.
  if (s.kind === 'continuous' && s.nonRepeating && d.regime === 'chaotic' && !d.rigid) {
    return {
      status: 'classified',
      ruleId: 'chaotic-attractor',
      name: `${dimWord(k)}-dimensional chaotic attractor`,
      title: `Chaotic attractor · ${k} dimensions`,
      family: 'Dynamical / Chaotic',
      taxonomy: 'DYNAMICAL TAXONOMY',
      facts: {
        'Ambient dimension': k,
        'Largest Lyapunov exponent': d.lambda,
        'Periodicity residual': s.periodicityResidual,
      },
    };
  }

  return { status: 'inconsistent' };
}
