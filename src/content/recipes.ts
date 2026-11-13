import { cloudNumbers, triadNumbers, type CloudReach, type Recipe, type RecipeEntry, type TriadReach } from '../sim/recipe';

// What the sectors draw: rule-family bodies, each with its numbers fixed or in a range on its grid.
//
// The first nine are the game's look-alike puzzles, kept exactly:
//  · four regular 4D shapes, told apart by counting a clean shadow;
//  · a calm torus in 5D and one in 6D with a faint direction (a quick scan misses it);
//  · a torus and a loop: watched too briefly, the loop passes for a flow that never repeats;
//  · Lorenz-96 chaos with 5 cells and with 6 (6 directions, like the faint torus).
// Natural variation: each object draws its own numbers within its ranges, as it draws its size, so
// what it weighs never names its kind. The ring of 5 is driven at 8.35–8.7: below about 7.9 it falls
// into a periodic window (a loop, not chaos), and near 8 it often nearly repeats (measured 2026-11-12).
// Then, half as likely, a rectified tesseract (build order step 2), two triad flows, chaos in 4D and
// in 5D, whose numbers each world draws for itself (step 3), and two shrinking-map clouds, in 4D and in
// 5D, drawn the same way (step 4).
// The loop's period stays within the 50 s watch (36–44 s); the
// tori keep their rates (varied, the two motions could fall nearly in step and hide the faint
// direction); the faint direction may only grow louder.

const spins = (omega1: [number, number], omega2: [number, number]) => ({ omega1, omega2 });

/** Today's nine, as rule-family settings. */
export const CLASSIC = {
  cell24: { label: '24-cell', family: 'mirrorShape', weight: 1, radius: 26, numbers: { mirrors: 4, m1: 3, m2: 4, m3: 3, off: 1, ...spins([0.28, 0.34], [0.16, 0.18]) } },
  tesseract: { label: 'tesseract', family: 'mirrorShape', weight: 1, radius: 24, numbers: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, ...spins([0.25, 0.29], [0.18, 0.2]) } },
  cell16: { label: '16-cell', family: 'mirrorShape', weight: 1, radius: 22, numbers: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 8, ...spins([0.21, 0.25], [0.27, 0.31]) } },
  cell5: { label: '5-cell', family: 'mirrorShape', weight: 1, radius: 20, numbers: { mirrors: 4, m1: 3, m2: 3, m3: 3, off: 1, ...spins([0.32, 0.38], [0.19, 0.23]) } },
  ring5: { label: 'Lorenz-96 ring of 5', family: 'ringFlow', weight: 1, radius: 34, numbers: { N: 5, F: [8.35, 8.7] } },
  ring6: { label: 'Lorenz-96 ring of 6', family: 'ringFlow', weight: 1, radius: 36, numbers: { N: 6, F: [7.6, 8.4] } },
  torus: { label: 'torus', family: 'phaseFlow', weight: 1, radius: 30, numbers: { paths: 2, w1: 0.21, w2: 0.34, faint: 0 } },
  torusFaint: { label: 'torus with a faint direction', family: 'phaseFlow', weight: 1, radius: 30, numbers: { paths: 2, w1: 0.19, w2: 0.31, faint: [0.37, 0.4] } },
  loop: { label: 'loop', family: 'phaseFlow', weight: 1, radius: 30, numbers: { paths: 1, period: [36, 44] } },
} as const satisfies Record<string, RecipeEntry>;

/**
 * New in build order step 2: what the faceted classification can now read, half as likely as the
 * nine once each has appeared. Of the operator's four (2026-11-12), only those whose clear views are
 * about as common as today's (18–55% of random views, scripts/clarity-survey.ts) are in. Left out: the
 * cube and the icosahedron (a 3D shape seen in 3D loses nothing, so every view is clear: 100%), and
 * two locked rhythms (91% clear, and some clear views read the loop wrong).
 */
export const NEWER = {
  rectifiedTesseract: { label: 'rectified tesseract', family: 'mirrorShape', weight: 0.5, radius: 24, numbers: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 2, ...spins([0.25, 0.31], [0.17, 0.21]) } },
} as const satisfies Record<string, RecipeEntry>;

/**
 * The reach a triad flow is drawn over (the lab's Draw another): each triad's two numbers −2 to 2,
 * each turning pair −1 to 1, each drive 0 to 12. None flies apart. Pace 0.3, so the chaotic ones weigh
 * about what the ring of 5 does (at 0.5 they weighed 2 to 2.6 times as much, median; measured
 * 2026-11-12). See `npm run rulemap -- triad` for what they make.
 */
export const TRIAD_DRAW: TriadReach = { triads: [-2, 2], turning: [-1, 1], drive: [0, 12], pace: 0.3 };

/**
 * Each triad flow's fallback when no draw passes the check at spawn: from the rule map
 * (`npm run rulemap -- triad`, 2026-11-12), chaos at every probe (λ at least 1.7 and 2.2; the ring of
 * 5's is about 0.7), clear from about a third of random views, at most 0.9 of the ring of 5's weight,
 * and passing its entry's own check at spawn.
 */
export const TRIAD_BASES = {
  chaos4: { dims: 4, pace: 0.3, t123a: 2, t123b: 1, t124a: 1, t124b: -2, t134a: 2, t134b: 1, t234a: 2, t234b: 0, w12: 0, w13: -1, w14: 0, w23: 1, w24: -1, w34: -1, F1: 6.5, F2: 7.5, F3: 11.5, F4: 1.5 },
  chaos5: {
    dims: 5, pace: 0.3,
    t123a: -1, t123b: -1, t124a: -2, t124b: 1, t125a: 2, t125b: -1, t134a: 2, t134b: 1, t135a: 2, t135b: -2, t145a: -2, t145b: 1, t234a: 1, t234b: 1, t235a: -1, t235b: 2, t245a: 1, t245b: 0, t345a: 1, t345b: 2,
    w12: 1, w13: 1, w14: 1, w15: -1, w23: -1, w24: -1, w25: -1, w34: 0, w35: -1, w45: -1,
    F1: 6.5, F2: 4.5, F3: 2, F4: 4, F5: 10.5,
  },
} as const satisfies Record<string, Record<string, number>>;

/** A triad flow's motion may have a mean energy of at most this: at radius 32 it then weighs no more than the ring of 5 (energy about 2.13 at radius 34). */
const TRIAD_HEAVIEST = 2.5;

/** A triad flow the sector draws: d parts over TRIAD_DRAW, chaos at every moment, falling back to its base. */
const triad = (label: string, d: number, base: Record<string, number>): RecipeEntry => ({
  label,
  family: 'triadFlow',
  weight: 0.5,
  radius: 32,
  numbers: triadNumbers(d, TRIAD_DRAW),
  want: 'chaotic',
  base,
  redraws: 100,
  clearShare: [0.18, 0.55],
  energy: [0, TRIAD_HEAVIEST],
});

/**
 * New in build order step 3: polynomial flows, as triad flows (the operator's choice, 2026-11-12), half
 * as likely as the nine. Each world draws its own numbers over TRIAD_DRAW, up to 100 times, keeping the
 * first that is chaos at every moment it could be watched over the next ten minutes
 * (src/sim/flowJudge.ts), clear from 18–55% of random views like the rest, and no heavier than the
 * ring of 5; otherwise its base. About 4% of draws pass with 4 parts and 12% with 5 (the rule map).
 * The one in 5D is the same kind as the ring of 5: no reading tells them apart, only a confirmed
 * discovery's revealed rule. A calm one waits: on a loop of uneven speed the probe's estimate wanders
 * past the calm line, so a probe could read it as chaos.
 */
export const TRIADS = {
  chaos4: triad('triad flow, chaotic, 4D', 4, TRIAD_BASES.chaos4),
  chaos5: triad('triad flow, chaotic, 5D', 5, TRIAD_BASES.chaos5),
};

/**
 * The reach shrinking-map clouds are drawn over (the lab's Draw another, and the sector from build
 * order step 4): a simplex or a cross, each part 0.25–0.45 the size of the whole, twisted 0–90° in
 * steps of 15, corners only. In this reach a cloud's parts stand apart in about 15–60% of random 3D
 * shadows; at a half they touch and never stand apart, and a cube's 16 parts always crowd (measured
 * 2026-11-12).
 */
export const CLOUD_DRAW: CloudReach = { base: [1, 2], ratio: [0.25, 0.45], twist: [0, 90] };
/**
 * The sector's reach in 4D and 5D: CLOUD_DRAW with its shrink narrowed to where some base's parts
 * stand apart from 18–55% of views at every twist (the rule map, 2026-11-13): in 4D a simplex at
 * 0.35–0.4 or a cross at 0.35, in 5D a simplex at 0.3 or a cross at 0.25. Draws outside them almost
 * never pass, so the narrower reach keeps the same objects for half as many draws.
 */
export const CLOUD_REACH = {
  4: { ...CLOUD_DRAW, ratio: [0.35, 0.4] },
  5: { ...CLOUD_DRAW, ratio: [0.25, 0.3] },
} as const satisfies Record<number, CloudReach>;
/** How fast the sector's clouds turn: much as the mirror shapes do. */
export const CLOUD_SPIN = { omega1: [0.24, 0.32], omega2: [0.16, 0.22] } as const;

/**
 * Each cloud's base setting, from the rule map (`npm run rulemap -- maps`): drawn over CLOUD_REACH,
 * passing its entry's check, its parts apart from nearest the middle of 30–45% of 96 random views.
 */
export const CLOUD_BASES = {
  cloud4: { base: 1, dims: 4, ratio: 0.4, twist1: 45, twist2: 60, midpoints: 0, omega1: 0.24, omega2: 0.16 },
  cloud5: { base: 1, dims: 5, ratio: 0.3, twist1: 0, twist2: 30, midpoints: 0, omega1: 0.25, omega2: 0.22 },
} as const satisfies Record<string, Record<string, number>>;

/** A cloud the sector draws: d dimensions over its reach, its parts apart from as many views as the rest are clear from, falling back to its base. */
const cloud = (label: string, d: 4 | 5, base: Record<string, number>): RecipeEntry => ({
  label,
  family: 'shrinkingMaps',
  weight: 0.5,
  radius: 24,
  numbers: cloudNumbers(d, CLOUD_REACH[d], CLOUD_SPIN),
  base,
  redraws: 24,
  clearShare: [0.18, 0.55],
  // A cloud never changes shape, so its share of clear views is fixed: measured closely, on 96 views,
  // since each world keeps the first draw that passes, and 24 would let a few far outside the band by.
  clearViews: 96,
});

/**
 * New in build order step 4: shrinking maps, as clouds in 4D and in 5D (the operator's choice,
 * 2026-11-12), half as likely as the nine. Each world draws its own numbers over CLOUD_REACH, up to
 * 24 times, keeping the first whose parts stand apart from 18–55% of 96 random views, like the rest's
 * clear views; otherwise its base. Where its parts stand apart a shadow counts them and reads their
 * size, and the dimension it fills follows exactly. Two clouds told apart only by their twist are one
 * kind: only a confirmed discovery's revealed rule tells them apart.
 */
export const CLOUDS = {
  cloud4: cloud('self-similar cloud, 4D', 4, CLOUD_BASES.cloud4),
  cloud5: cloud('self-similar cloud, 5D', 5, CLOUD_BASES.cloud5),
};

/** Sector 01's recipe. */
export const SECTOR_01_RECIPE: Recipe = [
  CLASSIC.cell24, CLASSIC.tesseract, CLASSIC.cell16, CLASSIC.cell5, CLASSIC.ring5, CLASSIC.ring6, CLASSIC.torus, CLASSIC.torusFaint, CLASSIC.loop,
  NEWER.rectifiedTesseract,
  TRIADS.chaos4, TRIADS.chaos5,
  CLOUDS.cloud4, CLOUDS.cloud5,
];
