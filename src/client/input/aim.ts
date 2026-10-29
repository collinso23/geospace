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
