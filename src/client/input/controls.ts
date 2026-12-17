import * as THREE from 'three';
import { goneFromSpace, type Command, type Vec3 } from '../../shared/protocol';
import { DEFAULT_FORMATION, formationSlots, type FormationId } from '../../sim/formation';
import { UNIT_STATS } from '../../sim/units';
import { KIND_NAME, KINDS, takes } from '../../sim/kinds';
import { KIND_CLIENT } from '../kinds';
import type { HeldInput } from '../debug/cameraRecorder';
import type { MoveGizmo } from '../render/overlays';
import type { GameView } from '../render/scene';
import type { ClientStore, Frame } from '../store';
import { nextViewChoice, settings } from '../ui/framework/settings';
import { climbLabel, closestOnVertical } from './aim';
import { keyPanSpeed } from './camera';
import { pairFor } from './dispatch';
import { ControlGroups } from './groups';
import { ACTIONS, HELD, codeLabel, groupNumber, keymap, type Action, type MouseAction } from './keymap';
import { aOrAn } from '../../shared/words';

// Drag distance, the right-click order time and the group double-press time are settings
// (Mouse): see src/client/ui/framework/settings.ts.
/** PointerEvent.button → bit in PointerEvent.buttons. */
const BUTTON_BIT: Record<number, number> = { 0: 1, 1: 4, 2: 2, 3: 8, 4: 16 };
/** Two clicks of the focus button this close together are a double-click. */
const DOUBLE_CLICK_MS = 400;
const button = (a: MouseAction) => keymap.mouseButton(a);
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
  /** Shift held: the disc follows the cursor, showing where the ships would go. */
  preview?: boolean;
  /** The height-move button held during a preview: the spot across stays put and dragging sets height. */
  pinned?: boolean;
  /**
   * Where the pointer was when the wheel (or Z) last changed the height: the spot across stays
   * put, rising or falling straight up, until the pointer moves past the drag threshold.
   */
  held?: { x: number; y: number };
  /** A point being aimed for someone else (the force lab), not a move: no ships, a callback instead of an order. */
  pick?: { label: string; onPick(p: Vec3): void; crossing?: Crossing };
}

/**
 * A point that may be aimed in another galaxy (build order step 10c: a crossing ride): the galaxy it
 * starts in, where the disc starts there, and what the hint says with each galaxy in view.
 */
interface Crossing {
  home: string;
  from: Vec3;
  label(view: string): string;
}

interface Press {
  button: number;
  x: number;
  y: number;
  t: number;
  dragged: boolean;
  /** Taken by a Shift-move: its release is never a plain order, and its drag never turns the camera. */
  consumed?: boolean;
}

export interface ControlHooks {
  issue(cmd: Command): void;
  setSpeed(speed: number): void;
  togglePause(): void;
  stepSpeed(dir: 1 | -1): void;
  selectionChanged(): void;
  /** Tab with several things selected (ships, a sighting): the selection panel's focus moves to the next; false when it isn't that. */
  cycleFocus?(): boolean;
  openHelp(): void;
  openSettings(): void;
  openLogbook(): void;
  /** Show or hide a HUD panel. */
  togglePanel(id: string): void;
  toast(message: string, kind?: 'info' | 'error'): void;
  closeModal(): boolean;
  /** B: save the recent camera history for debugging. */
  markIncident(): void;
}

/**
 * Mouse and keyboard → selection, camera, and high-level orders. Keys and the mouse
 * modifiers come from the keymap and can be rebound; the mouse buttons are fixed:
 *   Left: select / box-select / confirm move; double: focus.
 *   Right-click: order (on a ship: follow it).  Right-drag: orbit.  Middle-drag: pan.
 *   Hold Shift: preview a move · right-drag sets its height, then aim again · right-click
 *   sends it (over an anomaly too) · let go of Shift to cancel.
 *   Wheel or the zoom keys: zoom ship ↔ map (while aiming a move the wheel raises or lowers the
 *   spot in place, as a height drag does).
 */
export class Controls {
  readonly selection = new Set<string>();
  /** How group moves place their ships. Only one formation exists yet; a picker comes with more. */
  formation: FormationId = DEFAULT_FORMATION;
  readonly groups = new ControlGroups();
  selectedAnomaly: string | null = null;
  /** Ring buffer of raw input transitions — for diagnosing playtest glitches. */
  readonly inputLog: InputLogEntry[] = [];
  private move: MoveMode | null = null;
  private down: Press | null = null;
  private readonly box: HTMLDivElement;
  private readonly readout: HTMLDivElement;
  /** Physical codes of held keys whose actions work while held. */
  private readonly keys = new Set<string>();
  private lastFrame: Frame | null = null;
  private pointer = { x: 0, y: 0 };
  /** The wheel burst being gathered into one input-log entry. */
  private wheelBurst: { t0: number; last: number; n: number; sum: number; maxAbs: number; mode: number; use: string } | null = null;
  private lastWheel = -Infinity;
  private viewport = '';
  private hadFocus = false;
  private lastGroupTap = { n: 0, t: 0 };
  private lastClick: { button: number; t: number; x: number; y: number } | null = null;
  private overCanvas = false;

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
    // No press in space starts the browser's own drag behaviour: Windows middle-click autoscroll
    // (it swallows the release) or a text selection sweeping across the HUD. Blocking that also
    // keeps the focus where it was, so let go of any field being typed in.
    canvas.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const active = document.activeElement as HTMLElement | null;
      if (active && active !== document.body) active.blur();
    });
    // A clicked button gives the focus back: the keys belong to the game, and a key pressed while a button
    // held it drew the browser's focus ring there, so a tab clicked earlier looked chosen (step 12's playtest).
    window.addEventListener('click', (e) => {
      const b = (e.target as Element | null)?.closest?.('button');
      if (b && document.activeElement === b) b.blur();
    }, true);
    // A browser menu opening on a right-button release takes the keyboard, and keys held at
    // that moment never see their release: WASD stuck and the camera kept panning. No menu
    // anywhere in the game, except in text fields.
    window.addEventListener('contextmenu', (e) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      e.preventDefault();
      if (t !== canvas) this.log('context menu blocked', t?.className || t?.tagName || '?');
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      // In move mode the wheel sets the height of the destination instead of zooming.
      if (this.move) {
        this.noteWheel(e, 'height');
        // Shift + wheel arrives as horizontal scroll in some browsers.
        this.move.dy -= (e.deltaY || e.deltaX) * Math.max(0.05, this.view.rig.distance * 0.0012);
        // The spot across stays where it is and rises or falls straight up, as a height drag does.
        this.holdSpot();
        this.updateReadout();
        return;
      }
      this.noteWheel(e, 'zoom');
      this.view.rig.zoom(e.deltaY * settings.num('camera.zoomSpeed') * (settings.flag('camera.invertZoom') ? -1 : 1));
    }, { passive: false });
    // Back and forward navigate away from the page, unless they are bound to a key action.
    const navButton = (e: MouseEvent) => {
      if ((e.button === 3 || e.button === 4) && keymap.action(`Mouse${e.button}`)) e.preventDefault();
    };
    window.addEventListener('mousedown', navButton);
    window.addEventListener('mouseup', navButton);
    window.addEventListener('pointerup', navButton);
    // The modifiers held, as the last key or pointer event had them: an order given holding the queue
    // modifier is queued (step 11's playtest; main.ts issue).
    for (const type of ['keydown', 'keyup', 'pointerdown', 'pointermove', 'pointerup'] as const)
      window.addEventListener(type, (e) => (this.mods = { ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey }), true);
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('keyup', (e) => {
      if (e.key === keymap.pointerModifier('movePreview') && this.move?.preview) this.endMoveMode();
      if (this.keys.delete(e.code)) this.log('keyup', codeLabel(e.code));
    });
    window.addEventListener('blur', () => {
      this.mods = { ctrlKey: false, shiftKey: false, altKey: false };
      this.resetHeld('window blur');
    });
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
      keys: [...this.keys].map(codeLabel).join(''),
      button: this.down?.button ?? null,
      wheelAgoMs: Math.min(99_999, Math.round(performance.now() - this.lastWheel)),
    };
  }

  /** Drop every held key and button — used whenever focus may have taken a release event away. */
  private resetHeld(reason: string): void {
    if (this.keys.size > 0) this.log('keys cleared', `${[...this.keys].map(codeLabel).join('')} (${reason})`);
    this.keys.clear();
    // Shift's release may have been missed too: a Shift-move can't be trusted any more.
    if (this.move?.preview) this.endMoveMode();
    this.release(reason);
  }

  private release(reason: string): void {
    // A height drag can't outlive its press. (A Shift-move between presses can: Shift ends it.)
    if (this.move?.pinned) this.endMoveMode();
    if (!this.down) return;
    this.log('press released', `button ${this.down.button}${this.down.dragged ? ' dragging' : ''} (${reason})`);
    this.down = null;
    this.box.style.display = 'none';
  }

  /** True while the height-move button is held in a Shift-move, choosing its height. */
  get heightDrag(): boolean {
    return !!this.move?.pinned;
  }

  /** True while Shift previews a move. */
  get shiftPreview(): boolean {
    return !!this.move?.preview;
  }

  /** The ship or anomaly under the pointer, for its tooltip. */
  hover(clientX: number, clientY: number): { type: 'unit' | 'anomaly'; id: string } | null {
    return this.pick(clientX, clientY);
  }

  /** Busy with the pointer: a press, a move being aimed, or a view being swung. */
  get busy(): boolean {
    return !!this.down || !!this.move;
  }

  /**
   * The move preview. It is drawn from where the ships are now, so a ship already flying
   * carries it along; the destination itself only moves with the mouse.
   */
  get gizmo(): MoveGizmo | null {
    const m = this.move;
    if (!m) return null;
    const c = m.pick ? m.center : (this.selectedCenter() ?? m.center);
    const final: Vec3 = [m.ground[0], m.y0 + m.dy, m.ground[2]];
    return { center: c, ground: [m.ground[0], c[1], m.ground[2]], final, slots: m.pick ? [] : this.slotsFor(final) };
  }

  /** The selected ships, in the order an order names them; not those docked (build order step 10b), which are out of the scene. */
  private selectedUnits() {
    const units = this.lastFrame?.units ?? [];
    return [...this.selection].flatMap((id) => units.filter((u) => u.id === id));
  }

  /**
   * Where each selected ship would end up: the formation the sim will use, run on the same
   * view of the fleet (each other ship's resting place is in its order).
   */
  private slotsFor(target: Vec3): { from: Vec3; to: Vec3 }[] {
    const ships = this.selectedUnits();
    const others = (this.lastFrame?.units ?? []).filter((u) => !this.selection.has(u.id));
    const slots = formationSlots(this.formation, {
      ships: ships.map((u) => ({ id: u.id, pos: u.pos, radius: UNIT_STATS[u.kind].radius })),
      target,
      others: others.map((u) => ({ pos: u.order?.restAt ?? u.pos, radius: UNIT_STATS[u.kind].radius })),
    });
    return ships.map((u, i) => ({ from: u.ipos, to: slots[i] }));
  }

  /** Per-frame: keyboard panning and remembering the frame for picking. */
  tick(frame: Frame, dt: number): void {
    this.lastFrame = frame;
    // Something took the keyboard without a blur event: nothing we think is held can be trusted.
    // Only on the change, in case an embedding browser never reports focus at all.
    const focused = document.hasFocus();
    if (this.hadFocus && !focused) this.resetHeld('page lost focus');
    this.hadFocus = focused;
    if (this.wheelBurst && performance.now() - this.wheelBurst.last > WHEEL_BURST_GAP_MS) this.flushWheel();
    const size = `${this.canvas.clientWidth}×${this.canvas.clientHeight}`;
    if (size !== this.viewport) {
      if (this.viewport) this.log('viewport resized', `${this.viewport} → ${size}`);
      this.viewport = size;
    }
    const rig = this.view.rig;
    // World units this frame: grows with the square root of the distance (see keyPanSpeed).
    const step = keyPanSpeed(rig.distance) * dt * settings.num('camera.panSpeed');
    const turn = 240 * dt * settings.num('camera.turnSpeed');
    // About 2.5× closer or farther per second held, at zoom speed 1.
    const zoom = 760 * dt * settings.num('camera.zoomSpeed');
    const held = (a: Action) => keymap.keysFor(a).some((code) => this.keys.has(code));
    if (held('panForward')) rig.panWorld(0, step);
    if (held('panBack')) rig.panWorld(0, -step);
    if (held('panLeft')) rig.panWorld(-step, 0);
    if (held('panRight')) rig.panWorld(step, 0);
    if (held('rise')) rig.liftWorld(step);
    if (held('sink')) rig.liftWorld(-step);
    if (held('turnLeft')) rig.rotate(-turn, 0);
    if (held('turnRight')) rig.rotate(turn, 0);
    if (held('zoomIn')) rig.zoom(-zoom);
    if (held('zoomOut')) rig.zoom(zoom);
    // A moving group's readout keeps up with it, even while the mouse is still.
    if (this.move) this.updateReadout();
  }

  /** Turn the camera with the mouse, at the player's speed and with their inversions. */
  private orbit(dx: number, dy: number): void {
    const k = settings.num('camera.orbitSpeed');
    this.view.rig.rotate(dx * k * (settings.flag('camera.invertOrbitX') ? -1 : 1), dy * k * (settings.flag('camera.invertOrbitY') ? -1 : 1));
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

  /** Rides with the sighting, as with one ship: they drift and fall. One in another galaxy is put in view first. */
  focusAnomaly(id: string, why = 'focus'): void {
    let a = this.lastFrame?.anomalies.find((x) => x.id === id);
    if (!a) {
      const far = this.store.latest?.anomalies.find((x) => x.id === id);
      if (!far || this.store.inView(far.galaxy)) return;
      this.showGalaxy(this.store.frameOf(far.galaxy), 'none', why);
      this.selectAnomaly(id);
      a = far;
    }
    this.view.rig.focus(new THREE.Vector3(...a.pos), a.radius * 6, goneFromSpace(a) ? null : id, why);
  }

  // ---------------------------------------------------------------- galaxies (build order step 10c)

  /** The last stop the switcher's key went to: a galaxy, or 'travellers'. */
  private viewStop: string | null = null;

  /**
   * Put a galaxy in view: only it and the gap beyond its rim are drawn, picked and ordered in, so
   * the selection goes (its ships may be elsewhere). A ride being aimed carries on, its point now
   * chosen in this galaxy (a crossing). The camera goes to the galaxy's ships, or its middle, unless
   * `focus` is 'none'.
   */
  showGalaxy(id: string, focus: 'ships' | 'none' = 'ships', why = 'galaxy'): void {
    if (!this.store.galaxies.some((g) => g.id === id)) return;
    this.viewStop = id;
    if (id !== this.store.galaxyInView) {
      this.store.setGalaxyInView(id);
      this.select([]);
      this.selectAnomaly(null);
      this.beamPick = null;
      const crossing = this.move?.pick?.crossing;
      if (this.move && crossing) {
        const from = (id === crossing.home ? [...crossing.from] : [0, 0, 0]) as Vec3;
        Object.assign(this.move, { y0: from[1], center: from, ground: from, dy: 0 });
        this.move.pick!.label = crossing.label(id);
        this.updateMoveGround(this.pointer.x, this.pointer.y);
        this.updateReadout();
      } else if (this.move) this.endMoveMode();
    }
    if (focus === 'none') return;
    const ships = (this.store.latest?.units ?? []).filter((u) => !u.dockedIn && (u.galaxy ?? this.store.sectorId) === id);
    if (ships.length) this.focusAt(ships.map((u) => u.pos), null, 170, why);
    else this.focusAt([[0, 0, 0]], null, 900, why);
  }

  /** The ships in the gap beyond a galaxy: that galaxy in view and the camera on them. False if there are none. */
  showTravellers(why = 'travellers'): boolean {
    const away = (this.store.latest?.units ?? []).filter((u) => !u.dockedIn && u.galaxy?.endsWith(':gap'));
    if (!away.length) return false;
    const frame = this.store.frameOf(away[0].galaxy);
    const here = away.filter((u) => this.store.frameOf(u.galaxy) === frame);
    this.showGalaxy(frame, 'none', why);
    this.viewStop = 'travellers';
    this.focusAt(here.map((u) => u.pos), here.length === 1 ? here[0].id : null, 55, why);
    return true;
  }

  /** A ship wherever it is: its galaxy in view, the ship selected, the camera on it (following it if `follow`). */
  goToUnit(id: string, follow: boolean, why = 'go to'): void {
    const units = this.store.latest?.units ?? [];
    const u = units.find((x) => x.id === id);
    if (!u) return;
    const lead = (u.dockedIn && units.find((x) => x.id === u.dockedIn)) || u;
    this.showGalaxy(this.store.frameOf(u.galaxy), 'none', why);
    this.select([id]);
    this.focusAt([lead.pos], follow ? lead.id : null, 55, why);
  }

  /** The switcher's key: each galaxy in turn, then the ships in the gap if any are there. */
  nextGalaxy(): void {
    const stops = this.store.galaxies.map((g) => g.id);
    if (stops.length < 2) {
      this.hooks.toast('There is only one galaxy here.');
      return;
    }
    if ((this.store.latest?.units ?? []).some((u) => !u.dockedIn && u.galaxy?.endsWith(':gap'))) stops.push('travellers');
    const cur = stops.indexOf(this.viewStop ?? this.store.galaxyInView);
    const next = stops[(cur + 1) % stops.length];
    if (next === 'travellers') this.showTravellers('key');
    else this.showGalaxy(next, 'ships', 'key');
    this.hooks.toast(next === 'travellers' ? 'The ships in the gap.' : `In view: ${this.store.placeName(next)}.`);
  }

  /** The camera on these points (seen whole), following one ship if `followId`. */
  private focusAt(points: Vec3[], followId: string | null, least: number, why: string): void {
    const c = new THREE.Vector3();
    for (const p of points) c.add(new THREE.Vector3(...p));
    c.multiplyScalar(1 / points.length);
    const spread = Math.max(...points.map((p) => c.distanceTo(new THREE.Vector3(...p))));
    this.view.rig.focus(c, Math.max(least, spread * 3 + 60), followId, why);
  }

  /** A place with nothing to follow there (a fix on something unseen), seen whole with its error round it. */
  focusPoint(pos: Vec3, radius: number, why = 'focus'): void {
    this.view.rig.focus(new THREE.Vector3(...pos), Math.max(150, radius * 3), null, why);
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
    // Whichever is nearest the click: a ship doesn't win over a sighting just for being a ship (the
    // step 10 playtest: zoomed far out, a click on a sighting picked the Gravimeter at work beside it).
    for (const a of f.anomalies) {
      if (goneFromSpace(a)) continue; // gone from space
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

  /**
   * Deploy these units' instruments against an anomaly. Scouts work in pairs: a lone scout
   * takes the nearest idle partner, never a busy one (see dispatch.ts).
   */
  /** A Tender whose Narrow was pressed with no ship to beam to: the next ship right-clicked gets the beam. */
  beamPick: string | null = null;
  /** A Tender waiting for the ship to transfer with (build order step 11b). */
  transferPick: string | null = null;

  /** The selected Mothership, else the fleet's (build order step 10b). */
  private mothership() {
    const units = this.lastFrame?.units ?? [];
    return this.selectedUnits().find((u) => KINDS[u.kind].home) ?? units.find((u) => KINDS[u.kind].home);
  }

  /** The ride (build order steps 10b and 10c): with a sighting selected, aim where the pair goes; it comes to rest at the point clicked. */
  startRide(mothershipId: string): void {
    const an = this.lastFrame?.anomalies.find((a) => a.id === this.selectedAnomaly);
    if (!an) {
      this.hooks.toast('Select the sighting to ride first: one you have weighed below zero.', 'error');
      return;
    }
    // With another galaxy put in view while aiming, the point is there: the ride crosses (build order step 10c).
    const home = this.store.galaxyInView;
    const more = this.store.galaxies.length > 1;
    const label = (view: string) =>
      view === home
        ? `Ride ${an.designation}: click where to go (it flips by itself and comes to rest there)${more ? ' · {key:nextGalaxy}: aim in another galaxy' : ''}`
        : `Ride ${an.designation} across to ${this.store.placeName(view)}: click where to go there (it crosses, flips by itself and comes to rest there) · {key:nextGalaxy}: another galaxy`;
    this.aimPoint({
      from: an.pos,
      label: label(home),
      crossing: { home, from: [...an.pos] as Vec3, label },
      onPick: (p) => {
        const view = this.store.galaxyInView;
        this.hooks.issue({ type: 'ride', unitId: mothershipId, anomalyId: an.id, target: p, ...(view !== home ? { galaxy: view } : {}) });
      },
    });
  }

  /**
   * Docking (build order step 10b): the selected ships dock in the Mothership (`mothershipId`, else
   * the nearest); any selected that are docked already undock.
   */
  dockSelected(mothershipId?: string): void {
    // Only in the galaxy in view (build order step 10c): a Mothership elsewhere is out of reach.
    const units = (this.store.latest?.units ?? []).filter((u) => this.store.inView(u.galaxy));
    // Every ship that docks: not the home, and not a structure (build order step 11c, Part 1).
    const chosen = units.filter((u) => this.selection.has(u.id) && (u.dockedIn ? takes(u, 'undock') : takes(u, 'dock')));
    if (!chosen.length) {
      this.hooks.toast('Select ships to dock (on their cards, docked ones to undock).', 'error');
      return;
    }
    const docked = chosen.filter((u) => u.dockedIn);
    if (docked.length) this.hooks.issue({ type: 'undock', unitIds: docked.map((u) => u.id) });
    const free = chosen.filter((u) => !u.dockedIn);
    if (!free.length) return;
    const homes = units.filter((u) => KINDS[u.kind].home && !u.dockedIn);
    const c = free.reduce<Vec3>((s, u) => [s[0] + u.pos[0] / free.length, s[1] + u.pos[1] / free.length, s[2] + u.pos[2] / free.length], [0, 0, 0]);
    const home = mothershipId ? homes.find((u) => u.id === mothershipId) : homes.sort((a, b) => Math.hypot(a.pos[0] - c[0], a.pos[1] - c[1], a.pos[2] - c[2]) - Math.hypot(b.pos[0] - c[0], b.pos[1] - c[1], b.pos[2] - c[2]))[0];
    if (!home) {
      this.hooks.toast(`There is no ${KIND_NAME.mothership} to dock in.`, 'error');
      return;
    }
    this.hooks.issue({ type: 'dock', unitIds: free.map((u) => u.id), mothershipId: home.id });
  }

  /**
   * The Gravimeter's rim sounding (build order step 10b): aim the way out to sound, from the centre
   * through the point clicked.
   */
  startRimSounding(gravimeterId: string): void {
    const g = this.lastFrame?.units.find((u) => u.id === gravimeterId);
    if (!g) return;
    this.aimPoint({
      from: g.ipos,
      label: 'Sound the rim: click the way to go, out from the centre through there',
      onPick: (p) => this.hooks.issue({ type: 'soundRim', unitId: gravimeterId, ...(Math.hypot(...p) > 1 ? { direction: p } : {}) }),
    });
  }

  /**
   * The Anchor's tow (build order step 10b): aim where to take the sighting it is with (or, if it is
   * with none, the selected one). With another sighting selected, the tow puts it in orbit round that
   * one, as far out as the click is from it. A structure in place (step 11's playtest), selected with
   * the Anchor or the one it already holds, is towed the same way.
   */
  startTow(anchorId: string): void {
    const frame = this.lastFrame;
    const anchor = frame?.units.find((u) => u.id === anchorId);
    const o = anchor?.order;
    const holding = o && (o.type === 'stabilize' || o.type === 'tow') ? o : undefined;
    const structure = frame?.units.find((u) => u.id === holding?.targetId) ?? this.selectedUnits().find((u) => u.placed && !u.dockedIn && KINDS[u.kind].category === 'structure');
    if (anchor && structure) {
      const core = this.selectedAnomaly ? frame?.anomalies.find((a) => a.id === this.selectedAnomaly) : undefined;
      this.aimPoint({
        from: core ? core.pos : structure.ipos,
        label: core ? `Tow ${structure.name} into orbit round ${core.designation}: click how far out` : `Tow ${structure.name}: click where to take it`,
        onPick: (p) => this.hooks.issue({ type: 'tow', unitId: anchorId, structureId: structure.id, target: p, ...(core ? { orbit: core.id } : {}) }),
      });
      return;
    }
    const withId = holding?.anomalyId;
    const towed = withId ?? this.selectedAnomaly ?? undefined;
    const an = frame?.anomalies.find((a) => a.id === towed);
    if (!anchor || !an || !towed) {
      this.hooks.toast(`Send the ${KIND_NAME.anchor} to a sighting first (or select one, or a structure in place with it): it tows that one.`, 'error');
      return;
    }
    const coreId = withId && this.selectedAnomaly && this.selectedAnomaly !== withId ? this.selectedAnomaly : undefined;
    const core = coreId ? frame?.anomalies.find((a) => a.id === coreId) : undefined;
    this.aimPoint({
      from: core ? core.pos : an.pos,
      label: core ? `Tow ${an.designation} into orbit round ${core.designation}: click how far out` : `Tow ${an.designation}: click where to take it`,
      onPick: (p) => this.hooks.issue({ type: 'tow', unitId: anchorId, anomalyId: towed, target: p, ...(core ? { orbit: core.id } : {}) }),
    });
  }

  /** The modifiers last seen held (any key or pointer event). */
  private mods = { ctrlKey: false, shiftKey: false, altKey: false };

  /** Whether the queue modifier is held: an order given now waits its turn (step 11's playtest). */
  queueHeld(): boolean {
    return keymap.pointerHeld('queue', this.mods);
  }

  awaitBeamTarget(tenderId: string | null): void {
    this.beamPick = tenderId;
  }

  /** Follow, from the command card (step 12, Part 3): the selected ships follow the ship clicked next. */
  followPick = false;

  startFollow(): void {
    if (!this.selectedUnits().some((u) => takes(u, 'follow'))) {
      this.hooks.toast('Select ships first: they follow the ship you click next.', 'error');
      return;
    }
    this.beamPick = null;
    this.transferPick = null;
    this.followPick = true;
  }

  /**
   * The Tender's transfer (build order step 11b; its card's button or the Transfer key): with another
   * ship selected, transfer with it; otherwise the next ship right-clicked is the one.
   */
  startTransfer(tenderId: string): void {
    const tender = this.lastFrame?.units.find((u) => u.id === tenderId);
    if (!tender) return;
    this.beamPick = null;
    this.transferPick = null;
    const target = [...this.selection].find((id) => id !== tenderId);
    if (target) {
      this.hooks.issue({ type: 'transfer', unitId: tenderId, targetId: target });
      return;
    }
    this.transferPick = tenderId;
    this.hooks.toast(keymap.fill(`Right-click the ship ${tender.name} should transfer with ({key:clear} cancels).`));
  }

  /**
   * Right-click on a ship. A Tender waiting for a narrow target beams to it. Otherwise each
   * selected Tender on Narrow switches its beam to it, and the other selected ships follow it.
   */
  private orderAtShip(id: string): void {
    const transfer = this.transferPick;
    if (transfer) {
      this.transferPick = null;
      if (transfer !== id) this.hooks.issue({ type: 'transfer', unitId: transfer, targetId: id });
      return;
    }
    const waiting = this.beamPick;
    if (waiting) {
      this.beamPick = null;
      if (waiting !== id) this.hooks.issue({ type: 'beam', unitId: waiting, mode: 'narrow', targetId: id });
      return;
    }
    const chosen = this.selectedUnits().filter((u) => u.id !== id);
    const beaming = chosen.filter((u) => u.kind === 'tender' && u.beam?.mode === 'narrow');
    for (const t of beaming) this.hooks.issue({ type: 'beam', unitId: t.id, mode: 'narrow', targetId: id });
    const followers = chosen.filter((u) => !beaming.includes(u)).map((u) => u.id);
    if (followers.length) this.hooks.issue({ type: 'follow', unitIds: followers, targetId: id, formation: this.formation });
  }

  instrumentOrders(anomalyId: string, unitIds: string[]): Command[] {
    const units = this.lastFrame?.units ?? [];
    const at = this.lastFrame?.anomalies.find((a) => a.id === anomalyId)?.pos;
    const chosen = units.filter((u) => unitIds.includes(u.id));
    const cmds: Command[] = [];
    for (const u of chosen) {
      // Each kind's own (build order step 11c, Part 1: its file in src/client/kinds/).
      const deploy = KIND_CLIENT[u.kind].deploy;
      if (deploy) cmds.push({ type: deploy, unitId: u.id, anomalyId });
    }
    if (at && chosen.some((u) => u.kind === 'parallax_scout')) {
      const pair = pairFor(at, units, new Set(unitIds)).ids;
      if (pair.length === 2) cmds.push({ type: 'projectionScan', unitIds: [pair[0], pair[1]], anomalyId });
    }
    return cmds;
  }

  private moveSelectionTo(target: Vec3): void {
    const unitIds = this.selectedUnits().map((u) => u.id);
    if (unitIds.length === 0) return;
    this.hooks.issue({ type: 'move', unitIds, target, formation: this.formation });
  }

  /** The minimap's right-click (step 12, Part 6): the selected ships go to this point across, at their height, as a right-click in space sends them. */
  orderAcross(x: number, z: number): void {
    this.beamPick = null;
    this.transferPick = null;
    const c = this.selectedCenter();
    if (!c) return;
    this.log('minimap', `move to ${Math.round(x)}, ${Math.round(z)}`);
    this.moveSelectionTo([Math.round(x * 10) / 10, Math.round(c[1] * 10) / 10, Math.round(z * 10) / 10]);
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

  /**
   * Aim a point for someone else (the force lab's Place and Push): M mode from `from`, with no
   * ships. The disc follows the cursor at that height; the wheel or a modifier drag sets height and
   * Z matches the selected anomaly's; a left click picks (`onPick`), a right click or Esc cancels.
   */
  aimPoint(opts: { from: Vec3; label: string; onPick(p: Vec3): void; crossing?: Crossing }): void {
    const from = [...opts.from] as Vec3;
    this.move = { y0: from[1], center: from, ground: from, dy: 0, pick: { label: opts.label, onPick: opts.onPick, ...(opts.crossing ? { crossing: opts.crossing } : {}) } };
    this.updateMoveGround(this.pointer.x, this.pointer.y);
    this.updateReadout();
  }

  /** What a point aimed for someone else is for (the hint shows it), or null. */
  get aimLabel(): string | null {
    return this.move?.pick?.label ?? null;
  }

  /** Shift held over the view with ships selected: show the move disc under the cursor. */
  private startShiftPreview(): void {
    const c = this.selectedCenter();
    if (!c) return;
    this.move = { y0: c[1], center: c, ground: c, dy: 0, preview: true };
    this.updateMoveGround(this.pointer.x, this.pointer.y);
    this.updateReadout();
  }

  /** Shift + right-press before any preview showed: start one, pinned at the spot under the cursor. */
  private startHeightMove(clientX: number, clientY: number): void {
    const c = this.selectedCenter();
    const g = c ? this.view.rayToPlane(clientX, clientY, c[1]) : null;
    if (!c || !g) return;
    this.move = { y0: c[1], center: c, ground: [g.x, c[1], g.z], dy: 0, preview: true, pinned: true };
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
    // Measured from where the ships are now (or from where a lab aim began).
    const from = m.pick ? m.center : (this.selectedCenter() ?? m.center);
    const rise = Math.round(y - from[1]);
    const sign = rise >= 0 ? '+' : '−';
    const climb = climbLabel(from, [m.ground[0], y, m.ground[2]]);
    Object.assign(this.readout.style, { display: 'block', left: `${this.pointer.x + 18}px`, top: `${this.pointer.y + 14}px` });
    this.readout.textContent = [`height ${Math.round(y)}  (${sign}${Math.abs(rise)})`, climb].filter(Boolean).join('  ·  ');
  }

  /** Z while aiming: put the destination at the selected anomaly's height. */
  private snapMoveHeight(): void {
    const m = this.move;
    const a = this.lastFrame?.anomalies.find((x) => x.id === this.selectedAnomaly);
    if (!m || !a) return;
    m.dy = a.pos[1] - m.y0;
    this.holdSpot();
    this.updateReadout();
  }

  /** A height change by the wheel or Z: keep the spot across until the pointer moves on. */
  private holdSpot(): void {
    if (this.move && !this.move.pinned) this.move.held ??= { ...this.pointer };
  }

  /** True while a held spot should stay put: the pointer is still within the drag threshold of it. */
  private stillHeld(x: number, y: number): boolean {
    const h = this.move?.held;
    if (!h) return false;
    if (Math.hypot(x - h.x, y - h.y) <= settings.num('mouse.dragPx')) return true;
    this.move!.held = undefined;
    return false;
  }

  /** Aim across the destination's own height plane, so the marker sits under the cursor. */
  private updateMoveGround(clientX: number, clientY: number): void {
    if (!this.move) return;
    const hit = this.view.rayToPlane(clientX, clientY, this.move.y0 + this.move.dy);
    if (hit) this.move.ground = [hit.x, this.move.y0, hit.z];
  }

  /**
   * A height drag: the marker follows the cursor up and down its vertical line. Looking nearly
   * straight down that line is a point on screen, so the drag falls back to pixels moved.
   */
  private dragMoveHeight(clientX: number, clientY: number, dy: number): void {
    const m = this.move!;
    const ray = this.view.cursorRay(clientX, clientY);
    const y = closestOnVertical(ray.origin.toArray() as Vec3, ray.direction.toArray() as Vec3, m.ground[0], m.ground[2]);
    if (y !== null) m.dy = y - m.y0;
    else m.dy -= dy * Math.max(0.25, this.view.rig.distance * 0.004);
  }

  // ---------------------------------------------------------------- pointer

  /**
   * Back or forward bound to a key action: pressed like that key (a held action while held).
   * False if the button has no key action, so it can still do a mouse action.
   */
  private mouseKey(b: number, down: boolean): boolean {
    const code = `Mouse${b}`;
    const action = keymap.action(code);
    if (!action) return false;
    if (HELD.has(action)) {
      if (down) this.keys.add(code);
      else this.keys.delete(code);
      this.log(down ? 'keydown' : 'keyup', codeLabel(code));
      return true;
    }
    if (!down) return true;
    const group = groupNumber(action);
    if (group > 0) this.groupKey(group, 'select');
    else this.perform(action, `mouse ${codeLabel(code)}`);
    return true;
  }

  private onDown(e: PointerEvent): void {
    if (e.button >= 3 && this.mouseKey(e.button, true)) {
      e.preventDefault();
      return;
    }
    if (this.down) this.release('new press');
    const press: Press = { button: e.button, x: e.clientX, y: e.clientY, t: performance.now(), dragged: false };
    this.down = press;
    this.pointer = { x: e.clientX, y: e.clientY };
    this.log('down', `button ${e.button}`);
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* capture is best-effort */
    }
    if (e.button === 1 || e.button >= 3) e.preventDefault(); // no autoscroll, no back/forward
    // A press takes over from a wheel-held spot: a drag sets height on the same vertical line,
    // a click sends there.
    if (this.move) this.move.held = undefined;
    if (this.move?.preview) {
      // The height-move button pins the spot, wherever the cursor is: an anomaly under it
      // doesn't take the press (deploying is a plain right-click). Drag for height, release to
      // aim again, or click to send. Any other press (a click to add to the selection, a box)
      // drops the preview.
      if (e.button === button('heightMove')) {
        this.move.pinned = true;
        press.consumed = true;
        this.updateReadout();
      } else this.endMoveMode();
    } else if (e.button === button('heightMove') && keymap.pointerHeld('movePreview', e) && !this.move && this.selection.size > 0) {
      this.startHeightMove(e.clientX, e.clientY);
      press.consumed = !!this.move;
    }
  }

  private onMove(e: PointerEvent): void {
    const dx = e.clientX - this.pointer.x, dy = e.clientY - this.pointer.y;
    this.pointer = { x: e.clientX, y: e.clientY };
    this.overCanvas = e.target === this.canvas;
    // Back or forward held as a key: drop it if the browser says it was let go unseen.
    for (const b of [3, 4]) if (this.keys.has(`Mouse${b}`) && (e.buttons & BUTTON_BIT[b]) === 0) this.mouseKey(b, false);
    const previewHeld = keymap.pointerHeld('movePreview', e);
    if (this.move?.preview && !previewHeld) this.endMoveMode();
    else if (previewHeld && !this.move && !this.down && this.overCanvas) this.startShiftPreview();
    if (this.move) {
      // Pinned (the height-move button held in a Shift-move), or the preview modifier held in
      // M mode: the mouse sets height. Otherwise it aims across the plane, unless the wheel or Z
      // just set the height and the pointer hasn't moved on yet.
      if (this.move.pinned || (previewHeld && !this.move.preview)) {
        this.move.held = undefined;
        this.dragMoveHeight(e.clientX, e.clientY, dy);
      } else if (!this.stillHeld(e.clientX, e.clientY)) this.updateMoveGround(e.clientX, e.clientY);
      this.updateReadout();
    }
    const d = this.down;
    if (!d) return;
    // The browser says the button is no longer held: we missed its release. Stop dragging.
    if ((e.buttons & (BUTTON_BIT[d.button] ?? 0)) === 0) {
      this.release('button no longer held');
      return;
    }
    if (!d.dragged && Math.hypot(e.clientX - d.x, e.clientY - d.y) > settings.num('mouse.dragPx')) d.dragged = true;
    if (!d.dragged) return;
    if (d.consumed) return; // the press belongs to a Shift-move: it sets height, never turns the camera
    if (d.button === button('orbit')) this.orbit(dx, dy);
    else if (d.button === button('pan')) this.view.rig.pan(dx, dy);
    else if (d.button === button('boxSelect') && !this.move) {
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
    if (e.button >= 3 && this.keys.has(`Mouse${e.button}`)) this.mouseKey(e.button, false);
    const d = this.down;
    if (!d || d.button !== e.button) return;
    this.down = null;
    this.log('up', `button ${e.button}${d.dragged ? ' after drag' : ''}`);
    // A Shift-move's press: after a drag the height is set and aiming carries on across the new
    // height (the marker is still under the cursor); a click sends the ships. If the move was
    // cancelled meanwhile, the press does nothing.
    if (d.consumed) {
      const m = this.move;
      if (!m?.pinned) return;
      if (d.dragged) {
        m.pinned = false;
        this.updateReadout();
      } else {
        this.moveSelectionTo(this.gizmo!.final.map((x) => Math.round(x * 10) / 10) as Vec3);
        this.endMoveMode();
      }
      return;
    }
    if (e.target !== this.canvas && !d.dragged) return; // clicks on HUD panels are theirs
    if (!d.dragged && d.button === button('focusClick')) this.maybeDoubleClick(e);
    const adding = keymap.pointerHeld('selectAdd', e);
    if (d.button === button('select') && this.move && !this.move.pinned) {
      const target = this.gizmo!.final.map((x) => Math.round(x * 10) / 10) as Vec3;
      const pick = this.move.pick;
      if (!pick) this.moveSelectionTo(target);
      this.endMoveMode();
      pick?.onPick(target);
      return;
    }
    if (d.button === button('boxSelect') || d.button === button('select')) {
      if (d.dragged && d.button === button('boxSelect')) {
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
        this.select(ids, adding);
        return;
      }
      if (!d.dragged && d.button === button('select')) {
        const hit = this.pick(e.clientX, e.clientY);
        // Follow from the command card: this click names the ship to follow; anywhere else, it lets go.
        if (this.followPick) {
          this.followPick = false;
          const ids = hit?.type === 'unit' ? this.selectedUnits().filter((u) => u.id !== hit.id && takes(u, 'follow')).map((u) => u.id) : [];
          if (hit?.type === 'unit' && ids.length) this.hooks.issue({ type: 'follow', unitIds: ids, targetId: hit.id, formation: this.formation });
          return;
        }
        if (hit?.type === 'unit') this.select([hit.id], adding);
        else if (hit?.type === 'anomaly') this.selectAnomaly(hit.id);
        else if (!adding) {
          this.select([]);
          this.selectAnomaly(null);
        }
        return;
      }
    }

    if (d.button === button('order') && !d.dragged) {
      if (performance.now() - d.t > settings.num('mouse.clickMs')) {
        this.log('right press ignored', 'too slow for an order');
        return;
      }
      this.followPick = false;
      if (this.move) {
        this.endMoveMode();
        return;
      }
      const hit = this.pick(e.clientX, e.clientY);
      if (hit?.type === 'anomaly') {
        this.selectAnomaly(hit.id);
        const cmds = this.instrumentOrders(hit.id, this.selectedUnits().map((u) => u.id));
        for (const c of cmds) this.hooks.issue(c);
        const scout = this.lastFrame?.units.some((u) => u.kind === 'parallax_scout' && this.selection.has(u.id));
        if (scout && !cmds.some((c) => c.type === 'projectionScan')) this.hooks.toast('Scouts work in pairs, and no idle scout is free to pair with. Select two scouts.', 'error');
        return;
      }
      if (hit?.type === 'unit') {
        this.orderAtShip(hit.id);
        return;
      }
      // Anywhere else, a Tender waiting for a narrow target or a transfer stops waiting.
      this.beamPick = null;
      this.transferPick = null;
      const c = this.selectedCenter();
      if (c) {
        const p = this.view.rayToPlane(e.clientX, e.clientY, c[1]);
        if (p) this.moveSelectionTo([Math.round(p.x * 10) / 10, Math.round(c[1] * 10) / 10, Math.round(p.z * 10) / 10]);
      }
    }
  }

  /** The second click of the focus button, close in time and place: bring the camera there. */
  private maybeDoubleClick(e: PointerEvent): void {
    const now = performance.now();
    const last = this.lastClick;
    this.lastClick = { button: e.button, t: now, x: e.clientX, y: e.clientY };
    if (!last || last.button !== e.button || now - last.t > DOUBLE_CLICK_MS || Math.hypot(e.clientX - last.x, e.clientY - last.y) > 8) return;
    this.lastClick = null;
    const hit = this.pick(e.clientX, e.clientY);
    if (hit?.type === 'unit') this.focusUnits([hit.id], true, 'double-click');
    if (hit?.type === 'anomaly') this.focusAnomaly(hit.id, 'double-click');
  }

  // ---------------------------------------------------------------- control groups

  /** Take one ship out of a group (the badge on its fleet card). */
  removeFromGroup(n: number, unitId: string): void {
    const r = this.groups.remove(n, [unitId]);
    const name = this.lastFrame?.units.find((u) => u.id === unitId)?.name ?? unitId;
    this.log('group', `remove ${n}: ${name}`);
    this.hooks.toast(r.ok ? `${name} removed from group ${n}.` : r.message, r.ok ? 'info' : 'error');
  }

  /** A group's button (step 12, Part 4): as its key does, select it (twice: bring the camera). */
  recallGroup(n: number): void {
    this.groupKey(n, 'select');
  }

  /** A group key: set, add or remove with the bound modifier, otherwise recall (twice: bring the camera). */
  private groupKey(n: number, mode: 'set' | 'add' | 'remove' | 'select'): void {
    if (mode !== 'select') {
      const ids = [...this.selection];
      const r = mode === 'set' ? this.groups.set(n, ids) : mode === 'add' ? this.groups.add(n, ids) : this.groups.remove(n, ids);
      this.log('group', `${mode} ${n}: ${r.message}`);
      this.hooks.toast(r.message, r.ok ? 'info' : 'error');
      return;
    }
    const live = this.lastFrame ? new Set(this.lastFrame.units.map((u) => u.id)) : undefined;
    const ids = this.groups.members(n, live);
    if (ids.length === 0) {
      const key = codeLabel(keymap.keysFor(`group${n}` as Action)[0] ?? '');
      this.hooks.toast(keymap.fill(`Group ${n} is empty. Select ships and press {mod:groupSet} + ${key} to set it.`));
      return;
    }
    this.select(ids);
    const now = performance.now();
    if (this.lastGroupTap.n === n && now - this.lastGroupTap.t < settings.num('mouse.doubleMs')) this.focusUnits(ids, ids.length === 1, `group ${n}`);
    this.lastGroupTap = { n, t: now };
  }

  // ---------------------------------------------------------------- keyboard

  private onKey(e: KeyboardEvent): void {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    // The move preview starts on the first mouse move or press with its modifier held (onMove, onDown),
    // not on the key alone: on Ctrl, setting a group (Ctrl + number) would flash it (step 11's playtest).
    // Esc always lets go of held keys and closes menus, whatever it is bound to.
    if (e.code === 'Escape') {
      this.resetHeld('escape');
      if (this.hooks.closeModal()) return;
    }
    const action = keymap.action(e.code);
    const group = action ? groupNumber(action) : 0;
    const setting = group > 0 && keymap.modifierHeld('groupSet', e);
    const adding = group > 0 && !setting && keymap.modifierHeld('groupAdd', e);
    const removing = group > 0 && !setting && !adding && keymap.modifierHeld('groupRemove', e);
    // Leave browser and system shortcuts (Ctrl+R, Ctrl+C, …) to the browser, except a group
    // key with its bound modifier.
    if ((e.ctrlKey || e.metaKey || e.altKey) && !setting && !adding && !removing) return;
    if (!action) return;
    if (group > 0) {
      e.preventDefault(); // where the browser allows it, Ctrl + number stays in the game
      this.groupKey(group, setting ? 'set' : adding ? 'add' : removing ? 'remove' : 'select');
      return;
    }
    if (HELD.has(action)) {
      if (!this.keys.has(e.code)) this.log('keydown', codeLabel(e.code));
      this.keys.add(e.code);
      return;
    }
    // A bound key belongs to the game: Space must not scroll, Tab must not move focus.
    e.preventDefault();
    this.perform(action, `key ${codeLabel(e.code)}`);
  }

  /** What a bound key — or a mouse button bound like one — does, once per press; the command card's buttons do the same (step 12, Part 3). */
  perform(action: Action, key: string): void {
    const panel = ACTIONS.find((a) => a.id === action)?.panel;
    if (panel) {
      this.hooks.togglePanel(panel);
      return;
    }
    switch (action) {
      case 'moveMode':
        if (this.move) this.endMoveMode();
        else this.startMoveMode();
        break;
      case 'clear':
        this.beamPick = null;
        this.transferPick = null;
        this.followPick = false;
        if (this.hooks.closeModal()) break;
        if (this.move) this.endMoveMode();
        else {
          this.select([]);
          this.selectAnomaly(null);
        }
        break;
      case 'focus':
        if (this.selection.size > 0) this.focusUnits([...this.selection], this.selection.size === 1, key);
        else if (this.selectedAnomaly) this.focusAnomaly(this.selectedAnomaly, key);
        break;
      case 'topDown':
        this.view.rig.topDown();
        break;
      case 'nextGalaxy':
        this.nextGalaxy();
        break;
      case 'sideOn':
        this.view.rig.sideOn();
        break;
      case 'toggleGrid': {
        const on = !settings.flag('view.spaceGrid');
        settings.set('view.spaceGrid', on);
        this.hooks.toast(on ? '3D grid on.' : '3D grid off.');
        break;
      }
      case 'cycleCoverage': {
        const c = nextViewChoice(settings.choice('view.coverage'));
        settings.set('view.coverage', c);
        this.hooks.toast(c === 'off' ? 'Coverage drawn: off.' : c === 'selected' ? 'Coverage drawn: the selected ships and structures.' : 'Coverage drawn: every ship and structure.');
        break;
      }
      case 'cyclePathAhead': {
        const c = nextViewChoice(settings.choice('view.pathAhead'));
        settings.set('view.pathAhead', c);
        this.hooks.toast(c === 'off' ? 'Path ahead drawn: off.' : c === 'selected' ? 'Path ahead drawn: the selected sighting or structure.' : 'Path ahead drawn: everything that drifts.');
        break;
      }
      case 'matchHeight':
        this.snapMoveHeight();
        break;
      case 'stop':
        if (this.selectedUnits().length > 0) this.hooks.issue({ type: 'stop', unitIds: this.selectedUnits().map((u) => u.id) });
        break;
      case 'sense': {
        // The selected Gravimeters sense the pull where each is (build order step 9b).
        const ids = (this.lastFrame?.units ?? []).filter((u) => u.kind === 'gravimeter' && this.selection.has(u.id)).map((u) => u.id);
        if (!ids.length) this.hooks.toast(`Select ${aOrAn(KIND_NAME.gravimeter)} first: it senses the pull where it is.`, 'error');
        for (const unitId of ids) this.hooks.issue({ type: 'sense', unitId });
        break;
      }
      case 'dock':
        this.dockSelected();
        break;
      case 'ride': {
        const m = this.mothership();
        if (!m) this.hooks.toast(`There is no ${KIND_NAME.mothership} to ride with.`, 'error');
        else this.startRide(m.id);
        break;
      }
      case 'stopRide': {
        const m = this.mothership();
        if (!m) this.hooks.toast(`There is no ${KIND_NAME.mothership} riding.`, 'error');
        else this.hooks.issue({ type: 'stopRide', unitId: m.id });
        break;
      }
      case 'soundRim': {
        const g = this.selectedUnits().find((u) => u.kind === 'gravimeter');
        if (!g) this.hooks.toast(`Select the ${KIND_NAME.gravimeter} first: it sounds the rim.`, 'error');
        else this.startRimSounding(g.id);
        break;
      }
      case 'tow': {
        const a = this.selectedUnits().find((u) => u.kind === 'anchor');
        if (!a) this.hooks.toast(`Select the ${KIND_NAME.anchor} first: it tows the sighting it is with.`, 'error');
        else this.startTow(a.id);
        break;
      }
      case 'transfer': {
        const t = this.selectedUnits().find((u) => u.kind === 'tender');
        if (!t) this.hooks.toast(`Select the ${KIND_NAME.tender} first: it carries energy between ships.`, 'error');
        else this.startTransfer(t.id);
        break;
      }
      case 'pause':
        this.hooks.togglePause();
        break;
      case 'faster':
        this.hooks.stepSpeed(1);
        break;
      case 'slower':
        this.hooks.stepSpeed(-1);
        break;
      case 'markCamera':
        this.flushWheel();
        this.log('marker', `${key} pressed`);
        this.hooks.markIncident();
        break;
      case 'help':
        this.hooks.openHelp();
        break;
      case 'settings':
        this.hooks.openSettings();
        break;
      case 'logbook':
        this.hooks.openLogbook();
        break;
      case 'cycleShips': {
        // Several things selected (ships, a sighting): the next in focus, keeping the selection (the operator, 2026-12-16).
        if (this.hooks.cycleFocus?.()) break;
        // The ships in the galaxy in view (build order step 10c), docked ones too (to undock them).
        const units = (this.store.latest?.units ?? []).filter((u) => this.store.inView(u.galaxy));
        if (units.length === 0) break;
        const cur = units.findIndex((u) => this.selection.has(u.id));
        // Select only: the camera stays, so a ship off screen can be sent where you are looking.
        const next = units[(cur + 1) % units.length];
        this.select([next.id]);
        break;
      }
    }
  }
}
