// The check at spawn: an object the game couldn't read is drawn again, and the recipe's objects
// always pass. And after the opening, objects are picked by weight.

import { describe, expect, it } from 'vitest';
import { NEWER, SECTOR_01_RECIPE } from '../src/content/recipes';
import { SightingSource, objectTraits } from '../src/sim/lifecycle';
import { baseNumbers, settingOf, type RecipeEntry } from '../src/sim/recipe';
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
    expect(spawnProblem(cell600, forkRng('check', '600'), true)).toBeNull();
  });

  it('passes every object the sector draws', () => {
    for (const e of SECTOR_01_RECIPE) expect(spawnProblem({ id: 'x', ...settingOf(e) }, forkRng('check', e.label)), e.label).toBeNull();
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
    const count = new Map<string, number>();
    for (let k = 0; k < SECTOR_01_RECIPE.length; k++) src.next(); // the opening: each once
    for (let k = 0; k < 4000; k++) {
      const g = src.next().identity!.split(':')[1].includes('off=2') ? 'half' : 'full';
      count.set(g, (count.get(g) ?? 0) + 1);
    }
    const full = (count.get('full') ?? 0) / (SECTOR_01_RECIPE.length - 1);
    const half = count.get('half') ?? 0;
    expect(NEWER.rectifiedTesseract.weight).toBe(0.5);
    expect(half / full).toBeGreaterThan(0.4);
    expect(half / full).toBeLessThan(0.6);
  });
});
