import { describe, expect, it } from 'vitest';
import { closestOnVertical } from '../src/client/input/aim';

describe('height drag along a vertical line', () => {
  it('finds the height where a level ray crosses the line', () => {
    expect(closestOnVertical([0, 30, -100], [0, 0, 1], 0, 0)).toBeCloseTo(30, 9);
  });

  it('finds the closest height when the ray passes beside the line', () => {
    // From (−100, 50, 0) looking along +x and slightly down; the line is at x = 0, z = 5.
    const y = closestOnVertical([-100, 50, 0], [1, -0.2, 0], 0, 5)!;
    expect(y).toBeCloseTo(30, 6);
  });

  it('keeps the marker still when the ray passes through it', () => {
    // A ray from a camera above and behind, through the point (10, 20, 30).
    const o: [number, number, number] = [-50, 120, -40];
    const p = [10, 20, 30];
    const dir: [number, number, number] = [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
    expect(closestOnVertical(o, dir, 10, 30)).toBeCloseTo(20, 9);
  });

  it('gives up when looking nearly straight down the line', () => {
    expect(closestOnVertical([0, 500, 0], [0.1, -1, 0], 0, 0)).toBeNull();
  });

  it('gives up when the line is behind the camera', () => {
    expect(closestOnVertical([0, 0, 0], [0, 0, 1], 0, -50)).toBeNull();
  });
});
