import { COMPANION_NAME, LINES, MISSING_LABELS } from '../../content/companionLines';
import type { InstrumentKind } from '../../shared/protocol';
import type { ClientStore, StoreEvent } from '../store';

export interface CompanionLine {
  text: string;
  /** Observation / discovery ids the line is grounded in. */
  cites: string[];
  /** Status lines expire when the world has moved past them before they are spoken. */
  stale?: () => boolean;
}

const CHARS_PER_SECOND = 70;
const HOLD_SECONDS = 7;

/** The scripted director: lore and tips triggered by what actually happened, typed out one line at a time. */
export class Companion {
  readonly history: CompanionLine[] = [];
  private readonly queue: CompanionLine[] = [];
  private readonly seen = new Set<string>();
  private current: CompanionLine | null = null;
  private shown = 0;
  private hold = 0;
  private readonly textEl: HTMLElement;

  constructor(private readonly el: HTMLElement, private readonly store: ClientStore) {
    el.innerHTML = `<div class="companion-name">${COMPANION_NAME}</div><div class="companion-text"></div>`;
    this.textEl = el.querySelector('.companion-text')!;
    el.addEventListener('click', () => this.skip());
    store.on((e) => this.onStoreEvent(e));
  }

  say(text: string, cites: string[] = [], key?: string, stale?: () => boolean): void {
    if (key) {
      if (this.seen.has(key)) return;
      this.seen.add(key);
    }
    this.queue.push({ text, cites, stale });
  }

  private skip(): void {
    if (!this.current) return;
    if (this.shown < this.current.text.length) this.shown = this.current.text.length;
    else this.hold = HOLD_SECONDS;
  }

  private onStoreEvent(e: StoreEvent): void {
    const s = this.store;
    switch (e.type) {
      case 'resync': {
        const tick = s.latest?.tick ?? 0;
        this.queue.length = 0;
        this.current = null;
        if (tick === 0) LINES.intro.forEach((l, i) => this.say(l, [], 'intro-' + i));
        else this.say(LINES.resumed(tick));
        // Don't repeat first-time lines for anything already known.
        for (const ev of s.events) this.seen.add('event:' + ev.type);
        for (const o of s.observations.values()) this.seen.add(`obs:${o.anomalyId}:${o.instrument}`);
        return;
      }
      case 'event': {
        const ev = e.event;
        if (ev.type === 'signal_detected') this.say(LINES.firstSignal, [], 'event:signal_detected');
        if (ev.type === 'anomaly_detected' && ev.refs.anomalyId) {
          const des = ev.text.split(': ').pop()?.replace(/\.$/, '') ?? 'A contact';
          this.say(LINES.detected(des), [], 'detected:' + ev.refs.anomalyId);
          this.say(LINES.detectedTip, [], 'tip:detected');
        }
        if (ev.type === 'evidence_inconsistent') this.say(LINES.inconsistent, []);
        if (ev.type === 'order_completed' && ev.text.includes('shadow is live')) this.say(LINES.pairLive, [], 'tip:pair-live');
        return;
      }
      case 'observation': {
        const o = e.observation;
        const key = `obs:${o.anomalyId}:${o.instrument}`;
        if (o.instrument === 'spatial_analyzer') this.say(LINES.spatial(o.dimension), [o.id], key);
        if (o.instrument === 'projection') {
          const st = o.structure;
          this.say(
            st.kind === 'discrete' ? LINES.projectionDiscrete(st.vertexCount, st.edgeCount, st.regular, o.mergedPoints) : LINES.projectionContinuous,
            [o.id],
            key,
          );
        }
        if (o.instrument === 'dynamics_probe') {
          const text = o.regime === 'chaotic' ? LINES.probeChaotic(o.lambda) : o.regime === 'neutral' ? LINES.probeNeutral(o.rigidity) : LINES.probeAmbiguous;
          this.say(text, [o.id], o.regime === 'ambiguous' ? undefined : key);
        }
        const have = new Set(s.observationsFor(o.anomalyId).map((x) => x.instrument));
        if (have.size < 3 && !s.discoveryFor(o.anomalyId)) {
          const missing = (Object.keys(MISSING_LABELS) as InstrumentKind[]).filter((k) => !have.has(k)).map((k) => MISSING_LABELS[k]);
          const des = s.latest?.anomalies.find((a) => a.id === o.anomalyId)?.designation ?? 'This contact';
          const count = s.observationsFor(o.anomalyId).length;
          this.say(LINES.progress(des, have.size, missing), [o.id], undefined, () =>
            !!s.discoveryFor(o.anomalyId) || s.observationsFor(o.anomalyId).length !== count,
          );
        }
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
        const known = s.latest?.anomalies.length ?? 0;
        const confirmed = [...s.discoveries.values()].filter((x) => x.tier === 'confirmed').length;
        if (confirmed >= 2 && confirmed >= known) this.say(LINES.allClassified, [], 'all-classified');
        return;
      }
    }
  }

  tick(dt: number): void {
    if (!this.current) {
      let next = this.queue.shift();
      while (next?.stale?.()) next = this.queue.shift();
      if (!next) {
        this.el.classList.add('idle');
        return;
      }
      this.current = next;
      this.history.push(next);
      this.shown = 0;
      this.hold = 0;
      this.el.classList.remove('idle');
    }
    const c = this.current;
    if (this.shown < c.text.length) {
      this.shown = Math.min(c.text.length, this.shown + dt * CHARS_PER_SECOND);
    } else {
      // Linger, but move on sooner when more is waiting.
      this.hold += dt * (this.queue.length > 0 ? 2.5 : 1);
      if (this.hold >= HOLD_SECONDS) this.current = null;
    }
    this.textEl.textContent = c.text.slice(0, Math.floor(this.shown));
  }
}
