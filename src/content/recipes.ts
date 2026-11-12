import type { Recipe, RecipeEntry, TriadReach } from '../sim/recipe';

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
 * (`npm run rulemap -- triad`, 2026-11-12), chaos at every probe (λ above 2), clear from about a
 * third of random views, and no heavier than the ring of 5.
 */
export const TRIAD_BASES = {
  chaos4: { dims: 4, pace: 0.3, t123a: 2, t123b: 2, t124a: 2, t124b: 0, t134a: -2, t134b: -2, t234a: -2, t234b: 0, w12: 0, w13: 0, w14: 1, w23: -1, w24: -1, w34: 1, F1: 3, F2: 11, F3: 5.5, F4: 0.5 },
  chaos5: {
    dims: 5, pace: 0.3,
    t123a: 1, t123b: 2, t124a: 0, t124b: -2, t125a: -2, t125b: 0, t134a: 1, t134b: -2, t135a: -1, t135b: 0, t145a: 2, t145b: -1, t234a: 1, t234b: 1, t235a: -1, t235b: -1, t245a: -2, t245b: 0, t345a: 0, t345b: -2,
    w12: 1, w13: 0, w14: -1, w15: -1, w23: 0, w24: 1, w25: 0, w34: 1, w35: 1, w45: 0,
    F1: 8.5, F2: 7, F3: 12, F4: 11.5, F5: 2.5,
  },
} as const satisfies Record<string, Record<string, number>>;

/** Sector 01's recipe. */
export const SECTOR_01_RECIPE: Recipe = [
  CLASSIC.cell24, CLASSIC.tesseract, CLASSIC.cell16, CLASSIC.cell5, CLASSIC.ring5, CLASSIC.ring6, CLASSIC.torus, CLASSIC.torusFaint, CLASSIC.loop,
  NEWER.rectifiedTesseract,
];
