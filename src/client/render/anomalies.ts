import * as THREE from 'three';
import { goneFromSpace, type AnomalyView, type ProjectionFeed, type Signal } from '../../shared/protocol';
import type { InterpUnit } from '../store';
import { CLOCK_COLOR, clockState } from '../ui/clock';
import { glowTexture } from './textures';

const COLOR_DETECTED = new THREE.Color(0xb59cff);
const COLOR_PROJECTED = new THREE.Color(0x8fdcff);
const COLOR_CLASSIFIED = new THREE.Color(0xffd27a);
/** The force lab's hidden truth (dev only): never to pass for an earned shadow. */
const COLOR_LAB_TRUTH = new THREE.Color(0xe58a5a);
/** The force lab's layers (dev only, build order step 9): a Nullspace sighting's own colour, and a negative weight's tint. */
export const COLOR_NULLSPACE = new THREE.Color(0x6fe8c0);
const COLOR_NEGATIVE = new THREE.Color(0xff5c8a);
/** A signal's bearing line (the minimap's too, step 12). */
export const SIGNAL_COLOR = 0xb59cff;
/** Scratch for the lab's tones, so a frame allocates nothing. */
const labTone = new THREE.Color();
/** Points round a sighting's clock ring (one more closes it). */
const CLOCK_STEPS = 96;

interface AnomalyVisual {
  root: THREE.Group;
  haze: THREE.Sprite;
  shell: THREE.LineSegments;
  ring: THREE.Mesh;
  /** The clock: a faint full circle, and the arc of time left over it (facing the camera). */
  clock: THREE.Group;
  clockArc: THREE.Line;
  holo?: THREE.LineSegments | THREE.Line;
  verts?: THREE.Points;
  holoKind?: ProjectionFeed['kind'];
  holoObservation?: string;
}

/** A cloud point's standard size, in world units (a cloud of radius 24 holds thousands). */
const CLOUD_POINT = 1.3;

function lineMaterial(color: THREE.Color, opacity: number, vertexColors = false): THREE.LineBasicMaterial {
  return new THREE.LineBasicMaterial({
    color: vertexColors ? 0xffffff : color,
    vertexColors,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

/**
 * Anomalies as the player knows them: an unresolved distortion until a parallax pair
 * captures a shadow, then a live hologram of that shadow (redrawn from the projection
 * feed every frame), gold once classified.
 */
export class AnomalyLayer {
  readonly group = new THREE.Group();
  private readonly items = new Map<string, AnomalyVisual>();

  private create(a: AnomalyView): AnomalyVisual {
    const root = new THREE.Group();
    const haze = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTexture(), color: COLOR_DETECTED, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
    );
    haze.scale.setScalar(a.radius * 3.2);
    root.add(haze);
    const shell = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(a.radius, 1)),
      lineMaterial(COLOR_DETECTED, 0.18),
    );
    root.add(shell);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(a.radius * 1.25, a.radius * 1.25 + 0.8, 72),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide }),
    );
    ring.visible = false;
    root.add(ring);
    // The clock ring: from the top, clockwise, as much of the circle as it has time left.
    const circle = Array.from({ length: CLOCK_STEPS + 1 }, (_, i) => {
      const t = Math.PI / 2 - (i / CLOCK_STEPS) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(t), Math.sin(t), 0);
    });
    const clock = new THREE.Group();
    const track = new THREE.Line(new THREE.BufferGeometry().setFromPoints(circle), new THREE.LineBasicMaterial({ color: 0x3a4f78, transparent: true, opacity: 0.35, depthWrite: false }));
    const clockArc = new THREE.Line(new THREE.BufferGeometry().setFromPoints(circle), new THREE.LineBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false }));
    for (const l of [track, clockArc]) l.frustumCulled = false;
    clock.add(track, clockArc);
    clock.scale.setScalar(a.radius * 1.55);
    clock.visible = false;
    root.add(clock);
    this.group.add(root);
    const v: AnomalyVisual = { root, haze, shell, ring, clock, clockArc };
    this.items.set(a.id, v);
    return v;
  }

  private ensureHolo(v: AnomalyVisual, a: AnomalyView): void {
    const p = a.projection!;
    // Geometry depends only on kind and point count; live previews and captures share it.
    if ((v.holo || v.verts) && v.holoKind === p.kind && v.holoObservation === `${p.points.length}`) return;
    if (v.holo) {
      v.root.remove(v.holo);
      v.holo.geometry.dispose();
      v.holo = undefined;
    }
    if (v.verts) {
      v.root.remove(v.verts);
      v.verts.geometry.dispose();
      v.verts = undefined;
    }
    v.holoKind = p.kind;
    v.holoObservation = `${p.points.length}`;
    if (p.kind === 'cloud') {
      // A cloud is its points alone: thousands of soft dots, each faint, so where they pile up glows.
      const cg = new THREE.BufferGeometry();
      cg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.points.length), 3));
      cg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.points.length).fill(1), 3));
      v.verts = new THREE.Points(
        cg,
        new THREE.PointsMaterial({ vertexColors: true, map: glowTexture(), size: CLOUD_POINT, sizeAttenuation: true, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      // Its extent changes as it turns in its own space.
      v.verts.frustumCulled = false;
      v.root.add(v.verts);
      return;
    }
    const g = new THREE.BufferGeometry();
    if (p.kind === 'discrete') {
      const edgeCount = (p.edges?.length ?? 0) / 2;
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(edgeCount * 6), 3));
      // Many edges overlap in a shadow; keep each one faint so additive blending doesn't wash out.
      v.holo = new THREE.LineSegments(g, lineMaterial(COLOR_PROJECTED, 0.42));
      const vg = new THREE.BufferGeometry();
      vg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.points.length), 3));
      vg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.points.length).fill(1), 3));
      v.verts = new THREE.Points(
        vg,
        new THREE.PointsMaterial({ vertexColors: true, size: 2.6, sizeAttenuation: true, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      v.root.add(v.verts);
    } else {
      const n = p.points.length / 3;
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      const colors = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const k = 0.08 + 0.92 * (i / (n - 1)) ** 1.4;
        colors.set([k, k, k], i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      v.holo = new THREE.Line(g, lineMaterial(COLOR_PROJECTED, 0.8, true));
    }
    v.holo.frustumCulled = false;
    v.root.add(v.holo);
  }

  /** `cloudPointSize`: the player's setting, a multiple of a cloud point's standard size. */
  update(list: AnomalyView[], selectedId: string | null, camera: THREE.Camera, time: number, cloudPointSize = 1, clockRings = true): void {
    const seen = new Set<string>();
    for (const a of list) {
      seen.add(a.id);
      const v = this.items.get(a.id) ?? this.create(a);
      // A faded sighting is gone from space; the logbook keeps it.
      v.root.visible = !goneFromSpace(a);
      if (!v.root.visible) continue;
      v.root.position.set(a.pos[0], a.pos[1], a.pos[2]);
      const color = a.labTruth ? COLOR_LAB_TRUTH : a.state === 'classified' ? COLOR_CLASSIFIED : a.state === 'projected' ? COLOR_PROJECTED : COLOR_DETECTED;
      // The force lab's marks (dev only: only a lab world sets them): a Nullspace sighting is a ghost in
      // its own colour, its glow faint and its outline clear; a negative weight is tinted. A hologram keeps its colour.
      const ghost = import.meta.env.DEV && a.labLayer === 'null';
      const tint = import.meta.env.DEV && (ghost || a.labNegative) ? labTone.copy(ghost ? COLOR_NULLSPACE : color).lerp(COLOR_NEGATIVE, a.labNegative ? 0.6 : 0) : color;
      const hm = v.haze.material as THREE.SpriteMaterial;
      hm.color.copy(tint);
      hm.opacity = (a.state === 'detected' ? 0.42 + 0.18 * Math.sin(time * 1.7) : 0.16) * (ghost ? 0.45 : 1);
      v.shell.rotation.set(time * 0.05, time * 0.08, 0);
      const sm = v.shell.material as THREE.LineBasicMaterial;
      sm.color.copy(tint);
      sm.opacity = (a.state === 'detected' ? 0.2 + 0.08 * Math.sin(time * 2.3) : 0.05) + (ghost ? 0.25 : 0);
      v.ring.visible = a.id === selectedId;
      if (v.ring.visible) v.ring.quaternion.copy(camera.quaternion);
      v.clock.visible = clockRings && !!a.clock;
      if (v.clock.visible && a.clock) {
        v.clock.quaternion.copy(camera.quaternion);
        v.clockArc.geometry.setDrawRange(0, Math.max(2, Math.round(a.clock.left * CLOCK_STEPS) + 1));
        const m = v.clockArc.material as THREE.LineBasicMaterial;
        const state = clockState(a.clock, a.fading);
        m.color.setHex(CLOCK_COLOR[state]);
        m.opacity = state === 'fading' ? 0.55 + 0.4 * Math.sin(time * 5) : 0.9;
      }

      if (a.projection) {
        this.ensureHolo(v, a);
        const p = a.projection;
        const r = a.radius;
        if (p.kind === 'cloud') {
          (v.verts!.material as THREE.PointsMaterial).size = CLOUD_POINT * cloudPointSize;
          const vp = v.verts!.geometry.attributes.position as THREE.BufferAttribute;
          const arr = vp.array as Float32Array;
          const n = Math.min(arr.length, p.points.length);
          for (let i = 0; i < n; i++) arr[i] = p.points[i] * r;
          vp.needsUpdate = true;
          // Where its parts meet from this view, the points glow amber, as stacked corners do.
          const vc = v.verts!.geometry.attributes.color as THREE.BufferAttribute;
          for (let i = 0; i < vc.count; i++) vc.setXYZ(i, color.r, color.g, color.b);
          for (const i of p.stacked ?? []) if (i < vc.count) vc.setXYZ(i, 1, 0.55, 0.25);
          vc.needsUpdate = true;
        } else if (p.kind === 'discrete') {
          (v.holo!.material as THREE.LineBasicMaterial).color.copy(color);
          const pos = v.holo!.geometry.attributes.position as THREE.BufferAttribute;
          const e = p.edges ?? [];
          for (let k = 0; k < e.length; k += 2) {
            const ia = e[k] * 3, ib = e[k + 1] * 3;
            pos.setXYZ(k, p.points[ia] * r, p.points[ia + 1] * r, p.points[ia + 2] * r);
            pos.setXYZ(k + 1, p.points[ib] * r, p.points[ib + 1] * r, p.points[ib + 2] * r);
          }
          pos.needsUpdate = true;
          const vp = v.verts!.geometry.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < p.points.length; i++) (vp.array as Float32Array)[i] = p.points[i] * r;
          vp.needsUpdate = true;
          // Points that hide others from this view glow amber.
          const vc = v.verts!.geometry.attributes.color as THREE.BufferAttribute;
          const stacked = new Set(p.stacked ?? []);
          for (let i = 0; i < vc.count; i++) {
            if (stacked.has(i)) vc.setXYZ(i, 1, 0.55, 0.25);
            else vc.setXYZ(i, 1, 1, 1);
          }
          vc.needsUpdate = true;
        } else {
          const pos = v.holo!.geometry.attributes.position as THREE.BufferAttribute;
          const arr = pos.array as Float32Array;
          const n = Math.min(arr.length, p.points.length);
          for (let i = 0; i < n; i++) arr[i] = p.points[i] * r;
          pos.needsUpdate = true;
          const tint = a.state === 'classified' ? COLOR_CLASSIFIED : COLOR_PROJECTED;
          const col = v.holo!.geometry.attributes.color as THREE.BufferAttribute;
          const count = col.count;
          for (let i = 0; i < count; i++) {
            const k = 0.06 + 0.94 * (i / (count - 1)) ** 1.4;
            col.setXYZ(i, tint.r * k, tint.g * k, tint.b * k);
          }
          col.needsUpdate = true;
        }
      }
    }
    for (const [id, v] of this.items) {
      if (!seen.has(id)) {
        this.group.remove(v.root);
        this.items.delete(id);
      }
    }
  }
}

/** Bearing-only disturbances: dashed rays from the sensing ship. */
export class SignalLayer {
  readonly group = new THREE.Group();
  private readonly pool: THREE.Line[] = [];

  update(signals: Signal[], units: InterpUnit[], time: number): void {
    const byId = new Map(units.map((u) => [u.id, u]));
    while (this.pool.length < signals.length) {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]);
      const line = new THREE.Line(
        g,
        new THREE.LineDashedMaterial({ color: SIGNAL_COLOR, dashSize: 7, gapSize: 5, transparent: true, depthWrite: false }),
      );
      line.frustumCulled = false;
      this.pool.push(line);
      this.group.add(line);
    }
    this.pool.forEach((line, i) => {
      const s = signals[i];
      const from = s && byId.get(s.fromUnitId);
      line.visible = !!from;
      if (!s || !from) return;
      const len = 120 + 160 * s.strength;
      const a = new THREE.Vector3(...from.ipos);
      const b = a.clone().add(new THREE.Vector3(...s.bearing).multiplyScalar(len));
      line.geometry.setFromPoints([a.clone().add(new THREE.Vector3(...s.bearing).multiplyScalar(12)), b]);
      line.computeLineDistances();
      (line.material as THREE.LineDashedMaterial).opacity = 0.35 + 0.35 * (0.5 + 0.5 * Math.sin(time * 2.2 + i));
    });
  }
}
