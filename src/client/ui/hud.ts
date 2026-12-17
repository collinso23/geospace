import type { AnomalyView, ClientMessage, Command, InstrumentKind, LivePair, Observation, OrderView, SaveFile, UnitView } from '../../shared/protocol';
import { queuedWords } from '../../shared/queue';
import { LAB_SPEEDS } from '../../shared/lab';
import { AUTOSAVE_SECONDS, CLARITY_HISTORY, SPEEDS, goneFromSpace } from '../../shared/protocol';
import { aOrAn, durationWords } from '../../shared/words';
import { TICK_HZ } from '../../shared/version';
import { MAX_SEED_LENGTH } from '../../shared/seeds';
import { CLEAR, WATCH_SECONDS } from '../../sim/instruments/projection';
import { SURVEY } from '../../sim/instruments/survey';
import { SCAN_MODES } from '../../sim/instruments/spatialAnalyzer';
import { ANCHOR, GRAVIMETER, TENDER, TOW, UNIT_STATS } from '../../sim/units';
import { KIND_NAME, KINDS } from '../../sim/kinds';
import { KIND_CLIENT } from '../kinds';
import type { BarContext } from '../kinds/parts';
import { fmtMass } from '../../shared/format';
import type { LabTruth } from '../../shared/lab';
import type { Controls } from '../input/controls';
import { pairFor, shipsFor, type ShipPick } from '../input/dispatch';
import { MAX_GROUP_SIZE } from '../input/groups';
import { keymap, modifierLabel, type ModifierRole, IN_FIREFOX } from '../input/keymap';
import { buildPlateSvg } from '../plates/plate';
import type { ClientStore, Frame } from '../store';
import { DEFAULTS, PanelManager, type Panel } from './framework/panels';
import { clockCss, clockState, clockWords } from './clock';
import { CommandCard } from './commandCard';
import { GroupsBar, SelectionPanel, type SightingHost } from './selection';
import { Minimap } from './minimap';
import type { GameView } from '../render/scene';
import { TopResources } from './topResources';
import { buildUpgrades } from './upgrades';
import { GAP, type Viewport } from './framework/layout';
import { button, tip, type SceneTip } from './framework/tooltips';
import { SLOTS, buildLinkChooser, buildLogbook, keptTogether, slotText, type LogbookDeps, type LogbookTab } from './logbook';
import { CHANGED_TIP, ageTip, notKeptLine } from './readingNotes';
import { buildSettings } from './settingsWindow';
import { tripWords } from './trip';
import { PATH_AHEAD, type PathAhead } from '../../sim/pathAhead';

/**
 * Saves from before snapshots (build order step 10c, Part 6: the game's saves are now snapshots the
 * server keeps): still offered while they are in this browser, replayed from their orders.
 */
const SAVE_KEY = 'geometrica.p1.save';
const AUTOSAVE_KEY = 'geometrica.p1.autosave';

const VERB: Record<string, string> = { scan: 'Scanning', projectionScan: 'Surveying', probe: 'Probing' };
const pct = (x: number) => `${Math.round(x * 100)}%`;

type Slot = 'dimension' | 'structure' | 'dynamics' | 'mass';
const ROWS: readonly Slot[] = [...SLOTS, 'mass'];
const SLOT_OF_ORDER: Partial<Record<string, Slot>> = { scan: 'dimension', probe: 'dynamics', projectionScan: 'structure', weigh: 'mass' };
const SLOT_OF_INSTRUMENT: Record<InstrumentKind, Slot> = { spatial_analyzer: 'dimension', projection: 'structure', dynamics_probe: 'dynamics', gravimeter: 'mass' };

/** A weighing in plain words. */
/** The force lab's hidden truth for a sighting's panel, in plain lines (dev only). */
function truthText(t: LabTruth | 'pending' | null): string {
  if (t === 'pending') return 'Lab · hidden truth: working it out…';
  if (!t) return 'Lab · hidden truth: none, it has gone from space.';
  const e = t.evidence;
  const s = e.structure?.reading;
  const shadow = !s
    ? ''
    : s.kind === 'discrete'
      ? `${s.vertexCount} points and ${s.edgeCount} edges`
      : s.kind === 'cloud'
        ? s.apart
          ? `a cloud of ${s.parts} parts at ${(s.partSize ?? 0).toFixed(2)}, filling ${(s.dimension ?? 0).toFixed(2)} dimensions`
          : `a cloud of ${s.parts} parts, some meeting`
        : 'a path';
  const params = Object.entries(t.params).map(([k, v]) => `${k} = ${Number(v.toFixed(4))}`).join(' · ');
  const d = t.discovery;
  const rules = !d ? `the rules can't classify it: ${t.shortfall.join('; ')}` : d.tier === 'confirmed' ? `the rules name it: ${d.title}` : `the rules leave it provisional: ${t.shortfall.join('; ')}`;
  return [
    'LAB · HIDDEN TRUTH, NOT A DISCOVERY',
    t.label,
    t.equation,
    params,
    `${t.dimension} dimensions · weighs ${fmtMass(t.mass)}`,
    `perfect readings: ${e.dimension?.value ?? '?'} dimensions · ${shadow} · ${e.dynamics?.regime ?? '?'}${e.dynamics?.rigid ? ', rigid' : ''}`,
    rules,
  ]
    .filter(Boolean)
    .join('\n');
}

function massText(m: NonNullable<AnomalyView['evidence']['mass']>): string {
  const how = m.orbits ? 'by one orbit' : m.value < 0 ? 'by its fall · it pushes' : 'by its fall';
  return `≈ ${fmtMass(m.value)} ± ${fmtMass(m.sigma)} · ${how}`;
}

/** The order working on each evidence row of an anomaly right now, if any. */
function activeRows(anomalyId: string, units: UnitView[]): Partial<Record<Slot, OrderView>> {
  const out: Partial<Record<Slot, OrderView>> = {};
  for (const u of units) {
    const o = u.order;
    const slot = o && o.anomalyId === anomalyId ? SLOT_OF_ORDER[o.type] : undefined;
    if (o && slot) out[slot] = o;
  }
  return out;
}

/** What an instrument is doing, on its own clock — never anything about the object. */
function activity(o: OrderView, again: boolean): string {
  const pct = `${Math.round(o.progress * 100)}%`;
  const doing = again ? 're-measuring' : 'measuring';
  if (o.type === 'scan' || o.type === 'probe') return o.phase === 'measuring' ? `${doing} · ${pct}` : `${doing} · instrument en route`;
  if (o.type === 'weigh') return o.phase === 'falling' ? `weighing · falling · ${pct}` : o.phase === 'orbiting' ? `weighing · in orbit · ${pct}` : `weighing · ${KIND_NAME.gravimeter} en route`;
  return o.survey ? `${o.survey.depth === 'deep' ? 'deep survey' : 'surveying'} · ${surveyWords(o.survey, o.phase)}` : 'scouts en route';
}

/** Where a survey is: which view, calibrating or watching, the clearest reading so far. */
function surveyWords(s: NonNullable<OrderView['survey']>, phase: OrderView['phase']): string {
  if (s.watching) return 'watching a clear path';
  const where = `view ${s.view} of ${s.of}`;
  if (phase === 'travel' || phase === 'positioning') return `to ${where}`;
  if (phase === 'calibrating') return `${where} · calibrating`;
  return s.clearest === null ? where : `${where} · clearest ${pct(s.clearest)}`;
}

/** What a ship is doing, in plain words, and what it will do next if orders are queued (step 11's playtest): its fleet card and its tooltip. */
function unitStatus(u: UnitView, anomalies: AnomalyView[], units: UnitView[]): string {
  const now = orderStatus(u, anomalies, units);
  if (!u.queue?.length) return now;
  const name = (id: string) => anomalies.find((a) => a.id === id)?.designation ?? units.find((x) => x.id === id)?.name ?? '';
  const next = queuedWords(u.queue[0], name);
  return `${now} · then ${next}${u.queue.length > 1 ? `, and ${u.queue.length - 1} more` : ''}`;
}

/** What a ship is doing now, in plain words. */
function orderStatus(u: UnitView, anomalies: AnomalyView[], units: UnitView[]): string {
  const des = (id?: string) => anomalies.find((a) => a.id === id)?.designation ?? '';
  const ship = (id?: string) => units.find((x) => x.id === id)?.name ?? '';
  const o = u.order;
  // A Tender beams whatever else it does.
  if (u.beam) {
    const drawn = `${Math.round(u.beam.drawing * 100)}% drawn`;
    if (u.beam.mode === 'narrow') return `Beaming to ${ship(u.beam.targetId)} · ${u.beam.to.length ? drawn : 'out of reach'}`;
    return `Beaming wide · ${u.beam.to.length ? `${u.beam.to.length} ship${u.beam.to.length > 1 ? 's' : ''}, ${drawn}` : 'nobody in reach'}`;
  }
  if (u.dockedIn) return `Docked in ${ship(u.dockedIn)}`;
  if (u.launching) return o ? `Launching: clear of the ${KIND_NAME.mothership}’s pull first, then its order` : `Launching: clear of the ${KIND_NAME.mothership}’s pull`;
  if (!o) return u.researching ? researchStatus(u.researching) : u.placed ? (UNIT_STATS[u.kind].faintRange > 0 ? 'In place · listening, engines off' : 'In place · drifting, engines off') : u.yard ? yardStatus(u.yard) : 'Holding';
  if (o.type === 'dock') return `Docking in ${ship(o.targetId)}`;
  if (o.type === 'ride') {
    if (o.phase === 'travel') return `On its way to ride ${des(o.anomalyId)}`;
    if (o.phase === 'leaving') return `Backing away from ${des(o.anomalyId)}`;
    const r = o.ride;
    const doing = o.phase === 'riding' ? 'Riding with' : o.phase === 'flipping' ? 'Flipping round' : 'Slowing with';
    // A crossing ride (build order step 10c) is bound for a point in the other galaxy.
    const across = o.goal ? ' · across the gap' : '';
    if (!r) return `${doing} ${des(o.anomalyId)}${across}`;
    const when = r.flipIn === undefined ? `${Math.round(r.toGo)} to go` : `flips in ${Math.max(0, Math.round(r.flipIn))}`;
    return `${doing} ${des(o.anomalyId)}${across} · ${r.speed.toFixed(1)} u/s · ${when}`;
  }
  // The miner and the Tender's transfer (build order step 11b).
  if (o.type === 'mine') {
    if (o.phase === 'travel') return `On its way to mine ${des(o.anomalyId)}`;
    if (o.phase === 'tuning') return `Tuning to ${des(o.anomalyId)} · ${Math.round(o.progress * 100)}%`;
    if (o.phase === 'clearing') return `Backing out from ${des(o.anomalyId)}, clear of its pull`;
    const m = o.mine;
    return m ? `Mining ${des(o.anomalyId)} · ${m.rate.toFixed(m.rate < 10 ? 1 : 0)} ${m.form} a second` : `Mining ${des(o.anomalyId)}`;
  }
  if (o.type === 'transfer') return o.phase === 'transferring' ? `Transferring with ${ship(o.targetId)}` : `On its way to ${ship(o.targetId)}`;
  if (o.type === 'move') return 'Moving';
  if (o.type === 'follow') return `Following ${ship(o.targetId)}`;
  if (o.type === 'soundRim') return o.phase === 'measuring' ? 'Sounding the rim · climbing' : 'Sounding the rim · out to it';
  if (o.type === 'sense') return o.phase === 'drifting' ? `Sensing the pull · drifting · ${Math.round(o.progress * 100)}%` : 'Sensing the pull · en route';
  if (o.survey) return `${o.survey.depth === 'deep' ? 'Deep survey of' : 'Surveying'} ${des(o.anomalyId)} · ${surveyWords(o.survey, o.phase)}`;
  // What an Anchor holds: a sighting, or a structure in place (step 11's playtest).
  const held = o.targetId ? ship(o.targetId) : des(o.anomalyId);
  if (o.type === 'tow') return o.phase === 'travel' ? `En route to tow ${held}` : o.orbitOf ? `Towing ${held} into orbit round ${des(o.orbitOf)}` : `Towing ${held}`;
  if (o.phase === 'travel') return `En route · ${des(o.anomalyId)}`;
  if (o.phase === 'positioning') return `Waiting for partner · ${des(o.anomalyId)}`;
  if (o.phase === 'calibrating') return `Calibrating · ${des(o.anomalyId)} · ${Math.round(o.progress * 100)}%`;
  if (o.phase === 'live') return `Holding a view of ${des(o.anomalyId)}`;
  if (o.phase === 'holding' && o.holds)
    return `Holding ${held}: ${[o.holds.time && 'its clock', o.holds.place && 'its place'].filter(Boolean).join(' and ')}`;
  if (o.phase === 'holding') return `Holding ${des(o.anomalyId)} steady`;
  if (o.phase === 'following') return `Following ${held}`;
  if (o.phase === 'falling') return `Weighing ${des(o.anomalyId)} · falling`;
  if (o.phase === 'orbiting') return `Weighing ${des(o.anomalyId)} · in orbit`;
  return `${VERB[o.type] ?? 'Working on'} ${des(o.anomalyId)} · ${Math.round(o.progress * 100)}%`;
}


/**
 * A ship at work whose clock runs slow says so beside its status, so slower work is explained
 * (pillar 2): deep in a heavy pull, or moving fast, whichever slows it more. One whose clock runs
 * fast says so too: only a push does that (a hill rather than a well, build order step 9b). In
 * flight it says nothing: travel runs on the world's clock, not the ship's.
 */
export function atWork(u: UnitView): boolean {
  const o = u.order;
  return !!o && o.type !== 'move' && o.type !== 'follow' && o.type !== 'ride' && o.phase !== 'travel';
}

function withClock(status: string, u: UnitView, lightSpeed?: number): string {
  if (u.clock === undefined || !atWork(u)) return status;
  if (u.clock > 1) return `${status} · clock ${Math.max(1, Math.round((u.clock - 1) * 100))}% fast (something pushes here)`;
  const slow = Math.max(1, Math.round((1 - u.clock) * 100));
  const moving = lightSpeed ? (u.vel[0] ** 2 + u.vel[1] ** 2 + u.vel[2] ** 2) / (lightSpeed * lightSpeed) : 0;
  return `${status} · clock ${slow}% slow (${moving > (1 - u.clock * u.clock) / 2 ? 'moving fast' : 'deep in a pull'})`;
}

/** Anomaly-panel buttons that send instruments: who goes comes from the selection, else the nearest idle ship. */
const DISPATCH = ['scan', 'deep', 'survey', 'deepSurvey', 'probe', 'weigh', 'stabilize', 'all'] as const;
type Dispatch = (typeof DISPATCH)[number];

/** Seconds of clarity history the strip under the meter shows. */
const HISTORY_SECONDS = CLARITY_HISTORY.ticks / TICK_HZ;

/**
 * The last half-minute of clarity, warmer or colder: one bar per sample, newest on the right,
 * and a cut where the view moved. No numbers and no target line — the meter's colour is all.
 */
function historyStrip(history: NonNullable<LivePair['history']>, now: number): string {
  const span = HISTORY_SECONDS * TICK_HZ;
  const slot = (100 * CLARITY_HISTORY.every) / span;
  let out = '';
  let view = -1;
  for (const s of history) {
    const left = ((s.tick - (now - span)) / span) * 100;
    if (left < 0 || left > 100) continue;
    if (view !== -1 && s.view !== view) out += `<b style="left:${left.toFixed(2)}%"></b>`;
    view = s.view;
    const cls = s.clarity >= CLEAR ? 'clear' : s.clarity < CLEAR / 2 ? 'poor' : '';
    out += `<i class="${cls}" style="left:${left.toFixed(2)}%;width:${(slot * 0.7).toFixed(2)}%;height:${Math.max(4, Math.round(s.clarity * 100))}%"></i>`;
  }
  return out;
}

export interface HudDeps {
  store: ClientStore;
  controls: Controls;
  /** The 3D view: its camera, for the minimap (step 12, Part 6). */
  view: GameView;
  send(m: ClientMessage): void;
  issue(cmd: Command): Promise<{ ok: boolean; error?: string; note?: string }>;
  setSpeed(speed: number): void;
  /** Say a line in the Lens. */
  say?(text: string): void;
  /** The force lab: nothing is saved automatically. */
  lab?: boolean;
  /** The path ahead drawn now, if any (build order step 10c, Part 5). */
  pathAhead?(): PathAhead | null;
  /** The path drawn for a ship or structure, if one is (build order step 11g). */
  pathOf?(id: string): PathAhead | null;
  /** Watching another tab's game (?watch): whether one is found, and whether its camera is followed. */
  watch?: { watching(): boolean; following(): boolean; setFollowing(on: boolean): void };
}

/** A Research Station at work, as its card says it (build order step 11c, Part 3). */
function researchStatus(r: NonNullable<UnitView['researching']>): string {
  return `Researching ${r.label} ${r.level} · ${Math.round((100 * r.done) / Math.max(r.need, 1))}%${r.waiting ? ' · waiting for rhythm' : ''}`;
}

/** A Mothership's yard at work, as its card says it (build order step 11c, Part 2). */
function yardStatus(y: NonNullable<UnitView['yard']>): string {
  const what = y.job === 'ship' ? `Building ${y.name}` : y.job === 'ballast' ? 'Building ballast' : 'Clearing ballast';
  return `${what} · ${Math.round((100 * y.done) / Math.max(y.need, 1))}%${y.waiting ? ' · waiting for heat' : ''}`;
}

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function download(name: string, blob: Blob): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function readSave(key = SAVE_KEY): SaveFile | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as SaveFile) : null;
  } catch {
    return null;
  }
}


/** Window ids, their titles until their content names them, and their default widths. */
const WINDOWS: [id: string, title: string, width: number][] = [
  ['logbook', 'Logbook', 680],
  ['link', 'Link', 680],
  ['settings', 'Settings', 640],
  ['help', 'How to play', 600],
  ['world', 'World', 560],
  ['plate', 'Plate', 540],
  ['elsewhere', 'Open in another tab', 480],
  ['upgrades', 'Upgrades', 640],
];

/**
 * All DOM UI: the top bar, toasts, and every panel and window. Panels and windows live in
 * frames the panel manager owns (moved, resized, remembered); this class fills their bodies.
 */
export class Hud {
  readonly panels: PanelManager;
  /** Lens's panel; the companion fills its body. */
  readonly lens: Panel;
  /** The top bar's resources (step 12, Part 5): the store, the points, the fleet. */
  private readonly resources = new TopResources();
  /** The upgrades window's content while it is open (step 12, Part 5). */
  private upgradesView: { refresh(): void } | null = null;
  private readonly clock: HTMLElement;
  private readonly sector: HTMLElement;
  /** Watching: the badge saying what is watched and whose camera. */
  private watchBadge: HTMLButtonElement | null = null;
  private readonly speedButtons = new Map<number, HTMLButtonElement>();
  private readonly fleet: Panel;
  /** Where the sighting's content draws: the selection panel (step 12, Part 4), as the Anomaly panel was. */
  private readonly anomalyPanel: SightingHost;
  private readonly selection: SelectionPanel;
  private readonly groupsBar: GroupsBar;
  /** The minimap (step 12, Part 6), at the bottom left. */
  private readonly minimap: Minimap;
  private readonly anomalyState: HTMLElement;
  /** The selected sighting's clock, a small bar in the selection panel's title bar. */
  private readonly anomalyClock: HTMLElement;
  private readonly feed: Panel;
  private readonly toasts: HTMLElement;
  private readonly hint: Panel;
  /** The hint's line (the command card asks an amount beside it). */
  private readonly hintText: HTMLElement;
  /** The command card (step 12, Part 3): the selected ships' orders. */
  private readonly commandCard: CommandCard;
  private menu: HTMLElement | null = null;
  private settingsTab = 'Controls';
  private since = 1;
  private lastEventCount = -1;
  /** A save file asked for, to download when it comes. */
  private pendingSave: 'download' | null = null;
  /** The autosave failed once: said once, not every minute. */
  private autosaveFailed = false;
  /** A second world in this tab while another tab plays the game: not autosaved, so it overwrites nothing. */
  private noAutosave = false;
  private openPlateId: string | null = null;
  private plateKey = '';
  /** The force lab's Show hidden truth (dev only): each sighting's truth, 'pending' while it is worked out. */
  private labTruth: ((anomalyId: string) => LabTruth | 'pending' | null) | null = null;
  private logbookButton: HTMLButtonElement | null = null;
  /** The logbook's open tab and the link chooser's sighting, so both can redraw when the logbook changes. */
  private logbookTab: LogbookTab = 'entries';
  private linkFor: string | null = null;
  /** What the open logbook view was drawn from; it redraws when this changes (an auto-link, a new note). */
  private logbookKey = '';
  /** Outcome of the last re-measure per anomaly row ("new reading kept" …), until that row's next measurement. */
  private readonly rowNotes = new Map<string, string>();
  /** Re-measures waiting for the snapshot that shows which reading the slot kept. */
  private pendingNotes: { anomalyId: string; slot: Slot; observationId: string; tick: number }[] = [];

  constructor(root: HTMLElement, private readonly deps: HudDeps) {
    const top = h('div', 'topbar');
    top.append(h('div', 'wordmark', 'GEOMETRICA'));
    this.sector = h('div', 'sector');
    this.clock = h('div', 'clock');
    const speeds = h('div', 'speeds');
    // The force lab adds its own faster speeds (LAB_SPEEDS), for long orbits and slow pile-ups.
    const speedList: number[] = [...SPEEDS, ...(deps.lab ? LAB_SPEEDS : [])];
    for (const s of speedList) {
      const label = s === 0 ? '❚❚' : s === 0.5 ? '½×' : `${s}×`;
      const lab = (LAB_SPEEDS as readonly number[]).includes(s);
      const b = button('speed', label, s === 0 ? 'Pause · {key:pause}' : lab ? `Lab only: ${label}, faster than the game allows (it stops at ${Math.max(...SPEEDS)}×) · {key:slower} and {key:faster} step through` : `Game speed ${label} · {key:slower} and {key:faster} step it`);
      b.onclick = () => deps.setSpeed(s);
      this.speedButtons.set(s, b);
      speeds.append(b);
    }
    const actions = h('div', 'actions');
    for (const [label, tipText, fn] of [
      ['Logbook', 'What you have found, and the field guide · {key:logbook}', () => this.openLogbook()],
      ['World', 'Save, load, or start a new world', () => this.openWorld()],
      ['Panels', 'Show or hide panels · lock or reset the layout', (b: HTMLElement) => this.toggleMenu(b)],
      ['Settings', 'Settings and key bindings · {key:settings}', () => this.openSettings()],
      ['Help', 'How to play · {key:help}', () => this.openHelp()],
    ] as const) {
      const wrap = h('span', 'action-wrap');
      const b = button('action', label, tipText);
      b.onclick = () => fn(wrap);
      if (label === 'Logbook') this.logbookButton = b;
      wrap.append(b);
      actions.append(wrap);
    }
    // Watching (?watch): what is watched, and whose camera; a click switches between theirs and your own.
    if (deps.watch) {
      const w = deps.watch;
      this.watchBadge = button('action watch-badge', '', () =>
        !w.watching() ? 'Waiting for a game to watch: open the game in another tab of this browser' : w.following() ? 'Following their camera and selection: click for a camera of your own' : 'Your own camera: click to follow theirs again',
      );
      this.watchBadge.onclick = () => w.setFollowing(!w.following());
      // Its words before any world has shown (the HUD updates them with each frame after that).
      this.watchBadge.textContent = 'Watching · waiting for a game';
    }
    top.append(this.sector, this.resources.el, ...(this.watchBadge ? [this.watchBadge] : []), this.clock, speeds, actions);
    this.toasts = h('div', 'toasts');
    root.append(top, this.toasts);

    // Every panel and window: registered once, then moved, resized and remembered by the manager. They
    // first sit in step 12's frame (Part 3; the mockup's first board): the chronicle, the fleet and Lens
    // down the left, the sighting at the top right, the command card at the bottom right with the hint
    // above it. The bottom left is kept for the minimap and the bottom middle for the selection panel.
    this.panels = new PanelManager(root);
    const { edge, belowBar } = DEFAULTS;
    /** The bottom bar's height (the command card's), and the card's width. */
    const BAR_H = 188;
    const cardW = (vp: Viewport) => Math.min(440, vp.w * 0.32);
    const leftW = (vp: Viewport) => Math.min(380, vp.w * 0.28);
    const chronicleH = 170, lensH = 110;
    const fleetY = belowBar + chronicleH + GAP;
    // Lens ends above the groups bar and the selection panel (step 12, Part 4), as the mockup has it.
    const lensY = (vp: Viewport) => vp.h - edge - (BAR_H + 40) - GAP - 26 - GAP - lensH;
    this.fleet = this.panels.register({
      id: 'fleet', title: 'Fleet', kind: 'panel', className: 'fleet',
      defaults: (vp) => ({ x: edge, y: fleetY, w: Math.min(250, vp.w * 0.2), h: Math.max(120, lensY(vp) - GAP - fleetY) }),
    });
    this.feed = this.panels.register({
      id: 'chronicle', title: 'Chronicle', kind: 'panel', className: 'feed',
      defaults: (vp) => ({ x: edge, y: belowBar, w: leftW(vp), h: chronicleH }),
    });
    this.lens = this.panels.register({
      id: 'lens', title: 'Lens', kind: 'panel', className: 'companion idle',
      defaults: (vp) => ({ x: edge, y: lensY(vp), w: leftW(vp), h: lensH }),
    });
    this.hint = this.panels.register({
      id: 'hint', title: 'Hint', kind: 'panel', className: 'hint', bare: true,
      defaults: (vp) => ({ x: vp.w - edge - cardW(vp), y: vp.h - edge - BAR_H - GAP, w: cardW(vp), h: 0 }),
    });
    const commands = this.panels.register({
      id: 'commands', title: 'Commands', kind: 'panel', className: 'commands', min: { w: 240, h: 150 },
      tip: 'The selected ships’ orders, each with its key: the top row is every ship’s, the rows below its kind’s',
      defaults: (vp) => ({ x: vp.w - edge - cardW(vp), y: vp.h - edge - BAR_H, w: cardW(vp), h: BAR_H }),
    });
    this.hintText = h('div', 'hint-text');
    this.hint.body.append(this.hintText);
    this.commandCard = new CommandCard(commands, this.hint, { store: deps.store, controls: deps.controls, issue: (c) => deps.issue(c), toast: (m, k) => this.toast(m, k), openUpgrades: () => this.openUpgrades() });
    // The selection panel (step 12, Part 4): at the bottom in the middle, between the minimap's place and the
    // command card, a little taller than the card; the groups bar above it. A sighting draws into it too.
    const SEL_H = BAR_H + 40;
    const selX = (vp: Viewport) => edge + Math.min(250, vp.w * 0.2) + GAP;
    const selW = (vp: Viewport) => Math.max(320, vp.w - edge - cardW(vp) - GAP - selX(vp));
    const selectionPanel = this.panels.register({
      id: 'selection', title: 'Selection', kind: 'panel', className: 'selection', min: { w: 320, h: 140 },
      tip: 'What is selected: one ship, several, or a sighting (with both, a tab for each)',
      defaults: (vp) => ({ x: selX(vp), y: vp.h - edge - SEL_H, w: selW(vp), h: SEL_H }),
    });
    const groupsPanel = this.panels.register({
      id: 'groups', title: 'Groups', kind: 'panel', className: 'groups-bar', bare: true,
      // As tall as its content and kept against the bottom, so y is where its bottom sits: just above the selection panel.
      defaults: (vp) => ({ x: selX(vp), y: vp.h - edge - SEL_H - GAP, w: selW(vp), h: 0 }),
    });
    this.selection = new SelectionPanel(selectionPanel, {
      store: deps.store,
      controls: deps.controls,
      card: this.commandCard,
      statusOf: (u) => this.statusOf(u),
      barTip: (u) => KIND_CLIENT[u.kind].barTip?.(this.barContext(u.id)) ?? null,
    });
    this.groupsBar = new GroupsBar(groupsPanel, { store: deps.store, controls: deps.controls, toast: (t) => this.toast(t) });
    // The minimap (step 12, Part 6): the bottom left, beside the selection panel and as tall.
    const minimapPanel = this.panels.register({
      id: 'minimap', title: 'Minimap', kind: 'panel', className: 'minimap', min: { w: 140, h: 140 },
      tip: 'The galaxy in view from above, turning with the camera: your ships, the sightings they know of, and what the camera sees',
      defaults: (vp) => ({ x: edge, y: vp.h - edge - SEL_H, w: selX(vp) - edge - GAP, h: SEL_H }),
    });
    this.minimap = new Minimap(minimapPanel, { store: deps.store, controls: deps.controls, view: deps.view });
    this.anomalyPanel = this.selection.sighting;
    for (const [id, title, width] of WINDOWS) this.panels.register({ id, title, kind: 'window', className: id, defaults: DEFAULTS.window(width) });
    this.anomalyState = h('span', 'state');
    this.anomalyClock = tip(h('span', 'clockbar'), () => {
      const a = deps.store.latest?.anomalies.find((x) => x.id === deps.controls.selectedAnomaly);
      return a?.clock ? clockWords(a.clock, a.fading) : null;
    });
    this.anomalyClock.append(h('i'));
    this.anomalyPanel.extra.append(this.anomalyState, this.anomalyClock);

    deps.store.on((e) => {
      if (e.type === 'observation') this.noteObservation(e.observation);
      if (e.type === 'resync') {
        this.rowNotes.clear();
        this.pendingNotes = [];
      }
      if (e.type === 'error') this.toast(e.message, 'error');
      if (e.type === 'save') this.onSave(e.save);
      if (e.type === 'slotSaved') this.onSlotSaved(e);
      if (e.type === 'slots' && this.panels.get('world')!.isOpen) this.openWorld(false);
      if (e.type === 'welcome') {
        this.sector.dataset.key = '';
        this.renderSwitcher();
      }
      if (e.type === 'discovery') this.toast(`${e.discovery.designation} classified — ${e.discovery.name}`, 'discovery');
    });
    // The autosave, a snapshot the server keeps (build order step 10c, Part 6), every minute.
    if (!deps.lab) setInterval(() => !this.noAutosave && deps.send({ kind: 'saveSlot', slot: 'auto' }), AUTOSAVE_SECONDS * 1000);
  }

  // ---------------------------------------------------------------- per frame

  update(frame: Frame, dt: number): void {
    // The portrait turns every frame (step 12, Part 4).
    this.selection.tick(dt);
    // The minimap follows the camera every frame (step 12, Part 6).
    this.minimap.draw(frame);
    this.since += dt;
    if (this.since < 0.12) return;
    this.since = 0;
    const { controls, store } = this.deps;
    this.clock.textContent = `t ${frame.time.toFixed(1)} s · tick ${Math.floor(frame.tick)}`;
    const w = this.deps.watch;
    if (w && this.watchBadge) {
      const text = !w.watching() ? 'Watching · waiting for a game' : w.following() ? 'Watching · their camera' : 'Watching · your camera';
      if (this.watchBadge.textContent !== text) this.watchBadge.textContent = text;
      this.watchBadge.classList.toggle('on', w.watching() && w.following());
    }
    // Completed of seen — never how many exist.
    const lb = store.latest?.logbook;
    if (this.logbookButton) this.logbookButton.textContent = lb && lb.seen > 0 ? `Logbook ${lb.completed}/${lb.seen}` : 'Logbook';
    const lbKey = `${JSON.stringify(lb?.entries ?? [])}|${store.fieldNotes.size}|${store.discoveries.size}|${store.soundings.size}|${JSON.stringify(store.latest?.unseen ?? [])}`;
    if (lbKey !== this.logbookKey) {
      this.logbookKey = lbKey;
      this.logbookDeps().refresh();
    }
    for (const [s, b] of this.speedButtons) b.classList.toggle('on', s === frame.speed);
    this.renderSwitcher();
    this.renderFleet(this.fleetList(), store.latest?.anomalies ?? frame.anomalies);
    this.commandCard.update();
    // The Economy panel's numbers are where they belong now (step 12, Part 5): the top bar, each ship's panel.
    this.resources.update(store.latest ?? null);
    if (this.upgradesView && this.panels.get('upgrades')?.isOpen) this.upgradesView.refresh();
    this.resolveNotes();
    this.renderAnomaly(frame.anomalies.find((a) => a.id === controls.selectedAnomaly) ?? null, frame);
    this.selection.update();
    this.groupsBar.update();
    if (store.events.length !== this.lastEventCount) this.renderFeed();
    const hint = keymap.fill(
      controls.heightDrag
        ? 'Drag up or down for height · release to aim across again, keeping it · let go of {pmod:movePreview} to cancel'
        : controls.shiftPreview
          ? 'Aim across · drag with the {button:heightMove} for height · click the {button:heightMove} to send · wheel: raise or lower the spot · {key:matchHeight}: the selected anomaly’s height · let go of {pmod:movePreview} to cancel'
          : controls.aimLabel
          ? `${controls.aimLabel}: aim on the disc · hold {pmod:movePreview} and move the mouse for height · the wheel raises or lowers the spot · {key:matchHeight}: match the selected anomaly · {mouse:select} to place · {mouse:order} cancels`
          : controls.gizmo
          ? 'Move: aim on the disc · hold {pmod:movePreview} and move the mouse for height · the wheel raises or lowers the spot · {key:matchHeight}: match the selected anomaly · {mouse:select} to commit · {mouse:order} cancels'
          : controls.followPick
          ? 'Follow: {mouse:select} the ship to follow · {key:clear} cancels'
          : controls.selection.size > 0
            ? '{key:moveMode} move · {mouse:order}: quick move · hold {pmod:movePreview}: move with height · hold {pmod:queue}: queue the order · {key:stop} hold · {key:focus} focus · {mod:groupSet} + number: group'
            : '{Mouse:select} or {mouse:boxSelect} to select ships · {mouse:orbit}: turn · {mouse:pan}: pan · wheel zoom · {key:panForward}{key:panLeft}{key:panBack}{key:panRight} pan · {key:rise}/{key:sink} up/down · {key:help} help',
    );
    this.hintText.hidden = this.commandCard.amountOpen;
    if (this.hintText.textContent !== hint) this.hintText.textContent = hint;
    if (this.openPlateId) this.refreshPlate();
  }

  /**
   * The galaxy switcher (build order step 10c), in the top bar where the sector's name was: a tab for
   * each galaxy, with how many ships are in it, and one for the ships in the gap while any are.
   * With one galaxy (the force lab), the name alone.
   */
  private renderSwitcher(): void {
    const { store, controls } = this.deps;
    const el = this.sector;
    const gs = store.galaxies;
    if (gs.length < 2) {
      el.classList.remove('switcher');
      if (el.textContent !== store.sectorName) el.textContent = store.sectorName;
      return;
    }
    const units = (store.latest?.units ?? []).filter((u) => !u.dockedIn);
    const count = (id: string) => units.filter((u) => (u.galaxy ?? store.sectorId) === id).length;
    const away = units.filter((u) => u.galaxy?.endsWith(':gap')).length;
    const key = `${gs.map((g) => `${g.id}:${count(g.id)}`).join(' ')} ${away}`;
    if (el.dataset.key !== key) {
      el.dataset.key = key;
      el.innerHTML = '';
      el.classList.add('switcher');
      for (const g of gs) {
        const n = count(g.id);
        const b = button('galaxy-tab', `${g.name.split(' · ')[0]}${n ? ` · ${n}` : ''}`, `${g.name}: put it in view, ${n ? `${n} ship${n > 1 ? 's' : ''} in it` : 'none of your ships in it'} · {key:nextGalaxy} steps through the galaxies`);
        b.dataset.id = g.id;
        b.onclick = () => controls.showGalaxy(g.id, 'ships', 'switcher');
        el.append(b);
      }
      if (away) {
        const b = button('galaxy-tab travellers', `In the gap · ${away}`, 'Your ships in the gap between galaxies: bring the camera to them · {key:nextGalaxy} steps here too');
        b.dataset.id = 'travellers';
        b.onclick = () => controls.showTravellers('switcher');
        el.append(b);
      }
    }
    for (const b of el.querySelectorAll<HTMLButtonElement>('button')) b.classList.toggle('on', b.dataset.id === store.galaxyInView);
  }

  /**
   * The fleet's cards: every ship wherever it is, grouped by galaxy in the universe's order, each
   * galaxy's gap after it (build order step 10c), and each ship docked in a Mothership (build order
   * step 10b), out of the scene, listed just under it.
   */
  private fleetList(): UnitView[] {
    const { store } = this.deps;
    const all = store.latest?.units ?? [];
    const docked = all.filter((u) => u.dockedIn);
    const order = (u: UnitView) => {
      const i = store.galaxies.findIndex((g) => g.id === store.frameOf(u.galaxy));
      return 2 * (i < 0 ? store.galaxies.length : i) + (u.galaxy?.endsWith(':gap') ? 1 : 0);
    };
    const lead = all.filter((u) => !u.dockedIn).map((u, i) => ({ u, i })).sort((a, b) => order(a.u) - order(b.u) || a.i - b.i).map((x) => x.u);
    return lead.flatMap((u) => [u, ...docked.filter((d) => d.dockedIn === u.id)]);
  }

  private renderFleet(units: UnitView[], anomalies: AnomalyView[]): void {
    const { controls, store } = this.deps;
    const rows = units.map((u) => {
      const o = u.order;
      const showBar = o?.phase === 'measuring' || o?.phase === 'calibrating' || o?.phase === 'drifting';
      // The Anchor's bar is its charge.
      return { u, status: withClock(unitStatus(u, anomalies, units), u, this.deps.store.layout?.lightSpeed), progress: KINDS[u.kind].charge ? (u.charge ?? 0) : showBar ? o!.progress : 0 };
    });
    const body = this.fleet.body;
    // Rebuilt when the fleet changes (a lab world can swap ships for others), not just its size, or a
    // ship changes galaxy (build order step 10c).
    const ids = units.map((u) => `${u.id}@${u.galaxy ?? ''}`).join(' ');
    const grouped = new Set(units.map((u) => u.galaxy ?? store.sectorId)).size > 1;
    if (body.dataset.ids !== ids) {
      body.dataset.ids = ids;
      body.innerHTML = '';
      let place: string | undefined = '';
      units.forEach((u) => {
        // A heading for each galaxy and gap, once ships are in more than one.
        if (grouped && !u.dockedIn && u.galaxy !== place) {
          place = u.galaxy;
          body.append(h('div', 'fleet-group', store.placeName(u.galaxy)));
        }
        const c = tip(h('div', 'card'), () =>
          store.inView(u.galaxy)
            ? 'Click: select · {pmod:selectAdd}-click: add to the selection · double-click: follow it'
            : `In ${store.placeName(u.galaxy)}: click to put it in view and select this ship · double-click: follow it`,
        );
        c.dataset.id = u.id;
        c.innerHTML = `<div class="card-head"><span class="groups"></span><span class="name"></span></div><div class="role"></div><div class="status"></div><div class="trip" hidden></div><div class="bar"><i></i></div><div class="bar strain" hidden><i></i></div>`;
        tip(c.querySelector('.strain') as HTMLElement, () => {
          const now = this.deps.store.latest?.units.find((x) => x.id === u.id)?.strain ?? 0;
          const boost = this.deps.store.latest?.units.find((x) => x.id === u.id)?.boost ?? 0;
          const own = this.deps.store.latest?.units.find((x) => x.id === u.id)?.engines;
          const load = own !== undefined ? ` · what it carries slows it: its engines give ${own.toFixed(1)} of their ${UNIT_STATS[u.kind].accel} units/s²` : '';
          const more = boost > 0 ? ` · ${aOrAn(KIND_NAME.tender)}'s beam adds ${boost.toFixed(1)} units/s² to its ${own !== undefined ? own.toFixed(1) : UNIT_STATS[u.kind].accel}` : '';
          return `Engines at ${pct(now)} · against gravity and to steer${now >= 0.99 ? '; at full thrust, it can give no more' : ''}${load}${more}`;
        });
        // A structure in place drifts: its status's tip gives its path ahead's words, while one is drawn (build order step 11g).
        if (KINDS[u.kind].category === 'structure') tip(c.querySelector('.status') as HTMLElement, () => this.deps.pathOf?.(u.id)?.notes.join(' ') ?? null);
        // Its bar: its charge if it has one, with a tooltip from its file in src/client/kinds/. Its orders are on the command card (step 12, Part 3).
        const bar = c.querySelector('.bar') as HTMLElement;
        bar.classList.toggle('charge', !!KINDS[u.kind].charge);
        const barTip = KIND_CLIENT[u.kind].barTip;
        if (barTip) tip(bar, () => barTip(this.barContext(u.id)));
        c.onclick = (e) => {
          // A group badge on the card takes this ship out of that group.
          const badge = (e.target as HTMLElement).closest<HTMLElement>('.groups .key');
          if (badge) controls.removeFromGroup(Number(badge.dataset.n), u.id);
          else if (!store.inView(store.latest?.units.find((x) => x.id === u.id)?.galaxy)) controls.goToUnit(u.id, false, 'fleet card');
          else controls.select([u.id], keymap.pointerHeld('selectAdd', e));
        };
        c.ondblclick = (e) => {
          if ((e.target as HTMLElement).closest('.groups')) return;
          if (store.inView(store.latest?.units.find((x) => x.id === u.id)?.galaxy)) controls.focusUnits([u.id], true, 'fleet card');
          else controls.goToUnit(u.id, true, 'fleet card');
        };
        body.append(c);
      });
    }
    rows.forEach(({ u, status, progress }) => {
      const c = body.querySelector<HTMLElement>(`.card[data-id="${u.id}"]`);
      if (!c) return;
      c.classList.toggle('selected', controls.selection.has(u.id));
      c.classList.toggle('elsewhere', !store.inView(u.galaxy));
      // In the gap (build order step 10c): where it is heading, as far as anyone can tell.
      const trip = c.querySelector('.trip') as HTMLElement;
      const words = u.dockedIn ? null : tripWords(u, store.galaxies, store.sectorId);
      trip.hidden = !words;
      if (words && trip.textContent !== words) trip.textContent = words;
      c.querySelector('.name')!.textContent = u.name;
      const groups = controls.groups.groupsOf(u.id).join(' ');
      const badges = c.querySelector('.groups') as HTMLElement;
      if (badges.dataset.g !== groups) {
        badges.dataset.g = groups;
        badges.innerHTML = groups ? groups.split(' ').map((n) => `<span class="key" data-n="${n}" data-tip="Remove from group ${n}">${n}</span>`).join('') : '';
      }
      c.querySelector('.role')!.textContent = KINDS[u.kind].role;
      c.classList.toggle('docked', !!u.dockedIn);
      // The roster's one line (step 12, Part 4): in the gap, where it is heading; else what it does.
      c.querySelector('.status')!.textContent = words ?? status;
      (c.querySelector('.bar i') as HTMLElement).style.width = `${Math.round(progress * 100)}%`;
      // The engines' strain shows only while they work against something.
      const strain = c.querySelector('.strain') as HTMLElement;
      strain.hidden = u.strain < 0.05;
      strain.classList.toggle('full', u.strain >= 0.99);
      (strain.firstElementChild as HTMLElement).style.width = `${Math.round(u.strain * 100)}%`;
    });
  }

  /** A new reading for a slot that already had one: once the next snapshot lands, say which was kept. */
  private noteObservation(o: Observation): void {
    const slot = SLOT_OF_INSTRUMENT[o.instrument];
    const before = this.deps.store.latest?.anomalies.find((a) => a.id === o.anomalyId)?.evidence[slot];
    if (before) this.pendingNotes.push({ anomalyId: o.anomalyId, slot, observationId: o.id, tick: o.tick });
  }

  private resolveNotes(): void {
    const latest = this.deps.store.latest;
    if (!latest) return;
    this.pendingNotes = this.pendingNotes.filter((n) => {
      if (latest.tick <= n.tick) return true;
      const an = latest.anomalies.find((a) => a.id === n.anomalyId);
      const kept = an?.evidence[n.slot]?.observationId === n.observationId;
      this.rowNotes.set(`${n.anomalyId}:${n.slot}`, kept ? 'new reading kept' : 'your earlier reading was stronger, kept it');
      // Say why in the Lens too: a quiet row note is easy to miss while capturing again and again.
      const o = this.deps.store.observations.get(n.observationId);
      if (!kept && o && an) this.deps.say?.(notKeptLine(o, an.designation));
      return false;
    });
  }

  private renderAnomaly(a: AnomalyView | null, frame: Frame): void {
    const p = this.anomalyPanel.body;
    this.anomalyPanel.setActive(!!a);
    if (!a) {
      p.dataset.id = '';
      return;
    }
    const { store } = this.deps;
    const d = a.discoveryId ? store.discoveries.get(a.discoveryId) : undefined;
    if (p.dataset.id !== a.id) {
      p.dataset.id = a.id;
      p.innerHTML = `
        <div class="identity"></div>
        <div class="facets"></div>
        <div class="lab-truth" hidden></div>
        <div class="ev" data-k="dimension"><div class="ev-label">Dimension<span class="ev-changed" data-tip="${CHANGED_TIP}"></span></div><div class="ev-value"><span class="ev-text"></span><span class="redact"><i></i></span></div><div class="conf"><i></i></div><div class="ev-status"></div><div class="ev-entry"></div><div class="ev-why"></div></div>
        <div class="ev" data-k="structure"><div class="ev-label">Shadow<span class="ev-changed" data-tip="${CHANGED_TIP}"></span></div><div class="ev-value"><span class="ev-text"></span><span class="redact"><i></i></span></div><div class="conf"><i></i></div><div class="ev-status"></div><div class="ev-entry"></div><div class="ev-why"></div></div>
        <div class="ev" data-k="dynamics"><div class="ev-label">Dynamics<span class="ev-changed" data-tip="${CHANGED_TIP}"></span></div><div class="ev-value"><span class="ev-text"></span><span class="redact"><i></i></span></div><div class="conf"><i></i></div><div class="ev-status"></div><div class="ev-entry"></div><div class="ev-why"></div></div>
        <div class="ev" data-k="mass"><div class="ev-label">Mass<span class="ev-changed" data-tip="${CHANGED_TIP}"></span></div><div class="ev-value"><span class="ev-text"></span><span class="redact"><i></i></span></div><div class="conf"><i></i></div><div class="ev-status"></div><div class="ev-entry"></div><div class="ev-why"></div></div>
        <div class="entry-box">
          <div class="sv-head"><span class="ev-label">Logbook</span><span class="entry-name"></span></div>
          <div class="entry-contra"></div>
          <div class="buttons">
            <button data-a="link" data-tip="File this sighting under another entry: your guess that both are one thing">Link to…</button>
            <button data-a="unlink" data-tip="Give this sighting an entry of its own again">Unlink</button>
          </div>
        </div>
        <div class="path-ahead" hidden>
          <div class="sv-head"><span class="ev-label" data-tip="Where it goes over the next ${durationWords(PATH_AHEAD.seconds)} (the dashed line), from what you know: the sightings you have weighed, at your weighing; your ships, moving on as they move now; and the rim only where it was sounded. Anything not found isn't in it, and what is left out is named here.">Path ahead</span></div>
          <div class="pa-notes"></div>
        </div>
        <div class="shadow-view">
          <div class="sv-head"><span class="ev-label">Live shadow</span><span class="sv-state"></span></div>
          <div class="clarity"><i></i></div>
          <div class="sv-history" data-tip="The last ${HISTORY_SECONDS} seconds of clarity here, newest on the right. A cut marks where the view moved."></div>
          <div class="sv-hint"></div>
        </div>
        <div class="buttons">
          <button data-a="scan" data-tip="${KIND_NAME.witness_frame} · quick scan from standoff (${SCAN_MODES.quick.seconds} s): settles the count unless something faint sits at the edge">Scan</button>
          <button data-a="deep" data-tip="${KIND_NAME.witness_frame} · deep scan: closer and longer (${SCAN_MODES.deep.seconds} s), hears faint directions">Deep scan</button>
          <button data-a="probe" data-tip="${KIND_NAME.flow_probe} · dynamics">Probe</button>
          <button data-a="weigh" data-tip="${KIND_NAME.gravimeter} · weigh it by one orbit">Weigh</button>
          <button data-a="stabilize" data-tip="${KIND_NAME.anchor} · hold it steady">Stabilize</button>
        </div>
        <div class="buttons">
          <button data-a="survey" data-tip="Two ${KIND_NAME.parallax_scout}s (those selected, then the nearest idle ones) · find a clear view by themselves and capture it">Survey</button>
          <button data-a="deepSurvey" data-tip="Two ${KIND_NAME.parallax_scout}s (those selected, then the nearest idle ones) · a longer survey that also watches a moving path">Deep survey</button>
        </div>
        <div class="buttons">
          <button data-a="all" class="primary" data-tip="Deploy the selection, or the nearest idle ship of each kind">Deploy</button>
        </div>
        <div class="buttons">
          <button data-a="plate" data-tip="Open this sighting’s plate">Open plate</button>
          <button data-a="focus" data-tip="Bring the camera to this anomaly">Focus</button>
        </div>`;
      p.querySelectorAll('button').forEach((b) => {
        b.onclick = () => this.anomalyAction(a.id, b.dataset.a!);
      });
      // A reading's age is in its tip, read when it shows: the row names the reading in data-obs.
      p.querySelectorAll<HTMLElement>('.ev-value, .ev-entry').forEach((el) => {
        tip(el, () => (el.dataset.obs ? ageTip(store.readingSeconds(el.dataset.obs)) : null));
      });
      // Their tips say who would go, live: the selection changes, ships finish their work.
      for (const act of DISPATCH) tip(p.querySelector<HTMLElement>(`[data-a="${act}"]`)!, () => this.dispatchPlan(a.id, act).tip);
    }
    // The path ahead, while it is drawn for this sighting (build order step 10c, Part 5).
    const path = this.deps.pathAhead?.();
    const pathBox = p.querySelector<HTMLElement>('.path-ahead')!;
    pathBox.hidden = path?.id !== a.id;
    const pathWords = path?.id === a.id ? path.notes.join(' ') : '';
    const pathNotes = p.querySelector('.pa-notes')!;
    if (pathNotes.textContent !== pathWords) pathNotes.textContent = pathWords;
    this.anomalyPanel.setTitle(a.designation);
    this.anomalyState.textContent = a.state;
    this.anomalyState.className = 'state ' + a.state;
    this.anomalyClock.style.display = a.clock ? '' : 'none';
    if (a.clock) {
      const bar = this.anomalyClock.firstElementChild as HTMLElement;
      bar.style.width = `${Math.round(a.clock.left * 100)}%`;
      bar.style.background = clockCss(clockState(a.clock, a.fading));
    }
    const identity = !d
      ? 'Unclassified · three kinds of evidence decide'
      : d.tier === 'confirmed'
        ? `${d.title} — ${d.reveal?.label ?? ''}${d.changedSince !== undefined ? ' · it has changed since' : ''}`
        : `Provisionally ${d.plainName} — some evidence could mislead`;
    p.querySelector('.identity')!.textContent = a.state === 'left' ? `Left the galaxy: gone for good. ${identity}` : a.state === 'faded' ? `Faded: gone from space. ${identity}` : identity;
    // What was measured, property by property: a confirmed facet is true; a provisional one says why it could mislead.
    const facetBox = p.querySelector<HTMLElement>('.facets')!;
    const facets = d?.facets ?? [];
    const facetKey = facets.map((f) => `${f.text}:${f.tier}`).join('|') + (d?.firstOfKind ? '|first' : '');
    if (facetBox.dataset.key !== facetKey) {
      facetBox.dataset.key = facetKey;
      const chip = (cls: string, text: string, why: string) => {
        const el = document.createElement('span');
        el.className = `facet ${cls}`;
        el.textContent = text;
        el.dataset.tip = why;
        return el;
      };
      facetBox.replaceChildren(
        ...facets.map((f) =>
          chip(
            f.tier,
            f.text,
            f.tier === 'confirmed' ? 'Confirmed: every reading behind this is good, so it is true.' : `Provisional: it could mislead — ${f.reasons.join('; ') || 'not every reading behind it is good yet'}.`,
          ),
        ),
        ...(d?.firstOfKind ? [chip('first', 'first of its kind', 'The first confirmation of its kind in this sector: nothing any reading can tell apart from it was found before.')] : []),
      );
    }
    const truthBox = p.querySelector<HTMLElement>('.lab-truth')!;
    truthBox.hidden = !this.labTruth;
    if (this.labTruth) {
      const text = truthText(this.labTruth(a.id));
      if (truthBox.textContent !== text) truthBox.textContent = text;
    }
    const e = a.evidence;
    type Row = { text: string; conf: number; grade?: 'good' | 'weak'; why: string[] };
    const HINT: Record<Slot, string> = { dimension: `— ${KIND_NAME.witness_frame} scan`, structure: '— parallax pair', dynamics: `— ${KIND_NAME.flow_probe}`, mass: `— ${KIND_NAME.gravimeter} (not needed to classify)` };
    const rows = Object.fromEntries(
      ROWS.map((k): [Slot, Row] => {
        const s = e[k];
        const text = k === 'mass' ? (e.mass ? massText(e.mass) : '') : slotText(e, k);
        return [k, s ? { text: text!, conf: s.confidence, grade: s.grade, why: s.reasons } : { text: HINT[k], conf: 0, why: [] }];
      }),
    ) as Record<Slot, Row>;
    // The logbook entry this sighting is filed under, and what its other sightings add. Read
    // from the newest snapshot: links land at once, even paused, while frames trail a tick.
    const entry = store.entryFor(a.id);
    const others = entry ? entry.anomalyIds.filter((id) => id !== a.id) : [];
    const desOf = (id?: string) => store.latest?.anomalies.find((x) => x.id === id)?.designation ?? 'a linked sighting';
    // Each row shows only what was earned: unknown (redacted) → measuring → revealed → re-measuring.
    const active = activeRows(a.id, frame.units);
    for (const [k, r] of Object.entries(rows) as [Slot, Row][]) {
      const row = p.querySelector(`.ev[data-k="${k}"]`)!;
      const o = active[k];
      const working = !!o;
      const earned = r.grade !== undefined;
      const noteKey = `${a.id}:${k}`;
      if (working) this.rowNotes.delete(noteKey);
      const state = earned ? (working ? 'remeasuring' : 'revealed') : o ? 'measuring' : 'unknown';
      for (const s of ['unknown', 'measuring', 'remeasuring'] as const) row.classList.toggle(s, state === s);
      row.classList.toggle('ok', r.grade === 'good');
      row.classList.toggle('weak', r.grade === 'weak');
      row.querySelector('.ev-text')!.textContent = earned ? r.text : '';
      (row.querySelector('.redact i') as HTMLElement).style.width = `${Math.round((o?.progress ?? 0) * 100)}%`;
      let status = '';
      if (state === 'unknown') status = r.text; // which instrument informs this row
      else if (state !== 'revealed') status = activity(o!, earned);
      else status = this.rowNotes.get(noteKey) ?? (o ? activity(o, true) : '');
      row.querySelector('.ev-status')!.textContent = status;
      row.querySelector('.ev-why')!.textContent = earned ? r.why.join(' · ') : '';
      row.querySelector('.ev-changed')!.textContent = earned && e[k]?.changedSince !== undefined ? 'before the change' : '';
      (row.querySelector('.ev-value') as HTMLElement).dataset.obs = earned ? (e[k]?.observationId ?? '') : '';
      (row.querySelector('.conf i') as HTMLElement).style.width = `${Math.round(r.conf * 100)}%`;
      const pooled = others.length && k !== 'mass' ? entry!.evidence[k] : undefined;
      const fromLogbook = pooled && pooled.observationId !== e[k]?.observationId ? pooled : undefined;
      const entryLine = row.querySelector('.ev-entry') as HTMLElement;
      entryLine.textContent = fromLogbook
        ? `logbook: ${slotText(entry!.evidence, k as Exclude<Slot, 'mass'>)} · from ${desOf(store.observations.get(fromLogbook.observationId)?.anomalyId)}`
        : '';
      entryLine.dataset.obs = fromLogbook?.observationId ?? '';
    }
    p.querySelector('.entry-name')!.textContent = others.length ? `filed with ${others.map(desOf).join(', ')}` : 'an entry of its own';
    p.querySelector('.entry-contra')!.textContent = (entry?.contradictions ?? []).map((c) => `Readings disagree — ${c.text}`).join(' · ');
    // Two confirmations of one thing stay filed together.
    const together = keptTogether(store, entry, a.id);
    for (const [act, title] of [
      ['link', 'File this sighting under another entry: your guess that both are one thing'],
      ['unlink', 'Give this sighting an entry of its own again'],
    ] as const) {
      const b = p.querySelector(`[data-a="${act}"]`) as HTMLButtonElement;
      b.disabled = !!together || (act === 'unlink' && others.length === 0);
      b.dataset.tip = together ?? title;
    }
    for (const act of DISPATCH) (p.querySelector(`[data-a="${act}"]`) as HTMLButtonElement).disabled = this.dispatchPlan(a.id, act).cmds.length === 0;
    this.renderShadowView(p, a);
  }

  /** The pair's live view: state, clarity meter, and a plain-language hint. */
  private renderShadowView(p: HTMLElement, a: AnomalyView): void {
    const pair = a.pair;
    const state = p.querySelector('.sv-state')!;
    const hint = p.querySelector('.sv-hint')!;
    const meter = p.querySelector('.clarity i') as HTMLElement;
    meter.style.width = `${Math.round((pair?.clarity ?? 0) * 100)}%`;
    meter.className = pair && pair.clarity >= CLEAR ? 'good' : pair && pair.clarity < CLEAR / 2 ? 'poor' : '';
    p.querySelector('.sv-history')!.innerHTML = historyStrip(pair?.history ?? [], this.deps.store.latest?.tick ?? 0);
    if (!pair) {
      state.textContent = 'no pair';
      hint.textContent = '“Survey” sends the scouts to find a clear view by themselves.';
      return;
    }
    const survey = this.deps.store.latest?.units.find((u) => u.id === pair.unitIds[0])?.order?.survey;
    state.textContent = survey ? `${survey.depth === 'deep' ? 'deep survey' : 'surveying'} · ${surveyWords(survey, pair.phase)}` : 'surveying';
    hint.textContent = 'The scouts are finding a clear view by themselves, warmer or colder.';
  }

  /**
   * What an instrument button on the anomaly panel would send, and its tooltip: who goes, or
   * why nobody would (the button greys out). The selected ships of that kind go, even busy
   * ones; with none selected, the nearest idle one. Never a busy ship the player didn't pick.
   */
  private dispatchPlan(anomalyId: string, action: Dispatch): { cmds: Command[]; tip: string } {
    const { controls, store } = this.deps;
    const f = store.latest;
    const a = f?.anomalies.find((x) => x.id === anomalyId);
    if (!f || !a) return { cmds: [], tip: '' };
    // Only ships in the galaxy in view (build order step 10c): one elsewhere can't fly there.
    const units = f.units.filter((u) => store.inView(u.galaxy));
    const sel = controls.selection;
    const name = (id: string) => units.find((u) => u.id === id)?.name ?? id;
    const who = (p: ShipPick) => `${p.ids.map(name).join(' + ')} · ${p.selected ? 'selected' : 'nearest idle'}`;
    const nobody = (kind: string) => `No idle ${kind}: select one to send it anyway`;
    if (goneFromSpace(a)) return { cmds: [], tip: `${a.designation} ${a.state === 'left' ? 'has left the galaxy' : 'has faded'}: nothing can be sent to it` };
    if (action === 'scan' || action === 'deep') {
      const what =
        action === 'scan'
          ? `Quick scan from standoff (${SCAN_MODES.quick.seconds} s): settles the count unless something faint sits at the edge of hearing`
          : `Deep scan: closer and longer (${SCAN_MODES.deep.seconds} s), hears faint directions`;
      const p = shipsFor('witness_frame', a.pos, units, sel);
      if (p.ids.length === 0) return { cmds: [], tip: `${what}\n${nobody(KIND_NAME.witness_frame)}` };
      const cmds = p.ids.map((unitId): Command => (action === 'deep' ? { type: 'scan', unitId, anomalyId, depth: 'deep' } : { type: 'scan', unitId, anomalyId }));
      return { cmds, tip: `${what}\n${who(p)}` };
    }
    if (action === 'probe') {
      const what = 'Dynamics: do nearby paths drift apart, and does it keep its shape?';
      const p = shipsFor('flow_probe', a.pos, units, sel);
      if (p.ids.length === 0) return { cmds: [], tip: `${what}\n${nobody(KIND_NAME.flow_probe)}` };
      return { cmds: p.ids.map((unitId): Command => ({ type: 'probe', unitId, anomalyId })), tip: `${what}\n${who(p)}` };
    }
    if (action === 'weigh') {
      const what = 'Mass: a short fall beside it, then one timed orbit (Kepler’s third law). Other masses nearby spoil it';
      const p = shipsFor('gravimeter', a.pos, units, sel);
      if (p.ids.length === 0) return { cmds: [], tip: `${what}\n${nobody(KIND_NAME.gravimeter)}` };
      return { cmds: p.ids.map((unitId): Command => ({ type: 'weigh', unitId, anomalyId })), tip: `${what}\n${who(p)}` };
    }
    if (action === 'stabilize') {
      const what = `Hold it steady: its clock slows a lot while the ${KIND_NAME.anchor}’s charge lasts`;
      if (units.some((u) => (u.order?.type === 'stabilize' || u.order?.type === 'tow') && u.order.anomalyId === anomalyId && !sel.has(u.id))) return { cmds: [], tip: `${what}\nThe ${KIND_NAME.anchor} already holds it` };
      const ready = (u: UnitView) => (u.charge ?? 0) >= ANCHOR.minCharge;
      const p = shipsFor('anchor', a.pos, units.filter((u) => u.kind !== 'anchor' || sel.has(u.id) || ready(u)), sel);
      if (p.ids.length === 0) return { cmds: [], tip: `${what}\n${nobody(`${KIND_NAME.anchor} with charge`)}` };
      const low = p.ids.map((id) => units.find((u) => u.id === id)!).filter((u) => !ready(u));
      if (low.length) return { cmds: [], tip: `${what}\n${low.map((u) => u.name).join(' and ')} needs more charge; ${this.deps.store.latest?.economy ? `it refills docked in the ${KIND_NAME.mothership}, from its ${KINDS.anchor.charge!.form}` : 'it refills while not holding'}` };
      const charge = p.ids.map((id) => pct(units.find((u) => u.id === id)!.charge ?? 0)).join(', ');
      return { cmds: p.ids.map((unitId): Command => ({ type: 'stabilize', unitId, anomalyId })), tip: `${what}\n${who(p)} · charge ${charge}` };
    }
    if (action === 'survey' || action === 'deepSurvey') {
      const what =
        action === 'survey'
          ? `Survey: the scouts find a clear view by themselves, warmer or colder (up to ${SURVEY.quick.views} views), and capture it`
          : `Deep survey: up to ${SURVEY.deep.views} views, and a moving path is watched ${WATCH_SECONDS} s before it is captured`;
      const picked = units.some((u) => u.kind === 'parallax_scout' && sel.has(u.id));
      // A pair already here surveys from where it is, unless other scouts are picked.
      const here = a.pair && !picked ? a.pair.unitIds : null;
      const pair = here ? { ids: here, selected: 0 } : pairFor(a.pos, units, sel);
      if (pair.ids.length !== 2) return { cmds: [], tip: `${what}\nNeeds two scouts, and no idle pair is free: select scouts to send them anyway` };
      const [s, t] = pair.ids.map((id) => units.find((u) => u.id === id)!);
      const how = here ? 'the pair already here' : pair.selected === 2 ? 'selected' : pair.selected === 1 ? 'selected, with the nearest idle scout' : 'nearest idle';
      const unitIds: [string, string] = [s.id, t.id];
      const cmd: Command = action === 'deepSurvey' ? { type: 'projectionScan', unitIds, anomalyId, depth: 'deep' } : { type: 'projectionScan', unitIds, anomalyId };
      return { cmds: [cmd], tip: `${what}\n${s.name} + ${t.name} · ${how}` };
    }
    // Deploy: the selection's instruments, or with nothing selected the nearest idle ship of each kind.
    const what = 'Deploy every instrument';
    if (a.state === 'classified') return { cmds: [], tip: `${what}\nAlready classified` };
    const ids = (cmds: Command[]) => [...new Set(cmds.flatMap((c) => ('unitIds' in c ? c.unitIds : 'unitId' in c ? [c.unitId] : [])))].map(name).join(' + ');
    if (sel.size > 0) {
      const cmds = controls.instrumentOrders(anomalyId, [...sel]);
      // A selected scout with no idle partner stays behind; say so.
      const lone = units.some((u) => u.kind === 'parallax_scout' && sel.has(u.id)) && !cmds.some((c) => c.type === 'projectionScan');
      const lines = [what];
      if (cmds.length) lines.push(`${ids(cmds)} · selected`);
      if (lone) lines.push('A scout works in a pair, and no idle scout is free: select two scouts');
      else if (!cmds.length) lines.push('The selected ships carry no instrument for this');
      return { cmds, tip: lines.join('\n') };
    }
    const pair = pairFor(a.pos, units, sel).ids;
    const charged = units.filter((u) => u.kind !== 'anchor' || (u.charge ?? 0) >= ANCHOR.minCharge);
    const cmds: Command[] = [
      ...shipsFor('witness_frame', a.pos, units, sel).ids.map((unitId): Command => ({ type: 'scan', unitId, anomalyId })),
      ...shipsFor('flow_probe', a.pos, units, sel).ids.map((unitId): Command => ({ type: 'probe', unitId, anomalyId })),
      ...shipsFor('gravimeter', a.pos, units, sel).ids.map((unitId): Command => ({ type: 'weigh', unitId, anomalyId })),
      ...(pair.length === 2 ? [{ type: 'projectionScan', unitIds: [pair[0], pair[1]], anomalyId } as Command] : []),
      ...shipsFor('anchor', a.pos, charged, sel).ids.map((unitId): Command => ({ type: 'stabilize', unitId, anomalyId })),
    ];
    return { cmds, tip: cmds.length ? `${what}\n${ids(cmds)} · nearest idle of each kind` : `${what}\nNo idle ships: select some to send them anyway` };
  }

  private anomalyAction(anomalyId: string, action: string): void {
    const { controls, issue } = this.deps;
    const send = (cmds: Command[]) => cmds.forEach((c) => void issue(c));
    if ((DISPATCH as readonly string[]).includes(action)) return send(this.dispatchPlan(anomalyId, action as Dispatch).cmds);
    switch (action) {
      case 'plate':
        return this.openPlate(anomalyId);
      case 'focus':
        return controls.focusAnomaly(anomalyId, 'Focus button');
      case 'link':
        return this.openLinkChooser(anomalyId);
      case 'unlink':
        return void issue({ type: 'unlink', anomalyId });
    }
  }

  private renderFeed(): void {
    const { store } = this.deps;
    this.lastEventCount = store.events.length;
    const body = this.feed.body;
    // Follow the newest event unless the player has scrolled back to read.
    const following = body.scrollTop + body.clientHeight >= body.scrollHeight - 8;
    body.innerHTML = '';
    for (const ev of store.events.slice(-80)) {
      const row = h('div', 'feed-row ' + ev.type);
      row.append(h('span', 'feed-t', `${(ev.tick / TICK_HZ).toFixed(0)}s`), h('span', 'feed-text', ev.text));
      body.append(row);
    }
    if (following) body.scrollTop = body.scrollHeight;
  }

  /** A tooltip for the ship or anomaly under the pointer, written only from what the HUD shows. */
  sceneTip(x: number, y: number): SceneTip | null {
    const { controls, store } = this.deps;
    const hit = controls.hover(x, y);
    const f = store.latest;
    if (!hit || !f) return null;
    if (hit.type === 'unit') {
      const u = f.units.find((v) => v.id === hit.id);
      if (!u) return null;
      const groups = controls.groups.groupsOf(u.id);
      const lines = [`${u.name} · ${KINDS[u.kind].role}`, unitStatus(u, f.anomalies, f.units)];
      if (u.charge !== undefined) lines.push(`charge ${pct(u.charge)}`);
      if (u.strain >= 0.05) lines.push(`engines ${pct(u.strain)}${u.strain >= 0.99 ? ' (full thrust)' : ''}`);
      if (groups.length) lines.push(`group ${groups.join(', ')}`);
      lines.push(keymap.fill('{Mouse:focusClick}: follow it'));
      return { id: u.id, text: lines.join('\n') };
    }
    const a = f.anomalies.find((v) => v.id === hit.id);
    if (!a) return null;
    const d = a.discoveryId ? store.discoveries.get(a.discoveryId) : undefined;
    const lines = [a.designation, !d ? 'unclassified' : d.tier === 'confirmed' ? d.title : `provisionally ${d.plainName}`];
    if (a.pair) lines.push(a.pair.phase === 'live' ? 'scouts holding a view' : a.pair.phase === 'calibrating' ? 'scouts calibrating' : 'scouts en route');
    if (a.clock) lines.push(clockWords(a.clock, a.fading));
    lines.push(keymap.fill(controls.selection.size > 0 ? '{Mouse:order}: send the selected ships' : '{Mouse:select}: show it in the selection panel'));
    return { id: a.id, text: lines.join('\n') };
  }

  /**
   * Where a ship's charge refills from (build order step 11a): with an economy, the home's store (a
   * docked ship's from the form its charge takes, the home's own while not riding), or out in the field
   * what it carries (build order step 11b), saying when that is empty; without, `otherwise`.
   */
  private refillWords(id: string, otherwise: string): string {
    const s = this.deps.store.latest;
    const u = s?.units.find((x) => x.id === id);
    const k = u ? KINDS[u.kind] : undefined;
    if (!s?.economy || !u || !k?.charge) return otherwise;
    const form = k.charge.form;
    if (k.home) return (u.stores?.[form] ?? 0) > 0 ? `refills from its store’s ${form} while not riding` : `its store’s ${form} is empty: it can’t refill`;
    const home = s.units.find((x) => x.id === u.dockedIn);
    // Out in the field (build order step 11b): a ship that carries a store refills from it; the others are topped up by a Tender.
    if (!home && k.carry) return (u.stores?.[form] ?? 0) > 0 ? `refills from the ${form} it carries, while nothing draws` : `refills docked in the ${KIND_NAME.mothership}, or from ${form} it carries (none now)`;
    if (!home) return `refills docked in the ${KIND_NAME.mothership}, or topped up by ${aOrAn(KIND_NAME.tender)}`;
    return (home.stores?.[form] ?? 0) > 0 ? `refilling, docked in ${home.name}, from its ${form}` : `docked, but ${home.name}'s ${form} is empty: it can't refill`;
  }

  /** What a kind's bar tooltip works from (its file in src/client/kinds/), for this ship. */
  /** A ship's status line, as the roster says it: in the gap, where it is heading; else what it does, and its clock. */
  private statusOf(u: UnitView): string {
    const s = this.deps.store;
    const trip = u.dockedIn ? null : tripWords(u, s.galaxies, s.sectorId);
    return trip ?? withClock(unitStatus(u, s.latest?.anomalies ?? [], s.latest?.units ?? []), u, s.layout?.lightSpeed);
  }

  private barContext(id: string): BarContext {
    const { store } = this.deps;
    return {
      latest: () => store.latest?.units.find((x) => x.id === id),
      refillWords: (otherwise) => this.refillWords(id, otherwise),
    };
  }

  toast(message: string, kind: 'error' | 'info' | 'discovery' = 'info'): void {
    const t = h('div', 'toast ' + kind, message);
    this.toasts.append(t);
    setTimeout(() => t.classList.add('gone'), 3800);
    setTimeout(() => t.remove(), 4400);
  }

  // ---------------------------------------------------------------- windows

  /** Fill a window and bring it up; `dispose` runs when the window closes or is refilled. */
  private openWindow(id: string, content: HTMLElement, dispose?: () => void): void {
    const w = this.panels.get(id)!;
    w.setContent(content, dispose);
    w.open();
  }

  /** Refill an open window in place, keeping where the player had scrolled to. */
  private redrawWindow(id: string, content: HTMLElement, dispose?: () => void): void {
    const w = this.panels.get(id)!;
    const scroll = w.body.scrollTop;
    w.setContent(content, dispose);
    w.body.scrollTop = scroll;
  }

  private closeWindow(id: string): void {
    this.panels.get(id)?.close();
  }

  /**
   * The game is open in another tab of this browser already (the step 10 playtest): watch it here, or
   * play a world of its own here that isn't autosaved, so neither tab overwrites the other's autosave.
   */
  openElsewhere(watch: () => void): void {
    const box = h('div', 'elsewhere');
    box.append(
      h('p', '', 'This game is open in another tab of this browser already. Two tabs would each run a world of their own, and each would overwrite the other’s autosave.'),
      h('p', 'muted', 'Watch it here, live and read-only (its camera, or one of your own), or play a separate world here, which isn’t autosaved.'),
    );
    const row = h('div', 'row');
    const watchBtn = button('action', 'Watch it here', 'Show the other tab’s game here, live and read-only');
    watchBtn.onclick = watch;
    const here = button('action', 'Play a separate world here', 'A new world of its own in this tab, not autosaved, so the other tab’s autosave stays as it is');
    here.onclick = () => {
      this.noAutosave = true;
      this.closeWindow('elsewhere');
      this.toast('A separate world here, not autosaved while the game is open in another tab.');
    };
    row.append(watchBtn, here);
    box.append(row);
    this.openWindow('elsewhere', box);
  }

  /** Esc: close the Panels menu, else the window in front. True if something closed. */
  closeModal(): boolean {
    if (this.menu) {
      this.closeMenu();
      return true;
    }
    // Then the window in front, then the command card's amount or submenu (Back).
    return this.panels.closeTopWindow() || this.commandCard.back();
  }

  /** The Panels menu under its top-bar button: show or hide panels, lock, reset. */
  private toggleMenu(anchor: HTMLElement): void {
    if (this.menu) return this.closeMenu();
    const menu = this.panels.buildMenu(() => this.closeMenu());
    menu.classList.add('popover');
    anchor.append(menu);
    this.menu = menu;
    const outside = (e: PointerEvent) => {
      if (!anchor.contains(e.target as Node)) this.closeMenu();
    };
    setTimeout(() => document.addEventListener('pointerdown', outside, true));
    this.closeMenuListener = () => document.removeEventListener('pointerdown', outside, true);
  }

  private closeMenuListener: (() => void) | null = null;

  private closeMenu(): void {
    this.menu?.remove();
    this.menu = null;
    this.closeMenuListener?.();
    this.closeMenuListener = null;
  }

  /**
   * The force lab's Show hidden truth (dev only): a lookup gives each sighting's truth for its panel
   * and its plate, marked as lab truth; null takes it away.
   */
  setLabTruth(lookup: ((anomalyId: string) => LabTruth | 'pending' | null) | null): void {
    this.labTruth = lookup;
    if (this.openPlateId) this.openPlate(this.openPlateId);
  }

  plateSvg(anomalyId: string): string | null {
    const { store } = this.deps;
    const a = store.latest?.anomalies.find((x) => x.id === anomalyId);
    if (!a) return null;
    const t = this.labTruth?.(anomalyId);
    if (t && t !== 'pending')
      return buildPlateSvg({
        designation: a.designation,
        sectorName: store.sectorName,
        rulesVersion: store.rulesVersion,
        anomaly: { ...a, evidence: t.evidence },
        observations: t.observations,
        discovery: t.discovery ?? undefined,
        stamp: 'LAB · HIDDEN TRUTH — NOT A DISCOVERY',
      });
    return buildPlateSvg({
      designation: a.designation,
      sectorName: store.sectorName,
      rulesVersion: store.rulesVersion,
      anomaly: a,
      observations: store.observationsFor(anomalyId),
      discovery: a.discoveryId ? store.discoveries.get(a.discoveryId) : undefined,
    });
  }

  openPlate(anomalyId: string): void {
    const svg = this.plateSvg(anomalyId);
    if (!svg) return;
    const wrap = h('div', 'plate-view');
    const bar = h('div', 'plate-bar');
    const a = this.deps.store.latest!.anomalies.find((x) => x.id === anomalyId)!;
    const d = a.discoveryId ? this.deps.store.discoveries.get(a.discoveryId) : undefined;
    const slug = (d?.name ?? a.designation).replace(/[^\w-]+/g, '-').toLowerCase();
    const mk = (label: string, tipText: string, fn: () => void) => {
      const b = button('action', label, tipText);
      b.onclick = fn;
      bar.append(b);
    };
    mk('Download SVG', 'Save this plate as an SVG image', () => download(`geometrica-${slug}.svg`, new Blob([this.plateSvg(anomalyId)!], { type: 'image/svg+xml' })));
    mk('Download PNG', 'Save this plate as a PNG image', () => this.downloadPng(anomalyId, slug));
    if (d) mk('Export discovery', 'Save the discovery and the observations behind it as JSON', () => download(`discovery-${slug}.json`, new Blob([JSON.stringify(this.discoveryExport(anomalyId), null, 2)], { type: 'application/json' })));
    const holder = h('div', 'plate-svg');
    holder.innerHTML = svg;
    wrap.append(bar, holder);
    const plates = this.panels.get('plate')!;
    const fill = plates.isOpen && this.openPlateId === anomalyId ? this.redrawWindow.bind(this) : this.openWindow.bind(this);
    fill('plate', wrap, () => (this.openPlateId = null));
    const truth = this.labTruth?.(anomalyId);
    plates.setTitle(truth && truth !== 'pending' ? `Plate · ${a.designation} · lab truth` : `Plate · ${d?.name ?? a.designation}`);
    this.openPlateId = anomalyId;
    this.plateKey = this.plateStateKey(anomalyId);
  }

  private plateStateKey(anomalyId: string): string {
    const { store } = this.deps;
    const truth = this.labTruth ? (this.labTruth(anomalyId) === 'pending' ? 'pending' : 'truth') : '';
    return store.observationsFor(anomalyId).map((o) => o.id).join(',') + '|' + (store.discoveryFor(anomalyId)?.id ?? '') + '|' + truth;
  }

  private refreshPlate(): void {
    const id = this.openPlateId!;
    const key = this.plateStateKey(id);
    if (key !== this.plateKey) this.openPlate(id);
  }

  /** The discovery as data: what a future branch proposal will carry. */
  private discoveryExport(anomalyId: string): unknown {
    const { store } = this.deps;
    const d = store.discoveryFor(anomalyId)!;
    const ids = new Set(Object.values(d.evidence));
    return {
      format: 'geometrica-discovery',
      sectorId: store.sectorId,
      discovery: d,
      observations: store.observationsFor(anomalyId).filter((o) => ids.has(o.id)),
    };
  }

  private downloadPng(anomalyId: string, slug: string): void {
    const svg = this.plateSvg(anomalyId)!;
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 2000;
      c.height = 2600;
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => b && download(`geometrica-${slug}.png`, b), 'image/png');
    };
    img.src = url;
  }

  /** The logbook: entries found so far (completed of seen) and the field guide. */
  openLogbook(tab: LogbookTab = this.logbookTab): void {
    this.logbookTab = tab;
    this.openWindow('logbook', buildLogbook(this.logbookDeps(), tab, (t) => this.openLogbook(t)));
  }

  /** The logbook key: open the logbook, or close it if it is already up. */
  toggleLogbook(): void {
    const w = this.panels.get('logbook')!;
    if (w.isOpen) w.close();
    else this.openLogbook();
  }

  /** Choose an entry to file a sighting under; the logbook, if open, stays open behind it. */
  openLinkChooser(anomalyId: string): void {
    this.linkFor = anomalyId;
    this.openWindow('link', buildLinkChooser(this.logbookDeps(), anomalyId, () => this.closeWindow('link')), () => (this.linkFor = null));
  }

  private logbookDeps(): LogbookDeps {
    const { store, issue, controls } = this.deps;
    return {
      store,
      issue,
      openPlate: (id) => this.openPlate(id),
      goTo: (id) => {
        controls.selectAnomaly(id);
        controls.focusAnomaly(id, 'logbook');
      },
      goToPoint: (pos, radius, galaxy) => {
        if (galaxy && !store.inView(galaxy)) controls.showGalaxy(store.frameOf(galaxy), 'none', 'logbook');
        controls.focusPoint(pos, radius, 'logbook');
      },
      openLinkChooser: (id) => this.openLinkChooser(id),
      refresh: () => {
        if (this.panels.get('logbook')!.isOpen)
          this.redrawWindow('logbook', buildLogbook(this.logbookDeps(), this.logbookTab, (t) => this.openLogbook(t)));
        const id = this.linkFor;
        if (id && this.panels.get('link')!.isOpen)
          this.redrawWindow('link', buildLinkChooser(this.logbookDeps(), id, () => this.closeWindow('link')), () => (this.linkFor = null));
      },
    };
  }

  /** The World window. `ask`: ask the server which saves it keeps (the window redraws when it answers). */
  openWorld(ask = true): void {
    const { send, store } = this.deps;
    if (this.deps.watch) {
      const box = h('div', 'list');
      box.append(h('h2', '', 'World'), h('p', 'muted', 'Watching: saving, loading and new games belong to the tab being watched.'));
      this.openWindow('world', box);
      return;
    }
    if (ask) send({ kind: 'listSlots' });
    const box = h('div', 'list');
    box.append(h('h2', '', 'World'));
    const saved = store.slots.browser;
    const auto = store.slots.auto;
    const when = (s: { tick: number; savedAt?: string }) => `tick ${s.tick}${s.savedAt ? ' · ' + new Date(s.savedAt).toLocaleString() : ''}`;
    const customSeed = store.welcomed?.customSeed;
    box.append(
      h('p', 'muted', customSeed !== undefined ? `Custom seed: ${customSeed} (a world you chose)` : 'A fresh seed, kept hidden.'),
      h('p', 'muted', saved ? `Browser save: ${when(saved)}` : 'No browser save yet.'),
      h('p', 'muted', auto ? `Autosave (every minute): ${when(auto)}` : 'No autosave yet.'),
      h('p', 'muted', 'A save is the whole world at a moment, kept in this browser: loading one picks it up at once. A save file is the seed and every order you gave: loading one replays them exactly, which takes longer the longer the game. The file holds this world\u2019s seed, so whoever opens it can work out what is hidden.'),
    );
    const row = h('div', 'buttons');
    const mk = (label: string, tipText: string, fn: () => void, primary = false) => {
      const b = button(primary ? 'action primary' : 'action', label, tipText);
      b.onclick = fn;
      row.append(b);
    };
    mk('Save to browser', 'Save this world in this browser', () => send({ kind: 'saveSlot', slot: 'browser' }), true);
    mk('Load browser save', 'Replace this world with the one saved in this browser', () => {
      if (!saved) return this.toast('No browser save found.', 'error');
      send({ kind: 'loadSlot', slot: 'browser' });
      this.closeWindow('world');
    });
    if (auto) {
      mk('Load autosave', 'Replace this world with the autosave, taken every minute', () => {
        send({ kind: 'loadSlot', slot: 'auto' });
        this.closeWindow('world');
      });
    }
    // Saves from before snapshots, while this browser still has them: replayed from their orders.
    for (const [key, label] of [[SAVE_KEY, 'old browser save'], [AUTOSAVE_KEY, 'old autosave']] as const) {
      const old = readSave(key);
      if (!old) continue;
      mk(`Load ${label}`, `A save from before saves were snapshots (${when(old)}): its orders are replayed, which takes longer the longer the game`, () => {
        send({ kind: 'load', save: old });
        this.closeWindow('world');
      });
    }
    mk('Download save file', 'Save this world to a file. It holds the world\u2019s seed, so whoever opens it can work out what is hidden', () => {
      this.pendingSave = 'download';
      send({ kind: 'requestSave' });
    });
    const file = h('input');
    file.type = 'file';
    file.accept = 'application/json,.json';
    file.style.display = 'none';
    file.onchange = async () => {
      const f = file.files?.[0];
      if (!f) return;
      try {
        send({ kind: 'load', save: JSON.parse(await f.text()) as SaveFile });
        this.closeWindow('world');
      } catch {
        this.toast('That file is not a readable save.', 'error');
      }
    };
    mk('Load save file', 'Load a world from a save file', () => file.click());
    // A seed for the new world (step 11): blank, a fresh one, kept hidden; typed, that world, shown.
    const seedField = h('input', 'seed-field');
    seedField.type = 'text';
    seedField.placeholder = 'Seed (optional)';
    seedField.maxLength = MAX_SEED_LENGTH;
    seedField.spellcheck = false;
    tip(seedField, 'A seed for the new game. Left blank, a fresh seed, kept hidden. Typed, that seed\u2019s world, the same every time, shown as a custom seed');
    // In-app confirmation: native confirm() dialogs are suppressed in some embedded browsers.
    let armed = false;
    mk('New game', 'Start a fresh world, or the world of the seed typed beside it · click twice to confirm', () => {
      const b = [...row.querySelectorAll('button')].find((x) => x.dataset.role === 'new')!;
      if (!armed) {
        armed = true;
        b.textContent = 'Click again — unsaved progress is lost';
        b.classList.add('danger');
        setTimeout(() => {
          armed = false;
          b.textContent = 'New game';
          b.classList.remove('danger');
        }, 4000);
        return;
      }
      const seed = seedField.value.trim();
      send({ kind: 'newGame', ...(seed ? { seed } : {}) });
      this.closeWindow('world');
    });
    (row.lastElementChild as HTMLElement).dataset.role = 'new';
    row.append(seedField);
    box.append(row, file);
    this.openWindow('world', box);
  }

  private onSave(save: SaveFile): void {
    const mode = this.pendingSave;
    this.pendingSave = null;
    if (mode === 'download') download(`geometrica-save-t${save.tick}.json`, new Blob([JSON.stringify({ ...save, savedAt: new Date().toISOString() }, null, 2)], { type: 'application/json' }));
  }

  /** A snapshot save made, or not: the player's own says so; the autosave only if it fails (once). */
  private onSlotSaved(e: { slot: 'browser' | 'auto'; ok: boolean; tick?: number; skipped?: boolean; error?: string }): void {
    if (e.slot === 'browser') this.toast(e.ok ? `Saved at tick ${e.tick}.` : `Not saved: ${e.error ?? 'the browser’s storage is unavailable'}.`, e.ok ? 'info' : 'error');
    else if (!e.ok && !this.autosaveFailed) this.toast(`The autosave failed: ${e.error ?? 'the browser’s storage is unavailable'}.`, 'error');
    if (e.slot === 'auto') this.autosaveFailed = !e.ok;
    if (this.panels.get('world')!.isOpen) this.openWorld(false);
  }

  /** Settings: key bindings, then everything in the settings registry, a tab per section. */
  openSettings(tab = this.settingsTab): void {
    this.settingsTab = tab;
    const s = buildSettings(tab, (t) => this.openSettings(t), this.panels);
    this.openWindow('settings', s.el, s.dispose);
  }

  /** The upgrades window (step 12, Part 5): every upgrade by kind; it opens from a Research Station's card. */
  openUpgrades(): void {
    const view = buildUpgrades({ store: this.deps.store, issue: (c) => this.deps.issue(c), toast: (m, k) => this.toast(m, k) });
    this.upgradesView = view;
    this.openWindow('upgrades', view.el, () => (this.upgradesView = null));
  }

  /** Tab with several things selected: the selection panel's focus moves to the next (a ship's card and orders, or the sighting). */
  cycleFocus(): boolean {
    return this.selection.cycleFocus();
  }

  openHelp(): void {
    const k = (a: Parameters<typeof keymap.label>[0]) => keymap.label(a);
    const m = (r: ModifierRole) => modifierLabel(keymap.modifier(r));
    const f = (text: string) => keymap.fill(text);
    const box = h('div', 'list help');
    box.innerHTML = `
      <h2>How to play</h2>
      <p class="muted">Fly instrument ships to distortions, gather three kinds of evidence, and let the rules classify what you found. Each classification draws a plate from your measurements.</p>
      <table>
        <tr><td>${f('{Mouse:select} · {mouse:boxSelect}')}</td><td>${f('select ships ({pmod:selectAdd} adds) · select an anomaly')}</td></tr>
        <tr><td>${f('{Mouse:focusClick}')}</td><td>bring the camera to a ship or an anomaly</td></tr>
        <tr><td>${f('{Mouse:orbit}')} · ${k('turnLeft')} / ${k('turnRight')}</td><td>turn the camera</td></tr>
        <tr><td>Wheel · ${k('zoomIn')} / ${k('zoomOut')}</td><td>zoom from one hull out to the sector map</td></tr>
        <tr><td>${f('{Mouse:pan}')} · ${k('panForward')} ${k('panLeft')} ${k('panBack')} ${k('panRight')}</td><td>pan</td></tr>
        <tr><td>${k('rise')} / ${k('sink')}</td><td>camera up / down</td></tr>
        <tr><td>${k('moveMode')}</td><td>${f(`3D move: aim on the disc, hold {pmod:movePreview} and move the mouse for height (or turn the wheel: the spot rises or falls in place), ${k('matchHeight')} matches the selected anomaly, {mouse:select} to commit, {mouse:order} cancels`)}</td></tr>
        <tr><td>${f('{Mouse:order}')}</td><td>quick move at the fleet's height · on an anomaly: deploy instruments · on a ship: follow it (${aOrAn(KIND_NAME.tender)} on Narrow beams to it instead)</td></tr>
        <tr><td>${f('Hold {pmod:queue} with an order')}</td><td>${f(`queue it: it waits its turn after what each selected ship is doing, and starts once that ends, checked again then (impossible by then, it is skipped, and says so). An order given without it replaces what they do and clears their queues, as ${k('stop')} does. Hold {pmod:queue} and {pmod:movePreview} together for a queued move with height. The card says what comes next, and with order lines on the map draws each leg.${IN_FIREFOX ? ' In Firefox, Shift with the right button opens the browser\u2019s own menu, which no page can stop: bind Queue to another key in Settings \u203A Keys, or set dom.event.contextmenu.shift_suppresses_event the other way in about:config.' : ''}`)}</td></tr>
        <tr><td>${f('Hold {pmod:movePreview} · {button:heightMove}')}</td><td>${f('move with height: hold {pmod:movePreview} and aim across · drag with the {button:heightMove} for height, release to aim again · or turn the wheel: the spot rises or falls in place until you move the mouse on · click the {button:heightMove} to send, over an anomaly too · let go of {pmod:movePreview} to cancel')}</td></tr>
        <tr><td>${k('group1')}–${k('group9')}</td><td>recall a control group · press twice to bring the camera to it</td></tr>
        <tr><td>${m('groupSet')} / ${m('groupAdd')} / ${m('groupRemove')} + number</td><td>set a group from the selection · add the selection · remove the selection (up to ${MAX_GROUP_SIZE} ships each) · click a group badge on a fleet card to take that ship out</td></tr>
        <tr><td>${k('cycleShips')}</td><td>select the next ship; the camera stays (double-click its line in Fleet to follow it). With several ships selected, or ships and a sighting, it keeps them and moves the selection panel's focus to the next: a ship's card and its orders on the command card, then the sighting</td></tr>
        <tr><td>${k('focus')} · ${k('stop')} · ${k('clear')}</td><td>focus selection · hold position · clear</td></tr>
        <tr><td>${k('topDown')} · ${k('sideOn')}</td><td>view from above · from the side · press again to go back</td></tr>
        <tr><td>${k('nextGalaxy')} · the galaxy tabs (top)</td><td>put another galaxy in view, or your ships in the gap between them. Each galaxy is its own space: what you select and order is in the galaxy in view (a ship elsewhere: click its card). Another galaxy shows in the sky as a smudge. To ride across, press Ride, put the other galaxy in view and click where to go there</td></tr>
        <tr><td>Path ahead (dashed line)</td><td>where the selected sighting will coast over the next ${durationWords(PATH_AHEAD.seconds)}, or where a riding pair is going, from what you know: the sightings you have weighed, your ships, and the rim where it was sounded. The selection panel says what it leaves out (sightings not weighed, a rim not sounded); anything not found isn't in it. Off in Settings</td></tr>
        <tr><td>Ring round a sighting</td><td>the time it has left: it empties as the sighting's clock runs; green while ships work on it, gold while the ${KIND_NAME.anchor} holds it, amber when fading. When it runs out the sighting fades, and the logbook keeps what you learned</td></tr>
        <tr><td>Thrust in use (a selected ship's bar)</td><td>how hard its engines work, against gravity and to steer. Everything with mass pulls, sightings most; a pull stronger than a ship's engines carries it off its station, and its readings say so</td></tr>
        <tr><td>${KIND_NAME.mothership} · Dock (${k('dock')})</td><td>the selected ships fly to it and dock; docked, a ship does nothing and rides as part of its weight. With docked ships selected (on their cards), the same key undocks them; Undock all on its card brings every one out beside it</td></tr>
        <tr><td>${KIND_NAME.mothership} · Ride (${k('ride')})</td><td>with a sighting selected that you have weighed below zero, click where to go: it parks beyond it, and the two speed up together that way (a weight below zero falls toward one above zero, which it pushes away). It flips by itself, the pair slows, and it lets go at the point. Its engines hold the gap, spending charge; the riding ${KIND_NAME.mothership} and every ship docked in it keep its partner's clock slow</td></tr>
        <tr><td>${KIND_NAME.mothership} · Stop (${k('stopRide')})</td><td>stop a ride early: it flips at once, and the pair slows to rest wherever that takes it</td></tr>
        <tr><td>${KIND_NAME.anchor} · Time · Place</td><td>Time: the sighting's clock slows a lot. Place: a gravity tractor; the ${KIND_NAME.anchor} hovers where its own mass pulls the sighting to rest, then circles it far out. Both off: it follows, free. Its charge drains with what it holds and refills otherwise</td></tr>
        <tr><td>${KIND_NAME.anchor} · Tow (${k('tow')})</td><td>click where to take the sighting it is with: it pulls it there by gravity, at up to ${TOW.speed} units a second, and holds it there. Select a structure in place with the ${KIND_NAME.anchor}, and it tows that instead, to bring one back that has drifted. Select a sighting you have weighed first, and it puts it in orbit round that one, as far out as you click, then lets go. A heavy sighting costs far more charge to tow</td></tr>
        <tr><td>${KIND_NAME.tender} · Wide · Narrow</td><td>beams power so ships' drives push harder: wide to every ship within ${TENDER.wideRange} of it, narrow to one ship up to ${TENDER.narrowRange} away, keeping with it (select it first, or press Narrow and right-click it). Its charge drains as ships draw on it</td></tr>
        <tr><td>${KIND_NAME.tender} · Transfer (${k('transfer')})</td><td>flies alongside another ship and moves energy: it takes ${aOrAn(KIND_NAME.miner)}'s store, unloads into the ${KIND_NAME.mothership}, or tops up ${aOrAn(KIND_NAME.anchor)}'s or ${aOrAn(KIND_NAME.tender)}'s charge from the ${KINDS.tender.charge!.form} it carries. Select that ship as well first, or press Transfer and right-click it</td></tr>
        <tr><td>${KIND_NAME.gravimeter} · Weigh</td><td>falls a little beside a sighting, then times one orbit to weigh it, as a moon weighs a planet. Other masses nearby spoil it. Not needed to classify</td></tr>
        <tr><td>${KIND_NAME.gravimeter} · Rim (${k('soundRim')})</td><td>click the way out to sound: it flies out until it feels the galaxy's rim, then throws itself outward and measures how far it climbs. The logbook's Unseen tab and a ring on the map show where the rim begins that way and how deep it is; a shallow reading is a thin place</td></tr>
        <tr><td>${KIND_NAME.gravimeter} · Sense (${k('sense')})</td><td>drifts ${GRAVIMETER.sense.seconds} s with its engines off where it is, and takes away what the known masses give there: an amber arrow shows a pull nothing known accounts for (whatever gives it lies along its line, ahead if it pulls, behind if it pushes); a pale ring, none. Weigh the sightings nearby first</td></tr>
        <tr><td>${k('pause')} · ${k('slower')} · ${k('faster')}</td><td>pause · slower · faster</td></tr>
        <tr><td>${k('logbook')}</td><td>logbook: what you've found (completed of seen), links between sightings, and the field guide</td></tr>
        <tr><td>Watching (<code>?watch</code>)</td><td>another tab of this browser at the same address with <code>?watch</code> shows this game live, read-only: following this camera and selection, or (click its badge) a camera of its own</td></tr>
        <tr><td>Minimap (bottom left)</td><td>${f('the galaxy in view from above, turning with the camera: your ships, the sightings they know of (tinted by their clocks), bearings, rim soundings, what the camera sees, and an arrow toward the other galaxy · {mouse:select} or drag on it: look there · {mouse:order}: send the selected ships there, at their height')}</td></tr>
        <tr><td>Selection panel · command card</td><td>what is selected (one ship, several, or a sighting), and its orders, each button with its key; the groups bar above holds a button per control group, and Idle: the next ship with nothing to do</td></tr>
        <tr><td>Lens (left)</td><td>your companion: it speaks only of what your ships have measured · click to skip ahead · scroll back for earlier lines · resize it to see more</td></tr>
        <tr><td>Title bars</td><td>drag a panel or window to move it · drag an edge to resize · double-click to fold · the Panels menu shows, hides and resets them</td></tr>
        <tr><td>${k('markCamera')}</td><td>mark a camera glitch the moment it happens (saved for debugging)</td></tr>
      </table>
      <p><button class="help-keys" data-tip="Open Settings on the key bindings">Settings and keys (${k('settings')})</button></p>
      <h3>Instruments</h3>
      <p><b>${KIND_NAME.witness_frame}</b> — Spatial Analyzer: how many independent directions the object spans. Also senses faint distortions as a bearing.<br>
      <b>${KIND_NAME.parallax_scout}s</b> — work as a pair: capture a 3D shadow of the object; its shape depends on the view. Survey: they find a clear view by themselves and capture it (up to ${SURVEY.quick.views} views; a deep survey tries up to ${SURVEY.deep.views} and watches a moving path ${WATCH_SECONDS} s first).<br>
      <b>${KIND_NAME.flow_probe}</b> — dynamics: do nearby states diverge (Lyapunov exponent), and does the object keep its shape?</p>
      <h3>For AI players</h3>
      <p class="muted">The same game is exposed to agents as <code>window.geometrica</code>: <code>help()</code>, <code>getView()</code>, <code>order(cmd)</code>, <code>wait(ticks)</code>, <code>setSpeed(x)</code>, <code>observations()</code>, <code>discoveries()</code>, <code>plate(id)</code>. Agents see exactly what the HUD shows — nothing more.</p>`;
    (box.querySelector('.help-keys') as HTMLButtonElement).onclick = () => this.openSettings('Controls');
    this.openWindow('help', box);
  }
}
