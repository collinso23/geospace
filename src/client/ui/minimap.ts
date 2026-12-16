import * as THREE from 'three';
import { goneFromSpace, type Vec3 } from '../../shared/protocol';
import type { Controls } from '../input/controls';
import { keymap } from '../input/keymap';
import { KIND_CLIENT } from '../kinds';
import { SIGNAL_COLOR } from '../render/anomalies';
import { galaxyColor } from '../render/galaxies';
import { DEFAULT_ICON_SCALE, SELECTED_ICON, SHIP_ICON, sightingTone } from '../render/overlays';
import type { GameView } from '../render/scene';
import { AMBER, PALE } from '../render/soundings';
import { iconCanvas, type IconKind } from '../render/textures';
import type { ClientStore, Frame } from '../store';
import { CLOCK_COLOR, clockState, clockWords } from './clock';
import type { Panel } from './framework/panels';
import { tip } from './framework/tooltips';
import { fromMap, mapReach, toMap, type MapFrame } from './minimapFrame';

/** Room round the disc for the arrows toward other galaxies, in pixels. */
const MARGIN = 11;
/** An icon's size on the map, in pixels (a ship's at its kind's standard size). */
const ICON = 14;
const TAU = Math.PI * 2;
/** The four corners of the camera's view, to find what it sees across. */
const CORNERS: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const corner = new THREE.Vector3();

const rgba = (n: number, a = 1) => `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
const thousands = (x: number) => Math.round(x).toLocaleString('en-GB');

/** Each map icon tinted once per colour (the icons are white). */
const tinted = new Map<string, HTMLCanvasElement>();
function tintedIcon(kind: IconKind, color: number): HTMLCanvasElement {
  const key = `${kind}|${color}`;
  let c = tinted.get(key);
  if (!c) {
    const src = iconCanvas(kind);
    c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const g = c.getContext('2d')!;
    g.drawImage(src, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = rgba(color);
    g.fillRect(0, 0, c.width, c.height);
    tinted.set(key, c);
  }
  return c;
}

/** Something drawn that the pointer can name. */
interface Hit {
  x: number;
  y: number;
  r: number;
  text: string;
}

export interface MinimapDeps {
  store: ClientStore;
  controls: Controls;
  view: GameView;
}

/**
 * The minimap (step 12, Part 6): the galaxy in view from above, drawn each frame from the player's
 * own view only (what the snapshot carries, the rim soundings made, the rim's edge where the force
 * lab gives it). Ships by their kind's map icon, sightings tinted by their clock, signals' bearings,
 * what the camera sees, and an arrow toward each other galaxy; a stalk under each icon for its
 * height. It turns with the camera, its forward up. A click or a drag moves where the camera looks;
 * a right-click sends the selected ships there, at their height, as a right-click in space does.
 */
export class Minimap {
  private readonly canvas = document.createElement('canvas');
  private readonly g: CanvasRenderingContext2D;
  /** The frame last drawn, and its disc's radius, for the pointer. */
  private drawn: MapFrame | null = null;
  private radius = 0;
  private hits: Hit[] = [];
  private pointer: { x: number; y: number } | null = null;
  private dragging = false;

  constructor(panel: Panel, private readonly deps: MinimapDeps) {
    this.canvas.className = 'minimap-canvas';
    this.g = this.canvas.getContext('2d')!;
    panel.body.append(this.canvas);
    tip(this.canvas, () => this.tipText());
    this.canvas.addEventListener('pointerdown', (e) => this.press(e));
    this.canvas.addEventListener('pointermove', (e) => {
      this.pointer = this.local(e);
      if (!this.dragging) return;
      const at = this.across(this.pointer, true);
      if (at) this.deps.view.rig.lookAcross(at[0], at[1]);
    });
    const end = () => (this.dragging = false);
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
    this.canvas.addEventListener('pointerleave', () => (this.pointer = null));
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private press(e: PointerEvent): void {
    const at = this.across(this.local(e), false);
    if (!at) return;
    if (e.button === keymap.mouseButton('select')) {
      e.preventDefault();
      this.deps.view.rig.lookAcross(at[0], at[1]);
      this.dragging = true;
      try {
        // A drag keeps going outside the map (a pointer that can't be captured just stops at its edge).
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        /* no capture to be had */
      }
    } else if (e.button === keymap.mouseButton('order')) {
      e.preventDefault();
      this.deps.controls.orderAcross(at[0], at[1]);
    }
  }

  /** A pointer event's point on the canvas, in its own pixels (the HUD may be scaled). */
  private local(e: PointerEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    const k = r.width > 0 ? this.canvas.clientWidth / r.width : 1;
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k };
  }

  /** The point across under a point on the canvas: none outside the disc, or the disc's edge for a drag. */
  private across(p: { x: number; y: number }, clamp: boolean): [number, number] | null {
    const f = this.drawn;
    if (!f) return null;
    let { x, y } = p;
    const d = Math.hypot(x - f.cx, y - f.cy);
    if (d > this.radius) {
      if (!clamp && d > this.radius + MARGIN) return null;
      x = f.cx + ((x - f.cx) * this.radius) / d;
      y = f.cy + ((y - f.cy) * this.radius) / d;
    }
    return fromMap(f, x, y);
  }

  private tipText(): string {
    const p = this.pointer;
    let best: Hit | null = null;
    let bestD = Infinity;
    if (p)
      for (const h of this.hits) {
        const d = Math.hypot(h.x - p.x, h.y - p.y);
        if (d <= h.r + 3 && d < bestD) {
          best = h;
          bestD = d;
        }
      }
    return best?.text ?? 'The galaxy in view from above, turned as the camera faces · {Mouse:select} or drag: look there · {mouse:order}: send the selected ships there, at their height';
  }

  /** Each frame, while it shows. */
  draw(frame: Frame): void {
    const c = this.canvas;
    const { store, view, controls } = this.deps;
    const layout = store.inViewGalaxy?.layout ?? store.layout;
    if (!layout || !c.isConnected || c.offsetParent === null) return;
    const w = c.clientWidth, h = c.clientHeight;
    const R = Math.min(w, h) / 2 - MARGIN;
    if (R < 20) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (c.width !== pw || c.height !== ph) {
      c.width = pw;
      c.height = ph;
    }
    const g = this.g;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2;
    const rig = view.rig;
    const rims = [...store.rimSoundings.values()].filter((r) => store.inView(r.galaxy) && r.tick <= frame.tick);
    const sightings = frame.anomalies.filter((a) => !goneFromSpace(a));
    let far = Math.hypot(rig.target.x, rig.target.z);
    for (const u of frame.units) far = Math.max(far, Math.hypot(u.ipos[0], u.ipos[2]));
    for (const a of sightings) far = Math.max(far, Math.hypot(a.pos[0], a.pos[2]));
    for (const r of rims) far = Math.max(far, Math.hypot(r.at[0], r.at[2]));
    const reach = mapReach(layout.radius, far);
    const f: MapFrame = { cx, cy, scale: R / reach, yaw: rig.yaw };
    this.drawn = f;
    this.radius = R;
    const hits: Hit[] = [];

    // The disc, and inside it everything across.
    g.beginPath();
    g.arc(cx, cy, R + 3, 0, TAU);
    g.fillStyle = 'rgba(8, 12, 22, 0.78)';
    g.fill();
    g.strokeStyle = 'rgba(111, 134, 184, 0.35)';
    g.lineWidth = 1;
    g.stroke();
    g.save();
    g.clip();
    // Where sightings arrive (public, as the layout is), and the centre.
    g.setLineDash([3, 4]);
    g.strokeStyle = 'rgba(111, 134, 184, 0.3)';
    g.beginPath();
    g.arc(cx, cy, layout.radius * f.scale, 0, TAU);
    g.stroke();
    g.setLineDash([]);
    g.beginPath();
    g.moveTo(cx - 4, cy);
    g.lineTo(cx + 4, cy);
    g.moveTo(cx, cy - 4);
    g.lineTo(cx, cy + 4);
    g.stroke();
    // The rim where it is known: the force lab's edge, and the rim soundings made.
    if (view.edge) {
      g.strokeStyle = 'rgba(90, 120, 180, 0.75)';
      g.beginPath();
      g.arc(cx, cy, view.edge * f.scale, 0, TAU);
      g.stroke();
    }
    g.lineWidth = 2;
    for (const r of rims) {
      const [x, y] = toMap(f, r.at[0], r.at[2]);
      const len = Math.hypot(x - cx, y - cy) || 1;
      const tx = (-(y - cy) / len) * 6, ty = ((x - cx) / len) * 6;
      g.strokeStyle = rgba(r.thin ? AMBER : PALE, 0.9);
      g.beginPath();
      g.moveTo(x - tx, y - ty);
      g.lineTo(x + tx, y + ty);
      g.stroke();
      hits.push({ x, y, r: 6, text: `The rim begins here, ${thousands(r.begins)} from the centre${r.thin ? ' · a thin place' : ''}` });
    }
    // Signals: a bearing only, so a short dashed line the way it lies from the ship that hears it.
    const at = new Map(frame.units.map((u) => [u.id, u.ipos]));
    g.lineWidth = 1;
    g.setLineDash([3, 3]);
    for (const s of frame.signals) {
      const from = at.get(s.fromUnitId);
      const across = Math.hypot(s.bearing[0], s.bearing[2]);
      if (!from || across < 0.05) continue;
      const [x0, y0] = toMap(f, from[0], from[2]);
      const [x1, y1] = toMap(f, from[0] + s.bearing[0] / across, from[2] + s.bearing[2] / across);
      const d = Math.hypot(x1 - x0, y1 - y0) || 1;
      const len = 14 + 22 * Math.min(1, s.strength);
      g.strokeStyle = rgba(SIGNAL_COLOR, 0.75);
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x0 + ((x1 - x0) / d) * len, y0 + ((y1 - y0) / d) * len);
      g.stroke();
    }
    g.setLineDash([]);
    // What the camera sees: its view's corners met with the plane it looks at, or far off where they miss it.
    const cam = view.camera;
    const most = reach * 3;
    g.beginPath();
    CORNERS.forEach(([nx, ny], i) => {
      corner.set(nx, ny, 0.5).unproject(cam).sub(cam.position).normalize();
      const flat = Math.hypot(corner.x, corner.z) || 1e-6;
      let t = Math.abs(corner.y) > 1e-9 ? (rig.target.y - cam.position.y) / corner.y : Infinity;
      if (!(t > 0) || t * flat > most) t = most / flat;
      const [x, y] = toMap(f, cam.position.x + corner.x * t, cam.position.z + corner.z * t);
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    });
    g.closePath();
    g.fillStyle = 'rgba(255, 255, 255, 0.05)';
    g.fill();
    g.strokeStyle = 'rgba(230, 236, 255, 0.55)';
    g.stroke();
    const [tx, ty] = toMap(f, rig.target.x, rig.target.z);
    g.fillStyle = 'rgba(230, 236, 255, 0.7)';
    g.fillRect(tx - 1, ty - 1, 2, 2);
    // Sightings, tinted by their clock (the clock ring's colours), with the time left as an arc.
    for (const a of sightings) {
      const tone = a.clock ? CLOCK_COLOR[clockState(a.clock, a.fading)] : sightingTone(a);
      const [x, y] = this.stalk(f, a.pos, tone);
      g.drawImage(tintedIcon(a.state === 'classified' ? 'anomaly_classified' : 'anomaly', tone), x - ICON / 2, y - ICON / 2, ICON, ICON);
      if (a.clock) {
        g.strokeStyle = rgba(tone, 0.95);
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(x, y, ICON / 2 + 2, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0, Math.min(1, a.clock.left)));
        g.stroke();
      }
      if (a.id === controls.selectedAnomaly) {
        g.strokeStyle = rgba(SELECTED_ICON);
        g.lineWidth = 1;
        g.beginPath();
        g.arc(x, y, ICON / 2 + 5, 0, TAU);
        g.stroke();
      }
      hits.push({ x, y, r: ICON / 2, text: a.clock ? `${a.designation} · ${clockWords(a.clock, a.fading)}` : a.designation });
    }
    // Ships and structures, the selected drawn last (on top), in gold.
    const chosen = controls.selection;
    const ships = [...frame.units].sort((a, b) => Number(chosen.has(a.id)) - Number(chosen.has(b.id)));
    for (const u of ships) {
      const color = chosen.has(u.id) ? SELECTED_ICON : SHIP_ICON;
      const [x, y] = this.stalk(f, u.ipos, color);
      const size = (ICON * (KIND_CLIENT[u.kind].iconScale ?? DEFAULT_ICON_SCALE)) / DEFAULT_ICON_SCALE;
      g.drawImage(tintedIcon(u.kind, color), x - size / 2, y - size / 2, size, size);
      hits.push({ x, y, r: size / 2, text: u.name });
    }
    g.restore();

    // Toward each other galaxy (public, as its smudge in the sky is): an arrow on the disc's edge, in its colour.
    const here = store.inViewGalaxy;
    for (const other of store.galaxies) {
      if (!here || other.id === here.id) continue;
      const [ax, ay] = toMap({ cx: 0, cy: 0, scale: 1, yaw: f.yaw }, other.at[0] - here.at[0], other.at[2] - here.at[2]);
      const len = Math.hypot(ax, ay);
      if (len < 1e-6) continue;
      const ux = ax / len, uy = ay / len;
      const out = R + MARGIN - 1, base = R + 4;
      g.fillStyle = `#${galaxyColor(other.id).getHexString()}`;
      g.beginPath();
      g.moveTo(cx + ux * out, cy + uy * out);
      g.lineTo(cx + ux * base - uy * 5, cy + uy * base + ux * 5);
      g.lineTo(cx + ux * base + uy * 5, cy + uy * base - ux * 5);
      g.closePath();
      g.fill();
      hits.push({ x: cx + ux * (R + 7), y: cy + uy * (R + 7), r: 7, text: `Toward ${other.name}` });
    }
    this.hits = hits;
  }

  /** A thing's stalk, from its place on the plane up or down to its height (the same scale as across); its icon's point. */
  private stalk(f: MapFrame, p: Vec3, color: number): [number, number] {
    const [x, y] = toMap(f, p[0], p[2]);
    const rise = p[1] * f.scale;
    if (Math.abs(rise) < 1.5) return [x, y];
    const g = this.g;
    g.strokeStyle = rgba(color, 0.45);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x, y - rise);
    g.stroke();
    g.fillStyle = rgba(color, 0.6);
    g.fillRect(x - 1.5, y - 0.5, 3, 1);
    return [x, y - rise];
  }
}
