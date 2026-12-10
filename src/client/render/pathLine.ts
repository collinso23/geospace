import * as THREE from 'three';
import type { Vec3 } from '../../shared/protocol';
import type { PathAhead } from '../../sim/pathAhead';

/** Each kind of path its own colour: a coast pale blue, a ride gold, a sighting an Anchor holds violet. */
const COLOR = { coast: 0x9fe3ff, ride: 0xe3bd6b, held: 0xb79cff } as const;

interface Drawn {
  key: string;
  line: THREE.Line;
  end: THREE.Mesh;
}

/**
 * The paths ahead (build order step 10c, Part 5; many at once since step 11g): a dashed line for each,
 * where a sighting or a structure in place will coast, or where a riding pair is going, with a dot where
 * it ends. No numbers on them (pillar 1).
 */
export class PathLines {
  readonly group = new THREE.Group();
  private readonly drawn = new Map<string, Drawn>();

  set(paths: readonly PathAhead[]): void {
    const live = new Set<string>();
    for (const p of paths) {
      if (p.points.length < 2) continue;
      live.add(p.id);
      const key = `${p.kind}|${p.points.length}|${p.points[0].join()}|${p.points[p.points.length - 1].join()}`;
      const old = this.drawn.get(p.id);
      if (old?.key === key) continue;
      if (old) this.remove(p.id, old);
      this.drawn.set(p.id, this.build(p.points, p.kind, key));
    }
    for (const [id, d] of this.drawn) if (!live.has(id)) this.remove(id, d);
  }

  private build(points: readonly Vec3[], kind: keyof typeof COLOR, key: string): Drawn {
    const pts = points.map((p) => new THREE.Vector3(...p));
    let length = 0;
    for (let i = 1; i < pts.length; i++) length += pts[i].distanceTo(pts[i - 1]);
    const dash = Math.max(4, length / 160);
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineDashedMaterial({ color: COLOR[kind], dashSize: dash, gapSize: dash * 0.7, transparent: true, opacity: 0.75, depthWrite: false }),
    );
    line.computeLineDistances();
    const end = new THREE.Mesh(new THREE.SphereGeometry(Math.max(3, length / 400), 10, 6), new THREE.MeshBasicMaterial({ color: COLOR[kind], transparent: true, opacity: 0.8, depthWrite: false }));
    end.position.copy(pts[pts.length - 1]);
    this.group.add(line, end);
    return { key, line, end };
  }

  private remove(id: string, d: Drawn): void {
    for (const o of [d.line, d.end]) {
      this.group.remove(o);
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
    this.drawn.delete(id);
  }
}
