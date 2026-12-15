import {
  ACTIONS,
  MODIFIERS,
  MODIFIER_ROLES,
  MOUSE_ACTIONS,
  POINTER_ROLES,
  SLOTS,
  codeLabel,
  keymap,
  modifierLabel,
  mouseGestureLabel,
  IN_FIREFOX,
  type Action,
} from '../input/keymap';
import { button } from './framework/tooltips';
import { numberWord } from '../plates/verse';

const labelOf = (a: Action) => ACTIONS.find((x) => x.id === a)?.label ?? a;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/**
 * The key-binding menu: every action with two key slots, the modifiers, then the mouse's
 * fixed gestures. Click a slot, then press a key (or the mouse's back or forward button).
 * × clears a slot; Esc cancels. A key does one thing, so binding it takes it from whatever
 * had it, and the menu says so. `dispose` stops it listening.
 */
export function buildKeybinds(): { el: HTMLElement; dispose: () => void } {
  const box = h('div', 'list keybinds');
  const body = h('div');
  const status = h('p', 'kb-status');
  let listening: { action: Action; slot: number } | null = null;

  const render = () => {
    body.innerHTML = '';
    let group = '';
    let table: HTMLTableElement | null = null;
    for (const a of ACTIONS) {
      if (a.group !== group) {
        group = a.group;
        body.append(h('h3', '', group));
        table = h('table');
        body.append(table);
      }
      const row = h('tr');
      row.append(h('td', '', a.label));
      for (let slot = 0; slot < SLOTS; slot++) {
        const code = keymap.slot(a.id, slot);
        const on = !!listening && listening.action === a.id && listening.slot === slot;
        const cell = h('td');
        const wrap = h('span', 'kb-cell');
        const b = button(
          `kb-slot${code ? '' : ' empty'}${on ? ' listening' : ''}`,
          on ? 'press a key…' : code ? codeLabel(code) : '—',
          on ? 'Press a key, or Esc to cancel' : `Click, then press a key for “${a.label}”`,
        );
        b.onclick = () => {
          listening = on ? null : { action: a.id, slot };
          status.textContent = listening ? `Press a key (or the mouse's back or forward button) for “${a.label}”. Esc cancels.` : '';
          render();
        };
        const x = button('kb-clear', '×', 'Clear this slot');
        if (code) {
          x.onclick = () => {
            listening = null;
            keymap.unbind(a.id, slot);
            status.textContent = `${a.label}: ${codeLabel(code)} cleared.`;
          };
        } else x.style.visibility = 'hidden';
        wrap.append(b, x);
        cell.append(wrap);
        row.append(cell);
      }
      table!.append(row);
    }
    body.append(h('h3', '', 'Control group modifiers'));
    const mods = h('table');
    for (const r of MODIFIER_ROLES) {
      const row = h('tr');
      row.append(h('td', '', r.label));
      const cell = h('td');
      cell.colSpan = SLOTS;
      const wrap = h('span', 'kb-cell');
      for (const m of MODIFIERS) {
        const b = button(`kb-mod${keymap.modifier(r.id) === m ? ' on' : ''}`, modifierLabel(m), `${modifierLabel(m)}: ${r.label.toLowerCase()}`);
        b.onclick = () => {
          listening = null;
          const other = keymap.setModifier(r.id, m);
          const swapped = MODIFIER_ROLES.find((x) => x.id === other);
          status.textContent =
            `${modifierLabel(m)}: ${r.label.toLowerCase()}.` +
            (swapped ? ` ${modifierLabel(keymap.modifier(swapped.id))}: ${swapped.label.toLowerCase()}.` : '');
        };
        wrap.append(b);
      }
      cell.append(wrap);
      row.append(cell);
      mods.append(row);
    }
    body.append(mods);

    body.append(h('h3', '', 'Mouse modifiers'));
    const pmods = h('table');
    for (const r of POINTER_ROLES) {
      const row = h('tr');
      row.append(h('td', '', r.label));
      const cell = h('td');
      cell.colSpan = SLOTS;
      const wrap = h('span', 'kb-cell');
      for (const m of MODIFIERS) {
        const b = button(`kb-mod${keymap.pointerModifier(r.id) === m ? ' on' : ''}`, modifierLabel(m), `${modifierLabel(m)}: ${r.label.toLowerCase()}`);
        b.onclick = () => {
          listening = null;
          keymap.setPointerModifier(r.id, m);
          status.textContent = `${modifierLabel(m)}: ${r.label.toLowerCase()}.`;
        };
        wrap.append(b);
      }
      cell.append(wrap);
      row.append(cell);
      pmods.append(row);
    }
    body.append(pmods);
    // Firefox opens its own menu on Shift + right-click, and no page can stop it (step 11's playtest).
    if (IN_FIREFOX && keymap.pointerModifier('queue') === 'Shift')
      body.append(h('p', 'kb-note', 'In Firefox, Shift with the right button opens the browser\u2019s own menu, which no page can stop: pick another key for queueing above, or set dom.event.contextmenu.shift_suppresses_event the other way in about:config.'));
    body.append(h('h3', '', 'Mouse (fixed)'));
    const mouse = h('table');
    for (const m of MOUSE_ACTIONS) {
      const row = h('tr');
      row.append(h('td', '', m.label));
      const cell = h('td', 'kb-fixed', cap(mouseGestureLabel(m)));
      cell.colSpan = SLOTS;
      row.append(cell);
      mouse.append(row);
    }
    body.append(mouse);
  };

  const onKey = (e: KeyboardEvent) => {
    if (!box.isConnected) return stop();
    if (!listening || box.offsetParent === null) return;
    // The menu owns this key press: it must not also pan, pause, or close the menu.
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    // A key press with no key code (some synthetic or unusual keys) names no key: keep listening.
    if (!e.code) return;
    if (e.code === 'Escape') {
      listening = null;
      status.textContent = '';
      render();
      return;
    }
    const { action, slot } = listening;
    listening = null;
    if (!keymap.canBind(e.code)) {
      status.textContent = `${codeLabel(e.code)} is a modifier. Pick the control-group modifiers at the bottom.`;
      render();
      return;
    }
    const taken = keymap.bind(action, slot, e.code);
    status.textContent = taken
      ? `${codeLabel(e.code)} is now “${labelOf(action)}”. It was “${labelOf(taken)}”, which needs a new key.`
      : `${codeLabel(e.code)} is now “${labelOf(action)}”.`;
  };
  // A key slot also takes the mouse's back or forward button.
  const onPointer = (e: PointerEvent) => {
    if (!box.isConnected) return stop();
    if (!listening || box.offsetParent === null) return;
    if (e.button !== 3 && e.button !== 4) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const { action, slot } = listening;
    listening = null;
    const code = `Mouse${e.button}`;
    const taken = keymap.bind(action, slot, code);
    status.textContent = taken
      ? `${codeLabel(code)} is now “${labelOf(action)}”. It was “${labelOf(taken)}”, which needs a new key.`
      : `${codeLabel(code)} is now “${labelOf(action)}”.`;
  };
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('pointerdown', onPointer, true);
  const off = keymap.onChange(render);
  const stop = () => {
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('pointerdown', onPointer, true);
    off();
  };

  box.append(
    h('p', 'muted', `Click a slot, then press a key. Each action can have ${numberWord(SLOTS)} keys; the mouse’s back and forward buttons work as keys too. The other mouse buttons are fixed, listed at the bottom. Ctrl, Shift and Alt are modifiers, chosen per role. Esc always closes windows.`),
    status,
    body,
  );
  render();
  return { el: box, dispose: stop };
}
