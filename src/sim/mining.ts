import type { EnergyForm } from '../shared/protocol';
import { powInt } from './math/strict';

// The miner (build order step 11b; design/GAME_01_MINER_PLAN.md). It drains a confirmed sighting's
// motion by tides, gravity alone (step 11's point 23): a sighting whose motion turns raises a tide
// that turns with it, and a resonator in the miner, tuned to that rhythm, takes the energy, with a
// generator in place of friction. The draw follows the tidal torque on a spinning body from a mass
// beside it, the formula for the Moon slowing Earth's spin (Murray and Dermott, *Solar System
// Dynamics*, ch. 4): P = (3/2)·(k₂/Q)·G·m²·R⁵·Ω/r⁶. Tides fall with the cube of distance, so it
// works up close; as the sighting slows, Ω falls, and so does the draw. A resonator also takes at
// most a small share of the motion's energy each turn, so a light sighting drains over minutes.
// What it draws is the motion's energy as the sim counts it (physics.ts internalEnergy), taken from
// the sighting's heat as tides add to it: the operator's choice after measuring (2026-12-07).

/**
 * `coupling`: k₂/Q, how strongly a sighting answers the miner's tide, one chosen constant (Part 0,
 * 2026-12-07: a typical shape at its working range would give 1,000 a second without the cap per
 * turn). Raised from 439 to 1,200 in step 11f, once a full store's weight set the working range farther
 * out: a chaotic flow fills a Miner in a median 4 minutes (1.6 to 10), and the light families, held to
 * `perTurn`, draw the same as before. `resonator`: the miner's weight that raises the tide. `perTurn`: the most of a sighting's
 * motion energy it takes in one turn of that motion. `share`: what of the drawn energy reaches its
 * store in each form (orderly motion converts cleanly, jumbled motion only in part, as any heat
 * engine); the rest is radiated away. It works `gap` beyond its own hull and the sighting's
 * surface, or farther out where the sighting's pull would take more than `hold` of its engines (a
 * quarter to spare, build order step 11e). Its circle there speeds up by at most `spinUp` u/s²: beside
 * a heavy sighting most of its thrust holds it in place, and a circle at full speed at once dragged it
 * in. When it stops beside a sighting whose pull set its range, it backs out at `clearRate` u/s to
 * where the pull takes at most `clear` of its engines, and lets go once it is behind the sighting as it
 * goes, so the sighting coasts away from it.
 * It tunes for `tuneSeconds`, and stops when it gathers less than `least` a second. The sighting's
 * motion is lowered in steps of `step` of its energy, recorded as tides' changes are.
 */
export const MINING = {
  coupling: 1200,
  resonator: 40,
  perTurn: 0.05,
  share: { spin: 0.9, rhythm: 0.75, heat: 0.3 } as Record<EnergyForm, number>,
  gap: 5,
  hold: 0.75,
  spinUp: 0.5,
  clear: 0.25,
  clearRate: 2,
  tuneSeconds: 5,
  least: 0.05,
  step: 0.01,
} as const;

/** The form each family's motion gives, and those families in words: spin from rigid turns, rhythm from regular ones, heat from chaos. */
export const FORMS: Record<EnergyForm, { generators: readonly string[]; words: string }> = {
  spin: { generators: ['mirrorShape', 'shrinkingMaps'], words: 'shapes and clouds' },
  rhythm: { generators: ['phaseFlow'], words: 'tori and the loop' },
  heat: { generators: ['ringFlow', 'triadFlow'], words: 'chaos' },
};

/** The form a family's motion gives (FORMS), or null for one that gives none. */
export function formOf(generator: string): EnergyForm | null {
  return (['spin', 'rhythm', 'heat'] as const).find((f) => FORMS[f].generators.includes(generator)) ?? null;
}

/**
 * How fast a sighting's motion runs, radians a second: for a rigid turn of its model's unit extent,
 * its mean energy per unit of mass is ½Ω², so Ω = √(2·energy), times its pace (the shapes' 0.2 to
 * 0.35 come out right).
 */
export const motionRate = (meanEnergy: number, pace: number): number => Math.sqrt(2 * Math.max(0, meanEnergy)) * pace;

/**
 * Where a miner that stops beside a sighting backs out to (build order step 11e): outside it, and no
 * nearer than where the sighting's pull takes `clear` of its engines. Beside a light sighting that is
 * where it already works, so it lets go at once.
 */
export function clearRange(radius: number, mass: number, minerRadius: number, engines: number, G: number): number {
  return Math.max(radius + minerRadius + MINING.gap, Math.sqrt((G * Math.abs(mass)) / (MINING.clear * engines)));
}

/** Where a miner works beside a sighting: outside it, and no nearer than where the sighting's pull takes `hold` of its engines. */
export function workingRange(radius: number, mass: number, minerRadius: number, engines: number, G: number): number {
  return Math.max(radius + minerRadius + MINING.gap, Math.sqrt((G * Math.abs(mass)) / (MINING.hold * engines)));
}

/**
 * What a miner draws from a sighting a second: the tidal torque's power at distance `r` from a body
 * of radius `R` whose motion runs at `omega`, capped at `perTurn` of the motion's energy `E` each turn.
 */
export function drawPower(p: { G: number; R: number; omega: number; r: number; E: number }): number {
  if (!(p.omega > 0) || !(p.E > 0) || !(p.r > 0)) return 0;
  const tidal = 1.5 * MINING.coupling * p.G * MINING.resonator * MINING.resonator * (powInt(p.R, 5) / powInt(p.r, 6)) * p.omega;
  const perTurn = (MINING.perTurn * p.E * p.omega) / (2 * Math.PI);
  return Math.max(0, Math.min(tidal, perTurn));
}
