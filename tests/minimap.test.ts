import { describe, expect, it } from 'vitest';
import { REACH, REACH_STEP, fromMap, mapReach, toMap } from '../src/client/ui/minimapFrame';

describe('the minimap (step 12, Part 6)', () => {
  const frame = (yaw: number) => ({ cx: 120, cy: 100, scale: 0.05, yaw });

  it('turns with the camera: its forward is up and its right is to the right', () => {
    for (const yaw of [0, 0.9, 2.4, -1.3]) {
      const f = frame(yaw);
      // As the camera rig pans: forward (-sin, -cos), right (cos, -sin) across.
      const [ux, uy] = toMap(f, -Math.sin(yaw) * 1000, -Math.cos(yaw) * 1000);
      expect(ux).toBeCloseTo(120, 6);
      expect(uy).toBeCloseTo(100 - 50, 6);
      const [rx, ry] = toMap(f, Math.cos(yaw) * 1000, -Math.sin(yaw) * 1000);
      expect(rx).toBeCloseTo(120 + 50, 6);
      expect(ry).toBeCloseTo(100, 6);
    }
  });

  it('a point clicked on the map is the point across drawn there', () => {
    const f = frame(0.7);
    for (const [x, z] of [[0, 0], [400, -250], [-1300, 900]]) {
      const [px, py] = toMap(f, x, z);
      const [bx, bz] = fromMap(f, px, py);
      expect(bx).toBeCloseTo(x, 6);
      expect(bz).toBeCloseTo(z, 6);
    }
  });

  it('reaches a little past where sightings arrive, and grows in steps for what lies further out', () => {
    expect(mapReach(1400, 900)).toBeCloseTo(1400 * REACH, 6);
    const base = 1400 * REACH;
    // Just past the base: one step; far out in the gap: as many steps as it takes, never a smooth zoom.
    expect(mapReach(1400, base)).toBeCloseTo(base * REACH_STEP, 6);
    const far = mapReach(1400, 9000);
    const steps = Math.log(far / base) / Math.log(REACH_STEP);
    expect(steps).toBeCloseTo(Math.round(steps), 9);
    expect(far).toBeGreaterThanOrEqual(9000 * 1.05);
  });
});
