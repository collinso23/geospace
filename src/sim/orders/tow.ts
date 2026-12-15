// World's part: the Anchor's tow and holds: towing a sighting or a structure, its cost and its aim
// (moved whole from world.ts, step 12, Part 1). Its methods are World's own, installed on its prototype
// by world.ts: `this` is the world.

import type { Command, GameEvent, Vec3 } from '../../shared/protocol';
import { TICK_DT, TICK_HZ } from '../../shared/version';
import { accelAt, rimAccel, type Body } from '../physics';
import { add3, cross3, dist3, dot3, len3, norm3, scale3, sub3 } from '../math/vec';
import { ANCHOR, OFF_STATION, TOW, TOW_COST, UNIT_STATS, engines, steer, type Tow, type Unit, type Order } from '../units';
import { KINDS, KIND_NAME } from '../kinds';
import { sin, cos, acos, hypot } from '../math/strict';
import { type StabilizeOrder, type Towed, type AnomalyRuntime, ease, rotateAbout, circleAxis, holdWords, pct } from '../world/shared';
import type { World } from '../world';





















export const tow = {
  /**
   * Why a structure can't be towed (step 11's playtest), or null: only one in place, drifting with its
   * engines off for good. A ship flies itself; a structure still docked or on its way to its place is
   * under orders of its own.
   */
  towableStructure(this: World, id: string): string | null {
    const s = this.unit(id);
    if (!s) return `unknown unit ${id}`;
    if (KINDS[s.kind].category !== 'structure') return `${s.name} flies itself: the ${KIND_NAME.anchor} tows sightings and structures in place`;
    if (s.dockedIn) return `${s.name} is docked: it can't be towed until it is in place`;
    if (!s.placed) return `${s.name} isn't in place yet: it is still flying to its place under its own orders`;
    return null;
  },

  /** A structure as the Anchor reads it (step 11's playtest): where it is and how big, its name, and itself. */
  structureTowed(this: World, s: Unit): Towed {
    // It keeps its distance as from a small sighting (TOW.structureRadius), so its pull stays as gentle.
    return { def: { id: s.id, radius: Math.max(UNIT_STATS[s.kind].radius, TOW.structureRadius) }, pos: s.pos, vel: s.vel, designation: s.name, faded: false, unit: s };
  },

  /** What an Anchor's order holds or tows: its sighting, or its structure in place. */
  towedOf(this: World, o: StabilizeOrder): Towed | undefined {
    if (!o.structure) return this.anomaly(o.anomalyId);
    const s = this.unit(o.anomalyId);
    return s ? this.structureTowed(s) : undefined;
  },

  /** What a tow command names: its sighting, or its structure. */
  towedFor(this: World, cmd: Extract<Command, { type: 'tow' }>): Towed | undefined {
    if (cmd.structureId === undefined) return this.anomaly(cmd.anomalyId ?? '');
    const s = this.unit(cmd.structureId);
    return s ? this.structureTowed(s) : undefined;
  },

  /** Who an Anchor's line names: the Anchor and its sighting, or the Anchor and its structure. */
  towRefs(this: World, u: Unit, t: Towed): GameEvent['refs'] {
    return t.unit ? { unitIds: [u.id, t.unit.id] } : { unitIds: [u.id], anomalyId: t.def.id };
  },

  /**
   * Roughly what a tow takes of the Anchor's charge, from the player's weighing (step 11e; TOW_COST).
   * It counts the target's own motion (step 11's playtest: a flow moving at 11 u/s took the whole charge
   * and ended farther off): where it will be once the Anchor (`by`) reaches it, and what of its motion
   * points off the way, which the tractor takes off first at its strongest pull, carried on meanwhile.
   */
  towCost(this: World, an: Towed, target: Vec3, weighed: number, by?: Unit): number {
    const gap = an.def.radius + ANCHOR.closest;
    const strain = Math.max(TOW_COST.least, (this.laws.G * Math.abs(weighed)) / (gap * gap) / UNIT_STATS.anchor.accel + TOW_COST.extra);
    const at = add3(an.pos, scale3(an.vel, by ? dist3(by.pos, an.pos) / UNIT_STATS.anchor.maxSpeed : 0));
    const wrong = this.towWrongWay(an, target, by), most = (TOW.margin * this.laws.G * UNIT_STATS.anchor.mass) / (gap * gap);
    return (strain * (TOW_COST.seconds + (dist3(target, at) + (wrong * wrong) / (2 * most)) / TOW.speed + wrong / most)) / ANCHOR.placeSeconds;
  },

  /** How fast a towed thing moves off the way to its target (step 11's playtest): away from it, or across. */
  towWrongWay(this: World, an: Towed, target: Vec3, by?: Unit): number {
    const at = add3(an.pos, scale3(an.vel, by ? dist3(by.pos, an.pos) / UNIT_STATS.anchor.maxSpeed : 0));
    const dir = norm3(sub3(target, at), [1, 0, 0]), along = dot3(an.vel, dir);
    return hypot(Math.max(0, -along), len3(sub3(an.vel, scale3(dir, along))));
  },

  /** How near a tow may put a sighting in orbit round a core weighed at `weighed`: where the core pulls `share` of the tractor's strongest pull on it. */
  orbitLeast(this: World, an: Towed, core: AnomalyRuntime, weighed: number, share: number): number {
    const near = an.def.radius + ANCHOR.closest;
    const most = (share * UNIT_STATS.anchor.mass) / (near * near);
    return Math.max(core.def.radius + an.def.radius, Math.sqrt(weighed / most));
  },

  /**
   * An Anchor with a structure in place (step 11's playtest): to its station beside it, then the
   * gravity tractor tows it to its point and holds it there, as with a sighting. The structure drifts
   * under every pull, the Anchor's among them (its own coast); the charge drains with the thrust spent.
   * The structure docked or gone from this galaxy, the order ends.
   */
  structureHoldStep(this: World, u: Unit, o: StabilizeOrder, g: Vec3, there: (p: Vec3) => Vec3, pullHere: () => Vec3, bodies: readonly Body[]): void {
    const c = this.laws.c;
    const s = this.unit(o.anomalyId);
    if (!s || s.dockedIn || !s.placed) {
      u.order = null;
      this.emit('order_cancelled', `${u.name}: ${s ? `${s.name} is no longer in place` : 'the structure it held is gone from this galaxy'}; let go.`, { unitIds: [u.id] });
      return;
    }
    const t = this.structureTowed(s);
    this.follow(o, t);
    if (o.phase === 'travel') {
      const thereStation = there(o.station);
      const settled = this.fly(u, g, (h, gNow) => steer(u, o.station, h, t.vel, gNow, thereStation, c));
      if (!settled && dist3(u.pos, o.station) >= OFF_STATION && this.stalled(u, o.station, pullHere()))
        return this.stall(u, `${u.name}: stopped beside ${s.name}: can't reach its station, something drags it back harder than its engines can push.`);
      if (settled || (dist3(u.pos, o.station) < OFF_STATION && len3(pullHere()) > engines(u))) {
        o.pushedTicks = 0;
        o.phase = o.place ? 'holding' : 'following';
      }
      return;
    }
    if (o.phase === 'holding' && o.place) {
      this.tractor(u, t, o, bodies);
      this.follow(o, t);
      if (o.tow && this.towDone(u, t, o)) return;
    }
    this.fly(u, g, (h, gNow) => steer(u, o.station, h, t.vel, gNow, gNow, c));
    if (dist3(u.pos, o.station) > OFF_STATION) o.pushedTicks = (o.pushedTicks ?? 0) + 1;
    if (o.phase === 'following') return;
    u.charge = Math.max(0, (u.charge ?? 0) - (o.place ? ((u.strain ?? 0) * TICK_DT) / ANCHOR.placeSeconds : 0) * this.chargeScale(u));
    if (u.charge === 0) {
      u.order = null;
      this.emit('order_cancelled', `${u.name}: charge spent; released ${s.name}.`, this.towRefs(u, t));
    }
  },

  /**
   * The gravity tractor (a real NASA idea for moving asteroids): the Anchor can only pull, so to
   * bring a sighting to rest it hovers on the side it should go, nearer to pull harder and farther
   * to pull less. What the sighting should do: lose its speed in about `settle` seconds, and not
   * be carried off by other masses. It swings round the sighting, never through it. A structure in
   * place is held the same way (step 11's playtest).
   *
   * Once there is nothing left to correct, its pull still acts: parked, it would draw the sighting
   * after it. So it circles at `farthest` instead. A pull that keeps turning mostly cancels out,
   * leaving a wobble of about a/ω (a: its pull there; ω: how fast it goes round). Starting round
   * against the sighting's last drift lets the wobble's own drift cancel that. It takes over again
   * only if the sighting speeds up past twice the wobble, so it doesn't flip back every lap.
   */
  tractor(this: World, u: Unit, an: Towed, o: StabilizeOrder, bodies: readonly Body[]): void {
    const G = this.laws.G;
    if (G === 0) return; // nothing to pull with
    const R = an.def.radius;
    // Anchors holding the same sighting share the work: none counts another's pull as one more mass
    // to fight (they would end in a tug of war, close in, at full cost), and each gives its share.
    const crew = this.units.filter((x) => x.order?.type === 'stabilize' && x.order.anomalyId === an.def.id && x.order.phase === 'holding' && x.order.place);
    const crewIds = new Set([u.id, ...crew.map((x) => x.id)]);
    // Other masses pull on it too (and in the rim, the rim). A chaotic flow's mass rises and falls
    // within seconds, so their pull wobbles; the Anchor answers its average, which moves slowly, not every wobble.
    const pulled = add3(accelAt(an.pos, bodies.filter((b) => !crewIds.has(b.id)), this.laws, { exclude: an.def.id, radius: R, layer: an.def.layer }), rimAccel(an.pos, this.rim()));
    const others = (o.outside = o.outside ? ease(o.outside, pulled, ANCHOR.outside) : pulled);
    // Its own pull nudges the sighting, which changes what is wanted, which moves where it hovers:
    // chasing that loop tick by tick only burns charge, so it smooths what it wants over a few seconds.
    // A tow (build order step 10b) wants a velocity toward its target, or round its core, in place of rest.
    const aim = o.tow ? this.towAim(an, o.tow) : null;
    const now = aim
      ? scale3(sub3(add3(scale3(sub3(aim.vel, an.vel), 1 / TOW.lag), aim.brake), sub3(others, aim.core)), 1 / crewIds.size)
      : scale3(sub3(scale3(an.vel, -1 / ANCHOR.settle), others), 1 / crewIds.size);
    const want = (o.want = o.want ? ease(o.want, now, ANCHOR.smooth) : now);
    const need = len3(want);
    const pull = G * UNIT_STATS.anchor.mass;
    const near = R + ANCHOR.closest, far = R + ANCHOR.farthest;
    const cur = Math.max(len3(o.offset), 1e-6);
    const from = scale3(o.offset, 1 / cur);
    // Swing round the sighting, never through it, and in or out, each at most 12 units a second.
    const most = ANCHOR.circleSpeed * TICK_DT;
    const least = pull / (far * far);
    const wobble = least / (ANCHOR.circleSpeed / far);
    // A tow into orbit, once on it, circles out to let go, however little it still corrects.
    const leaving = !!o.tow?.leaving;
    if (o.circling && !leaving && need > (3 * wobble) / ANCHOR.settle) delete o.circling;
    else if (!o.circling && (leaving || need < least)) o.circling = { axis: circleAxis(from, an.vel) };
    if (o.circling) {
      // Nearer on the side the sighting should go, farther across from it: a lap's pulls then
      // leave a little of what is wanted instead of cancelling exactly.
      const lean = dot3(from, scale3(want, 1 / Math.max(need, 1e-12)));
      const d = far * (1 + 0.5 * Math.min(1, need / least) * (1 - lean));
      const turned = rotateAbout(from, o.circling.axis, most / cur);
      o.offset = scale3(turned, cur + Math.min(most, Math.max(-most, d - cur)));
      return;
    }
    const dir = scale3(want, 1 / need);
    let d = Math.min(far, Math.max(near, Math.sqrt(pull / need)));
    const along = Math.min(1, Math.max(-1, dot3(from, dir)));
    const angle = acos(along);
    const turn = Math.min(angle, most / cur);
    const out = Math.min(most, Math.max(-most, d - cur));
    let side = sub3(dir, scale3(from, along));
    if (len3(side) < 1e-6) side = cross3(from, Math.abs(from[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
    side = scale3(side, 1 / len3(side));
    const heading = add3(scale3(from, cos(turn)), scale3(side, sin(turn)));
    o.offset = scale3(heading, Math.max(near, cur + out));
  },

  /**
   * What a tow wants the sighting to do (build order step 10b): head for its target at up to
   * TOW.speed, slowing so the tractor can stop it there (TOW.margin of its strongest pull on this
   * sighting); or, into orbit, close on the round orbit's distance from its core while taking up the
   * round orbit's speed, from the player's weighing of the core. `brake`: the slowing that following
   * that approach takes, given outright while it closes (waiting for the speed to lag behind would
   * brake too late). `core`: the core's own pull, which the orbit uses, so the tractor leaves it alone.
   */
  towAim(this: World, an: Towed, tow: Tow): { vel: Vec3; brake: Vec3; core: Vec3 } {
    const near = an.def.radius + ANCHOR.closest;
    const most = (TOW.margin * this.laws.G * UNIT_STATS.anchor.mass) / (near * near);
    const toward = (gap: number) => Math.min(TOW.speed, Math.sqrt(2 * most * Math.abs(gap)));
    /** Closing on a goal `gap` away along `dir` at `closing`: the slowing the approach asks for (none while it is still speeding up to TOW.speed). */
    const slowing = (dir: Vec3, gap: number, closing: number): Vec3 => {
      const wanted = toward(gap);
      if (!(wanted < TOW.speed) || !(closing > 0) || !(wanted > 0)) return [0, 0, 0];
      return scale3(dir, -most * Math.min(1, closing / wanted));
    };
    const core = tow.orbit ? this.anomaly(tow.orbit) : undefined;
    if (!core || core.faded) {
      const d = sub3(tow.target, an.pos), dist = len3(d);
      if (!(dist > 1e-9)) return { vel: [0, 0, 0], brake: [0, 0, 0], core: [0, 0, 0] };
      const dir = scale3(d, 1 / dist);
      return { vel: scale3(dir, toward(dist)), brake: slowing(dir, dist, dot3(an.vel, dir)), core: [0, 0, 0] };
    }
    const rel = sub3(an.pos, core.pos), r = Math.max(len3(rel), 1e-9);
    const out = scale3(rel, 1 / r);
    const across = norm3(cross3(tow.normal!, out), [0, 0, 1]);
    const speed = Math.sqrt((this.laws.G * tow.mass!) / Math.max(r, tow.radius!));
    const gap = tow.radius! - r;
    const dir = gap >= 0 ? out : scale3(out, -1);
    const vel = add3(core.vel, add3(scale3(dir, toward(gap)), scale3(across, speed)));
    const body: Body = { id: core.def.id, pos: core.pos, vel: core.vel, mass: core.mass, radius: core.def.radius, ...(core.def.layer ? { layer: core.def.layer } : {}) };
    return { vel, brake: slowing(dir, Math.abs(gap), dot3(sub3(an.vel, core.vel), dir)), core: accelAt(an.pos, [body], this.laws, { radius: an.def.radius, layer: an.def.layer }) };
  },

  /**
   * Whether a tow is done (build order step 10b): nearly at its target and slow, it hands over to
   * Place, which brings the sighting to rest there and holds it; on its round orbit for TOW.settle
   * seconds, it circles out and lets go. True when the order ended. Its core gone, the tow ends and it
   * holds the sighting where it is.
   */
  towDone(this: World, u: Unit, an: Towed, o: StabilizeOrder): boolean {
    const tow = o.tow!;
    const core = tow.orbit ? this.anomaly(tow.orbit) : undefined;
    if (tow.orbit && (!core || core.faded)) {
      delete o.tow;
      this.emit('order_cancelled', `${u.name}: what ${an.designation} was to circle is gone; holding it here.`, this.towRefs(u, an));
      return false;
    }
    if (core) {
      const rel = sub3(an.pos, core.pos), v = sub3(an.vel, core.vel);
      const r = len3(rel), speed = Math.sqrt((this.laws.G * tow.mass!) / tow.radius!);
      const radial = dot3(v, rel) / r;
      const along = len3(sub3(v, scale3(rel, radial / r)));
      const off = tow.leaving ? 2 * TOW.within : TOW.within;
      const onOrbit = Math.abs(r - tow.radius!) < off * tow.radius! && Math.abs(radial) < off * speed && Math.abs(along - speed) < off * speed;
      if (!tow.leaving) {
        // On it for a while: it circles out (the tractor), still correcting, to let go far off.
        tow.settled = onOrbit ? tow.settled + 1 : 0;
        if (tow.settled >= TOW.settle * TICK_HZ) {
          tow.leaving = true;
          tow.settled = 0;
        }
        return false;
      }
      if (!(onOrbit && dist3(u.pos, an.pos) >= an.def.radius + TOW.letGo * ANCHOR.farthest)) return false;
      // Let go, and out of the orbit's plane, so the sighting doesn't come round past it.
      u.order = { type: 'move', target: add3(u.pos, scale3(tow.normal!, ANCHOR.farthest)) };
      this.emit('order_completed', `${u.name}: ${an.designation} is in orbit round ${core.designation}; let go, and moving clear of its path.`, this.towRefs(u, an));
      return true;
    }
    // Nearly there and slow: Place takes over, gentler, and stops it within a few units (the tow's
    // brisker hand would only swing it to and fro across the target).
    if (!(dist3(an.pos, tow.target) < Math.max(TOW.arrive, 0.25 * an.def.radius) && len3(an.vel) < TOW.rest)) return false;
    delete o.tow;
    this.emit('order_completed', `${u.name}: brought ${an.designation} there; holding its place.`, this.towRefs(u, an));
    return false;
  },

  /**
   * Why a tow can't put `id` in orbit round `coreId` as far out as `target` (null: it can). The
   * orbit's speed comes from the player's own weighing of the core, so an unweighed one is refused,
   * and so is a place nearer than where the core, at that weight, pulls harder than the tractor's
   * strongest pull on this sighting (step 11e; nearer than where it pulls TOW.orbitShare of it, the order
   * goes ahead with a warning). Nothing here reads a hidden weight. A structure (step 11's playtest)
   * weighs what its kind states, above zero.
   */
  orbitProblem(this: World, an: Towed, coreId: string, target: Vec3): string | null {
    const core = this.anomaly(coreId);
    if (!core || !core.detected || (core.def.layer === 'null' && !this.sector.lab)) return `no resolved anomaly ${coreId}`;
    if (core.faded) return `${core.designation} ${core.left ? 'has left the galaxy' : 'has faded'}`;
    if (coreId === an.def.id) return `${an.designation} can't orbit itself`;
    // A weight below zero holds no orbit: it falls toward what it pushes and chases it off (the step 10 playtest).
    if (!an.unit && (this.anomaly(an.def.id)?.evidence.mass?.value ?? 0) < 0) return `${an.designation} weighs below zero (by your weighing): it can't hold an orbit, it would chase ${core.designation} off`;
    const m = core.evidence.mass;
    if (!m) return `weigh ${core.designation} first: an orbit's speed comes from its weight`;
    if (!(m.value > 0)) return `${core.designation} weighs below zero: nothing orbits a push`;
    const least = this.orbitLeast(an, core, m.value, 1);
    return dist3(target, core.pos) < least ? `too close to ${core.designation}: at the weight you measured it pulls harder there than the ${KIND_NAME.anchor} can; aim at least ${Math.ceil(least)} from it` : null;
  },

  validateStabilize(this: World, cmd: Extract<Command, { type: 'stabilize' }>): string | null {
    const err = this.needUnit(cmd, cmd.unitId, cmd.type) ?? this.needLive(cmd.anomalyId);
    if (err) return err;
    const u = this.unit(cmd.unitId)!;
    const holds = (cmd.time ?? true) || (cmd.place ?? true);
    return holds && !this.queuing && (u.charge ?? 0) < ANCHOR.minCharge ? `${u.name} needs more charge to hold anything; ${this.anchorRefills()}` : null;
  },

  validateTow(this: World, cmd: Extract<Command, { type: 'tow' }>): string | null {
    // A sighting, or a structure in place (step 11's playtest): exactly one of the two.
    if ((cmd.anomalyId === undefined) === (cmd.structureId === undefined)) return 'tow needs anomalyId or structureId (one of them)';
    const err = this.needUnit(cmd, cmd.unitId, cmd.type) ?? (cmd.structureId !== undefined ? this.towableStructure(cmd.structureId) : this.needLive(cmd.anomalyId!));
    if (err) return err;
    if (!Array.isArray(cmd.target) || cmd.target.length !== 3 || !cmd.target.every((x) => Number.isFinite(x))) return 'target must be three finite numbers';
    if (!this.queuing && (this.unit(cmd.unitId)!.charge ?? 0) < ANCHOR.minCharge) return `${this.unit(cmd.unitId)!.name} needs more charge to tow; ${this.anchorRefills()}`;
    return cmd.orbit === undefined ? null : this.orbitProblem(this.towedFor(cmd)!, cmd.orbit, cmd.target);
  },

  validateSetAnchor(this: World, cmd: Extract<Command, { type: 'setAnchor' }>): string | null {
    const err = this.needUnit(cmd, cmd.unitId, cmd.type);
    if (err) return err;
    const u = this.unit(cmd.unitId)!;
    if (u.order?.type !== 'stabilize') return `${u.name} isn't with a sighting (send it with stabilize first)`;
    if (typeof cmd.time !== 'boolean' || typeof cmd.place !== 'boolean') return 'setAnchor needs time and place, each true or false';
    if (cmd.time && u.order.structure) return `${this.unit(u.order.anomalyId)?.name ?? 'A structure'} has no clock to hold: a structure only drifts`;
    const more = (cmd.time && !u.order.time) || (cmd.place && !u.order.place);
    return more && (u.charge ?? 0) < ANCHOR.minCharge ? `${u.name} needs more charge to hold anything; ${this.anchorRefills()}` : null;
  },

  warnTow(this: World, cmd: Extract<Command, { type: 'tow' }>): string | null {
    const u = this.unit(cmd.unitId)!, an = this.towedFor(cmd)!;
    // A structure's weight is stated (step 11's playtest); a sighting's is the player's weighing.
    const w = an.unit ? this.massOf(an.unit) : this.anomaly(an.def.id)!.evidence.mass?.value;
    const said: string[] = [];
    if (w === undefined) said.push(`${an.designation} isn't weighed, so what the tow takes of ${u.name}'s charge can't be told: a heavy sighting can run it dry before it gets there, and out of charge it lets go.`);
    else {
      const need = this.towCost(an, cmd.target, w, u) * this.chargeScale(u), has = u.charge ?? 0, moving = this.towWrongWay(an, cmd.target, u);
      if (need >= has) said.push(`${u.name} may run out of charge before it gets ${an.designation} there: by ${an.unit ? 'its stated weight' : 'your weighing'} the tow takes roughly ${pct(need)} of a full charge${moving >= TOW_COST.moving ? `, ${an.designation}'s own motion of about ${Math.round(moving)} u/s off the way taken off first` : ''}, and it has ${pct(has)}. Out of charge, it lets go, and ${an.designation} coasts on.`);
    }
    if (cmd.orbit !== undefined) {
      const core = this.anomaly(cmd.orbit)!, safe = this.orbitLeast(an, core, core.evidence.mass!.value, TOW.orbitShare);
      if (dist3(cmd.target, core.pos) < safe) said.push(`That orbit is close to ${core.designation}: at the weight you measured it pulls there more than ${pct(TOW.orbitShare)} of what the ${KIND_NAME.anchor} can, so its charge may run out before the orbit settles. At least ${Math.ceil(safe)} from it is safe.`);
    }
    return said.length ? said.join(' ') : null;
  },

  applyStabilize(this: World, cmd: Extract<Command, { type: 'stabilize' }>): void {
    const u = this.unit(cmd.unitId)!;
    const an = this.anomaly(cmd.anomalyId)!;
    this.cancel(u);
    const dir = norm3(sub3(u.pos, an.pos), [1, 0, 0]);
    const offset = scale3(dir, an.def.radius + ANCHOR.standoff);
    const time = cmd.time ?? true, place = cmd.place ?? true;
    u.order = { type: 'stabilize', anomalyId: an.def.id, station: add3(an.pos, offset), offset, phase: 'travel', time, place };
    this.emit('order_issued', `${u.name}: ${holdWords(time, place)} ${an.designation}.`, { unitIds: [u.id], anomalyId: an.def.id });
    return;
  },

  applyTow(this: World, cmd: Extract<Command, { type: 'tow' }>): void {
    // Its Place with a destination (build order step 10b): to the sighting first, then the tractor
    // heads it there. A structure in place is towed the same way (step 11's playtest).
    const u = this.unit(cmd.unitId)!;
    const an = this.towedFor(cmd)!;
    this.cancel(u);
    const offset = scale3(norm3(sub3(u.pos, an.pos), [1, 0, 0]), an.def.radius + ANCHOR.standoff);
    const target = [...cmd.target] as Vec3;
    let tow: Tow = { target, settled: 0 };
    const core = cmd.orbit ? this.anomaly(cmd.orbit)! : undefined;
    if (core) {
      // The orbit's plane holds the core, the target and where the sighting is now (flat, if those line up).
      const out = sub3(target, core.pos);
      let normal = cross3(out, sub3(an.pos, core.pos));
      if (!(len3(normal) > 1e-6 * len3(out) * Math.max(len3(sub3(an.pos, core.pos)), 1))) normal = cross3(out, Math.abs(out[1]) < 0.9 * len3(out) ? [0, 1, 0] : [1, 0, 0]);
      tow = { target, orbit: core.def.id, radius: len3(out), mass: core.evidence.mass!.value, normal: norm3(normal, [0, 1, 0]), settled: 0 };
    }
    u.order = { type: 'stabilize', anomalyId: an.def.id, ...(an.unit ? { structure: true } : {}), station: add3(an.pos, offset), offset, phase: 'travel', time: false, place: true, tow };
    this.emit('order_issued', `${u.name}: tow ${an.designation}${core ? ` into orbit round ${core.designation}` : ' there'}.`, this.towRefs(u, an));
    return;
  },

  applySetAnchor(this: World, cmd: Extract<Command, { type: 'setAnchor' }>): void {
    const u = this.unit(cmd.unitId)!;
    const o = u.order as Extract<Order, { type: 'stabilize' }>;
    o.time = cmd.time;
    o.place = cmd.place;
    // Switching its holds ends a tow: it holds the sighting where it is.
    delete o.tow;
    if (o.phase !== 'travel') o.phase = o.time || o.place ? 'holding' : 'following';
    const t = this.towedOf(o)!;
    this.emit('order_issued', `${u.name}: ${holdWords(o.time, o.place)} ${t.designation}.`, this.towRefs(u, t));
    return;
  },
};

export type TowPart = typeof tow;
