// The check at spawn: an object the game couldn't read is drawn again, and the recipe's objects
// always pass. And after the opening, objects are picked by weight.

import { describe, expect, it } from 'vitest';
import { CLOUDS, CLOUD_BASES, NEWER, SECTOR_01_RECIPE, TRIADS, TRIAD_BASES } from '../src/content/recipes';
import { SightingSource, objectTraits } from '../src/sim/lifecycle';
import { baseNumbers, recipeEntryFor, settingOf, type RecipeEntry } from '../src/sim/recipe';
import { forkRng } from '../src/sim/rng';
import { spawnProblem } from '../src/sim/spawnCheck';

const ring = (F: number) => ({ id: 'x', generator: 'ringFlow' as const, params: { N: 5, F }, radius: 34 });
const cell600 = { id: 'x', generator: 'mirrorShape' as const, params: { mirrors: 4, m1: 3, m2: 3, m3: 5, off: 1, omega1: 0.27, omega2: 0.19 }, radius: 24 };

describe('the check at spawn', () => {
  it('refuses a ring at rest: it barely moves, so it weighs almost nothing', () => {
    expect(spawnProblem(ring(0.5), forkRng('check', 'rest'))).toBe('it barely moves');
    expect(spawnProblem(ring(8), forkRng('check', 'chaos'))).toBeNull();
  });

  it('refuses the 600-cell, whose shadows are crowded from every side, unless its entry is marked hard', () => {
    expect(spawnProblem(cell600, forkRng('check', '600'))).toMatch(/no clear view/);
    expect(spawnProblem(cell600, forkRng('check', '600'), { hard: true })).toBeNull();
  });

  it('passes every object the sector draws', () => {
    for (const e of SECTOR_01_RECIPE) expect(spawnProblem({ id: 'x', ...settingOf(e) }, forkRng('check', e.label), e), e.label).toBeNull();
  });

  it('asks a cloud for its parts apart from as many views as the rest are clear from: its bases pass, a cube’s crowded parts never do', () => {
    const cloud = (params: Record<string, number>) => ({ id: 'x', generator: 'shrinkingMaps' as const, params, radius: 24 });
    expect(spawnProblem(cloud(CLOUD_BASES.cloud4), forkRng('check', 'c'), CLOUDS.cloud4)).toBeNull();
    expect(spawnProblem(cloud(CLOUD_BASES.cloud5), forkRng('check', 'c'), CLOUDS.cloud5)).toBeNull();
    expect(spawnProblem(cloud({ ...CLOUD_BASES.cloud4, base: 3 }), forkRng('check', 'c'), CLOUDS.cloud4)).toMatch(/too few/);
  });

  it('asks a triad flow for chaos at every moment, clear views like the rest’s, and no more weight than the ring of 5', () => {
    const triad = (params: Record<string, number>) => ({ id: 'x', generator: 'triadFlow' as const, params, radius: 32 });
    expect(spawnProblem(triad(TRIAD_BASES.chaos4), forkRng('check', 't'), TRIADS.chaos4)).toBeNull();
    // One the rule map drew that lies flat: its faintest direction is under 1% of its strongest.
    const flat = { dims: 4, pace: 0.3, t123a: -2, t123b: -2, t124a: 2, t124b: 1, t134a: 0, t134b: 1, t234a: 2, t234b: -2, w12: -1, w13: -1, w14: 0, w23: 0, w24: 1, w34: -1, F1: 1, F2: 11.5, F3: 8.5, F4: 1 };
    expect(spawnProblem(triad(flat), forkRng('check', 't'), TRIADS.chaos4)).toMatch(/flat/);
    // Twice as fast, four times the energy: heavier than the ring of 5.
    expect(spawnProblem(triad({ ...TRIAD_BASES.chaos4, pace: 0.6 }), forkRng('check', 't'), TRIADS.chaos4)).toMatch(/weighs more/);
  });

  it('an object whose numbers can only rest falls back to its middle numbers, the same in every world', () => {
    const resting: RecipeEntry = { label: 'a resting ring', family: 'ringFlow', weight: 1, radius: 34, numbers: { N: 5, F: [0, 0.5] } };
    const a = objectTraits('check-fallback', 0, resting);
    expect(a.params).toEqual(baseNumbers(resting));
    expect(objectTraits('check-fallback', 0, resting)).toEqual(a);
  });
});

describe('picking by weight', () => {
  it('after the opening, a half-weight object turns up about half as often as the rest', () => {
    const src = new SightingSource('weights', SECTOR_01_RECIPE);
    for (let k = 0; k < SECTOR_01_RECIPE.length; k++) src.next(); // the opening: each once
    const count = new Map<number, number>();
    for (let k = 0; k < 4000; k++) {
      const s = src.next();
      const i = recipeEntryFor(SECTOR_01_RECIPE, s.generator, s.params)!.index;
      count.set(i, (count.get(i) ?? 0) + 1);
    }
    /** How often an entry of this weight turned up, on average. */
    const often = (w: number) => {
      const of = SECTOR_01_RECIPE.flatMap((e, i) => (e.weight === w ? [i] : []));
      return of.reduce((s, i) => s + (count.get(i) ?? 0), 0) / of.length;
    };
    expect([NEWER.rectifiedTesseract.weight, TRIADS.chaos4.weight, TRIADS.chaos5.weight, CLOUDS.cloud4.weight, CLOUDS.cloud5.weight]).toEqual([0.5, 0.5, 0.5, 0.5, 0.5]);
    expect(often(0.5) / often(1)).toBeGreaterThan(0.4);
    expect(often(0.5) / often(1)).toBeLessThan(0.6);
  });
});
