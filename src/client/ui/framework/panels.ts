import { BELOW_BAR, EDGE, LayoutStore, anchorRect, isFolded, keepState, placeBox, resizeRect, snapMove, withFold, type Edge, type PanelLayout, type Rect, type Viewport } from './layout';
import { browserStorage, settings } from './settings';
import { button, tip, type TipText } from './tooltips';

/**
 * Every panel and window lives in a frame this module owns: a title bar to drag it by,
 * grips to resize it, collapse and close buttons, and a body its owner fills and may rebuild
 * freely (the frame is never rebuilt, so the handles survive). Registering a panel is all it
 * takes for it to move, resize, remember its place, and appear in the Panels menu. Any panel or
 * window can also divide its body into sections that fold (`Panel.section`), remembered with it.
 */

export interface PanelSpec {
  id: string;
  title: string;
  /** A panel is part of the HUD and remembers whether it is shown; a window opens on demand. */
  kind: 'panel' | 'window';
  /** Where it sits on first run and after a reset (HUD units); h 0 = as tall as its content. */
  defaults(vp: Viewport): Rect;
  min?: { w: number; h: number };
  /** Extra classes on the frame, for its content's styles. */
  className?: string;
  /** A single line with no background (the hint): a small grip moves it; clicks pass through. */
  bare?: boolean;
  /** A tooltip on the title: what the panel is for. */
  tip?: TipText;
}

/** A section of a panel's body that folds (Panel.section). */
export interface PanelSection {
  /** The whole section, header and body: put it where it belongs. */
  el: HTMLElement;
  /** Where its contents go. */
  body: HTMLElement;
  /** One line shown beside the title while it is folded (what is inside, at a glance). */
  setSummary(text: string): void;
}

const EDGES: Edge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
const WINDOW_Z = 1000;

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

export class Panel {
  readonly frame: HTMLElement;
  readonly head: HTMLElement;
  /** A slot in the title bar for the owner's own controls (a state chip, say). */
  readonly extra: HTMLElement;
  readonly body: HTMLElement;
  private readonly titleEl: HTMLElement;
  layout: PanelLayout;
  /** Hidden for now by its owner (the anomaly panel with nothing selected), whatever the player chose. */
  private active = true;
  private dispose: (() => void) | null = null;
  /** Each section's way of showing whether it is folded, by key (a rebuilt section replaces its old self), run again when the layout changes. */
  private readonly sections = new Map<string, () => void>();

  constructor(readonly spec: PanelSpec, private readonly manager: PanelManager, saved: PanelLayout | undefined) {
    const kind = spec.kind;
    this.frame = h('div', `gpanel ${kind}${spec.bare ? ' bare' : ''}${spec.className ? ' ' + spec.className : ''}`);
    this.frame.dataset.panel = spec.id;
    this.head = h('div', 'gp-head');
    this.titleEl = h('span', 'gp-title', spec.title);
    if (spec.tip) tip(this.titleEl, spec.tip);
    this.extra = h('span', 'gp-extra');
    const buttons = h('span', 'gp-buttons');
    const collapse = button('gp-collapse', '▾', 'Fold · or double-click the title bar');
    collapse.onclick = () => this.setCollapsed(!this.layout.collapsed);
    const close = button('gp-close', '×', kind === 'window' ? 'Close · Esc' : 'Hide · bring it back from the Panels menu');
    close.onclick = () => this.close();
    if (!spec.bare) buttons.append(collapse);
    buttons.append(close);
    this.head.append(this.titleEl, this.extra, buttons);
    this.body = h('div', 'gp-body');
    this.frame.append(this.head, this.body);
    for (const edge of EDGES) {
      const grip = h('div', `gp-grip ${edge}`);
      grip.addEventListener('pointerdown', (e) => this.manager.beginResize(this, edge, e));
      this.frame.append(grip);
    }
    this.head.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button, input, select')) return;
      this.manager.beginMove(this, e);
    });
    this.head.addEventListener('dblclick', (e) => {
      if (!spec.bare && !(e.target as HTMLElement).closest('button')) this.setCollapsed(!this.layout.collapsed);
    });
    this.frame.addEventListener('pointerdown', () => this.front(), true);
    this.layout = saved ?? this.defaultLayout(kind === 'panel');
    if (kind === 'window') this.layout.visible = false;
  }

  get id(): string {
    return this.spec.id;
  }

  get isOpen(): boolean {
    return this.layout.visible;
  }

  defaultLayout(visible: boolean): PanelLayout {
    const vp = this.manager.viewport();
    const r = this.spec.defaults(vp);
    return anchorRect(r, vp, r.h, visible);
  }

  setTitle(text: string): void {
    if (this.titleEl.textContent !== text) this.titleEl.textContent = text;
  }

  /** Show, and bring to the front. */
  open(): void {
    this.layout.visible = true;
    this.manager.saveLayout(this);
    this.place();
    this.front();
  }

  close(): void {
    if (!this.layout.visible) return;
    this.layout.visible = false;
    this.manager.saveLayout(this);
    this.place();
    if (this.spec.kind === 'window') this.setContent(null);
  }

  toggle(): void {
    if (this.layout.visible) this.close();
    else this.open();
  }

  /** The owner's say: hidden while there is nothing to show, without changing the player's choice. */
  setActive(active: boolean): void {
    if (active === this.active) return;
    this.active = active;
    this.place();
  }

  /** Replace the body. A first <h2> becomes a window's title; `dispose` runs when it is replaced or closed. */
  setContent(content: HTMLElement | null, dispose?: () => void): void {
    this.dispose?.();
    this.dispose = dispose ?? null;
    this.body.innerHTML = '';
    if (!content) return;
    const heading = content.firstElementChild;
    if (this.spec.kind === 'window' && heading?.tagName === 'H2') {
      this.setTitle(heading.textContent ?? this.spec.title);
      heading.remove();
    } else if (this.spec.kind === 'window') this.setTitle(this.spec.title);
    this.body.append(content);
    this.body.scrollTop = 0;
  }

  /**
   * A section of this panel's body that folds: a header to click (▾ open, ▸ folded) and a body for
   * the owner to fill. The panel remembers each section's fold with its layout, so it comes back as
   * the player left it; Reset layout brings back `folded`, the section's default. Sections nest,
   * and their keys only need to be unique within the panel.
   */
  section(key: string, title: string, opts: { folded?: boolean; tip?: string } = {}): PanelSection {
    const byDefault = opts.folded ?? false;
    const el = h('div', 'gp-section');
    const mark = h('span', 'gp-section-mark');
    const summary = h('span', 'gp-section-summary');
    const head = button('gp-section-head', '', `${opts.tip ? opts.tip + ' · ' : ''}Click to fold or open this section`);
    head.append(mark, h('span', 'gp-section-title', title), summary);
    const body = h('div', 'gp-section-body');
    el.append(head, body);
    const show = () => {
      const folded = isFolded(this.layout, key, byDefault);
      el.classList.toggle('folded', folded);
      mark.textContent = folded ? '▸' : '▾';
    };
    head.onclick = () => {
      this.layout = withFold(this.layout, key, !isFolded(this.layout, key, byDefault));
      this.manager.saveLayout(this);
      show();
    };
    show();
    this.sections.set(key, show);
    return { el, body, setSummary: (text) => void (summary.textContent !== text && (summary.textContent = text)) };
  }

  setCollapsed(collapsed: boolean): void {
    this.layout.collapsed = collapsed;
    this.manager.saveLayout(this);
    this.place();
  }

  front(): void {
    this.manager.toFront(this);
  }

  /** Put the frame where its layout says, on this screen. */
  place(): void {
    const shown = this.layout.visible && this.active;
    this.frame.classList.toggle('closed', !shown);
    this.frame.classList.toggle('collapsed', this.layout.collapsed);
    (this.head.querySelector('.gp-collapse') as HTMLElement | null)?.replaceChildren(this.layout.collapsed ? '▸' : '▾');
    for (const show of this.sections.values()) show();
    if (!shown) return;
    const b = placeBox(this.layout, this.manager.viewport(), this.min);
    const s = this.frame.style;
    s.left = `${b.left}px`;
    s.width = `${b.width}px`;
    s.top = b.top !== undefined ? `${b.top}px` : '';
    s.bottom = b.bottom !== undefined ? `${b.bottom}px` : '';
    s.height = b.height !== undefined && !this.layout.collapsed ? `${b.height}px` : '';
    s.maxHeight = `${b.maxHeight}px`;
  }

  get min(): { w: number; h: number } {
    return this.spec.min ?? (this.spec.kind === 'window' ? { w: 280, h: 120 } : { w: 160, h: 48 });
  }

  /** Where the frame is right now, in HUD units. */
  rect(): Rect {
    return { x: this.frame.offsetLeft, y: this.frame.offsetTop, w: this.frame.offsetWidth, h: this.frame.offsetHeight };
  }

  get shown(): boolean {
    return this.layout.visible && this.active;
  }
}

export class PanelManager {
  private readonly panels = new Map<string, Panel>();
  private z = 10;
  private windowZ = WINDOW_Z;

  constructor(private readonly root: HTMLElement, private readonly layouts = new LayoutStore(browserStorage())) {
    const relayout = () => requestAnimationFrame(() => this.placeAll());
    window.addEventListener('resize', relayout);
    settings.onChange((id) => {
      if (id === 'ui.scale') this.applyScale();
      if (id === 'ui.lockLayout') this.root.classList.toggle('layout-locked', settings.flag('ui.lockLayout'));
    });
    this.applyScale();
    this.root.classList.toggle('layout-locked', settings.flag('ui.lockLayout'));
  }

  /** Screen pixels per HUD unit. */
  get scale(): number {
    return settings.num('ui.scale');
  }

  viewport(): Viewport {
    return { w: this.root.clientWidth || window.innerWidth / this.scale, h: this.root.clientHeight || window.innerHeight / this.scale };
  }

  register(spec: PanelSpec): Panel {
    const p = new Panel(spec, this, this.layouts.get(spec.id));
    this.panels.set(spec.id, p);
    this.root.append(p.frame);
    p.place();
    if (spec.kind === 'panel') this.toFront(p);
    return p;
  }

  get(id: string): Panel | undefined {
    return this.panels.get(id);
  }

  list(kind?: PanelSpec['kind']): Panel[] {
    return [...this.panels.values()].filter((p) => !kind || p.spec.kind === kind);
  }

  saveLayout(p: Panel): void {
    // A window's open state is for this session only; its place and size are remembered.
    this.layouts.set(p.id, p.spec.kind === 'window' ? { ...p.layout, visible: false } : p.layout);
  }

  /** Every panel back where it started (and shown), every window back to its default place. */
  resetLayout(): void {
    this.layouts.clear();
    for (const p of this.panels.values()) {
      const open = p.isOpen;
      p.layout = p.defaultLayout(p.spec.kind === 'panel' || open);
      p.place();
    }
  }

  /** Esc: close the window in front. */
  closeTopWindow(): boolean {
    const open = this.list('window').filter((p) => p.isOpen);
    if (open.length === 0) return false;
    open.sort((a, b) => Number(b.frame.style.zIndex) - Number(a.frame.style.zIndex))[0].close();
    return true;
  }

  toFront(p: Panel): void {
    const z = p.spec.kind === 'window' ? ++this.windowZ : ++this.z;
    if (p.frame.style.zIndex !== String(z)) p.frame.style.zIndex = String(z);
  }

  placeAll(): void {
    for (const p of this.panels.values()) p.place();
  }

  private applyScale(): void {
    document.documentElement.style.setProperty('--ui-scale', String(this.scale));
    requestAnimationFrame(() => this.placeAll());
  }

  private others(p: Panel): Rect[] {
    return [...this.panels.values()].filter((o) => o !== p && o.shown && !o.spec.bare).map((o) => o.rect());
  }

  private locked(): boolean {
    return settings.flag('ui.lockLayout');
  }

  /** Drag by the title bar. Snaps to the screen's margins and to other panels. */
  beginMove(p: Panel, e: PointerEvent): void {
    if (e.button !== 0 || this.locked()) return;
    e.preventDefault();
    const start = p.rect();
    const sx = e.clientX, sy = e.clientY, k = this.scale;
    const others = this.others(p);
    const vp = this.viewport();
    let moved: Rect | null = null;
    this.track(p.head, e, (ev) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 3) return;
      moved = snapMove({ ...start, x: start.x + (ev.clientX - sx) / k, y: start.y + (ev.clientY - sy) / k }, others, vp);
      this.setAbsolute(p, moved, false);
    }, () => {
      if (!moved) return;
      p.layout = keepState(p.layout, anchorRect(moved, vp, p.layout.h > 0 ? moved.h : 0, p.layout.visible, p.layout.collapsed));
      this.saveLayout(p);
      p.place();
    });
  }

  /** Resize from an edge or corner. Height becomes fixed once an edge above or below is dragged. */
  beginResize(p: Panel, edge: Edge, e: PointerEvent): void {
    if (e.button !== 0 || this.locked() || p.layout.collapsed) return;
    e.preventDefault();
    e.stopPropagation();
    const start = p.rect();
    const sx = e.clientX, sy = e.clientY, k = this.scale;
    const others = this.others(p);
    const vp = this.viewport();
    const vertical = edge.includes('n') || edge.includes('s');
    let sized: Rect | null = null;
    this.track(e.currentTarget as HTMLElement, e, (ev) => {
      sized = resizeRect(start, edge, (ev.clientX - sx) / k, (ev.clientY - sy) / k, p.min, others, vp);
      this.setAbsolute(p, sized, vertical || p.layout.h > 0);
    }, () => {
      if (!sized) return;
      p.layout = keepState(p.layout, anchorRect(sized, vp, vertical || p.layout.h > 0 ? sized.h : 0, p.layout.visible, false));
      this.saveLayout(p);
      p.place();
    });
  }

  private setAbsolute(p: Panel, r: Rect, fixedHeight: boolean): void {
    const s = p.frame.style;
    s.left = `${r.x}px`;
    s.top = `${r.y}px`;
    s.bottom = '';
    s.width = `${r.w}px`;
    if (fixedHeight) s.height = `${r.h}px`;
  }

  /** Follow one pointer until it is released, whatever it passes over. */
  private track(el: HTMLElement, e: PointerEvent, move: (ev: PointerEvent) => void, done: () => void): void {
    el.setPointerCapture(e.pointerId);
    this.root.classList.add('arranging');
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId === e.pointerId) move(ev);
    };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      this.root.classList.remove('arranging');
      done();
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
  }

  /** The Panels menu: show or hide each panel, lock the layout, put everything back. */
  buildMenu(onDone: () => void): HTMLElement {
    const box = h('div', 'panels-menu');
    for (const p of this.list('panel')) {
      const row = h('label', 'pm-row');
      const box2 = h('input');
      box2.type = 'checkbox';
      box2.checked = p.isOpen;
      box2.onchange = () => (box2.checked ? p.open() : p.close());
      row.append(box2, document.createTextNode(` ${p.spec.title}`));
      box.append(row);
    }
    const lock = h('label', 'pm-row pm-lock');
    const lockBox = h('input');
    lockBox.type = 'checkbox';
    lockBox.checked = settings.flag('ui.lockLayout');
    lockBox.onchange = () => settings.set('ui.lockLayout', lockBox.checked);
    lock.append(lockBox, document.createTextNode(' Lock layout'));
    const reset = button('action', 'Reset layout', 'Every panel and window back to where it started');
    reset.onclick = () => {
      this.resetLayout();
      onDone();
    };
    box.append(lock, reset);
    return box;
  }
}

/** Default rects, in HUD units, shared by the HUD's panels. */
export const DEFAULTS = {
  belowBar: BELOW_BAR,
  edge: EDGE,
  /** A window centred near the top, as wide as asked or the screen allows. */
  window: (w: number) => (vp: Viewport): Rect => {
    const width = Math.min(w, vp.w - 2 * EDGE);
    return { x: (vp.w - width) / 2, y: 70, w: width, h: 0 };
  },
};
