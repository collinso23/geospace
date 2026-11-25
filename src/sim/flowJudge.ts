import type { AnomalyModel } from './anomalies/spec';
import { lyapunovBenettin } from './instruments/dynamicsProbe';
import { WATCH_SECONDS, periodicityResidual } from './instruments/projection';
import { covariance, symmetricEigen } from './math/linalg';
import { distN, normN } from './math/vec';
import { sq } from './math/strict';

// Telling what a flow does from its hidden truth, for the check at spawn and the rule maps: chaos or
// calm, whether it spans every direction it has, whether it has settled, and whether the shadow's
// closing test can read it without being misled. A drawn flow must sit clearly on one side of every
// line the game's instruments draw, at every moment a sighting of it could be watched.

/** Chaos: its largest Lyapunov exponent (model time) clearly above the probe's line (0.12 at best quality). */
export const CHAOS_LINE = 0.25;
/**
 * Calm: within this of zero at every moment, so a probe at best quality reads it as chaos less
 * than once in a thousand. (On a loop, the probe's estimate over its 40 units of model time wanders
 * with the loop's changing speed, so a loop of uneven speed can't be judged calm.)
 */
export const CALM_LINE = 0.03;
/** Its faintest direction, as a share of its strongest, at every moment: well above what a deep scan hears (1%). */
export const FAINTEST = 0.025;
/** A path that closes this well within the watch closes for any instrument (the line is 0.05; the error is always upward). */
export const CLOSES = 0.02;
/** A path whose closest self-repeat is above this never reads as a close call, at any quality down to a half. */
export const NEVER_NEAR = 0.1;
/** Game seconds it is watched ahead: past a sighting's starting phase and much of its life. */
export const LOOK_AHEAD = 600;
/** How often, in game seconds, its trail is judged while watched ahead; its motion is probed every other time. */
const MOMENT = 60;

export type FlowRegime = 'chaotic' | 'calm' | 'unclear' | 'rest' | 'flat';
export type FlowWant = 'chaotic' | 'calm';

export interface FlowJudgement {
  /** What it does at first look. */
  regime: FlowRegime;
  /** Its largest Lyapunov exponent (model time) at every other moment judged, the first now. */
  lambdas: number[];
  /** The energy of its motion (what it weighs follows) at each moment judged. */
  energies: number[];
  /** Its faintest direction's share of its strongest, the least over every moment judged. */
  faintest: number;
  /** Its closest self-repeat over its trail (the closing test, read perfectly), at each moment judged. */
  residuals: number[];
  /** Its last 50 s repeat within CLOSES, at every moment judged: a loop that closes within the watch. */
  closesInWatch: boolean;
  /** It doesn't close within the watch, but does over LOOK_AHEAD: a loop too slow to tell from one that never closes. */
  slowLoop?: boolean;
  /** How many moments its closest self-repeat sat at or below NEVER_NEAR: a reading may be too close to call, or (below CLOSES) close. */
  nearLine: number;
  /** Its spread after LOOK_AHEAD against its spread now (1: it has settled into what it does). */
  spreadLater?: number;
  /** Whether it was watched ahead (with a want, a flow plainly not that at first look isn't). */
  lookedAhead: boolean;
}

/** Root-mean-square distance of its trail from its middle. */
function spreadOf(trail: number[][]): number {
  const n = trail.length;
  const mid = trail[0].map((_, k) => trail.reduce((s, p) => s + p[k], 0) / n);
  return Math.sqrt(trail.reduce((s, p) => s + sq(distN(p, mid)), 0) / n);
}

/** Its faintest direction's share of its strongest, over its trail. */
function faintestOf(trail: number[][]): number {
  const v = symmetricEigen(covariance(trail)).values;
  return Math.max(0, v[v.length - 1]) / Math.max(v[0], 1e-300);
}

const trailOf = (m: AnomalyModel) => {
  const s = m.structure();
  if (s.kind !== 'continuous') throw new Error('judgeFlow: not a flow');
  return s.trail;
};

/**
 * What a flow does. With `want`, a flow plainly not that at first look (at rest, flat, or on the
 * wrong side of the probe's lines) is not watched ahead, which is most of the cost.
 */
export function judgeFlow(model: AnomalyModel, want?: FlowWant): FlowJudgement {
  const trail = trailOf(model);
  const diameter = 2 * model.scale;
  const watch = WATCH_SECONDS * 10;
  const j: FlowJudgement = { regime: 'unclear', lambdas: [], energies: [], faintest: 1, residuals: [], closesInWatch: true, nearLine: 0, lookedAhead: false };
  // At rest: no spread to speak of, against where it sits.
  if (spreadOf(trail) < 1e-6 * (1 + normN(model.center))) return { ...j, regime: 'rest', faintest: 0 };
  j.faintest = faintestOf(trail);
  if (j.faintest < FAINTEST) {
    j.regime = 'flat';
    if (want) return j;
  }
  const judgeMoment = (m: AnomalyModel, t: number[][], probe: boolean) => {
    const r = periodicityResidual(t, diameter);
    j.residuals.push(r);
    j.faintest = Math.min(j.faintest, faintestOf(t));
    if (!(periodicityResidual(t.slice(-watch), diameter) < CLOSES)) j.closesInWatch = false;
    if (r <= NEVER_NEAR) j.nearLine++;
    j.energies.push(m.energy());
    if (probe) j.lambdas.push(lyapunovBenettin(m));
  };
  judgeMoment(model, trail, true);
  const lambda = j.lambdas[0];
  if (j.regime !== 'flat') j.regime = lambda > CHAOS_LINE ? 'chaotic' : Math.abs(lambda) < CALM_LINE ? 'calm' : 'unclear';
  if (want && j.regime !== want) return j;

  // Watched ahead: still the same, at every moment?
  const ahead = model.clone();
  const long: number[][] = [];
  for (let t = 1; t <= LOOK_AHEAD * 10; t++) {
    ahead.advance(0.1);
    if (t % 5 === 0) long.push(ahead.observable());
    if (t % (MOMENT * 10) === 0) judgeMoment(ahead, trailOf(ahead), t % (MOMENT * 20) === 0);
  }
  j.lookedAhead = true;
  j.spreadLater = spreadOf(trailOf(ahead)) / spreadOf(trail);
  // A loop slower than the watch closes somewhere over the long run (sampled every half second).
  j.slowLoop = !j.closesInWatch && periodicityResidual(long, diameter) < CLOSES + 0.01;
  return j;
}

/** Why a judged flow isn't the wanted kind, read cleanly at every moment; null when it is. */
export function flowProblem(j: FlowJudgement, want: FlowWant): string | null {
  if (j.regime !== want) return `it is ${j.regime === 'unclear' ? 'neither chaotic nor calm' : j.regime === 'rest' ? 'at rest' : j.regime === 'flat' ? 'flat (a direction too faint to hear)' : j.regime}`;
  if (!j.lookedAhead) return 'it was not watched ahead';
  if (want === 'chaotic' ? !j.lambdas.every((l) => l > CHAOS_LINE) : !j.lambdas.every((l) => Math.abs(l) < CALM_LINE)) return 'its motion leaves the probe’s clear side at some moment';
  if (j.faintest < FAINTEST) return 'a direction grows too faint to hear at some moment';
  const s = j.spreadLater ?? NaN;
  if (!(s > 0.8 && s < 1.25)) return 'it is still settling';
  if (want === 'calm') {
    if (j.slowLoop) return 'it is a loop slower than the watch';
    if (!j.closesInWatch && j.residuals.some((r) => r <= NEVER_NEAR)) return 'it nearly closes';
    return null;
  }
  // A chaotic path may come near itself at one moment (a reading then is weak, or closes beside a
  // chaotic probe, which is still chaos); more often and it is too slow or too orderly to read cleanly.
  if (j.nearLine > 1) return `it nearly closes at ${j.nearLine} moments`;
  return null;
}
