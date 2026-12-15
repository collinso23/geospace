// World's part: the Gravimeter: weighing, sensing the pull, sounding the rim (moved whole from world.ts,
// step 12, Part 1). Its methods are World's own, installed on its prototype by world.ts: `this` is the
// world.

import type { RimSounding, Sounding, Vec3, Command } from '../../shared/protocol';
import { fmtMass, fmtPull } from '../../shared/format';
import { TICK_DT, TICK_HZ } from '../../shared/version';
import { accelAt, circularSpeed, kickVelocity, lorentzFactor, rimAccel, type Body } from '../physics';
import { add3, cross3, dist3, dot3, len3, round, scale3, sub3, norm3 } from '../math/vec';
import { findUnseen, nameUnweighed } from '../unseen';
import { GRAVIMETER, OFF_STATION, UNIT_STATS, engines, steer, type Order, type Unit } from '../units';
import { atan2, sq } from '../math/strict';
import { type RimOrder, type SenseOrder, type AnomalyRuntime, rimReading } from '../world/shared';
import type { World } from '../world';






















export const gravimeter = {
  /**
   * One tick of weighing. Engines off, it falls free and ranges the sighting: each tick's
   * acceleration toward it (from three ranged positions in a row) gives a mass, G·M = a·r². After
   * the fall, one burn puts it on a circular orbit for the rough mass; one whole orbit gives the
   * mass by Kepler's third law. An orbit too slow to fly, or lost, leaves the fall's rough mass.
   * Under light speed its motion is relativistic too, so a circle needs γ·v²·r = G·M: its burn and
   * Kepler's law both carry the orbit's γ (about 1.008 at a ring flow's station). A weight below zero
   * (build order step 10a, Part 4) pushes it away: the fall goes outward, nothing orbits a push, and
   * the fall's mass, below zero, is the weighing.
   */
  weighStep(this: World, u: Unit, an: AnomalyRuntime, o: Extract<Order, { type: 'weigh' }>, g: Vec3, bodies: readonly Body[]): void {
    const dt = TICK_DT;
    const w = o.w!;
    const G = Math.max(this.laws.G, 1e-12);
    this.fly(u, g, (h, gNow) => {
      u.vel = kickVelocity(u.vel, gNow, h, this.laws.c);
      u.pos = add3(u.pos, scale3(u.vel, h));
    });
    u.strain = 0;
    u.thrustUsed = 0;
    o.ticks++;
    const rel = sub3(u.pos, an.pos);
    const r = len3(rel);
    if (w.prev && w.prev2) {
      const a = scale3(add3(sub3(rel, scale3(w.prev, 2)), w.prev2), 1 / (dt * dt));
      // Signed: a fall toward it is a pull (above zero), away from it a push (below zero).
      w.samples.push((-dot3(a, rel) * r) / G);
    }
    w.prev2 = w.prev;
    w.prev = rel;
    // Other masses pulling here, and the rim, against the sighting's own pull.
    const radius = UNIT_STATS[u.kind].radius;
    const own = len3(accelAt(u.pos, bodies.filter((b) => b.id === an.def.id), this.laws, { radius }));
    const rest = len3(accelAt(u.pos, bodies.filter((b) => b.id !== an.def.id), this.laws, { exclude: u.id, radius }));
    if (rest / Math.max(own, 1e-12) > w.worst) {
      w.worst = rest / Math.max(own, 1e-12);
      // How much of that the player's own ships gave (their pull is the player's to work out anyway).
      w.worstShips = len3(accelAt(u.pos, bodies.filter((b) => b.id !== an.def.id && this.unit(b.id)), this.laws, { exclude: u.id, radius })) / Math.max(own, 1e-12);
    }
    w.walled = Math.max(w.walled ?? 0, len3(rimAccel(u.pos, this.rim())) / Math.max(own, 1e-12));
    if (o.phase === 'falling') {
      // A short fall: until it has moved a twentieth of the way in (or out, pushed), or the fall time is up.
      if (o.ticks < GRAVIMETER.fallSeconds * TICK_HZ && Math.abs(w.r0 - r) < GRAVIMETER.fallShare * w.r0) return;
      // From rest beside it: fallen = ½·a·t², at about the mean of the start and end distances. Fallen
      // outward, it was pushed: a weight below zero, and nothing orbits a push.
      const t = o.ticks * dt;
      const fallen = w.r0 - r || 1e-9;
      const mid = (w.r0 + r) / 2;
      w.coarse = ((2 * fallen) / (t * t)) * mid * mid / G;
      if (w.coarse < 0) {
        // Its weight is the middle of what each tick's fall gave: the whole fall's, taken a tick at a
        // time, comes out several percent over for a fall that speeds up outward.
        const s = [...w.samples].sort((a, b) => a - b);
        return this.weighed(u, an, o, s.length ? s[Math.floor(s.length / 2)] : w.coarse, 0, t, w.r0, 'push');
      }
      const period = 2 * Math.PI * Math.sqrt((r * r * r) / (G * w.coarse));
      if (period > GRAVIMETER.maxOrbitSeconds) return this.weighed(u, an, o, w.coarse, 0, t, w.r0, 'fall');
      // One burn: a circular orbit for the rough mass, across the line to it.
      const radial = scale3(rel, 1 / r);
      let across = cross3(radial, [0, 1, 0]);
      if (len3(across) < 0.2) across = cross3(radial, [1, 0, 0]);
      across = scale3(across, 1 / len3(across));
      u.vel = add3(an.vel, scale3(across, circularSpeed((G * w.coarse) / r, this.laws.c)));
      w.normal = cross3(radial, across);
      o.phase = 'orbiting';
      return;
    }
    // Orbiting: time one whole turn about the sighting.
    w.orbitTicks++;
    w.rMin = Math.min(w.rMin, r);
    w.rMax = Math.max(w.rMax, r);
    const prev = w.prev2!;
    const turn = cross3(prev, rel);
    w.swept += Math.sign(dot3(turn, w.normal!)) * atan2(len3(turn), dot3(prev, rel));
    const t = w.orbitTicks * dt;
    const fell = (o.ticks - w.orbitTicks) * dt;
    if (w.swept >= 2 * Math.PI) {
      const a = (w.rMin + w.rMax) / 2;
      const lorentz = lorentzFactor((2 * Math.PI * a) / t, this.laws.c);
      return this.weighed(u, an, o, (lorentz * 4 * Math.PI * Math.PI * a * a * a) / (G * t * t), 1, fell + t, a, null);
    }
    if (t > GRAVIMETER.maxOrbitSeconds || r < an.def.radius || r > 6 * w.r0)
      this.weighed(u, an, o, w.coarse!, 0, fell + t, w.r0, 'lost');
  },

  /**
   * Sensing the pull at a point (build order step 9b). To its station and to rest; then, engines off,
   * it drifts on its own clock and ranges its own fall each tick, from three positions in a row (as
   * a weighing does). From that it takes away what the known masses give there and then: found
   * sightings at their weighed values, every other ship at its known weight, and the rim without its
   * thin places (their velocity change under light speed, as its own). It never asks what is really
   * there: what is left is whatever nothing known accounts for, a hidden body's push, an unfound
   * sighting's pull, or a thin place in the rim.
   */
  senseStep(this: World, u: Unit, o: SenseOrder, g: Vec3, clock: number, gThere: Vec3, pullHere: () => Vec3): void {
    const dt = TICK_DT;
    if (o.phase === 'travel') {
      const settled = this.fly(u, g, (h, gNow) => steer(u, o.station, h, [0, 0, 0], gNow, gThere, this.laws.c));
      if (!settled && dist3(u.pos, o.station) >= OFF_STATION && this.stalled(u, o.station, pullHere())) {
        return this.stall(u, `${u.name} can't reach the point: something drags it back harder than its engines can push.`);
      }
      // Come to rest there, or reached it where the pull beats its engines: the drift begins either way.
      if (settled || (dist3(u.pos, o.station) < OFF_STATION && len3(pullHere()) > engines(u))) {
        o.phase = 'drifting';
        o.ticks = 0;
        o.s = { p1: [...u.pos] as Vec3, sum: [0, 0, 0], samples: 0, variance: 0, posSum: [0, 0, 0], positions: 0, from: this.tick };
      }
      return;
    }
    const s = o.s!;
    const c = this.laws.c;
    const known = this.knownPull(u);
    this.coast(u, g);
    if (s.p2) {
      // Its fall this tick, from its last three positions; and what the known masses alone would have given.
      const fell = scale3(add3(sub3(u.pos, scale3(s.p1, 2)), s.p2), 1 / (dt * dt));
      const before = scale3(sub3(s.p1, s.p2), 1 / dt);
      const expected = scale3(sub3(kickVelocity(before, known.pull, dt, c), before), 1 / dt);
      s.sum = add3(s.sum, sub3(fell, expected));
      s.variance += known.variance;
      s.samples++;
    }
    s.p2 = s.p1;
    s.p1 = [...u.pos] as Vec3;
    s.posSum = add3(s.posSum, u.pos);
    s.positions++;
    o.ticks += clock;
    if (o.ticks >= GRAVIMETER.sense.seconds * TICK_HZ) this.sensed(u, o);
  },

  /**
   * One tick of a rim sounding (build order step 10b). Out along its way until the rim pulls it back
   * (it feels it: GRAVIMETER.rim.contact), then to rest just inside; then a throw outward at a known
   * speed, engines off, stepped finely in the rim as every ship is. At the true highest point it has
   * climbed by the throw's energy, (γ − 1)c², to where the rim's height is that, and the pull it feels
   * there is the rim's slope. By the rim's law (a smootherstep rise across its width), those two give
   * where the rim begins that way and how deep it is (`rimReading`). Only what the climb measured.
   */
  rimStep(this: World, u: Unit, o: RimOrder, g: Vec3, gThere: Vec3, pullHere: () => Vec3): void {
    const c = this.laws.c;
    const rim = this.rim();
    const law = GRAVIMETER.rim;
    o.ticks++;
    if (!rim) {
      u.order = null;
      return;
    }
    if (o.phase === 'travel') {
      const settled = this.fly(u, g, (h, gNow) => steer(u, o.station, h, [0, 0, 0], gNow, gThere, c));
      if (o.contact === undefined) {
        // It feels the rim pull it back: where that begins, more or less, is where it stops.
        if (dot3(rimAccel(u.pos, rim), o.dir) < -law.contact) {
          o.contact = dot3(u.pos, o.dir);
          o.station = scale3(o.dir, o.contact - law.standoff);
        } else if (o.ticks > law.maxSeconds * TICK_HZ) {
          u.order = null;
          this.emit('order_completed', `${u.name}: found no rim that way.`, { unitIds: [u.id] });
        }
        return;
      }
      if (!settled) {
        if (this.stalled(u, o.station, pullHere())) this.stall(u, `${u.name} can't come back in from the rim: something drags it harder than its engines can push.`);
        return;
      }
      // At rest just inside: the throw, outward at its top speed (never fast enough to leave).
      const speed = Math.min(UNIT_STATS.gravimeter.maxSpeed, law.share * this.rimSettings.escape);
      u.vel = scale3(o.dir, speed);
      o.climb = { speed, peak: len3(u.pos), pull: 0 };
      o.phase = 'measuring';
      return;
    }
    // The throw: engines off; its highest point, and the pull felt there, kept as it climbs.
    const climb = o.climb!;
    this.fly(u, g, (h, gNow) => {
      u.vel = kickVelocity(u.vel, gNow, h, c);
      u.pos = add3(u.pos, scale3(u.vel, h));
      const r = len3(u.pos);
      if (r > climb.peak) {
        climb.peak = r;
        climb.pull = -dot3(gNow, scale3(u.pos, 1 / r));
      }
    });
    u.strain = 0;
    u.thrustUsed = 0;
    // Back in past where it began: the reading, and the order is done.
    if (dot3(u.vel, u.pos) >= 0 || len3(u.pos) > (o.contact ?? 0) - law.standoff / 2) return;
    u.order = null;
    const read = rimReading(climb.speed, climb.peak, climb.pull, rim.width, c);
    const escape = round(read.escape, 2);
    const s: RimSounding = {
      id: `rim-${this.rimSoundings.length + 1}`,
      tick: this.tick,
      unitId: u.id,
      direction: o.dir.map((x) => round(x, 4)) as Vec3,
      begins: round(read.begins, 1),
      at: scale3(o.dir, read.begins).map((x) => round(x, 1)) as Vec3,
      escape,
      sigma: law.sigma,
      thin: read.escape < law.thinShare * this.rimSettings.escape,
      speed: round(climb.speed, 2),
      climbed: round(climb.peak - read.begins, 2),
      galaxy: this.sector.id,
    };
    this.rimSoundings.push(s);
    this.player.outbox.push({ kind: 'rimSounding', rimSounding: s });
    this.log.push({ tick: this.tick, type: 'rimSounding', data: { unit: u.id, escape, begins: s.begins } });
    this.emit('sounding', `${u.name} sounded the rim: it begins ${fmtMass(s.begins)} from the centre that way, where the speed that would just leave is about ${escape.toFixed(1)} ± ${law.sigma} units/s${s.thin ? ': a thin place, shallower than the rim’s usual' : ''}.`, { unitIds: [u.id] });
  },

  /**
   * What the player's own knowledge says pulls at a ship: found sightings at their weighed values (a
   * push for one weighed below zero), every other ship at its known weight, and the rim without its
   * thin places; with the error the weighings carry
   * to here, G·σ/r² each, as a variance. A hidden or unfound body is never in it.
   */
  knownPull(this: World, u: Unit): { pull: Vec3; variance: number } {
    const radius = UNIT_STATS[u.kind].radius;
    const weighed: Body[] = [];
    let variance = 0;
    for (const an of this.anomalies) {
      const m = an.evidence.mass;
      // A Nullspace sighting is never found in the game; the lab shows them all, but no ship can weigh
      // or reach one, so a sounding never counts one as known.
      if (an.faded || !an.detected || !m || an.def.layer === 'null') continue;
      weighed.push({ id: an.def.id, pos: an.pos, vel: an.vel, mass: m.value, radius: an.def.radius });
      const r = Math.max(dist3(u.pos, an.pos), an.def.radius);
      variance += sq((this.laws.G * m.sigma) / (r * r));
    }
    const ships = this.unitBodies().filter((b) => b.id !== u.id);
    // The rim as the galaxy's own law gives it, without the thin places nobody has charted.
    const rim = this.rim();
    const pull = add3(accelAt(u.pos, [...weighed, ...ships], this.laws, { exclude: u.id, radius }), rimAccel(u.pos, rim && { ...rim, lobes: [] }));
    return { pull, variance };
  },

  /** The drift is over: the pull left over, averaged, its error, and what couldn't be taken away. */
  sensed(this: World, u: Unit, o: SenseOrder): void {
    const s = o.s!;
    const n = Math.max(1, s.samples);
    const residual = scale3(s.sum, 1 / n);
    const sigma = Math.sqrt(sq(GRAVIMETER.sense.floor) + s.variance / n);
    const size = len3(residual);
    const unexplained = size >= GRAVIMETER.sense.unexplained * sigma;
    const found = this.anomalies.filter((a) => a.detected && !a.faded && a.def.layer !== 'null').sort((a, b) => a.foundOrder - b.foundOrder);
    // Every found sighting with no weighing, near or far: the heaviest pulls about 0.002 units/s² from
    // 3,000 units, several times the floor, so no distance would be safe to leave out.
    const unweighed = found.filter((a) => !a.evidence.mass);
    const sounding: Sounding = {
      id: `snd-${++this.player.soundingCounter}`,
      tick: this.tick,
      unitId: u.id,
      pos: scale3(s.posSum, 1 / Math.max(1, s.positions)).map((x) => round(x, 1)) as Vec3,
      seconds: round((this.tick - s.from) * TICK_DT, 1),
      residual: residual.map((x) => round(x, 6)) as Vec3,
      size: round(size, 6),
      sigma: round(sigma, 6),
      unexplained,
      weighed: found.filter((a) => a.evidence.mass).map((a) => ({ anomalyId: a.def.id, mass: a.evidence.mass!.value })),
      unweighed: unweighed.map((a) => a.def.id),
      galaxy: this.sector.id,
    };
    if (Number.isFinite(this.edge) && len3(sounding.pos) > this.edge) sounding.rim = true;
    this.soundings.push(sounding);
    this.player.outbox.push({ kind: 'sounding', sounding });
    this.log.push({ tick: this.tick, type: 'sounding', data: { unit: u.id, residual: sounding.residual, sigma: sounding.sigma } });
    u.order = null;
    const what = unexplained
      ? `an unexplained pull of ${fmtPull(size)} units/s², ${Math.round(size / sigma)} times its error, drawn as an arrow where it drifted: whatever gives it lies along that line, ahead if it pulls, behind if it pushes.`
      : `the pull: the known masses explain it, to within ${fmtPull(2 * sigma)} units/s².`;
    const left = unweighed.length
      ? ` ${unweighed.map((a) => a.designation).join(', ')} ${unweighed.length > 1 ? "aren't" : "isn't"} weighed, so ${unweighed.length > 1 ? 'their' : 'its'} pull is in this too.`
      : '';
    this.emit('sounding', `${u.name} sensed ${what}${left}`, { unitIds: [u.id] });
    // What the soundings now add up to: a new fix, or one confirmed, or soundings that disagree.
    const before = new Map(this.unseen.map((f) => [f.id, f.tier]));
    // This galaxy's soundings only, its fixes named as its own.
    const prefix = this.sector.idPrefix ?? '';
    this.unseen = findUnseen(this.soundings.filter((x) => (x.galaxy ?? this.sector.id) === this.sector.id), this.laws.G).map((f) => ({ ...f, id: prefix + f.id, galaxy: this.sector.id }));
    for (const f of this.unseen) {
      if (before.get(f.id) === f.tier) continue;
      this.log.push({ tick: this.tick, type: 'unseen', data: { id: f.id, tier: f.tier } });
      const text = nameUnweighed(f.text, f.unweighed.map((id) => this.anomaly(id)?.designation ?? id));
      this.emit('unseen', `Unseen: ${text}`, { unitIds: [u.id] });
    }
    this.checkLogbook();
  },

  validateWeigh(this: World, cmd: Extract<Command, { type: 'weigh' }>): string | null {
    return this.needUnit(cmd, cmd.unitId, cmd.type) ?? this.needLive(cmd.anomalyId);
  },

  validateSense(this: World, cmd: Extract<Command, { type: 'sense' }>): string | null {
    const err = this.needUnit(cmd, cmd.unitId, cmd.type);
    if (err) return err;
    if (cmd.target === undefined) return null;
    if (!Array.isArray(cmd.target) || cmd.target.length !== 3 || !cmd.target.every((x) => Number.isFinite(x))) return 'target must be three finite numbers';
    return null;
  },

  validateSoundRim(this: World, cmd: Extract<Command, { type: 'soundRim' }>): string | null {
    const err = this.needUnit(cmd, cmd.unitId, cmd.type);
    if (err) return err;
    if (!this.rim()) return 'this galaxy has no rim to sound';
    if (cmd.direction === undefined) return null;
    if (!Array.isArray(cmd.direction) || cmd.direction.length !== 3 || !cmd.direction.every((x) => Number.isFinite(x))) return 'direction must be three finite numbers';
    return len3(cmd.direction) > 0 ? null : 'direction must point somewhere';
  },

  applyWeigh(this: World, cmd: Extract<Command, { type: 'weigh' }>): void {
    const u = this.unit(cmd.unitId)!;
    const an = this.anomaly(cmd.anomalyId)!;
    this.cancel(u);
    const offset = scale3(norm3(sub3(u.pos, an.pos), [1, 0, 0]), an.def.radius + GRAVIMETER.standoff);
    u.order = { type: 'weigh', anomalyId: an.def.id, station: add3(an.pos, offset), offset, phase: 'travel', ticks: 0 };
    this.emit('order_issued', `${u.name}: weigh ${an.designation}.`, { unitIds: [u.id], anomalyId: an.def.id });
    return;
  },

  applySense(this: World, cmd: Extract<Command, { type: 'sense' }>): void {
    const u = this.unit(cmd.unitId)!;
    this.cancel(u);
    u.order = { type: 'sense', station: cmd.target ? ([...cmd.target] as Vec3) : ([...u.pos] as Vec3), phase: 'travel', ticks: 0 };
    this.emit('order_issued', `${u.name}: sense the pull ${cmd.target ? 'there' : 'here'}.`, { unitIds: [u.id] });
    return;
  },

  applySoundRim(this: World, cmd: Extract<Command, { type: 'soundRim' }>): void {
    // Out along the way given (its own bearing out from the centre if none), until it feels the rim.
    const u = this.unit(cmd.unitId)!;
    this.cancel(u);
    const dir = norm3(cmd.direction ? ([...cmd.direction] as Vec3) : u.pos, [1, 0, 0]);
    u.order = { type: 'soundRim', dir, station: add3(u.pos, scale3(dir, 1e6)), phase: 'travel', ticks: 0 };
    this.emit('order_issued', `${u.name}: sound the rim that way.`, { unitIds: [u.id] });
    return;
  },
};

export type GravimeterPart = typeof gravimeter;
