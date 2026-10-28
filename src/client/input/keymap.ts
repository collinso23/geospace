/**
 * Every keyboard action, its default keys, and the player's rebinds (saved in the
 * browser). Bindings are physical key codes (KeyboardEvent.code), so the defaults sit in
 * the same place on any layout and Shift can't change which key was released.
 */

export type Action =
  | 'panForward' | 'panBack' | 'panLeft' | 'panRight'
  | 'rise' | 'sink' | 'turnLeft' | 'turnRight'
  | 'focus' | 'topDown' | 'sideOn'
  | 'moveMode' | 'matchHeight' | 'capture' | 'stop' | 'clear'
  | 'ship1' | 'ship2' | 'ship3' | 'ship4' | 'cycleShips'
  | 'pause' | 'slower' | 'faster'
  | 'help' | 'keys' | 'markCamera';

export interface ActionInfo {
  id: Action;
  group: string;
  label: string;
  defaults: string[];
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
  { id: 'ship1', group: 'Ships', label: 'Select ship 1', defaults: ['Digit1'] },
  { id: 'ship2', group: 'Ships', label: 'Select ship 2', defaults: ['Digit2'] },
  { id: 'ship3', group: 'Ships', label: 'Select ship 3', defaults: ['Digit3'] },
  { id: 'ship4', group: 'Ships', label: 'Select ship 4', defaults: ['Digit4'] },
  { id: 'cycleShips', group: 'Ships', label: 'Cycle and follow ships', defaults: ['Tab'] },
  { id: 'pause', group: 'Time', label: 'Pause', defaults: ['Space'] },
  { id: 'slower', group: 'Time', label: 'Slower', defaults: ['BracketLeft', 'Minus'] },
  { id: 'faster', group: 'Time', label: 'Faster', defaults: ['BracketRight', 'Equal'] },
  { id: 'help', group: 'Interface', label: 'Help', defaults: ['KeyH', 'Slash'] },
  { id: 'keys', group: 'Interface', label: 'Key bindings', defaults: ['KeyK'] },
  { id: 'markCamera', group: 'Interface', label: 'Mark a camera glitch (debug)', defaults: ['KeyB'] },
];

/** Actions that work while their key is held, rather than once per press. */
export const HELD: ReadonlySet<Action> = new Set<Action>(['panForward', 'panBack', 'panLeft', 'panRight', 'rise', 'sink', 'turnLeft', 'turnRight']);

/** Each action has this many key slots. */
export const SLOTS = 2;

/** Modifiers stay modifiers (Shift adds to a selection and sets height); they can't be bound. */
const RESERVED = new Set(['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight']);

const STORAGE_KEY = 'geometrica.keys';

const NAMED: Record<string, string> = {
  Space: 'Space', Escape: 'Esc', Tab: 'Tab', Enter: 'Enter', Backspace: 'Backspace', Delete: 'Delete',
  BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Slash: '/', Backslash: '\\',
  Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Backquote: '`', CapsLock: 'Caps Lock',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'Page Up', PageDown: 'Page Down',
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

  /** Replace {key:action} tokens in UI text with the current key labels. */
  fill(text: string): string {
    return text.replace(/\{key:(\w+)\}/g, (_, a: string) => this.keysFor(a as Action).map(codeLabel)[0] ?? 'unbound');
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
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(this.bindings)));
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
      const keys = saved[a.id];
      const valid = Array.isArray(keys) && keys.every((k) => typeof k === 'string');
      this.bindings.set(a.id, padded(valid ? (keys as string[]) : a.defaults));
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
