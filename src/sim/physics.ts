import type { Vec3 } from '../shared/protocol';
import { add3, cross3, dot3, len3, scale3, sub3 } from './math/vec';
import { acos, cos, exp, sin, sq } from './math/strict';
import type { Rng } from './rng';

/**
 * Real vacuum physics: Newton's gravity, with motion that never reaches light speed (kickVelocity).
 * Everything with mass pulls everything else, bodies coast, and nothing slows for free. Pure and deterministic: bodies are summed in the order
 * given. Nothing here knows about sectors, so the same rules hold anywhere; a sector only says
 * where its rim is, a steep hill that holds whatever coasts slower than its escape speed (RIM).
 */
export interface Laws {
  /** Gravity's strength: the game's G. */
  G: number;
  /** Mass per unit of an anomaly's motion energy × size³ (see anomalyMass). */
  massScale: number;
  /**
   * Light speed: 100 in the game, Infinity in the lab's Newtonian scenarios. Nothing with weight
   * reaches it (kickVelocity), clocks slow deep in a pull and moving fast (clockRate), and spinning
   * masses drag what passes (spinPull).
   */
  c: number;
  /**
   * The pull between the two layers (build order step 9; the force lab only): what a body in one
   * layer feels of a body in the other, against the same pull within a layer. −1 (absent): they
   * push, as hard as they would pull. 0: nothing. +1: they pull, as within a layer.
   */
  cross?: number;
}

/** No gravity at all: the hand-placed test fixtures, where nothing moves unless sent. */
export const NO_GRAVITY: Laws = { G: 0, massScale: 0, c: Infinity };

export interface Body {
  id: string;
  pos: Vec3;
  vel: Vec3;
  mass: number;
  /** Inside this the body's pull falls toward its centre (a uniform ball). */
  radius: number;
  /** Its angular momentum, for the Spin preview (rigid shapes, finite light speed only). */
  spin?: Vec3;
  /** Set by stepFree: how many steps it took in the last one (1 in open space, more in a close pass). */
  steps?: number;
  /**
   * Which copy of space it is in (build order step 9): absent, Realspace; 'null', Nullspace, the
   * same space again, whose bodies push ours where ours would pull (layerFactor). Invented: the
   * second premise. Its other form is a weight below zero (the force lab only): a body that pushes
   * whatever it would pull, and still falls as everything does, so beside a positive weight the two
   * run away together.
   */
  layer?: 'null';
}

const relativity = (laws: Laws) => Number.isFinite(laws.c) && laws.c > 0;
const lit = (c: number) => Number.isFinite(c) && c > 0;

/**
 * How a pull between two bodies counts: 1 within a layer, `Laws.cross` between the layers (−1
 * unless the lab sets it). The same both ways, so a push is equal and opposite, as a pull is.
 */
export function layerFactor(a: Body['layer'], b: Body['layer'], laws: Laws): number {
  return a === b ? 1 : (laws.cross ?? -1);
}

/** γ = 1/√(1 − v²/c²) for a speed (1 with no light speed). Kept finite a hair under light speed. */
export function lorentzFactor(speed: number, c: number): number {
  if (!lit(c)) return 1;
  return 1 / Math.sqrt(Math.max(1 - (speed * speed) / (c * c), 1e-15));
}

/** Momentum per unit weight, u = γv (v itself with no light speed). */
export function properVelocity(v: Vec3, c: number): Vec3 {
  if (!lit(c)) return v;
  return scale3(v, lorentzFactor(len3(v), c));
}

/** The velocity a momentum per unit weight u carries: u / √(1 + |u|²/c²), always under light speed. */
export function fromProper(u: Vec3, c: number): Vec3 {
  if (!lit(c)) return u;
  return scale3(u, 1 / Math.sqrt(1 + dot3(u, u) / (c * c)));
}

/**
 * A kick under light speed `c`: a push changes a body's momentum per unit weight (u = γv), never
 * its velocity directly: u += a·h, then v = u / √(1 + |u|²/c²). Momentum grows without limit while
 * the speed only nears c, so nothing with weight reaches it and no energy is deleted. A steady push
 * in a line is a constant proper acceleration. With no light speed it is v + a·h, exactly Newton.
 *
 * Special relativity's motion in Newton's gravity, not general relativity: sound while speeds and
 * wells stay well under light's (v²/c² and 2Φ/c² small; in the game at most about 0.2). Orbits
 * then turn a sixth as fast as general relativity says (the relativistic Kepler problem), and a
 * moving body pulls by its rest weight.
 */
export function kickVelocity(v: Vec3, a: Vec3, h: number, c: number): Vec3 {
  if (!lit(c)) return [v[0] + a[0] * h, v[1] + a[1] * h, v[2] + a[2] * h];
  const u = properVelocity(v, c);
  return fromProper([u[0] + a[0] * h, u[1] + a[1] * h, u[2] + a[2] * h], c);
}

/** The energy of a body's motion: (γ − 1)·m·c², written as m·γ²v²/(γ + 1) so it stays exact at low speed; ½mv² with no light speed. */
export function kineticEnergy(m: number, v: Vec3, c: number): number {
  const g = lorentzFactor(len3(v), c);
  return (m * g * g * dot3(v, v)) / (g + 1);
}

/** The speed of a circular orbit where G·M/r is `k`: γ·v² = k under light speed (√k with none). */
export function circularSpeed(k: number, c: number): number {
  if (!lit(c)) return Math.sqrt(k);
  const q = k / (c * c);
  return Math.sqrt((2 * k) / (q + Math.sqrt(q * q + 4)));
}

/** Who is being pulled: itself (never pulled by itself), its size, and how it moves (the Spin preview). */
export interface Receiver {
  exclude?: string;
  /** Its radius: two bodies that overlap pull each other by the inside-ball law of the larger. */
  radius?: number;
  vel?: Vec3;
  /** Bodies farther than this are skipped (Infinity in a sector; a chunked world will need less). */
  cutoff?: number;
  /** Its layer (absent: Realspace): bodies in the other layer count by Laws.cross. */
  layer?: Body['layer'];
}

/**
 * Gravity at a point from every body except `excludeId`: G·M/r² toward each. Inside a body
 * (r < R) the pull is G·M·r/R³, the inside of a uniform ball (Newton's shell theorem), so it is
 * continuous at the surface and zero at the centre.
 *
 * Action and reaction: for two bodies that overlap, the inside-ball law of the larger one sets the
 * pull both ways, so each pulls the other with equal and opposite force (a ship deep inside an
 * anomaly is pulled toward its centre, and pulls the anomaly back just as hard, which for a light
 * ship is next to nothing).
 *
 * Layers (build order step 9): a body in the other layer counts by `Laws.cross`, a push unless the
 * lab sets it otherwise. A weight below zero pushes too, by this same formula.
 */
export function accelAt(pos: Vec3, bodies: readonly Body[], laws: Laws, who: Receiver = {}): Vec3 {
  if (laws.G === 0) return [0, 0, 0];
  const { exclude, radius = 0, vel, cutoff = Infinity, layer } = who;
  let ax = 0, ay = 0, az = 0;
  if (vel && relativity(laws)) {
    const s = spinPull(pos, vel, bodies, laws, exclude, layer);
    ax += s[0];
    ay += s[1];
    az += s[2];
  }
  for (const b of bodies) {
    if (b.id === exclude || b.mass === 0) continue;
    const f = layerFactor(layer, b.layer, laws);
    if (f === 0) continue;
    const dx = b.pos[0] - pos[0], dy = b.pos[1] - pos[1], dz = b.pos[2] - pos[2];
    const r2 = dx * dx + dy * dy + dz * dz;
    if (r2 > cutoff * cutoff) continue;
    const R = Math.max(b.radius, radius, 1e-6);
    const r = Math.sqrt(r2);
    const k = (f * laws.G * b.mass) / (r >= R ? r2 * r : R * R * R);
    ax += k * dx;
    ay += k * dy;
    az += k * dz;
  }
  return [ax, ay, az];
}

/**
 * The Spin preview (frame-dragging; finite light speed only): a spinning mass drags moving things
 * sideways. The Lense–Thirring acceleration of general relativity's weak-field limit, as used in
 * satellite geodesy (IERS Conventions 2010, eq. 10.12 with γ = 1):
 *   a = (2G / (c² r³)) · [ (3/r²)(r × v)(r · J) + v × J ]
 * with r from the spinning body, v relative to it and J its angular momentum. It turns an
 * orbit's plane about J at 2GJ / (c² a³) (tested in lab/scenarios/lense-thirring.json).
 */
export function spinPull(pos: Vec3, vel: Vec3, bodies: readonly Body[], laws: Laws, excludeId?: string, layer?: Body['layer']): Vec3 {
  let out: Vec3 = [0, 0, 0];
  for (const b of bodies) {
    if (b.id === excludeId || !b.spin) continue;
    // Across the layers its drag counts as its pull does.
    const f = layerFactor(layer, b.layer, laws);
    if (f === 0) continue;
    const r = sub3(pos, b.pos);
    const d = Math.max(len3(r), b.radius);
    const v = sub3(vel, b.vel);
    const k = (2 * f * laws.G) / (laws.c * laws.c * d * d * d);
    const term = add3(scale3(cross3(r, v), (3 * dot3(r, b.spin)) / (d * d)), cross3(v, b.spin));
    out = add3(out, scale3(term, k));
  }
  return out;
}

/**
 * How deep a point sits in the gravity well (positive): Σ G·M/r, and G·M·(3R² − r²)/(2R³) inside
 * a body. Clocks deep in a well run slow (the lab's relativity preview). Beside what pushes (a body
 * in the other layer, or a weight below zero) it is below zero, a hill, and clocks there run fast.
 */
export function potentialAt(pos: Vec3, bodies: readonly Body[], laws: Laws, who: Receiver = {}): number {
  if (laws.G === 0) return 0;
  let phi = 0;
  for (const b of bodies) {
    if (b.id === who.exclude || b.mass === 0) continue;
    const f = layerFactor(who.layer, b.layer, laws);
    if (f === 0) continue;
    const r = Math.sqrt(sq(b.pos[0] - pos[0]) + sq(b.pos[1] - pos[1]) + sq(b.pos[2] - pos[2]));
    const R = Math.max(b.radius, who.radius ?? 0, 1e-6);
    phi += f * (r >= R ? (laws.G * b.mass) / r : (laws.G * b.mass * (3 * R * R - r * r)) / (2 * R * R * R));
  }
  return phi;
}

/**
 * Close passes, stepped finer. A pair of moving bodies steps at most `share` of its own free-fall
 * time √(r³ / (G·(m₁ + m₂))), with r at least the larger radius, in halves of the step, never finer
 * than 2^-`finest` of it. Everything else keeps the whole step.
 *
 * Why so fine: crossing a body's surface, where its pull changes slope (it grows with distance
 * inside, falls off outside), costs about (ω·dt)²/2 of the energy, with ω = √(G·M/R³) the body's own
 * inner rhythm. At one 0.1 s step that was 0.2% a crossing for a heavy body; at this share it is
 * about 0.00001. In the live sector a pair is refined in about 4% of ticks.
 */
export const CLOSE_PASS = { share: 0.005, finest: 8 } as const;

const dist2 = (p: Vec3, q: Vec3) => sq(p[0] - q[0]) + sq(p[1] - q[1]) + sq(p[2] - q[2]);

/**
 * The level a pair of moving bodies steps at over a step of `dt`: 0 for the whole step, ℓ for
 * 2^-ℓ of it. From the closer of where they are and where drifting `dt` would take them, so a run
 * reversed chooses the same levels and retraces itself (the time-symmetric choice: Hut, Makino and
 * McMillan 1995). A pair farther than its reach, where its free-fall time is long enough for the
 * whole step, is found by distance alone.
 *
 * By the sizes of the two weights, and of the pull between their layers: a matched pair of opposite
 * weights adds to nothing yet runs away together, and a push needs its fine steps as a pull does.
 */
export function pairLevel(a: Body, b: Body, laws: Laws, dt: number): number {
  const M = Math.abs(layerFactor(a.layer, b.layer, laws)) * (Math.abs(a.mass) + Math.abs(b.mass));
  if (!(laws.G > 0) || !(M > 0)) return 0;
  const { share, finest } = CLOSE_PASS;
  // Its free-fall time reaches the whole step at r³ = G·M·(dt/share)²: compared as r2³ against
  // (G·M·(dt/share)²)², so no cube root (exact arithmetic only, build order step 10a).
  const q = dt / share;
  const reach3 = laws.G * M * q * q;
  const R = Math.max(a.radius, b.radius);
  const r2 = Math.max(Math.min(dist2(a.pos, b.pos), dist2(add3(a.pos, scale3(a.vel, dt)), add3(b.pos, scale3(b.vel, dt)))), R * R);
  if (r2 * r2 * r2 >= reach3 * reach3) return 0;
  const step = share * Math.sqrt((r2 * Math.sqrt(r2)) / (laws.G * M));
  // The fewest halvings of the step that bring it within `step` (in place of ⌈log₂(dt/step)⌉).
  let level = 1;
  while (level < finest && dt / (1 << level) > step) level++;
  return level;
}

/**
 * One step for bodies that move under gravity alone (sightings): kick, drift, kick (velocity
 * Verlet), which keeps orbits from creeping. `sources` pull on them but are moved elsewhere (ships
 * fly by thrust, in whole steps); through the step they coast at their velocity, so a body moving
 * with a ship feels it where it is rather than where it was as the step began (build order step
 * 10c: at a ride's 80 u/s the ship would lag 8 units behind a 54-unit gap, its pull wrong by
 * nearly a fifth). Past the edge the `rim` pulls them back (RIM); a body whose step
 * touches its shell takes that pull at its own finer level (rimLevel), as a close pair does.
 *
 * A pair in a close pass steps finer (CLOSE_PASS): the pull is split into groups by each pair's
 * level, and each group is kicked at its own rate inside the coarser ones' steps, everything drifting
 * at the finest rate present (multiple time steps by pairs, r-RESPA: Tuckerman, Berne and Martyna
 * 1992; Pelupessy, Jänes and Portegies Zwart 2012). Every kick is between two bodies, equal and
 * opposite, so momentum stays exact. Level 0 holds the far pairs, the ships' pulls, the rim's pull
 * on bodies far from its shell, and the Spin preview's drag. With no pair close and nothing at the
 * rim, it is exactly one Verlet step.
 *
 * Under light speed each kick changes momentum, not velocity (kickVelocity); the drift still moves
 * each body at its velocity. The motion's energy then depends on momentum alone, so the steps stay
 * symplectic, and momentum Σ m·γv stays exact.
 */
export function stepFree(bodies: Body[], sources: readonly Body[], laws: Laws, dt: number, rim: Rim | null = null): void {
  const moving = sources.map((s) => ({ ...s, pos: [...s.pos] as Vec3 }));
  const all = [...bodies, ...moving];
  const close: { a: Body; b: Body; level: number }[] = [];
  const partners = new Map<Body, Set<Body>>();
  let deepest = 0;
  for (let i = 0; i < bodies.length; i++)
    for (let j = i + 1; j < bodies.length; j++) {
      const level = pairLevel(bodies[i], bodies[j], laws, dt);
      if (level === 0) continue;
      close.push({ a: bodies[i], b: bodies[j], level });
      for (const [x, y] of [[bodies[i], bodies[j]], [bodies[j], bodies[i]]]) {
        const s = partners.get(x) ?? new Set<Body>();
        s.add(y);
        partners.set(x, s);
      }
      deepest = Math.max(deepest, level);
    }
  // The rim's own level for each body (0 for most: inside the edge, its pull is nothing).
  const rimAt = bodies.map((b) => rimLevel(b.pos, b.vel, dt, rim));
  for (const level of rimAt) deepest = Math.max(deepest, level);
  bodies.forEach((b, i) => (b.steps = 1 << rimAt[i]));
  for (const p of close) p.a.steps = Math.max(p.a.steps!, (1 << p.level)), (p.b.steps = Math.max(p.b.steps!, (1 << p.level)));
  const kick = (level: number, h: number) => {
    if (level === 0) {
      // Everything but each body's close partners (for a body in no close pass, all of it, as ever),
      // and the rim's pull for a body far from its shell.
      const a = bodies.map((b, i) => {
        const near = partners.get(b);
        const pull = accelAt(b.pos, near ? all.filter((o) => !near.has(o)) : all, laws, { exclude: b.id, radius: b.radius, vel: b.vel, layer: b.layer });
        return rimAt[i] === 0 ? add3(pull, rimAccel(b.pos, rim)) : pull;
      });
      bodies.forEach((b, i) => (b.vel = kickVelocity(b.vel, a[i], h, laws.c)));
      return;
    }
    // The rim's steep pull on bodies at its shell, at their level.
    bodies.forEach((b, i) => {
      if (rimAt[i] === level) b.vel = kickVelocity(b.vel, rimAccel(b.pos, rim), h, laws.c);
    });
    for (const p of close) {
      if (p.level !== level) continue;
      const pa = accelAt(p.a.pos, [p.b], laws, { radius: p.a.radius, vel: p.a.vel, layer: p.a.layer });
      const pb = accelAt(p.b.pos, [p.a], laws, { radius: p.b.radius, vel: p.b.vel, layer: p.b.layer });
      p.a.vel = kickVelocity(p.a.vel, pa, h, laws.c);
      p.b.vel = kickVelocity(p.b.vel, pb, h, laws.c);
    }
  };
  const advance = (level: number, h: number): void => {
    kick(level, h / 2);
    if (level < deepest) {
      advance(level + 1, h / 2);
      advance(level + 1, h / 2);
    } else {
      for (const b of bodies) b.pos = add3(b.pos, scale3(b.vel, h));
      for (const s of moving) s.pos = add3(s.pos, scale3(s.vel, h));
    }
    kick(level, h / 2);
  };
  advance(0, dt);
}

/**
 * How fast a clock runs here, against one far away and at rest (finite light speed only; 1
 * otherwise): deep in a gravity well and moving fast, time passes slower; high on the rim's hill,
 * faster. The weak-field form √(1 − 2Φ/c² − v²/c²), floored at 5% so a clock never stops.
 */
export function clockRate(pos: Vec3, vel: Vec3, bodies: readonly Body[], laws: Laws, who: Receiver = {}, rim: Rim | null = null): number {
  if (!relativity(laws)) return 1;
  const c2 = laws.c * laws.c;
  const phi = potentialAt(pos, bodies, laws, who) - rimPotential(pos, rim);
  return Math.sqrt(Math.max(0.0025, 1 - (2 * phi) / c2 - dot3(vel, vel) / c2));
}

/**
 * What an anomaly weighs, from its own motion: the energy of its motion per unit size, times its
 * size³, times one law. Its parts move at its size × their speed at size 1, so this is its size ×
 * the speed of its parts², the form astronomers use to weigh a star cluster from how fast its stars
 * move and how big it is (the virial mass), scaled down by `massScale`: about 1/22 of what would
 * hold it together by its own gravity, since its rule holds it, not its weight. The whole object
 * counts, hidden directions included. This is the game's rule for how much there is of it; heat
 * added later weighs ΔE/c² on top (heatedMass).
 */
export function anomalyMass(energy: number, size: number, laws: Laws): number {
  return laws.massScale * size * size * size * energy;
}

/**
 * A galaxy's rim (build order step 10a), in place of the old spring wall. Past the edge a hill rises
 * across a thin shell: Φ = D(n̂)·S((r − edge)/width), with S a smootherstep (its slope and its
 * curve start and end at nothing, so a body crossing it loses nothing to the step). Its pull −∇Φ is
 * the same for every weight, sign included, as a galaxy's pull is, so leaving is a check on speed
 * alone: what coasts out with c²(γ − 1) above D(n̂) leaves. Beyond the shell the hill is level.
 *
 * A world rule standing in for a galaxy's pull, as the map's edge always was: a real galaxy pulls
 * gently and far, and only fuel keeps a rocket in. This shell is thin so that its pull is steeper
 * than any engine (it peaks at 1.875·D/width: 171 units/s² where deepest, 103 at a thin place's
 * centre, against engines of 6 to 14), so ships stay in by physics, and a ship may be sent anywhere.
 * Every number was measured first (build order step 10a, Part 0).
 *
 * `escape`: the speed that just leaves where the rim is deepest (40: above anything a sighting
 * reaches, below the best fling). `width`: the shell's thickness. Thin places: `lobes` directions
 * from the seed, no two nearer than `apart` (a cosine: 60°), each lowering the depth by
 * `cut`·D·exp(`kappa`·(n̂·ĉ − 1)): 30° across at half depth, so a centre lets out 31.8 units/s.
 * `level`: a body whose step touches the shell takes its pull at 2^-level of the step (1/128 of a
 * tick: through a bounce its energy stays within a few millionths, as the old wall's did).
 */
export const RIM = { escape: 40, width: 10, lobes: 3, cut: 0.4, kappa: 20.3, apart: 0.5, level: 7 } as const;

/** A thin place: its direction, how much shallower its centre is (a share of the depth), and how narrow. */
export interface RimLobe {
  dir: Vec3;
  cut: number;
  kappa: number;
}

/** A rim as the physics sees it: where it starts, how thick and deep it is, and its thin places. */
export interface Rim {
  edge: number;
  width: number;
  depth: number;
  lobes: readonly RimLobe[];
}

/** The depth a body climbs to leave at speed `escape`: c²(γ − 1), or escape²/2 with no light speed. */
export function rimDepth(escape: number, c: number): number {
  if (!lit(c)) return (escape * escape) / 2;
  if (!(escape < c)) return Infinity;
  return c * c * (1 / Math.sqrt(1 - (escape * escape) / (c * c)) - 1);
}

/** The speed that just climbs a depth: the inverse of rimDepth. */
export function rimEscape(depth: number, c: number): number {
  if (!lit(c)) return Math.sqrt(2 * depth);
  const g = 1 + depth / (c * c);
  return c * Math.sqrt(1 - 1 / (g * g));
}

/** Thin places from a seeded stream: random directions, no two nearer than `RIM.apart`. */
export function rimLobes(rng: Rng, count: number = RIM.lobes): RimLobe[] {
  const lobes: RimLobe[] = [];
  for (let tries = 0; lobes.length < count && tries < 1000; tries++) {
    const z = rng.range(-1, 1);
    const th = rng.range(0, 2 * Math.PI);
    const s = Math.sqrt(1 - z * z);
    const dir: Vec3 = [s * cos(th), z, s * sin(th)];
    if (lobes.every((l) => dot3(l.dir, dir) <= RIM.apart)) lobes.push({ dir, cut: RIM.cut, kappa: RIM.kappa });
  }
  return lobes;
}

/** The rim's depth along direction `n` (a unit vector), and its slope against `n` (not yet projected across it). */
function depthAlong(n: Vec3, rim: Rim): { depth: number; slope: Vec3 } {
  let depth = rim.depth;
  let slope: Vec3 = [0, 0, 0];
  for (const l of rim.lobes) {
    const e = rim.depth * l.cut * exp(l.kappa * (dot3(n, l.dir) - 1));
    depth -= e;
    slope = add3(slope, scale3(l.dir, -e * l.kappa));
  }
  return { depth, slope };
}

/** The smootherstep and its slope: 0 to 1 across [0, 1], level at both ends to its second slope. */
const smoother = (x: number) => x * x * x * (10 + x * (6 * x - 15));
const smootherSlope = (x: number) => 30 * x * x * (1 - x) * (1 - x);

/** How high a point sits on the rim's hill (energy per unit weight; 0 inside the edge or with no rim). */
export function rimPotential(pos: Vec3, rim: Rim | null): number {
  if (!rim) return 0;
  const r = len3(pos);
  const x = (r - rim.edge) / rim.width;
  if (!(x > 0)) return 0;
  return depthAlong(scale3(pos, 1 / r), rim).depth * (x >= 1 ? 1 : smoother(x));
}

/**
 * The rim's pull here: −∇Φ, toward the centre across the shell, and gently toward the thin places
 * round it (the depth changes from one direction to the next). The same for every weight.
 */
export function rimAccel(pos: Vec3, rim: Rim | null): Vec3 {
  if (!rim) return [0, 0, 0];
  const r = len3(pos);
  const x = (r - rim.edge) / rim.width;
  if (!(x > 0)) return [0, 0, 0];
  const n = scale3(pos, 1 / r);
  const { depth, slope } = depthAlong(n, rim);
  const s = x >= 1 ? 1 : smoother(x);
  const up = x >= 1 ? 0 : (depth * smootherSlope(x)) / rim.width;
  const across = scale3(sub3(slope, scale3(n, dot3(slope, n))), s / r);
  return scale3(add3(scale3(n, up), across), -1);
}

/**
 * The level a body steps at in the rim's pull: `RIM.level` while its step touches the shell, 0
 * otherwise. From where it is and where drifting `dt` would take it, so a run reversed chooses the
 * same (as pairLevel). A straight path is farthest from the centre at one of its ends; a path that
 * stays beyond the shell feels only the thin places' gentle sideways pull, so it takes whole steps.
 */
export function rimLevel(pos: Vec3, vel: Vec3, dt: number, rim: Rim | null): number {
  if (!rim) return 0;
  const end = add3(pos, scale3(vel, dt));
  if (Math.max(len3(pos), len3(end)) < rim.edge) return 0;
  const d = sub3(end, pos);
  const dd = dot3(d, d);
  const t = dd > 0 ? Math.min(1, Math.max(0, -dot3(pos, d) / dd)) : 0;
  return len3(add3(pos, scale3(d, t))) > rim.edge + rim.width ? 0 : RIM.level;
}

/**
 * Tides in a close fly-by. Passing near another, a body's near side is pulled harder than its far
 * side; the stretch puts heat into its own motion, taken from the two bodies' motion past each other
 * (tidal shocks: Spitzer 1958). `reach`: passes farther than this heat nothing worth working out.
 * `notice`: a change counts once its own motion runs `pace` faster, or its weight has moved
 * `weight` (beyond a weighing's own error), since the last change counted.
 */
export const TIDES = { reach: 600, notice: { pace: 0.05, weight: 0.01 }, least: 0.001 } as const;

/**
 * A close pass, if two bodies are at their nearest within the next `dt` (build order step 10a,
 * Part 2b): how near, and how much of a fly-by's tidal shock it gives. Judged from their two-body
 * orbit as it stands now, with nothing stored, so a world picked up again finds the same passes.
 *
 * - **How much:** (1 − (r_near/r_far)³)², from the orbit's nearest and farthest points. A tide falls
 *   as 1/r³ and a shock's heat goes as the square of the change in it, so a fly-by from far off
 *   (unbound, or a push) gives all of it, an eccentric orbit part of it at each close approach, and
 *   a round orbit, whose tide never changes, nothing. Below `TIDES.least`, no pass.
 * - **When:** on a bound orbit that stays outside both bodies, only as the orbit reaches its nearest
 *   point (Kepler's equation gives the time to it): once an orbit. A fly-by, or a fall through a
 *   body (whose pull inside isn't Kepler's), when the straight-line closest approach falls in `dt`.
 *
 * An approximation, flagged. It replaces taking every tick a pair was closing and its straight-line
 * closest approach fell in the tick, which on a near-round orbit was about a hundred "passes" a
 * minute and spiralled companions into their cores within minutes.
 */
export function closePass(a: Body, b: Body, laws: Laws, dt: number): { minDist: number; change: number } | null {
  const r = sub3(a.pos, b.pos), v = sub3(a.vel, b.vel);
  const closing = dot3(r, v), v2 = dot3(v, v);
  if (closing >= 0 || !(v2 > 0)) return null;
  const straight = () => {
    const t = -closing / v2;
    return t < dt ? len3(add3(r, scale3(v, t))) : null;
  };
  const mu = laws.G * layerFactor(a.layer, b.layer, laws) * (a.mass + b.mass);
  const d = len3(r);
  const R = Math.max(a.radius, b.radius, 1e-6);
  // Its energy in the softened well (inside a ball the well is shallower).
  const eps = mu > 0 ? 0.5 * v2 - (d >= R ? mu / d : (mu * (3 * R * R - d * d)) / (2 * R * R * R)) : 1;
  if (eps >= 0) {
    const minDist = straight();
    return minDist === null ? null : { minDist, change: 1 };
  }
  const h = len3(cross3(r, v));
  const e = Math.min(1, Math.sqrt(Math.max(0, 1 + (2 * eps * h * h) / (mu * mu))));
  const k = (1 - e) / (1 + e);
  const change = (1 - k * k * k) * (1 - k * k * k);
  if (change < TIDES.least) return null;
  const axis = -mu / (2 * eps);
  const near = axis * (1 - e);
  if (near < R) {
    const minDist = straight();
    return minDist === null ? null : { minDist, change };
  }
  // Closing, so past its farthest point: the time to its nearest, from its eccentric anomaly.
  const E = acos(Math.min(1, Math.max(-1, (1 - d / axis) / e)));
  const t = (E - e * sin(E)) / Math.sqrt(mu / (axis * axis * axis));
  return t < dt ? { minDist: near, change } : null;
}

/** What a body's tides depend on: its weight and radius (Body), its hidden size, the long-run energy of its motion per unit size, and its pace. */
export interface TidalBody extends Body {
  size: number;
  energy: number;
  pace: number;
  /** Its weight by the weight law alone, before any heat (anomalyMass; absent: its weight). */
  rest?: number;
}

/** The energy of a body's own motion in game units: its weight by the weight law × size² × the energy of its motion per unit size, at its pace. */
export function internalEnergy(b: Pick<TidalBody, 'mass' | 'size' | 'energy' | 'pace' | 'rest'>): number {
  return (b.rest ?? b.mass) * b.size * b.size * b.energy * b.pace * b.pace;
}

/**
 * What a sighting weighs once tides have heated it: its weight by the weight law (`rest`), plus the
 * heat in its own motion, which weighs ΔE/c² (energy has weight, E = mc²). Its motion's energy is
 * rest × size² × energy × pace², so the heat is that less its value at pace 1. With no light speed
 * heat weighs nothing; at the game's (100) a light body whose motion runs twice as fast weighs a
 * few percent more.
 */
export function heatedMass(rest: number, size: number, energy: number, pace: number, c: number): number {
  return rest * (1 + (size * size * energy * (pace * pace - 1)) / (c * c));
}

/**
 * The heat a fly-by puts into a body: Spitzer's tidal shock, (4/3)·G²·M²·m·⟨r²⟩ / (b⁴·V²), with
 * ⟨r²⟩ = 3/5·size² (a uniform ball) and b⁴ softened to (b² + R²)² for passes through a body (R the
 * larger radius), as for Plummer spheres. A slow pass heats less than the impulse estimate, since
 * its own motion answers smoothly: × (1 + x²)^(−3/2), with x its own rhythm × the pass's duration
 * (Weinberg 1994; Gnedin and Ostriker 1999). Its rhythm is √(2 · energy) × pace.
 */
export function tidalHeat(on: Pick<TidalBody, 'mass' | 'size' | 'energy' | 'pace'>, by: { mass: number }, minDist: number, speed: number, R: number, G: number): number {
  if (!(G > 0) || !(speed > 0)) return 0;
  const b2 = minDist * minDist + R * R;
  const shock = ((4 / 3) * G * G * by.mass * by.mass * on.mass * 0.6 * on.size * on.size) / (b2 * b2 * speed * speed);
  const x = (Math.sqrt(2 * Math.max(on.energy, 0)) * on.pace * Math.sqrt(b2)) / speed;
  const soft = 1 + x * x;
  return shock / (soft * Math.sqrt(soft));
}

/** What a fly-by leaves each body: its weight, pace and velocity, and the heat it took. */
export interface TidalOutcome {
  a: { mass: number; pace: number; vel: Vec3; heat: number };
  b: { mass: number; pace: number; vel: Vec3; heat: number };
}

/**
 * A close pass between two moving bodies, at its closest (`minDist`): a fly-by, or one body falling
 * to and fro through another. Each takes its tidal heat into its own motion: its internal energy E
 * grows by ΔE, so its pace rises by √(1 + ΔE/E), and it weighs ΔE/c² more (heatedMass). The book
 * stays closed: the pair's momentum is kept, and their motion past each other is set so that the
 * motion, every pull (with the new weights, `others` included) and both internal energies add up to
 * what they were. Heat the motion can't pay for is cut to fit. Since heat weighs ΔE/c² and light
 * speed is kept well above the deepest pull, weight gained deep in a pull can't pay for more heat
 * than it costs, so falls don't run away. A body falling to and fro does lose its swing to heat, pass
 * by pass, until the swing stays inside the other, where the tide no longer changes: tidal capture
 * (Fabian, Pringle and Rees 1975). Null when nothing changes.
 *
 * Across the layers (build order step 9) the pull counts by `Laws.cross`, and the tide with it: the
 * stretch is real whichever way the pull points. A weight that isn't above zero is left alone.
 * `change`: the share of a fly-by's shock this pass gives (tideChange; 1 for a fly-by).
 */
export function tidalPass(a: TidalBody, b: TidalBody, others: readonly Body[], laws: Laws, minDist: number, change = 1): TidalOutcome | null {
  const rel = sub3(a.vel, b.vel);
  const speed = len3(rel);
  if (!(laws.G > 0) || !(speed > 0) || !(a.mass > 0) || !(b.mass > 0)) return null;
  const f = layerFactor(a.layer, b.layer, laws);
  const Uab = -a.mass * potentialAt(a.pos, [b], laws, { radius: a.radius, layer: a.layer });
  const R = Math.max(a.radius, b.radius);
  // Inside a uniform ball the pull grows straight with distance, so its tide is the same everywhere
  // there: a body whose whole swing stays inside the larger one feels no change, and isn't heated.
  // Inside, their motion is a swing at ω² = G·(M + m)/R³, reaching V/ω from the centre. Only under
  // a pull: nothing swings to and fro under a push.
  const small = Math.min(a.radius, b.radius);
  if (f > 0 && Math.max(minDist, speed / Math.sqrt((f * laws.G * (a.mass + b.mass)) / (R * R * R))) + small <= R) return null;
  const g = Math.abs(f) * laws.G;
  const heatA = change * tidalHeat(a, b, minDist, speed, R, g), heatB = change * tidalHeat(b, a, minDist, speed, R, g);
  const Ea = internalEnergy(a), Eb = internalEnergy(b);
  if (!(Ea > 0 && Eb > 0) || heatA + heatB <= 1e-12 * (Ea + Eb)) return null;
  const Ua = -a.mass * potentialAt(a.pos, others, laws, { radius: a.radius, layer: a.layer });
  const Ub = -b.mass * potentialAt(b.pos, others, laws, { radius: b.radius, layer: b.layer });
  const c = laws.c;
  // Momentum is m·γv, kept exactly; the motion's energy is (γ − 1)·m·c² (½mv² with no light speed).
  const P = add3(scale3(properVelocity(a.vel, c), a.mass), scale3(properVelocity(b.vel, c), b.mass));
  const before = kineticEnergy(a.mass, a.vel, c) + kineticEnergy(b.mass, b.vel, c) + Uab + Ua + Ub + Ea + Eb;
  const n = scale3(rel, 1 / speed);
  // After: each shares the pair's momentum P/M, plus or minus q along their line of motion (with no
  // light speed q = μ·v, the momentum of their motion past each other).
  const motion = (ma: number, mb: number, q: number) => {
    const share = scale3(P, 1 / (ma + mb));
    return { va: fromProper(add3(share, scale3(n, q / ma)), c), vb: fromProper(sub3(share, scale3(n, q / mb)), c) };
  };
  const kinetic = (ma: number, mb: number, q: number) => {
    const m = motion(ma, mb, q);
    return kineticEnergy(ma, m.va, c) + kineticEnergy(mb, m.vb, c);
  };
  const c2 = c * c;
  const at = (k: number) => {
    // Heat weighs ΔE/c² (nothing with no light speed); its own motion carries it, its pace up by √(1 + ΔE/E).
    const ma = a.mass + (k * heatA) / c2, mb = b.mass + (k * heatB) / c2;
    const ra = ma / a.mass, rb = mb / b.mass;
    const left = before - (Uab * ra * rb + Ua * ra + Ub * rb + Ea + k * heatA + Eb + k * heatB);
    // What is left for their motion past each other, beyond moving together (the least motion that keeps the momentum).
    return { k, ma, mb, pa: a.pace * Math.sqrt(1 + (k * heatA) / Ea), pb: b.pace * Math.sqrt(1 + (k * heatB) / Eb), left, spare: left - kinetic(ma, mb, 0) };
  };
  let s = at(1);
  if (s.spare < 0) {
    let lo = 0, hi = 1;
    for (let i = 0; i < 50; i++) {
      const mid = (lo + hi) / 2;
      if (at(mid).spare >= 0) lo = mid;
      else hi = mid;
    }
    s = at(lo);
  }
  const muAfter = (s.ma * s.mb) / (s.ma + s.mb);
  let q = Math.sqrt(Math.max(0, 2 * muAfter * s.spare));
  if (relativity(laws) && s.spare > 0) {
    // Under light speed the motion's energy rises with q but not as q²: found by halving.
    let lo = 0, hi = Math.max(q, 1e-12);
    while (kinetic(s.ma, s.mb, hi) < s.left) hi *= 2;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (kinetic(s.ma, s.mb, mid) <= s.left) lo = mid;
      else hi = mid;
    }
    q = lo;
  }
  const m = motion(s.ma, s.mb, q);
  return {
    a: { mass: s.ma, pace: s.pa, vel: m.va, heat: s.k * heatA },
    b: { mass: s.mb, pace: s.pb, vel: m.vb, heat: s.k * heatB },
  };
}
