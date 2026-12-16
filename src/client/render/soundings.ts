import * as THREE from 'three';
import type { RimSounding, Sounding, UnseenView } from '../../shared/protocol';
import { TICK_HZ } from '../../shared/version';

/** How long a sounding stays drawn, in game seconds: it fades over that time, since what it read may have moved on. */
const SHOWN_SECONDS = 600;
/** The most drawn at once (the newest). */
const MAX = 16;
/** An unexplained sounding and a thin place in the rim, and an explained sounding and the rim's usual depth (the minimap's rim marks too). */
export const AMBER = 0xffb37a;
export const PALE = 0x9fb4d8;
/** A fix that pushes: the pale green the force lab draws Nullspace in. */
const GHOST = 0x9fe6c8;
/** The most fixes drawn at once (the newest). */
const MAX_FIXES = 6;
/** The most rim soundings marked at once (the newest); the rim stays where it is, so they don't fade. */
const MAX_RIMS = 24;

/**
 * The Gravimeter's soundings (build order step 9b), each drawn where its drift was. An unexplained
 * one is an amber arrow along the pull left over, longer the more it stands clear of its error:
 * whatever gives it lies along its line, ahead if it pulls, behind if it pushes. An explained one is
 * a small pale ring: the known masses account for the pull there. A fix on something unseen is a
 * wire sphere where it puts it, as big as its error: pale green if it pushes (Nullspace), amber if it
 * pulls (a sighting nobody has found). Each fades with age. Drawn only from the player's own
 * soundings and the rules' deduction from them, so it shows nothing they haven't measured.
 */
export class SoundingLayer {
  readonly group = new THREE.Group();
  private readonly arrows: THREE.ArrowHelper[] = [];
  private readonly rings: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly fixes: THREE.LineSegments<THREE.EdgesGeometry, THREE.LineBasicMaterial>[] = [];
  private readonly rims: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];

  constructor() {
    // A rim sounding (build order step 10b): a ring where the rim begins that way, facing out; amber at a thin place.
    for (let i = 0; i < MAX_RIMS; i++) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(40, 46, 48), new THREE.MeshBasicMaterial({ color: PALE, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide }));
      ring.visible = false;
      this.rims.push(ring);
      this.group.add(ring);
    }
    for (let i = 0; i < MAX_FIXES; i++) {
      const s = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1, 2)), new THREE.LineBasicMaterial({ color: GHOST, transparent: true, depthWrite: false }));
      s.visible = false;
      s.frustumCulled = false;
      this.fixes.push(s);
      this.group.add(s);
    }
    for (let i = 0; i < MAX; i++) {
      const arrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 60, AMBER, 16, 8);
      for (const part of [arrow.line, arrow.cone]) {
        const m = part.material as THREE.Material;
        m.transparent = true;
        m.depthWrite = false;
      }
      arrow.visible = false;
      const ring = new THREE.Mesh(new THREE.RingGeometry(6, 8, 32), new THREE.MeshBasicMaterial({ color: PALE, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      ring.visible = false;
      this.arrows.push(arrow);
      this.rings.push(ring);
      this.group.add(arrow, ring);
    }
  }

  update(soundings: readonly Sounding[], unseen: readonly UnseenView[], tick: number, camera: THREE.Camera, rims: readonly RimSounding[] = []): void {
    const marked = rims.filter((r) => r.tick <= tick).slice(-MAX_RIMS);
    for (let i = 0; i < MAX_RIMS; i++) {
      const r = marked[i], ring = this.rims[i];
      ring.visible = !!r;
      if (!r) continue;
      ring.position.set(...r.at);
      ring.lookAt(r.at[0] * 2, r.at[1] * 2, r.at[2] * 2);
      ring.material.color.setHex(r.thin ? AMBER : PALE);
    }
    const placed = unseen.filter((f) => f.pos && f.tick <= tick && (tick - f.tick) / TICK_HZ < SHOWN_SECONDS).slice(-MAX_FIXES);
    for (let i = 0; i < MAX_FIXES; i++) {
      const f = placed[i], s = this.fixes[i];
      s.visible = !!f;
      if (!f) continue;
      s.position.set(...f.pos!);
      s.scale.setScalar(Math.max(30, f.posError ?? 30));
      s.material.color.setHex(f.pushes ? GHOST : AMBER);
      s.material.opacity = (f.tier === 'confirmed' ? 0.7 : 0.4) * (1 - (tick - f.tick) / TICK_HZ / SHOWN_SECONDS) + 0.1;
    }
    const shown = soundings.filter((s) => s.tick <= tick && (tick - s.tick) / TICK_HZ < SHOWN_SECONDS).slice(-MAX);
    for (let i = 0; i < MAX; i++) {
      const s = shown[i];
      const arrow = this.arrows[i], ring = this.rings[i];
      arrow.visible = !!s?.unexplained;
      ring.visible = !!s && !s.unexplained;
      if (!s) continue;
      const opacity = 0.25 + 0.75 * (1 - (tick - s.tick) / TICK_HZ / SHOWN_SECONDS);
      if (s.unexplained) {
        const clear = s.sigma > 0 ? Math.min(6, s.size / s.sigma) : 6;
        arrow.position.set(...s.pos);
        arrow.setDirection(new THREE.Vector3(...s.residual).normalize());
        arrow.setLength(60 + 30 * clear, 16, 8);
        (arrow.line.material as THREE.Material).opacity = opacity;
        (arrow.cone.material as THREE.Material).opacity = opacity;
      } else {
        ring.position.set(...s.pos);
        ring.quaternion.copy(camera.quaternion);
        ring.material.opacity = opacity;
      }
    }
  }
}
