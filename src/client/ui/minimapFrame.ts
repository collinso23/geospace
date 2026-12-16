/**
 * The minimap's frame (step 12, Part 6): the galaxy in view from above, turned so that the
 * camera's forward is up and its right is to the right, and how far the map reaches. Plain
 * maths, apart from the drawing, so it can be tested.
 */

/** The map reaches this far past where sightings arrive (as a share of that radius). */
export const REACH = 1.15;
/** When something shown lies further out, the map's reach grows in steps of this. */
export const REACH_STEP = 1.5;
/** Room kept round the farthest thing shown, as a share of its distance. */
const ROOM = 1.05;

export interface MapFrame {
  /** The galaxy's centre on the map, in pixels. */
  cx: number;
  cy: number;
  /** Pixels per world unit. */
  scale: number;
  /** The camera's yaw (CameraRig.yaw): the map turns with it. */
  yaw: number;
}

/** A point across (x, z) on the map: the camera's right to the right, its forward up (as the rig pans). */
export function toMap(f: MapFrame, x: number, z: number): [number, number] {
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
  const across = x * c - z * s;
  const ahead = -x * s - z * c;
  return [f.cx + across * f.scale, f.cy - ahead * f.scale];
}

/** The point across (x, z) under a point on the map. */
export function fromMap(f: MapFrame, px: number, py: number): [number, number] {
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
  const across = (px - f.cx) / f.scale;
  const ahead = (f.cy - py) / f.scale;
  return [across * c - ahead * s, -across * s - ahead * c];
}

/**
 * How far the map reaches from the centre: a little past where sightings arrive, grown in steps,
 * never smoothly, to keep in whatever is shown further out (a ship in the gap, the camera far out).
 * The rim, where it is known (the force lab), is drawn only once the map reaches it.
 */
export function mapReach(arrive: number, farthest: number): number {
  const base = arrive * REACH;
  const need = farthest * ROOM;
  if (need <= base) return base;
  return base * REACH_STEP ** Math.ceil(Math.log(need / base) / Math.log(REACH_STEP));
}
