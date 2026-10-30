import type { Vec3 } from '../../shared/protocol';

/**
 * The climb or dive of a straight move from `from` to `to`, in whole degrees: "climbs 32°",
 * "dives 15°", or "level" (under half a degree); empty when the move goes nowhere. A readout
 * to help judge diagonals; nothing in the game needs it.
 */
export function climbLabel(from: Vec3, to: Vec3): string {
  const across = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const up = to[1] - from[1];
  if (across < 0.5 && Math.abs(up) < 0.5) return '';
  const deg = Math.round((Math.atan2(up, across) * 180) / Math.PI);
  return deg === 0 ? 'level' : deg > 0 ? `climbs ${deg}°` : `dives ${-deg}°`;
}

/** A view ray this close to vertical (15°) can't pick a height: the vertical line is nearly a point. */
const STEEP = Math.sin((15 * Math.PI) / 180);

/**
 * Dragging a move's height: the height on the vertical line through (x, z) that comes closest to
 * the cursor's ray, so the marker stays under the cursor. Null when the view looks nearly
 * straight down or up (the line is almost a point on screen) or the closest point is behind the
 * camera; the caller then falls back to a plain drag.
 */
export function closestOnVertical(origin: Vec3, dir: Vec3, x: number, z: number): number | null {
  const len = Math.hypot(dir[0], dir[1], dir[2]);
  if (len === 0) return null;
  const d = [dir[0] / len, dir[1] / len, dir[2] / len];
  const across = 1 - d[1] * d[1];
  if (Math.sqrt(Math.max(0, across)) < STEEP) return null;
  // Closest points of the ray O + s·d and the line (x, t, z), with w = O − (x, 0, z).
  const w = [origin[0] - x, origin[1], origin[2] - z];
  const dw = d[0] * w[0] + d[1] * w[1] + d[2] * w[2];
  const s = (d[1] * w[1] - dw) / across;
  if (s < 0) return null;
  return (w[1] - d[1] * dw) / across;
}
