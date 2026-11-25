import * as THREE from 'three';
import type { Sounding } from '../../shared/protocol';
import { TICK_HZ } from '../../shared/version';

/** How long a sounding stays drawn, in game seconds: it fades over that time, since what it read may have moved on. */
const SHOWN_SECONDS = 600;
/** The most drawn at once (the newest). */
const MAX = 16;
const AMBER = 0xffb37a;
const PALE = 0x9fb4d8;

/**
 * The Gravimeter's soundings (build order step 9b), each drawn where its drift was. An unexplained
 * one is an amber arrow along the pull left over, longer the more it stands clear of its error:
 * whatever gives it lies along its line, ahead if it pulls, behind if it pushes. An explained one is
 * a small pale ring: the known masses account for the pull there. Each fades with age. Drawn only
 * from the player's own soundings, so it shows nothing they haven't measured.
 */
export class SoundingLayer {
  readonly group = new THREE.Group();
  private readonly arrows: THREE.ArrowHelper[] = [];
  private readonly rings: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];

  constructor() {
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

  update(soundings: readonly Sounding[], tick: number, camera: THREE.Camera): void {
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
