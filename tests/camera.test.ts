import { describe, expect, it } from 'vitest';
import { keyPanSpeed } from '../src/client/input/camera';

describe('key pan speed', () => {
  it('grows with the square root of the distance', () => {
    expect(keyPanSpeed(170)).toBeCloseTo(195.6, 0);
    expect(keyPanSpeed(2750)).toBeCloseTo(786.6, 0);
    expect(keyPanSpeed(4200)).toBeCloseTo(972.1, 0);
  });

  it('never runs more than 1.4× the old screen-relative speed up close', () => {
    expect(keyPanSpeed(50)).toBeCloseTo(67.2, 1);
    expect(keyPanSpeed(14)).toBeCloseTo(18.8, 1);
    // The two curves meet at about 125.
    expect(keyPanSpeed(124)).toBeCloseTo(1.344 * 124, 6);
    expect(keyPanSpeed(126)).toBeCloseTo(15 * Math.sqrt(126), 6);
  });

  it('is slower than before at map zoom', () => {
    for (const d of [500, 1000, 2750, 4200]) expect(keyPanSpeed(d)).toBeLessThan(0.96 * d);
  });
});
