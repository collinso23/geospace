import { FEED, type SectorLife } from '../sim/lifecycle';
import type { Laws } from '../sim/physics';

// Sector 01's rules that are no secret: its laws, and how its sightings come and go. Kept apart from
// sector01.ts, which holds hidden specs and must never reach the page (pillar 5), so the page and the
// agent help can read them (CLAUDE.md › One source for every game fact).

/**
 * The sector's physics: real vacuum gravity. What each anomaly weighs comes from its own motion
 * (physics.ts anomalyMass). The chaotic flows move by far the fastest for their size, so they are
 * the heavyweights (about 100× the rest): with these laws one pulls about 2 units/s² at a
 * parallax pair's stations and about 5 at the Flow Probe's (its engines at about half), and from
 * inside the heaviest no Flow Probe can climb out; a rigid shape barely pulls at all.
 * Tuned 2026-10-30 from a sweep of 256 worlds (lab/sweeps/gravity.html): "felt, not wild".
 *
 * Light speed 100 (build order step 8): nothing reaches it. Ships cruise at a quarter of it at most;
 * a fall through the heaviest flow reaches about 0.43 of it, where clocks run up to 12% slow.
 * Kept well above the deepest well's pull (2Φ/c² at most about 0.2), so the weak-field formulas hold.
 */
export const LAWS_01: Laws = { G: 1, massScale: 0.15, c: 100 };

/**
 * Sightings come and go: about 10 minutes each unwatched (the heavy flows 1.3 to 1.7 times as long:
 * lifeByWeight, build order step 10a), 3 to 6 alive, a new one about every 2 minutes, coasting in
 * slowly (in a vacuum nothing slows them: faster arrivals mostly coasted out of the sector before
 * their clocks ran out). Tuning numbers, to be adjusted after playtesting. Some weigh below zero
 * (build order step 10a, Part 4): 25% of arrivals, about one every 10 minutes, at most two alive,
 * heavyweights included (measured: none drove a sighting out within its life). Raised from 4% and
 * one alive for the step 10 playtest (2026-12-04), to be tuned down after it. What can be sighted
 * (its recipe) is sector01.ts's, and hidden.
 */
export const LIFE_01: Omit<SectorLife, 'recipe'> = {
  // 600 s and six places since step 11f (the operator asked for longer lives): measured over 32 game hours,
  // about 28 arrivals an hour (29.7 at 480 s and five), 5.75 alive at once (4.85), a rhythm source alive 68%
  // of the time (60%). Longer lives with five places alone gave fewer arrivals (25 an hour).
  lifetime: 600,
  lifeWeight: 0.1,
  startAlive: 3,
  minAlive: 3,
  maxAlive: 6,
  spawnEvery: 120,
  arrival: [0.5, 1],
  clearOfShips: 500,
  separation: 420,
  // The safeguard: `on: false` and no sighting weighs below zero.
  negative: { on: true, share: 0.25, most: 2 },
  // Fed by what it holds (the refill, rules v43).
  feed: FEED,
};
