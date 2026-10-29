import {
  ACTIONS,
  BUTTON_NAMES,
  MODIFIERS,
  MODIFIER_ROLES,
  MOUSE_ACTIONS,
  POINTER_ROLES,
  SLOTS,
  codeLabel,
  keymap,
  modifierLabel,
  mouseGestureLabel,
  type Action,
  type MouseAction,
} from '../input/keymap';

const labelOf = (a: Action) => ACTIONS.find((x) => x.id === a)?.label ?? a;
const mouseLabelOf = (a: MouseAction) => MOUSE_ACTIONS.find((x) => x.id === a)?.label ?? a;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/**
 * The key-binding menu: every action with two key slots, then the mouse. Click a slot, then
 * press a key (or the mouse's back or forward button); a mouse slot takes the next mouse
 * button pressed. × clears a slot; Esc cancels. A key does one thing, so binding it takes it
 * from whatever had it, and the menu says so. `dispose` stops it listening.
 */
export function buildKeybinds(): { el: HTMLElement; dispose: () => void } {
  const box = h('div', 'list keybinds');
  const body = h('div');
  const status = h('p', 'kb-status');
  let listening: { action: Action; slot: number } | { mouse: MouseAction } | null = null;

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
        const on = !!listening && 'action' in listening && listening.action === a.id && listening.slot === slot;
        const cell = h('td');
        const wrap = h('span', 'kb-cell');
        const b = h('button', `kb-slot${code ? '' : ' empty'}${on ? ' listening' : ''}`, on ? 'press a key…' : code ? codeLabel(code) : '—');
        b.onclick = () => {
          listening = on ? null : { action: a.id, slot };
          status.textContent = listening ? `Press a key (or the mouse's back or forward button) for “${a.label}”. Esc cancels.` : '';
          render();
        };
        const x = h('button', 'kb-clear', '×');
        x.title = 'Clear this slot';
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
        const b = h('button', `kb-mod${keymap.modifier(r.id) === m ? ' on' : ''}`, modifierLabel(m));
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

    body.append(h('h3', '', 'Mouse'));
    const mouse = h('table');
    for (const m of MOUSE_ACTIONS) {
      const row = h('tr');
      row.append(h('td', '', m.label));
      const b = keymap.mouseButton(m.id);
      const on = !!listening && 'mouse' in listening && listening.mouse === m.id;
      const cell = h('td');
      cell.colSpan = SLOTS;
      const wrap = h('span', 'kb-cell');
      const slot = h('button', `kb-slot kb-mouse${b < 0 ? ' empty' : ''}${on ? ' listening' : ''}`, on ? 'press a button…' : b < 0 ? '—' : cap(mouseGestureLabel(m, b)));
      slot.onclick = () => {
        listening = on ? null : { mouse: m.id };
        status.textContent = listening ? `Press a mouse button for “${m.label}”. Esc cancels.` : '';
        render();
      };
      const x = h('button', 'kb-clear', '×');
      x.title = 'Clear this button';
      if (b >= 0) {
        x.onclick = () => {
          listening = null;
          keymap.unbindMouse(m.id);
          status.textContent = `${m.label}: no button now.`;
        };
      } else x.style.visibility = 'hidden';
      wrap.append(slot, x);
      cell.append(wrap);
      row.append(cell);
      mouse.append(row);
    }
    body.append(mouse);
    body.append(h('h3', '', 'Mouse modifiers'));
    const pmods = h('table');
    for (const r of POINTER_ROLES) {
      const row = h('tr');
      row.append(h('td', '', r.label));
      const cell = h('td');
      cell.colSpan = SLOTS;
      const wrap = h('span', 'kb-cell');
      for (const m of MODIFIERS) {
        const b = h('button', `kb-mod${keymap.pointerModifier(r.id) === m ? ' on' : ''}`, modifierLabel(m));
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
  };

  const onKey = (e: KeyboardEvent) => {
    if (!box.isConnected) return stop();
    if (!listening || box.offsetParent === null) return;
    // The menu owns this key press: it must not also pan, pause, or close the menu.
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    if (e.code === 'Escape' || 'mouse' in listening) {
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
  // A mouse slot takes the next button pressed; a key slot also takes back or forward.
  const onPointer = (e: PointerEvent) => {
    if (!box.isConnected) return stop();
    if (!listening || box.offsetParent === null) return;
    const mouseSlot = 'mouse' in listening;
    if (!mouseSlot && e.button !== 3 && e.button !== 4) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (mouseSlot) {
      const a = (listening as { mouse: MouseAction }).mouse;
      listening = null;
      if (!BUTTON_NAMES[e.button]) return render();
      const taken = keymap.bindMouse(a, e.button);
      const name = cap(BUTTON_NAMES[e.button]);
      status.textContent = taken
        ? `${name} button: “${mouseLabelOf(a)}”. It was “${mouseLabelOf(taken)}”, which needs a button.`
        : `${name} button: “${mouseLabelOf(a)}”.`;
      return;
    }
    const { action, slot } = listening as { action: Action; slot: number };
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
    h('p', 'muted', 'Click a slot, then press a key. Each action can have two keys; the mouse’s back and forward buttons work as keys too. Mouse actions are at the bottom: a click and a drag can share a button. Ctrl, Shift and Alt are modifiers, chosen per role. Esc always closes windows.'),
    status,
    body,
  );
  render();
  return { el: box, dispose: stop };
}
