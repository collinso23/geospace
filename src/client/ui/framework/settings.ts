import { PATH_AHEAD } from '../../../sim/pathAhead';
import { aOrAn, durationWords } from '../../../shared/words';
import { KIND_NAME } from '../../../sim/kinds';
/**
 * Presentation settings: everything that only changes how the game looks or feels to this
 * player. Each is declared once below; the Settings window draws itself from these
 * declarations, so a new setting is one entry here. Saved in this browser — never part of
 * the world, its saves or its replays.
 */

export type SettingValue = number | boolean | string;

export interface SettingDef {
  id: string;
  /** The Settings tab it appears on. */
  section: string;
  label: string;
  kind: 'range' | 'toggle' | 'choice';
  default: SettingValue;
  min?: number;
  max?: number;
  step?: number;
  /** How a range value reads: '%' shows 1 as 100%, '×' as a multiplier; otherwise a unit after the number. */
  unit?: string;
  options?: { value: string; label: string }[];
  help?: string;
}

/** What a view choice draws (build order step 11g): nothing, what is selected, or everything. */
export type ViewChoice = 'off' | 'selected' | 'all';
const VIEW_CHOICES: { value: ViewChoice; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'selected', label: 'The selected' },
  { value: 'all', label: 'Everything' },
];
/** The choice after this one, in turn: off, the selected, everything, off. */
export const nextViewChoice = (c: ViewChoice): ViewChoice => (c === 'off' ? 'selected' : c === 'selected' ? 'all' : 'off');

/** Height stalks are crossed every this many units, so height can be counted (render/overlays.ts draws them). */
export const HEIGHT_TICK = 50;

export const SETTINGS: readonly SettingDef[] = [
  { id: 'ui.scale', section: 'Interface', label: 'Interface scale', kind: 'range', default: 1, min: 0.7, max: 1.5, step: 0.05, unit: '%' },
  { id: 'ui.lockLayout', section: 'Interface', label: 'Lock panel layout', kind: 'toggle', default: false, help: 'Panels stop moving and resizing until you unlock them.' },
  { id: 'ui.tooltips', section: 'Interface', label: 'Tooltips', kind: 'toggle', default: true, help: 'Hover over a control, a ship or an anomaly to read what it is.' },
  { id: 'ui.tooltipDelay', section: 'Interface', label: 'Tooltips appear after', kind: 'range', default: 350, min: 0, max: 1500, step: 50, unit: 'ms' },
  // The View tab (build order step 11g): every visual aid, each switchable; what a ship senses works whether it is drawn or not.
  { id: 'view.coverage', section: 'View', label: 'Coverage: what each ship and structure senses', kind: 'choice', default: 'selected', options: VIEW_CHOICES, help: `Its resolving reach, a faint violet sphere (a sighting is resolved once any part of it comes inside), and for the ${KIND_NAME.witness_frame} and the ${KIND_NAME.listening_buoy}s, the wards, its hearing reach, a fainter amber sphere (bearings only). A key can switch it (unbound at first: bind it below).` },
  { id: 'view.pathAhead', section: 'View', label: 'Path ahead of what drifts', kind: 'choice', default: 'selected', options: VIEW_CHOICES, help: `A dashed line where a sighting, a structure in place or a riding pair goes over the next ${durationWords(PATH_AHEAD.seconds)}, from what you know: the sightings you have weighed, your ships, and the rim where it was sounded. A key can switch it (unbound at first: bind it below).` },
  { id: 'view.spaceGrid', section: 'View', label: '3D grid', kind: 'toggle', default: true, help: 'Faint lines through space in front of the camera, for judging depth and diagonal moves.' },
  { id: 'view.mapGrid', section: 'View', label: 'Floor grid and height stalks, zoomed out', kind: 'toggle', default: true, help: `The grid on the plane, and a line from each ship and sighting down to it with a cross every ${HEIGHT_TICK} units of height.` },
  { id: 'view.orderLines', section: 'View', label: 'Lines from the selected ships to their orders', kind: 'toggle', default: true, help: 'Each ship’s card says where it is going either way.' },
  { id: 'view.tethers', section: 'View', label: `Lines to the sighting each ship works on, and ${aOrAn(KIND_NAME.tender)}’s beams`, kind: 'toggle', default: true, help: `The Fleet panel says what each ship is doing, and ${aOrAn(KIND_NAME.tender)}’s card whom it powers, either way.` },
  { id: 'view.slotLines', section: 'View', label: 'Lines to each ship’s place while aiming a group move', kind: 'toggle', default: true, help: 'For groups of up to 12 ships. The markers at each place show either way.' },
  { id: 'view.trails', section: 'View', label: 'Ship trails', kind: 'toggle', default: true, help: 'A fading line behind each ship that is moving.' },
  { id: 'view.bearings', section: 'View', label: 'Bearing lines to what is heard', kind: 'toggle', default: true, help: 'Dashed rays from a listening ship toward a sighting it hears but can’t resolve. The chronicle says when one is first heard either way.' },
  { id: 'view.soundings', section: 'View', label: `The ${KIND_NAME.gravimeter}’s soundings and rim marks`, kind: 'toggle', default: true, help: 'Its arrows, rings and fixes where each sounding was, and where the rim begins each way it was sounded. The logbook’s Unseen tab lists them either way.' },
  { id: 'view.clockRings', section: 'View', label: 'A sighting’s clock ring', kind: 'toggle', default: true, help: 'How much of its life is left, round it. The selection panel’s clock bar shows it either way.' },
  { id: 'view.labels', section: 'View', label: 'Names of ships and sightings', kind: 'toggle', default: true, help: 'Over the view: sightings always, ships when zoomed out or selected. The other galaxies’ names in the sky stay.' },
  { id: 'view.edgeBrightness', section: 'View', label: 'Map edge brightness (force lab)', kind: 'range', default: 1, min: 0, max: 3, step: 0.1, unit: '×', help: 'How brightly the force lab draws where its rim begins when zoomed out. The game never shows where its rim is. 0 hides it.' },
  { id: 'view.cloudPointSize', section: 'View', label: 'Cloud point size', kind: 'range', default: 1, min: 0.4, max: 3, step: 0.1, unit: '×', help: 'How big each point of a cloud’s shadow is drawn.' },
  { id: 'lens.speed', section: 'Lens', label: 'Typing speed', kind: 'range', default: 28, min: 10, max: 120, step: 2, unit: 'characters a second' },
  { id: 'lens.hold', section: 'Lens', label: 'Each line stays for', kind: 'range', default: 9, min: 3, max: 30, step: 1, unit: 's', help: 'A little shorter while more lines are waiting.' },
  { id: 'lens.history', section: 'Lens', label: 'Lines kept to scroll back through', kind: 'range', default: 80, min: 20, max: 300, step: 10, unit: 'lines' },
  { id: 'camera.orbitSpeed', section: 'Camera', label: 'Mouse turn speed', kind: 'range', default: 1, min: 0.25, max: 3, step: 0.05, unit: '×' },
  { id: 'camera.invertOrbitX', section: 'Camera', label: 'Invert mouse turn, left–right', kind: 'toggle', default: false },
  { id: 'camera.invertOrbitY', section: 'Camera', label: 'Invert mouse turn, up–down', kind: 'toggle', default: false },
  { id: 'camera.zoomSpeed', section: 'Camera', label: 'Zoom speed', kind: 'range', default: 1, min: 0.25, max: 3, step: 0.05, unit: '×' },
  { id: 'camera.invertZoom', section: 'Camera', label: 'Invert zoom', kind: 'toggle', default: false },
  { id: 'camera.panSpeed', section: 'Camera', label: 'Key pan and rise speed', kind: 'range', default: 1, min: 0.25, max: 3, step: 0.05, unit: '×' },
  { id: 'camera.turnSpeed', section: 'Camera', label: 'Key turn speed', kind: 'range', default: 1, min: 0.25, max: 3, step: 0.05, unit: '×' },
  { id: 'mouse.dragPx', section: 'Mouse', label: 'A press becomes a drag after moving', kind: 'range', default: 5, min: 2, max: 24, step: 1, unit: 'px' },
  { id: 'mouse.clickMs', section: 'Mouse', label: 'A right-click order is shorter than', kind: 'range', default: 350, min: 150, max: 900, step: 25, unit: 'ms', help: 'Slower presses count as turning the camera.' },
  { id: 'mouse.doubleMs', section: 'Mouse', label: 'Double-press a group key within', kind: 'range', default: 300, min: 150, max: 700, step: 25, unit: 'ms', help: 'Pressing a group key twice brings the camera to it.' },
];

/** The part of Web Storage the settings need, so tests can pass their own. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** The page's localStorage, or null where it is unavailable (tests, locked-down browsers). */
export function browserStorage(): KeyValueStore | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

const FORMAT = 1;

export class Settings {
  private readonly values = new Map<string, SettingValue>();
  private readonly listeners: ((id: string) => void)[] = [];

  constructor(
    readonly defs: readonly SettingDef[],
    private readonly storage: KeyValueStore | null,
    private readonly key = 'geometrica.settings',
  ) {
    this.load();
  }

  def(id: string): SettingDef {
    const d = this.defs.find((x) => x.id === id);
    if (!d) throw new Error(`no setting ${id}`);
    return d;
  }

  get(id: string): SettingValue {
    return this.values.get(id) ?? this.def(id).default;
  }

  num(id: string): number {
    return Number(this.get(id));
  }

  flag(id: string): boolean {
    return this.get(id) === true;
  }

  /** A view choice's value (build order step 11g). */
  choice(id: string): ViewChoice {
    return this.get(id) as ViewChoice;
  }

  /** Set a value; out-of-range numbers are clamped and wrong types ignored. */
  set(id: string, value: SettingValue): void {
    const v = this.valid(this.def(id), value);
    if (v === undefined || v === this.get(id)) return;
    this.values.set(id, v);
    this.save();
    for (const fn of this.listeners) fn(id);
  }

  /** Back to defaults: one section (a Settings tab), or everything. */
  reset(section?: string): void {
    for (const d of this.defs) {
      if (section && d.section !== section) continue;
      if (this.get(d.id) === d.default) continue;
      this.values.set(d.id, d.default);
      for (const fn of this.listeners) fn(d.id);
    }
    this.save();
  }

  /** The Settings tabs, in declaration order. */
  sections(): string[] {
    return [...new Set(this.defs.map((d) => d.section))];
  }

  /** Call `fn(id)` after every change; returns a function that stops it. */
  onChange(fn: (id: string) => void): () => void {
    this.listeners.push(fn);
    return () => {
      const i = this.listeners.indexOf(fn);
      if (i >= 0) this.listeners.splice(i, 1);
    };
  }

  private valid(d: SettingDef, value: SettingValue): SettingValue | undefined {
    if (d.kind === 'toggle') return typeof value === 'boolean' ? value : undefined;
    if (d.kind === 'choice') return typeof value === 'string' && d.options?.some((o) => o.value === value) ? value : undefined;
    if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
    return Math.min(d.max ?? Infinity, Math.max(d.min ?? -Infinity, value));
  }

  private load(): void {
    let saved: { v?: number; values?: Record<string, SettingValue> } = {};
    try {
      saved = JSON.parse(this.storage?.getItem(this.key) ?? '{}');
    } catch {
      saved = {};
    }
    if (saved.v !== FORMAT) return;
    for (const d of this.defs) {
      const raw = saved.values?.[d.id];
      const v = raw === undefined ? undefined : this.valid(d, raw);
      if (v !== undefined) this.values.set(d.id, v);
    }
  }

  private save(): void {
    try {
      this.storage?.setItem(this.key, JSON.stringify({ v: FORMAT, values: Object.fromEntries(this.values) }));
    } catch {
      /* best-effort: the settings still apply for this session */
    }
  }
}

/** The page's settings. */
export const settings = new Settings(SETTINGS, browserStorage());

/** A range value as the Settings window shows it. */
export function formatSetting(d: SettingDef, v: SettingValue): string {
  if (typeof v !== 'number') return String(v);
  if (d.unit === '%') return `${Math.round(v * 100)}%`;
  if (d.unit === '×') return `${v.toFixed(2)}×`;
  return d.unit ? `${v} ${d.unit}` : String(v);
}
