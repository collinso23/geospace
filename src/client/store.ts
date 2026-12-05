import { frameOf } from '../shared/protocol';
import type {
  AnomalyView,
  Discovery,
  EntryView,
  FieldGuideLayout,
  FieldNote,
  GalaxyInfo,
  GameEvent,
  Observation,
  SaveFile,
  SectorLayout,
  ServerMessage,
  Signal,
  Snapshot,
  RimSounding,
  SaveSlot,
  Sounding,
  UnitView,
  Vec3,
} from '../shared/protocol';
import { TICK_HZ } from '../shared/version';

export interface InterpUnit extends UnitView {
  ipos: Vec3;
  iforward: Vec3;
}

export interface Frame {
  tick: number;
  time: number;
  speed: number;
  units: InterpUnit[];
  anomalies: AnomalyView[];
  signals: Signal[];
}

export type StoreEvent =
  | { type: 'welcome' }
  | { type: 'resync' }
  /** The galaxy in view changed (build order step 10c). */
  | { type: 'view' }
  | { type: 'event'; event: GameEvent }
  | { type: 'observation'; observation: Observation }
  | { type: 'sounding'; sounding: Sounding }
  | { type: 'discovery'; discovery: Discovery }
  | { type: 'fieldNote'; note: FieldNote }
  | { type: 'save'; save: SaveFile }
  /** Snapshot saves (build order step 10c, Part 6): which the server keeps, and one made. */
  | { type: 'slots' }
  | { type: 'slotSaved'; slot: SaveSlot; ok: boolean; tick?: number; skipped?: boolean; error?: string }
  | { type: 'error'; message: string };

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/**
 * Client-side mirror of what the server has told us. Holds a short snapshot buffer and a
 * render clock that runs one tick behind the newest snapshot, so motion interpolates
 * smoothly between fixed ticks.
 */
export class ClientStore {
  sectorName = '';
  sectorId = '';
  rulesVersion = 0;
  /** The welcome as it came (a watching tab is caught up with it). */
  welcomed: Extract<ServerMessage, { kind: 'welcome' }> | null = null;
  /** The layout of the galaxy the player starts in. */
  layout: SectorLayout | null = null;
  /** Every galaxy, the first the player's start (build order step 10c; the force lab: one). */
  galaxies: GalaxyInfo[] = [];
  /**
   * The galaxy in view: only it, and the gap beyond its rim (in its frame), is drawn, picked and
   * ordered in; the switcher changes it.
   */
  galaxyInView = '';
  private snapshots: Snapshot[] = [];
  private renderTick = 0;
  readonly observations = new Map<string, Observation>();
  /** The Gravimeter's soundings of the pull (build order step 9b). */
  readonly soundings = new Map<string, Sounding>();
  /** Its rim soundings (build order step 10b). */
  readonly rimSoundings = new Map<string, RimSounding>();
  readonly discoveries = new Map<string, Discovery>();
  readonly fieldNotes = new Map<string, FieldNote>();
  /** How many notes each field-guide page has (their text arrives only as they unlock). */
  fieldGuide: FieldGuideLayout | null = null;
  events: GameEvent[] = [];
  /** The snapshot saves the server keeps, as last told (build order step 10c, Part 6). */
  slots: Partial<Record<SaveSlot, { tick: number; savedAt: string }>> = {};
  private listeners = new Set<(e: StoreEvent) => void>();
  private requests = new Map<number, (r: { ok: boolean; error?: string }) => void>();
  private requestCounter = 0;

  get latest(): Snapshot | null {
    return this.snapshots[this.snapshots.length - 1] ?? null;
  }

  get speed(): number {
    return this.latest?.speed ?? 1;
  }

  on(cb: (e: StoreEvent) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private fire(e: StoreEvent): void {
    for (const l of this.listeners) l(e);
  }

  /** Register a pending command; resolved when its commandResult arrives. */
  track(): { requestId: number; result: Promise<{ ok: boolean; error?: string; note?: string }> } {
    const requestId = ++this.requestCounter;
    const result = new Promise<{ ok: boolean; error?: string; note?: string }>((resolve) => this.requests.set(requestId, resolve));
    return { requestId, result };
  }

  apply(m: ServerMessage): void {
    switch (m.kind) {
      case 'welcome':
        this.welcomed = m;
        this.sectorName = m.sectorName;
        this.sectorId = m.sectorId;
        this.rulesVersion = m.rulesVersion;
        this.layout = m.layout;
        this.fieldGuide = m.fieldGuide;
        this.galaxies = m.galaxies ?? [{ id: m.sectorId, name: m.sectorName, at: [0, 0, 0], layout: m.layout }];
        if (!this.galaxies.some((g) => g.id === this.galaxyInView)) this.galaxyInView = m.sectorId;
        this.fire({ type: 'welcome' });
        return;
      case 'snapshot':
        this.pushSnapshot(m.snapshot);
        return;
      case 'event':
        this.events.push(m.event);
        if (this.events.length > 400) this.events.splice(0, this.events.length - 400);
        this.fire({ type: 'event', event: m.event });
        return;
      case 'observation':
        this.observations.set(m.observation.id, m.observation);
        this.fire({ type: 'observation', observation: m.observation });
        return;
      case 'sounding':
        this.soundings.set(m.sounding.id, m.sounding);
        this.fire({ type: 'sounding', sounding: m.sounding });
        return;
      case 'rimSounding':
        this.rimSoundings.set(m.rimSounding.id, m.rimSounding);
        return;
      case 'discovery':
        this.discoveries.set(m.discovery.id, m.discovery);
        this.fire({ type: 'discovery', discovery: m.discovery });
        return;
      case 'labForget':
        // Dev only: the force lab changed this sighting, so what was learned about it goes.
        for (const [id, o] of this.observations) if (o.anomalyId === m.anomalyId) this.observations.delete(id);
        for (const [id, d] of this.discoveries) if (d.anomalyId === m.anomalyId) this.discoveries.delete(id);
        return;
      case 'fieldNote':
        this.fieldNotes.set(m.note.id, m.note);
        this.fire({ type: 'fieldNote', note: m.note });
        return;
      case 'commandResult': {
        if (m.requestId !== undefined) {
          this.requests.get(m.requestId)?.({ ok: m.ok, error: m.error, ...(m.note ? { note: m.note } : {}) });
          this.requests.delete(m.requestId);
        }
        if (!m.ok && m.error) this.fire({ type: 'error', message: m.error });
        return;
      }
      case 'save':
        this.fire({ type: 'save', save: m.save });
        return;
      case 'slots':
        this.slots = m.slots;
        this.fire({ type: 'slots' });
        return;
      case 'slotSaved':
        if (m.ok && m.tick !== undefined) this.slots = { ...this.slots, [m.slot]: { tick: m.tick, savedAt: new Date().toISOString() } };
        this.fire({ type: 'slotSaved', slot: m.slot, ok: m.ok, ...(m.tick !== undefined ? { tick: m.tick } : {}), ...(m.skipped ? { skipped: true } : {}), ...(m.error ? { error: m.error } : {}) });
        return;
      case 'resync':
        this.snapshots = [m.snapshot];
        this.renderTick = m.snapshot.tick;
        this.observations.clear();
        this.discoveries.clear();
        for (const o of m.observations) this.observations.set(o.id, o);
        this.soundings.clear();
        for (const s of m.soundings) this.soundings.set(s.id, s);
        this.rimSoundings.clear();
        for (const s of m.rimSoundings ?? []) this.rimSoundings.set(s.id, s);
        for (const d of m.discoveries) this.discoveries.set(d.id, d);
        this.events = [...m.events];
        this.fieldNotes.clear();
        for (const n of m.fieldNotes) this.fieldNotes.set(n.id, n);
        this.fire({ type: 'resync' });
        return;
    }
  }

  private pushSnapshot(s: Snapshot): void {
    const last = this.latest;
    if (last && s.tick === last.tick) this.snapshots[this.snapshots.length - 1] = s;
    else this.snapshots.push(s);
    if (this.snapshots.length > 12) this.snapshots.splice(0, this.snapshots.length - 12);
  }

  /** Advance the render clock by real seconds. */
  advance(dt: number): void {
    const last = this.latest;
    if (!last) return;
    // Paused, the view shows the newest state: whatever changed meanwhile (a lab edit, a logbook
    // link) shows at once instead of waiting a tick or two behind.
    if (last.speed === 0) {
      this.renderTick = last.tick;
      return;
    }
    this.renderTick += dt * TICK_HZ * last.speed;
    const target = last.tick - 1;
    if (this.renderTick > last.tick) this.renderTick = last.tick;
    if (this.renderTick < target - 2) this.renderTick = target;
  }

  frame(): Frame | null {
    const s = this.snapshots;
    if (s.length === 0) return null;
    let a = s[0], b = s[s.length - 1];
    for (let i = 0; i < s.length - 1; i++) {
      if (s[i].tick <= this.renderTick && s[i + 1].tick >= this.renderTick) {
        a = s[i];
        b = s[i + 1];
        break;
      }
    }
    if (this.renderTick >= b.tick) a = b;
    const t = b.tick === a.tick ? 1 : Math.min(1, Math.max(0, (this.renderTick - a.tick) / (b.tick - a.tick)));
    const prevUnits = new Map(a.units.map((u) => [u.id, u]));
    // Docked ships (build order step 10b) are inside their Mothership: not drawn, not picked.
    // Only the galaxy in view (build order step 10c), and the gap beyond its rim, which is in its frame.
    const here = (galaxy?: string) => this.inView(galaxy);
    const units: InterpUnit[] = b.units.filter((u) => !u.dockedIn && here(u.galaxy)).map((u) => {
      const p = prevUnits.get(u.id) ?? u;
      return { ...u, ipos: lerp3(p.pos, u.pos, t), iforward: lerp3(p.forward, u.forward, t) };
    });
    const prevAnoms = new Map(a.anomalies.map((x) => [x.id, x]));
    const anomalies = b.anomalies.filter((an) => here(an.galaxy)).map((an) => {
      const prev = prevAnoms.get(an.id);
      const p = prev?.projection;
      const c = an.projection;
      // Sightings drift: their position glides between snapshots like a ship's.
      const pos = prev ? lerp3(prev.pos, an.pos, t) : an.pos;
      // Rigid shadows (corners, clouds) interpolate cleanly; continuous trails just take the newest.
      if (c && p && (c.kind === 'discrete' || c.kind === 'cloud') && c.kind === p.kind && p.points.length === c.points.length && p.observationId === c.observationId) {
        return { ...an, pos, projection: { ...c, points: c.points.map((x, i) => lerp(p.points[i], x, t)) } };
      }
      return { ...an, pos };
    });
    const shown = new Set(units.map((u) => u.id));
    return { tick: lerp(a.tick, b.tick, t), time: lerp(a.time, b.time, t), speed: b.speed, units, anomalies, signals: b.signals.filter((s) => shown.has(s.fromUnitId)) };
  }

  /** Put another galaxy in view (build order step 10c). */
  setGalaxyInView(id: string): void {
    if (id === this.galaxyInView || !this.galaxies.some((g) => g.id === id)) return;
    this.galaxyInView = id;
    this.fire({ type: 'view' });
  }

  /** The galaxy in view: its id, name, place and layout. */
  get inViewGalaxy(): GalaxyInfo | undefined {
    return this.galaxies.find((g) => g.id === this.galaxyInView);
  }

  /** Whether something tagged with this galaxy is in view: the galaxy in view or the gap beyond its rim. */
  inView(galaxy: string | undefined): boolean {
    return frameOf(galaxy, this.sectorId) === this.galaxyInView;
  }

  /** The galaxy whose frame a tag is in. */
  frameOf(galaxy: string | undefined): string {
    return frameOf(galaxy, this.sectorId);
  }

  /** A galaxy's name, or the gap beyond one in words, for a galaxy tag. */
  placeName(galaxy: string | undefined): string {
    const g = this.galaxies.find((x) => x.id === this.frameOf(galaxy));
    const name = g?.name ?? this.frameOf(galaxy);
    return galaxy?.endsWith(':gap') ? `the gap beyond ${name}` : name;
  }

  observationsFor(anomalyId: string): Observation[] {
    return [...this.observations.values()].filter((o) => o.anomalyId === anomalyId);
  }

  /** How long ago a reading was taken, in game seconds; null for one this client never received. */
  readingSeconds(observationId: string | undefined): number | null {
    const o = observationId ? this.observations.get(observationId) : undefined;
    return o && this.latest ? Math.max(0, (this.latest.tick - o.tick) / TICK_HZ) : null;
  }

  discoveryFor(anomalyId: string): Discovery | undefined {
    return [...this.discoveries.values()].find((d) => d.anomalyId === anomalyId);
  }

  /** The logbook entry a sighting is filed under. */
  entryFor(anomalyId: string): EntryView | undefined {
    return this.latest?.logbook.entries.find((e) => e.anomalyIds.includes(anomalyId));
  }
}
