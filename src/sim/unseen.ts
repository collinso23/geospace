// The fix on something unseen (build order step 9b): the rules' deduction from the player's own
// soundings, and nothing else. It never reads the world: what it finds, an agent could find from the
// same soundings, and the game does the maths so the player needn't (pillar 1).

import { fmtMass } from '../shared/format';
import type { Sounding, UnseenView, Vec3 } from '../shared/protocol';
import { TICK_HZ } from '../shared/version';
import { add3, cross3, dot3, len3, scale3, sub3 } from './math/vec';
import { sin, hypot, sq } from './math/strict';

/**
 * How the deduction weighs its soundings. `window`: soundings within this many seconds of a group's
 * first are read together (three soundings 1,000 units apart take over 3 minutes to fly). `drift`: the
 * speed, units/s, a body may have moved through a group's soundings, allowed for in the ± a fix states
 * for its place and weight (hidden bodies moved 0.5 to 8 units/s, mostly 1 to 3: step 9b Part 0).
 * `steady`: the speed allowed for in whether soundings agree: a body moving faster reads as soundings
 * that disagree, "or it moved between them", rather than a fix that agrees with anything. `crossing`:
 * two lines closer to parallel than this (the sine of the angle between them) don't fix a place. `agree`: how many errors apart a third
 * sounding and the fix's prediction may be and still agree.
 */
export const UNSEEN = { window: 300, drift: 3, steady: 1.5, crossing: sin((10 * Math.PI) / 180), agree: 3 } as const;

/** The pull a point mass of signed strength `k` (G·M; above zero it pulls, below it pushes) gives at `at`. */
export function pullFrom(source: Vec3, k: number, at: Vec3): Vec3 {
  const d = sub3(source, at);
  const r = len3(d);
  return scale3(d, k / (r * r * r));
}

const unit = (v: Vec3): Vec3 => scale3(v, 1 / len3(v));

/** Two soundings' lines, where they come closest: the fix's place, how far they miss, and how far along each it lies. */
function cross(a: Sounding, b: Sounding): { at: Vec3; miss: number; ta: number; tb: number } {
  const ua = unit(a.residual), ub = unit(b.residual);
  const w = sub3(a.pos, b.pos);
  const c = dot3(ua, ub), d = dot3(ua, w), e = dot3(ub, w);
  const den = 1 - c * c;
  const ta = (c * e - d) / den, tb = (e - c * d) / den;
  const pa = add3(a.pos, scale3(ua, ta)), pb = add3(b.pos, scale3(ub, tb));
  return { at: scale3(add3(pa, pb), 0.5), miss: len3(sub3(pa, pb)), ta, tb };
}

/** Groups of soundings read together: each starts with a sounding and takes those within the window after it. */
function groups(soundings: readonly Sounding[]): Sounding[][] {
  const out: Sounding[][] = [];
  for (const s of soundings) {
    const g = out.at(-1);
    if (g && s.tick - g[0].tick <= UNSEEN.window * TICK_HZ) g.push(s);
    else out.push([s]);
  }
  return out;
}

/**
 * Fixes on whatever nothing known accounts for, one per group of soundings with two unexplained ones
 * whose lines cross. The two that cross best set the place (where their lines come closest) and the
 * strength (each one's size × its distance², which must agree); the side of each line it lies on says
 * whether it pulls (ahead) or pushes (behind). Every other sounding in the group is then a test: its
 * reading must match what the fix predicts there, within its errors. One that matches confirms the
 * fix; one that doesn't, or two lines that point opposite ways, mean the soundings disagree: more than
 * one unseen mass, or it moved between them. `G`: the law of gravity, to give the weight.
 */
export function findUnseen(soundings: readonly Sounding[], G: number): UnseenView[] {
  const out: UnseenView[] = [];
  for (const g of groups(soundings)) {
    const lines = g.filter((s) => s.unexplained && s.size > 0);
    // The pair whose lines cross most squarely.
    let best: [Sounding, Sounding] | null = null;
    let square = UNSEEN.crossing;
    for (let i = 0; i < lines.length; i++)
      for (let j = i + 1; j < lines.length; j++) {
        const sin = len3(cross3(unit(lines[i].residual), unit(lines[j].residual)));
        if (sin > square) [best, square] = [[lines[i], lines[j]], sin];
      }
    if (!best) continue;
    const [a, b] = best;
    const id = `unseen-${out.length + 1}`;
    const unweighed = [...new Set(g.flatMap((s) => s.unweighed))];
    const base = { id, tick: g.at(-1)!.tick, soundingIds: g.map((s) => s.id), unweighed };
    const c = cross(a, b);
    // How far a body may have moved through the group (the fix is as of its newest sounding), and how
    // far each line's own error carries.
    const span = (g.at(-1)!.tick - g[0].tick) / TICK_HZ;
    const spread = hypot((c.ta * a.sigma) / a.size, (c.tb * b.sigma) / b.size);
    // The ± it states (a body moving at `drift`), and what agreement allows (one moving at `steady`).
    const posError = hypot(c.miss / 2, spread, UNSEEN.drift * span);
    const steady = hypot(c.miss / 2, spread, UNSEEN.steady * span);
    const relOf = (s: Sounding, t: number, p: number) => hypot(s.sigma / s.size, (2 * p) / Math.abs(t));
    const ka = a.size * c.ta * c.ta * Math.sign(c.ta), kb = b.size * c.tb * c.tb * Math.sign(c.tb);
    const relA = relOf(a, c.ta, steady), relB = relOf(b, c.tb, steady);
    const k = (ka / sq(relA) + kb / sq(relB)) / (1 / sq(relA) + 1 / sq(relB));
    const stated = 1 / Math.sqrt(1 / sq(relOf(a, c.ta, posError)) + 1 / sq(relOf(b, c.tb, posError)));
    // Every sounding in the group, the two that made the fix included, must read what the fix predicts
    // there: within its own error (`agree` of them), and within what a body that moved at most `steady`
    // allows. That is a bound, not an error, so it isn't multiplied: a place off by δ turns a pull by up
    // to δ/r and changes its size by up to 2δ/r, √5·δ/r together.
    const slack = spread + UNSEEN.steady * span;
    const fits = (s: Sounding): boolean => {
      const want = pullFrom(c.at, k, s.pos);
      const r = Math.max(len3(sub3(c.at, s.pos)), 1);
      return len3(sub3(s.residual, want)) <= UNSEEN.agree * s.sigma + (len3(want) * Math.sqrt(5) * slack) / r;
    };
    // Opposite sides of their lines, lines that miss by more than that allows, or any sounding that
    // doesn't fit: the soundings disagree.
    const opposite = Math.sign(c.ta) !== Math.sign(c.tb);
    const missed = c.miss > UNSEEN.agree * spread + 2 * UNSEEN.steady * span + 1;
    if (opposite || missed || !g.every(fits)) {
      out.push({ ...base, tier: 'disagree', text: words('disagree', 0, 0, false, unweighed) });
      continue;
    }
    const tier = g.length > 2 ? 'confirmed' : 'fix';
    const weight = Math.abs(k) / G;
    const pushes = k < 0;
    out.push({
      ...base,
      tier,
      pos: c.at.map((x) => Math.round(x * 10) / 10) as Vec3,
      posError: Math.round(posError * 10) / 10,
      weight: Number(weight.toPrecision(3)),
      weightError: Number((weight * stated).toPrecision(2)),
      pushes,
      text: words(tier, weight, weight * stated, pushes, unweighed),
    });
  }
  return out;
}

/** A fix's words with the unweighed sightings named (the deduction knows them only by id). */
export function nameUnweighed(text: string, names: string[]): string {
  if (!names.length) return text;
  const one = names.length === 1;
  return text.replace("Some sightings in these soundings weren't weighed, so their pull", `${names.join(', ')} ${one ? "wasn't" : "weren't"} weighed, so ${one ? 'its' : 'their'} pull`);
}

/** A fix in plain words. `unweighed`: sightings whose pull is in its soundings (the view names them). */
function words(tier: UnseenView['tier'], weight: number, error: number, pushes: boolean, unweighed: string[]): string {
  if (tier === 'disagree') return 'The soundings disagree: more than one unseen mass, or it moved between them. Sense again, closer together in time.';
  // A range reads better than a ± as wide as the weight: a body that may have moved a few hundred
  // units through the soundings can't be weighed closely.
  const lo = weight - error, hi = weight + error;
  const about = `about ${fmtMass(weight)} (${lo > 0.1 * weight ? `${fmtMass(lo)} to ${fmtMass(hi)}` : `up to ${fmtMass(hi)}`})`;
  const what = pushes
    ? tier === 'confirmed'
      ? `Three soundings agree: something unseen, ${about}, pushes from there: a body in Nullspace, or a sighting of negative weight nobody has found. A ship sent there finds it if it is in our space.`
      : `Two soundings cross: something unseen, ${about}, pushes from there. If a third sounding agrees, it is a body in Nullspace, or a sighting of negative weight nobody has found.`
    : tier === 'confirmed'
      ? `Three soundings agree: something unseen, ${about}, pulls from there: a sighting nobody has found yet. Look there.`
      : `Two soundings cross: something unseen, ${about}, pulls from there. If a third sounding agrees, it is a sighting nobody has found yet.`;
  return unweighed.length ? `${what} Some sightings in these soundings weren't weighed, so their pull is in this too: weigh them, and sense again.` : what;
}
