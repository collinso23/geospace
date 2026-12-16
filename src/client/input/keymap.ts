
import { KIND_NAME } from '../../sim/kinds';/**
 * Every keyboard action, its defaults, and the player's rebinds (saved in the browser), plus
 * the mouse's fixed gestures. Key bindings are physical key codes (KeyboardEvent.code), so the
 * defaults sit in the same place on any layout and Shift can't change which key was released.
 * The mouse's back and forward buttons can be bound like keys ("Mouse3", "Mouse4").
 */

type GroupDigit = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
/** Control-group keys: group1 … group9. */
export type GroupAction = `group${GroupDigit}`;

export type Action =
  | 'panForward' | 'panBack' | 'panLeft' | 'panRight'
  | 'rise' | 'sink' | 'turnLeft' | 'turnRight' | 'zoomIn' | 'zoomOut'
  | 'focus' | 'topDown' | 'sideOn' | 'toggleGrid' | 'cycleCoverage' | 'cyclePathAhead' | 'nextGalaxy'
  | 'moveMode' | 'matchHeight' | 'stop' | 'sense' | 'soundRim' | 'tow' | 'transfer' | 'dock' | 'ride' | 'stopRide' | 'clear'
  | GroupAction | 'cycleShips'
  | 'pause' | 'slower' | 'faster'
  | 'help' | 'settings' | 'logbook' | 'markCamera'
  | 'toggleFleet' | 'toggleSelection' | 'toggleGroups' | 'toggleMinimap' | 'toggleChronicle' | 'toggleLens' | 'toggleHint';

export interface ActionInfo {
  id: Action;
  group: string;
  label: string;
  defaults: string[];
  /** Shows or hides this panel. */
  panel?: string;
}

export const ACTIONS: readonly ActionInfo[] = [
  { id: 'panForward', group: 'Camera', label: 'Pan forward', defaults: ['KeyW'] },
  { id: 'panBack', group: 'Camera', label: 'Pan back', defaults: ['KeyS'] },
  { id: 'panLeft', group: 'Camera', label: 'Pan left', defaults: ['KeyA'] },
  { id: 'panRight', group: 'Camera', label: 'Pan right', defaults: ['KeyD'] },
  { id: 'rise', group: 'Camera', label: 'Rise', defaults: ['KeyR'] },
  { id: 'sink', group: 'Camera', label: 'Sink', defaults: ['KeyF'] },
  { id: 'turnLeft', group: 'Camera', label: 'Turn left', defaults: ['KeyQ'] },
  { id: 'turnRight', group: 'Camera', label: 'Turn right', defaults: ['KeyE'] },
  { id: 'zoomIn', group: 'Camera', label: 'Zoom in', defaults: ['PageUp'] },
  { id: 'zoomOut', group: 'Camera', label: 'Zoom out', defaults: ['PageDown'] },
  { id: 'focus', group: 'Camera', label: 'Focus on the selection', defaults: ['KeyV'] },
  { id: 'topDown', group: 'Camera', label: 'View from above · again: back', defaults: ['KeyT'] },
  { id: 'sideOn', group: 'Camera', label: 'View from the side · again: back', defaults: ['KeyG'] },
  { id: 'toggleGrid', group: 'Camera', label: 'Show or hide the 3D grid', defaults: [] },
  // Build order step 11g: no default keys (every letter is taken; the operator, 2026-12-09).
  { id: 'cycleCoverage', group: 'Camera', label: 'Coverage drawn: off, the selected, everything, in turn', defaults: [] },
  { id: 'cyclePathAhead', group: 'Camera', label: 'Path ahead drawn: off, the selected, everything, in turn', defaults: [] },
  { id: 'nextGalaxy', group: 'Camera', label: 'Put the next galaxy in view, then any ships in the gap', defaults: ['KeyJ'] },
  { id: 'moveMode', group: 'Orders', label: '3D move', defaults: ['KeyM'] },
  { id: 'matchHeight', group: 'Orders', label: "Move: match the anomaly's height", defaults: ['KeyZ'] },
  { id: 'stop', group: 'Orders', label: 'Hold position', defaults: ['KeyX'] },
  { id: 'sense', group: 'Orders', label: `${KIND_NAME.gravimeter}: sense the pull where it is`, defaults: ['KeyN'] },
  { id: 'soundRim', group: 'Orders', label: `${KIND_NAME.gravimeter}: sound the galaxy’s rim (click the way out)`, defaults: ['KeyU'] },
  { id: 'dock', group: 'Orders', label: `Dock the selected ships in the ${KIND_NAME.mothership}, or undock the selected docked ones`, defaults: ['KeyO'] },
  { id: 'ride', group: 'Orders', label: `${KIND_NAME.mothership}: ride the selected sighting (one weighed below zero; click where to go)`, defaults: ['KeyI'] },
  { id: 'stopRide', group: 'Orders', label: `${KIND_NAME.mothership}: stop the ride (it flips at once and slows to rest)`, defaults: ['KeyP'] },
  { id: 'tow', group: 'Orders', label: `${KIND_NAME.anchor}: tow the sighting it is with, or a structure in place selected with it (click where to); with another sighting selected, into orbit round it`, defaults: ['KeyY'] },
  { id: 'transfer', group: 'Orders', label: `${KIND_NAME.tender}: transfer energy with the other selected ship, or right-click the ship`, defaults: ['KeyC'] },
  { id: 'clear', group: 'Orders', label: 'Cancel · clear selection', defaults: ['Escape'] },
  ...Array.from({ length: 9 }, (_, i): ActionInfo => ({
    id: `group${i + 1}` as GroupAction,
    group: 'Control groups',
    label: `Group ${i + 1}`,
    defaults: [`Digit${i + 1}`],
  })),
  { id: 'cycleShips', group: 'Control groups', label: 'Select the next ship', defaults: ['Tab'] },
  { id: 'pause', group: 'Time', label: 'Pause', defaults: ['Space'] },
  { id: 'slower', group: 'Time', label: 'Slower', defaults: ['BracketLeft', 'Minus'] },
  { id: 'faster', group: 'Time', label: 'Faster', defaults: ['BracketRight', 'Equal'] },
  { id: 'logbook', group: 'Interface', label: 'Logbook and field guide', defaults: ['KeyL'] },
  { id: 'help', group: 'Interface', label: 'Help', defaults: ['KeyH', 'Slash'] },
  { id: 'settings', group: 'Interface', label: 'Settings and key bindings', defaults: ['KeyK'] },
  { id: 'markCamera', group: 'Interface', label: 'Mark a camera glitch (debug)', defaults: ['KeyB'] },
  { id: 'toggleFleet', group: 'Panels', label: 'Show or hide: Fleet', defaults: [], panel: 'fleet' },
  { id: 'toggleSelection', group: 'Panels', label: 'Show or hide: Selection', defaults: [], panel: 'selection' },
  { id: 'toggleGroups', group: 'Panels', label: 'Show or hide: Groups', defaults: [], panel: 'groups' },
  { id: 'toggleMinimap', group: 'Panels', label: 'Show or hide: Minimap', defaults: [], panel: 'minimap' },
  { id: 'toggleChronicle', group: 'Panels', label: 'Show or hide: Chronicle', defaults: [], panel: 'chronicle' },
  { id: 'toggleLens', group: 'Panels', label: 'Show or hide: Lens', defaults: [], panel: 'lens' },
  { id: 'toggleHint', group: 'Panels', label: 'Show or hide: Hint', defaults: [], panel: 'hint' },
];

/** Actions that work while their key is held, rather than once per press. */
export const HELD: ReadonlySet<Action> = new Set<Action>(['panForward', 'panBack', 'panLeft', 'panRight', 'rise', 'sink', 'turnLeft', 'turnRight', 'zoomIn', 'zoomOut']);

/** 1–9 for a control-group action, 0 for anything else. */
export function groupNumber(a: Action): number {
  const m = /^group(\d)$/.exec(a);
  return m ? Number(m[1]) : 0;
}

export type Modifier = 'Control' | 'Shift' | 'Alt';
export const MODIFIERS: readonly Modifier[] = ['Control', 'Shift', 'Alt'];
/** What a modifier does with a control-group key. */
export type ModifierRole = 'groupSet' | 'groupAdd' | 'groupRemove';
export const MODIFIER_ROLES: readonly { id: ModifierRole; label: string; defaults: Modifier }[] = [
  { id: 'groupSet', label: 'Hold to set a group from the selection', defaults: 'Control' },
  { id: 'groupAdd', label: 'Hold to add the selection to a group', defaults: 'Shift' },
  { id: 'groupRemove', label: 'Hold to remove the selection from a group', defaults: 'Alt' },
];

export const modifierLabel = (m: Modifier): string => (m === 'Control' ? 'Ctrl' : m);

/**
 * What a modifier does with the mouse. They may share one key: they work on different buttons, or
 * together (held both, a queued move with height). Since step 11's playtest Shift queues orders, as in
 * most strategy games, and Ctrl previews a move with height (in Firefox, Shift with the right button
 * opens the browser's own menu, which no page can stop: bind Queue to another key there).
 */
export type PointerRole = 'selectAdd' | 'movePreview' | 'queue';
export const POINTER_ROLES: readonly { id: PointerRole; label: string; defaults: Modifier }[] = [
  { id: 'selectAdd', label: 'Hold to add to the selection (click or box)', defaults: 'Shift' },
  { id: 'queue', label: 'Hold to queue an order: it waits its turn after what the ships are doing, in place of replacing it', defaults: 'Shift' },
  { id: 'movePreview', label: 'Hold to preview a move: drag with the height-move button for height, click it to send', defaults: 'Control' },
];

/** Firefox opens its own menu on Shift + right-click, and no page can stop it (step 11's playtest). */
export const IN_FIREFOX = typeof navigator !== 'undefined' && /Firefox\//.test(navigator.userAgent);

/** Mouse buttons, by PointerEvent.button. */
export const BUTTON_NAMES = ['left', 'middle', 'right', 'back', 'forward'] as const;

export type MouseAction = 'select' | 'boxSelect' | 'order' | 'orbit' | 'pan' | 'heightMove' | 'focusClick';

export interface MouseActionInfo {
  id: MouseAction;
  label: string;
  gesture: 'click' | 'drag' | 'double';
  /** PointerEvent.button. The mouse's own buttons are fixed; back and forward bind as keys. */
  button: number;
}

export const MOUSE_ACTIONS: readonly MouseActionInfo[] = [
  { id: 'select', label: 'Select a ship or an anomaly · confirm a 3D move', gesture: 'click', button: 0 },
  { id: 'boxSelect', label: 'Box-select ships', gesture: 'drag', button: 0 },
  { id: 'order', label: 'Order: move here, or deploy on an anomaly · cancel a 3D move', gesture: 'click', button: 2 },
  { id: 'orbit', label: 'Turn the camera', gesture: 'drag', button: 2 },
  { id: 'pan', label: 'Pan the camera', gesture: 'drag', button: 1 },
  { id: 'heightMove', label: 'Move with height (move-preview modifier held): drag for height, click to send', gesture: 'drag', button: 2 },
  { id: 'focusClick', label: 'Focus the camera on a ship or anomaly, and ride with it', gesture: 'double', button: 0 },
];

/** "right" → "right-click" / "right-drag" / "double right-click". */
export function mouseGestureLabel(info: MouseActionInfo): string {
  const b = BUTTON_NAMES[info.button];
  if (info.gesture === 'double') return b === 'left' ? 'double-click' : `double ${b}-click`;
  return `${b}-${info.gesture}`;
}

/** Each action has this many key slots. */
export const SLOTS = 2;

/**
 * Modifiers stay modifiers (their roles are chosen separately), and the left, middle and
 * right buttons keep their fixed gestures; none of them can be bound to a key action.
 */
const RESERVED = new Set(['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'Mouse0', 'Mouse1', 'Mouse2']);

const STORAGE_KEY = 'geometrica.keys';
/**
 * Where the modifier choices sit inside the saved bindings. (An earlier build also saved
 * mouse buttons under "@mouse"; the buttons are fixed now and that entry is ignored.)
 */
const MODIFIER_KEY = '@modifiers';
const POINTER_KEY = '@pointer';

const NAMED: Record<string, string> = {
  Space: 'Space', Escape: 'Esc', Tab: 'Tab', Enter: 'Enter', Backspace: 'Backspace', Delete: 'Delete',
  ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', AltRight: 'Alt',
  BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Slash: '/', Backslash: '\\',
  Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Backquote: '`', CapsLock: 'Caps Lock',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'Page Up', PageDown: 'Page Down',
  Mouse3: 'Mouse back', Mouse4: 'Mouse forward',
};

/** "KeyW" → "W", "Digit1" → "1", "BracketLeft" → "[". */
export function codeLabel(code: string): string {
  if (NAMED[code]) return NAMED[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
  return code;
}

export class Keymap {
  /** action → key codes, one per slot ('' = empty). */
  private readonly bindings = new Map<Action, string[]>();
  private readonly byCode = new Map<string, Action>();
  private readonly listeners: (() => void)[] = [];
  private readonly modifiers = new Map<ModifierRole, Modifier>();
  private readonly pointerModifiers = new Map<PointerRole, Modifier>();

  constructor() {
    this.load();
  }

  /** The action a physical key triggers, if any. */
  action(code: string): Action | undefined {
    return this.byCode.get(code);
  }

  /** Every key bound to an action, in slot order. */
  keysFor(action: Action): string[] {
    return (this.bindings.get(action) ?? []).filter(Boolean);
  }

  slot(action: Action, slot: number): string {
    return this.bindings.get(action)?.[slot] ?? '';
  }

  /** The action's keys for display, e.g. "[ / -"; "unbound" when it has none. */
  label(action: Action): string {
    const keys = this.keysFor(action);
    return keys.length ? keys.map(codeLabel).join(' / ') : 'unbound';
  }

  /**
   * Replace binding tokens in UI text with the current bindings: {key:action}, {mod:role}
   * (control groups), {pmod:role} (mouse modifiers), {mouse:action} ("right-drag"; {Mouse:…}
   * capitalised) and {button:action} ("right button").
   */
  fill(text: string): string {
    return text
      .replace(/\{key:(\w+)\}/g, (_, a: string) => this.keysFor(a as Action).map(codeLabel)[0] ?? 'unbound')
      .replace(/\{mod:(\w+)\}/g, (_, r: string) => modifierLabel(this.modifier(r as ModifierRole)))
      .replace(/\{pmod:(\w+)\}/g, (_, r: string) => modifierLabel(this.pointerModifier(r as PointerRole)))
      .replace(/\{([Mm])ouse:(\w+)\}/g, (_, m: string, a: string) => {
        const label = this.mouseLabel(a as MouseAction);
        return m === 'M' ? label[0].toUpperCase() + label.slice(1) : label;
      })
      .replace(/\{button:(\w+)\}/g, (_, a: string) => `${BUTTON_NAMES[this.mouseButton(a as MouseAction)] ?? 'unbound'} button`);
  }

  // ---------------------------------------------------------------- mouse

  /** The button a mouse action uses (fixed). */
  mouseButton(action: MouseAction): number {
    return MOUSE_ACTIONS.find((m) => m.id === action)?.button ?? -1;
  }

  /** "right-drag", "double-click"… for display. */
  mouseLabel(action: MouseAction): string {
    const info = MOUSE_ACTIONS.find((m) => m.id === action);
    return info ? mouseGestureLabel(info) : 'unbound';
  }

  pointerModifier(role: PointerRole): Modifier {
    return this.pointerModifiers.get(role) ?? 'Shift';
  }

  /** Is this mouse role's modifier held during the event? */
  pointerHeld(role: PointerRole, e: { ctrlKey: boolean; shiftKey: boolean; altKey: boolean }): boolean {
    const m = this.pointerModifier(role);
    return m === 'Control' ? e.ctrlKey : m === 'Shift' ? e.shiftKey : e.altKey;
  }

  setPointerModifier(role: PointerRole, m: Modifier): void {
    this.pointerModifiers.set(role, m);
    this.changed();
  }

  modifier(role: ModifierRole): Modifier {
    return this.modifiers.get(role) ?? 'Control';
  }

  /** Is this role's modifier held during the key event? */
  modifierHeld(role: ModifierRole, e: { ctrlKey: boolean; shiftKey: boolean; altKey: boolean }): boolean {
    const m = this.modifier(role);
    return m === 'Control' ? e.ctrlKey : m === 'Shift' ? e.shiftKey : e.altKey;
  }

  /**
   * Choose a role's modifier. Two roles can't share one, so a role that had it takes this
   * role's old modifier; that role is returned so the menu can say so.
   */
  setModifier(role: ModifierRole, m: Modifier): ModifierRole | null {
    const other = MODIFIER_ROLES.find((r) => r.id !== role && this.modifier(r.id) === m)?.id ?? null;
    if (other) this.modifiers.set(other, this.modifier(role));
    this.modifiers.set(role, m);
    this.changed();
    return other;
  }

  canBind(code: string): boolean {
    return !RESERVED.has(code);
  }

  /**
   * Put a key in one of an action's slots. A key does one thing, so it leaves any other
   * action that had it; that action is returned so the menu can say so.
   */
  bind(action: Action, slot: number, code: string): Action | null {
    if (!this.canBind(code)) return null;
    const previous = this.byCode.get(code) ?? null;
    if (previous) this.bindings.set(previous, this.bindings.get(previous)!.map((c) => (c === code ? '' : c)));
    const keys = this.bindings.get(action)!.map((c) => (c === code ? '' : c));
    keys[slot] = code;
    this.bindings.set(action, keys);
    this.changed();
    return previous && previous !== action ? previous : null;
  }

  unbind(action: Action, slot: number): void {
    const keys = [...this.bindings.get(action)!];
    keys[slot] = '';
    this.bindings.set(action, keys);
    this.changed();
  }

  reset(): void {
    for (const a of ACTIONS) this.bindings.set(a.id, padded(a.defaults));
    for (const r of MODIFIER_ROLES) this.modifiers.set(r.id, r.defaults);
    for (const r of POINTER_ROLES) this.pointerModifiers.set(r.id, r.defaults);
    this.changed();
  }

  /** Call `fn` after every change; returns a function that stops it. */
  onChange(fn: () => void): () => void {
    this.listeners.push(fn);
    return () => {
      const i = this.listeners.indexOf(fn);
      if (i >= 0) this.listeners.splice(i, 1);
    };
  }

  private changed(): void {
    this.index();
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          ...Object.fromEntries(this.bindings),
          [MODIFIER_KEY]: Object.fromEntries(this.modifiers),
          [POINTER_KEY]: Object.fromEntries(this.pointerModifiers),
        }),
      );
    } catch {
      /* best-effort: the binds still work for this session */
    }
    for (const fn of this.listeners) fn();
  }

  private load(): void {
    let saved: Record<string, unknown> = {};
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, unknown>;
    } catch {
      saved = {};
    }
    // 'settings' was 'keys' before the Settings window existed.
    const savedKeys = (a: ActionInfo): string[] | null => {
      const keys = saved[a.id] ?? (a.id === 'settings' ? saved.keys : undefined);
      return Array.isArray(keys) && keys.every((k) => typeof k === 'string') ? (keys as string[]) : null;
    };
    // An action added since the player saved takes its defaults, but not a key they gave another.
    const taken = new Set(ACTIONS.flatMap((a) => savedKeys(a) ?? []).filter(Boolean));
    for (const a of ACTIONS) this.bindings.set(a.id, padded(savedKeys(a) ?? a.defaults.filter((k) => !taken.has(k))));
    // The player's saved modifier choices win; any role they never chose (say, one added
    // since) takes its default if that is free, otherwise whatever is left.
    const mods = (saved[MODIFIER_KEY] ?? {}) as Record<string, unknown>;
    const used = new Set<Modifier>();
    this.modifiers.clear();
    for (const r of MODIFIER_ROLES) {
      const m = mods[r.id] as Modifier;
      if (MODIFIERS.includes(m) && !used.has(m)) {
        this.modifiers.set(r.id, m);
        used.add(m);
      }
    }
    for (const r of MODIFIER_ROLES) {
      if (this.modifiers.has(r.id)) continue;
      const m = used.has(r.defaults) ? MODIFIERS.find((x) => !used.has(x))! : r.defaults;
      this.modifiers.set(r.id, m);
      used.add(m);
    }
    const pointer = (saved[POINTER_KEY] ?? {}) as Record<string, unknown>;
    // Saved before queues (step 11's playtest), the move preview on Shift moves to its new default,
    // Ctrl, so Shift can queue.
    if (!('queue' in pointer) && pointer.movePreview === 'Shift') delete pointer.movePreview;
    for (const r of POINTER_ROLES) {
      const m = pointer[r.id] as Modifier;
      this.pointerModifiers.set(r.id, MODIFIERS.includes(m) ? m : r.defaults);
    }
    this.index();
  }

  private index(): void {
    this.byCode.clear();
    for (const [action, keys] of this.bindings) {
      for (const code of keys) if (code && !this.byCode.has(code)) this.byCode.set(code, action);
    }
  }
}

function padded(keys: readonly string[]): string[] {
  return Array.from({ length: SLOTS }, (_, i) => keys[i] ?? '');
}

/** The one keymap the page uses. */
export const keymap = new Keymap();
