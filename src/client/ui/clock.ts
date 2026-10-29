import { ANCHOR_FACTOR } from '../../sim/lifecycle';

/**
 * A sighting's clock as the HUD shows it: how much of its time is left, and why it drains as
 * it does. Read only from the view's `clock { left, rate }` and `fading` — what agents get too —
 * and never in seconds.
 */
export type ClockState = 'draining' | 'watched' | 'held' | 'fading';

export interface Clock {
  left: number;
  rate: number;
}

/** Fading first; then held by the Anchor (only the Anchor brings a clock that low), watched, or draining. */
export function clockState(c: Clock, fading?: boolean): ClockState {
  if (fading) return 'fading';
  if (c.rate <= ANCHOR_FACTOR + 0.01) return 'held';
  return c.rate < 1 ? 'watched' : 'draining';
}

/** Ring and bar colours, by state. */
export const CLOCK_COLOR: Record<ClockState, number> = {
  draining: 0x8fb4e8,
  watched: 0x9fe6c8,
  held: 0xffd27a,
  fading: 0xff8a5c,
};

export const clockCss = (s: ClockState) => `#${CLOCK_COLOR[s].toString(16).padStart(6, '0')}`;

const WHY: Record<Exclude<ClockState, 'fading'>, string> = {
  draining: 'draining at full speed',
  watched: 'slowed while ships work on it',
  held: 'held steady by the Anchor',
};

/** "64% of its time left · slowed while ships work on it" (and "fading" near the end). */
export function clockWords(c: Clock, fading?: boolean): string {
  const lines = [`${Math.round(c.left * 100)}% of its time left`];
  if (fading) lines.push('fading');
  lines.push(WHY[clockState(c) as Exclude<ClockState, 'fading'>]);
  return lines.join(' · ');
}
