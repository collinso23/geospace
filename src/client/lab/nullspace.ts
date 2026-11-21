import * as THREE from 'three';
import { COLOR_NULLSPACE } from '../render/anomalies';

/**
 * The force lab's Nullspace (dev only, build order step 9): a faint sphere of rings in Nullspace's
 * own colour at the radius it occupies, drawn while Nullspace is in view. Until Nullspace has a
 * spawner of its own (step 9a, Part 3), that radius is the sector's spawning radius, where Part 3's
 * Nullspace radius starts.
 */
export class NullspaceSphere {
  private readonly lines: THREE.LineSegments;

  constructor(scene: THREE.Scene) {
    const pts: number[] = [];
    const seg = 72;
    const ring = (at: (t: number) => [number, number, number], span: number) => {
      for (let i = 0; i < seg; i++) pts.push(...at((i / seg) * span), ...at(((i + 1) / seg) * span));
    };
    // Seven circles of latitude and twelve half-circles of longitude, on a sphere of radius 1.
    for (let k = 1; k < 8; k++) {
      const y = Math.cos((k / 8) * Math.PI), r = Math.sin((k / 8) * Math.PI);
      ring((t) => [r * Math.cos(t), y, r * Math.sin(t)], 2 * Math.PI);
    }
    for (let m = 0; m < 12; m++) {
      const a = (m / 12) * 2 * Math.PI;
      ring((t) => [Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)], Math.PI);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: COLOR_NULLSPACE, transparent: true, opacity: 0.16, depthWrite: false }));
    this.lines.visible = false;
    this.lines.frustumCulled = false;
    scene.add(this.lines);
  }

  /** Drawn or not, and at what radius. */
  set(shown: boolean, radius: number): void {
    this.lines.visible = shown && radius > 0;
    this.lines.scale.setScalar(Math.max(radius, 1));
  }
}
