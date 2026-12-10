import * as THREE from 'three';
import type { Reach } from '../coverage';

/** The resolving reach's colour (the violet the Witness Frame's sphere had) and the hearing reach's (amber). */
const RESOLVE_COLOR = 0xb59cff;
const HEAR_COLOR = 0xf0b878;
/** How bright each is close in, and how much brighter zoomed out (the map scale). */
const RESOLVE_OPACITY = 0.07;
const HEAR_OPACITY = 0.045;
const MAP_GAIN = 1.8;

/**
 * Coverage (build order step 11g): what each ship and structure senses, drawn as faint wire spheres at
 * every zoom, brighter zoomed out. Its resolving reach in violet; its hearing reach, where it has one,
 * fainter and in amber: the Witness Frame's, and a ward's (a listening buoy's). Spheres are pooled and
 * share one geometry, so drawing every ship costs little.
 */
export class CoverageLayer {
  readonly group = new THREE.Group();
  private readonly geometry = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1, 2));
  private readonly resolveMat = new THREE.LineBasicMaterial({ color: RESOLVE_COLOR, transparent: true, depthWrite: false });
  private readonly hearMat = new THREE.LineBasicMaterial({ color: HEAR_COLOR, transparent: true, depthWrite: false });
  private readonly pool: THREE.LineSegments[] = [];

  update(reaches: readonly Reach[], mapBlend: number): void {
    const gain = 1 + (MAP_GAIN - 1) * mapBlend;
    this.resolveMat.opacity = RESOLVE_OPACITY * gain;
    this.hearMat.opacity = HEAR_OPACITY * gain;
    let n = 0;
    const sphere = (pos: Reach['pos'], radius: number, mat: THREE.LineBasicMaterial) => {
      let s = this.pool[n];
      if (!s) {
        s = new THREE.LineSegments(this.geometry, mat);
        s.frustumCulled = false;
        this.pool.push(s);
        this.group.add(s);
      }
      s.material = mat;
      s.position.set(pos[0], pos[1], pos[2]);
      s.scale.setScalar(radius);
      s.visible = true;
      n++;
    };
    for (const r of reaches) {
      if (r.resolve > 0) sphere(r.pos, r.resolve, this.resolveMat);
      if (r.hear > 0) sphere(r.pos, r.hear, this.hearMat);
    }
    for (let i = n; i < this.pool.length; i++) this.pool[i].visible = false;
  }
}
