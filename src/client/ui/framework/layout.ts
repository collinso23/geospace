import type { KeyValueStore } from './settings';

/**
 * Where panels sit. All lengths are HUD units (screen pixels ÷ interface scale). A panel is
 * stored against the side of the screen it is nearest — left, centre or right; top or
 * bottom — so it stays put when the window changes size. No DOM here: tests run it in node.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Viewport {
  w: number;
  h: number;
}

export interface PanelLayout {
  /** Which side the horizontal offset is measured from. */
  ax: 'l' | 'c' | 'r';
  ay: 't' | 'b';
  /** From that side to the panel's edge (for 'c', from the centre line to the panel's centre). */
  dx: number;
  dy: number;
  w: number;
  /** 0: as tall as its content, up to the screen. */
  h: number;
  visible: boolean;
  collapsed: boolean;
  /** Sections of its body the player folded or opened (Panel.section), by key; absent: each section's default. */
  folds?: Record<string, boolean>;
}

/** A new place and size for a panel, keeping what is not geometry (its folded sections). */
export function keepState(prev: PanelLayout, next: PanelLayout): PanelLayout {
  return prev.folds ? { ...next, folds: { ...prev.folds } } : next;
}

/** Whether a section is folded: as the player left it, else its own default. */
export function isFolded(l: PanelLayout, key: string, byDefault: boolean): boolean {
  return l.folds?.[key] ?? byDefault;
}

/** The layout with one section folded or opened. */
export function withFold(l: PanelLayout, key: string, folded: boolean): PanelLayout {
  return { ...l, folds: { ...l.folds, [key]: folded } };
}

/** Margin kept from the screen's edges, and the gap panels snap to between each other. */
export const EDGE = 12;
export const GAP = 8;
/** Panels never go under the top bar. */
export const TOP = 44;
/** Where panels first sit below the top bar. */
export const BELOW_BAR = 56;
/** Drag this close to an edge and the panel snaps to it. */
export const SNAP = 8;
/** However a panel is moved or the screen shrinks, this much of it stays reachable. */
const KEEP_VISIBLE = 48;

/** Store a rect against the sides it is nearest. */
export function anchorRect(r: Rect, vp: Viewport, h = r.h, visible = true, collapsed = false): PanelLayout {
  const cx = r.x + r.w / 2;
  const ax = cx < vp.w / 3 ? 'l' : cx > (vp.w * 2) / 3 ? 'r' : 'c';
  const ay = r.y + r.h / 2 < vp.h / 2 ? 't' : 'b';
  const dx = ax === 'l' ? r.x : ax === 'r' ? vp.w - r.x - r.w : cx - vp.w / 2;
  const dy = ay === 't' ? r.y : vp.h - r.y - r.h;
  return { ax, ay, dx: Math.round(dx), dy: Math.round(dy), w: Math.round(r.w), h: Math.round(h), visible, collapsed };
}

/**
 * How a stored layout sits on this screen, as CSS would place it: measured from its own
 * top or bottom, so a panel as tall as its content grows away from the side it is stored
 * against. Clamped so it stays reachable; the stored layout itself is never changed by this.
 */
export interface Box {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  /** Unset for a panel as tall as its content. */
  height?: number;
  maxHeight: number;
}

export function placeBox(l: PanelLayout, vp: Viewport, min: { w: number; h: number }): Box {
  const width = clamp(l.w, Math.min(min.w, vp.w - 2 * EDGE), vp.w - 2 * EDGE);
  const x = l.ax === 'l' ? l.dx : l.ax === 'r' ? vp.w - l.dx - width : vp.w / 2 + l.dx - width / 2;
  const left = clamp(x, KEEP_VISIBLE - width, vp.w - KEEP_VISIBLE);
  const sized = (avail: number) => (l.h > 0 ? Math.min(Math.max(min.h, l.h), avail) : undefined);
  if (l.ay === 't') {
    const top = clamp(l.dy, TOP, vp.h - KEEP_VISIBLE);
    const avail = Math.max(min.h, vp.h - top - EDGE);
    return { left, width, top, height: sized(avail), maxHeight: avail };
  }
  const bottom = clamp(l.dy, 0, vp.h - TOP - KEEP_VISIBLE);
  const avail = Math.max(min.h, vp.h - bottom - TOP);
  return { left, width, bottom, height: sized(avail), maxHeight: avail };
}

/** Snap a moved rect to the screen's margins and to other panels' edges. */
export function snapMove(r: Rect, others: Rect[], vp: Viewport, t = SNAP): Rect {
  const xs = [EDGE, vp.w - EDGE - r.w];
  const ys = [BELOW_BAR, vp.h - EDGE - r.h];
  for (const o of others) {
    xs.push(o.x + o.w + GAP, o.x - GAP - r.w, o.x, o.x + o.w - r.w);
    ys.push(o.y + o.h + GAP, o.y - GAP - r.h, o.y, o.y + o.h - r.h);
  }
  return {
    ...r,
    x: clamp(nearest(r.x, xs, t), KEEP_VISIBLE - r.w, vp.w - KEEP_VISIBLE),
    y: clamp(nearest(r.y, ys, t), TOP, vp.h - KEEP_VISIBLE),
  };
}

export type Edge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

/** Resize from an edge or corner by a pointer movement, keeping a minimum size and snapping the moved edges. */
export function resizeRect(start: Rect, edge: Edge, dx: number, dy: number, min: { w: number; h: number }, others: Rect[], vp: Viewport, t = SNAP): Rect {
  let left = start.x, right = start.x + start.w, top = start.y, bottom = start.y + start.h;
  const xs = [EDGE, vp.w - EDGE, ...others.flatMap((o) => [o.x - GAP, o.x + o.w + GAP, o.x, o.x + o.w])];
  const ys = [BELOW_BAR, vp.h - EDGE, ...others.flatMap((o) => [o.y - GAP, o.y + o.h + GAP, o.y, o.y + o.h])];
  if (edge.includes('e')) right = clamp(nearest(right + dx, xs, t), left + min.w, vp.w);
  if (edge.includes('w')) left = clamp(nearest(left + dx, xs, t), 0, right - min.w);
  if (edge.includes('s')) bottom = clamp(nearest(bottom + dy, ys, t), top + min.h, vp.h);
  if (edge.includes('n')) top = clamp(nearest(top + dy, ys, t), TOP, bottom - min.h);
  return { x: left, y: top, w: right - left, h: bottom - top };
}

function nearest(v: number, candidates: number[], t: number): number {
  let best = v, gap = t + 1e-9;
  for (const c of candidates) {
    const d = Math.abs(c - v);
    if (d <= gap) {
      gap = d;
      best = c;
    }
  }
  return best;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(Math.max(v, lo), Math.max(lo, hi));
}

/**
 * The saved layout's format: 2 since step 12's frame (Part 3), 3 since its selection panel (Part 4), so every
 * panel starts once in its new place.
 */
const FORMAT = 3;

/** The player's panel layout, saved in this browser. A panel never moved has no entry. */
export class LayoutStore {
  private panels: Record<string, PanelLayout> = {};

  constructor(private readonly storage: KeyValueStore | null, private readonly key = 'geometrica.layout') {
    try {
      const saved = JSON.parse(storage?.getItem(key) ?? '{}') as { v?: number; panels?: Record<string, PanelLayout> };
      if (saved.v === FORMAT && saved.panels) this.panels = saved.panels;
    } catch {
      this.panels = {};
    }
  }

  get(id: string): PanelLayout | undefined {
    const l = this.panels[id];
    return l ? { ...l } : undefined;
  }

  set(id: string, l: PanelLayout): void {
    this.panels[id] = { ...l };
    this.save();
  }

  /** Forget one panel's layout, or all of them: back to the defaults. */
  clear(id?: string): void {
    if (id) delete this.panels[id];
    else this.panels = {};
    this.save();
  }

  private save(): void {
    try {
      this.storage?.setItem(this.key, JSON.stringify({ v: FORMAT, panels: this.panels }));
    } catch {
      /* best-effort */
    }
  }
}
