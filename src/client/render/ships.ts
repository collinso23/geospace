import * as THREE from 'three';
import type { UnitKind } from '../../shared/protocol';
import { UNIT_STATS } from '../../sim/units';
import type { InterpUnit } from '../store';
import { glowTexture } from './textures';
import { KIND_CLIENT } from '../kinds';

interface Hull {
  mesh: THREE.Group;
  engine: THREE.Vector3;
  radius: number;
}

/** A kind's hull, from its own file (build order step 11c, Part 1: src/client/kinds/), at its own size. */
function buildHull(kind: UnitKind): Hull {
  const { mesh, engine } = KIND_CLIENT[kind].hull();
  return { mesh, engine, radius: UNIT_STATS[kind].radius };
}

const TRAIL_POINTS = 56;

class Trail {
  readonly line: THREE.Line;
  private readonly points: THREE.Vector3[] = [];
  private readonly positions = new Float32Array(TRAIL_POINTS * 3);
  private readonly colors = new Float32Array(TRAIL_POINTS * 3);
  private since = 0;

  constructor(color: THREE.Color) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    g.setDrawRange(0, 0);
    this.line = new THREE.Line(
      g,
      new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.line.frustumCulled = false;
    this.tint = color;
  }

  private readonly tint: THREE.Color;

  update(p: THREE.Vector3, moving: boolean, dt: number): void {
    this.since += dt;
    if (this.since < 0.06) return;
    this.since = 0;
    if (moving || this.points.length > 0) this.points.push(p.clone());
    if (!moving && this.points.length > 0) this.points.shift(); // fade out when idle
    while (this.points.length > TRAIL_POINTS) this.points.shift();
    const n = this.points.length;
    for (let i = 0; i < n; i++) {
      const k = (i / Math.max(1, n - 1)) ** 1.6 * 0.8;
      this.positions.set([this.points[i].x, this.points[i].y, this.points[i].z], i * 3);
      this.colors.set([this.tint.r * k, this.tint.g * k, this.tint.b * k], i * 3);
    }
    const g = this.line.geometry;
    g.setDrawRange(0, n);
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
    g.computeBoundingSphere();
  }
}

interface ShipVisual {
  root: THREE.Group;
  hull: Hull;
  glow: THREE.Sprite;
  ring: THREE.Mesh;
  trail: Trail;
}

const tmp = new THREE.Vector3();

export class ShipLayer {
  readonly group = new THREE.Group();
  private readonly ships = new Map<string, ShipVisual>();

  private create(u: InterpUnit): ShipVisual {
    const hull = buildHull(u.kind);
    const root = new THREE.Group();
    root.add(hull.mesh);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTexture(), color: 0x9fd8ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
    );
    glow.position.copy(hull.engine);
    root.add(glow);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(hull.radius * 1.35, hull.radius * 1.35 + 0.45, 48),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }),
    );
    ring.visible = false;
    this.group.add(ring);
    const trail = new Trail(new THREE.Color(0x7fc8ff));
    this.group.add(trail.line);
    this.group.add(root);
    const v: ShipVisual = { root, hull, glow, ring, trail };
    this.ships.set(u.id, v);
    return v;
  }

  update(units: InterpUnit[], selection: Set<string>, camera: THREE.Camera, dt: number, time: number, trails = true): void {
    const seen = new Set<string>();
    for (const u of units) {
      seen.add(u.id);
      const v = this.ships.get(u.id) ?? this.create(u);
      v.root.position.set(u.ipos[0], u.ipos[1], u.ipos[2]);
      tmp.set(u.ipos[0] + u.iforward[0], u.ipos[1] + u.iforward[1], u.ipos[2] + u.iforward[2]);
      v.root.lookAt(tmp);
      const speed = Math.hypot(u.vel[0], u.vel[1], u.vel[2]);
      const s = 2.2 + Math.min(speed, 26) * 0.18 + Math.sin(time * 9 + u.id.length) * 0.15;
      v.glow.scale.set(s, s, 1);
      (v.glow.material as THREE.SpriteMaterial).opacity = 0.35 + Math.min(1, speed / 12) * 0.65;
      v.ring.visible = selection.has(u.id);
      if (v.ring.visible) {
        v.ring.position.copy(v.root.position);
        v.ring.quaternion.copy(camera.quaternion);
      }
      v.trail.update(v.root.position, speed > 0.5, dt);
      v.trail.line.visible = trails;
    }
    // A ship no longer in the world (a lab world loaded or edited) takes its model with it.
    for (const [id, v] of this.ships) {
      if (seen.has(id)) continue;
      this.group.remove(v.root, v.ring, v.trail.line);
      this.ships.delete(id);
    }
  }
}
