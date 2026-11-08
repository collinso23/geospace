import * as THREE from 'three';
import type { LabState } from '../../shared/lab';

/**
 * The force lab's gravity view (the field of pull): balls of arrows round bodies, each arrow the pull at that point,
 * longer and redder where it is stronger, scaled to the strongest on its own sphere (or, with one
 * scale, the strongest on any of them, so lengths compare from sphere to sphere); and each body's
 * free-fall path for the next minute.
 */
export class FieldView {
  private readonly group = new THREE.Group();
  private arrows: THREE.LineSegments | null = null;
  private readonly paths: THREE.Line[] = [];

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
  }

  setField(field: LabState['field'], oneScale = false): void {
    if (this.arrows) {
      this.group.remove(this.arrows);
      this.arrows.geometry.dispose();
      this.arrows = null;
    }
    if (!field?.spheres.length) return;
    const pos: number[] = [], col: number[] = [];
    const color = new THREE.Color();
    const most = Math.max(0, ...field.spheres.map((s) => s.strongest));
    for (const s of field.spheres) {
      const strongest = oneScale ? most : s.strongest;
      if (!(s.strongest > 0)) continue;
      for (let k = 0; k < s.points.length; k += 3) {
        const a = [s.vectors[k], s.vectors[k + 1], s.vectors[k + 2]];
        const mag = Math.hypot(a[0], a[1], a[2]);
        if (mag === 0) continue;
        const t = mag / strongest;
        const len = s.radius * (0.08 + 0.34 * t);
        const p = [s.points[k], s.points[k + 1], s.points[k + 2]];
        pos.push(...p, p[0] + (a[0] / mag) * len, p[1] + (a[1] / mag) * len, p[2] + (a[2] / mag) * len);
        color.setHSL(0.62 * (1 - t), 0.85, 0.55);
        col.push(color.r * 0.35, color.g * 0.35, color.b * 0.35, color.r, color.g, color.b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.arrows = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }));
    this.group.add(this.arrows);
  }

  setPaths(paths: LabState['paths']): void {
    for (const l of this.paths) {
      this.group.remove(l);
      l.geometry.dispose();
    }
    this.paths.length = 0;
    for (const p of paths ?? []) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p.points, 3));
      const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }));
      this.paths.push(line);
      this.group.add(line);
    }
  }
}
