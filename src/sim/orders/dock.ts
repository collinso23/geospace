// World's part: docking and launching clear of a Mothership (moved whole from world.ts, step 12, Part
// 1). Its methods are World's own, installed on its prototype by world.ts: `this` is the world.

import type { Command, Vec3 } from '../../shared/protocol';
import { add3, len3, norm3, scale3, sub3 } from '../math/vec';
import { LAUNCH, UNIT_STATS, engines, type Unit, restPoint } from '../units';
import { KIND_NAME, KINDS } from '../kinds';
import { names } from '../world/shared';
import type { World } from '../world';
import { DEFAULT_FORMATION, formationSlots } from '../formation';
import { fmtEnergy } from '../economy';





export const dock = {
  /**
   * Where a ship coming out of `home` flies to get clear of its pull (step 11's playtest; LAUNCH): straight
   * out from it, to where its pull takes no more than LAUNCH.share of the ship's engines and both hulls
   * are clear; null once it is there.
   */
  launchTo(this: World, u: Unit, home: Unit): Vec3 | null {
    const out = sub3(u.pos, home.pos), r = len3(out);
    const clear = Math.max(UNIT_STATS[home.kind].radius + UNIT_STATS[u.kind].radius + LAUNCH.hull, Math.sqrt((this.laws.G * this.massOf(home)) / (LAUNCH.share * Math.max(engines(u), 1e-9))));
    return r >= clear ? null : add3(home.pos, scale3(norm3(out, [1, 0, 0]), clear + LAUNCH.past));
  },

  /** What an order given to a ship still launching says (step 11's playtest): it flies clear first. */
  launchNote(this: World, cmd: Command): string | null {
    const ids = 'unitIds' in cmd && Array.isArray(cmd.unitIds) ? cmd.unitIds : 'unitId' in cmd ? [cmd.unitId] : [];
    const out = ids.map((id) => this.unit(id)).filter((u): u is Unit => !!u?.launch);
    return out.length ? `${names(out)} ${out.length > 1 ? 'fly' : 'flies'} clear of ${this.unit(out[0].launch!)?.name ?? `the ${KIND_NAME.mothership}`}'s pull first, then ${out.length > 1 ? 'turn' : 'turns'} to the order.` : null;
  },

  validateDock(this: World, cmd: Extract<Command, { type: 'dock' }>): string | null {
    if (!Array.isArray(cmd.unitIds) || cmd.unitIds.length === 0) return 'no units';
    if (new Set(cmd.unitIds).size !== cmd.unitIds.length) return 'each ship can be named only once';
    const err = this.needHome(cmd, cmd.mothershipId);
    if (err) return err;
    const home = this.unit(cmd.mothershipId)!;
    if (!this.queuing && home.order?.type === 'ride' && ['riding', 'flipping', 'slowing'].includes(home.order.phase)) return `${home.name} is riding: dock before the ride or after it`;
    for (const id of cmd.unitIds) {
      const e = this.needUnit(cmd, id, 'dock');
      if (e) return e;
      if (KINDS[this.unit(id)!.kind].home) return `${this.unit(id)!.name} can't dock: it is the home the others dock in`;
    }
    // The hold's maximum (build order step 11c, Part 2): the ships coming in must fit.
    const coming = cmd.unitIds.map((id) => this.unit(id)!).filter((u) => !this.boundFor(u, home));
    const after = this.holdWeight(home) + coming.reduce((s, u) => s + UNIT_STATS[u.kind].mass, 0);
    if (after > this.player.maximum + 1e-9) return `${home.name}'s hold is full: its hull and hold would weigh ${fmtEnergy(after)}, and may weigh at most ${fmtEnergy(this.player.maximum)}. Clear some ballast first`;
    return null;
  },

  validateUndock(this: World, cmd: Extract<Command, { type: 'undock' }>): string | null {
    if (!Array.isArray(cmd.unitIds) || cmd.unitIds.length === 0) return 'no units';
    for (const id of cmd.unitIds) {
      const e = this.needUnit(cmd, id, 'undock');
      if (e) return e;
      if (!this.unit(id)!.dockedIn) return `${this.unit(id)!.name} isn't docked`;
    }
    return null;
  },

  applyDock(this: World, cmd: Extract<Command, { type: 'dock' }>): void {
    const m = this.unit(cmd.mothershipId)!;
    const units = cmd.unitIds.map((id) => this.unit(id)!);
    for (const u of units) {
      this.cancel(u);
      u.order = { type: 'dock', mothershipId: m.id, station: [...m.pos] as Vec3, phase: 'travel' };
    }
    this.emit('order_issued', `${names(units)}: dock in ${m.name}.`, { unitIds: cmd.unitIds });
    return;
  },

  applyUndock(this: World, cmd: Extract<Command, { type: 'undock' }>): void {
    // Out beside the Mothership, each clear of its hull and of where the others rest, at its pace.
    const units = cmd.unitIds.map((id) => this.unit(id)!);
    for (const m of new Set(units.map((u) => u.dockedIn!))) {
      const ship = this.unit(m)!;
      const out = units.filter((u) => u.dockedIn === m);
      const slots = formationSlots(DEFAULT_FORMATION, {
        ships: out.map((u) => ({ id: u.id, pos: ship.pos, radius: UNIT_STATS[u.kind].radius })),
        target: ship.pos,
        others: this.units.filter((u) => !u.dockedIn && !out.includes(u)).map((u) => ({ pos: u === ship ? ship.pos : restPoint(u), radius: UNIT_STATS[u.kind].radius })),
      });
      out.forEach((u, i) => {
        delete u.dockedIn;
        u.pos = [...slots[i]] as Vec3;
        u.vel = [...ship.vel] as Vec3;
        // It launches: straight out until clear of the Mothership's pull (step 11's playtest).
        u.launch = ship.id;
      });
      this.emit('order_completed', `${names(out)}: undocked from ${ship.name}, flying clear of its pull.`, { unitIds: out.map((u) => u.id) });
    }
    return;
  },
};

export type DockPart = typeof dock;
