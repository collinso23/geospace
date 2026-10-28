import { ACTIONS, MODIFIERS, MODIFIER_ROLES, SLOTS, codeLabel, keymap, modifierLabel, type Action } from '../input/keymap';

const labelOf = (a: Action) => ACTIONS.find((x) => x.id === a)?.label ?? a;

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/**
 * The key-binding menu: every action with two key slots. Click a slot, then press a key;
 * × clears a slot; Esc cancels. A key does one thing, so binding it takes it from
 * whatever had it, and the menu says so.
 */
export function buildKeybinds(): HTMLElement {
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
        const on = listening?.action === a.id && listening.slot === slot;
        const cell = h('td');
        const wrap = h('span', 'kb-cell');
        const b = h('button', `kb-slot${code ? '' : ' empty'}${on ? ' listening' : ''}`, on ? 'press a key…' : code ? codeLabel(code) : '—');
        b.onclick = () => {
          listening = on ? null : { action: a.id, slot };
          status.textContent = listening ? `Press a key for “${a.label}”. Esc cancels.` : '';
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
  };

  const onKey = (e: KeyboardEvent) => {
    if (!box.isConnected) return stop();
    if (!listening || box.offsetParent === null) return;
    // The menu owns this key press: it must not also pan, pause, or close the menu.
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    const { action, slot } = listening;
    listening = null;
    if (e.code === 'Escape') {
      status.textContent = '';
      render();
      return;
    }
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
  window.addEventListener('keydown', onKey, true);
  const off = keymap.onChange(render);
  const stop = () => {
    window.removeEventListener('keydown', onKey, true);
    off();
  };

  const reset = h('button', 'kb-reset', 'Reset to defaults');
  reset.onclick = () => {
    listening = null;
    keymap.reset();
    status.textContent = 'All keys are back to their defaults.';
  };
  const foot = h('div', 'kb-foot');
  foot.append(status, reset);

  box.append(
    h('h2', '', 'Key bindings'),
    h('p', 'muted', 'Click a slot, then press a key. Each action can have two keys. Saved in this browser. Ctrl, Shift and Alt are modifiers: choose the control-group ones at the bottom. Esc always closes menus.'),
    body,
    foot,
  );
  render();
  return box;
}
