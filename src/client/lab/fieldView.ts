import * as THREE from 'three';
import type { LabState } from '../../shared/lab';

/** Weakest and strongest pulls the arrows tell apart (units/s²), on a log scale. */
const WEAK = 0.01, STRONG = 10;
const span = Math.log10(STRONG / WEAK);
const shade = (a: number) => Math.min(1, Math.max(0, Math.log10(Math.max(a, WEAK) / WEAK) / span));

/**
 * The force lab's gravity view: arrows of pull across a grid, flat or upright (longer and redder where it is
 * stronger, on a log scale), and each body's free-fall path for the next minute.
 */
export class FieldView {
  private readonly group = new THREE.Group();
  private arrows: THREE.LineSegments | null = null;
  private readonly paths: THREE.Line[] = [];

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
  }

  setField(field: LabState['field']): void {
    if (this.arrows) {
      this.group.remove(this.arrows);
      this.arrows.geometry.dispose();
      this.arrows = null;
    }
    if (!field) return;
    const { center, half, n, axes, vectors } = field;
    const [u, v] = axes;
    const cell = (2 * half) / (n - 1);
    const pos: number[] = [], col: number[] = [];
    const color = new THREE.Color();
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const k = (i * n + j) * 3;
        const a = [vectors[k], vectors[k + 1], vectors[k + 2]];
        const mag = Math.hypot(a[0], a[1], a[2]);
        if (mag === 0) continue;
        const t = shade(mag);
        const len = cell * (0.15 + 0.75 * t);
        const a0 = -half + cell * j, b0 = -half + cell * i;
        const p = [0, 1, 2].map((k) => center[k] + a0 * u[k] + b0 * v[k]);
        pos.push(...p, p[0] + (a[0] / mag) * len, p[1] + (a[1] / mag) * len, p[2] + (a[2] / mag) * len);
        color.setHSL(0.62 * (1 - t), 0.85, 0.55);
        col.push(color.r * 0.35, color.g * 0.35, color.b * 0.35, color.r, color.g, color.b);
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
