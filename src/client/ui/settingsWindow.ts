import { keymap } from '../input/keymap';
import type { PanelManager } from './framework/panels';
import { formatSetting, settings, type SettingDef } from './framework/settings';
import { button } from './framework/tooltips';
import { buildKeybinds } from './keybinds';

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** The Controls tab, then one tab per section of the settings registry. */
export function settingsTabs(): string[] {
  return ['Controls', ...settings.sections()];
}

/** One setting as a labelled control, drawn from its declaration. */
function settingRow(d: SettingDef): HTMLElement {
  const row = h('div', 'set-row');
  const label = h('label', 'set-label', d.label);
  const control = h('span', 'set-control');
  const id = `set-${d.id.replace(/\W/g, '-')}`;
  label.htmlFor = id;
  if (d.kind === 'toggle') {
    const box = h('input');
    box.type = 'checkbox';
    box.id = id;
    box.checked = settings.flag(d.id);
    box.onchange = () => settings.set(d.id, box.checked);
    control.append(box);
  } else if (d.kind === 'choice') {
    const sel = h('select');
    sel.id = id;
    for (const o of d.options ?? []) {
      const opt = h('option', '', o.label);
      opt.value = o.value;
      opt.selected = settings.get(d.id) === o.value;
      sel.append(opt);
    }
    sel.onchange = () => settings.set(d.id, sel.value);
    control.append(sel);
  } else {
    const range = h('input');
    range.type = 'range';
    range.id = id;
    range.min = String(d.min ?? 0);
    range.max = String(d.max ?? 1);
    range.step = String(d.step ?? 0.01);
    range.value = String(settings.num(d.id));
    const value = h('span', 'set-value', formatSetting(d, settings.num(d.id)));
    // Show the value while dragging; apply it on release (the scale setting resizes this very window).
    range.oninput = () => (value.textContent = formatSetting(d, Number(range.value)));
    range.onchange = () => settings.set(d.id, Number(range.value));
    control.append(range, value);
  }
  row.append(label, control);
  if (d.help) row.append(h('div', 'set-help muted', d.help));
  return row;
}

/**
 * The Settings window: key bindings, then everything in the settings registry, a tab per
 * section. A new setting declared in the registry appears here without any code.
 */
export function buildSettings(tab: string, switchTab: (t: string) => void, panels: PanelManager): { el: HTMLElement; dispose: () => void } {
  const box = h('div', 'list settings');
  box.append(h('h2', '', 'Settings'));
  const tabs = h('div', 'lb-tabs');
  for (const t of settingsTabs()) {
    const b = button(t === tab ? 'on' : '', t, t === 'Controls' ? 'Key bindings and modifiers' : `${t} settings`);
    b.onclick = () => switchTab(t);
    tabs.append(b);
  }
  box.append(tabs);
  const disposers: (() => void)[] = [];
  const reset = button('kb-reset', 'Reset this tab', 'Put this tab’s settings back to their defaults');
  if (tab === 'Controls') {
    const kb = buildKeybinds();
    disposers.push(kb.dispose);
    box.append(kb.el);
    reset.onclick = () => keymap.reset();
  } else {
    const body = h('div', 'set-body');
    const render = () => {
      body.innerHTML = '';
      for (const d of settings.defs.filter((x) => x.section === tab)) body.append(settingRow(d));
      if (tab === 'Interface') {
        body.append(h('h3', '', 'Panels'));
        body.append(h('p', 'muted', 'Drag a panel by its title bar; resize it from any edge or corner; double-click the title to fold it. Hidden panels come back here or from the Panels menu.'));
        body.append(panels.buildMenu(() => {}));
      }
    };
    render();
    disposers.push(settings.onChange(render));
    box.append(body);
    reset.onclick = () => settings.reset(tab);
  }
  const foot = h('div', 'kb-foot');
  foot.append(h('p', 'kb-status muted', 'Saved in this browser.'), reset);
  box.append(foot);
  return { el: box, dispose: () => disposers.forEach((d) => d()) };
}
