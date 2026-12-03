import { frameOf, type GalaxyInfo, type UnitView } from '../../shared/protocol';

/** A span of game seconds in round words. */
function spanWords(seconds: number): string {
  if (seconds < 90) return `${Math.max(1, Math.round(seconds / 10) * 10)} s`;
  if (seconds < 90 * 60) return `${Math.round(seconds / 60)} min`;
  return `${(seconds / 3600).toFixed(1)} h`;
}

const thousands = (x: number) => Math.round(x).toLocaleString('en-GB');

/**
 * A ship in the gap beyond a galaxy (build order step 10c), in words: the galaxy it is closing on
 * fastest, how far that galaxy's middle is and how long it would take at the ship's speed now, or
 * that it is closing on none. Only what the player knows: where each galaxy lies (public) and the
 * ship's own motion; never where a rim begins. Null for a ship inside a galaxy.
 */
export function tripWords(u: Pick<UnitView, 'galaxy' | 'pos' | 'vel'>, galaxies: readonly GalaxyInfo[], home: string): string | null {
  if (!u.galaxy?.endsWith(':gap')) return null;
  const from = galaxies.find((g) => g.id === frameOf(u.galaxy, home));
  if (!from) return 'In the gap';
  let best: { g: GalaxyInfo; dist: number; closing: number } | null = null;
  for (const g of galaxies) {
    const d = [g.at[0] - from.at[0] - u.pos[0], g.at[1] - from.at[1] - u.pos[1], g.at[2] - from.at[2] - u.pos[2]];
    const dist = Math.hypot(d[0], d[1], d[2]);
    if (dist < 1) continue;
    const closing = (u.vel[0] * d[0] + u.vel[1] * d[1] + u.vel[2] * d[2]) / dist;
    if (closing > 0.5 && (!best || closing > best.closing)) best = { g, dist, closing };
  }
  const where = `In the gap beyond ${from.name}`;
  if (!best) return `${where} · closing on no galaxy · ${thousands(Math.hypot(...u.pos))} from its middle`;
  return `${where} · ${best.g.name}: ${thousands(best.dist)} to its middle, about ${spanWords(best.dist / best.closing)} at this speed`;
}
