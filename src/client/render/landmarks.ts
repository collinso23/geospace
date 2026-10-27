import * as THREE from 'three';
import type { SectorLayout } from '../../shared/protocol';
import { glowTexture } from './textures';

/**
 * Distant structures beyond the sector edge. They never move and never matter to the
 * simulation — they exist so that "up", "far" and "where was I" mean something in open space.
 */
export class LandmarkLayer {
  readonly group = new THREE.Group();
  private readonly spinners: THREE.Object3D[] = [];

  set(layout: SectorLayout | null): void {
    this.group.clear();
    this.spinners.length = 0;
    if (!layout) return;
    for (const lm of layout.landmarks) {
      const color = new THREE.Color().setHSL(0.55 + lm.hue * 0.35, 0.45, 0.62);
      const root = new THREE.Group();
      root.position.set(...lm.pos);
      if (lm.kind === 'nebula') {
        for (let i = 0; i < 3; i++) {
          const s = new THREE.Sprite(
            new THREE.SpriteMaterial({ map: glowTexture(), color, opacity: 0.16 - i * 0.04, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
          );
          s.scale.setScalar(lm.size * (2.4 + i * 1.3));
          s.position.set((i - 1) * lm.size * 0.4, (i % 2) * lm.size * 0.2, 0);
          root.add(s);
        }
      } else {
        const geometry = lm.kind === 'lattice' ? new THREE.IcosahedronGeometry(lm.size, 1) : new THREE.TorusGeometry(lm.size, lm.size * 0.08, 6, 36);
        const lines = new THREE.LineSegments(
          new THREE.EdgesGeometry(geometry),
          new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }),
        );
        lines.rotation.set(lm.hue * 3, lm.hue * 5, 0);
        root.add(lines);
        const core = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: glowTexture(), color, opacity: 0.12, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
        );
        core.scale.setScalar(lm.size * 1.6);
        root.add(core);
        this.spinners.push(lines);
      }
      this.group.add(root);
    }
  }

  update(dt: number): void {
    for (const s of this.spinners) s.rotation.y += dt * 0.01;
  }
}
