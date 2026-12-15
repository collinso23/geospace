// World's part: research at a Research Station (moved whole from world.ts, step 12, Part 1). Its methods
// are World's own, installed on its prototype by world.ts: `this` is the world.

import { type Unit } from '../units';
import { KIND_NAME } from '../kinds';
import { fmtEnergy, fmtDuration } from '../economy';
import { UPGRADES, UPGRADE_IDS, available, isUpgradeId, levelOf, type UpgradeId } from '../research';
import { aOrAn } from '../../shared/words';
import type { World } from '../world';
import type { Command } from '../../shared/protocol';
import { researchWords } from '../world/shared';

export const research = {
  /**
   * A tick of a Research Station's work (build order step 11c, Part 3): rhythm from its charge at the
   * level's pace, waiting while the charge is spent; the level reached takes effect at once.
   */
  researchStep(this: World, u: Unit, dt: number): void {
    const r = u.researching!, up = UPGRADES[r.upgrade], lv = up.levels[r.level - 1], c = this.chargeOf(u);
    if (!c) return;
    const want = Math.min((lv.rhythm / lv.seconds) * dt, r.need - r.done);
    const take = Math.min(want, (u.charge ?? 0) * c.full);
    if (take < want - 1e-9) {
      if (!r.waiting) this.emit('research', `${u.name} waits for rhythm: its charge is spent, with ${fmtEnergy(r.need - r.done)} still to draw. Send ${aOrAn(KIND_NAME.tender)} to top it up.`, { unitIds: [u.id] });
      r.waiting = true;
    } else delete r.waiting;
    u.charge = Math.max(0, (u.charge ?? 0) - take / c.full);
    r.done += take;
    if (r.done < r.need - 1e-6) return;
    delete u.researching;
    this.player.upgrades[r.upgrade] = r.level;
    up.apply(this.player, lv.value);
    this.emit('research', `${u.name} finished ${up.label} ${r.level}: ${UPGRADES[r.upgrade].done(lv.value)}.`, { unitIds: [u.id] });
  },

  validateResearch(this: World, cmd: Extract<Command, { type: 'research' }>): string | null {
    // A Research Station in place (build order step 11c, Part 3): one level at a time.
    const err = this.needUnit(cmd, cmd.unitId, cmd.type);
    if (err) return err;
    const st = this.unit(cmd.unitId)!;
    if (!this.player.economy) return 'there is nothing to research with: this world has no economy';
    if (!st.placed) return `${st.name} isn't in place: undock it and fly it to where it will work`;
    if (!this.queuing && st.researching) return `${st.name} is researching ${researchWords(st.researching)}: cancel it first`;
    if (!this.queuing && this.pending.some((c) => c.type === 'research' && c.unitId === st.id)) return `${st.name} already has research ordered: one level at a time`;
    // An upgrade whose kind isn't found yet is refused in an unknown one's words (pillar 5).
    if (!isUpgradeId(cmd.upgrade) || !available(this.player, cmd.upgrade)) return `unknown upgrade (known: ${UPGRADE_IDS.filter((id) => available(this.player, id)).join(', ')})`;
    // Queued (step 12), the level is the one after those ahead of it at this station.
    const id = cmd.upgrade, up = UPGRADES[id], level = this.queuing ? this.queuedLevel(st, id) - 1 : levelOf(this.player, id);
    if (level >= up.levels.length) return `${up.label} is at its last level${this.queuing && level > levelOf(this.player, id) ? ', counting those queued' : ''}`;
    // One upgrade at one station at a time: at work there, or waiting in its queue (step 12).
    const elsewhere = this.fleetUnits().find((u) => u.id !== st.id && (u.researching?.upgrade === id || !!u.jobs?.some((j) => j.type === 'research' && j.upgrade === id)));
    if (elsewhere || this.pending.some((c) => c.type === 'research' && c.upgrade === id && c.unitId !== st.id)) return `${up.label} is already being researched${elsewhere ? ` at ${elsewhere.name}` : ''}`;
    // Queued, it is paid when it starts, and waits for points then.
    if (this.queuing) return null;
    const next = up.levels[level];
    return this.player.research < next.points ? `${up.label} ${level + 1} takes ${next.points} research points, and you have ${this.player.research}` : null;
  },

  validateCancelResearch(this: World, cmd: Extract<Command, { type: 'cancelResearch' }>): string | null {
    const err = this.needUnit(cmd, cmd.unitId, cmd.type);
    if (err) return err;
    const st = this.unit(cmd.unitId)!;
    // Research waiting in the queue (step 12): 1 is the next.
    if (cmd.job !== undefined && cmd.job !== 0) {
      if (!Number.isInteger(cmd.job) || cmd.job < 0) return 'job: 0 for the research at work, or 1, 2... for one waiting';
      return st.jobs?.[cmd.job - 1] ? null : `${st.name} has no research ${cmd.job} waiting`;
    }
    return st.researching ? null : `${st.name} isn't researching anything`;
  },

  warnResearch(this: World, cmd: Extract<Command, { type: 'research' }>): string | null {
    const st = this.unit(cmd.unitId)!, c = this.chargeOf(st), id = cmd.upgrade as UpgradeId;
    const level = levelOf(this.player, id), lv = UPGRADES[id].levels[level], has = (st.charge ?? 0) * (c?.full ?? 0);
    return c && lv.rhythm > has + 1e-6 ? `${st.name} holds ${fmtEnergy(has)} rhythm, and ${UPGRADES[id].label} ${level + 1} draws ${fmtEnergy(lv.rhythm)} as it goes: once its charge is spent it stops, and waits for ${aOrAn(KIND_NAME.tender)} to top it up.` : null;
  },

  applyResearch(this: World, cmd: Extract<Command, { type: 'research' }>): void {
    // Its points paid now; its rhythm drawn as it works (economyTick).
    const st = this.unit(cmd.unitId)!, id = cmd.upgrade as keyof typeof UPGRADES, up = UPGRADES[id], level = levelOf(this.player, id) + 1, lv = up.levels[level - 1];
    this.player.research -= lv.points;
    st.researching = { upgrade: id, level, need: lv.rhythm, done: 0 };
    this.emit('research', `${st.name}: researching ${up.label} ${level} for ${lv.points} points and ${fmtEnergy(lv.rhythm)} rhythm, about ${fmtDuration(lv.seconds)}.`, { unitIds: [st.id] });
    return;
  },

  applyCancelResearch(this: World, cmd: Extract<Command, { type: 'cancelResearch' }>): void {
    const st = this.unit(cmd.unitId)!;
    // Research waiting (step 12) goes for nothing: it isn't paid yet.
    if (cmd.job && st.jobs?.[cmd.job - 1]) {
      const words = this.jobWords(st, st.jobs[cmd.job - 1], cmd.job - 1);
      st.jobs.splice(cmd.job - 1, 1);
      if (!st.jobs.length) {
        delete st.jobs;
        delete st.jobWaiting;
      }
      this.emit('research', `${st.name}: ${words} taken off its queue.`, { unitIds: [st.id] });
      return;
    }
    const r = st.researching!, up = UPGRADES[r.upgrade], lv = up.levels[r.level - 1];
    delete st.researching;
    this.player.research += lv.points;
    this.emit('research', `${st.name} stops researching ${up.label} ${r.level}: its ${lv.points} points come back; the ${fmtEnergy(r.done)} rhythm spent stays spent.`, { unitIds: [st.id] });
    return;
  },
};

export type ResearchPart = typeof research;
