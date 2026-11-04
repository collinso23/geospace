// The parallax pair's survey: it finds a clear view by itself, the way a player reads the clarity
// meter, warmer or colder. It decides from clarity readings alone (what the meter shows), never
// from what the object is, so it gives nothing away, and a person and an agent get the same.

import type { ViewAngles } from '../../shared/protocol';
import { normalizeView } from './projection';

export type SurveyDepth = 'quick' | 'deep';

/**
 * How far a survey goes: the views it looks from and the seconds it watches each (a turning
 * shape's view comes clear and clouds again). Deep also waits out a path's watch.
 */
export const SURVEY = {
  quick: { views: 4, lookSeconds: 3 },
  deep: { views: 10, lookSeconds: 5 },
  /** The first step to a neighbouring view, radians; halved when every neighbour is colder. */
  step: 0.6,
  /** A step smaller than this jumps to a distant view instead. */
  minStep: 0.15,
} as const;

/** The ways to a neighbouring view: roll first (the scouts barely move), then azimuth, then elevation. */
const MOVES: readonly (readonly [keyof ViewAngles, 1 | -1])[] = [
  ['roll', 1],
  ['roll', -1],
  ['azimuth', 1],
  ['azimuth', -1],
  ['elevation', 1],
  ['elevation', -1],
];
const ALL = MOVES.map((_, i) => i);

export interface SurveyState {
  depth: SurveyDepth;
  /** Views looked from so far, this one included. */
  views: number;
  /** The clearest moment of the view being looked from. */
  here: number;
  /** The clearest view of the whole survey: kept if nothing comes clear (-1: none read yet). */
  clearest: { view: ViewAngles; clarity: number };
  /** Where the search centres: the warmest view of this stretch. */
  centre: { view: ViewAngles; clarity: number };
  /** How this view was reached from the centre: a move, or the start, or a jump. */
  move: number | 'start' | 'jump';
  /** The centre's neighbours still to try, in order. */
  queue: number[];
  step: number;
  /** Deep, on a clear path: watching it until it has been watched long enough. */
  watching: boolean;
  /** Its views spent, it went back to the clearest one to take it as it is. */
  last: boolean;
}

export function startSurvey(depth: SurveyDepth, view: ViewAngles): SurveyState {
  return {
    depth,
    views: 1,
    here: 0,
    clearest: { view: { ...view }, clarity: -1 },
    centre: { view: { ...view }, clarity: -1 },
    move: 'start',
    queue: [],
    step: SURVEY.step,
    watching: false,
    last: false,
  };
}

/** One reading of the meter from `view`. True if it is the clearest of the survey so far. */
export function noteClarity(s: SurveyState, view: ViewAngles, clarity: number): boolean {
  s.here = Math.max(s.here, clarity);
  if (clarity <= s.clearest.clarity) return false;
  s.clearest = { view: { ...view }, clarity };
  return true;
}

/**
 * The view just looked from (`view`) never came clear: where to look next. Warmer than the
 * centre, it becomes the centre and the search keeps going the same way; colder, the centre's
 * next neighbour. Every neighbour colder: smaller steps. Too small to matter: a distant view,
 * which becomes the next centre.
 */
export function nextView(s: SurveyState, view: ViewAngles): ViewAngles {
  const came = s.move;
  if (came === 'start' || came === 'jump' || s.here > s.centre.clarity) {
    s.centre = { view: { ...view }, clarity: s.here };
    // Onward the same way first; never straight back to the colder view it came from.
    s.queue = typeof came === 'number' ? [came, ...ALL.filter((m) => m !== came && m !== (came ^ 1))] : [...ALL];
  }
  s.here = 0;
  s.views++;
  if (s.queue.length === 0) {
    s.step /= 2;
    s.queue = [...ALL];
  }
  if (s.step < SURVEY.minStep) {
    s.step = SURVEY.step;
    s.move = 'jump';
    s.queue = [];
    return normalizeView({ ...s.centre.view, azimuth: s.centre.view.azimuth + (2 * Math.PI) / 3 });
  }
  const m = s.queue.shift()!;
  s.move = m;
  const [angle, sign] = MOVES[m];
  return normalizeView({ ...s.centre.view, [angle]: s.centre.view[angle] + sign * s.step });
}

export const sameView = (a: ViewAngles, b: ViewAngles) => a.azimuth === b.azimuth && a.elevation === b.elevation && a.roll === b.roll;
