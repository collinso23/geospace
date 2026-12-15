// World's part: the Miner at work (moved whole from world.ts, step 12, Part 1). Its methods are World's
// own, installed on its prototype by world.ts: `this` is the world.

import type { Vec3, Command } from '../../shared/protocol';
import { MINING, clearRange, drawPower, motionRate, formOf, workingRange } from '../mining';
import { TICK_DT, TICK_HZ } from '../../shared/version';
import { internalEnergy } from '../physics';
import { add3, cross3, dist3, len3, scale3, norm3, sub3 } from '../math/vec';
import { UNIT_STATS, ownEngines, type Unit } from '../units';
import { fmtEnergy, noStores, storeTotal } from '../economy';
import { type MineOrder, type AnomalyRuntime, rotateAbout, circleAxis } from '../world/shared';
import type { World } from '../world';
import { KIND_NAME, fullEngines } from '../kinds';
import { aOrAn } from '../../shared/words';

export const mining = {
  /**
   * The miner at work (build order step 11b): tuning to the sighting's motion, then drawing it each
   * tick into its store, in the sighting's form, until its store is full, its draw is too slow to be
   * worth it, or there is nothing to draw (a weight below zero). What it draws waits on the sighting
   * as `drainPending` until drainSightings takes it out of its motion.
   */
  mineStep(this: World, u: Unit, an: AnomalyRuntime, o: MineOrder, tick: number): void {
    // It circles as it works: its pull turns, so the sighting only wobbles about where it was.
    o.offset = rotateAbout(o.offset, o.axis, this.mineSpin(an, o) * TICK_DT);
    if (o.phase === 'clearing') return this.clearStep(u, an, o, tick);
    o.spun = (o.spun ?? 0) + TICK_DT * tick;
    if (o.phase === 'tuning') {
      o.ticks += tick;
      if (o.ticks >= Math.round(MINING.tuneSeconds * TICK_HZ)) {
        o.phase = 'working';
        this.emit('mining', `${u.name} is tuned to ${an.designation}'s motion: drawing its ${o.form}.`, { unitIds: [u.id], anomalyId: an.def.id });
      }
      return;
    }
    const stop = (why: string) => this.stopMining(u, an, o, why);
    if (!(an.mass > 0)) return stop('it weighs below zero, so its motion gives nothing to draw');
    const s = (u.stores ??= noStores());
    const room = this.carryOf(u) - storeTotal(s);
    if (room <= 0) return stop('its store is full');
    const E = internalEnergy({ mass: an.mass, size: an.def.size ?? an.def.radius, energy: an.meanEnergy, pace: an.pace, rest: an.restMass });
    const left = Math.max(0, E - (an.drainPending ?? 0));
    const omega = E > 0 ? motionRate(an.meanEnergy, an.pace) * Math.sqrt(left / E) : 0;
    const drawn = Math.min(left, drawPower({ G: this.laws.G, R: an.def.radius, omega, r: dist3(u.pos, an.pos), E: left }) * TICK_DT * tick);
    const into = Math.min(drawn * MINING.share[o.form], room);
    s[o.form] += into;
    o.gathered += into;
    o.rate = into / TICK_DT;
    an.drainPending = (an.drainPending ?? 0) + drawn;
    if (into < MINING.least * TICK_DT) stop(`its motion has slowed too far to be worth drawing on (${o.rate.toFixed(2)} a second)`);
  },

  /**
   * How fast a miner circles the sighting it mines, radians a second: at the speed of a circular
   * orbit at its range (gravity then holds it on its circle, and its engines barely work), never
   * faster than most of its top speed.
   */
  mineSpin(this: World, an: AnomalyRuntime, o: MineOrder): number {
    const r = Math.max(1, len3(o.offset));
    const v = Math.min(Math.sqrt((this.laws.G * Math.abs(an.mass)) / r), 0.8 * UNIT_STATS.miner.maxSpeed);
    // It speeds up by at most MINING.spinUp u/s² (step 11e): beside a heavy sighting most of its thrust
    // holds it in place, and a circle at full speed at once dragged it in.
    return Math.min(v, MINING.spinUp * (o.spun ?? 0)) / r;
  },

  /** How a miner's station moves: with the sighting, round its circle, and outward while it backs out (step 11e). */
  mineStationVel(this: World, an: AnomalyRuntime, o: MineOrder): Vec3 {
    const v = add3(an.vel, scale3(cross3(o.axis, o.offset), this.mineSpin(an, o)));
    const r = len3(o.offset);
    return o.phase === 'clearing' && r < (o.clearTo ?? r) ? add3(v, scale3(o.offset, MINING.clearRate / Math.max(r, 1e-9))) : v;
  },

  /**
   * A miner stops drawing (build order step 11b): its store full, its draw too slow, nothing to draw, or
   * told to stop. Beside a sighting whose pull set its working range it backs out first (step 11e): let
   * go where it worked, it fell in.
   */
  stopMining(this: World, u: Unit, an: AnomalyRuntime, o: MineOrder, why: string): void {
    const gathered = `It gathered ${fmtEnergy(o.gathered)} ${o.form}.`;
    const clearTo = clearRange(an.def.radius, an.mass, UNIT_STATS[u.kind].radius, ownEngines(u), this.laws.G);
    if (clearTo <= len3(o.offset) + 1) {
      u.order = null;
      this.emit('order_completed', `${u.name} stops mining ${an.designation}: ${why}. ${gathered}${this.drawsBack(u, an)}`, { unitIds: [u.id], anomalyId: an.def.id });
      return;
    }
    o.phase = 'clearing';
    o.clearTo = clearTo;
    o.turned = 0;
    o.rate = 0;
    this.emit('mining', `${u.name} stops mining ${an.designation}: ${why}. ${gathered} It backs out clear of its pull before it lets go.`, { unitIds: [u.id], anomalyId: an.def.id });
  },

  validateMine(this: World, cmd: Extract<Command, { type: 'mine' }>): string | null {
    // A confirmed sighting only (step 11's point E): the miner must be tuned to its motion (build order step 11b).
    const err = this.needUnit(cmd, cmd.unitId, cmd.type) ?? this.needLive(cmd.anomalyId);
    if (err) return err;
    const an = this.anomaly(cmd.anomalyId)!;
    if (!this.player.economy) return 'there is nowhere to keep what it draws: this world has no economy';
    if (an.discovery?.tier !== 'confirmed') return `confirm ${an.designation} first: ${aOrAn(KIND_NAME.miner)} has to be tuned to its motion, and only a confirmed sighting's motion is known`;
    if ((an.evidence.mass?.value ?? 0) < 0) return `${an.designation} weighs below zero (by your weighing): its motion gives nothing to draw`;
    if (!formOf(an.def.generator)) return `${an.designation}'s motion can't be drawn on`;
    return null;
  },

  warnMine(this: World, cmd: Extract<Command, { type: 'mine' }>): string | null {
    const u = this.unit(cmd.unitId)!;
    return u.stores && storeTotal(u.stores) >= this.carryOf(u) ? `${u.name}'s store is full: once tuned it stops at once, unless it is emptied first (dock it, or send ${aOrAn(KIND_NAME.tender)}).` : null;
  },

  applyMine(this: World, cmd: Extract<Command, { type: 'mine' }>): void {
    const u = this.unit(cmd.unitId)!, an = this.anomaly(cmd.anomalyId)!;
    this.cancel(u);
    u.stores ??= noStores();
    // As close as its engines hold against the pull, with a quarter to spare: it feels the pull, as
    // any ship does. Its own engines, not a beam's boost, which can end, and as a full store leaves
    // them (step 11f: energy weighs), so the place holds as it fills.
    const dir = norm3(sub3(u.pos, an.pos), [1, 0, 0]);
    const offset = scale3(dir, workingRange(an.def.radius, an.mass, UNIT_STATS[u.kind].radius, fullEngines(u.kind, this.laws.c, this.carryOf(u), this.chargeOf(u)?.full), this.laws.G));
    const form = formOf(an.def.generator)!;
    u.order = { type: 'mine', anomalyId: an.def.id, station: add3(an.pos, offset), offset, axis: circleAxis(dir, an.vel), phase: 'travel', ticks: 0, form, gathered: 0 };
    this.emit('order_issued', `${u.name}: to mine ${an.designation} for its ${form}.`, { unitIds: [u.id], anomalyId: an.def.id });
    return;
  },
};

export type MiningPart = typeof mining;
