import * as THREE from 'three';
import type { Command, Vec3, ViewAngles } from '../../shared/protocol';
import { pairStations } from '../../sim/instruments/projection';
import type { HeldInput } from '../debug/cameraRecorder';
import type { MoveGizmo } from '../render/overlays';
import type { GameView } from '../render/scene';
import type { ClientStore, Frame } from '../store';

const DRAG_PX = 5;
/** A right-click only counts as an order if it is quick; slower presses are camera intent. */
const CLICK_MS = 350;
/** PointerEvent.button → bit in PointerEvent.buttons. */
const BUTTON_BIT: Record<number, number> = { 0: 1, 1: 4, 2: 2 };
const INPUT_LOG_SIZE = 300;
/** Wheel events closer together than this are one burst in the input log. */
const WHEEL_BURST_GAP_MS = 250;

export interface InputLogEntry {
  t: number;
  type: string;
  detail?: string;
}

interface MoveMode {
  y0: number;
  center: Vec3;
  ground: Vec3;
  dy: number;
}

export interface ControlHooks {
  issue(cmd: Command): void;
  setSpeed(speed: number): void;
  togglePause(): void;
  stepSpeed(dir: 1 | -1): void;
  selectionChanged(): void;
  openHelp(): void;
  closeModal(): boolean;
  /** B: save the recent camera history for debugging. */
  markIncident(): void;
}

/**
 * Mouse and keyboard → selection, camera, and high-level orders.
 *   Left: select / box-select / confirm move.  Right-drag: orbit.  Right-click: order.
 *   Middle-drag or WASD: pan.  Wheel: zoom ship ↔ map.  M: 3D move (Shift = height).
 */
export class Controls {
  readonly selection = new Set<string>();
  selectedAnomaly: string | null = null;
  /** Ring buffer of raw input transitions — for diagnosing playtest glitches. */
  readonly inputLog: InputLogEntry[] = [];
  private move: MoveMode | null = null;
  /** Dragging on an anomaly swings its parallax pair to a new view. */
  private viewDrag: {
    anomalyId: string;
    unitIds: [string, string];
    base: ViewAngles;
    view: ViewAngles;
    center: Vec3;
    radius: number;
  } | null = null;
  private down: { button: number; x: number; y: number; t: number; dragged: boolean } | null = null;
  private readonly box: HTMLDivElement;
  private readonly readout: HTMLDivElement;
  private readonly keys = new Set<string>();
  private lastFrame: Frame | null = null;
  private pointer = { x: 0, y: 0 };
  /** The wheel burst being gathered into one input-log entry. */
  private wheelBurst: { t0: number; last: number; n: number; sum: number; maxAbs: number; mode: number; use: string } | null = null;
  private lastWheel = -Infinity;
  private viewport = '';

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly view: GameView,
    private readonly store: ClientStore,
    private readonly hooks: ControlHooks,
  ) {
    this.box = document.createElement('div');
    this.box.className = 'boxsel';
    document.body.appendChild(this.box);
    this.readout = document.createElement('div');
    this.readout.className = 'move-readout';
    document.body.appendChild(this.readout);
    this.view.rig.onEvent = (type, detail) => this.log(`camera ${type}`, detail);
    canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    window.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', (e) => this.onUp(e));
    // Any way a press can end without a pointerup must also end our drag state.
    window.addEventListener('pointercancel', () => this.release('pointercancel'));
    canvas.addEventListener('lostpointercapture', () => this.release('lostpointercapture'));
    // Windows middle-click autoscroll swallows the release; never let it start.
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 1) e.preventDefault();
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      // While swinging a pair's view the wheel rolls its baseline.
      if (this.viewDrag) {
        this.noteWheel(e, 'roll');
        this.viewDrag.view.roll += e.deltaY * 0.003;
        return;
      }
      // In move mode the wheel sets the height of the destination instead of zooming.
      if (this.move) {
        this.noteWheel(e, 'height');
        this.move.dy -= e.deltaY * Math.max(0.05, this.view.rig.distance * 0.0012);
        this.updateReadout();
        return;
      }
      this.noteWheel(e, 'zoom');
      this.view.rig.zoom(e.deltaY);
    }, { passive: false });
    canvas.addEventListener('dblclick', (e) => {
      const hit = this.pick(e.clientX, e.clientY);
      if (hit?.type === 'unit') this.focusUnits([hit.id], true, 'double-click');
      if (hit?.type === 'anomaly') this.focusAnomaly(hit.id, 'double-click');
    });
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      if (this.keys.delete(k)) this.log('keyup', k);
    });
    window.addEventListener('blur', () => this.resetHeld('window blur'));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.resetHeld('page hidden');
    });
  }

  private log(type: string, detail?: string, t = performance.now()): void {
    this.inputLog.push({ t: Math.round(t), type, detail });
    if (this.inputLog.length > INPUT_LOG_SIZE) this.inputLog.shift();
  }

  /** Wheel events are logged as bursts: how many, the total, the largest step, and what the wheel did. */
  private noteWheel(e: WheelEvent, use: string): void {
    const now = performance.now();
    this.lastWheel = now;
    const w = this.wheelBurst;
    if (w && w.use === use && now - w.last < WHEEL_BURST_GAP_MS) {
      w.n++;
      w.sum += e.deltaY;
      w.maxAbs = Math.max(w.maxAbs, Math.abs(e.deltaY));
      w.last = now;
      return;
    }
    this.flushWheel();
    this.wheelBurst = { t0: now, last: now, n: 1, sum: e.deltaY, maxAbs: Math.abs(e.deltaY), mode: e.deltaMode, use };
  }

  private flushWheel(): void {
    const w = this.wheelBurst;
    if (!w) return;
    this.wheelBurst = null;
    const mode = w.mode === 0 ? '' : ` (deltaMode ${w.mode})`;
    this.log('wheel', `${w.use}: ${w.n} events over ${Math.round(w.last - w.t0)} ms, total ${Math.round(w.sum)}, largest ${Math.round(w.maxAbs)}${mode}`, w.t0);
  }

  /** What the input layer believes is held right now — for the camera recorder. */
  heldInput(): HeldInput {
    return {
      keys: [...this.keys].join(''),
      button: this.down?.button ?? null,
      wheelAgoMs: Math.min(99_999, Math.round(performance.now() - this.lastWheel)),
    };
  }

  /** Drop every held key and button — used whenever focus may have taken a release event away. */
  private resetHeld(reason: string): void {
    if (this.keys.size > 0) this.log('keys cleared', `${[...this.keys].join('')} (${reason})`);
    this.keys.clear();
    this.release(reason);
  }

  private release(reason: string): void {
    this.viewDrag = null;
    if (!this.down) return;
    this.log('press released', `button ${this.down.button}${this.down.dragged ? ' dragging' : ''} (${reason})`);
    this.down = null;
    this.box.style.display = 'none';
  }

  /** Ghost stations shown while dragging a pair to a new view. */
  get viewGhost(): { center: Vec3; stations: [Vec3, Vec3] } | null {
    const d = this.viewDrag;
    if (!d) return null;
    return { center: d.center, stations: pairStations(d.center, d.radius, d.view) };
  }

  /** Move the pair at an anomaly to a view offset from its current one. */
  nudgeView(anomalyId: string, dAzimuth: number, dElevation: number, dRoll: number): void {
    const a = this.lastFrame?.anomalies.find((x) => x.id === anomalyId);
    if (!a?.pair) return;
    const v = a.pair.view;
    this.hooks.issue({
      type: 'positionPair',
      unitIds: a.pair.unitIds,
      anomalyId,
      view: { azimuth: v.azimuth + dAzimuth, elevation: Math.max(-1.4, Math.min(1.4, v.elevation + dElevation)), roll: v.roll + dRoll },
    });
  }

  /** Capture the live shadow at an anomaly, if its pair is on station. */
  capture(anomalyId: string | null): void {
    const a = this.lastFrame?.anomalies.find((x) => x.id === anomalyId);
    if (a?.pair?.phase === 'live') this.hooks.issue({ type: 'capture', anomalyId: a.id });
  }

  get gizmo(): MoveGizmo | null {
    if (!this.move) return null;
    const m = this.move;
    return { center: m.center, ground: m.ground, final: [m.ground[0], m.y0 + m.dy, m.ground[2]] };
  }

  /** Per-frame: keyboard panning and remembering the frame for picking. */
  tick(frame: Frame, dt: number): void {
    this.lastFrame = frame;
    if (this.wheelBurst && performance.now() - this.wheelBurst.last > WHEEL_BURST_GAP_MS) this.flushWheel();
    const size = `${this.canvas.clientWidth}×${this.canvas.clientHeight}`;
    if (size !== this.viewport) {
      if (this.viewport) this.log('viewport resized', `${this.viewport} → ${size}`);
      this.viewport = size;
    }
    const rig = this.view.rig;
    const speed = 600 * dt;
    if (this.keys.has('w')) rig.pan(0, speed);
    if (this.keys.has('s')) rig.pan(0, -speed);
    if (this.keys.has('a')) rig.pan(speed, 0);
    if (this.keys.has('d')) rig.pan(-speed, 0);
    if (this.keys.has('q')) rig.rotate(-240 * dt, 0);
    if (this.keys.has('e')) rig.rotate(240 * dt, 0);
  }

  // ---------------------------------------------------------------- selection

  select(ids: string[], additive = false): void {
    if (!additive) this.selection.clear();
    for (const id of ids) {
      if (additive && this.selection.has(id) && ids.length === 1) this.selection.delete(id);
      else this.selection.add(id);
    }
    this.hooks.selectionChanged();
  }

  selectAnomaly(id: string | null): void {
    this.selectedAnomaly = id;
    this.hooks.selectionChanged();
  }

  /** `why` names what asked for the focus, for the input log. */
  focusUnits(ids: string[], follow: boolean, why = 'focus'): void {
    const units = this.lastFrame?.units.filter((u) => ids.includes(u.id)) ?? [];
    if (units.length === 0) return;
    const c = new THREE.Vector3();
    for (const u of units) c.add(new THREE.Vector3(...u.ipos));
    c.multiplyScalar(1 / units.length);
    const spread = Math.max(...units.map((u) => c.distanceTo(new THREE.Vector3(...u.ipos))));
    const followId = follow && units.length === 1 ? units[0].id : null;
    this.view.rig.focus(c, Math.max(55, spread * 3 + 60), followId, why);
  }

  focusAnomaly(id: string, why = 'focus'): void {
    const a = this.lastFrame?.anomalies.find((x) => x.id === id);
    if (a) this.view.rig.focus(new THREE.Vector3(...a.pos), a.radius * 6, null, why);
  }

  private pick(clientX: number, clientY: number): { type: 'unit' | 'anomaly'; id: string } | null {
    const f = this.lastFrame;
    if (!f) return null;
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left, y = clientY - rect.top;
    let best: { type: 'unit' | 'anomaly'; id: string } | null = null;
    let bestD = Infinity;
    for (const u of f.units) {
      const s = this.view.toScreen(u.ipos);
      if (!s.visible) continue;
      const d = Math.hypot(s.x - x, s.y - y);
      const r = Math.max(16, this.view.screenRadius(u.ipos, 6));
      if (d < r && d < bestD) {
        best = { type: 'unit', id: u.id };
        bestD = d;
      }
    }
    if (best) return best;
    for (const a of f.anomalies) {
      const s = this.view.toScreen(a.pos);
      if (!s.visible) continue;
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < Math.max(22, this.view.screenRadius(a.pos, a.radius) * 1.1) && d < bestD) {
        best = { type: 'anomaly', id: a.id };
        bestD = d;
      }
    }
    return best;
  }

  // ---------------------------------------------------------------- orders

  /** Deploy every selected unit's instrument against an anomaly (scouts always work in pairs). */
  instrumentOrders(anomalyId: string, unitIds: string[]): Command[] {
    const units = this.lastFrame?.units ?? [];
    const chosen = units.filter((u) => unitIds.includes(u.id));
    const cmds: Command[] = [];
    for (const u of chosen) {
      if (u.kind === 'witness_frame') cmds.push({ type: 'scan', unitId: u.id, anomalyId });
      if (u.kind === 'flow_probe') cmds.push({ type: 'probe', unitId: u.id, anomalyId });
    }
    const scouts = chosen.filter((u) => u.kind === 'parallax_scout');
    if (scouts.length > 0) {
      const partner = scouts[1] ?? units.find((u) => u.kind === 'parallax_scout' && u.id !== scouts[0].id);
      if (partner) cmds.push({ type: 'projectionScan', unitIds: [scouts[0].id, partner.id], anomalyId });
    }
    return cmds;
  }

  private moveSelectionTo(target: Vec3): void {
    if (this.selection.size === 0) return;
    this.hooks.issue({ type: 'move', unitIds: [...this.selection], target });
  }

  private selectedCenter(): Vec3 | null {
    const units = this.lastFrame?.units.filter((u) => this.selection.has(u.id)) ?? [];
    if (units.length === 0) return null;
    const c = units.reduce<Vec3>((s, u) => [s[0] + u.ipos[0], s[1] + u.ipos[1], s[2] + u.ipos[2]], [0, 0, 0]);
    return [c[0] / units.length, c[1] / units.length, c[2] / units.length];
  }

  startMoveMode(): void {
    const c = this.selectedCenter();
    if (!c) return;
    this.move = { y0: c[1], center: c, ground: c, dy: 0 };
    this.updateMoveGround(this.pointer.x, this.pointer.y);
    this.updateReadout();
  }

  private endMoveMode(): void {
    this.move = null;
    this.readout.style.display = 'none';
  }

  /** Destination height next to the cursor while aiming a move. */
  private updateReadout(): void {
    const m = this.move;
    if (!m) {
      this.readout.style.display = 'none';
      return;
    }
    const y = m.y0 + m.dy;
    const sign = m.dy >= 0 ? '+' : '−';
    Object.assign(this.readout.style, { display: 'block', left: `${this.pointer.x + 18}px`, top: `${this.pointer.y + 14}px` });
    this.readout.textContent = `height ${Math.round(y)}  (${sign}${Math.abs(Math.round(m.dy))})`;
  }

  /** Z while aiming: put the destination at the selected anomaly's height. */
  private snapMoveHeight(): void {
    const m = this.move;
    const a = this.lastFrame?.anomalies.find((x) => x.id === this.selectedAnomaly);
    if (!m || !a) return;
    m.dy = a.pos[1] - m.y0;
    this.updateReadout();
  }

  private updateMoveGround(clientX: number, clientY: number): void {
    if (!this.move) return;
    const hit = this.view.rayToPlane(clientX, clientY, this.move.y0);
    if (hit) this.move.ground = [hit.x, this.move.y0, hit.z];
  }

  // ---------------------------------------------------------------- pointer

  private onDown(e: PointerEvent): void {
    if (this.down) this.release('new press');
    this.down = { button: e.button, x: e.clientX, y: e.clientY, t: performance.now(), dragged: false };
    this.log('down', `button ${e.button}`);
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* capture is best-effort */
    }
    if (e.button === 1) e.preventDefault();
    // Pressing on an anomaly that has a parallax pair starts a view drag.
    if (e.button === 0 && !this.move) {
      const hit = this.pick(e.clientX, e.clientY);
      const a = hit?.type === 'anomaly' ? this.lastFrame?.anomalies.find((x) => x.id === hit.id) : undefined;
      if (a?.pair) {
        this.viewDrag = { anomalyId: a.id, unitIds: a.pair.unitIds, base: { ...a.pair.view }, view: { ...a.pair.view }, center: a.pos, radius: a.radius };
      }
    }
  }

  private onMove(e: PointerEvent): void {
    const dx = e.clientX - this.pointer.x, dy = e.clientY - this.pointer.y;
    this.pointer = { x: e.clientX, y: e.clientY };
    if (this.move) {
      if (e.shiftKey) this.move.dy -= dy * Math.max(0.25, this.view.rig.distance * 0.004);
      else this.updateMoveGround(e.clientX, e.clientY);
      this.updateReadout();
    }
    const d = this.down;
    if (!d) return;
    // The browser says the button is no longer held: we missed its release. Stop dragging.
    if ((e.buttons & (BUTTON_BIT[d.button] ?? 0)) === 0) {
      this.release('button no longer held');
      return;
    }
    if (!d.dragged && Math.hypot(e.clientX - d.x, e.clientY - d.y) > DRAG_PX) d.dragged = true;
    if (!d.dragged) return;
    if (d.button === 2) this.view.rig.rotate(dx, dy);
    else if (d.button === 1) this.view.rig.pan(dx, dy);
    else if (d.button === 0 && this.viewDrag) {
      const v = this.viewDrag;
      v.view.azimuth = v.base.azimuth - (e.clientX - d.x) * 0.008;
      v.view.elevation = Math.max(-1.4, Math.min(1.4, v.base.elevation + (e.clientY - d.y) * 0.008));
    } else if (d.button === 0 && !this.move) {
      const x0 = Math.min(d.x, e.clientX), y0 = Math.min(d.y, e.clientY);
      Object.assign(this.box.style, {
        display: 'block',
        left: `${x0}px`,
        top: `${y0}px`,
        width: `${Math.abs(e.clientX - d.x)}px`,
        height: `${Math.abs(e.clientY - d.y)}px`,
      });
    }
  }

  private onUp(e: PointerEvent): void {
    const d = this.down;
    if (!d || d.button !== e.button) return;
    this.down = null;
    this.log('up', `button ${e.button}${d.dragged ? ' after drag' : ''}`);
    if (e.target !== this.canvas && !d.dragged) return; // clicks on HUD panels are theirs
    if (d.button === 0 && this.viewDrag) {
      const v = this.viewDrag;
      this.viewDrag = null;
      if (d.dragged || v.view.roll !== v.base.roll) {
        const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
        this.hooks.issue({
          type: 'positionPair',
          unitIds: v.unitIds,
          anomalyId: v.anomalyId,
          view: { azimuth: r4(v.view.azimuth), elevation: r4(v.view.elevation), roll: r4(v.view.roll) },
        });
        this.selectAnomaly(v.anomalyId);
        return;
      }
    }
    if (d.button === 0) {
      if (this.move) {
        const g = this.gizmo!;
        this.moveSelectionTo(g.final.map((x) => Math.round(x * 10) / 10) as Vec3);
        this.endMoveMode();
        return;
      }
      if (d.dragged) {
        this.box.style.display = 'none';
        const rect = this.canvas.getBoundingClientRect();
        const x0 = Math.min(d.x, e.clientX) - rect.left, x1 = Math.max(d.x, e.clientX) - rect.left;
        const y0 = Math.min(d.y, e.clientY) - rect.top, y1 = Math.max(d.y, e.clientY) - rect.top;
        const ids = (this.lastFrame?.units ?? [])
          .filter((u) => {
            const s = this.view.toScreen(u.ipos);
            return s.visible && s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1;
          })
          .map((u) => u.id);
        this.select(ids, e.shiftKey);
        return;
      }
      const hit = this.pick(e.clientX, e.clientY);
      if (hit?.type === 'unit') this.select([hit.id], e.shiftKey);
      else if (hit?.type === 'anomaly') this.selectAnomaly(hit.id);
      else if (!e.shiftKey) {
        this.select([]);
        this.selectAnomaly(null);
      }
      return;
    }
    if (d.button === 2 && !d.dragged) {
      if (performance.now() - d.t > CLICK_MS) {
        this.log('right press ignored', 'too slow for an order');
        return;
      }
      if (this.move) {
        this.endMoveMode();
        return;
      }
      const hit = this.pick(e.clientX, e.clientY);
      if (hit?.type === 'anomaly') {
        this.selectAnomaly(hit.id);
        for (const c of this.instrumentOrders(hit.id, [...this.selection])) this.hooks.issue(c);
        return;
      }
      const c = this.selectedCenter();
      if (c) {
        const p = this.view.rayToPlane(e.clientX, e.clientY, c[1]);
        if (p) this.moveSelectionTo([Math.round(p.x * 10) / 10, Math.round(c[1] * 10) / 10, Math.round(p.z * 10) / 10]);
      }
    }
  }

  // ---------------------------------------------------------------- keyboard

  private onKey(e: KeyboardEvent): void {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'q', 'e'].includes(k)) {
      if (!this.keys.has(k)) this.log('keydown', k);
      this.keys.add(k);
      return;
    }
    if (k === 'escape') this.resetHeld('escape');
    switch (k) {
      case 'm':
        if (this.move) this.endMoveMode();
        else this.startMoveMode();
        break;
      case 'escape':
        if (this.hooks.closeModal()) break;
        if (this.move) this.endMoveMode();
        else {
          this.select([]);
          this.selectAnomaly(null);
        }
        break;
      case 'f':
        if (this.selection.size > 0) this.focusUnits([...this.selection], this.selection.size === 1, 'F key');
        else if (this.selectedAnomaly) this.focusAnomaly(this.selectedAnomaly, 'F key');
        break;
      case 't':
        this.view.rig.topDown();
        break;
      case 'g':
        this.view.rig.sideOn();
        break;
      case 'r':
        this.view.rig.restore();
        break;
      case 'z':
        this.snapMoveHeight();
        break;
      case 'c':
        this.capture(this.selectedAnomaly);
        break;
      case 'x':
        if (this.selection.size > 0) this.hooks.issue({ type: 'stop', unitIds: [...this.selection] });
        break;
      case ' ':
        e.preventDefault();
        this.hooks.togglePause();
        break;
      case '=':
      case '+':
      case ']':
        this.hooks.stepSpeed(1);
        break;
      case '-':
      case '[':
        this.hooks.stepSpeed(-1);
        break;
      case 'b':
        this.flushWheel();
        this.log('marker', 'B pressed');
        this.hooks.markIncident();
        break;
      case 'h':
      case '?':
        this.hooks.openHelp();
        break;
      case 'tab': {
        e.preventDefault();
        const units = this.store.latest?.units ?? [];
        if (units.length === 0) break;
        const cur = units.findIndex((u) => this.selection.has(u.id));
        const next = units[(cur + 1) % units.length];
        this.select([next.id]);
        this.focusUnits([next.id], true, 'Tab');
        break;
      }
      default:
        if (k >= '1' && k <= '4') {
          const units = this.store.latest?.units ?? [];
          const u = units[Number(k) - 1];
          if (u) this.select([u.id], e.shiftKey);
        }
    }
  }
}
