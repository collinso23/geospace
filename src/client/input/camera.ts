import * as THREE from 'three';

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const PITCH_LIMIT = 1.52;
/** Pitch the map view eases toward once, when you first pull out to map scale. */
const MAP_PITCH = 1.0;

/**
 * Key pan and rise speed in world units a second, at speed setting 1. It grows with the square
 * root of the camera's distance: a little quicker than screen-relative up close, far calmer at map
 * zoom (about 790 units/s at 2,750 instead of 2,640). Up close it never runs more than 1.4× the
 * old screen-relative speed (0.96 × distance), so it can't whip past a ship being inspected.
 */
export function keyPanSpeed(distance: number): number {
  return Math.min(15 * Math.sqrt(distance), 1.344 * distance);
}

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
  /** The ship or sighting the camera is riding with, if any. */
  followId: string | null = null;
  /** How far out the camera may pull back: enough to see the whole map (setFarthest). */
  private farthest = 4200;
  /** Why the desired view changed since the debug recorder last looked: cause → count. */
  readonly causes = new Map<string, number>();
  /** Discrete camera events (focus, follow stop, snaps, map suggestion), for the input log. */
  onEvent: ((type: string, detail?: string) => void) | null = null;
  private mapSuggested = false;
  private saved: SavedView | null = null;
  /** The top-down / side-on snap the camera is sitting in, if any. */
  private snapped: { name: string; pitch: number } | null = null;

  constructor(readonly camera: THREE.PerspectiveCamera) {}

  private note(cause: string): void {
    this.causes.set(cause, (this.causes.get(cause) ?? 0) + 1);
  }

  private stopFollowing(why: string): void {
    if (!this.followId) return;
    this.onEvent?.('follow stop', `${this.followId} (${why})`);
    this.followId = null;
  }

  /** What it rode with is gone (a sighting faded or left): stay where it is. */
  lose(why: string): void {
    this.stopFollowing(why);
  }

  rotate(dx: number, dy: number): void {
    this.desiredYaw -= dx * 0.005;
    this.desiredPitch = clamp(this.desiredPitch + dy * 0.005, -PITCH_LIMIT, PITCH_LIMIT);
    this.note('rotate');
  }

  zoom(deltaY: number): void {
    this.desiredDistance = clamp(this.desiredDistance * Math.exp(deltaY * 0.0012), 14, this.farthest);
    this.note('zoom');
  }

  /** How far out the camera may pull back: at least 4,200, and far enough to see a map this wide (its edge's radius). */
  setFarthest(mapRadius: number): void {
    this.farthest = Math.max(4200, 2.4 * mapRadius);
  }

  /** Screen-space pan in pixels, along the horizontal plane. */
  pan(dx: number, dy: number): void {
    this.stopFollowing('pan');
    const k = this.distance * 0.0016;
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.desiredTarget.addScaledVector(right, -dx * k).addScaledVector(fwd, dy * k);
    this.note('pan');
  }

  /** Straight up or down in world space, at the same screen-relative speed as panning. */
  lift(dy: number): void {
    this.stopFollowing('rise/sink');
    this.desiredTarget.y += dy * this.distance * 0.0016;
    this.note('lift');
  }

  /** Key pan: world units to the right and forward, along the horizontal plane. */
  panWorld(right: number, forward: number): void {
    this.stopFollowing('pan');
    const r = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const f = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.desiredTarget.addScaledVector(r, right).addScaledVector(f, forward);
    this.note('pan');
  }

  /** Key rise or sink: world units straight up (negative: down). */
  liftWorld(dy: number): void {
    this.stopFollowing('rise/sink');
    this.desiredTarget.y += dy;
    this.note('lift');
  }

  /** Look at a point across, at the height looked at now (the minimap's click and drag, step 12). */
  lookAcross(x: number, z: number): void {
    this.stopFollowing('minimap');
    this.desiredTarget.x = x;
    this.desiredTarget.z = z;
    this.note('minimap');
  }

  /** `why` names what asked for the focus, for the debug log. */
  focus(point: THREE.Vector3, distance?: number, followId: string | null = null, why = 'focus'): void {
    if (this.followId !== followId) this.stopFollowing(why);
    this.desiredTarget.copy(point);
    if (distance !== undefined) this.desiredDistance = distance;
    this.followId = followId;
    const to = distance === undefined ? '' : `, distance → ${Math.round(distance)}`;
    this.onEvent?.('focus', `${why}: ${followId ? `following ${followId}` : 'fixed point'}${to}`);
    this.note('focus');
  }

  private remember(): void {
    this.saved = { target: this.desiredTarget.clone(), distance: this.desiredDistance, yaw: this.desiredYaw, pitch: this.desiredPitch };
  }

  private snap(name: string): void {
    this.onEvent?.('snap', name);
    this.note('snap');
  }

  /** Look straight down on the sector plane; again, back to the view before. */
  topDown(): void {
    this.toggleSnap('top-down', PITCH_LIMIT);
  }

  /** Look across the sector plane, to read heights; again, back to the view before. */
  sideOn(): void {
    this.toggleSnap('side-on', 0.04);
  }

  private toggleSnap(name: string, pitch: number): void {
    // Still sitting in a snapped view, not turned away from it since?
    const inSnap = this.snapped !== null && Math.abs(this.desiredPitch - this.snapped.pitch) < 0.01;
    if (inSnap && this.snapped!.name === name) return this.restore();
    if (!inSnap) this.remember();
    this.snapped = { name, pitch };
    this.desiredPitch = pitch;
    this.snap(name);
  }


  /** Return to the view before the last top-down / side-on snap. */
  restore(): void {
    this.snapped = null;
    if (!this.saved) return;
    const s = this.saved;
    this.saved = null;
    this.desiredTarget.copy(s.target);
    this.desiredDistance = s.distance;
    this.desiredYaw = s.yaw;
    this.desiredPitch = s.pitch;
    this.snap('restore');
  }

  /** Ease toward a view (a watching tab following the player's camera): as set, but smoothly, and following nothing of its own. */
  aim(target: THREE.Vector3, distance: number, yaw: number, pitch: number): void {
    this.followId = null;
    this.desiredTarget.copy(target);
    this.desiredDistance = distance;
    this.desiredYaw = yaw;
    this.desiredPitch = pitch;
  }

  /** Jump without easing (used when restoring a saved camera). */
  set(target: THREE.Vector3, distance: number, yaw: number, pitch: number): void {
    this.target.copy(target);
    this.desiredTarget.copy(target);
    this.distance = this.desiredDistance = distance;
    this.yaw = this.desiredYaw = yaw;
    this.pitch = this.desiredPitch = pitch;
    this.onEvent?.('set', 'jumped without easing');
    this.note('set');
  }

  update(dt: number, followPos: THREE.Vector3 | null): void {
    if (followPos && !followPos.equals(this.desiredTarget)) {
      this.desiredTarget.copy(followPos);
      this.note('follow');
    }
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
      if (this.desiredPitch < MAP_PITCH) {
        this.onEvent?.('map pitch suggestion', `pitch ${this.desiredPitch.toFixed(2)} → ${MAP_PITCH}`);
        this.desiredPitch = MAP_PITCH;
        this.note('map suggestion');
      }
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
