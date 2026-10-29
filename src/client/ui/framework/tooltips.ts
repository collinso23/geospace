import { keymap } from '../../input/keymap';
import { settings } from './settings';

/**
 * Tooltips: every control has one, and so does every ship and anomaly in the view, so the
 * world and its many tasks read at a glance without opening menus. A control carries its
 * text in `data-tip` (binding tokens such as {key:capture} are filled when it shows, so it
 * follows the player's keys) or in a function given to `tip()`, for text that changes. The 3D
 * view asks a provider what is under the pointer. One element on the HUD layer, so it follows
 * the interface scale; the delay and an off switch are settings (Interface). Like every panel,
 * a tip says only what the player has earned: it is written from the same view the HUD shows.
 */

export type TipText = string | (() => string | null);

/** What a tip shows in the 3D view: `id` names the thing, so the tip restarts on a new one. */
export interface SceneTip {
  id: string;
  text: string;
}

const live = new WeakMap<Element, () => string | null>();

/** Give an element its tooltip: fixed text (binding tokens allowed), or a function for live text. */
export function tip<E extends HTMLElement>(el: E, text: TipText): E {
  if (typeof text === 'function') {
    live.set(el, text);
    el.dataset.tip = '';
  } else {
    live.delete(el);
    el.dataset.tip = text;
  }
  return el;
}

/** A button and its tooltip: the HUD makes every button this way, so none goes without one. */
export function button(cls: string, text: string, tipText: TipText): HTMLButtonElement {
  const b = document.createElement('button');
  if (cls) b.className = cls;
  if (text) b.textContent = text;
  return tip(b, tipText);
}

function textOf(el: Element): string | null {
  const fn = live.get(el);
  const raw = fn ? fn() : ((el as HTMLElement).dataset.tip ?? null);
  return raw ? keymap.fill(raw) : null;
}

/** Dev builds: name each visible button that has no tooltip, once. */
const warned = new Set<string>();
function audit(root: HTMLElement): void {
  for (const b of root.querySelectorAll<HTMLElement>('button')) {
    if (b.offsetParent === null || b.hasAttribute('data-tip')) continue;
    const label = b.textContent?.trim() || b.className || 'unnamed';
    if (warned.has(label)) continue;
    warned.add(label);
    console.warn(`[tooltips] a button without a tooltip: “${label}”`);
  }
}

export class Tooltips {
  private readonly el = document.createElement('div');
  /** What the pointer is over: a control, or `scene:<id>` for a thing in the view. */
  private key: Element | string | null = null;
  /** A control just pressed stays quiet until the pointer leaves it. */
  private quiet: Element | string | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private shown = false;
  private pointer = { x: 0, y: 0 };
  private scene: ((x: number, y: number) => SceneTip | null) | null = null;
  private busy: () => boolean = () => false;

  constructor(layer: HTMLElement, private readonly canvas: HTMLCanvasElement) {
    this.el.className = 'tooltip';
    layer.append(this.el);
    document.addEventListener('pointermove', (e) => this.onMove(e), true);
    document.addEventListener('pointerdown', () => {
      this.quiet = this.key;
      this.hide();
    }, true);
    // A wheel turn zooms or scrolls: the tip waits for the pointer to move again.
    window.addEventListener('wheel', () => {
      this.key = null;
      this.hide();
    }, { capture: true, passive: true });
    window.addEventListener('blur', () => this.hide());
    document.documentElement.addEventListener('pointerleave', () => {
      this.key = null;
      this.hide();
    });
    setInterval(() => this.refresh(), 250);
    if (import.meta.env.DEV) setInterval(() => audit(layer), 2000);
  }

  /** What the 3D view shows under the pointer, in words; null over empty space. */
  setScene(fn: (x: number, y: number) => SceneTip | null): void {
    this.scene = fn;
  }

  /** While this is true (a move being aimed, a view being swung), no tip shows. */
  setBusy(fn: () => boolean): void {
    this.busy = fn;
  }

  private onMove(e: PointerEvent): void {
    this.pointer = { x: e.clientX, y: e.clientY };
    // A held button is a drag: nothing shows, and the tip starts over once it ends.
    if (e.buttons !== 0) {
      this.key = null;
      this.hide();
      return;
    }
    const target = e.target as Element | null;
    let key: Element | string | null = null;
    if (target === this.canvas) {
      const s = this.scene?.(e.clientX, e.clientY);
      key = s ? `scene:${s.id}` : null;
    } else key = target?.closest?.('[data-tip]') ?? null;
    if (key !== this.key) {
      this.key = key;
      if (this.quiet !== key) this.quiet = null;
      this.hide();
      this.arm();
    } else if (this.shown) this.place();
  }

  private arm(): void {
    if (!this.key || this.key === this.quiet || !settings.flag('ui.tooltips') || this.busy()) return;
    this.timer = setTimeout(() => this.show(), settings.num('ui.tooltipDelay'));
  }

  private text(): string | null {
    const k = this.key;
    if (!k) return null;
    if (typeof k !== 'string') return k.isConnected ? textOf(k) : null;
    const s = this.scene?.(this.pointer.x, this.pointer.y);
    return s && `scene:${s.id}` === k ? s.text : null;
  }

  private show(): void {
    this.timer = null;
    const text = this.text();
    if (!text || this.busy()) return;
    this.el.textContent = text;
    this.el.classList.add('on');
    this.shown = true;
    this.place();
  }

  /** Live text keeps up while it shows; a control that went away takes its tip with it. */
  private refresh(): void {
    if (!this.shown) return;
    const text = this.busy() || !settings.flag('ui.tooltips') ? null : this.text();
    if (!text) return this.hide();
    if (this.el.textContent !== text) this.el.textContent = text;
    this.place();
  }

  /** Beside the pointer, in HUD units, flipped to stay on screen. */
  private place(): void {
    const s = settings.num('ui.scale');
    const w = this.el.offsetWidth, h = this.el.offsetHeight;
    const vw = window.innerWidth / s, vh = window.innerHeight / s;
    const px = this.pointer.x / s, py = this.pointer.y / s;
    let x = px + 14, y = py + 18;
    if (x + w > vw - 6) x = px - w - 10;
    if (y + h > vh - 6) y = py - h - 12;
    this.el.style.left = `${Math.max(4, x)}px`;
    this.el.style.top = `${Math.max(4, y)}px`;
  }

  private hide(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (!this.shown) return;
    this.shown = false;
    this.el.classList.remove('on');
  }
}
