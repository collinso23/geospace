// World's part: the Parallax Scouts' survey (moved whole from world.ts, step 12, Part 1). Its methods
// are World's own, installed on its prototype by world.ts: `this` is the world.

import type { ViewAngles } from '../../shared/protocol';
import { CLARITY_HISTORY } from '../../shared/protocol';
import { TICK_HZ } from '../../shared/version';
import { CLEAR, WATCH_SECONDS, viewClarityOf } from '../instruments/projection';
import { SURVEY, nextView, noteClarity, sameView, type SurveyState } from '../instruments/survey';
import type { Unit } from '../units';
import { type PairOrder, type AnomalyRuntime } from '../world/shared';
import type { World } from '../world';

export const survey = {
  /** Every half second, how clear each working pair's view is: the history strip under the meter. */
  sampleShadows(this: World): void {
    if (this.tick % CLARITY_HISTORY.every !== 0) return;
    for (const an of this.anomalies) {
      if (an.faded) continue;
      const p = this.pairAt(an.def.id);
      if (!p || (p.order.phase !== 'calibrating' && p.order.phase !== 'live')) continue;
      const { clarity } = this.viewClarity(an, p.order.view);
      an.shadowHistory.push({ tick: this.tick, clarity, view: an.views });
      while (an.shadowHistory[0].tick <= this.tick - CLARITY_HISTORY.ticks) an.shadowHistory.shift();
    }
  },

  /** How clear a view of a sighting is now, as the meter shows it, and whether its shadow shows points or a path. */
  viewClarity(this: World, an: AnomalyRuntime, view: ViewAngles): ReturnType<typeof viewClarityOf> {
    return viewClarityOf(an.model, an.frame, view);
  },

  /**
   * A surveying pair, live at a view: it reads the meter twice a second, as a player would. A
   * clear view is captured (a path, on a deep survey, is watched first); a view that stays cloudy
   * for the look's length gives way to the next one, warmer or colder (instruments/survey.ts).
   */
  surveyStep(this: World, u: Unit, partner: Unit, an: AnomalyRuntime, o: PairOrder, po: PairOrder, tick: number): void {
    const s = o.survey;
    // Back at its clearest view, its views spent: it takes that as it is.
    if (s.last) return this.endSurvey(u, partner, an, s, this.capture(u, partner, an, true) === 'good');
    o.ticks += tick;
    po.ticks = o.ticks;
    const looked = o.ticks >= Math.round(SURVEY[s.depth].lookSeconds * TICK_HZ);
    if (this.tick % CLARITY_HISTORY.every !== 0 && !looked) return;
    const { clarity, kind } = this.viewClarity(an, o.view);
    if (noteClarity(s, o.view, clarity) && clarity > (an.surveyBest?.clarity ?? -1)) an.surveyBest = { view: { ...o.view }, clarity };
    const watched = (this.tick - o.watchFrom) / TICK_HZ;
    if (s.watching) {
      // Watched long enough, it waits a little for a clear moment, as a player would, then takes it as it is.
      if (watched < WATCH_SECONDS || (clarity < CLEAR && watched < WATCH_SECONDS + 2 * SURVEY[s.depth].lookSeconds)) return;
      s.watching = false;
      return this.surveyCapture(u, partner, an, o, po, s);
    }
    if (clarity >= CLEAR) {
      if (kind === 'continuous' && s.depth === 'deep' && watched < WATCH_SECONDS) s.watching = true;
      else this.surveyCapture(u, partner, an, o, po, s);
      return;
    }
    if (looked) this.surveyMove(u, partner, an, o, po, s);
  },

  /** A clear view, captured. A good reading, or any on a quick survey, ends it; else it looks on while views remain. */
  surveyCapture(this: World, u: Unit, partner: Unit, an: AnomalyRuntime, o: PairOrder, po: PairOrder, s: SurveyState): void {
    const grade = this.capture(u, partner, an, false);
    if (grade === 'good' || s.depth === 'quick' || s.views >= SURVEY[s.depth].views) return this.endSurvey(u, partner, an, s, grade === 'good');
    this.surveyMove(u, partner, an, o, po, s);
  },

  /** On to the next view; its views spent, back to the clearest one it saw. */
  surveyMove(this: World, u: Unit, partner: Unit, an: AnomalyRuntime, o: PairOrder, po: PairOrder, s: SurveyState): void {
    let view: ViewAngles;
    if (s.views >= SURVEY[s.depth].views) {
      s.last = true;
      view = s.clearest.view;
      if (sameView(view, o.view)) return this.endSurvey(u, partner, an, s, this.capture(u, partner, an, true) === 'good');
    } else view = nextView(s, o.view);
    o.view = po.view = view;
    o.phase = po.phase = 'travel';
    o.ticks = po.ticks = 0;
    an.views++;
  },

  endSurvey(this: World, u: Unit, partner: Unit, an: AnomalyRuntime, s: SurveyState, good: boolean): void {
    u.order = partner.order = null;
    const views = `${s.views} view${s.views === 1 ? '' : 's'}`;
    const text = good
      ? `${u.name} + ${partner.name}: survey of ${an.designation} done, a clear view in ${views}.`
      : s.last
        ? `${u.name} + ${partner.name}: ${s.clearest.clarity >= CLEAR ? 'no good reading' : 'no clear view'} of ${an.designation} in ${views}; kept the clearest (clarity ${Math.round(s.clearest.clarity * 100)}%).`
        : `${u.name} + ${partner.name}: survey of ${an.designation} done after ${views}.`;
    this.emit('order_completed', text, { unitIds: [u.id, partner.id], anomalyId: an.def.id });
  },
};

export type SurveyPart = typeof survey;
