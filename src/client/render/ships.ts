import * as THREE from 'three';
import type { UnitKind } from '../../shared/protocol';
import { UNIT_STATS } from '../../sim/units';
import type { InterpUnit } from '../store';
import { glowTexture } from './textures';

// Original low-poly hulls built from primitives. Noses point along +z.

const HULL = new THREE.MeshStandardMaterial({ color: 0x8d97aa, metalness: 0.35, roughness: 0.6, flatShading: true });
const DARK = new THREE.MeshStandardMaterial({ color: 0x485066, metalness: 0.4, roughness: 0.72, flatShading: true });
const ACCENT = new THREE.MeshStandardMaterial({ color: 0xd8b25a, emissive: 0x4a3608, metalness: 0.6, roughness: 0.35, flatShading: true });
const LENS = new THREE.MeshStandardMaterial({ color: 0xa6e8ff, emissive: 0x3aa6d8, emissiveIntensity: 1.3, flatShading: true });

interface Hull {
  mesh: THREE.Group;
  engine: THREE.Vector3;
  radius: number;
}

function cone(r: number, h: number, seg: number, mat: THREE.Material, z: number, forward = true): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat);
  m.rotation.x = forward ? Math.PI / 2 : -Math.PI / 2;
  m.position.z = z;
  return m;
}

function buildHull(kind: UnitKind): Hull {
  const g = new THREE.Group();
  switch (kind) {
    case 'witness_frame': {
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.3, 12, 6), HULL);
      hull.rotation.x = Math.PI / 2;
      g.add(hull);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(6.4, 0.42, 4, 6), ACCENT);
      ring.position.z = -1;
      g.add(ring);
      for (const a of [0, Math.PI / 3, -Math.PI / 3]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.35, 0.6), DARK);
        strut.rotation.z = a;
        strut.position.z = -1;
        g.add(strut);
      }
      g.add(cone(1.7, 3, 6, LENS, 7.4));
      g.add(cone(2.2, 2, 6, DARK, -6.8, false));
      return { mesh: g, engine: new THREE.Vector3(0, 0, -7.8), radius: UNIT_STATS.witness_frame.radius };
    }
    case 'parallax_scout': {
      const body = new THREE.Mesh(new THREE.OctahedronGeometry(2, 0), HULL);
      body.scale.set(0.75, 0.45, 2.3);
      g.add(body);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.18, 1.5), DARK);
      fin.position.z = -1.3;
      g.add(fin);
      for (const x of [2.8, -2.8]) {
        const tip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 1.4), ACCENT);
        tip.position.set(x, 0, -1.3);
        g.add(tip);
      }
      const lens = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), LENS);
      lens.position.z = 4.5;
      g.add(lens);
      return { mesh: g, engine: new THREE.Vector3(0, 0, -4.8), radius: UNIT_STATS.parallax_scout.radius };
    }
    case 'flow_probe': {
      g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(2.1, 0), HULL));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.22, 4, 10), ACCENT);
      ring.rotation.x = 0.35;
      g.add(ring);
      g.add(cone(0.5, 4, 5, LENS, 3.7));
      g.add(cone(1.2, 2.6, 5, DARK, -2.9, false));
      return { mesh: g, engine: new THREE.Vector3(0, 0, -4.3), radius: UNIT_STATS.flow_probe.radius };
    }
    case 'anchor': {
      // A heavy ring round a dense core, with four claws: it holds things still. Drawn for a hull
      // of 6, then scaled to its own.
      const k = UNIT_STATS.anchor.radius / 6;
      g.scale.setScalar(k);
      g.add(new THREE.Mesh(new THREE.OctahedronGeometry(2.6, 1), HULL));
      g.add(new THREE.Mesh(new THREE.TorusGeometry(5, 0.7, 6, 18), DARK));
      for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const claw = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 2.6), ACCENT);
        claw.position.set(Math.cos(a) * 5, Math.sin(a) * 5, 0.9);
        g.add(claw);
      }
      g.add(cone(1.5, 2.4, 6, DARK, -3.4, false));
      return { mesh: g, engine: new THREE.Vector3(0, 0, -4.6 * k), radius: UNIT_STATS.anchor.radius };
    }
    case 'miner': {
      // A squat body hung with a heavy ring: the resonator that raises its tide (build order step 11b).
      g.add(new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 0), HULL));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.8, 6, 12), ACCENT);
      g.add(ring);
      g.add(cone(0.6, 2.4, 6, LENS, 3));
      g.add(cone(1.3, 2, 6, DARK, -2.8, false));
      return { mesh: g, engine: new THREE.Vector3(0, 0, -4), radius: UNIT_STATS.miner.radius };
    }
    case 'gravimeter': {
      // A slim body ringed by a fine circle: it falls and orbits, listening.
      g.add(new THREE.Mesh(new THREE.OctahedronGeometry(1.8, 0), HULL));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.14, 4, 24), LENS);
      ring.rotation.y = Math.PI / 2;
      g.add(ring);
      g.add(cone(0.35, 3, 5, ACCENT, 2.6));
      g.add(cone(1, 2, 5, DARK, -2.4, false));
      return { mesh: g, engine: new THREE.Vector3(0, 0, -3.6), radius: UNIT_STATS.gravimeter.radius };
    }
    case 'mothership': {
      // The fleet's home: a long, heavy hull with a hangar ring amidships. Drawn for a hull of 6,
      // then scaled to its own.
      const k = UNIT_STATS.mothership.radius / 6;
      g.scale.setScalar(k);
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.4, 9, 8).rotateX(Math.PI / 2), HULL));
      const hangar = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.6, 6, 16), DARK);
      g.add(hangar);
      for (const a of [0, (2 * Math.PI) / 3, (-2 * Math.PI) / 3]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.6, 2.4), ACCENT);
        fin.position.set(Math.cos(a) * 2.6, Math.sin(a) * 2.6, -3);
        fin.rotation.z = a;
        g.add(fin);
      }
      g.add(cone(1.1, 2, 8, LENS, 5.4));
      g.add(cone(2, 2.4, 8, DARK, -5.6, false));
      return { mesh: g, engine: new THREE.Vector3(0, 0, -6.6 * k), radius: UNIT_STATS.mothership.radius };
    }
    case 'tender': {
      // A long body with a wide dish forward: it beams power.
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 7, 6).rotateX(Math.PI / 2), HULL));
      const dish = new THREE.Mesh(new THREE.ConeGeometry(4.2, 1.6, 12, 1, true), ACCENT);
      dish.rotation.x = -Math.PI / 2;
      dish.position.z = 4.2;
      g.add(dish);
      g.add(cone(0.4, 2.6, 5, LENS, 5.6));
      g.add(cone(1.4, 2.2, 6, DARK, -4.4, false));
      return { mesh: g, engine: new THREE.Vector3(0, 0, -5.4), radius: UNIT_STATS.tender.radius };
    }
  }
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

  update(units: InterpUnit[], selection: Set<string>, camera: THREE.Camera, dt: number, time: number): void {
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
    }
    // A ship no longer in the world (a lab world loaded or edited) takes its model with it.
    for (const [id, v] of this.ships) {
      if (seen.has(id)) continue;
      this.group.remove(v.root, v.ring, v.trail.line);
      this.ships.delete(id);
    }
  }
}
