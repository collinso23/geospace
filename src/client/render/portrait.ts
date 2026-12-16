import * as THREE from 'three';
import type { UnitKind } from '../../shared/protocol';
import { KIND_CLIENT } from '../kinds';

/**
 * A selected ship's portrait (step 12, Part 4): its kind's own hull, the one the map draws (each kind's file
 * in src/client/kinds/), turning slowly in a small view of its own. It draws only while it is on screen, and
 * makes its renderer the first time it does, so a game with nothing selected pays nothing.
 */
export class Portrait {
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private failed = false;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 2000);
  private readonly turn = new THREE.Group();
  private readonly hulls = new Map<UnitKind, THREE.Object3D>();
  private kind: UnitKind | null = null;
  private angle = 0.6;

  constructor(private readonly size: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'portrait';
    this.canvas.style.width = this.canvas.style.height = `${size}px`;
    this.scene.add(new THREE.AmbientLight(0x8899bb, 0.9));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(3, 4, 5);
    this.scene.add(sun, this.turn);
  }

  /** The kind to show (null: none). */
  show(kind: UnitKind | null): void {
    if (kind === this.kind) return;
    this.kind = kind;
    this.turn.clear();
    if (!kind) return;
    let hull = this.hulls.get(kind);
    if (!hull) {
      const mesh = KIND_CLIENT[kind].hull().mesh;
      // Centred on its own middle, whatever its hull's shape.
      const box = new THREE.Box3().setFromObject(mesh);
      mesh.position.sub(box.getCenter(new THREE.Vector3()));
      hull = new THREE.Group().add(mesh);
      this.hulls.set(kind, hull);
    }
    this.turn.add(hull);
    const r = new THREE.Box3().setFromObject(hull).getBoundingSphere(new THREE.Sphere()).radius || 1;
    const dist = (r / Math.sin(((this.camera.fov / 2) * Math.PI) / 180)) * 0.8;
    this.camera.position.set(0, dist * 0.35, dist);
    this.camera.near = dist / 100;
    this.camera.far = dist * 4;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(0, 0, 0);
  }

  /** Each frame: turn, and draw while it is on screen. */
  tick(dt: number): void {
    if (!this.kind || this.failed || !this.canvas.isConnected || this.canvas.offsetParent === null) return;
    if (!this.renderer) {
      try {
        this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
        this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        this.renderer.setSize(this.size, this.size, false);
        this.renderer.setClearColor(0x000000, 0);
      } catch {
        // No second WebGL view to be had: the portrait stays blank, and the rest works.
        this.failed = true;
        return;
      }
    }
    this.angle += dt * 0.5;
    this.turn.rotation.y = this.angle;
    this.renderer.render(this.scene, this.camera);
  }
}
