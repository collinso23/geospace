import { COMPANION_NAME, LINES, MISSING_LABELS } from '../../content/companionLines';
import { goneFromSpace } from '../../shared/protocol';
import { keymap } from '../input/keymap';
import { atWork } from './hud';
import type { ClientStore, StoreEvent } from '../store';
import { settings } from './framework/settings';
import { KIND_NAME } from '../../sim/kinds';

/** Lens's portrait (step 12, Part 7): an iris of six blades in a ring, turning while Lens speaks. */
function portrait(): string {
  const at = (r: number, t: number) => `${(r * Math.cos(t)).toFixed(2)} ${(r * Math.sin(t)).toFixed(2)}`;
  const corners = Array.from({ length: 6 }, (_, i) => (i * Math.PI) / 3);
  const blades = corners.map((a) => `M${at(8, a)} L${at(17, a + (5 * Math.PI) / 12)}`).join(' ');
  const iris = corners.map((a) => at(8, a).replace(' ', ',')).join(' ');
  return `<svg class="lens-portrait" viewBox="-20 -20 40 40" data-tip="${COMPANION_NAME}: it speaks only of what your ships have measured"><circle r="18"/><g class="iris"><polygon points="${iris}"/><path d="${blades}"/></g><circle class="pupil" r="3"/></svg>`;
}

export interface CompanionLine {
  text: string;
  /** Observation / discovery ids the line is grounded in. */
  cites: string[];
  /** Status lines expire when the world has moved past them before they are spoken. */
  stale?: () => boolean;
}

/**
 * The scripted director: lore and tips triggered by what actually happened, typed out
 * one line at a time into a log the player can scroll back through, beside its portrait. Typing
 * speed, how long a line stays and how many are kept are settings (Lens); the panel shows about
 * three lines and resizes to show more.
 */
export class Companion {
  readonly history: CompanionLine[] = [];
  private readonly queue: CompanionLine[] = [];
  private readonly seen = new Set<string>();
  private current: CompanionLine | null = null;
  private shown = 0;
  private hold = 0;
  private readonly logEl: HTMLElement;
  private lineEl: HTMLElement | null = null;

  /** `el` holds the log; `frame` (the Lens panel) dims while Lens is quiet. */
  constructor(el: HTMLElement, private readonly store: ClientStore, private readonly frame: HTMLElement = el) {
    el.innerHTML = `${portrait()}<div class="companion-log" data-tip="${COMPANION_NAME}: scroll back for earlier lines · click to skip ahead"></div>`;
    this.logEl = el.querySelector('.companion-log')!;
    // A click skips ahead, unless it was the end of selecting some text to copy.
    el.addEventListener('click', () => {
      if (!window.getSelection()?.isCollapsed) return;
      this.skip();
    });
    store.on((e) => this.onStoreEvent(e));
  }

  say(text: string, cites: string[] = [], key?: string, stale?: () => boolean): void {
    if (key) {
      if (this.seen.has(key)) return;
      this.seen.add(key);
    }
    // Key names are filled in when the line is spoken, so a rebind meanwhile is honoured.
    this.queue.push({ text, cites, stale });
  }

  private skip(): void {
    if (!this.current) return;
    if (this.shown < this.current.text.length) this.shown = this.current.text.length;
    else this.hold = settings.num('lens.hold');
  }

  private onStoreEvent(e: StoreEvent): void {
    const s = this.store;
    switch (e.type) {
      case 'resync': {
        const tick = s.latest?.tick ?? 0;
        this.queue.length = 0;
        this.current = null;
        this.logEl.innerHTML = '';
        this.lineEl = null;
        if (tick === 0) LINES.intro(s.latest?.units.length ?? 0).forEach((l, i) => this.say(l, [], 'intro-' + i));
        else this.say(LINES.resumed(tick));
        // Don't repeat first-time lines for anything already known.
        for (const ev of s.events) this.seen.add('event:' + ev.type);
        for (const o of s.observations.values()) this.seen.add(`obs:${o.anomalyId}:${o.instrument}`);
        for (const n of s.fieldNotes.values()) this.seen.add('note:' + n.id);
        if (s.latest?.anomalies.some((a) => a.clock)) this.seen.add('tip:clock');
        if (s.latest?.units.some((u) => u.strain >= 0.5)) this.seen.add('tip:gravity');
        if (s.latest?.units.some((u) => u.clock !== undefined && u.clock < 1 && atWork(u))) this.seen.add('tip:slowClock');
        if (s.latest?.units.some((u) => u.clock !== undefined && u.clock > 1 && atWork(u))) this.seen.add('tip:fastClock');
        if ([...s.soundings.values()].some((x) => x.unexplained)) this.seen.add('tip:sounding');
        if (s.latest?.unseen.some((f) => f.tier !== 'disagree')) this.seen.add('tip:fix');
        if (s.latest?.unseen.some((f) => f.tier === 'confirmed' && f.pushes)) this.seen.add('tip:nullspace');
        return;
      }
      case 'event': {
        const ev = e.event;
        if (ev.type === 'signal_detected') {
          const who = this.store.latest?.units.find((u) => u.id === ev.refs.unitIds?.[0])?.name ?? 'One of your ships';
          this.say(LINES.firstSignal(who), [], 'event:signal_detected');
        }
        if (ev.type === 'anomaly_detected' && ev.refs.anomalyId) {
          const des = ev.text.split(': ').pop()?.replace(/\.$/, '') ?? 'A contact';
          this.say(LINES.detected(des), [], 'detected:' + ev.refs.anomalyId);
          this.say(LINES.detectedTip, [], 'tip:detected');
        }
        if (ev.type === 'evidence_inconsistent') this.say(LINES.inconsistent, []);
        if (ev.type === 'order_completed' && ev.text.includes('no clear view')) this.say(LINES.surveyMissed, [], 'tip:survey-missed');
        if (ev.type === 'order_issued' && ev.text.includes('place of')) this.say(LINES.tractor, [], 'tip:tractor');
        if (ev.type === 'order_issued' && ev.text.includes('beaming power')) this.say(LINES.beam, [], 'tip:beam');
        if (ev.type === 'linked') this.say(LINES.linked, [], 'tip:linked');
        if (ev.type === 'link_contradicted') this.say(LINES.contradicted, []);
        if (ev.type === 'auto_linked') this.say(LINES.autoLinked, [], 'tip:auto-linked');
        if (ev.type === 'auto_split') this.say(LINES.autoSplit, [], 'tip:auto-split');
        if (ev.type === 'anomaly_detected' && (s.latest?.anomalies.length ?? 0) >= 3) this.say(LINES.familiar, [], 'tip:familiar');
        // Sightings that come and go: each fading and fade is said once (the first ring, in tick()).
        const named = s.latest?.anomalies.find((a) => a.id === ev.refs.anomalyId);
        if (ev.type === 'anomaly_fading' && named)
          this.say(LINES.fading(named.designation), [], 'fading:' + named.id, () => {
            const now = s.latest?.anomalies.find((a) => a.id === named.id);
            return !!now && goneFromSpace(now);
          });
        if (ev.type === 'anomaly_faded' && named) this.say(LINES.faded(named.designation), [], 'faded:' + named.id);
        if (ev.type === 'anomaly_left' && named) this.say(LINES.left(named.designation), [], 'left:' + named.id);
        if (ev.type === 'edge_bounce' && named) this.say(LINES.edge(named.designation), [], 'edge:' + named.id);
        if (ev.type === 'cant_hold') this.say(LINES.cantHold, [], 'tip:cant-hold');
        if (ev.type === 'anomaly_changed' && named) this.say(LINES.changed(named.designation), [], 'changed:' + named.id);
        return;
      }
      case 'observation': {
        const o = e.observation;
        const key = `obs:${o.anomalyId}:${o.instrument}`;
        if (o.instrument === 'spatial_analyzer') this.say(LINES.spatial(o.dimension), [o.id], key);
        if (o.instrument === 'projection') {
          const st = o.structure;
          this.say(
            st.kind === 'discrete'
              ? LINES.projectionDiscrete(st.vertexCount, st.edgeCount, st.regular, o.stackedSpots > 0)
              : st.kind === 'cloud'
                ? LINES.projectionCloud(st.parts, st.apart, st.dimension)
                : LINES.projectionContinuous(st.nonRepeating),
            [o.id],
            key,
          );
        }
        if (o.instrument === 'dynamics_probe') {
          const text = o.regime === 'chaotic' ? LINES.probeChaotic(o.lambda) : o.regime === 'neutral' ? LINES.probeNeutral(o.rigidity) : LINES.probeAmbiguous;
          this.say(text, [o.id], o.regime === 'ambiguous' ? undefined : key);
          // Once: a motion that surges and ebbs, yet a weight that holds.
          if ((o.swing ?? 1) >= 1.2) this.say(LINES.probeSwing(o.swing!), [o.id], 'tip:swing');
        }
        if (o.instrument === 'gravimeter') {
          this.say(LINES.weighed(s.latest?.anomalies.find((a) => a.id === o.anomalyId)?.designation ?? 'It', o.orbits > 0, o.mass < 0), [o.id], key);
          // Once: what a weight below zero does (build order step 10a, Part 4).
          if (o.mass < 0) this.say(LINES.belowZero, [o.id], 'tip:below-zero');
        }
        // The three kinds of evidence that classify; weighing isn't one of them.
        const have = new Set(s.observationsFor(o.anomalyId).filter((x) => x.instrument !== 'gravimeter').map((x) => x.instrument));
        if (have.size < 3 && !s.discoveryFor(o.anomalyId)) {
          const missing = (Object.keys(MISSING_LABELS) as (keyof typeof MISSING_LABELS)[]).filter((k) => !have.has(k)).map((k) => MISSING_LABELS[k]);
          const des = s.latest?.anomalies.find((a) => a.id === o.anomalyId)?.designation ?? 'This contact';
          const count = s.observationsFor(o.anomalyId).length;
          this.say(LINES.progress(des, have.size, missing), [o.id], undefined, () =>
            !!s.discoveryFor(o.anomalyId) || s.observationsFor(o.anomalyId).length !== count,
          );
        }
        return;
      }
      case 'fieldNote':
        this.say(LINES.fieldNote(e.note.title), e.note.cites, 'note:' + e.note.id);
        return;
      case 'sounding': {
        // The first pull nothing known accounts for (build order step 9b).
        const ship = s.latest?.units.find((u) => u.id === e.sounding.unitId)?.name ?? `The ${KIND_NAME.gravimeter}`;
        if (e.sounding.unexplained) this.say(LINES.firstUnexplained(ship), [], 'tip:sounding');
        return;
      }
      case 'discovery': {
        const d = e.discovery;
        if (d.tier === 'provisional') {
          this.say(LINES.provisional(d.designation, d.plainName, d.weakReasons[0]), [d.id], `provisional:${d.anomalyId}:${d.plainName}`);
          return;
        }
        if (d.revisedFrom) this.say(LINES.revised(d.designation, d.revisedFrom), [d.id], 'revised:' + d.anomalyId);
        this.say(LINES.classified(d.designation, d.title), [d.id], 'classified:' + d.anomalyId);
        if (d.reveal) this.say(LINES.reveal(d.reveal.label), [d.id], 'reveal:' + d.anomalyId);
        if (d.firstOfKind) this.say(LINES.firstOfKind(d.title), [d.id], 'first:' + d.anomalyId);
        const known = s.latest?.anomalies.length ?? 0;
        const confirmed = [...s.discoveries.values()].filter((x) => x.tier === 'confirmed').length;
        if (confirmed >= 2 && confirmed >= known) this.say(LINES.allClassified, [], 'all-classified');
        return;
      }
    }
  }

  tick(dt: number): void {
    // The first time a sighting with a clock is in view, say what its ring means (once).
    if (this.store.latest?.anomalies.some((a) => a.clock && !goneFromSpace(a))) this.say(LINES.firstClock, [], 'tip:clock');
    // The first time a sighting's clock is slowed by what it holds in orbit (the refill), say so (once).
    const fed = this.store.latest?.anomalies.find((a) => (a.clock?.fed || a.clock?.refilling) && !goneFromSpace(a));
    if (fed) this.say(LINES.fed(fed.designation), [], 'tip:fed');
    // The first time a ship's engines work hard against gravity, say what that bar means (once).
    if (this.store.latest?.units.some((u) => u.strain >= 0.5)) this.say(LINES.firstPull, [], 'tip:gravity');
    // The first time a ship's clock runs slow, say why its work takes longer (once).
    const slow = this.store.latest?.units.find((u) => u.clock !== undefined && u.clock < 1 && atWork(u));
    if (slow) this.say(LINES.slowClock(slow.name, Math.max(1, Math.round((1 - slow.clock!) * 100))), [], 'tip:slowClock');
    // The first time one runs fast: only a push does that (build order step 9b).
    const fast = this.store.latest?.units.find((u) => u.clock !== undefined && u.clock > 1 && atWork(u));
    if (fast) this.say(LINES.fastClock(fast.name, Math.max(1, Math.round((fast.clock! - 1) * 100))), [], 'tip:fastClock');
    // The first fix on something unseen, and the first confirmed push: Nullspace (build order step 9b).
    if (this.store.latest?.unseen.some((f) => f.tier !== 'disagree')) this.say(LINES.firstFix, [], 'tip:fix');
    if (this.store.latest?.unseen.some((f) => f.tier === 'confirmed' && f.pushes)) this.say(LINES.nullspaceFound, [], 'tip:nullspace');
    if (!this.current) {
      let next = this.queue.shift();
      while (next?.stale?.()) next = this.queue.shift();
      if (!next) {
        this.frame.classList.add('idle');
        return;
      }
      next.text = keymap.fill(next.text);
      this.current = next;
      this.history.push(next);
      this.shown = 0;
      this.hold = 0;
      this.frame.classList.remove('idle');
      this.lineEl?.classList.remove('current');
      this.lineEl = document.createElement('div');
      this.lineEl.className = 'companion-line current';
      this.logEl.append(this.lineEl);
      while (this.logEl.childElementCount > settings.num('lens.history')) this.logEl.firstElementChild!.remove();
    }
    const c = this.current;
    if (this.shown < c.text.length) {
      this.shown = Math.min(c.text.length, this.shown + dt * settings.num('lens.speed'));
    } else {
      // Linger, but move on a little sooner when more is waiting.
      this.hold += dt * (this.queue.length > 0 ? 1.5 : 1);
      if (this.hold >= settings.num('lens.hold')) this.current = null;
    }
    const text = c.text.slice(0, Math.floor(this.shown));
    if (this.lineEl && this.lineEl.textContent !== text) {
      // Follow the newest line unless the player has scrolled back to read.
      const log = this.logEl;
      const following = log.scrollTop + log.clientHeight >= log.scrollHeight - 8;
      this.lineEl.textContent = text;
      if (following) log.scrollTop = log.scrollHeight;
    }
  }
}
