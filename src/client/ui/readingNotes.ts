import type { Observation } from '../../shared/protocol';
import { CLEAR, WATCH_SECONDS } from '../../sim/instruments/projection';

export const AGE_TIP = 'How long ago this reading was taken, in game time. Things can change after they are measured.';

/** A reading's age in plain words, from its age in game seconds. No age known: nothing, never a guess. */
export function ageWords(seconds: number | null): string {
  if (seconds === null) return '';
  if (seconds < 10) return 'just now';
  if (seconds < 60) return `${Math.floor(seconds)} s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return minutes ? `${hours} h ${minutes} min ago` : `${hours} h ago`;
}

/**
 * Why a new reading lost to the one already held, in plain words, for the Lens. Built from what
 * the observation itself records (its view's clarity, how long it was watched, how deep it heard).
 */
export function notKeptLine(o: Observation, designation: string): string {
  if (o.instrument === 'projection') {
    const pct = Math.round(o.clarity * 100);
    const why =
      o.kind === 'cloud' && o.stackedSpots > 0
        ? `Its parts met in that view (clarity ${pct}%)`
        : o.stackedSpots > 0
        ? `Some points overlapped in that view (clarity ${pct}%)`
        : o.clarity < CLEAR
          ? `Crowded view (clarity ${pct}%)`
          : o.kind === 'continuous' && o.watchedSeconds < WATCH_SECONDS
            ? `Watched for only ${Math.round(o.watchedSeconds)} s (clarity ${pct}%)`
            : `That view (clarity ${pct}%)`;
    return `${why}: your earlier capture of ${designation} was stronger, so it was kept.`;
  }
  if (o.instrument === 'spatial_analyzer') {
    const why = !o.fullSensitivity
      ? `A ${o.depth} scan can't hear the faintest directions`
      : o.atEdge
        ? 'That scan heard a direction at the edge of hearing'
        : 'That scan';
    return `${why}: your earlier scan of ${designation} was stronger, so it was kept.`;
  }
  if (o.instrument === 'gravimeter') {
    const why = o.orbits ? 'That weighing' : 'That weighing (by its fall alone)';
    return `${why}: your earlier weighing of ${designation} was stronger, so it was kept.`;
  }
  const why = o.regime === 'ambiguous' ? 'That probe was too close to call' : 'That probe';
  return `${why}: your earlier probe of ${designation} was stronger, so it was kept.`;
}
