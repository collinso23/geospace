import * as THREE from 'three';
import { goneFromSpace, type AnomalyView, type Vec3 } from '../../shared/protocol';
import type { InterpUnit } from '../store';
import { iconTexture, type IconKind } from './textures';
import { KIND_CLIENT } from '../kinds';
import { HEIGHT_TICK } from '../ui/framework/settings';

const MAX_STALKS = 64;
/** The most queued legs drawn at once (step 11's playtest). */
const MAX_QUEUE_LEGS = 64;
/** Points along the move preview's angle arc. */
const ARC_POINTS = 25;
/** Slot markers a move preview can show, and the most ships that also get a line to theirs. */
const MAX_SLOTS = 64;
const MAX_SLOT_LINES = 12;
/** Tethers (ships to the sighting they work on) and power beams (a Tender to its ships) drawn at once. */
const MAX_TETHERS = 24;
const slotMatrix = new THREE.Matrix4();
const MAX_TICKS = 1600;
/** The map's edge at standard brightness (the player's setting multiplies it): faint, but seen across its whole size. */
const EDGE_OPACITY = 0.2;
const TICK_EVERY = HEIGHT_TICK;
/** A ship's map icon, and a selected one's (the minimap's too, step 12). */
export const SHIP_ICON = 0xc9d6f0;
export const SELECTED_ICON = 0xffd27a;
/** A map icon's standard size (a kind may set its own: KindClient.iconScale). */
export const DEFAULT_ICON_SCALE = 0.026;

/** A sighting's map icon colour, by what is known of it. */
export function sightingTone(a: AnomalyView): number {
  return a.state === 'classified' ? 0xffd27a : a.state === 'projected' ? 0x8fdcff : 0xb59cff;
}

function wireSphere(color: number): THREE.LineSegments {
  const s = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1, 3)),
    new THREE.LineBasicMaterial({ color, transparent: true, depthWrite: false }),
  );
  s.frustumCulled = false;
  return s;
}

function segments(capacity: number, color: number): THREE.LineSegments {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(capacity * 6), 3));
  const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, depthWrite: false }));
  l.frustumCulled = false;
  return l;
}

/**
 * The zoomed-out tactical layer: sector grid and boundary (the rim's edge where it is known: the force lab only), height stalks with tick marks
 * down to the plane, and constant-size icons. Fades in as the camera pulls back. (What each ship senses is
 * the coverage layer's since build order step 11g.)
 */
export class MapOverlay {
  readonly group = new THREE.Group();
  private readonly grid: THREE.GridHelper;
  private readonly stalks = segments(MAX_STALKS, 0x6f86b8);
  private readonly ticks = segments(MAX_TICKS, 0x6f86b8);
  private readonly boundary = wireSphere(0x3a4f78);
  private readonly icons = new Map<string, THREE.Sprite>();
  private radius: number | null = null;

  constructor() {
    this.grid = new THREE.GridHelper(3200, 32, 0x3a4f78, 0x1d2840);
    const gm = this.grid.material as THREE.Material;
    gm.transparent = true;
    gm.depthWrite = false;
    this.group.add(this.grid, this.stalks, this.ticks, this.boundary);
  }

  /** The boundary's radius, or null for none (the game never shows the rim). */
  setRadius(radius: number | null): void {
    this.radius = radius;
  }

  private icon(id: string, kind: IconKind): THREE.Sprite {
    let s = this.icons.get(id);
    const map = iconTexture(kind);
    if (!s) {
      s = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, depthTest: false, transparent: true }));
      s.renderOrder = 10;
      this.icons.set(id, s);
      this.group.add(s);
    }
    const m = s.material as THREE.SpriteMaterial;
    if (m.map !== map) {
      m.map = map;
      m.needsUpdate = true;
    }
    return s;
  }

  update(
    units: InterpUnit[],
    anomalies: AnomalyView[],
    selection: Set<string>,
    selectedAnomaly: string | null,
    blend: number,
    cameraDistance: number,
    edgeBrightness = 1,
    mapGrid = true,
  ): void {
    this.group.visible = blend > 0.01;
    if (!this.group.visible) return;
    // The floor grid and height stalks are a setting (build order step 11g); the icons always show.
    this.grid.visible = this.stalks.visible = this.ticks.visible = mapGrid;
    (this.grid.material as THREE.Material).opacity = 0.75 * blend;
    (this.stalks.material as THREE.LineBasicMaterial).opacity = 0.55 * blend;
    (this.ticks.material as THREE.LineBasicMaterial).opacity = 0.7 * blend;
    this.boundary.visible = this.radius !== null && edgeBrightness > 0;
    (this.boundary.material as THREE.LineBasicMaterial).opacity = Math.min(1, EDGE_OPACITY * edgeBrightness) * blend;
    if (this.radius !== null) this.boundary.scale.setScalar(this.radius);
    const pos = this.stalks.geometry.attributes.position as THREE.BufferAttribute;
    const tickPos = this.ticks.geometry.attributes.position as THREE.BufferAttribute;
    const half = cameraDistance * 0.005;
    let k = 0;
    let t = 0;
    // Height stalk down to the plane, with a cross every 50 units so height can be counted.
    const stalk = (p: Vec3) => {
      if (k >= MAX_STALKS) return;
      pos.setXYZ(k * 2, p[0], p[1], p[2]);
      pos.setXYZ(k * 2 + 1, p[0], 0, p[2]);
      k++;
      const dir = Math.sign(p[1]);
      for (let h = TICK_EVERY; h < Math.abs(p[1]) && t + 2 <= MAX_TICKS; h += TICK_EVERY) {
        const y = dir * h;
        tickPos.setXYZ(t * 2, p[0] - half, y, p[2]);
        tickPos.setXYZ(t * 2 + 1, p[0] + half, y, p[2]);
        t++;
        tickPos.setXYZ(t * 2, p[0], y, p[2] - half);
        tickPos.setXYZ(t * 2 + 1, p[0], y, p[2] + half);
        t++;
      }
    };
    const live = new Set<string>();
    for (const u of units) {
      stalk(u.ipos);
      const s = this.icon(u.id, u.kind);
      s.position.set(...u.ipos);
      s.scale.setScalar(KIND_CLIENT[u.kind].iconScale ?? DEFAULT_ICON_SCALE);
      const m = s.material as THREE.SpriteMaterial;
      m.color.set(selection.has(u.id) ? SELECTED_ICON : SHIP_ICON);
      m.opacity = blend;
      live.add(u.id);
    }
    for (const a of anomalies) {
      if (goneFromSpace(a)) continue;
      stalk(a.pos);
      const s = this.icon(a.id, a.state === 'classified' ? 'anomaly_classified' : 'anomaly');
      s.position.set(...a.pos);
      s.scale.setScalar(0.04);
      const m = s.material as THREE.SpriteMaterial;
      m.color.set(a.id === selectedAnomaly ? SELECTED_ICON : sightingTone(a));
      m.opacity = blend;
      live.add(a.id);
    }
    for (let i = k; i < MAX_STALKS; i++) {
      pos.setXYZ(i * 2, 0, 0, 0);
      pos.setXYZ(i * 2 + 1, 0, 0, 0);
    }
    pos.needsUpdate = true;
    this.ticks.geometry.setDrawRange(0, t * 2);
    tickPos.needsUpdate = true;
    for (const [id, s] of this.icons) s.visible = live.has(id);
  }
}

/** The 3D grid's spacing: the floor grid's (3200 across in 32 cells), at every zoom. */
const GRID_STEP = 100;
/**
 * How many cells it reaches from the point the camera looks at: about the camera's distance,
 * 4 to 7. Much further and, zoomed out, the ball reads as a dense mesh rather than a guide.
 */
const GRID_REACH_MIN = 4;
const GRID_REACH_MAX = 7;
/** How much of its brightness the grid gives up at map scale, where the floor grid leads. */
const GRID_MAP_DIM = 0.65;
/** Room for a ball of nodes GRID_REACH_MAX cells across, three one-cell segments from each. */
const GRID_SEGMENTS = 3 * Math.ceil((4 / 3) * Math.PI * (GRID_REACH_MAX + 1) ** 3);
const gridForward = new THREE.Vector3();

/** Cells the 3D grid reaches at this camera distance. */
export function gridReach(distance: number): number {
  return Math.max(GRID_REACH_MIN, Math.min(GRID_REACH_MAX, Math.round(distance / GRID_STEP)));
}

/**
 * The 3D grid: faint lines through space on the floor grid's spacing, fixed in the world, drawn
 * only in front of the camera within a ball around the point it looks at, and fading out to its
 * edge, so depth and diagonal moves can be judged away from the floor. The ball grows as the
 * camera pulls back; at map scale the grid dims so the floor grid leads. A setting turns it off.
 */
export class SpaceGrid {
  readonly group = new THREE.Group();
  private readonly lines: THREE.LineSegments;
  private readonly pos = new THREE.BufferAttribute(new Float32Array(GRID_SEGMENTS * 6), 3);
  private readonly col = new THREE.BufferAttribute(new Float32Array(GRID_SEGMENTS * 6), 3);
  private cell = '';
  private used = 0;

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.pos);
    g.setAttribute('color', this.col);
    // Additive: a line fades by darkening, and black adds nothing.
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.lines.frustumCulled = false;
    this.group.add(this.lines);
  }

  update(on: boolean, target: THREE.Vector3, camera: THREE.Camera, distance: number, mapBlend: number): void {
    this.group.visible = on;
    if (!on) return;
    const s = GRID_STEP;
    const reach = gridReach(distance);
    const at = [Math.round(target.x / s), Math.round(target.y / s), Math.round(target.z / s)];
    const key = `${reach}:${at.join(',')}`;
    if (key !== this.cell) {
      this.cell = key;
      this.build(reach, at);
    }
    const radius = (reach - 0.5) * s;
    const dim = 1 - GRID_MAP_DIM * mapBlend;
    const eye = camera.position;
    const fwd = camera.getWorldDirection(gridForward);
    const p = this.pos.array as Float32Array;
    const c = this.col.array as Float32Array;
    for (let i = 0; i < this.used * 6; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2];
      const near = Math.max(0, 1 - Math.hypot(x - target.x, y - target.y, z - target.z) / radius);
      const ahead = Math.min(1, Math.max(0, ((x - eye.x) * fwd.x + (y - eye.y) * fwd.y + (z - eye.z) * fwd.z) / s));
      const k = near * near * ahead * dim;
      c[i] = 0.045 * k;
      c[i + 1] = 0.06 * k;
      c[i + 2] = 0.1 * k;
    }
    this.col.needsUpdate = true;
  }

  /** One-cell segments along x, y and z between the nodes within `reach` cells of `at`. */
  private build(reach: number, at: number[]): void {
    const s = GRID_STEP;
    const p = this.pos.array as Float32Array;
    const [cx, cy, cz] = at;
    const inside = (a: number, b: number, t: number) => a * a + b * b + t * t <= reach * reach;
    let k = 0;
    for (let a = -reach; a <= reach; a++)
      for (let b = -reach; b <= reach; b++)
        for (let t = -reach; t <= reach; t++) {
          if (!inside(a, b, t)) continue;
          const x = (cx + a) * s, y = (cy + b) * s, z = (cz + t) * s;
          if (inside(a + 1, b, t)) p.set([x, y, z, x + s, y, z], (k++) * 6);
          if (inside(a, b + 1, t)) p.set([x, y, z, x, y + s, z], (k++) * 6);
          if (inside(a, b, t + 1)) p.set([x, y, z, x, y, z + s], (k++) * 6);
        }
    this.used = k;
    this.lines.geometry.setDrawRange(0, k * 2);
    this.pos.needsUpdate = true;
  }
}

export interface MoveGizmo {
  /** Where the selected ships are now (their centre). */
  center: Vec3;
  ground: Vec3;
  final: Vec3;
  /** Where each ship will end up, from the same formation the sim uses. */
  slots: { from: Vec3; to: Vec3 }[];
}

/**
 * Move-order preview and lines to current orders. The preview is a triangle from where the
 * ships are now: a disc at their height with the flat leg across it, the height leg up or
 * down, and the straight path, with an arc marking its climb or dive. For a group, a small
 * marker shows each ship's own place in the formation, with a faint line from each ship for
 * small groups (a setting).
 */
export class OrderFx {
  readonly group = new THREE.Group();
  private readonly disc: THREE.LineLoop;
  private readonly fill: THREE.Mesh;
  private readonly radial: THREE.Line;
  private readonly vertical: THREE.Line;
  private readonly slant: THREE.Line;
  private readonly arc: THREE.Line;
  private readonly marker: THREE.Mesh;
  private readonly orderLines: THREE.LineSegments;
  /** Each selected ship's queued orders (step 11's playtest): a fainter leg from each one's place to the next. */
  private readonly queueLines: THREE.LineSegments;
  private readonly slotMarks: THREE.InstancedMesh;
  private readonly slotLines = segments(MAX_SLOT_LINES, 0xffd27a);
  /** Faint lines from each ship at work on a sighting to it; brighter for the Anchor holding one. */
  private readonly tethers: THREE.LineSegments;

  constructor() {
    const gold = (opacity: number) =>
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
    const lm = new THREE.LineBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9, depthWrite: false });
    const circle = Array.from({ length: 160 }, (_, i) => {
      const a = (i / 160) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    });
    this.disc = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(circle), lm);
    this.fill = new THREE.Mesh(new THREE.CircleGeometry(1, 96), gold(0.05));
    this.fill.rotation.x = -Math.PI / 2;
    // The two legs stay quieter than the path itself.
    const leg = new THREE.LineBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.45, depthWrite: false });
    this.radial = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), leg);
    this.vertical = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), leg);
    this.slant = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), lm);
    this.arc = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: ARC_POINTS }, () => new THREE.Vector3())), lm);
    this.marker = new THREE.Mesh(new THREE.OctahedronGeometry(2.2, 0), gold(0.95));
    for (const o of [this.disc, this.fill, this.radial, this.vertical, this.slant, this.arc, this.marker]) {
      o.visible = false;
      o.frustumCulled = false;
      this.group.add(o);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(32 * 6), 3));
    this.orderLines = new THREE.LineSegments(
      g,
      new THREE.LineBasicMaterial({ color: 0x9fb8e8, transparent: true, opacity: 0.35, depthWrite: false }),
    );
    this.orderLines.frustumCulled = false;
    this.group.add(this.orderLines);
    const qg = new THREE.BufferGeometry();
    qg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_QUEUE_LEGS * 6), 3));
    this.queueLines = new THREE.LineSegments(qg, new THREE.LineBasicMaterial({ color: 0x9fb8e8, transparent: true, opacity: 0.18, depthWrite: false }));
    this.queueLines.frustumCulled = false;
    this.group.add(this.queueLines);
    this.slotMarks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1.4, 0), gold(0.65), MAX_SLOTS);
    this.slotMarks.count = 0;
    this.slotMarks.frustumCulled = false;
    (this.slotLines.material as THREE.LineBasicMaterial).opacity = 0.3;
    this.slotLines.visible = false;
    this.group.add(this.slotMarks, this.slotLines);
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_TETHERS * 6), 3));
    tg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX_TETHERS * 6), 3));
    this.tethers = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.tethers.frustumCulled = false;
    this.group.add(this.tethers);
  }

  update(
    gizmo: MoveGizmo | null,
    units: InterpUnit[],
    anomalies: AnomalyView[],
    selection: Set<string>,
    time: number,
    slotLines: boolean,
    orderLines = true,
    tethers = true,
  ): void {
    const on = !!gizmo;
    // Order lines, tethers and beams are settings (build order step 11g).
    this.orderLines.visible = orderLines;
    this.queueLines.visible = orderLines;
    this.tethers.visible = tethers;
    for (const o of [this.disc, this.fill, this.radial, this.vertical, this.slant, this.arc, this.marker]) o.visible = on;
    if (gizmo) {
      const [cx, cy, cz] = gizmo.center;
      const r = Math.max(2, Math.hypot(gizmo.ground[0] - cx, gizmo.ground[2] - cz));
      this.disc.position.set(cx, cy, cz);
      this.disc.scale.setScalar(r);
      this.fill.position.set(cx, cy, cz);
      this.fill.scale.setScalar(r);
      this.radial.geometry.setFromPoints([new THREE.Vector3(cx, cy, cz), new THREE.Vector3(...gizmo.ground)]);
      this.vertical.geometry.setFromPoints([new THREE.Vector3(...gizmo.ground), new THREE.Vector3(...gizmo.final)]);
      this.slant.geometry.setFromPoints([new THREE.Vector3(cx, cy, cz), new THREE.Vector3(...gizmo.final)]);
      // The angle between the flat leg and the path, as an arc at the ships.
      const across = Math.hypot(gizmo.final[0] - cx, gizmo.final[2] - cz);
      const theta = Math.atan2(gizmo.final[1] - cy, across);
      this.arc.visible = across > 1 && Math.abs(theta) > 0.01;
      if (this.arc.visible) {
        const ux = (gizmo.final[0] - cx) / across, uz = (gizmo.final[2] - cz) / across;
        const ra = Math.max(2, across * 0.28);
        this.arc.geometry.setFromPoints(
          Array.from({ length: ARC_POINTS }, (_, i) => {
            const t = (theta * i) / (ARC_POINTS - 1);
            return new THREE.Vector3(cx + ra * Math.cos(t) * ux, cy + ra * Math.sin(t), cz + ra * Math.cos(t) * uz);
          }),
        );
      }
      this.marker.position.set(...gizmo.final);
      this.marker.rotation.y = time * 2;
    }
    // Each ship's own place: for a group, or a lone ship kept off a target another ship rests on.
    const slots = gizmo?.slots ?? [];
    const off = (s: { to: Vec3 }, f: Vec3) => Math.hypot(s.to[0] - f[0], s.to[1] - f[1], s.to[2] - f[2]);
    const own = !!gizmo && (slots.length > 1 || (slots.length === 1 && off(slots[0], gizmo.final) > 0.5));
    this.slotMarks.count = own ? Math.min(slots.length, MAX_SLOTS) : 0;
    for (let i = 0; i < this.slotMarks.count; i++) {
      slotMatrix.makeRotationY(time * 2).setPosition(...slots[i].to);
      this.slotMarks.setMatrixAt(i, slotMatrix);
    }
    this.slotMarks.instanceMatrix.needsUpdate = true;
    this.slotLines.visible = own && slotLines && slots.length <= MAX_SLOT_LINES;
    if (this.slotLines.visible) {
      const lp = this.slotLines.geometry.attributes.position as THREE.BufferAttribute;
      slots.forEach((s, i) => {
        lp.setXYZ(i * 2, ...s.from);
        lp.setXYZ(i * 2 + 1, ...s.to);
      });
      lp.needsUpdate = true;
      this.slotLines.geometry.setDrawRange(0, slots.length * 2);
    }
    const byAnomaly = new Map(anomalies.map((a) => [a.id, a]));
    // Tethers: every ship on station at work on a sighting, the Anchor brightest.
    const tp = this.tethers.geometry.attributes.position as THREE.BufferAttribute;
    const tc = this.tethers.geometry.attributes.color as THREE.BufferAttribute;
    let n = 0;
    for (const u of units) {
      const o = u.order;
      const at = o?.anomalyId ? byAnomaly.get(o.anomalyId) : undefined;
      if (!o || !at || goneFromSpace(at) || n >= MAX_TETHERS) continue;
      if (o.phase !== 'measuring' && o.phase !== 'calibrating' && o.phase !== 'live' && o.phase !== 'holding') continue;
      const [r, g, b] = o.phase === 'holding' ? [0.6, 0.5, 0.25] : [0.2, 0.32, 0.4];
      tp.setXYZ(n * 2, ...u.ipos);
      tp.setXYZ(n * 2 + 1, ...at.pos);
      tc.setXYZ(n * 2, r, g, b);
      tc.setXYZ(n * 2 + 1, r * 0.3, g * 0.3, b * 0.3);
      n++;
    }
    // Power beams: a Tender to each ship it reaches, brighter the more its power is drawn.
    const byUnit = new Map(units.map((u) => [u.id, u]));
    for (const t of units) {
      for (const id of t.beam?.to ?? []) {
        const to = byUnit.get(id);
        if (!to || n >= MAX_TETHERS) continue;
        const k = 0.35 + 0.65 * (t.beam!.drawing ?? 0);
        tp.setXYZ(n * 2, ...t.ipos);
        tp.setXYZ(n * 2 + 1, ...to.ipos);
        tc.setXYZ(n * 2, 0.25 * k, 0.75 * k, 0.95 * k);
        tc.setXYZ(n * 2 + 1, 0.15 * k, 0.45 * k, 0.6 * k);
        n++;
      }
    }
    this.tethers.geometry.setDrawRange(0, n * 2);
    tp.needsUpdate = true;
    tc.needsUpdate = true;
    const pos = this.orderLines.geometry.attributes.position as THREE.BufferAttribute;
    let k = 0;
    for (const u of units) {
      if (!selection.has(u.id) || !u.order || k >= 32) continue;
      const to =
        u.order.target ?? (u.order.anomalyId ? byAnomaly.get(u.order.anomalyId)?.pos : u.order.targetId ? byUnit.get(u.order.targetId)?.ipos : undefined);
      if (!to) continue;
      pos.setXYZ(k * 2, ...u.ipos);
      pos.setXYZ(k * 2 + 1, ...to);
      k++;
    }
    for (let i = k; i < 32; i++) {
      pos.setXYZ(i * 2, 0, 0, 0);
      pos.setXYZ(i * 2 + 1, 0, 0, 0);
    }
    pos.needsUpdate = true;
    // The queued legs: from where the current order takes it (or where it is) to each queued order's place in turn.
    const qpos = this.queueLines.geometry.attributes.position as THREE.BufferAttribute;
    const at = (o: { target?: Vec3; anomalyId?: string; targetId?: string }): Vec3 | undefined => o.target ?? (o.anomalyId ? byAnomaly.get(o.anomalyId)?.pos : o.targetId ? byUnit.get(o.targetId)?.ipos : undefined);
    let q = 0;
    for (const u of units) {
      if (!selection.has(u.id) || !u.queue?.length) continue;
      let from: Vec3 = (u.order && at(u.order)) ?? u.ipos;
      for (const next of u.queue) {
        const to = at(next);
        if (!to || q >= MAX_QUEUE_LEGS) continue;
        qpos.setXYZ(q * 2, ...from);
        qpos.setXYZ(q * 2 + 1, ...to);
        q++;
        from = to;
      }
    }
    this.queueLines.geometry.setDrawRange(0, q * 2);
    qpos.needsUpdate = true;
  }
}
