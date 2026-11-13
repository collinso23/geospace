import type { Evidence, Facet, FacetForm, FacetKey, FacetMotion, StructureReading } from '../shared/protocol';
import { hashString } from './rng';
import { nameShape, type RegularShape } from './shapeNames';

// Rules decide. Classification is a deterministic function of evidence, never of the
// hidden spec: the same evidence always yields the same verdict, for every player.
//
// Every measured property is a facet with a tier of its own: confirmed when every reading it rests
// on is good (such a reading cannot mislead), provisional otherwise. A verdict is confirmed only
// when the dimension, shadow and motion readings are all good; only then is a real name given, and
// a confirmed verdict is never wrong. A name is a label for some facets: the regular shapes (in any
// dimension) and the three kinds of flow. Anything else is described by what was measured.

/** Minimum confidence for a slot to take part. Low: weak readings still count — the tier carries the doubt. */
export const CONFIDENCE_THRESHOLD = 0.3;

const DIM_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
export const dimWord = (k: number): string => DIM_WORDS[k] ?? String(k);

export type ClassifyResult =
  | { status: 'incomplete'; have: number }
  | { status: 'inconsistent'; why: string }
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
      facets: Facet[];
      /** Once confirmed: what the instruments can tell apart, as one string. */
      kind?: string;
    };

type SlotKey = 'dimension' | 'structure' | 'dynamics';

export function evidenceCount(e: Evidence): number {
  return [e.dimension, e.structure, e.dynamics].filter((s) => s && s.confidence >= CONFIDENCE_THRESHOLD).length;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** How it moves, from the probe and (for a flow, or corners that shift) the shadow. */
function motionOf(s: StructureReading | undefined, y: Evidence['dynamics']): { value: FacetMotion; from: SlotKey[] } | null {
  if (!y) return null;
  if (y.regime === 'ambiguous') return { value: 'too close to call', from: ['dynamics'] };
  if (y.regime === 'chaotic') return { value: 'chaotic', from: ['dynamics'] };
  if (s?.kind === 'continuous') return { value: s.nonRepeating ? 'never repeats' : 'closes on itself', from: ['structure', 'dynamics'] };
  if (y.rigid) return { value: 'turns rigidly', from: ['dynamics'] };
  return s ? { value: 'corners shift', from: ['structure', 'dynamics'] } : null;
}

/** What it is made of: a rigid shape, a shape whose corners shift, a flow, or a cloud of points. */
function formOf(s: StructureReading | undefined, y: Evidence['dynamics']): { value: FacetForm; from: SlotKey[] } | null {
  if (!s) return null;
  if (s.kind === 'continuous') return { value: 'flow', from: ['structure'] };
  if (s.kind === 'cloud') return { value: 'cloud', from: ['structure'] };
  if (!y) return null;
  return { value: y.rigid ? 'rigid shape' : 'shifting shape', from: ['structure', 'dynamics'] };
}

/** The facets the evidence shows so far, each with its own tier. Partial evidence gives partial facets. */
export function facetsOf(e: Evidence): Facet[] {
  const out: Facet[] = [];
  const add = (key: FacetKey, value: Facet['value'], text: string, from: SlotKey[]) => {
    const slots = from.map((k) => e[k]);
    const reasons = [...new Set(slots.flatMap((s) => (s && s.grade === 'weak' ? s.reasons : [])))];
    const tier = slots.every((s) => s?.grade === 'good') ? 'confirmed' : 'provisional';
    out.push({ key, value, text, tier, from, reasons });
  };
  const s = e.structure?.reading;
  const y = e.dynamics;
  if (e.dimension) add('dimensions', e.dimension.value, plural(e.dimension.value, 'dimension'), ['dimension']);
  const form = formOf(s, y);
  if (form) add('form', form.value, form.value, form.from);
  if (s?.kind === 'discrete') {
    add('corners', s.vertexCount, plural(s.vertexCount, 'corner'), ['structure']);
    add('edges', s.edgeCount, plural(s.edgeCount, 'edge'), ['structure']);
    add('edgeLengths', s.lengths.length, s.lengths.length === 1 ? 'one edge length' : plural(s.lengths.length, 'edge length'), ['structure']);
    add('sameCorners', s.sameCorners, s.sameCorners ? 'every corner alike' : 'corners differ', ['structure']);
    add('distances', s.spectrum.length, plural(s.spectrum.length, 'distance') + ' between corners', ['structure']);
  }
  if (s?.kind === 'cloud') {
    add('parts', s.parts, s.apart ? plural(s.parts, 'part') : `${plural(s.parts, 'part')} seen, some meeting`, ['structure']);
    if (s.partSize !== null) add('partSize', s.partSize, `each part ${s.partSize.toFixed(2)} the size`, ['structure']);
    if (s.dimension !== null) add('fillDimension', s.dimension, `fills ${s.dimension.toFixed(2)} dimensions`, ['structure']);
  }
  const motion = motionOf(s, y);
  if (motion) add('motion', motion.value, motion.value, motion.from);
  if (y) add('divergence', y.lambda, `λ ≈ ${y.lambda.toFixed(3)}`, ['dynamics']);
  return out;
}

/**
 * Readings that cannot all be true of one thing, in plain words; null when they can. A path that
 * closed within the watch beside a chaotic probe is no contradiction: a chaotic path can come back
 * near itself for a while. The probe says it is chaotic.
 */
function contradiction(e: Evidence): string | null {
  const y = e.dynamics!;
  if (y.rigid && y.regime === 'chaotic') return 'the probe found it rigid and chaotic at once, and a rigid turn cannot make nearby paths part';
  return null;
}

const spectrumHash = (spectrum: readonly number[]) => hashString(spectrum.join(',')).toString(16).padStart(8, '0');

/** "polygon", "polyhedron", "4-polytope": what a regular shape in k dimensions is called. */
const regularWord = (k: number) => (k === 2 ? 'polygon' : k === 3 ? 'polyhedron' : `${k}-polytope`);

export function classify(e: Evidence): ClassifyResult {
  const have = evidenceCount(e);
  if (have < 3 || !e.dimension || !e.structure || !e.dynamics) return { status: 'incomplete', have };
  const why = contradiction(e);
  if (why) return { status: 'inconsistent', why };
  const k = e.dimension.value;
  const s = e.structure.reading;
  const d = e.dynamics;
  const facets = facetsOf(e);
  const weakReasons = [...new Set([e.dimension, e.structure, e.dynamics].flatMap((slot) => (slot.grade === 'weak' ? slot.reasons : [])))];
  const confirmed = weakReasons.length === 0 && [e.dimension, e.structure, e.dynamics].every((slot) => slot.grade === 'good');

  // Real names, titles, identifying facts and a kind exist only for confirmed verdicts. A
  // provisional verdict speaks in plain words about what was seen — nothing more.
  const verdict = (v: {
    ruleId: string;
    realName: string;
    plainName: string;
    title: string;
    family: string;
    taxonomy: string;
    facts: Record<string, string | number>;
    seenFacts: Record<string, string | number>;
    kind: string;
  }): ClassifyResult => {
    const { realName, seenFacts, kind, ...rest } = v;
    if (confirmed) return { status: 'classified', tier: 'confirmed', ...rest, name: realName, weakReasons, facets, kind };
    return { status: 'classified', tier: 'provisional', ...rest, name: v.plainName, title: `Provisional · ${v.plainName}`, facts: seenFacts, weakReasons, facets };
  };

  if (k === 0) {
    return verdict({
      ruleId: 'at-rest',
      realName: 'something at rest',
      plainName: 'something that barely moves',
      title: 'At rest · no directions heard',
      family: 'Dynamical / At rest',
      taxonomy: 'DYNAMICAL TAXONOMY',
      facts: { 'Directions heard': 0 },
      seenFacts: { 'Directions heard': 0 },
      kind: 'rest',
    });
  }

  if (s.kind === 'cloud') {
    // Parts seen apart are apart in truth, so the copies don't overlap and the dimension is exact.
    const m = s.parts, size = (s.partSize ?? 0).toFixed(2), fill = (s.dimension ?? 0).toFixed(2);
    return verdict({
      ruleId: 'self-similar-cloud',
      realName: `a self-similar ${k}D cloud: ${plural(m, 'part')} at ${size}, filling ${fill} dimensions`,
      plainName: `a cloud in ${k}D`,
      title: `Self-similar cloud · ${k} dimensions · ${plural(m, 'part')} at ${size} · fills ${fill} dimensions`,
      family: 'Fractal / Self-similar cloud',
      taxonomy: 'FRACTAL TAXONOMY',
      facts: { Parts: m, 'Part size': s.partSize ?? 0, 'Fills (dimensions)': s.dimension ?? 0, Dimension: k },
      seenFacts: { 'Parts seen': m, 'Directions heard': k },
      kind: `cloud/${k}D/${m}p/${size}`,
    });
  }

  if (s.kind === 'discrete') {
    const V = s.vertexCount, E = s.edgeCount;
    const seenFacts = { 'Points seen': V, 'Edges seen': E, 'Edge lengths seen': s.lengths.length, 'Directions heard': k };
    if (!d.rigid) {
      return verdict({
        ruleId: 'shifting-shape',
        realName: `a shifting ${k}D shape of ${V} corners`,
        plainName: `a shifting ${V}-point shape`,
        title: `Shifting shape · ${k}D · ${plural(V, 'corner')}`,
        family: 'Dynamical / Shifting shape',
        taxonomy: 'DYNAMICAL TAXONOMY',
        facts: { Vertices: V, Edges: E, Dimension: k, 'Largest Lyapunov exponent': d.lambda },
        seenFacts,
        kind: `shifting/${k}D/${V}c`,
      });
    }
    const shapeKind = `shape/${k}D/${V}c/${E}e/${s.lengths.length}l/${s.sameCorners ? 'same' : 'mixed'}/${spectrumHash(s.spectrum)}`;
    const named: RegularShape | null = nameShape({ k, V, E, lengths: s.lengths, sameCorners: s.sameCorners, spectrum: s.spectrum });
    if (named) {
      return verdict({
        ruleId: 'regular-polytope',
        realName: named.name,
        plainName: `a rigid ${V}-point shape`,
        title: `Regular ${regularWord(k)} · ${named.name} ${named.schlafli}`,
        family: 'Symmetry / Polytope',
        taxonomy: 'SYMMETRY TAXONOMY',
        facts: {
          'Schläfli symbol': named.schlafli,
          ...(named.alias ? { 'Also called': named.alias } : {}),
          Vertices: V,
          Edges: E,
          ...(named.faces !== undefined ? { Faces: named.faces } : {}),
          ...(named.cells !== undefined ? { Cells: named.cells } : {}),
          'Edges per vertex': (2 * E) / V,
          Dimension: k,
        },
        seenFacts,
        kind: shapeKind,
      });
    }
    const alike = s.sameCorners && V > 0;
    return verdict({
      ruleId: 'described-shape',
      realName: `a rigid ${k}D shape: ${plural(V, 'corner')}, ${plural(E, 'edge')}, ${s.lengths.length === 1 ? 'one edge length' : plural(s.lengths.length, 'edge length')}${alike ? ', every corner alike' : ''}`,
      plainName: `a rigid ${V}-point shape`,
      title: `Rigid shape · ${k}D · ${plural(V, 'corner')} · ${plural(E, 'edge')}`,
      family: 'Symmetry / Shape',
      taxonomy: 'SYMMETRY TAXONOMY',
      facts: {
        Vertices: V,
        Edges: E,
        'Edge lengths': s.lengths.length,
        ...(alike ? { 'Edges per vertex': (2 * E) / V } : {}),
        'Every corner alike': s.sameCorners ? 'yes' : 'no',
        'Distances between corners': s.spectrum.length,
        Dimension: k,
      },
      seenFacts,
      kind: shapeKind,
    });
  }

  const seenFacts = { 'Directions heard': k, 'Divergence (λ)': d.lambda, 'Closest self-repeat': s.periodicityResidual };
  const flowFacts = { 'Ambient dimension': k, 'Largest Lyapunov exponent': d.lambda, 'Periodicity residual': s.periodicityResidual };

  if (d.regime === 'chaotic') {
    return verdict({
      ruleId: 'chaotic-flow',
      realName: `${dimWord(k)}-dimensional chaotic attractor`,
      plainName: 'a restless flow that never settles',
      title: `Chaotic attractor · ${k} dimensions`,
      family: 'Dynamical / Chaotic',
      taxonomy: 'DYNAMICAL TAXONOMY',
      facts: { 'Ambient dimension': k, 'Largest Lyapunov exponent': d.lambda, 'Periodicity residual': s.periodicityResidual },
      seenFacts,
      kind: `flow/chaotic/${k}D`,
    });
  }
  if (d.regime === 'ambiguous') {
    return verdict({
      ruleId: 'described-flow',
      realName: `a ${k}-dimensional flow`,
      plainName: s.nonRepeating ? 'a flow that never repeats, calm or chaotic' : 'a path that seems to close',
      title: `Flow · ${k} dimensions`,
      family: 'Dynamical',
      taxonomy: 'DYNAMICAL TAXONOMY',
      facts: flowFacts,
      seenFacts,
      kind: `flow/unclear/${k}D`,
    });
  }
  if (s.nonRepeating) {
    return verdict({
      ruleId: 'quasi-periodic-flow',
      realName: `${dimWord(k)}-dimensional quasi-periodic flow`,
      plainName: 'a calm flow that never repeats',
      title: `Quasi-periodic flow · ${k} dimensions`,
      family: 'Dynamical / Quasi-periodic',
      taxonomy: 'DYNAMICAL TAXONOMY',
      facts: flowFacts,
      seenFacts,
      kind: `flow/never-repeats/${k}D`,
    });
  }
  return verdict({
    ruleId: 'periodic-orbit',
    realName: `periodic orbit in ${k} dimensions`,
    plainName: 'a calm path that closes on itself',
    title: `Periodic orbit · ${k} dimensions`,
    family: 'Dynamical / Periodic',
    taxonomy: 'DYNAMICAL TAXONOMY',
    facts: flowFacts,
    seenFacts,
    kind: `flow/closes/${k}D`,
  });
}
