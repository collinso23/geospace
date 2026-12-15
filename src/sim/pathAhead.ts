import { goneFromSpace, type AnomalyView, type GalaxyInfo, type OrderView, type RimSounding, type UnitView, type Vec3 } from '../shared/protocol';
import { UNIVERSE } from './crossingRules';
import { add3, dot3, len3, scale3, sub3 } from './math/vec';
import { cos } from './math/strict';
import { RIM, accelAt, rimDepth, stepFree, type Body, type Laws, type Rim } from './physics';
import { KINDS, KIND_NAME, thrustMass } from './kinds';
import { UNIT_STATS } from './units';

/**
 * The path ahead's numbers (build order step 10c, Part 5): how far ahead it looks (`seconds`, a point
 * every second, worked in steps of `dt` as the sim's are), how near the way a sighting must be to be
 * named as not weighed (`near`: an unweighed heavy flow farther off moves a coasting body by a few tens
 * of units in three minutes), and how far out, against where sightings arrive (`farOut` × the
 * layout's radius), a way goes before an unsounded rim is named. Presentation only: nothing here
 * changes what happens.
 */
export const PATH_AHEAD = { seconds: 180, dt: 0.1, near: 1000, farOut: 1.5, braking: 50 } as const;

/** What the path ahead is worked out from: the player's own view of one galaxy, and the gap beyond its rim (one frame). */
export interface PathView {
  /** Every ship in the frame, docked ones included (they add their weight to their Mothership). */
  units: readonly UnitView[];
  /** Every sighting in the frame. */
  anomalies: readonly AnomalyView[];
  /** The rim soundings of this galaxy. */
  rimSoundings: readonly RimSounding[];
  /** The galaxy's laws as the player is told them: gravity's strength and light speed (Infinity: none). */
  G: number;
  c: number;
  /** How far out sightings arrive (the layout's radius). */
  radius: number;
  /** This galaxy, and every galaxy, for where a way out of it leads. */
  here?: GalaxyInfo;
  galaxies?: readonly GalaxyInfo[];
}

/** The path ahead of a sighting, a structure in place (build order step 11g), or a riding pair. */
export interface PathAhead {
  id: string;
  /** coast: falling freely; ride: a pair's course to the point chosen; held: an Anchor has it. */
  kind: 'coast' | 'ride' | 'held';
  /** Where it goes: a point a second (coast), or its straight course (ride, a tow). */
  points: Vec3[];
  /** In words, never numbers (pillar 1): what the line shows and what it leaves out. */
  notes: string[];
  /** Sightings found near the way but not weighed: their pull is left out. */
  unweighed: string[];
}

const RIDING = new Set<OrderView['phase']>(['riding', 'flipping', 'slowing']);
const weighed = (a: AnomalyView): number | undefined => a.evidence.mass?.value;
const listed = (xs: string[]): string => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/**
 * A ship's weight as the player's view states it: its kind's, the energy in its store and charge over c²
 * (energy weighs, build order step 11f), its ballast and a ship being built, and a Mothership's every
 * docked ship whole.
 */
function shipWeight(u: UnitView, units: readonly UnitView[], c: number): number {
  const perEnergy = Number.isFinite(c) && c > 0 ? 1 / (c * c) : 0;
  const stored = u.stores ? u.stores.spin + u.stores.rhythm + u.stores.heat : 0;
  const ch = KINDS[u.kind].charge;
  const charge = ch && u.charge ? u.charge * ch.full : 0;
  const building = u.yard?.job === 'ship' ? u.yard.done : 0;
  const docked = units.filter((d) => d.dockedIn === u.id).reduce((s, d) => s + shipWeight(d, units, c), 0);
  return UNIT_STATS[u.kind].mass + (stored + charge + building) * perEnergy + (u.ballast ?? 0) + docked;
}

/** Distance from a point to the segment a→b. */
function toSegment(p: Vec3, a: Vec3, b: Vec3): number {
  const ab = sub3(b, a), L = dot3(ab, ab);
  const t = L > 0 ? Math.min(1, Math.max(0, dot3(sub3(p, a), ab) / L)) : 0;
  return len3(sub3(p, add3(a, scale3(ab, t))));
}

/**
 * The path ahead of a sighting or ship (by id) from the player's view alone: a sighting coasting under
 * the pulls the player knows of, a structure in place drifting the same way (build order step 11g), a
 * riding pair's course to the point chosen, a sighting an Anchor holds or tows. A string says why there
 * is none (a ship under its own orders, a sighting gone).
 */
export function pathAhead(id: string, v: PathView): PathAhead | string {
  const u = v.units.find((x) => x.id === id);
  if (u) {
    const o = u.order;
    const partner = o?.type === 'ride' && RIDING.has(o.phase) ? v.anomalies.find((a) => a.id === o.anomalyId) : undefined;
    if (partner) return ridePath(u, partner, v);
    // A structure an Anchor tows or holds (step 11's playtest) goes where the Anchor takes it.
    const anchor = u.placed && !u.dockedIn ? holderOf((x) => x.targetId === id, v) : undefined;
    if (anchor) return heldPath(id, u.pos, anchor);
    if (u.placed && !u.dockedIn) return coastPath({ id: u.id, pos: u.pos, vel: u.vel, radius: UNIT_STATS[u.kind].radius, mass: shipWeight(u, v.units, v.c), structure: u.name }, v);
    if (u.dockedIn) return `${u.name} is docked: it goes where its ${KIND_NAME.mothership} goes`;
    // With no orders it brakes and holds, as far as its engines can (step 11's playtest: a Mothership
    // flung out at 30 u/s, its engines weakened by ballast, was said to be kept on its way while it
    // coasted 570 past the edge).
    if (!o) {
      const weight = shipWeight(u, v.units, v.c);
      const engines = (UNIT_STATS[u.kind].accel * thrustMass(u.kind, v.c, u.carry ?? KINDS[u.kind].carry ?? 0)) / weight;
      const pull = len3(knownPull(u.id, u.pos, v)), speed = len3(u.vel);
      if (pull >= engines) {
        const p = coastPath({ id: u.id, pos: u.pos, vel: u.vel, radius: UNIT_STATS[u.kind].radius, mass: weight }, v);
        return { ...p, notes: [`${u.name} has no orders, and its engines can't hold it against the pulls you know of: it goes where they take it.`, ...p.notes] };
      }
      const stop = (speed * speed) / (2 * (engines - pull));
      if (stop > PATH_AHEAD.braking)
        return {
          id: u.id,
          kind: 'coast',
          points: [[...u.pos] as Vec3, add3(u.pos, scale3(u.vel, stop / speed))],
          notes: [`${u.name} has no orders: it brakes as hard as its engines can, and comes to rest about ${Math.round(stop)} units on, the pulls you know of counted.`],
          unweighed: [],
        };
    }
    return `${u.name} goes where its orders take it: its engines keep it on its way`;
  }
  const a = v.anomalies.find((x) => x.id === id);
  if (!a) return 'not in this galaxy';
  if (goneFromSpace(a)) return `${a.designation} is gone from space`;
  const rider = v.units.find((x) => x.order?.type === 'ride' && x.order.anomalyId === id && RIDING.has(x.order.phase));
  if (rider) return ridePath(rider, a, v);
  const holder = holderOf((x) => x.anomalyId === id, v);
  if (holder) return heldPath(id, a.pos, holder);
  return coastPath({ id: a.id, pos: a.pos, vel: a.vel, radius: a.radius, mass: weighed(a) ?? 0, sighting: a }, v);
}

/** The Anchor holding something in place or towing it, found by what its order names. */
function holderOf(names: (o: OrderView) => boolean, v: PathView): UnitView | undefined {
  return v.units.find((x) => !!x.order && names(x.order) && x.order.phase === 'holding' && (x.order.type === 'tow' || (x.order.type === 'stabilize' && !!x.order.holds?.place)));
}

/** The path of what an Anchor holds: straight to its tow's point, or held where it is. */
function heldPath(id: string, pos: Vec3, holder: UnitView): PathAhead {
  const o = holder.order!;
  const to = o.type === 'tow' ? o.target : undefined;
  return {
    id,
    kind: 'held',
    points: to ? [[...pos] as Vec3, [...to] as Vec3] : [[...pos] as Vec3],
    notes: [to ? `Towed by ${holder.name} to its point${o.orbitOf ? ', then let go in orbit' : ''}: it goes where the ${KIND_NAME.anchor} takes it.` : `Held in place by ${holder.name}.`],
    unweighed: [],
  };
}

/** The pull at `p` of the sightings the player has weighed (at the weight weighed) and their other ships. */
function knownPull(self: string, p: Vec3, v: PathView): Vec3 {
  const laws: Laws = { G: v.G, massScale: 0, c: v.c };
  const bodies: Body[] = [
    ...v.anomalies.filter((x) => !goneFromSpace(x) && weighed(x) !== undefined).map((x) => ({ id: x.id, pos: x.pos, vel: x.vel, mass: weighed(x)!, radius: x.radius })),
    ...v.units.filter((x) => !x.dockedIn && x.id !== self).map((x) => ({ id: x.id, pos: x.pos, vel: x.vel, mass: shipWeight(x, v.units, v.c), radius: UNIT_STATS[x.kind].radius })),
  ];
  return accelAt(p, bodies, laws, { exclude: self });
}

/** What coasts: a sighting (at its weighing, or pulling nothing unweighed), or a structure in place (at its stated weight). */
interface Coasting {
  id: string;
  pos: Vec3;
  vel: Vec3;
  radius: number;
  mass: number;
  sighting?: AnomalyView;
  /** A structure's name. */
  structure?: string;
}

/** The rim where the player has sounded it toward a point: the nearest sounding within UNIVERSE.sounded degrees, as the physics sees a rim. */
function soundedRim(p: Vec3, v: PathView): Rim | null {
  const r = len3(p);
  if (r === 0) return null;
  let best: RimSounding | null = null, close = cos((UNIVERSE.sounded * Math.PI) / 180);
  for (const s of v.rimSoundings) {
    const d = dot3(s.direction, p) / r;
    if (d >= close) {
      best = s;
      close = d;
    }
  }
  return best ? { edge: best.begins, width: RIM.width, depth: rimDepth(best.escape, v.c), lobes: [] } : null;
}

/** Sightings found near the way (within PATH_AHEAD.near of any point on it), not weighed, other than \`self\`. */
function unweighedNear(points: readonly Vec3[], self: string | null, v: PathView): string[] {
  const near = (x: AnomalyView) => points.some((p, i) => (i === 0 ? len3(sub3(p, x.pos)) : toSegment(x.pos, points[i - 1], p)) < PATH_AHEAD.near);
  return v.anomalies.filter((x) => x.id !== self && !goneFromSpace(x) && x.designation && weighed(x) === undefined && near(x)).map((x) => x.designation);
}

/**
 * A sighting or a structure in place coasting: stepped as the sim steps sightings (stepFree), among the
 * sightings the player has weighed (at the weight weighed, each moving as seen) and every other ship (at
 * its stated weight, moving on as it moves now), with the rim where it was sounded. Its own weight
 * doesn't change how it falls; a sighting unweighed is taken as pulling nothing.
 */
function coastPath(a: Coasting, v: PathView): PathAhead {
  const laws: Laws = { G: v.G, massScale: 0, c: v.c };
  const body = (x: { id: string; pos: Vec3; vel: Vec3; radius: number }, mass: number): Body => ({ id: x.id, pos: [...x.pos] as Vec3, vel: [...x.vel] as Vec3, mass, radius: x.radius });
  const self = body(a, a.mass);
  const known = v.anomalies.filter((x) => x.id !== a.id && !goneFromSpace(x) && weighed(x) !== undefined);
  const bodies = [self, ...known.map((x) => body(x, weighed(x)!))];
  const ships: Body[] = v.units.filter((u) => !u.dockedIn && u.id !== a.id).map((u) => ({ id: u.id, pos: [...u.pos] as Vec3, vel: [...u.vel] as Vec3, mass: shipWeight(u, v.units, v.c), radius: UNIT_STATS[u.kind].radius }));
  const per = Math.round(1 / PATH_AHEAD.dt);
  const points: Vec3[] = [[...self.pos] as Vec3];
  let leaves = false, turned = false, inRim = false, unsounded = false;
  for (let s = 0; s < PATH_AHEAD.seconds && !leaves; s++) {
    for (let k = 0; k < per; k++) {
      stepFree(bodies, ships, laws, PATH_AHEAD.dt, soundedRim(self.pos, v));
      for (const sh of ships) sh.pos = add3(sh.pos, scale3(sh.vel, PATH_AHEAD.dt));
    }
    points.push([...self.pos] as Vec3);
    const r = len3(self.pos), rim = soundedRim(self.pos, v), out = dot3(self.pos, self.vel) > 0;
    if (rim && r > rim.edge + rim.width && out) leaves = true;
    else if (rim && r > rim.edge) inRim = true;
    else if (inRim && !out) turned = true;
    if (!rim && r > PATH_AHEAD.farOut * v.radius && out) unsounded = true;
  }
  const notes: string[] = [];
  if (a.structure) notes.push(`${a.structure} is in place, its engines off for good: it drifts.`);
  if (leaves) notes.push('Out past the rim where it was sounded, faster than it lets out: it leaves the galaxy for good.');
  else if (turned) notes.push('The rim turns it back, where it was sounded.');
  if (unsounded && !leaves) notes.push('It goes far out where the rim hasn’t been sounded: the rim may turn it back there, or let it go.');
  const unweighed = unweighedNear(points, a.id, v);
  if (unweighed.length) notes.push(`Not weighed, so their pull is left out: ${listed(unweighed)}.`);
  if (a.sighting && weighed(a.sighting) === undefined && known.length) notes.push(`${a.sighting.designation} isn’t weighed: how it pulls the others is left out.`);
  if (notes.length === (a.structure ? 1 : 0)) notes.push(known.length ? 'Coasting among the sightings you have weighed and your ships.' : 'Coasting: nothing you have weighed pulls it, only your ships.');
  return { id: a.id, kind: 'coast', points, notes, unweighed };
}

/**
 * A riding pair's course: straight from its partner to the point the pair rides for (the automatic
 * ride flips by itself and comes to rest there). For a crossing, that point is on the line the
 * crossing carries into the other galaxy; out of this galaxy to a point in the gap, the line says
 * whether it reaches a galaxy; to a point far out, whether the rim on the way was sounded.
 */
function ridePath(m: UnitView, a: AnomalyView, v: PathView): PathAhead {
  const o = m.order!;
  const target = (o.target ?? a.pos) as Vec3;
  const n = 60;
  const points: Vec3[] = Array.from({ length: n + 1 }, (_, i) => add3(a.pos, scale3(sub3(target, a.pos), i / n)));
  const notes: string[] = [];
  const name = (id: string) => v.galaxies?.find((g) => g.id === id)?.name ?? id;
  if (o.goal) notes.push(`${m.name} rides ${a.designation} across the gap to ${name(o.goal.galaxy)}, and comes to rest at the point chosen there.`);
  else {
    const rimThere = soundedRim(target, v);
    if (rimThere && len3(target) > rimThere.edge) {
      const bound = boundFor(a.pos, target, v);
      notes.push(`Out past the rim where it was sounded, into the gap, on a line that ${bound ? `reaches ${bound.name}` : 'reaches no galaxy'}; the pair comes to rest at the point chosen there.`);
    } else if (!rimThere && len3(target) > PATH_AHEAD.farOut * v.radius) notes.push('To a point far out where the rim hasn’t been sounded: if the rim lies on the way, it may turn the pair back.');
    else notes.push(`${m.name} rides ${a.designation} to the point chosen, and the pair comes to rest there.`);
  }
  const unweighed = unweighedNear(points, a.id, v);
  if (unweighed.length) notes.push(`Not weighed, so their pull on the way is left out: ${listed(unweighed)}.`);
  return { id: a.id, kind: 'ride', points, notes, unweighed };
}

/** The galaxy a straight way out (from \`from\` toward \`to\`) is on a line to: where it gets as far out as each, within the cone. */
function boundFor(from: Vec3, to: Vec3, v: PathView): GalaxyInfo | undefined {
  const here = v.here?.at ?? [0, 0, 0];
  const L = len3(sub3(to, from));
  if (!v.galaxies || L === 0) return undefined;
  const d = scale3(sub3(to, from), 1 / L), coneCos = cos((UNIVERSE.cone * Math.PI) / 180);
  for (const g of v.galaxies) {
    const c = sub3(g.at, here), far = len3(c);
    if (far < 1) continue;
    const pd = dot3(from, d), t = -pd + Math.sqrt(Math.max(0, pd * pd - dot3(from, from) + far * far));
    const q = add3(from, scale3(d, t));
    if (dot3(q, c) / (len3(q) * far) >= coneCos) return g;
  }
  return undefined;
}
