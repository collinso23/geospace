import * as THREE from 'three';
import type { AnomalyView, Vec3 } from '../../shared/protocol';
import type { InterpUnit } from '../store';
import { iconTexture, type IconKind } from './textures';

const MAX_STALKS = 64;

/**
 * The zoomed-out tactical layer: sector grid, height stalks down to the plane, and
 * constant-size icons. Fades in as the camera pulls back.
 */
export class MapOverlay {
  readonly group = new THREE.Group();
  private readonly grid: THREE.GridHelper;
  private readonly stalks: THREE.LineSegments;
  private readonly icons = new Map<string, THREE.Sprite>();

  constructor() {
    this.grid = new THREE.GridHelper(3200, 32, 0x3a4f78, 0x1d2840);
    const gm = this.grid.material as THREE.Material;
    gm.transparent = true;
    gm.depthWrite = false;
    this.group.add(this.grid);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_STALKS * 6), 3));
    this.stalks = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x6f86b8, transparent: true, depthWrite: false }));
    this.stalks.frustumCulled = false;
    this.group.add(this.stalks);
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

  update(units: InterpUnit[], anomalies: AnomalyView[], selection: Set<string>, selectedAnomaly: string | null, blend: number): void {
    this.group.visible = blend > 0.01;
    if (!this.group.visible) return;
    (this.grid.material as THREE.Material).opacity = 0.75 * blend;
    (this.stalks.material as THREE.LineBasicMaterial).opacity = 0.55 * blend;
    const pos = this.stalks.geometry.attributes.position as THREE.BufferAttribute;
    let k = 0;
    const stalk = (p: Vec3) => {
      if (k >= MAX_STALKS) return;
      pos.setXYZ(k * 2, p[0], p[1], p[2]);
      pos.setXYZ(k * 2 + 1, p[0], 0, p[2]);
      k++;
    };
    const live = new Set<string>();
    for (const u of units) {
      stalk(u.ipos);
      const s = this.icon(u.id, u.kind);
      s.position.set(...u.ipos);
      s.scale.setScalar(u.kind === 'witness_frame' ? 0.034 : 0.026);
      const m = s.material as THREE.SpriteMaterial;
      m.color.set(selection.has(u.id) ? 0xffd27a : 0xc9d6f0);
      m.opacity = blend;
      live.add(u.id);
    }
    for (const a of anomalies) {
      stalk(a.pos);
      const s = this.icon(a.id, a.state === 'classified' ? 'anomaly_classified' : 'anomaly');
      s.position.set(...a.pos);
      s.scale.setScalar(0.04);
      const m = s.material as THREE.SpriteMaterial;
      m.color.set(a.id === selectedAnomaly ? 0xffd27a : a.state === 'classified' ? 0xffd27a : a.state === 'projected' ? 0x8fdcff : 0xb59cff);
      m.opacity = blend;
      live.add(a.id);
    }
    for (let i = k; i < MAX_STALKS; i++) {
      pos.setXYZ(i * 2, 0, 0, 0);
      pos.setXYZ(i * 2 + 1, 0, 0, 0);
    }
    pos.needsUpdate = true;
    for (const [id, s] of this.icons) s.visible = live.has(id);
  }
}

export interface MoveGizmo {
  center: Vec3;
  ground: Vec3;
  final: Vec3;
}

/** Move-order preview (disc at the fleet's height, radial line, height stalk) and lines to current orders. */
export class OrderFx {
  readonly group = new THREE.Group();
  private readonly disc: THREE.LineLoop;
  private readonly fill: THREE.Mesh;
  private readonly radial: THREE.Line;
  private readonly vertical: THREE.Line;
  private readonly marker: THREE.Mesh;
  private readonly orderLines: THREE.LineSegments;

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
    this.radial = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), lm);
    this.vertical = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), lm);
    this.marker = new THREE.Mesh(new THREE.OctahedronGeometry(2.2, 0), gold(0.95));
    for (const o of [this.disc, this.fill, this.radial, this.vertical, this.marker]) {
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
  }

  update(gizmo: MoveGizmo | null, units: InterpUnit[], anomalies: AnomalyView[], selection: Set<string>, time: number): void {
    const on = !!gizmo;
    for (const o of [this.disc, this.fill, this.radial, this.vertical, this.marker]) o.visible = on;
    if (gizmo) {
      const [cx, cy, cz] = gizmo.center;
      const r = Math.max(2, Math.hypot(gizmo.ground[0] - cx, gizmo.ground[2] - cz));
      this.disc.position.set(cx, cy, cz);
      this.disc.scale.setScalar(r);
      this.fill.position.set(cx, cy, cz);
      this.fill.scale.setScalar(r);
      this.radial.geometry.setFromPoints([new THREE.Vector3(cx, cy, cz), new THREE.Vector3(...gizmo.ground)]);
      this.vertical.geometry.setFromPoints([new THREE.Vector3(...gizmo.ground), new THREE.Vector3(...gizmo.final)]);
      this.marker.position.set(...gizmo.final);
      this.marker.rotation.y = time * 2;
    }
    const byAnomaly = new Map(anomalies.map((a) => [a.id, a]));
    const pos = this.orderLines.geometry.attributes.position as THREE.BufferAttribute;
    let k = 0;
    for (const u of units) {
      if (!selection.has(u.id) || !u.order || k >= 32) continue;
      const to = u.order.target ?? (u.order.anomalyId ? byAnomaly.get(u.order.anomalyId)?.pos : undefined);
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
  }
}
