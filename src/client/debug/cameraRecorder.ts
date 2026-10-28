import type { CameraRig } from '../input/camera';
import type { InputLogEntry } from '../input/controls';

/**
 * Dev diagnostics for camera glitches. Records *why* the camera moved — in 200 ms
 * buckets, merged into stretches with one set of causes — and saves an incident
 * when the player presses B. Read from the console: __geoDebug.camera(),
 * __geoDebug.incidents().
 */

const BUCKET_MS = 200;
const KEEP_ENTRIES = 1500;
/** A wheel event this recent still counts as the player's hand on the wheel. */
const WHEEL_HELD_MS = 400;
const INCIDENTS_KEY = 'geometrica.debug.camera-incidents';
const KEEP_INCIDENTS = 8;
/** History an incident keeps from before the mark, and how long it keeps watching after. */
const BEFORE_MS = 20_000;
const AFTER_MS = 3_000;

/** What the input layer believes the player is holding right now. */
export interface HeldInput {
  /** Held keys, e.g. "wq". */
  keys: string;
  /** Pointer button held down, if any. */
  button: number | null;
  /** Milliseconds since the last wheel event (capped). */
  wheelAgoMs: number;
}

interface CamState {
  target: [number, number, number];
  distance: number;
  yaw: number;
  pitch: number;
}

/** A stretch of camera motion with one set of causes. */
export interface MotionEntry {
  /** performance.now() in ms — the input log's clock. */
  t0: number;
  t1: number;
  /**
   * Causes joined with "+": rotate, zoom, pan, lift, focus, snap, set, follow, map suggestion.
   * "settle" means easing toward a view that was already chosen.
   */
  kind: string;
  counts: Record<string, number>;
  following: string | null;
  /** Input held during the stretch; "" when hands-off. */
  held: string;
  /** Moved while nothing was held and the wheel was still. */
  handsOff: boolean;
  from: CamState;
  to: CamState;
}

export interface CameraIncident {
  n: number;
  /** Wall-clock time of the mark. */
  at: string;
  /** performance.now() at the mark (resets on reload). */
  t: number;
  tick: number;
  camera: CamState & { desired: CamState; followId: string | null; mapBlend: number; held: HeldInput };
  motionBefore: MotionEntry[];
  inputBefore: InputLogEntry[];
  /** Filled in AFTER_MS after the mark. */
  motionAfter: MotionEntry[] | null;
  inputAfter: InputLogEntry[] | null;
}

interface Bucket {
  t0: number;
  t1: number;
  counts: Record<string, number>;
  held: Set<string>;
  handsOff: boolean;
  following: string | null;
  from: CamState;
  to: CamState;
  moved: boolean;
}

const round = (x: number, k: number) => Math.round(x * k) / k;
const vec = (v: { x: number; y: number; z: number }): [number, number, number] => [round(v.x, 100), round(v.y, 100), round(v.z, 100)];

function actual(rig: CameraRig): CamState {
  return { target: vec(rig.target), distance: round(rig.distance, 100), yaw: round(rig.yaw, 1e4), pitch: round(rig.pitch, 1e4) };
}

function desired(rig: CameraRig): CamState {
  return { target: vec(rig.desiredTarget), distance: round(rig.desiredDistance, 100), yaw: round(rig.desiredYaw, 1e4), pitch: round(rig.desiredPitch, 1e4) };
}

function same(a: CamState, b: CamState): boolean {
  return a.distance === b.distance && a.yaw === b.yaw && a.pitch === b.pitch && a.target.every((x, i) => x === b.target[i]);
}

export class CameraRecorder {
  /** Recent camera motion, oldest first. */
  readonly entries: MotionEntry[] = [];
  private bucket: Bucket | null = null;
  private last: CamState | null = null;

  /** Once per frame, after the rig has updated. Drains the rig's cause counts. */
  sample(now: number, rig: CameraRig, input: HeldInput): void {
    const s = actual(rig);
    const prev = this.last ?? s;
    this.last = s;
    if (this.bucket && now - this.bucket.t0 >= BUCKET_MS) this.flush();
    const b = (this.bucket ??= { t0: now, t1: now, counts: {}, held: new Set(), handsOff: true, following: null, from: prev, to: s, moved: false });
    for (const [cause, n] of rig.causes) b.counts[cause] = (b.counts[cause] ?? 0) + n;
    rig.causes.clear();
    b.t1 = now;
    b.to = s;
    b.moved ||= !same(prev, s);
    b.following = rig.followId ?? b.following;
    const wheel = input.wheelAgoMs < WHEEL_HELD_MS;
    if (input.keys) b.held.add(`keys ${input.keys}`);
    if (input.button !== null) b.held.add(`button ${input.button}`);
    if (wheel) b.held.add('wheel');
    if (input.keys || input.button !== null || wheel) b.handsOff = false;
  }

  /** Close the current bucket; merge it into the last entry when nothing about it differs. */
  private flush(): void {
    const b = this.bucket;
    this.bucket = null;
    if (!b) return;
    const causes = Object.keys(b.counts).sort();
    if (!b.moved && causes.length === 0) return;
    const kind = causes.join('+') || 'settle';
    const held = [...b.held].join(', ');
    const prev = this.entries[this.entries.length - 1];
    const contiguous = prev && b.t0 - prev.t1 < BUCKET_MS * 1.5;
    if (contiguous && prev.kind === kind && prev.held === held && prev.handsOff === b.handsOff && prev.following === b.following) {
      prev.t1 = Math.round(b.t1);
      prev.to = b.to;
      for (const c of causes) prev.counts[c] = (prev.counts[c] ?? 0) + b.counts[c];
      return;
    }
    this.entries.push({
      t0: Math.round(b.t0),
      t1: Math.round(b.t1),
      kind,
      counts: b.counts,
      following: b.following,
      held,
      handsOff: b.handsOff,
      from: b.from,
      to: b.to,
    });
    if (this.entries.length > KEEP_ENTRIES) this.entries.shift();
  }

  /**
   * Save the last 20 s of camera motion and input as an incident (B key), then add
   * what happens in the next 3 s. Incidents survive reloads. Returns the incident number.
   */
  mark(tick: number, rig: CameraRig, held: HeldInput, inputLog: readonly InputLogEntry[]): number {
    const now = performance.now();
    this.flush();
    const saved = CameraRecorder.incidents();
    const n = (saved[saved.length - 1]?.n ?? 0) + 1;
    const incident: CameraIncident = {
      n,
      at: new Date().toISOString(),
      t: Math.round(now),
      tick,
      camera: { ...actual(rig), desired: desired(rig), followId: rig.followId, mapBlend: round(rig.mapBlend, 100), held },
      motionBefore: this.entries.filter((e) => e.t1 >= now - BEFORE_MS),
      inputBefore: inputLog.filter((e) => e.t >= now - BEFORE_MS),
      motionAfter: null,
      inputAfter: null,
    };
    saveIncident(incident);
    setTimeout(() => {
      this.flush();
      incident.motionAfter = this.entries.filter((e) => e.t1 > now);
      incident.inputAfter = inputLog.filter((e) => e.t > now);
      saveIncident(incident);
    }, AFTER_MS);
    return n;
  }

  static incidents(): CameraIncident[] {
    try {
      return JSON.parse(localStorage.getItem(INCIDENTS_KEY) ?? '[]') as CameraIncident[];
    } catch {
      return [];
    }
  }
}

function saveIncident(incident: CameraIncident): void {
  try {
    const all = CameraRecorder.incidents().filter((i) => i.n !== incident.n);
    all.push(incident);
    localStorage.setItem(INCIDENTS_KEY, JSON.stringify(all.slice(-KEEP_INCIDENTS)));
  } catch {
    /* best-effort: storage may be full or blocked */
  }
}
