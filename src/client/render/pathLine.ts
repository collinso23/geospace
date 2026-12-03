import * as THREE from 'three';
import type { Vec3 } from '../../shared/protocol';

/** Each kind of path its own colour: a coast pale blue, a ride gold, a sighting an Anchor holds violet. */
const COLOR = { coast: 0x9fe3ff, ride: 0xe3bd6b, held: 0xb79cff } as const;

/**
 * The path ahead (build order step 10c, Part 5): a dashed line where the selected sighting will
 * coast, or where a riding pair is going, with a dot where it ends. No numbers on it (pillar 1).
 */
export class PathLine {
  readonly group = new THREE.Group();
  private line: THREE.Line | null = null;
  private end: THREE.Mesh | null = null;
  private key = '';

  set(points: readonly Vec3[] | null, kind: keyof typeof COLOR = 'coast'): void {
    const key = points && points.length > 1 ? `${kind}|${points.length}|${points[0].join()}|${points[points.length - 1].join()}` : '';
    if (key === this.key) return;
    this.key = key;
    for (const o of [this.line, this.end]) {
      if (!o) continue;
      this.group.remove(o);
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
    this.line = this.end = null;
    if (!points || points.length < 2) return;
    const pts = points.map((p) => new THREE.Vector3(...p));
    let length = 0;
    for (let i = 1; i < pts.length; i++) length += pts[i].distanceTo(pts[i - 1]);
    const dash = Math.max(4, length / 160);
    this.line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineDashedMaterial({ color: COLOR[kind], dashSize: dash, gapSize: dash * 0.7, transparent: true, opacity: 0.75, depthWrite: false }),
    );
    this.line.computeLineDistances();
    this.end = new THREE.Mesh(new THREE.SphereGeometry(Math.max(3, length / 400), 10, 6), new THREE.MeshBasicMaterial({ color: COLOR[kind], transparent: true, opacity: 0.8, depthWrite: false }));
    this.end.position.copy(pts[pts.length - 1]);
    this.group.add(this.line, this.end);
  }
}
