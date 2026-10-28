import type { Evidence } from '../shared/protocol';

// Rules decide. Classification is a deterministic function of evidence, never of the
// hidden spec: the same evidence always yields the same verdict, for every player.
//
// Two tiers. If any evidence is weak (it might mislead), the verdict is *provisional*:
// named in plain words from what was seen, and possibly wrong. Only when every slot is
// good — evidence that cannot mislead — is it *confirmed*, and only then is the real
// name given. A confirmed verdict is never wrong.

/** Minimum confidence for a slot to take part. Low: weak readings still count — the tier carries the doubt. */
export const CONFIDENCE_THRESHOLD = 0.3;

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
      tier: 'provisional' | 'confirmed';
      ruleId: string;
      name: string;
      plainName: string;
      title: string;
      family: string;
      taxonomy: string;
      facts: Record<string, string | number>;
      weakReasons: string[];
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
  const weakReasons = [e.dimension, e.structure, e.dynamics].flatMap((slot) => (slot.grade === 'weak' ? slot.reasons : []));
  const allGood = weakReasons.length === 0 && [e.dimension, e.structure, e.dynamics].every((slot) => slot.grade === 'good');

  // Real names, titles and identifying facts exist only for confirmed verdicts. A
  // provisional verdict speaks in plain words about what was seen — nothing more.
  const verdict = (
    v: Omit<Extract<ClassifyResult, { status: 'classified' }>, 'status' | 'tier' | 'name' | 'weakReasons'> & {
      realName: string;
      seenFacts: Record<string, string | number>;
    },
    canConfirm = true,
  ): ClassifyResult => {
    const tier = allGood && canConfirm ? 'confirmed' : 'provisional';
    const { realName, seenFacts, ...rest } = v;
    if (tier === 'confirmed') return { status: 'classified', tier, name: realName, weakReasons, ...rest };
    return {
      status: 'classified',
      tier,
      ...rest,
      name: v.plainName,
      title: `Provisional · ${v.plainName}`,
      facts: seenFacts,
      weakReasons,
    };
  };

  // Rigid, non-divergent, discrete, equal edges, four dimensions: a regular 4-polytope.
  if (s.kind === 'discrete' && s.regular && d.rigid && d.regime === 'neutral' && k === 4) {
    const p = REGULAR_4_POLYTOPES[s.vertexCount];
    const exact = !!p && p.E === s.edgeCount;
    if (!exact) {
      // The counts fit no regular solid — evidence a view hid something. Never confirmable.
      weakReasons.push(`${s.vertexCount} points and ${s.edgeCount} edges fit no regular shape — some parts may be hiding behind others`);
    }
    return verdict(
      {
        ruleId: 'regular-4-polytope',
        realName: p?.name ?? `regular 4-polytope`,
        plainName: `a rigid ${s.vertexCount}-point shape`,
        title: exact ? `Regular 4-polytope · ${p.name} ${p.schlafli}` : `Rigid shape · ${s.vertexCount} points seen`,
        family: 'Symmetry / Polytope',
        taxonomy: 'SYMMETRY TAXONOMY',
        facts: exact
          ? { 'Schläfli symbol': p.schlafli, Vertices: p.V, Edges: p.E, Faces: p.F, Cells: p.C, 'Edges per vertex': (2 * p.E) / p.V, Dimension: k }
          : {},
        seenFacts: { 'Points seen': s.vertexCount, 'Edges seen': s.edgeCount, 'Directions heard': k },
      },
      exact,
    );
  }
  const flowFacts = { 'Directions heard': k, 'Divergence (λ)': d.lambda, 'Closest self-repeat': s.kind === 'continuous' ? s.periodicityResidual : '—' };

  if (s.kind === 'continuous' && d.regime === 'chaotic' && !d.rigid && s.nonRepeating) {
    return verdict({
      ruleId: 'chaotic-flow',
      realName: `${dimWord(k)}-dimensional chaotic attractor`,
      plainName: 'a restless flow that never settles',
      title: `Chaotic attractor · ${k} dimensions`,
      family: 'Dynamical / Chaotic',
      taxonomy: 'DYNAMICAL TAXONOMY',
      facts: { 'Ambient dimension': k, 'Largest Lyapunov exponent': d.lambda, 'Periodicity residual': s.periodicityResidual },
      seenFacts: flowFacts,
    });
  }

  if (s.kind === 'continuous' && d.regime === 'neutral' && s.nonRepeating) {
    return verdict({
      ruleId: 'quasi-periodic-flow',
      realName: `${dimWord(k)}-dimensional quasi-periodic flow`,
      plainName: 'a calm flow that never repeats',
      title: `Quasi-periodic flow · ${k} dimensions`,
      family: 'Dynamical / Quasi-periodic',
      taxonomy: 'DYNAMICAL TAXONOMY',
      facts: { 'Ambient dimension': k, 'Largest Lyapunov exponent': d.lambda, 'Periodicity residual': s.periodicityResidual },
      seenFacts: flowFacts,
    });
  }

  if (s.kind === 'continuous' && d.regime === 'neutral' && !s.nonRepeating) {
    return verdict({
      ruleId: 'periodic-orbit',
      realName: `periodic orbit in ${k} dimensions`,
      plainName: 'a calm path that closes on itself',
      title: `Periodic orbit · ${k} dimensions`,
      family: 'Dynamical / Periodic',
      taxonomy: 'DYNAMICAL TAXONOMY',
      facts: { 'Ambient dimension': k, 'Largest Lyapunov exponent': d.lambda, 'Periodicity residual': s.periodicityResidual },
      seenFacts: flowFacts,
    });
  }

  return { status: 'inconsistent' };
}
