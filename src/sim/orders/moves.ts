// World's part: how ships move under orders each tick: flying, following, holding, stalling (moved whole
// from world.ts, step 12, Part 1). Its methods are World's own, installed on its prototype by world.ts:
// `this` is the world.

import type { Vec3, Command } from '../../shared/protocol';
import { MINING, clearRange } from '../mining';
import { TICK_DT, TICK_HZ } from '../../shared/version';
import { FORMATION_CLEARANCE, DEFAULT_FORMATION, FORMATIONS, formationSlots, isFormation } from '../formation';
import { accelAt, kickVelocity, rimAccel, rimLevel, type Body } from '../physics';
import { pairStations } from '../instruments/projection';
import { add3, dist3, dot3, len3, norm3, round, scale3, sub3 } from '../math/vec';
import { ANCHOR, CALIBRATE_SECONDS, DOCK, OFF_STATION, STALL, TENDER, UNIT_STATS, brake, engines, ownEngines, steer, type Unit, RIDING, restPoint } from '../units';
import { KINDS } from '../kinds';
import { ENERGY } from '../economy';
import { type AtSighting, type MineOrder, type Towed, type AnomalyRuntime, transferDone, names } from '../world/shared';
import type { World } from '../world';


















export const moves = {
  /** The ships this one follows, in turn: the ship it follows, the ship that one follows, and so on. */
  leaders(this: World, id: string): Unit[] {
    const out: Unit[] = [];
    for (let u = this.unit(id); u?.order?.type === 'follow'; ) {
      const next = this.unit(u.order.targetId);
      if (!next || out.includes(next)) break;
      out.push(next);
      u = next;
    }
    return out;
  },

  /**
   * A Tender beaming narrow follows the ship it powers, so that ship never flies out of reach. It
   * keeps the side it is on, clear of the ship's hull and at most half its reach away (closing in
   * if farther). Not when that ship follows the Tender, which would be a loop. True if it follows.
   */
  followBeam(this: World, t: Unit, ship: Unit): boolean {
    if (t.order?.type === 'follow' && t.order.targetId === ship.id) return true;
    if (this.leaders(ship.id).includes(t)) return false;
    const clear = UNIT_STATS[t.kind].radius + UNIT_STATS[ship.kind].radius + FORMATION_CLEARANCE;
    const side = sub3(t.pos, ship.pos);
    const offset = scale3(norm3(side, [1, 0, 0]), Math.min(TENDER.narrowRange / 2, Math.max(clear, len3(side))));
    this.cancel(t);
    t.order = { type: 'follow', targetId: ship.id, station: add3(ship.pos, offset), offset, byBeam: true };
    return true;
  },

  cancel(this: World, u: Unit): void {
    const o = u.order;
    u.order = null;
    if (o?.type === 'pair') {
      const p = this.unit(o.partnerId);
      if (p?.order?.type === 'pair' && p.order.partnerId === u.id) {
        p.order = null;
        this.emit('order_cancelled', `${p.name}: view released (partner reassigned).`, { unitIds: [p.id] });
      }
    }
  },

  /**
   * Whether a ship has stalled on its way: `STALL.seconds` without getting `STALL.headway` nearer
   * `goal`, having felt a pull against it of at least `STALL.against` of what its engines give (a
   * ship merely slower than the one it follows hasn't stalled). Pushing into the rim it bounces, as a
   * ball does on a floor, so it is judged over that time, not tick by tick. Something drags it back:
   * the rim (which no engine climbs), a deep well, or a push. Never said what, since a ship feels a
   * force, not what makes it.
   */
  stalled(this: World, u: Unit, goal: Vec3, pull: Vec3): boolean {
    const d = dist3(u.pos, goal);
    let s = u.stall;
    if (!s || s.order !== u.order) s = u.stall = { order: u.order!, best: d, ticks: 0, felt: 0 };
    if (d < s.best - STALL.headway) {
      s.best = d;
      s.ticks = 0;
      s.felt = 0;
      return false;
    }
    s.felt = Math.max(s.felt, -dot3(pull, scale3(sub3(goal, u.pos), 1 / Math.max(d, 1e-9))) / engines(u));
    return ++s.ticks >= STALL.seconds * TICK_HZ && s.felt >= STALL.against;
  },

  /** A stalled ship's order ends, and it says why (`cant_hold`). */
  stall(this: World, u: Unit, text: string, anomalyId?: string): void {
    const o = u.order;
    const partner = o?.type === 'pair' ? this.unit(o.partnerId) : undefined;
    u.order = null;
    u.stall = undefined;
    if (partner?.order?.type === 'pair' && partner.order.partnerId === u.id) partner.order = null;
    this.log.push({ tick: this.tick, type: 'stall', data: { unit: u.id } });
    this.emit('cant_hold', text, { unitIds: partner ? [u.id, partner.id] : [u.id], ...(anomalyId ? { anomalyId } : {}) });
  },

  /**
   * A ship waiting where it is, dragged harder than its engines can push for `STALL.holdSeconds`,
   * says it can't hold its place, once, until it holds again (beside a heavy push, say, or deep in a
   * well).
   */
  holdCheck(this: World, u: Unit, pull: Vec3): void {
    const most = engines(u);
    if (len3(pull) <= most) {
      u.overpowered = 0;
      // It holds again once the pull has stayed well within its engines a while (not just while
      // it passes through a well).
      u.calm = len3(pull) <= STALL.rearm * most ? (u.calm ?? 0) + 1 : 0;
      if (u.calm >= STALL.calmSeconds * TICK_HZ) u.holdWarned = false;
      return;
    }
    u.calm = 0;
    u.overpowered = (u.overpowered ?? 0) + 1;
    if (u.holdWarned || u.overpowered < STALL.holdSeconds * TICK_HZ) return;
    u.holdWarned = true;
    this.log.push({ tick: this.tick, type: 'stall', data: { unit: u.id, idle: true } });
    this.emit('cant_hold', `${u.name} can't hold its place: something drags it harder than its engines can push.`, { unitIds: [u.id] });
  },

  /**
   * A ship's motion over one tick: `run` is given the step and the pull, in one step, or in
   * 2^RIM.level while its step touches the rim, whose pull is steeper than a tick can follow.
   * `g`: the pull of everything else, held over the tick; the rim's is added where the ship is.
   */
  /** Engines off: it coasts under gravity alone (the Gravimeter's drift, a structure in place). */
  coast(this: World, u: Unit, g: Vec3): void {
    const c = this.laws.c;
    this.fly(u, g, (h, gNow) => {
      u.vel = kickVelocity(u.vel, gNow, h, c);
      u.pos = add3(u.pos, scale3(u.vel, h));
    });
    u.strain = 0;
    u.thrustUsed = 0;
  },

  fly<T>(this: World, u: Unit, g: Vec3, run: (h: number, g: Vec3) => T): T {
    const rim = this.rim();
    const n = 1 << rimLevel(u.pos, u.vel, TICK_DT, rim);
    let out!: T;
    for (let k = 0; k < n; k++) out = run(TICK_DT / n, add3(g, rimAccel(u.pos, rim)));
    return out;
  },

  /** Stations ride along with a moving sighting. */
  follow(this: World, o: AtSighting, an: Towed): void {
    if (o.type === 'pair') {
      const [sa, sb] = pairStations(an.pos, an.def.radius, o.view);
      o.station = o.leader ? sa : sb;
    } else if (o.type === 'stabilize') {
      // It pulls from wherever it hovers, and nothing is measured from there.
      o.station = add3(an.pos, o.offset);
    } else o.station = add3(an.pos, o.offset);
  },

  /**
   * Backing out (step 11e): its circle widens at MINING.clearRate to `clearTo`, then it lets go once it is
   * behind the sighting as it goes (or after a full turn there, or at once beside one that hardly moves),
   * so the sighting coasts away from it.
   */
  clearStep(this: World, u: Unit, an: AnomalyRuntime, o: MineOrder, tick: number): void {
    const r = len3(o.offset), to = o.clearTo ?? r;
    if (r < to) {
      o.offset = scale3(o.offset, Math.min(to, r + MINING.clearRate * TICK_DT * tick) / Math.max(r, 1e-9));
      return;
    }
    o.turned = (o.turned ?? 0) + this.mineSpin(an, o) * TICK_DT * tick;
    if (dist3(u.pos, o.station) > OFF_STATION) return;
    const speed = len3(an.vel);
    const behind = speed < 0.05 || dot3(o.offset, an.vel) <= -0.5 * r * speed;
    if (!behind && o.turned < 2 * Math.PI) return;
    u.order = null;
    this.emit('order_completed', `${u.name} is clear of ${an.designation}, ${Math.round(dist3(u.pos, an.pos))} from it${behind && speed >= 0.05 ? ', behind it as it goes' : ''}: it lets go there.${this.drawsBack(u, an)}`, { unitIds: [u.id], anomalyId: an.def.id });
  },

  /**
   * Where a ship that worked beside a sighting moves off to (build order step 11f): straight out from it, to
   * where its pull takes at most a quarter of the ship's own engines as they are now (where a miner backs out
   * to), so the pull falls all the way. Step 11h measured it: moving off square to the sighting's path, the
   * straight line could cut close past a heavy flow, and a full Tender was dragged in 9 of 36 cases; straight
   * out, in none. Null when it is that far out already.
   */
  clearOf(this: World, u: Unit, an: AnomalyRuntime): Vec3 | null {
    const r = clearRange(an.def.radius, an.mass, UNIT_STATS[u.kind].radius, ownEngines(u), this.laws.G);
    const out = sub3(u.pos, an.pos);
    if (len3(out) >= r) return null;
    return add3(an.pos, scale3(norm3(out, [1, 0, 0]), r));
  },

  updateUnit(this: World, u: Unit, bodies: readonly Body[]): void {
    const dt = TICK_DT;
    // Docked (build order step 10b): it rides inside its Mothership and does nothing. Its Mothership
    // gone (the lab), it is out where it was.
    if (u.dockedIn) {
      const m = this.unit(u.dockedIn);
      if (m) {
        u.pos = [...m.pos] as Vec3;
        u.vel = [...m.vel] as Vec3;
        u.strain = 0;
        u.thrustUsed = 0;
        return;
      }
      delete u.dockedIn;
    }
    const o = u.order;
    // The pull here, from every sighting and every other ship (and a spinning one's drag, in the preview).
    const radius = UNIT_STATS[u.kind].radius;
    const c = this.laws.c;
    // Every pull but the rim's, which fly() adds step by step (it is steeper than a tick can follow).
    const g = accelAt(u.pos, bodies, this.laws, { exclude: u.id, radius, vel: u.vel });
    /** The pull where it is going: it brakes for the strongest pull on the way in (of the masses it knows of; the rim isn't one). */
    const there = (p: Vec3) => accelAt(p, bodies, this.laws, { exclude: u.id, radius });
    /** Everything pulling on it where it is now, the rim included. */
    const pullHere = () => add3(g, rimAccel(u.pos, this.rim()));
    // The ship's own clock: its work takes longer deep in a well, or moving fast.
    const tick = this.properRate(u.pos, u.vel, bodies, u.id, radius);
    u.clock = tick;
    // The Anchor's charge refills whenever it isn't holding something; with an economy (build order
    // step 11a), only docked, from the store (economyTick).
    if (u.kind === 'anchor' && !this.player.economy && !(o?.type === 'stabilize' && o.phase === 'holding')) u.charge = Math.min(1, (u.charge ?? 0) + dt / KINDS.anchor.charge!.seconds);
    // The Mothership's whenever it isn't holding a ride's gap (build order step 10b); with an economy, from its spin.
    if (u.kind === 'mothership' && !this.player.economy && !(o?.type === 'ride' && (o.phase === 'riding' || o.phase === 'flipping' || o.phase === 'slowing'))) u.charge = Math.min(1, (u.charge ?? 0) + dt / KINDS.mothership.charge!.seconds);
    // Launching (step 11's playtest): out of its Mothership, it flies straight out until clear of its
    // pull, measured from the Mothership as it moves; its order, if any, waits.
    if (u.launch) {
      const home = this.unit(u.launch);
      const away = home && !home.dockedIn ? this.launchTo(u, home) : null;
      if (!home || !away) delete u.launch;
      else {
        const thereAway = there(away);
        this.fly(u, g, (h, gNow) => steer(u, away, h, home.vel, gNow, thereAway, c));
        return;
      }
    }
    if (!o) {
      // A structure in place (build order step 11c, Part 1): engines off for good, it drifts under gravity.
      if (u.placed) {
        this.coast(u, g);
        return;
      }
      // Nothing to do: it holds where it is, as far as its engines can.
      this.fly(u, g, (h, gNow) => brake(u, h, gNow, c));
      this.holdCheck(u, pullHere());
      return;
    }
    u.overpowered = 0;
    if (o.type === 'move') {
      const thereTarget = there(o.target);
      if (this.fly(u, g, (h, gNow) => steer(u, o.target, h, [0, 0, 0], gNow, thereTarget, c))) {
        u.order = null;
        // A structure flown one way (build order step 11c, Part 1): there, it is in place for good.
        if (KINDS[u.kind].category === 'structure') {
          u.placed = true;
          this.emit('order_completed', `${u.name} is in place: its engines are off for good, and it drifts under gravity unless something holds it.`, { unitIds: [u.id] });
        } else this.emit('order_completed', `${u.name} arrived.`, { unitIds: [u.id] });
      } else if (this.stalled(u, o.target, pullHere())) this.stall(u, `${u.name} can't go further: something drags it back harder than its engines can push.`);
      return;
    }
    if (o.type === 'dock') {
      // Alongside its Mothership, at its pace; within reach and slow enough against it, it docks.
      const m = this.unit(o.mothershipId);
      if (!m || m.dockedIn) {
        u.order = null;
        return;
      }
      const reach = UNIT_STATS[m.kind].radius + UNIT_STATS[u.kind].radius;
      o.station = add3(m.pos, scale3(norm3(sub3(u.pos, m.pos), [1, 0, 0]), reach + DOCK.reach / 2));
      const thereStation = there(o.station);
      this.fly(u, g, (h, gNow) => steer(u, o.station, h, m.vel, gNow, thereStation, c));
      if (dist3(u.pos, m.pos) <= reach + DOCK.reach && len3(sub3(u.vel, m.vel)) < DOCK.speed) {
        u.order = null;
        u.dockedIn = m.id;
        u.pos = [...m.pos] as Vec3;
        u.vel = [...m.vel] as Vec3;
        this.emit('order_completed', `${u.name} docked in ${m.name}.`, { unitIds: [u.id, m.id] });
      } else if (this.stalled(u, o.station, pullHere())) this.stall(u, `${u.name} can't reach ${m.name}: something drags it back harder than its engines can push.`);
      return;
    }
    if (o.type === 'follow') {
      const lead = this.unit(o.targetId);
      if (!lead || lead.dockedIn) {
        // The ship it followed is gone, or docked (build order step 10b): it holds where it is.
        if (lead) this.emit('order_cancelled', `${u.name} stops following: ${lead.name} docked.`, { unitIds: [u.id] });
        u.order = null;
        return;
      }
      // Its station rides with the ship it follows, at that ship's pace.
      o.station = add3(lead.pos, o.offset);
      const thereStation = there(o.station);
      this.fly(u, g, (h, gNow) => steer(u, o.station, h, lead.vel, gNow, thereStation, c));
      if (this.stalled(u, o.station, pullHere())) this.stall(u, `${u.name} can't keep up with ${lead.name}: something drags it back harder than its engines can push.`);
      return;
    }
    if (o.type === 'transfer') {
      // Alongside the other ship, at its pace; there, energy moves (build order step 11b).
      const to = this.unit(o.targetId);
      if (!to || to.dockedIn) {
        u.order = null;
        if (to) this.emit('order_cancelled', `${u.name} stops: ${to.name} docked.`, { unitIds: [u.id] });
        return;
      }
      const reach = UNIT_STATS[to.kind].radius + UNIT_STATS[u.kind].radius;
      // Beside a ship at work at a sighting (a miner, say), on its far side from it, where the pull is
      // weakest (build order step 11f): a loaded Tender's engines move its load too.
      const site = to.order && 'anomalyId' in to.order ? this.anomaly(to.order.anomalyId) : undefined;
      const side = site && !site.faded ? sub3(to.pos, site.pos) : sub3(u.pos, to.pos);
      o.station = add3(to.pos, scale3(norm3(side, [1, 0, 0]), reach + 4));
      const thereStation = there(o.station);
      this.fly(u, g, (h, gNow) => steer(u, o.station, h, to.vel, gNow, thereStation, c));
      if (dist3(u.pos, to.pos) <= reach + 8 && len3(sub3(u.vel, to.vel)) < DOCK.speed) {
        o.phase = 'transferring';
        // Done once next to nothing moves: a miner still at work keeps a trickle coming.
        if (this.exchange(u, to, o.moved, ENERGY.transferRate * dt * tick, o.load) < 0.5) {
          // Beside a sighting it moves off clear of its pull first (step 11f), as a miner backs out: held
          // still there, loaded, the sighting drifted onto it.
          const away = site && !site.faded ? this.clearOf(u, site) : null;
          u.order = away ? { type: 'move', target: away } : null;
          const done = transferDone(u, to, o.moved, o.load);
          const drawn = away && this.draws(u, site!, away) ? ` Held still there, its own weight draws ${site!.designation} to it, slowly: move it on before long.` : '';
          this.emit('order_completed', away ? `${done} It moves off straight out from ${site!.designation}, clear of its pull.${drawn}` : done, { unitIds: [u.id, to.id] });
        }
      } else if (this.stalled(u, o.station, pullHere())) this.stall(u, `${u.name} can't reach ${to.name}: something drags it back harder than its engines can push.`);
      return;
    }
    if (o.type === 'sense') return this.senseStep(u, o, g, tick, there(o.station), pullHere);
    if (o.type === 'ride') return this.rideStep(u, o, g, there, pullHere);
    if (o.type === 'soundRim') return this.rimStep(u, o, g, there(o.station), pullHere);
    if (o.type === 'stabilize' && o.structure) return this.structureHoldStep(u, o, g, there, pullHere, bodies);
    const an = this.anomaly(o.anomalyId)!;
    this.follow(o, an);
    // The station moves with the sighting; the ship matches its pace (a miner on station circling it too).
    const stationVel = o.type === 'mine' && o.phase !== 'travel' ? this.mineStationVel(an, o) : an.vel;
    const need = Math.round((o.type === 'scan' ? o.seconds : UNIT_STATS[u.kind].duration) * TICK_HZ);
    // Weighing: engines off, it falls and orbits free.
    if (o.type === 'weigh' && (o.phase === 'falling' || o.phase === 'orbiting')) {
      this.weighStep(u, an, o, g, bodies);
      return;
    }
    if (o.phase === 'travel') {
      // Settled there, or reached it where the pull beats its engines (it can't settle): the work
      // begins either way, and a ship that can't hold is pushed off its station while it works.
      const thereStation = there(o.station);
      const settled = this.fly(u, g, (h, gNow) => steer(u, o.station, h, stationVel, gNow, thereStation, c));
      if (!settled && dist3(u.pos, o.station) >= OFF_STATION && this.stalled(u, o.station, pullHere())) {
        const partner = o.type === 'pair' ? this.unit(o.partnerId) : undefined;
        const who = partner ? `${u.name} + ${partner.name}` : u.name;
        return this.stall(u, `${who}: stopped work beside ${an.designation}: can't reach its station, something drags it back harder than its engines can push.`, an.def.id);
      }
      if (settled || (dist3(u.pos, o.station) < OFF_STATION && len3(pullHere()) > engines(u))) {
        o.pushedTicks = 0;
        if (o.type === 'pair') o.phase = 'positioning';
        else if (o.type === 'stabilize') o.phase = o.time || o.place ? 'holding' : 'following';
        else if (o.type === 'mine') {
          o.phase = 'tuning';
          o.ticks = 0;
        } else if (o.type === 'weigh') {
          // Matched to the sighting's motion, it cuts its engines.
          u.vel = [...an.vel] as Vec3;
          o.phase = 'falling';
          o.ticks = 0;
          o.w = { r0: dist3(u.pos, an.pos), swept: 0, rMin: Infinity, rMax: 0, orbitTicks: 0, samples: [], worst: 0 };
        } else {
          o.phase = 'measuring';
          o.ticks = 0;
          if (o.type === 'probe') {
            o.partsBefore = an.model.parts();
            o.series = [];
            o.energies = [];
          }
        }
      }
      return;
    }
    // Holding place, the Anchor first picks where to hover: there its own mass pulls the sighting the right way.
    if (o.type === 'stabilize' && o.phase === 'holding' && o.place) {
      this.tractor(u, an, o, bodies);
      this.follow(o, an);
      if (o.tow && this.towDone(u, an, o)) return;
    }
    // On station: keep it, as the sighting moves. Pulled harder than its engines can give, it slides off.
    this.fly(u, g, (h, gNow) => steer(u, o.station, h, stationVel, gNow, gNow, c));
    if (dist3(u.pos, o.station) > OFF_STATION) o.pushedTicks = (o.pushedTicks ?? 0) + 1;
    if (o.type === 'mine') return this.mineStep(u, an, o, tick);
    if (o.type === 'stabilize') {
      if (o.phase === 'following') return;
      // Holding its clock costs a steady drain; holding its place costs the thrust spent hovering.
      // A bigger charge (build order step 11h) lasts longer: the holds spend the standard charge's amounts.
      const drain = ((o.time ? dt / ANCHOR.drainSeconds : 0) + (o.place ? ((u.strain ?? 0) * dt) / ANCHOR.placeSeconds : 0)) * this.chargeScale(u);
      u.charge = Math.max(0, (u.charge ?? 0) - drain);
      if (u.charge === 0) {
        u.order = null;
        this.emit('order_cancelled', `${u.name}: charge spent; released ${an.designation}.`, { unitIds: [u.id], anomalyId: an.def.id });
      }
      return;
    }
    if (o.type === 'pair') {
      if (!o.leader) return; // the leader drives the pair
      const partner = this.unit(o.partnerId);
      const po = partner?.order;
      if (!partner || po?.type !== 'pair' || po.partnerId !== u.id) {
        u.order = null;
        this.emit('order_cancelled', `${u.name}: view released (no partner).`, { unitIds: [u.id] });
        return;
      }
      if (o.phase === 'positioning') {
        if (po.phase === 'travel') return;
        o.phase = po.phase = 'calibrating';
        o.ticks = po.ticks = 0;
        o.pushedTicks = po.pushedTicks = 0;
        o.watchFrom = po.watchFrom = this.tick;
      }
      if (o.phase === 'calibrating') {
        o.ticks += tick;
        po.ticks = o.ticks;
        if (o.ticks >= Math.round(CALIBRATE_SECONDS * TICK_HZ)) {
          o.phase = po.phase = 'live';
          o.ticks = po.ticks = 0; // it starts looking
        }
      }
      if (o.phase === 'live') this.surveyStep(u, partner, an, o, po, tick);
      return;
    }
    o.ticks += tick;
    if (o.type === 'probe') {
      const p = an.model.observable();
      o.series.push(round((p[0] - an.model.center[0]) / an.model.scale, 4));
      (o.energies ??= []).push(an.model.energy());
    }
    if (o.ticks >= need) {
      if (o.type === 'scan') this.finishScan(u, an, o);
      else if (o.type === 'probe') this.finishProbe(u, an, o);
    }
  },

  validateMove(this: World, cmd: Extract<Command, { type: 'move' }>): string | null {
    if (!Array.isArray(cmd.unitIds) || cmd.unitIds.length === 0) return 'no units';
    if (new Set(cmd.unitIds).size !== cmd.unitIds.length) return 'each ship can be named only once';
    if (!Array.isArray(cmd.target) || cmd.target.length !== 3 || !cmd.target.every((x) => Number.isFinite(x))) return 'target must be three finite numbers';
    if (cmd.formation !== undefined && !isFormation(cmd.formation)) return `unknown formation (known: ${Object.keys(FORMATIONS).join(', ')})`;
    for (const id of cmd.unitIds) if (this.needUnit(cmd, id, 'move')) return this.needUnit(cmd, id, 'move');
    // A structure flies once (step 12): it is placed where its flight ends, so a move queued after it could
    // never run. A docked one's queued move is its flight, and waits for it.
    if (this.queuing) {
      for (const id of cmd.unitIds) {
        const u = this.unit(id)!;
        if (KINDS[u.kind].category === 'structure' && (u.order || u.queue?.some((c) => c.type === 'move')))
          return `${u.name} is a structure: it flies once and stays where that flight ends, so a move can't be queued after it (a new move, not queued, changes where it goes)`;
      }
    }
    return null;
  },

  validateStop(this: World, cmd: Extract<Command, { type: 'stop' }>): string | null {
    if (!Array.isArray(cmd.unitIds) || cmd.unitIds.length === 0) return 'no units';
    for (const id of cmd.unitIds) if (this.needUnit(cmd, id, 'stop')) return this.needUnit(cmd, id, 'stop');
    return null;
  },

  validateFollow(this: World, cmd: Extract<Command, { type: 'follow' }>): string | null {
    if (!Array.isArray(cmd.unitIds) || cmd.unitIds.length === 0) return 'no units';
    if (new Set(cmd.unitIds).size !== cmd.unitIds.length) return 'each ship can be named only once';
    if (cmd.formation !== undefined && !isFormation(cmd.formation)) return `unknown formation (known: ${Object.keys(FORMATIONS).join(', ')})`;
    for (const id of cmd.unitIds) if (this.needUnit(cmd, id, 'follow')) return this.needUnit(cmd, id, 'follow');
    const err = this.needUnit(cmd, cmd.targetId);
    if (err) return err;
    if (cmd.unitIds.includes(cmd.targetId)) return 'a ship cannot follow itself';
    const loop = this.leaders(cmd.targetId).find((u) => cmd.unitIds.includes(u.id));
    return loop ? `${this.unit(cmd.targetId)!.name} follows ${loop.name}: a ship can't follow its own follower` : null;
  },

  warnMove(this: World, cmd: Extract<Command, { type: 'move' }>): string | null {
    // A move ends a ride (step 11's playtest, measured: its partner flew on at the pair's speed,
    // falling toward the Mothership as it passed, as near as 8, and was lost as a partner).
    const said: string[] = [];
    for (const id of cmd.unitIds) {
      const m = this.unit(id), o = m?.order;
      if (!m || o?.type !== 'ride' || !RIDING.has(o.phase)) continue;
      const an = this.anomaly(o.anomalyId);
      if (!an) continue;
      said.push(`${m.name} is riding ${an.designation}: a move ends the ride, and ${an.designation} flies on at about ${Math.round(len3(an.vel))} u/s, falling toward ${m.name} as it passes, perhaps close. ${o.phase === 'riding' ? 'Stop the ride instead to bring the pair to rest.' : 'The pair is already slowing: let the ride finish to bring it to rest.'}`);
    }
    return said.length ? said.join(' ') : null;
  },

  applyMove(this: World, cmd: Extract<Command, { type: 'move' }>): void {
    const units = cmd.unitIds.map((id) => this.unit(id)!);
    // The formation places each ship, clear of where every other ship will come to rest.
    // The HUD's move preview runs the same function on the same view of the fleet.
    const slots = formationSlots(cmd.formation ?? DEFAULT_FORMATION, {
      ships: units.map((u) => ({ id: u.id, pos: u.pos, radius: UNIT_STATS[u.kind].radius })),
      target: cmd.target,
      others: this.units.filter((u) => !cmd.unitIds.includes(u.id) && !u.dockedIn).map((u) => ({ pos: restPoint(u), radius: UNIT_STATS[u.kind].radius })),
    });
    units.forEach((u, i) => {
      this.cancel(u);
      u.order = { type: 'move', target: slots[i] };
    });
    this.emit('order_issued', `${names(units)}: move.`, { unitIds: cmd.unitIds });
    return;
  },

  applyFollow(this: World, cmd: Extract<Command, { type: 'follow' }>): void {
    const lead = this.unit(cmd.targetId)!;
    const units = cmd.unitIds.map((id) => this.unit(id)!);
    // Each takes a place beside it as a move would (clear of its hull and of where the other
    // ships rest), then keeps that place relative to it.
    const slots = formationSlots(cmd.formation ?? DEFAULT_FORMATION, {
      ships: units.map((u) => ({ id: u.id, pos: u.pos, radius: UNIT_STATS[u.kind].radius })),
      target: lead.pos,
      others: this.units
        .filter((u) => !cmd.unitIds.includes(u.id) && !u.dockedIn)
        .map((u) => ({ pos: u === lead ? lead.pos : restPoint(u), radius: UNIT_STATS[u.kind].radius })),
    });
    units.forEach((u, i) => {
      this.cancel(u);
      u.order = { type: 'follow', targetId: lead.id, station: slots[i], offset: sub3(slots[i], lead.pos) };
    });
    this.emit('order_issued', `${names(units)}: follow ${lead.name}.`, { unitIds: [...cmd.unitIds, lead.id] });
    return;
  },

  applyStop(this: World, cmd: Extract<Command, { type: 'stop' }>): void {
    const units = cmd.unitIds.map((id) => this.unit(id)!);
    // A miner at work stops drawing; beside a heavy sighting it backs out first (step 11e).
    const mining = units.filter((u) => u.order?.type === 'mine' && (u.order.phase === 'tuning' || u.order.phase === 'working'));
    const held = units.filter((u) => !mining.includes(u));
    for (const u of held) this.cancel(u);
    if (held.length) this.emit('order_issued', `${names(held)}: hold position.`, { unitIds: held.map((u) => u.id) });
    for (const u of mining) {
      const o = u.order as MineOrder;
      this.stopMining(u, this.anomaly(o.anomalyId)!, o, 'told to stop');
    }
    return;
  },
};

export type MovesPart = typeof moves;
