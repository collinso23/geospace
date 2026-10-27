import * as THREE from 'three';

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/**
 * Orbit camera with one continuous zoom from a single hull out to the sector map.
 * Every change sets a desired state; the rig eases toward it each frame.
 */
export class CameraRig {
  readonly target = new THREE.Vector3();
  readonly desiredTarget = new THREE.Vector3();
  distance = 170;
  desiredDistance = 170;
  yaw = 0.9;
  pitch = 0.42;
  /** Unit id the camera is riding with, if any. */
  followId: string | null = null;

  constructor(readonly camera: THREE.PerspectiveCamera) {}

  rotate(dx: number, dy: number): void {
    this.yaw -= dx * 0.005;
    this.pitch = clamp(this.pitch + dy * 0.005, -1.45, 1.45);
  }

  zoom(deltaY: number): void {
    this.desiredDistance = clamp(this.desiredDistance * Math.exp(deltaY * 0.0012), 14, 3400);
  }

  /** Screen-space pan in pixels, along the horizontal plane. */
  pan(dx: number, dy: number): void {
    this.followId = null;
    const k = this.distance * 0.0016;
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.desiredTarget.addScaledVector(right, -dx * k).addScaledVector(fwd, dy * k);
  }

  focus(point: THREE.Vector3, distance?: number, followId: string | null = null): void {
    this.desiredTarget.copy(point);
    if (distance !== undefined) this.desiredDistance = distance;
    this.followId = followId;
  }

  update(dt: number, followPos: THREE.Vector3 | null): void {
    if (followPos) this.desiredTarget.copy(followPos);
    const k = 1 - Math.exp(-dt * 7);
    this.target.lerp(this.desiredTarget, k);
    this.distance += (this.desiredDistance - this.distance) * k;
    // At map scale the view tilts toward top-down so the sector plane reads as a map.
    const pitch = this.pitch + (Math.max(this.pitch, 1.0) - this.pitch) * this.mapBlend;
    const c = Math.cos(pitch);
    this.camera.position.set(
      this.target.x + this.distance * c * Math.sin(this.yaw),
      this.target.y + this.distance * Math.sin(pitch),
      this.target.z + this.distance * c * Math.cos(this.yaw),
    );
    this.camera.lookAt(this.target);
  }

  /** 0 at ship scale, 1 at sector-map scale. */
  get mapBlend(): number {
    const t = clamp((this.distance - 420) / (900 - 420), 0, 1);
    return t * t * (3 - 2 * t);
  }
}
