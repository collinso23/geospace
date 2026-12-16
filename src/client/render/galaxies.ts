import * as THREE from 'three';
import type { GalaxyInfo, Vec3 } from '../../shared/protocol';
import { glowTexture } from './textures';

/** How far from the camera the smudges are drawn: inside the sky's dome (9,000), beyond everything else that matters. */
const SKY = 7000;

/** A galaxy's own number, from its id: its colour and its smudge's tilt come from it. */
function galaxyHash(id: string): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return h;
}

/** Each galaxy its own colour, from its id: warm or cool, never the same twice in one sky (the minimap's arrows too, step 12). */
export function galaxyColor(id: string): THREE.Color {
  return new THREE.Color().setHSL(0.05 + (galaxyHash(id) / 997) * 0.6, 0.45, 0.66);
}

interface Smudge {
  info: GalaxyInfo;
  root: THREE.Group;
  sprites: THREE.Sprite[];
  base: number[];
}

/**
 * The other galaxies in the sky (build order step 10c): each a lit smudge in its direction, as big
 * as it looks from the camera (about 8° across from the far side of the gap), public as the
 * landmarks are, so a crossing can be aimed. The galaxy in view shows too once the camera is far out
 * beyond it, in the gap. Nothing of what is in a galaxy shows: only that it is there.
 */
export class GalaxySmudges {
  readonly group = new THREE.Group();
  private smudges: Smudge[] = [];
  private viewAt: Vec3 = [0, 0, 0];
  private viewId = '';

  set(galaxies: readonly GalaxyInfo[], viewId: string): void {
    for (const s of this.smudges) this.group.remove(s.root);
    this.smudges = [];
    const view = galaxies.find((g) => g.id === viewId);
    this.viewAt = view ? view.at : [0, 0, 0];
    this.viewId = viewId;
    if (galaxies.length < 2) return;
    for (const info of galaxies) {
      const h = galaxyHash(info.id);
      const color = galaxyColor(info.id);
      const root = new THREE.Group();
      // A flattened disc of light, a bright core, and a faint halo.
      const parts: [number, number, number, number][] = [
        [1.0, 0.34, 0.5, 0.35],
        [0.32, 0.26, 0.9, 0],
        [1.8, 1.2, 0.12, 0],
      ];
      const sprites: THREE.Sprite[] = [];
      const base: number[] = [];
      for (const [w, ht, opacity, tilt] of parts) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, opacity, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, rotation: tilt + (h % 7) * 0.4 }));
        s.scale.set(w, ht, 1);
        s.userData.shape = [w, ht];
        s.renderOrder = -1;
        root.add(s);
        sprites.push(s);
        base.push(opacity);
      }
      this.group.add(root);
      this.smudges.push({ info, root, sprites, base });
    }
  }

  /** Each smudge where its galaxy is seen from the camera, as big as it looks from there. */
  update(camera: THREE.Camera): void {
    this.group.position.copy(camera.position);
    const cam = camera.position;
    for (const s of this.smudges) {
      // Its centre from the camera, in the frame of the galaxy in view.
      const d = new THREE.Vector3(s.info.at[0] - this.viewAt[0] - cam.x, s.info.at[1] - this.viewAt[1] - cam.y, s.info.at[2] - this.viewAt[2] - cam.z);
      const dist = d.length();
      // Its light spreads about twice as far as sightings arrive in it (a smudge, never a boundary).
      const reach = 2 * s.info.layout.radius;
      // The galaxy in view only from out beyond it; any galaxy fades out as the camera gets inside it.
      const fade = s.info.id === this.viewId ? smooth(4 * reach, 8 * reach, dist) : smooth(1.2 * reach, 3 * reach, dist);
      s.root.visible = fade > 0.01 && dist > 1;
      if (!s.root.visible) continue;
      const size = 2 * SKY * Math.min(1.5, reach / dist);
      s.root.position.copy(d.multiplyScalar(SKY / dist));
      s.sprites.forEach((sp, i) => {
        const [w, h] = sp.userData.shape as [number, number];
        sp.scale.set(w * size, h * size, 1);
        (sp.material as THREE.SpriteMaterial).opacity = s.base[i] * fade;
      });
    }
  }

  /** Where each smudge is drawn now (a point in the scene) and its galaxy's name, for its label. */
  labels(): { id: string; name: string; pos: Vec3 }[] {
    return this.smudges
      .filter((s) => s.root.visible)
      .map((s) => {
        const p = new THREE.Vector3().copy(s.root.position).add(this.group.position);
        return { id: s.info.id, name: s.info.name, pos: [p.x, p.y, p.z] as Vec3 };
      });
  }
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
