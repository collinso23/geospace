
import { KIND_NAME } from '../../sim/kinds';/**
 * A sighting's clock as the HUD shows it: how much of its time is left, and why it drains as
 * it does. Read only from the view's `clock { left, rate }` and `fading` — what agents get too —
 * and never in seconds.
 */
export type ClockState = 'draining' | 'watched' | 'held' | 'fed' | 'refilling' | 'fading';

export interface Clock {
  left: number;
  rate: number;
  held?: true;
  fed?: true;
  refilling?: true;
}

/**
 * Running back up first (it climbs, even out of fading); then fading; held by the Anchor; slowed by
 * what it holds in orbit (the refill, rules v43); watched; or draining. Each from the view's own
 * flags, never guessed from how low the rate is.
 */
export function clockState(c: Clock, fading?: boolean): ClockState {
  if (c.refilling) return 'refilling';
  if (fading) return 'fading';
  if (c.held) return 'held';
  if (c.fed) return 'fed';
  return c.rate < 1 ? 'watched' : 'draining';
}

/** Ring and bar colours, by state. */
export const CLOCK_COLOR: Record<ClockState, number> = {
  draining: 0x8fb4e8,
  watched: 0x9fe6c8,
  held: 0xffd27a,
  fed: 0xc4a8ff,
  refilling: 0x8cf0a0,
  fading: 0xff8a5c,
};

export const clockCss = (s: ClockState) => `#${CLOCK_COLOR[s].toString(16).padStart(6, '0')}`;

const WHY: Record<Exclude<ClockState, 'fading'>, string> = {
  draining: 'draining at full speed',
  watched: 'slowed while ships work on it',
  held: `held steady by the ${KIND_NAME.anchor}`,
  fed: 'slowed: something circles it',
  refilling: 'running back up: it holds enough in orbit',
};

/** "64% of its time left · slowed while ships work on it" (and "fading" near the end). */
export function clockWords(c: Clock, fading?: boolean): string {
  const lines = [`${Math.round(c.left * 100)}% of its time left`];
  if (fading) lines.push('fading');
  const state = clockState(c);
  if (state !== 'fading') lines.push(WHY[state]);
  return lines.join(' · ');
}
