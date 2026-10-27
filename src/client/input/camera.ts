import * as THREE from 'three';

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const PITCH_LIMIT = 1.52;
/** Pitch the map view eases toward once, when you first pull out to map scale. */
const MAP_PITCH = 1.0;

interface SavedView {
  target: THREE.Vector3;
  distance: number;
  yaw: number;
  pitch: number;
}

/**
 * Orbit camera with one continuous zoom from a single hull out to the sector map.
 * Every change sets a desired state; the rig eases toward it each frame. The player
 * always owns pitch — the map only *suggests* a readable angle once on the way out.
 */
export class CameraRig {
  readonly target = new THREE.Vector3();
  readonly desiredTarget = new THREE.Vector3();
  distance = 170;
  desiredDistance = 170;
  yaw = 0.9;
  desiredYaw = 0.9;
  pitch = 0.42;
  desiredPitch = 0.42;
  /** Unit id the camera is riding with, if any. */
  followId: string | null = null;
  private mapSuggested = false;
  private saved: SavedView | null = null;

  constructor(readonly camera: THREE.PerspectiveCamera) {}

  rotate(dx: number, dy: number): void {
    this.desiredYaw -= dx * 0.005;
    this.desiredPitch = clamp(this.desiredPitch + dy * 0.005, -PITCH_LIMIT, PITCH_LIMIT);
  }

  zoom(deltaY: number): void {
    this.desiredDistance = clamp(this.desiredDistance * Math.exp(deltaY * 0.0012), 14, 4200);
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

  private remember(): void {
    this.saved = { target: this.desiredTarget.clone(), distance: this.desiredDistance, yaw: this.desiredYaw, pitch: this.desiredPitch };
  }

  /** Look straight down on the sector plane. */
  topDown(): void {
    this.remember();
    this.desiredPitch = PITCH_LIMIT;
  }

  /** Look across the sector plane, to read heights. */
  sideOn(): void {
    this.remember();
    this.desiredPitch = 0.04;
  }

  /** Return to the view before the last top-down / side-on snap. */
  restore(): void {
    if (!this.saved) return;
    const s = this.saved;
    this.saved = null;
    this.desiredTarget.copy(s.target);
    this.desiredDistance = s.distance;
    this.desiredYaw = s.yaw;
    this.desiredPitch = s.pitch;
  }

  /** Jump without easing (used when restoring a saved camera). */
  set(target: THREE.Vector3, distance: number, yaw: number, pitch: number): void {
    this.target.copy(target);
    this.desiredTarget.copy(target);
    this.distance = this.desiredDistance = distance;
    this.yaw = this.desiredYaw = yaw;
    this.pitch = this.desiredPitch = pitch;
  }

  update(dt: number, followPos: THREE.Vector3 | null): void {
    if (followPos) this.desiredTarget.copy(followPos);
    const k = 1 - Math.exp(-dt * 7);
    const kr = 1 - Math.exp(-dt * 14);
    this.target.lerp(this.desiredTarget, k);
    this.distance += (this.desiredDistance - this.distance) * k;
    this.yaw += (this.desiredYaw - this.yaw) * kr;
    this.pitch += (this.desiredPitch - this.pitch) * kr;

    // One suggestion per trip out to map scale; after that the player's pitch rules.
    const blend = this.mapBlend;
    if (blend > 0.5 && !this.mapSuggested) {
      this.mapSuggested = true;
      if (this.desiredPitch < MAP_PITCH) this.desiredPitch = MAP_PITCH;
    } else if (blend < 0.2) {
      this.mapSuggested = false;
    }

    const c = Math.cos(this.pitch);
    this.camera.position.set(
      this.target.x + this.distance * c * Math.sin(this.yaw),
      this.target.y + this.distance * Math.sin(this.pitch),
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
