// World's part: the Mothership's yard: building, ballast, the hold and the fleet limit (moved whole from
// world.ts, step 12, Part 1). Its methods are World's own, installed on its prototype by world.ts:
// `this` is the world.

import type { Vec3, Stores, Command } from '../../shared/protocol';
import { UNIT_STATS, type Unit } from '../units';
import { KIND_NAME, KINDS, KIND_LIST, buildCost, isUnitKind } from '../kinds';
import { ENERGY, fmtEnergy, noStores, fmtDuration } from '../economy';
import { YARD, buildSeconds } from '../yard';
import { UPGRADES, levelOf } from '../research';
import { aOrAn } from '../../shared/words';
import { yardWords, fmtWeight } from '../world/shared';
import type { World } from '../world';

export const yard = {
  /** Every ship and structure of the player's, in every galaxy (the universe's), or else this world's. */
  fleetUnits(this: World): readonly Unit[] {
    return this.player.fleet?.() ?? this.units;
  },

  /** The fleet against its limit: every ship and structure, and each ship a yard is building. */
  fleetCount(this: World): number {
    const all = this.fleetUnits();
    return all.length + all.filter((u) => u.yard?.job === 'ship').length;
  },

  /**
   * What a home's hull and hold will weigh once all that is under way is done: its hull, the ships
   * docked in it and on their way to dock, its ballast as its yard will leave it, and a ship it is
   * building. Its store doesn't count: the maximum is the hold's.
   */
  holdWeight(this: World, m: Unit): number {
    let w = UNIT_STATS[m.kind].mass;
    for (const d of this.units) if (this.boundFor(d, m)) w += UNIT_STATS[d.kind].mass;
    const y = m.yard;
    if (y && y.job !== 'ship') w += y.to;
    else w += m.ballast ?? 0;
    if (y?.job === 'ship') w += UNIT_STATS[y.kind].mass;
    // Ballast ordered this moment, not yet begun.
    for (const c of this.pending) if (c.type === 'ballast' && c.unitId === m.id && c.amount > 0) w += c.amount;
    return w;
  },

  /** A ship docked in this home, on its way to dock, or ordered to dock this moment (not yet applied). */
  boundFor(this: World, d: Unit, m: Unit): boolean {
    if (d.dockedIn === m.id || (d.order?.type === 'dock' && d.order.mothershipId === m.id)) return true;
    return this.pending.some((c) => c.type === 'dock' && c.mothershipId === m.id && c.unitIds.includes(d.id));
  },

  /** Why a home's yard can't take a job now: no economy or light speed, busy, or riding. */
  yardProblem(this: World, m: Unit): string | null {
    if (!this.player.economy || !m.stores) return 'there is nothing to build with: this world has no economy';
    if (!(Number.isFinite(this.laws.c) && this.laws.c > 0)) return 'the yard turns heat into weight by E = mc², and this world has no light speed';
    // Queued (step 12), a job waits for the yard to be free and for a ride's end.
    if (this.queuing) return null;
    if (m.yard) return `${m.name}'s yard is busy ${yardWords(m.yard)}: cancel it first`;
    // A job ordered this moment is applied with the next tick: it counts already.
    if (this.pending.some((c) => (c.type === 'build' || c.type === 'ballast') && c.unitId === m.id)) return `${m.name}'s yard already has a job ordered: one at a time`;
    if (m.order?.type === 'ride') return `${m.name} is riding: its yard works before a ride or after it`;
    return null;
  },

  /** The next number for a ship the yard builds with this tag, among the player's ships in every galaxy and those being built. */
  nextNumber(this: World, tag: string): number {
    const re = new RegExp(`^${tag}-(\\d+)$`);
    let most = 0;
    for (const u of this.fleetUnits()) {
      for (const id of [u.id, u.yard?.job === 'ship' ? u.yard.id : '']) {
        const hit = re.exec(id);
        if (hit) most = Math.max(most, Number(hit[1]));
      }
    }
    return most + 1;
  },

  /**
   * A tick of a home's yard: heat into a ship or into ballast at the yard's pace (a ship over at least
   * YARD.least seconds), waiting while the store runs short; or ballast back into heat, what the store
   * has no room for radiated away. A ship done is returned, docked in its home, to join the world.
   */
  yardStep(this: World, m: Unit, s: Stores, dt: number): Unit | null {
    const y = m.yard!, c = this.laws.c, c2 = c * c;
    if (y.job === 'clear') {
      const step = Math.min(YARD.rate * dt, y.need - y.done);
      const back = Math.min(step, Math.max(0, ENERGY.capacity.heat - s.heat));
      s.heat += back;
      y.lost += step - back;
      y.done += step;
      m.ballast = (m.ballast ?? 0) - step / c2;
      if (y.done >= y.need - 1e-6) this.yardDone(m);
      return null;
    }
    const rate = y.job === 'ship' ? y.need / buildSeconds(y.kind, c) : YARD.rate;
    const want = Math.min(rate * dt, y.need - y.done);
    const take = Math.min(want, s.heat);
    if (take < want - 1e-9) {
      if (!y.waiting) this.emit('yard', `${m.name}'s yard waits for heat: ${yardWords(y)} needs ${fmtEnergy(y.need - y.done)} more.`, { unitIds: [m.id] });
      y.waiting = true;
    } else delete y.waiting;
    s.heat -= take;
    y.done += take;
    if (y.job === 'ballast') m.ballast = (m.ballast ?? 0) + take / c2;
    if (y.done < y.need - 1e-6) return null;
    if (y.job === 'ballast') {
      this.yardDone(m);
      return null;
    }
    // The ship: the heat that went in is its weight now, so its home weighs what it did.
    delete m.yard;
    const ship = this.makeUnit({ id: y.id, kind: y.kind, name: y.name, pos: [...m.pos] as Vec3, vel: [...m.vel] as Vec3 });
    ship.dockedIn = m.id;
    // Its charge comes from the store, as far as the store holds it (step 11f: a charge weighs, so it can't come from nothing).
    const ch = this.chargeOf(ship);
    if (ch) {
      const paid = Math.min(ch.full, s[ch.form]);
      s[ch.form] -= paid;
      ship.charge = paid / ch.full;
    }
    this.emit('yard', `${m.name} built ${y.name}: it is docked in ${m.name}.`, { unitIds: [m.id, y.id] });
    return ship;
  },

  /** Ballast built or cleared to the end: its weight set exactly to what was asked, and said. */
  yardDone(this: World, m: Unit): void {
    const y = m.yard;
    if (!y || y.job === 'ship') return;
    delete m.yard;
    if (y.to > 1e-9) m.ballast = y.to;
    else delete m.ballast;
    const heat = y.done - y.lost;
    this.emit(
      'yard',
      y.job === 'ballast'
        ? `${m.name} built its ballast: it carries ${fmtWeight(y.to)} now.`
        : `${m.name} cleared its ballast: it carries ${fmtWeight(Math.max(0, y.to))} now, and ${fmtEnergy(heat)} heat came back to its store${y.lost >= 0.5 ? `; ${fmtEnergy(y.lost)} radiated away (the store was full)` : ''}.`,
      { unitIds: [m.id] },
    );
  },

  /** The yard stopped: a ship half built gives its heat back, as far as the store has room; ballast stays as it is. */
  yardCancel(this: World, m: Unit): void {
    const y = m.yard;
    if (!y) return;
    delete m.yard;
    if (y.job === 'ship') {
      const s = (m.stores ??= noStores());
      const back = Math.min(y.done, Math.max(0, ENERGY.capacity.heat - s.heat));
      s.heat += back;
      const lost = y.done - back;
      this.emit('yard', `${m.name} stops building ${y.name}: ${fmtEnergy(back)} heat back in its store${lost >= 0.5 ? `, ${fmtEnergy(lost)} radiated away (the store was full)` : ''}.`, { unitIds: [m.id] });
      return;
    }
    if ((m.ballast ?? 0) <= 1e-9) delete m.ballast;
    this.emit('yard', `${m.name}'s yard stops: it carries ${fmtWeight(m.ballast ?? 0)} of ballast now.`, { unitIds: [m.id] });
  },

  /** How the fleet limit is raised (step 11's playtest): by research, until it is at its most. */
  fleetRaise(this: World): string {
    return levelOf(this.player, 'fleet') < UPGRADES.fleet.levels.length ? `research the ${UPGRADES.fleet.label} at ${aOrAn(KIND_NAME.research_station)} to raise it` : 'research has raised it as far as it goes';
  },

  validateBuild(this: World, cmd: Extract<Command, { type: 'build' }>): string | null {
    // The yard (build order step 11c, Part 2): one of a kind it builds, at the fleet's limit or under.
    const err = this.needUnit(cmd, cmd.unitId, cmd.type);
    if (err) return err;
    const m = this.unit(cmd.unitId)!;
    const busy = this.yardProblem(m);
    if (busy) return busy;
    if (!isUnitKind(cmd.kind)) return `unknown kind (the yard builds ${KIND_LIST.filter((k) => KINDS[k].buildable).join(', ')})`;
    const k = KINDS[cmd.kind];
    if (!k.buildable) return `${m.name} can't build a${/^[aeiou]/i.test(k.name) ? 'n' : ''} ${k.name}: the yard builds ships and structures, not homes`;
    // Queued (step 12), the fleet's limit is checked when the build starts: research may raise it meanwhile.
    if (!this.queuing && this.fleetCount() >= this.player.fleetLimit) return `the fleet is at its limit: ${this.player.fleetLimit} ships and structures, counting any being built; ${this.fleetRaise()}`;
    return null;
  },

  validateBallast(this: World, cmd: Extract<Command, { type: 'ballast' }>): string | null {
    // Ballast (build order step 11c, Part 2): built up to the hold's maximum, or cleared back to heat.
    const err = this.needUnit(cmd, cmd.unitId, cmd.type);
    if (err) return err;
    const m = this.unit(cmd.unitId)!;
    const busy = this.yardProblem(m);
    if (busy) return busy;
    if (!(typeof cmd.amount === 'number' && Number.isFinite(cmd.amount) && cmd.amount !== 0)) return 'an amount of weight: above 0 builds ballast, below 0 clears it';
    // Queued (step 12), what it carries and the hold's room are checked when the job starts.
    if (this.queuing) return null;
    // Clearing what it shows it carries is accepted (step 11's playtest: 2,259.95 shown as 2,260, and
    // clearing 2,260 refused): within what the figure rounds away, it clears all of it.
    if (cmd.amount < 0) return -cmd.amount > (m.ballast ?? 0) + ((m.ballast ?? 0) >= 10 ? 0.5 : 0.05) + 1e-9 ? `${m.name} carries ${fmtWeight(m.ballast ?? 0)} of ballast` : null;
    const room = this.player.maximum - this.holdWeight(m);
    if (cmd.amount > room + 1e-9) return `${m.name}'s hold has room for ${fmtWeight(Math.max(0, room))} more: its hull and hold may weigh at most ${fmtEnergy(this.player.maximum)}`;
    return null;
  },

  validateCancelBuild(this: World, cmd: Extract<Command, { type: 'cancelBuild' }>): string | null {
    const err = this.needUnit(cmd, cmd.unitId, cmd.type);
    if (err) return err;
    const m = this.unit(cmd.unitId)!;
    // A job waiting in the queue (step 12): 1 is the next.
    if (cmd.job !== undefined && cmd.job !== 0) {
      if (!Number.isInteger(cmd.job) || cmd.job < 0) return 'job: 0 for the one at work, or 1, 2... for one waiting';
      return m.jobs?.[cmd.job - 1] ? null : `${m.name}'s yard has no job ${cmd.job} waiting`;
    }
    return m.yard ? null : `${m.name}'s yard is idle`;
  },

  warnBuild(this: World, cmd: Extract<Command, { type: 'build' }>): string | null {
    const m = this.unit(cmd.unitId)!, k = KINDS[cmd.kind], cost = buildCost(cmd.kind, this.laws.c);
    return m.stores!.heat < cost ? `${m.name}'s store holds ${fmtEnergy(m.stores!.heat)} heat, and ${aOrAn(k.name)} takes ${fmtEnergy(cost)}: the yard builds as heat comes in (the reactor makes ${ENERGY.reactor} a second), and ${m.name} can't ride until it is done.` : null;
  },

  warnBallast(this: World, cmd: Extract<Command, { type: 'ballast' }>): string | null {
    if (cmd.amount < 0) {
      // What the store has no room for radiates away (step 11's playtest): the reactor fills it too
      // while the yard works.
      const m = this.unit(cmd.unitId)!, clearing = Math.min(-cmd.amount, m.ballast ?? 0), back = clearing * this.laws.c * this.laws.c;
      const room = Math.max(0, ENERGY.capacity.heat - m.stores!.heat - ENERGY.reactor * (back / YARD.rate)), lost = back - room;
      if (lost <= 1) return null;
      return `${m.name}'s store has room for about ${fmtEnergy(room)} more heat, and clearing ${fmtWeight(clearing)} of ballast gives back ${fmtEnergy(back)}: about ${fmtEnergy(lost)} radiates away${m.converting ? ' (a conversion under way changes how much)' : ''}.`;
    }
    const m = this.unit(cmd.unitId)!, heat = cmd.amount * this.laws.c * this.laws.c;
    return heat > m.stores!.heat ? `${m.name}'s store holds ${fmtEnergy(m.stores!.heat)} heat, and ${fmtWeight(cmd.amount)} of ballast takes ${fmtEnergy(heat)}: the yard builds it as heat comes in (the reactor makes ${ENERGY.reactor} a second), and ${m.name} can't ride until it is done.` : null;
  },

  applyBuild(this: World, cmd: Extract<Command, { type: 'build' }>): void {
    // The yard (economyTick), at its pace: named now, so its card can say what it builds.
    const m = this.unit(cmd.unitId)!, k = KINDS[cmd.kind], n = this.nextNumber(k.tag);
    const y = { job: 'ship' as const, kind: cmd.kind, id: `${k.tag}-${n}`, name: `${k.name} ${n}`, need: buildCost(cmd.kind, this.laws.c), done: 0 };
    m.yard = y;
    this.emit('yard', `${m.name}: building ${y.name}, ${fmtEnergy(y.need)} heat, about ${fmtDuration(buildSeconds(cmd.kind, this.laws.c))}.`, { unitIds: [m.id] });
    // The fleet at its limit says so (step 11's playtest), and how to raise it.
    if (this.fleetCount() >= this.player.fleetLimit) this.emit('yard', `The fleet is at its limit: ${this.player.fleetLimit} ships and structures, counting ${y.name}; ${this.fleetRaise()}.`, { unitIds: [m.id] });
    return;
  },

  applyBallast(this: World, cmd: Extract<Command, { type: 'ballast' }>): void {
    const m = this.unit(cmd.unitId)!, c2 = this.laws.c * this.laws.c, now = m.ballast ?? 0;
    const amount = cmd.amount < 0 ? -Math.min(-cmd.amount, now) : cmd.amount;
    const need = Math.abs(amount) * c2, about = fmtDuration(need / YARD.rate);
    m.yard = { job: amount > 0 ? 'ballast' : 'clear', to: now + amount, need, done: 0, lost: 0 };
    this.emit(
      'yard',
      cmd.amount > 0
        ? `${m.name}: building ${fmtWeight(cmd.amount)} of ballast from ${fmtEnergy(need)} heat, about ${about}.`
        : `${m.name}: clearing ${fmtWeight(-amount)} of ballast back to heat, about ${about}.`,
      { unitIds: [m.id] },
    );
    return;
  },

  applyCancelBuild(this: World, cmd: Extract<Command, { type: 'cancelBuild' }>): void {
    const m = this.unit(cmd.unitId)!;
    // A job waiting (step 12) goes for nothing: it isn't paid yet.
    if (cmd.job && m.jobs?.[cmd.job - 1]) {
      const words = this.jobWords(m, m.jobs[cmd.job - 1], cmd.job - 1);
      m.jobs.splice(cmd.job - 1, 1);
      if (!m.jobs.length) delete m.jobs;
      this.emit('yard', `${m.name}'s yard: ${words} taken off its queue.`, { unitIds: [m.id] });
      return;
    }
    this.yardCancel(m);
    return;
  },
};

export type YardPart = typeof yard;
