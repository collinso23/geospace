import { describe, expect, it } from 'vitest';
import { SECTOR_01_RECIPE } from '../src/content/recipes';
import { START_FLEET } from '../src/content/sector01';
import { dist3, len3 } from '../src/sim/math/vec';
import { generateSector, type SectorSpec } from '../src/sim/sectorGen';

// A larger catalog than the live one, so placement is exercised properly.
const spec = (seed: string): SectorSpec => ({
  id: 't',
  name: 't',
  seed,
  radius: 1400,
  units: START_FLEET,
  recipe: [...SECTOR_01_RECIPE, ...SECTOR_01_RECIPE, ...SECTOR_01_RECIPE, ...SECTOR_01_RECIPE],
  clearZone: 420,
  separation: 300,
});

describe('sector generation', () => {
  it('is deterministic per seed and differs across seeds', () => {
    expect(generateSector(spec('a'))).toEqual(generateSector(spec('a')));
    expect(generateSector(spec('a')).anomalies.map((x) => x.pos)).not.toEqual(generateSector(spec('b')).anomalies.map((x) => x.pos));
  });

  it('places anomalies through the 3D volume, inside the sector, apart, and clear of the start', () => {
    for (const seed of ['a', 'b', 'c', 'd']) {
      const s = generateSector(spec(seed));
      for (const a of s.anomalies) {
        expect(len3(a.pos)).toBeGreaterThanOrEqual(420);
        expect(len3(a.pos) + a.radius).toBeLessThanOrEqual(1400 + 1e-6);
      }
      for (let i = 0; i < s.anomalies.length; i++)
        for (let j = i + 1; j < s.anomalies.length; j++)
          expect(dist3(s.anomalies[i].pos, s.anomalies[j].pos)).toBeGreaterThanOrEqual(300);
    }
    // Height is used: across seeds some anomalies sit far above or below the start plane.
    const heights = ['a', 'b', 'c', 'd'].flatMap((seed) => generateSector(spec(seed)).anomalies.map((a) => Math.abs(a.pos[1])));
    expect(Math.max(...heights)).toBeGreaterThan(500);
  });

  it('places landmarks beyond the sector edge', () => {
    const s = generateSector(spec('a'));
    expect(s.landmarks).toHaveLength(6);
    for (const l of s.landmarks) expect(len3(l.pos)).toBeGreaterThan(1400 * 1.6);
  });
});
