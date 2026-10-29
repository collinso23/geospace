/**
 * Every keyboard and mouse action, its defaults, and the player's rebinds (saved in the
 * browser). Key bindings are physical key codes (KeyboardEvent.code), so the defaults sit in
 * the same place on any layout and Shift can't change which key was released. The mouse's
 * back and forward buttons can be bound like keys ("Mouse3", "Mouse4").
 */

type GroupDigit = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
/** Control-group keys: group1 … group9. */
export type GroupAction = `group${GroupDigit}`;

export type Action =
  | 'panForward' | 'panBack' | 'panLeft' | 'panRight'
  | 'rise' | 'sink' | 'turnLeft' | 'turnRight'
  | 'focus' | 'topDown' | 'sideOn'
  | 'moveMode' | 'matchHeight' | 'capture' | 'stop' | 'clear'
  | GroupAction | 'cycleShips'
  | 'pause' | 'slower' | 'faster'
  | 'help' | 'settings' | 'logbook' | 'markCamera'
  | 'toggleFleet' | 'toggleAnomaly' | 'toggleChronicle' | 'toggleLens' | 'toggleHint';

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
  { id: 'focus', group: 'Camera', label: 'Focus on the selection', defaults: ['KeyV'] },
  { id: 'topDown', group: 'Camera', label: 'View from above · again: back', defaults: ['KeyT'] },
  { id: 'sideOn', group: 'Camera', label: 'View from the side · again: back', defaults: ['KeyG'] },
  { id: 'moveMode', group: 'Orders', label: '3D move', defaults: ['KeyM'] },
  { id: 'matchHeight', group: 'Orders', label: "Move: match the anomaly's height", defaults: ['KeyZ'] },
  { id: 'capture', group: 'Orders', label: 'Capture the live shadow', defaults: ['KeyC'] },
  { id: 'stop', group: 'Orders', label: 'Hold position', defaults: ['KeyX'] },
  { id: 'clear', group: 'Orders', label: 'Cancel · clear selection', defaults: ['Escape'] },
  ...Array.from({ length: 9 }, (_, i): ActionInfo => ({
    id: `group${i + 1}` as GroupAction,
    group: 'Control groups',
    label: `Group ${i + 1}`,
    defaults: [`Digit${i + 1}`],
  })),
  { id: 'cycleShips', group: 'Control groups', label: 'Cycle and follow ships', defaults: ['Tab'] },
  { id: 'pause', group: 'Time', label: 'Pause', defaults: ['Space'] },
  { id: 'slower', group: 'Time', label: 'Slower', defaults: ['BracketLeft', 'Minus'] },
  { id: 'faster', group: 'Time', label: 'Faster', defaults: ['BracketRight', 'Equal'] },
  { id: 'logbook', group: 'Interface', label: 'Logbook and field guide', defaults: ['KeyL'] },
  { id: 'help', group: 'Interface', label: 'Help', defaults: ['KeyH', 'Slash'] },
  { id: 'settings', group: 'Interface', label: 'Settings and key bindings', defaults: ['KeyK'] },
  { id: 'markCamera', group: 'Interface', label: 'Mark a camera glitch (debug)', defaults: ['KeyB'] },
  { id: 'toggleFleet', group: 'Panels', label: 'Show or hide: Fleet', defaults: [], panel: 'fleet' },
  { id: 'toggleAnomaly', group: 'Panels', label: 'Show or hide: Anomaly', defaults: [], panel: 'anomaly' },
  { id: 'toggleChronicle', group: 'Panels', label: 'Show or hide: Chronicle', defaults: [], panel: 'chronicle' },
  { id: 'toggleLens', group: 'Panels', label: 'Show or hide: Lens', defaults: [], panel: 'lens' },
  { id: 'toggleHint', group: 'Panels', label: 'Show or hide: Hint', defaults: [], panel: 'hint' },
];

/** Actions that work while their key is held, rather than once per press. */
export const HELD: ReadonlySet<Action> = new Set<Action>(['panForward', 'panBack', 'panLeft', 'panRight', 'rise', 'sink', 'turnLeft', 'turnRight']);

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

/** What a modifier does with the mouse. Both may share one key: they work on different buttons. */
export type PointerRole = 'selectAdd' | 'movePreview';
export const POINTER_ROLES: readonly { id: PointerRole; label: string; defaults: Modifier }[] = [
  { id: 'selectAdd', label: 'Hold to add to the selection (click or box)', defaults: 'Shift' },
  { id: 'movePreview', label: 'Hold to preview a move; press the height-move button there and drag for height', defaults: 'Shift' },
];

/** Mouse buttons, by PointerEvent.button. */
export const BUTTON_NAMES = ['left', 'middle', 'right', 'back', 'forward'] as const;

export type MouseAction = 'select' | 'boxSelect' | 'swingView' | 'order' | 'orbit' | 'pan' | 'heightMove' | 'focusClick';

export interface MouseActionInfo {
  id: MouseAction;
  label: string;
  gesture: 'click' | 'drag' | 'double';
  /**
   * Actions of one kind can't share a button; different kinds can. A click and a drag share
   * one (right: order on a click, turn on a drag), as do a plain drag and a drag that only
   * starts on a live anomaly or with the move-preview modifier held.
   */
  kind: 'click' | 'drag' | 'swing' | 'height' | 'double';
  defaults: number;
}

export const MOUSE_ACTIONS: readonly MouseActionInfo[] = [
  { id: 'select', label: 'Select a ship or an anomaly · confirm a 3D move', gesture: 'click', kind: 'click', defaults: 0 },
  { id: 'boxSelect', label: 'Box-select ships', gesture: 'drag', kind: 'drag', defaults: 0 },
  { id: 'swingView', label: 'Swing a parallax pair around its anomaly (press on the anomaly)', gesture: 'drag', kind: 'swing', defaults: 0 },
  { id: 'order', label: 'Order: move here, or deploy on an anomaly · cancel a 3D move', gesture: 'click', kind: 'click', defaults: 2 },
  { id: 'orbit', label: 'Turn the camera', gesture: 'drag', kind: 'drag', defaults: 2 },
  { id: 'pan', label: 'Pan the camera', gesture: 'drag', kind: 'drag', defaults: 1 },
  { id: 'heightMove', label: 'Move with height (with the move-preview modifier held)', gesture: 'drag', kind: 'height', defaults: 2 },
  { id: 'focusClick', label: 'Focus the camera on a ship or anomaly', gesture: 'double', kind: 'double', defaults: 0 },
];

/** "right" → "right-click" / "right-drag" / "double right-click"; unbound → "unbound". */
export function mouseGestureLabel(info: MouseActionInfo, button: number): string {
  const b = BUTTON_NAMES[button];
  if (!b) return 'unbound';
  if (info.gesture === 'double') return b === 'left' ? 'double-click' : `double ${b}-click`;
  return `${b}-${info.gesture}`;
}

/** Each action has this many key slots. */
export const SLOTS = 2;

/**
 * Modifiers stay modifiers (their roles are chosen separately), and the left, middle and
 * right buttons belong to the mouse actions; none of them can be bound to a key action.
 */
const RESERVED = new Set(['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'Mouse0', 'Mouse1', 'Mouse2']);

const STORAGE_KEY = 'geometrica.keys';
/** Where the modifier choices and mouse bindings sit inside the saved bindings. */
const MODIFIER_KEY = '@modifiers';
const POINTER_KEY = '@pointer';
const MOUSE_KEY = '@mouse';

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
  /** Mouse action → button (-1: unbound). */
  private readonly mouse = new Map<MouseAction, number>();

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

  /** The button bound to a mouse action; -1 when it has none. */
  mouseButton(action: MouseAction): number {
    return this.mouse.get(action) ?? -1;
  }

  /** "right-drag", "double-click"… for display; "unbound" when it has no button. */
  mouseLabel(action: MouseAction): string {
    const info = MOUSE_ACTIONS.find((m) => m.id === action);
    return info ? mouseGestureLabel(info, this.mouseButton(action)) : 'unbound';
  }

  /**
   * Bind a mouse action to a button. Actions of one kind can't share a button, so one that
   * had it is left without a button; it is returned so the menu can say so.
   */
  bindMouse(action: MouseAction, button: number): MouseAction | null {
    const kind = MOUSE_ACTIONS.find((m) => m.id === action)!.kind;
    const previous = MOUSE_ACTIONS.find((m) => m.id !== action && m.kind === kind && this.mouseButton(m.id) === button)?.id ?? null;
    if (previous) this.mouse.set(previous, -1);
    this.mouse.set(action, button);
    this.changed();
    return previous;
  }

  unbindMouse(action: MouseAction): void {
    this.mouse.set(action, -1);
    this.changed();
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
    for (const m of MOUSE_ACTIONS) this.mouse.set(m.id, m.defaults);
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
          [MOUSE_KEY]: Object.fromEntries(this.mouse),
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
    for (const a of ACTIONS) {
      // 'settings' was 'keys' before the Settings window existed.
      const keys = saved[a.id] ?? (a.id === 'settings' ? saved.keys : undefined);
      const valid = Array.isArray(keys) && keys.every((k) => typeof k === 'string');
      this.bindings.set(a.id, padded(valid ? (keys as string[]) : a.defaults));
    }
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
    for (const r of POINTER_ROLES) {
      const m = pointer[r.id] as Modifier;
      this.pointerModifiers.set(r.id, MODIFIERS.includes(m) ? m : r.defaults);
    }
    // Saved mouse buttons win (one per kind); actions never saved take their default if it is free.
    const mouse = (saved[MOUSE_KEY] ?? {}) as Record<string, unknown>;
    this.mouse.clear();
    const taken = (kind: string, b: number) => b >= 0 && MOUSE_ACTIONS.some((x) => x.kind === kind && this.mouse.get(x.id) === b);
    for (const m of MOUSE_ACTIONS) {
      const b = mouse[m.id];
      if (typeof b === 'number' && Number.isInteger(b) && b >= -1 && b < BUTTON_NAMES.length && !taken(m.kind, b)) this.mouse.set(m.id, b);
    }
    for (const m of MOUSE_ACTIONS) if (!this.mouse.has(m.id)) this.mouse.set(m.id, taken(m.kind, m.defaults) ? -1 : m.defaults);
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
