import { MIRROR_CORNER_CAP, wythoff } from './anomalies/mirrors';
import { baseShape } from './anomalies/shrinkingMaps';
import { driveKey, pairKey, pairsOf, triadKey, triadRule, triadsOf } from './anomalies/triad';
import { nameShape, shapeFacts } from './shapeNames';
import { powInt } from './math/strict';
import { WATCH_SECONDS } from './instruments/projection';

// The rule families: every anomaly is made by a rule and a few numbers, so what appears is whatever
// the rule makes. Each family is real mathematics. A sector draws them through its recipe
// (src/content/recipes.ts); the force lab changes their numbers, and the host refuses numbers a
// family can't use.

export type FamilyId = 'mirrorShape' | 'coupledRhythms' | 'ringFlow' | 'phaseFlow' | 'triadFlow' | 'settlingPoints' | 'shrinkingMaps';

/** One of a family's numbers: its key in the sighting's params, its reach, and its default. */
export interface RuleNumber {
  key: string;
  label: string;
  /** What it is, for the tooltip. */
  what: string;
  /** A whole number (a count or a choice), or any value in its reach. */
  whole: boolean;
  min: number;
  max: number;
  step: number;
  base: number;
  /**
   * It only sets how fast the body moves: changing it keeps the body's place in its motion (the lab's
   * motion edit). Any other number makes it another object, built afresh.
   */
  rate?: boolean;
}

export interface RuleFamily {
  id: FamilyId;
  label: string;
  /** What the family is, for the tooltip. */
  what: string;
  /** Its rule, as a discovery's reveal shows it. */
  rule: string;
  numbers: RuleNumber[];
  /** How big one appears when placed. */
  radius: number;
}

const SPIN: RuleNumber[] = [
  { key: 'omega1', label: 'spin rate 1', what: 'Its turning in the xy-plane, radians a second', whole: false, min: 0.02, max: 1.2, step: 0.01, base: 0.27, rate: true },
  { key: 'omega2', label: 'spin rate 2', what: 'Its turning in the zw-plane, radians a second (a 3D shape has only the first)', whole: false, min: 0.02, max: 1.2, step: 0.01, base: 0.19, rate: true },
];

const angle = (i: number, base: number): RuleNumber => ({
  key: `m${i}`,
  label: `mirrors ${i}–${i + 1}`,
  what: `Mirrors ${i} and ${i + 1} meet at π/m: 2 is a right angle (they don’t touch each other’s images), 3 is 60°, 4 is 45°, 5 is 36°, 6 is 30°`,
  whole: true,
  min: 2,
  max: 6,
  step: 1,
  base,
});

/**
 * A triad flow's default numbers: chaos in 4 directions at pace 0.3, the 4D triad flow's base
 * setting from the rule map (TRIAD_BASES in src/content/recipes.ts). Numbers for a fifth or sixth
 * part start at 0.
 */
const TRIAD_BASE: Record<string, number> = {
  t123a: 2, t123b: 1, t124a: 1, t124b: -2, t134a: 2, t134b: 1, t234a: 2, t234b: 0,
  w12: 0, w13: -1, w14: 0, w23: 1, w24: -1, w34: -1,
  F1: 6.5, F2: 7.5, F3: 11.5, F4: 1.5,
};

const TRIAD_NUMBERS: RuleNumber[] = [
  { key: 'dims', label: 'parts d', what: 'How many parts (3 to 6): one direction each', whole: true, min: 3, max: 6, step: 1, base: 4 },
  { key: 'pace', label: 'pace', what: 'How fast it runs, its own time a game second: it changes how fast it moves, not what it does', whole: false, min: 0.1, max: 2, step: 0.05, base: 0.3, rate: true },
  ...triadsOf(6).flatMap(([i, j, k]): RuleNumber[] => [
    { key: triadKey([i, j, k], 'a'), label: `triad ${i}·${j}·${k} a`, what: `Triad ${i}·${j}·${k}: parts ${j} and ${k} together push part ${i} by a·x${j}x${k}. Part ${k}’s number is −a−b, so the three only trade energy`, whole: true, min: -3, max: 3, step: 1, base: TRIAD_BASE[triadKey([i, j, k], 'a')] ?? 0 },
    { key: triadKey([i, j, k], 'b'), label: `triad ${i}·${j}·${k} b`, what: `Triad ${i}·${j}·${k}: parts ${i} and ${k} together push part ${j} by b·x${i}x${k}. Part ${k}’s number is −a−b, so the three only trade energy`, whole: true, min: -3, max: 3, step: 1, base: TRIAD_BASE[triadKey([i, j, k], 'b')] ?? 0 },
  ]),
  ...pairsOf(6).map(([i, j]): RuleNumber => ({ key: pairKey([i, j]), label: `turning ${i}–${j}`, what: `Parts ${i} and ${j} turn into each other: part ${i} gains w·x${j} and part ${j} loses w·x${i}, a rotation that only trades energy`, whole: true, min: -2, max: 2, step: 1, base: TRIAD_BASE[pairKey([i, j])] ?? 0 })),
  ...[1, 2, 3, 4, 5, 6].map((i): RuleNumber => ({ key: driveKey(i), label: `drive ${i}`, what: `How hard part ${i} is driven (every part is also damped by its own size)`, whole: false, min: 0, max: 16, step: 0.5, base: TRIAD_BASE[driveKey(i)] ?? 0, rate: true })),
];

export const RULE_FAMILIES: readonly RuleFamily[] = [
  {
    id: 'mirrorShape',
    label: 'Mirrors',
    what: 'Reflect one point in a chain of mirrors; every reflection of a reflection is a corner (Wythoff’s construction). The angles between the mirrors, and which mirrors the point sits off, decide the shape.',
    rule: 'one point reflected in a chain of mirrors through the centre, each meeting the next at π/m and the rest at right angles; every image is a corner, and each corner joins its images in the mirrors the point sits off (Wythoff’s construction)',
    radius: 24,
    numbers: [
      { key: 'mirrors', label: 'mirrors', what: 'How many mirrors: the shape has as many dimensions (3 to 5)', whole: true, min: 3, max: 5, step: 1, base: 4 },
      angle(1, 4),
      angle(2, 3),
      angle(3, 3),
      angle(4, 3),
      { key: 'off', label: 'sits off', what: 'Which mirrors the starting point sits off, one bit each: 1 is mirror 1, 2 is mirror 2, 4 is mirror 3, 8 is mirror 4, 16 is mirror 5', whole: true, min: 1, max: 31, step: 1, base: 1 },
      ...SPIN,
    ],
  },
  {
    id: 'coupledRhythms',
    label: 'Coupled rhythms',
    what: 'Several rhythms, each nudged toward the others (the Kuramoto model). Weakly coupled they never fall in step and wind round a torus; coupled harder than their difference they lock into one loop. Two rhythms lock exactly when the coupling reaches the difference in their rates.',
    rule: 'dθᵢ/dt = ωᵢ + (K/k) Σⱼ sin(θⱼ − θᵢ): k rhythms, each nudged toward the others (the Kuramoto model); each turns in a plane of its own',
    radius: 30,
    numbers: [
      { key: 'rhythms', label: 'rhythms', what: 'How many rhythms (2 to 4): each turns in a plane of its own, so twice as many dimensions', whole: true, min: 2, max: 4, step: 1, base: 2 },
      ...[0.2, 0.3, 0.37, 0.45].map((base, i): RuleNumber => ({
        key: `w${i + 1}`,
        label: `rate ${i + 1}`,
        what: `Rhythm ${i + 1}’s own rate when nothing nudges it, radians a second`,
        whole: false,
        min: 0.05,
        max: 1,
        step: 0.005,
        base,
        rate: true,
      })),
      { key: 'K', label: 'coupling K', what: 'How hard each rhythm is nudged toward the others, radians a second. Two rhythms lock once K reaches the difference in their rates', whole: false, min: 0, max: 1, step: 0.005, base: 0.05, rate: true },
    ],
  },
  {
    id: 'ringFlow',
    label: 'Ring',
    what: 'A ring of cells, each pushed by its neighbours, driven by F and damped by its own size (the Lorenz-96 rule at any drive). A weak drive lets it rest; the first change is a travelling wave, a loop; a strong drive is chaos.',
    rule: 'dxᵢ/dt = (xᵢ₊₁ − xᵢ₋₂)·xᵢ₋₁ − xᵢ + F round a ring of N cells (the Lorenz-96 rule): each cell pushed by its neighbours, driven by F, damped by its own size',
    radius: 34,
    numbers: [
      { key: 'N', label: 'cells N', what: 'How many cells in the ring (4 to 8): one direction each', whole: true, min: 4, max: 8, step: 1, base: 5 },
      { key: 'F', label: 'drive F', what: 'How hard every cell is driven. Weak: it comes to rest. A little stronger: a travelling wave, a loop. Strong (about 8): chaos', whole: false, min: 0, max: 16, step: 0.05, base: 8, rate: true },
    ],
  },
  {
    id: 'phaseFlow',
    label: 'Winding paths',
    what: 'Phases that turn at steady rates, each on its own: one traces a knotted loop that closes, two wind round a torus and never repeat. The path is lifted into 5 dimensions, or 6 with a faint direction only a careful scan hears.',
    rule: 'θ̇ᵢ = ωᵢ, steady and uncoupled: one phase traces a (2,3) torus knot, two wind round a torus with rates out of step; the path is lifted into ℝ⁵, or ℝ⁶ with a faint sixth direction',
    radius: 30,
    numbers: [
      { key: 'paths', label: 'phases', what: 'One phase (a loop that closes) or two (a torus that never repeats)', whole: true, min: 1, max: 2, step: 1, base: 2 },
      { key: 'period', label: 'loop period', what: `How long the loop takes to close, seconds: longer than the ${WATCH_SECONDS} s watch and it may pass for a torus`, whole: false, min: 10, max: 120, step: 0.5, base: 40, rate: true },
      { key: 'w1', label: 'rate 1', what: 'The first winding rate round the torus, radians a second', whole: false, min: 0.05, max: 1, step: 0.005, base: 0.21, rate: true },
      { key: 'w2', label: 'rate 2', what: 'The second winding rate round the torus, radians a second (in step with the first, the path would close)', whole: false, min: 0.05, max: 1, step: 0.005, base: 0.34, rate: true },
      { key: 'faint', label: 'faint direction', what: 'How loud a sixth direction is, the one only a careful scan hears; 0 is none (5 dimensions)', whole: false, min: 0, max: 0.5, step: 0.01, base: 0 },
    ],
  },
  {
    id: 'triadFlow',
    label: 'Triad flows',
    what: 'Parts that trade energy three at a time, each driven and each damped by its own size: the shape of the fluid and weather models, a polynomial flow that always stays bounded, because trading only moves energy around. Drawn at random, most come to rest, lie flat or settle into a loop or a torus; many, in 4 or 5 parts, are chaos. Lorenz-96 is one.',
    rule: 'dxᵢ/dt = Fᵢ − xᵢ + Σ triads + Σ turnings: each triad i<j<k gives part i a·xⱼxₖ, part j b·xᵢxₖ and part k c·xᵢxⱼ with a + b + c = 0, so it only trades energy; each turning pair gives part i w·xⱼ and takes w·xᵢ from part j, a rotation. So d½|x|²/dt = −|x|² + F·x, and it stays bounded (Lorenz-96 is one: every cyclic triad with numbers 0, 1, −1)',
    radius: 32,
    numbers: TRIAD_NUMBERS,
  },
  {
    id: 'settlingPoints',
    label: 'Settling points',
    what: 'Points on a sphere push each other apart and slide until the pushing balances (the Thomson problem). The shape is not chosen: it settles in front of you, and some counts settle into no regular shape at all.',
    rule: 'P points on a sphere in d dimensions, each pair pushing apart with 1/rˢ, sliding along the sphere until the pushes balance (the Thomson problem); the settled shape turns rigidly',
    radius: 24,
    numbers: [
      { key: 'points', label: 'points P', what: 'How many points (4 to 32)', whole: true, min: 4, max: 32, step: 1, base: 12 },
      { key: 'dims', label: 'dimensions d', what: 'The sphere’s dimensions (3 to 5)', whole: true, min: 3, max: 5, step: 1, base: 3 },
      { key: 's', label: 'push s', what: 'How sharply the push falls with distance, 1/rˢ: 1 is electric charges; higher pushes mostly the nearest', whole: false, min: 0.5, max: 4, step: 0.1, base: 1 },
      { key: 'settle', label: 'settling rate', what: 'How fast the points slide toward balance (it changes how long settling takes, not where they settle)', whole: false, min: 0.05, max: 3, step: 0.05, base: 3 },
      ...SPIN,
    ],
  },
  {
    id: 'shrinkingMaps',
    label: 'Shrinking maps',
    what: 'A few maps, each carrying a point toward one corner of a regular shape and shrinking its distance, applied at random over and over (the chaos game). The points pile up on a cloud made of smaller copies of itself, with detail at every scale. Where its copies stand apart it fills a dimension that needn’t be whole.',
    rule: 'x ↦ a + r·R(x − a): each new point is carried toward one anchor a of the base shape (its corners, and its edges’ midpoints if it has them), picked at random, to r of its distance from it, and turned by the twist R (the chaos game). Repeated, the points pile up on the one shape the maps make together: m copies of itself, each r the size (Hutchinson 1981). Where the copies don’t overlap, it fills log m / log(1/r) dimensions (Moran 1946). The cloud turns rigidly',
    radius: 24,
    numbers: [
      { key: 'base', label: 'base shape', what: 'The regular shape whose corners the maps shrink toward: 1 a simplex, 2 a cross (orthoplex), 3 a cube', whole: true, min: 1, max: 3, step: 1, base: 1 },
      { key: 'dims', label: 'dimensions d', what: 'The base shape’s dimensions (2 to 6)', whole: true, min: 2, max: 6, step: 1, base: 4 },
      { key: 'ratio', label: 'shrink r', what: 'How much each map shrinks: each part of the cloud is r the size of the whole. Small, and the parts stand apart; at a half and more they touch or overlap', whole: false, min: 0.2, max: 0.6, step: 0.05, base: 0.4 },
      { key: 'twist1', label: 'twist 1', what: 'How far each map turns the 1–2 plane, degrees', whole: true, min: 0, max: 180, step: 15, base: 45 },
      { key: 'twist2', label: 'twist 2', what: 'How far each map turns the 3–4 plane, degrees (4 dimensions and up)', whole: true, min: 0, max: 180, step: 15, base: 60 },
      { key: 'midpoints', label: 'edge midpoints', what: '1: the base shape’s edge midpoints are anchors too (a cube’s, at a third, make the Menger sponge); 0: its corners only', whole: true, min: 0, max: 1, step: 1, base: 0 },
      ...SPIN,
    ],
  },
];

/** The family a generator belongs to, or null for anything else. */
export function familyOf(generator: string): RuleFamily | null {
  return RULE_FAMILIES.find((f) => f.id === generator) ?? null;
}

/** A family's default numbers. */
export function ruleDefaults(id: FamilyId): Record<string, number> {
  return Object.fromEntries(familyOf(id)!.numbers.map((x) => [x.key, x.base]));
}

/** The numbers a body of this family uses now (mirrors past its count have no angle). */
export function numbersInUse(f: RuleFamily, params: Record<string, number>): RuleNumber[] {
  if (f.id === 'mirrorShape') {
    const n = params.mirrors ?? 4;
    return f.numbers.filter((x) => !/^m\d$/.test(x.key) || Number(x.key.slice(1)) < n);
  }
  if (f.id === 'coupledRhythms') {
    const k = params.rhythms ?? 2;
    return f.numbers.filter((x) => !/^w\d$/.test(x.key) || Number(x.key.slice(1)) <= k);
  }
  if (f.id === 'phaseFlow') {
    const loop = (params.paths ?? 2) === 1;
    return f.numbers.filter((x) => (loop ? ['paths', 'period'] : ['paths', 'w1', 'w2', 'faint']).includes(x.key));
  }
  if (f.id === 'shrinkingMaps') {
    // A twist in the 3–4 plane needs four dimensions.
    const d = params.dims ?? 4;
    return f.numbers.filter((x) => x.key !== 'twist2' || d >= 4);
  }
  if (f.id === 'triadFlow') {
    // Only the triads, turning pairs and drives of the parts it has.
    const d = params.dims ?? 4;
    return f.numbers.filter((x) => {
      const m = /^(?:t(\d{3})[ab]|w(\d{2})|F(\d))$/.exec(x.key);
      return !m || [...(m[1] ?? m[2] ?? m[3])].every((c) => Number(c) <= d);
    });
  }
  return f.numbers;
}

/** A Mirrors body's angles, and which mirrors its starting point sits off. */
export function mirrorChain(params: Record<string, number>): { angles: number[]; off: boolean[] } {
  const n = params.mirrors ?? 4;
  const angles = [params.m1, params.m2, params.m3, params.m4].slice(0, n - 1).map((m, i) => m ?? (i === 0 ? 4 : 3));
  const off = Array.from({ length: n }, (_, i) => ((params.off ?? 1) >> i) % 2 === 1);
  return { angles, off };
}

/** A Coupled rhythms body's own rates (as many as it has rhythms). */
export function rhythmRates(params: Record<string, number>): number[] {
  const k = params.rhythms ?? 2;
  return [params.w1, params.w2, params.w3, params.w4].slice(0, k).map((w, i) => w ?? [0.2, 0.3, 0.37, 0.45][i]);
}

/** Why a family can't use these numbers (out of reach, not whole, no shape), or null if it can. */
export function ruleProblem(generator: string, params: Record<string, number>): string | null {
  const f = familyOf(generator);
  if (!f) return `${generator} is not a rule family`;
  for (const x of numbersInUse(f, params)) {
    const v = params[x.key];
    if (typeof v !== 'number' || !Number.isFinite(v)) return `${x.label} is missing`;
    if (x.whole && !Number.isInteger(v)) return `${x.label} is a whole number`;
    if (x.whole && x.step > 1 && (v - x.min) % x.step !== 0) return `${x.label} moves in steps of ${x.step}`;
    if (v < x.min - 1e-9 || v > x.max + 1e-9) return `${x.label} reaches ${x.min} to ${x.max}`;
  }
  if (f.id === 'mirrorShape') {
    const { angles, off } = mirrorChain(params);
    if (params.off >= powInt(2, off.length)) return `with ${off.length} mirrors, “sits off” reaches 1 to ${powInt(2, off.length) - 1}`;
    const r = wythoff(angles, off);
    if ('problem' in r)
      return r.problem === 'infinite'
        ? 'these mirrors make no finite shape: their images tile space forever'
        : r.problem === 'too many'
          ? `more than ${MIRROR_CORNER_CAP} corners: too many to draw`
          : 'the starting point must sit off at least one mirror';
  }
  return null;
}

/** A family's body in plain words: "mirrors 4·3·3, off 1: a tesseract" (a name only when the shape truly has one). */
export function ruleLabel(generator: string, params: Record<string, number>): string {
  const f = familyOf(generator);
  if (!f) return generator;
  if (f.id === 'mirrorShape') {
    const { angles, off } = mirrorChain(params);
    const which = off.flatMap((o, i) => (o ? [i + 1] : [])).join('+');
    const head = `mirrors ${angles.join('·')}, off ${which}`;
    const r = wythoff(angles, off);
    if ('problem' in r) return `${head}: no shape`;
    const named = nameShape(shapeFacts(r.corners, r.edges));
    return `${head}: ${named ? `a ${named.name}` : `${r.corners.length} corners, ${r.edges.length} edges`}`;
  }
  if (f.id === 'settlingPoints') return `${params.points ?? 12} points settling on a sphere in ${params.dims ?? 3}D, push 1/r^${params.s ?? 1}`;
  if (f.id === 'ringFlow') return `ring of ${params.N ?? 5} cells, drive F ${params.F ?? 8}`;
  if (f.id === 'phaseFlow')
    return (params.paths ?? 2) === 1
      ? `a loop closing every ${params.period ?? 40} s`
      : `a torus winding at ${params.w1 ?? 0.21} and ${params.w2 ?? 0.34} rad/s${params.faint ? `, faint direction ${params.faint}` : ''}`;
  if (f.id === 'triadFlow') {
    const r = triadRule(params);
    const count = (k: number, one: string) => `${k} ${one}${k === 1 ? '' : 's'}`;
    return `a triad flow in ${r.d}D, driven at ${r.drive.join(', ')} (${count(r.triads.length, 'triad')}, ${count(r.turning.length, 'turning pair')})`;
  }
  if (f.id === 'shrinkingMaps') {
    const d = params.dims ?? 4;
    const r = Math.round((params.ratio ?? 0.4) * 100) / 100;
    const shape = baseShape(params.base ?? 1, d);
    const mid = (params.midpoints ?? 0) === 1;
    const twists = d >= 4 ? [params.twist1 ?? 0, params.twist2 ?? 0] : [params.twist1 ?? 0];
    const twisted = twists.some((t) => t !== 0);
    const sierpinski = !mid && !twisted && (params.base ?? 1) === 1 && r === 0.5 ? (d === 2 ? 'the Sierpinski triangle: ' : d === 3 ? 'the Sierpinski tetrahedron: ' : '') : '';
    const article = /^[aeiou]/.test(shape.name) ? 'an' : 'a';
    return `${sierpinski}${shape.V + (mid ? shape.E : 0)} maps shrinking to ${r} toward the corners${mid ? ' and edge midpoints' : ''} of ${article} ${shape.name}${twisted ? `, twisted ${twists.map((t) => `${t}°`).join(' and ')}` : ''}`;
  }
  if (f.id === 'coupledRhythms') {
    const rates = rhythmRates(params);
    return `${rates.length} rhythms at ${rates.map((w) => String(Math.round(w * 1000) / 1000)).join(', ')} rad/s, coupling ${params.K ?? 0.05}`;
  }
  return f.label;
}
