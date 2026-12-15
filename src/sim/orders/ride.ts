// World's part: the Mothership's ride with a partner: its step, flip, numbers and estimates (moved whole
// from world.ts, step 12, Part 1). Its methods are World's own, installed on its prototype by world.ts:
// `this` is the world.

import type { Vec3, Command } from '../../shared/protocol';
import { TICK_DT, TICK_HZ } from '../../shared/version';
import { lorentzFactor, rimAccel } from '../physics';
import { add3, cross3, dist3, dot3, len3, norm3, round, scale3, sub3 } from '../math/vec';
import { MOTHERSHIP, RIDE, UNIT_STATS, engines, hold, steer, type Unit } from '../units';
import { sin, cos, atan2, sq, pow, powInt, log } from '../math/strict';
import { type PairOrder, type RideOrder, type AnomalyRuntime, flipSide, turnToward, notAboardWords, yardWords, pct } from '../world/shared';
import type { World } from '../world';
import { clockRate } from '../lifecycle';
import { KIND_NAME } from '../kinds';





export const ride = {
  /** The parallax pair working an anomaly, if any. */
  pairAt(this: World, anomalyId: string): { leader: Unit; follower: Unit; order: PairOrder } | null {
    for (const u of this.units) {
      const o = u.order;
      if (o?.type !== 'pair' || !o.leader || o.anomalyId !== anomalyId) continue;
      const follower = this.unit(o.partnerId);
      if (follower?.order?.type === 'pair' && follower.order.partnerId === u.id) return { leader: u, follower, order: o };
    }
    return null;
  },

  /**
   * The Mothership's ride (build order step 10b). On its way it goes round the sighting if it must
   * (by halves, a little wider than the gap), then holds its place beyond it: the sighting falls
   * after it (a weight below zero falls toward one above zero), it is pushed ahead, and its engines
   * hold the gap, spending charge by the thrust that takes. Flipping, its place goes round the
   * sighting to the other side, where the pair slows. Slowing, it checks every tick where the pair
   * would come to rest, and eases off by letting the gap widen when it would stop short (step 11's
   * playtest). Slow enough that backing away will take off the rest, it lets go and backs away. It
   * sees its partner speed up from one tick to the next, as anyone could; it never reads its weight,
   * only the player's weighing of it.
   */
  rideStep(this: World, u: Unit, o: RideOrder, g: Vec3, there: (p: Vec3) => Vec3, pullHere: () => Vec3): void {
    const dt = TICK_DT, c = this.laws.c, G = this.laws.G;
    const an = this.anomaly(o.anomalyId);
    // A partner gone ends it through the fade (the lab can take one away as well).
    if (!an || an.faded) {
      u.order = null;
      return;
    }
    const acc: Vec3 = o.last ? scale3(sub3(an.vel, o.last), 1 / dt) : [0, 0, 0];
    o.last = [...an.vel] as Vec3;
    const N = this.rideNumbers(u, an), gap = N.gap;
    /** What slowing from `v` to rest takes, a unit of weight (near light speed, c² × (γ − 1)). */
    const kin = (v: number) => (Number.isFinite(c) ? c * c * (lorentzFactor(v, c) - 1) : 0.5 * v * v);
    // Crossing (build order step 10c), the rims on the way give or take speed: the far one, coming in
    // downhill, gives what the near one took, so from the gap the stop is that much longer.
    const ahead = () => (this.rimAhead ? this.rimAhead(o.goal?.galaxy ?? this.frameId, an.pos, o.target) : 0);
    let topping = false;
    const report = () => {
      const speed = len3(an.vel), toGo = dot3(sub3(o.target, an.pos), o.dir);
      // Riding: the flip takes it on at speed for its half circle, then the pair slows at what it plans
      // on, (1 − RIDE.reserve) of what its own weight gives at the gap (step 11's playtest: braking in
      // hand, so slowing can always correct), to the speed it lets go at, and its partner slides on
      // from there; so it can go on until those together reach the point. The half circle throws the
      // pair sideways (about 2 × pull × gap ÷ the flip's speed), and braked against its whole motion it
      // then slows along a slanting line, coming to rest sooner along the way.
      const r = dist3(u.pos, an.pos), pull = (G * N.M) / (r * r), plan = pull * (1 - RIDE.reserve);
      const flip = o.flipSpeed ?? N.flip(speed);
      const thrown = (2 * pull * gap) / flip, whole = Math.sqrt(speed * speed + thrown * thrown);
      const stopsWhole = Math.max(0, kin(whole) - kin(o.release ?? 0) + ahead()) / plan;
      const stops = (stopsWhole * speed) / Math.max(whole, 1e-9) + (o.slide ?? 0);
      // The half circle turns from where it leans to the mirror of that about the side (startFlip),
      // and through its first half the pull still speeds the pair up a little (its average, 2/π of
      // pull × gap ÷ the flip's speed), all given back in the second.
      const side = flipSide(o.dir), from = o.aim ?? o.dir;
      const turn = Math.PI - 2 * atan2(dot3(from, side), dot3(from, o.dir));
      const gained = ((2 / Math.PI) * pull * gap) / flip;
      let flipIn = toGo - (speed + gained) * ((turn * gap) / flip) - stops;
      // Near the fastest it can hold the gap round the flip, it flips anyway (step 11's playtest: past
      // 60 u/s a heavy Mothership's engines couldn't hold a light pair, and it parted).
      if (o.phase === 'riding' && flipIn > 0 && speed + gained >= RIDE.topShare * N.top) {
        topping = true;
        flipIn = 0;
      }
      o.seen = {
        speed: round(speed, 2),
        gap: round(dist3(u.pos, an.pos) - this.rideGap(u, an) + RIDE.standoff, 1),
        from: round(o.start ? dot3(sub3(an.pos, o.start), o.dir) : 0, 1),
        toGo: round(toGo, 1),
        ...(o.phase === 'riding' ? { flipIn: round(flipIn, 0) } : {}),
      };
    };
    if (o.phase === 'travel') {
      const onPlace = add3(an.pos, scale3(o.dir, gap));
      const sep = dist3(u.pos, an.pos);
      // On its side and close, it comes in as it will ride, its partner's fall counted: it holds a gap
      // that closes on the ride's at RIDE.widen a second (step 11's playtest: a heavy Mothership flying
      // straight in drew a light partner onto itself, and the pair ran off at light speed).
      const near = dot3(norm3(sub3(u.pos, an.pos), o.dir), o.dir) >= 0.5 && sep <= RIDE.closeIn * gap;
      if (near) {
        o.span = Math.max(gap, Math.min(o.span ?? sep, sep) - RIDE.widen * dt);
        o.station = add3(an.pos, scale3(o.dir, o.span));
        this.holdOn(u, g, o.station, an.vel, acc);
      } else {
        delete o.span;
        o.station = this.rideApproach(u, o, an, gap, N);
        const thereStation = there(o.station);
        this.fly(u, g, (h, gNow) => steer(u, o.station, h, an.vel, gNow, thereStation, c));
      }
      report();
      if (dist3(u.pos, onPlace) <= RIDE.arrive && len3(sub3(u.vel, an.vel)) < RIDE.match) {
        o.phase = 'riding';
        o.station = onPlace;
        delete o.span;
        o.start = [...an.pos] as Vec3;
        o.off = 0;
        const let_go = this.releasePlan(u, gap, N.weighed);
        o.release = let_go.release;
        o.slide = let_go.slide;
        this.log.push({ tick: this.tick, type: 'ride', data: { unit: u.id, anomaly: an.def.id, phase: 'riding' } });
        this.emit('ride', `${u.name} is beyond ${an.designation}: it pushes, and the pair is moving off. It flips by itself to come to rest at the point.`, { unitIds: [u.id], anomalyId: an.def.id });
        return;
      }
      // Its partner fallen in on it, nearer than the gap allows for long: it couldn't get round.
      o.off = dist3(u.pos, an.pos) < (1 - RIDE.lost) * gap ? o.off + 1 : 0;
      if (o.off >= RIDE.lostSeconds * TICK_HZ) {
        u.order = null;
        this.log.push({ tick: this.tick, type: 'stall', data: { unit: u.id, ride: an.def.id } });
        this.emit('cant_hold', `${u.name} couldn't get round ${an.designation}: it fell in on it faster than its engines could keep away, and the two are running off together.`, { unitIds: [u.id], anomalyId: an.def.id });
      } else if (!near && this.stalled(u, o.station, pullHere())) this.stall(u, `${u.name} can't reach ${an.designation}: something drags it back harder than its engines can push.`, an.def.id);
      return;
    }
    if (o.phase === 'leaving') {
      const away = o.away!;
      const thereAway = there(away);
      const done = this.fly(u, g, (h, gNow) => steer(u, away, h, [0, 0, 0], gNow, thereAway, c));
      report();
      if (done || dist3(u.pos, an.pos) >= RIDE.clear) {
        u.order = null;
        this.log.push({ tick: this.tick, type: 'ride', data: { unit: u.id, anomaly: an.def.id, phase: 'done' } });
        this.emit('order_completed', `${u.name} is clear of ${an.designation}: the ride is done${o.stopped ? '' : `, ${this.restWords(an, o)}`}.`, { unitIds: [u.id], anomalyId: an.def.id });
      }
      return;
    }
    // Slowing, the gap it holds (step 11's playtest): from the pair's speed and how far it is to the
    // point (less what its partner slides on once let go), the braking it needs; its pull falls with
    // the square of the gap, so it lets the gap widen to give no more than that, never past
    // RIDE.widest gaps, and changing it no faster than RIDE.widen a second so the hold keeps up.
    // Needing more than its closest gap gives, it brakes in full, and says once how far past it stops.
    if (o.phase === 'slowing') {
      const full = (G * N.M) / (gap * gap);
      let want = gap;
      const speed = len3(an.vel), last = RIDE.ease * (o.release ?? 0);
      if (!o.stopped && speed > last) {
        // The last stretch, from RIDE.ease times the speed it lets go at, it slows at the full gap, so
        // that its pull as it backs away is what the speed it lets go at counts on (measured: eased off
        // to a gap of 84 for 54, it let go with half the pull, and its partner drifted on at 5 u/s).
        const toGo = dot3(sub3(o.target, an.pos), o.dir), lastly = (kin(last) - kin(o.release ?? 0)) / full;
        // Braked against its whole motion it slows along a straight, slanting line (the half circle threw
        // it sideways), so the way it makes is the whole stop × the share of its speed along the way
        // (measured: counting the whole stop as made along the way, a heavy Mothership braked too hard
        // and came to rest 450 short).
        const share = Math.max(0, dot3(an.vel, o.dir)) / Math.max(speed, 1e-9);
        const left = toGo - (o.slide ?? 0) - lastly, energy = (kin(speed) - kin(last) + ahead()) * share;
        let need = energy <= 0 ? 0 : left > 1 ? energy / left : Infinity;
        // Crossing, in the gap: the far rim's push counts, but the pair must reach the rim still moving,
        // at the speed the last stretch begins at or RIDE.rimSpeed, whichever is more (measured in the
        // lab's cross: counting on the push from the gap, it slowed the pair almost to rest just short of
        // the rim, which never pushed it in; not counting it, the pair came to rest 1,300 past).
        const rimFar = o.goal && o.goal.galaxy !== this.frameId ? this.rimIn?.(o.goal.galaxy) : null;
        if (rimFar !== null && rimFar !== undefined) {
          const toRim = rimFar - len3(an.pos), slowest = Math.max(last, RIDE.rimSpeed);
          if (toRim > 1) need = Math.min(need, (Math.max(0, kin(speed) - kin(slowest)) * share) / toRim);
        }
        // Never wider than it can close again before the last stretch, at the pace it changes the gap
        // (measured: eased out to six gaps, it took 90 s to close again, slowing too little meanwhile,
        // and the pair came to rest 800 past the point).
        const widest = Math.min(RIDE.widest * gap, gap + (RIDE.widen * Math.max(0, left)) / Math.max(speed, 1) / 2);
        if (need < full) want = need > 0 ? Math.min(widest, Math.sqrt((G * N.M) / need)) : widest;
        else if (need > (1 + RIDE.reserve) * full && !o.past) {
          o.past = true;
          const past = Math.round(energy / full + lastly + (o.slide ?? 0) - toGo);
          if (past > RIDE.near) this.emit('ride', `${u.name} is slowing as hard as it can: the pair will come to rest about ${past} past the point.`, { unitIds: [u.id], anomalyId: an.def.id });
        }
      }
      // The gap changes at up to RIDE.widen a second, its pace speeding up and slowing down no harder
      // than RIDE.widenBend of its engines (γ³ less near light speed), so the Mothership keeps up with its
      // place (measured: widening at 6 u/s straight away at 50 u/s, a heavy Mothership fell behind it,
      // and the pair parted).
      const was = o.span ?? gap, pace = o.spanRate ?? 0;
      const bend = (RIDE.widenBend * N.engines) / powInt(lorentzFactor(speed, c), 3);
      const toward = want - was, wantPace = Math.sign(toward) * Math.min(RIDE.widen, Math.sqrt(2 * bend * Math.abs(toward)));
      const nowPace = pace + Math.max(-bend * dt, Math.min(bend * dt, wantPace - pace));
      o.span = Math.max(gap, was + nowPace * dt);
      o.spanRate = o.span > gap ? nowPace : Math.max(0, nowPace);
    }
    const span = o.phase === 'slowing' ? (o.span ?? gap) : gap;
    // Riding, flipping or slowing: it holds its place at the gap, wherever the pair goes. Riding and
    // slowing, the place's bearing from the sighting steers the pair (its own weight at the gap says
    // how hard it pulls). The bearing turns at most RIDE.turn a second, and never so fast that the
    // place swings round the sighting faster than RIDE.swing (the step 10 playtest: at a heavy
    // partner's wider gap the Mothership fell behind its swinging place, and the pair parted), but
    // at the end, slow, it turns as fast as it can, so the last of the motion points away from it.
    if (o.phase === 'riding' || o.phase === 'slowing') {
      const pull = (G * N.M) / (span * span);
      const across = (v: Vec3) => sub3(v, scale3(o.dir, dot3(v, o.dir)));
      const speed = len3(an.vel);
      // How briskly it steers back onto the line: RIDE.steer near the end, gentler while the pair has
      // far to go to rest (the time it takes to stop at its pull, RIDE.settle of those to settle), so
      // a long ride's corrections stay inside the lean and don't swing it side to side, braking less
      // than the countdown counts on (the playtest: a crossing came to rest 1,100 past its point).
      const g2 = lorentzFactor(speed, c);
      const stopIn = Number.isFinite(c) ? (c / pull) * Math.sqrt(Math.max(0, g2 * g2 - 1)) : speed / pull;
      const steer = Math.min(RIDE.steer, Math.max(RIDE.steerLeast, RIDE.settle / Math.max(stopIn, 1e-9)));
      // Across the way: what would bring the pair back onto the line, as a share of its pull.
      let lean = scale3(add3(scale3(across(an.vel), 2 * steer), scale3(across(sub3(an.pos, o.start!)), steer * steer)), -1 / pull);
      let want: Vec3;
      if (o.phase === 'riding') {
        if (len3(lean) > RIDE.lean) lean = scale3(lean, RIDE.lean / len3(lean));
        // The rest of its pull ahead along the way.
        want = add3(scale3(o.dir, Math.sqrt(Math.max(0, 1 - dot3(lean, lean)))), lean);
      } else {
        // Slowing, it brakes against the pair's whole motion and leans toward the line too, the lean
        // fading out as the pair comes down to the speed it lets go at, so the last of the motion
        // points away from it and backing away takes it off.
        if (len3(lean) > RIDE.lean) lean = scale3(lean, RIDE.lean / len3(lean));
        lean = scale3(lean, Math.max(0, Math.min(1, (speed - o.release!) / ((RIDE.ease - 1) * Math.max(o.release!, 1e-3)))));
        want = add3(scale3(norm3(an.vel, o.dir), -Math.sqrt(Math.max(0, 1 - dot3(lean, lean)))), lean);
      }
      const was = o.aim ?? o.dir;
      if (len3(want) > 0.05) o.aim = turnToward(was, norm3(want, was), (o.phase === 'slowing' && speed <= RIDE.ease * o.release! ? RIDE.turn : Math.min(RIDE.turn, RIDE.swing / span)) * dt);
    }
    let place: Vec3, placeVel: Vec3 = an.vel, placeAcc: Vec3 = acc;
    if (o.phase === 'flipping') {
      const flip = o.flipSpeed ?? RIDE.flipSpeed, w = flip / gap;
      o.angle = Math.min(o.flipTo!, o.angle! + w * dt);
      const ca = cos(o.angle), sa = sin(o.angle);
      const out = add3(scale3(o.flipFrom!, ca), scale3(o.side!, sa));
      place = add3(an.pos, scale3(out, gap));
      placeVel = add3(an.vel, scale3(add3(scale3(o.flipFrom!, -sa), scale3(o.side!, ca)), flip));
      placeAcc = add3(acc, scale3(out, -flip * w));
    } else place = add3(an.pos, scale3(o.aim ?? o.dir, span));
    o.station = place;
    this.holdOn(u, g, place, placeVel, placeAcc);
    report();
    u.charge = Math.max(0, (u.charge ?? 0) - ((u.strain ?? 0) * dt) / MOTHERSHIP.rideSeconds);
    if (u.charge === 0) {
      u.order = null;
      this.log.push({ tick: this.tick, type: 'ride', data: { unit: u.id, anomaly: an.def.id, phase: 'empty' } });
      this.emit('ride', `${u.name} ran out of charge holding the gap: it lets ${an.designation} go, and the pair parts.`, { unitIds: [u.id], anomalyId: an.def.id });
      return;
    }
    // Off its place by more than `lost` of the gap, and not closing on it (the step 10 playtest: a steep
    // rim kicks whichever of the pair reaches it first, seconds before the other, and the gap opens and
    // closes again; that isn't parting).
    // While the rim pulls on either of the pair, its kick isn't parting: they cross it one after the other,
    // seconds apart when slow and held wide (measured in the lab's cross: eased to a gap of 80 and slowed
    // to 13 u/s before the far rim, the two crossed it 6 s apart).
    const rim = this.rim(), kicked = len3(rimAccel(u.pos, rim)) > 0 || len3(rimAccel(an.pos, rim)) > 0;
    const offBy = dist3(u.pos, place);
    o.off = offBy <= RIDE.lost * (o.phase === 'flipping' ? gap : span) || kicked ? 0 : offBy < (o.offBy ?? Infinity) ? o.off : o.off + 1;
    o.offBy = offBy;
    if (o.off >= RIDE.lostSeconds * TICK_HZ) {
      u.order = null;
      this.log.push({ tick: this.tick, type: 'stall', data: { unit: u.id, ride: an.def.id } });
      this.emit('cant_hold', `${u.name} couldn't hold the gap to ${an.designation}: the pair parted.`, { unitIds: [u.id], anomalyId: an.def.id });
      return;
    }
    if (o.phase === 'riding' && o.seen?.flipIn !== undefined && o.seen.flipIn <= 0) this.startFlip(u, o, false, topping ? N.top : undefined);
    else if (o.phase === 'flipping' && o.angle! >= o.flipTo!) {
      o.phase = 'slowing';
      o.aim = norm3(add3(scale3(o.flipFrom!, cos(o.flipTo!)), scale3(o.side!, sin(o.flipTo!))), scale3(o.dir, -1));
      const let_go = this.releasePlan(u, gap, N.weighed);
      o.release = let_go.release;
      o.slide = let_go.slide;
      o.span = gap;
      o.spanRate = 0;
      this.log.push({ tick: this.tick, type: 'ride', data: { unit: u.id, anomaly: an.def.id, phase: 'slowing', release: round(o.release, 3) } });
      this.emit('ride', `${u.name} is round to the other side of ${an.designation}: the pair is slowing.`, { unitIds: [u.id], anomalyId: an.def.id });
    } else if (o.phase === 'slowing' && len3(an.vel) <= o.release!) {
      o.phase = 'leaving';
      // Straight back along the line it slowed on, so what its pull still gives takes off the rest.
      o.away = add3(an.pos, scale3(norm3(sub3(u.pos, an.pos), scale3(o.dir, -1)), RIDE.clear));
      this.log.push({ tick: this.tick, type: 'ride', data: { unit: u.id, anomaly: an.def.id, phase: 'leaving' } });
      this.emit('ride', `The pair has slowed almost to rest, ${Math.round(o.seen!.from)} units on: ${u.name} lets ${an.designation} go and backs away.`, { unitIds: [u.id], anomalyId: an.def.id });
    }
  },

  /**
   * Where a ride's partner came to rest against its point, in words (step 11's playtest: the last
   * words never said that a ride fell short): at it, or how far short of it or past it, along the way.
   */
  restWords(this: World, an: AnomalyRuntime, o: RideOrder): string {
    const toGo = dot3(sub3(o.target, an.pos), o.dir);
    const speed = len3(an.vel);
    const drift = speed >= RIDE.drifting ? ` (still drifting at ${speed.toFixed(1)} u/s)` : '';
    if (Math.abs(toGo) <= RIDE.near) return `and ${an.designation} has come to rest at the point${drift}`;
    return `and ${an.designation} has come to rest about ${Math.round(Math.abs(toGo))} ${toGo > 0 ? 'short of the point' : 'past the point'}${drift}`;
  },

  /**
   * The Mothership holds a place that has already moved this tick with its partner (sightings move
   * first): over each part of the tick, measured from where the place was when that part began.
   */
  holdOn(this: World, u: Unit, g: Vec3, place: Vec3, placeVel: Vec3, placeAcc: Vec3): void {
    let left = TICK_DT;
    this.fly(u, g, (h, gNow) => {
      hold(u, place, placeVel, placeAcc, h, gNow, this.laws.c, left);
      left -= h;
    });
  },

  /**
   * The flip (build order step 10c): round the partner from where the Mothership is, by itself when
   * the countdown reaches nothing, or at once when stopped; at the speed its engines can hold round
   * this partner (rideNumbers). `top`: it flips early, near the fastest it can hold the gap round the
   * flip (step 11's playtest), and slows gently from there.
   */
  startFlip(this: World, u: Unit, o: RideOrder, stopped: boolean, top?: number): void {
    const an = this.anomaly(o.anomalyId)!, des = an.designation;
    // In the plane of the way and the level side: from where its place leans now to the mirror of
    // that about the side, so the pull's part along the way cancels over the turn (a turn in the
    // plane of a leaning start kept speeding the pair up) and only the throw across is left, which
    // the lean before it has met.
    const from = o.aim ?? o.dir;
    o.flipFrom = o.dir;
    o.side = flipSide(o.dir);
    o.angle = atan2(dot3(from, o.side), dot3(from, o.dir));
    o.flipTo = Math.PI - o.angle;
    o.flipSpeed = this.rideNumbers(u, an).flip(len3(an.vel));
    o.phase = 'flipping';
    if (stopped) o.stopped = true;
    this.log.push({ tick: this.tick, type: 'ride', data: { unit: u.id, anomaly: o.anomalyId, phase: 'flipping', stopped } });
    this.emit(
      'ride',
      stopped
        ? `${u.name} stops the ride: round ${des} now, and the pair slows to rest from here.`
        : top !== undefined
          ? `${u.name} flips round ${des} early: about ${Math.round(top)} u/s is the fastest it can hold the gap round the flip with these weights, so it slows gently from here, to come to rest at the point.`
          : `${u.name} flips round ${des}: the pair slows from here, to come to rest at the point.`,
      { unitIds: [u.id], anomalyId: o.anomalyId },
    );
  },

  /**
   * Where a Mothership on its way to ride goes next: straight to its place if it is already on that
   * side, otherwise round the sighting by halves, a little wider than the gap, and far enough out that
   * the partner's fall toward it is no more than RIDE.roundShare of its engines (step 11's playtest: a
   * heavy Mothership going round close drew a light partner onto itself before it got round).
   */
  rideApproach(this: World, u: Unit, o: RideOrder, an: AnomalyRuntime, gap: number, n: { M: number; engines: number }): Vec3 {
    const from = norm3(sub3(u.pos, an.pos), o.dir);
    if (dot3(from, o.dir) >= 0.5) return add3(an.pos, scale3(o.dir, gap));
    let mid = add3(from, o.dir);
    if (len3(mid) < 0.2) mid = cross3(o.dir, Math.abs(o.dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
    const round = Math.max(1.5 * gap, Math.sqrt((this.laws.G * n.M) / (RIDE.roundShare * n.engines)));
    return add3(an.pos, scale3(norm3(mid, o.dir), round));
  },

  /**
   * What a ride comes to from the player's view (step 11's playtest): the Mothership's weight and
   * engines, its partner's weighing (below zero; `weighed` in place of it, for an order's estimate),
   * and the gap it holds. `rel`: what the pair's two pulls leave over at that gap, G(|w| − M)/gap².
   * Above zero, a heavy partner pushes the Mothership off faster than it falls after it, and the
   * engines brake; below zero, a light one falls onto it faster, and the engines push on ahead. A light
   * partner is held farther out than the hull allows, where its fall takes no more than RIDE.lightShare
   * of the engines: its fall grows as it closes, faster than the engines can answer (measured: −600
   * held 10 beyond its surface by a Mothership of 3,760, at 68% of its engines, fell onto it).
   * `flip(v)`: the half circle's speed with the pair at v, RIDE.flipSpeed, or slower round a heavy
   * partner, where going round takes flip²/gap more on top of `rel`: of what RIDE.most of its engines
   * leave over `rel`, it spends RIDE.flipShare going round (never under RIDE.flipLeast), and near
   * light speed holding the gap takes γ³ times as much (each push buys less speed); the rest is room for
   * turning the pair round at speed (measured: at 64 u/s a flip modelled at four fifths of the engines
   * took all of them, and the pair parted). `top`: the fastest the pair may go and the gap still be
   * held with what RIDE.most of its engines give, straight and, round a heavy partner, its slowest flip.
   */
  rideNumbers(this: World, m: Unit, an: AnomalyRuntime, weighed?: number): { M: number; engines: number; gap: number; weighed: number; rel: number; flip: (v: number) => number; top: number } {
    const G = this.laws.G, c = this.laws.c, M = this.massOf(m), E = engines(m), hull = this.rideGap(m, an);
    const w = weighed ?? an.evidence.mass?.value ?? -M;
    const gap = Math.min(RIDE.widest * hull, Math.max(hull, Math.sqrt(Math.max(0, G * (M + w)) / (RIDE.lightShare * E))));
    const rel = (G * (-w - M)) / (gap * gap);
    const g3 = (v: number) => (Number.isFinite(c) ? powInt(lorentzFactor(v, c), 3) : 1);
    const most = RIDE.most * E;
    const flip = (v: number) => Math.min(RIDE.flipSpeed, Math.max(RIDE.flipLeast, Math.sqrt(gap * RIDE.flipShare * Math.max(0, most / g3(v) - rel))));
    // Holding the gap straight, and round a heavy partner its slowest flip too.
    const roundIt = rel + (RIDE.flipLeast * RIDE.flipLeast) / (gap * RIDE.flipShare);
    const k = Math.min(Math.abs(rel) > 1e-9 ? pow(most / Math.abs(rel), 1 / 3) : Infinity, roundIt > 1e-9 ? pow(most / roundIt, 1 / 3) : Infinity);
    const top = !Number.isFinite(c) ? Infinity : k <= 1 ? 0 : Number.isFinite(k) ? c * Math.sqrt(1 - 1 / (k * k)) : c;
    return { M, engines: E, gap, weighed: w, rel, flip, top };
  },

  /**
   * How slow the pair should be when the Mothership lets go, and how far its partner then slides on
   * (build order step 10b; step 11's playtest). Backing away, its pull goes on slowing its partner (a
   * sighting falls toward a weight above zero whatever its own weight), so it lets go while the pair
   * still moves at about what that will take off. Its partner pushes it away as it goes, by the
   * player's weighing, so a heavy one sees it off fast and its pull takes off less (the playtest: let go
   * at 15 u/s beside a partner of −3,900, the sighting coasted on at 6). Worked out from its own weight,
   * its engines, its top speed and the gap, flying straight back to RIDE.clear.
   */
  releasePlan(this: World, u: Unit, gap: number, weighed: number): { release: number; slide: number } {
    const G = this.laws.G, GM = G * this.massOf(u), push = G * Math.max(0, -weighed), a = engines(u), top = UNIT_STATS[u.kind].maxSpeed;
    let v = 0, slide = 0;
    for (let k = 0; k < 6; k++) {
      // The sighting from 0 and the Mothership from -gap, both moving at v, it backing away.
      let s = 0, vs = v, m = -gap, vm = v;
      for (let t = 0; t < 1200 && s - m < RIDE.clear; t++) {
        const r = s - m;
        vs -= (GM / (r * r)) * TICK_DT;
        // Its steering holds it to its top speed backing away, its partner's push and all.
        vm = Math.max(-top, vm - (a + push / (r * r)) * TICK_DT);
        s += vs * TICK_DT;
        m += vm * TICK_DT;
      }
      v -= vs;
      slide = s;
    }
    return { release: Math.max(0, v), slide: v > 0 ? Math.max(0, slide) : 0 };
  },

  /** A ride's gap (build order step 10b), centre to centre: the partner's radius, the standoff and the Mothership's hull. */
  rideGap(this: World, m: Unit, an: AnomalyRuntime): number {
    return an.def.radius + RIDE.standoff + UNIT_STATS[m.kind].radius;
  },

  /**
   * What a ride's order can foresee of it (step 11's playtest), from the player's weighing: the pair
   * speeding up at the pull the Mothership's weight gives at the gap and slowing at (1 − RIDE.reserve)
   * of it, it would flip where those meet; `peak`, the speed it reaches there, or, `topped`, held to
   * RIDE.topShare of the fastest the gap can be held round the flip (rideNumbers); `thrown`, how fast
   * the half circle at that speed throws it sideways (about 2 × pull × gap ÷ the flip's speed).
   */
  rideOutlook(this: World, m: Unit, an: AnomalyRuntime, target: Vec3, weighed: number): { peak: number; thrown: number; topped: boolean } {
    const c = this.laws.c, n = this.rideNumbers(m, an, weighed), push = (this.laws.G * n.M) / (n.gap * n.gap), brake = push * (1 - RIDE.reserve);
    const d1 = (len3(sub3(target, an.pos)) * brake) / (push + brake), e = push * d1;
    let peak = Number.isFinite(c) ? c * Math.sqrt(1 - 1 / sq(1 + e / (c * c))) : Math.sqrt(2 * e);
    const topped = peak > RIDE.topShare * n.top;
    if (topped) peak = RIDE.topShare * n.top;
    return { peak, thrown: (2 * push * n.gap) / n.flip(peak), topped };
  },

  /**
   * A ride's cost, as the order works it out (the step 10 playtest; step 11's playtest): from the
   * partner's place to `target` (in this frame), at the gap and pull the Mothership's weight gives
   * there and the strain the player's weighing says. `seconds`: speeding up to the flip at the pull,
   * the half circle at the speed its engines hold round this partner, and slowing over the rest of the
   * way, at (1 − RIDE.reserve) of the pull or, held below the speed it would reach, as gently as that
   * way allows. `charge`: the share of a full charge holding the gap takes, the steady hold speeding up
   * and round the flip, and slowing the same share less as it eases off (the gap wider, the strain
   * falls with the pull); the half circle at the top speed, where turning the pair round its partner
   * takes flip²/gap more, γ² as hard near light speed (a push across the motion turns it less); and
   * RIDE.slack more for the corrections on the way. A crossing adds its rims (universe.ts).
   * `proper`: the same ride by the pair's own clock, which runs slow at speed (at a steady push,
   * c/a × acosh γ where the world's clock reads c/a × √(γ² − 1)).
   */
  rideEstimate(this: World, m: Unit, an: AnomalyRuntime, target: Vec3, weighed: number): { seconds: number; proper: number; charge: number } {
    const c = this.laws.c, n = this.rideNumbers(m, an, weighed), push = (this.laws.G * n.M) / (n.gap * n.gap), brake = push * (1 - RIDE.reserve);
    // Its corrections on the way cost something even with the pulls balanced (RIDE.strainLeast; measured:
    // matched weights spent 8% of a charge on a ride of 8,000).
    const strain = Math.min(1, Math.max(RIDE.strainLeast, Math.abs(n.rel) / n.engines));
    const { peak } = this.rideOutlook(m, an, target, weighed);
    const g = Number.isFinite(c) ? lorentzFactor(peak, c) : 1;
    const kin = Number.isFinite(c) ? c * c * (g - 1) : 0.5 * peak * peak;
    const slow = Math.min(brake, kin / Math.max(len3(sub3(target, an.pos)) - kin / push, 1e-9));
    const flip = n.flip(peak), round = (Math.PI * n.gap) / flip;
    const clock = (a: number) => (Number.isFinite(c) ? (c / a) * Math.sqrt(g * g - 1) : peak / a);
    const own = (a: number) => (Number.isFinite(c) ? (c / a) * log(g + Math.sqrt(g * g - 1)) : peak / a);
    const seconds = clock(push) + clock(slow) + round;
    const proper = own(push) + own(slow) + round;
    const turning = (Math.PI * flip * g * g) / n.engines;
    const held = strain * (clock(push) + round) + strain * Math.max(RIDE.slowStrain, slow / push) * clock(slow);
    return { seconds, proper, charge: (held + turning + RIDE.slack * seconds) / MOTHERSHIP.rideSeconds };
  },

  /**
   * Ships ordered to dock in Mothership `m` that aren't aboard yet. `queued`: and those named in a dock
   * order given this tick, which is carried out on the next (as a ride given just after it is).
   */
  onTheirWay(this: World, m: Unit, queued = false): Unit[] {
    const ids = new Set(this.units.filter((u) => u.order?.type === 'dock' && u.order.mothershipId === m.id).map((u) => u.id));
    if (queued) for (const c of this.pending) if (c.type === 'dock' && c.mothershipId === m.id) for (const id of c.unitIds) ids.add(id);
    return this.units.filter((u) => ids.has(u.id) && !u.dockedIn);
  },

  /**
   * What ships still on their way to dock in a Mothership say when it is ordered to ride (step 11, the
   * small pieces), at once, in the order's note: they aren't aboard, and the ride won't wait. Dock
   * orders given this tick count. Null when none is on its way.
   */
  notAboard(this: World, mothershipId: string): string | null {
    const m = this.unit(mothershipId);
    const coming = m ? this.onTheirWay(m, true) : [];
    return m && coming.length ? notAboardWords(m, coming) : null;
  },

  validateRide(this: World, cmd: Extract<Command, { type: 'ride' }>): string | null {
    const err = this.needUnit(cmd, cmd.unitId, cmd.type) ?? this.needLive(cmd.anomalyId);
    if (err) return err;
    // It can't ride while building (build order step 11c, Part 2).
    const busy = this.queuing ? undefined : this.unit(cmd.unitId)!.yard;
    if (busy) return `${this.unit(cmd.unitId)!.name} is ${yardWords(busy)}: it can't ride until its yard is done (or cancelled)`;
    if (!Array.isArray(cmd.target) || cmd.target.length !== 3 || !cmd.target.every((x) => Number.isFinite(x))) return 'target must be three finite numbers';
    const plan = this.plans.get(cmd);
    if (cmd.galaxy !== undefined && cmd.galaxy !== this.frameId && !plan) return `unknown galaxy ${cmd.galaxy}`;
    const m = this.unit(cmd.unitId)!, an = this.anomaly(cmd.anomalyId)!;
    if (dist3(plan?.target ?? cmd.target, an.pos) < 1) return 'target must be away from the sighting: where the pair goes';
    if (!this.queuing && (m.charge ?? 0) < MOTHERSHIP.minCharge) return `${m.name} needs more charge to ride; it refills while not riding`;
    // Only the player's own weighing says whether it pushes (nothing reads a hidden weight).
    const w = an.evidence.mass;
    if (!w) return `weigh ${an.designation} first: only a weight below zero pushes, and a pair needs a push`;
    if (w.value >= 0) return `${an.designation} weighs above zero (by your weighing): it pulls, and a pair needs a push`;
    // Past what its engines can give at all (by the player's weighing), it can't hold the gap (step
    // 11e). A light partner is held farther out, where its fall takes half the engines (step 11's
    // playtest), so it is too light only where that would be past RIDE.widest gaps; round a heavy one
    // the flip must still be held, as slowly as it may go, or the pair could never be brought to rest.
    const n = this.rideNumbers(m, an, w.value);
    if (n.rel > n.engines) return `${an.designation} pushes too hard to hold the gap (about ${n.rel.toFixed(1)} u/s² by your weighing, against engines of ${n.engines.toFixed(1)})`;
    if (-n.rel > n.engines) return `${an.designation} is too light for ${m.name} as it is: it would fall onto it faster than its engines can keep ahead (about ${(-n.rel).toFixed(1)} u/s² by your weighing, against engines of ${n.engines.toFixed(1)})`;
    if (n.rel + sq(RIDE.flipLeast) / (n.gap * RIDE.flipShare) > RIDE.most * n.engines)
      return `${an.designation} pushes so hard that ${m.name} couldn't hold the gap going round it to slow the pair (about ${n.rel.toFixed(1)} u/s² by your weighing, against engines of ${n.engines.toFixed(1)}): the pair could never be brought to rest`;
    return null;
  },

  validateStopRide(this: World, cmd: Extract<Command, { type: 'stopRide' }>): string | null {
    const err = this.needUnit(cmd, cmd.unitId, cmd.type);
    if (err) return err;
    const m = this.unit(cmd.unitId)!, o = m.order;
    if (o?.type !== 'ride') return `${m.name} isn't riding`;
    if (o.phase === 'travel') return `${m.name} isn't riding yet: it is still on its way (Hold cancels the order)`;
    if (o.phase !== 'riding') return `${m.name} is already bringing the pair to rest`;
    return null;
  },

  warnRide(this: World, cmd: Extract<Command, { type: 'ride' }>): string | null {
    const m = this.unit(cmd.unitId)!, an = this.anomaly(cmd.anomalyId)!, w = an.evidence.mass!.value;
    const plan = this.plans.get(cmd), target = plan?.target ?? cmd.target;
    const said: string[] = [];
    const n = this.rideNumbers(m, an, w);
    if (n.rel > RIDE.heavyShare * RIDE.most * n.engines)
      said.push(`${an.designation} pushes nearly as hard as ${m.name}'s engines can hold the gap (about ${n.rel.toFixed(1)} u/s² by your weighing, against engines of ${n.engines.toFixed(1)}): if it weighs more than you measured, the gap may not hold.`);
    // What the order can foresee of the flip (step 11's playtest): its throw sideways against the
    // pair's speed, and whether the pair is held below the speed it would reach.
    const look = this.rideOutlook(m, an, target, w);
    if (look.topped)
      said.push(`With these weights ${m.name} can hold the pair only to about ${Math.round(look.peak)} u/s, so it flips early and glides the rest of the way: it may come to rest short of the point${plan ? ', and if that is slower than the rim lets out, the pair turns back at the rim and parts' : ''}.`);
    if (look.thrown >= RIDE.throwShare * look.peak)
      said.push(`Going round ${an.designation} to slow the pair, ${m.name} will throw it sideways at about ${Math.round(look.thrown)} u/s against about ${Math.round(look.peak)} along the way, so it may come to rest short of the point or off to one side: a longer ride throws less for its speed, and so does a lighter ${KIND_NAME.mothership}.`);
    // Its partner should last the ride (the step 10 playtest). Its clock shows how long it has: the
    // share left, and how fast that drains. Getting round to it, its clock runs as it runs now;
    // riding, the Mothership and each ship docked in it (or on its way to dock) count as at work
    // on it, and at speed its clock runs slow. (Measured in the lab's cross: every ride it lets go lasts,
    // the heaviest crossing partners with the least to spare, about 7% of their lives.)
    if (Number.isFinite(an.life) && an.lifeMax > 0) {
      const ride = this.rideEstimate(m, an, target, w);
      const lab = this.labSpawn;
      const aboard = this.units.filter((d) => d.dockedIn === m.id || (d.order?.type === 'dock' && d.order.mothershipId === m.id)).length;
      const riding = clockRate(1 + aboard, false, lab ? { witness: lab.witness, anchor: lab.anchor, floor: lab.floor } : undefined);
      const round = dist3(m.pos, an.pos) / UNIT_STATS.mothership.maxSpeed + RIDE.gettingRound;
      const takes = round * an.rate + ride.proper * riding;
      const share = (x: number) => `${Math.min(100, Math.round((x / an.lifeMax) * 100))}%`;
      if (an.life < takes) said.push(`${an.designation} may fade before the pair comes to rest: the ride would take about ${share(takes)} of its life, and it has ${share(an.life)} left.`);
    }
    // A ride within the galaxy: its charge, as a crossing's is (a crossing says so in its plan's words).
    if (!plan) {
      const need = this.rideEstimate(m, an, cmd.target, w).charge, has = m.charge ?? 0;
      if (need > has) said.push(`Holding the gap would take about ${pct(need)} of ${m.name}'s charge (by your weighing), and it has ${pct(has)}: it may run out, and then the pair parts.`);
    }
    return said.length ? said.join(' ') : null;
  },

  applyRide(this: World, cmd: Extract<Command, { type: 'ride' }>): void {
    const m = this.unit(cmd.unitId)!, an = this.anomaly(cmd.anomalyId)!;
    this.cancel(m);
    // A crossing ride (build order step 10c) rides for the point the crossing carries to its goal.
    const plan = this.plans.get(cmd);
    const target = plan?.target ?? cmd.target;
    const dir = norm3(sub3(target, an.pos), [1, 0, 0]);
    m.order = { type: 'ride', anomalyId: an.def.id, target: [...target] as Vec3, dir, station: add3(an.pos, scale3(dir, this.rideGap(m, an))), phase: 'travel', off: 0, ...(plan ? { goal: { galaxy: plan.goal.galaxy, target: [...plan.goal.target] as Vec3 } } : {}) };
    this.emit('order_issued', `${m.name}: to ride ${an.designation} to the point chosen${plan?.words ?? '.'}`, { unitIds: [m.id], anomalyId: an.def.id });
    // Ships still on their way to dock say so (step 11): the ride doesn't wait for them.
    const coming = this.onTheirWay(m);
    if (coming.length) this.emit('ride', notAboardWords(m, coming), { unitIds: coming.map((u) => u.id), anomalyId: an.def.id });
    return;
  },

  applyStopRide(this: World, cmd: Extract<Command, { type: 'stopRide' }>): void {
    const m = this.unit(cmd.unitId)!;
    this.startFlip(m, m.order as RideOrder, true);
    return;
  },
};

export type RidePart = typeof ride;
