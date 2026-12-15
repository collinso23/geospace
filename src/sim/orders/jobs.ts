// World's part: jobs (step 12). A yard's builds and ballast, and a Research Station's research, given while
// it is busy, wait their turn in its queue (`Unit.jobs`), and are paid and checked again when they start.
// Its methods are World's own, installed on its prototype by world.ts: `this` is the world.

import type { Command } from '../../shared/protocol';
import { type JobCommand } from '../../shared/queue';
import { type Unit } from '../units';
import { KINDS } from '../kinds';
import { UPGRADES, isUpgradeId, levelOf } from '../research';
import { fmtWeight, names } from '../world/shared';
import type { World } from '../world';

export const jobs = {
  /** Whether it is this one's job: a yard's (build, ballast) or a station's (research). */
  sameWork(this: World, c: Command, cmd: JobCommand, u: Unit): boolean {
    if (!('unitId' in c) || c.unitId !== u.id) return false;
    return cmd.type === 'research' ? c.type === 'research' : c.type === 'build' || c.type === 'ballast';
  },

  /** Whether a job given now waits its turn: the work at hand, one ordered this moment, others waiting, or (a yard) a ride. */
  jobWaits(this: World, u: Unit, cmd: JobCommand): boolean {
    if (u.jobs?.length || this.pending.some((c) => this.sameWork(c, cmd, u))) return true;
    return cmd.type === 'research' ? !!u.researching : !!u.yard || u.order?.type === 'ride';
  },

  /** How many jobs it holds: the one at work, those ordered this moment, and those waiting. */
  jobsHeld(this: World, u: Unit, cmd: JobCommand): number {
    const atWork = cmd.type === 'research' ? !!u.researching : !!u.yard;
    return (atWork ? 1 : 0) + this.pending.filter((c) => this.sameWork(c, cmd, u)).length + (u.jobs?.length ?? 0);
  },

  /**
   * The level a research job at this station reaches: the upgrade's now, past the one at work, those
   * ordered this moment, and those waiting ahead of it (`ahead`: how many of its queue come first).
   */
  queuedLevel(this: World, st: Unit, upgrade: string, ahead = st.jobs?.length ?? 0): number {
    let level = isUpgradeId(upgrade) ? levelOf(this.player, upgrade) : 0;
    if (st.researching?.upgrade === upgrade) level++;
    for (const c of this.pending) if (c.type === 'research' && c.unitId === st.id && c.upgrade === upgrade) level++;
    for (const j of (st.jobs ?? []).slice(0, ahead)) if (j.type === 'research' && j.upgrade === upgrade) level++;
    return level + 1;
  },

  /** A job in a few words (its place in the queue: `ahead`). */
  jobWords(this: World, u: Unit, cmd: JobCommand, ahead: number): string {
    if (cmd.type === 'build') return `build ${KINDS[cmd.kind]?.name ?? cmd.kind}`;
    if (cmd.type === 'ballast') return cmd.amount > 0 ? `build ${fmtWeight(cmd.amount)} of ballast` : `clear ${fmtWeight(-cmd.amount)} of ballast`;
    const label = isUpgradeId(cmd.upgrade) ? UPGRADES[cmd.upgrade].label : cmd.upgrade;
    return `research ${label} ${this.queuedLevel(u, cmd.upgrade, ahead)}`;
  },

  /**
   * Each yard or Research Station free, with jobs waiting, starts the next (step 12), checked in full now:
   * impossible by now, it is skipped with a line, and the next tried. Research short of points waits
   * (said once), as a yard short of heat does; a yard waits out a ride.
   */
  startJobs(this: World): void {
    for (const u of this.units) {
      while (u.jobs?.length) {
        const cmd = u.jobs[0];
        if (cmd.type === 'research' ? u.researching : u.yard || u.order?.type === 'ride') break;
        if (cmd.type === 'research' && isUpgradeId(cmd.upgrade)) {
          const level = levelOf(this.player, cmd.upgrade), lv = UPGRADES[cmd.upgrade].levels[level];
          if (lv && this.player.research < lv.points) {
            if (!u.jobWaiting) this.emit('research', `${u.name} waits for research points: ${UPGRADES[cmd.upgrade].label} ${level + 1} takes ${lv.points}, and you have ${this.player.research}.`, { unitIds: [u.id] });
            u.jobWaiting = true;
            break;
          }
        }
        u.jobs.shift();
        delete u.jobWaiting;
        const error = this.validate(cmd);
        if (error) {
          this.emit('order_cancelled', `${names([u])}: skipped a queued job, ${this.jobWords(u, cmd, 0)}: ${error}.`, { unitIds: [u.id] });
          continue;
        }
        const warning = this.warnOf(cmd);
        if (warning) this.warnings.set(cmd, warning);
        this.apply(cmd);
        break;
      }
      if (u.jobs && !u.jobs.length) delete u.jobs;
    }
  },
};

export type JobsPart = typeof jobs;
