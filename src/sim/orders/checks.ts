// World's part: the checks every order goes through: its ship, its home, its sighting (step 12, Part 1).
// Its methods are World's own, installed on its prototype by world.ts: `this` is the world.

import type { World } from '../world';
import type { Command, UnitKind } from '../../shared/protocol';
import { type Unit } from '../units';
import { KINDS, KIND_LIST, KIND_NAME, takerOf, takes, type KindOrder, type UnitOrder } from '../kinds';







export const checks = {
  /** "needs a gravimeter": the kind that does it, in words. */
  needs(this: World, u: Unit, kind: UnitKind | undefined): string {
    const name = kind ? KINDS[kind].name.toLowerCase() : 'another kind of ship';
    return `${u.name} cannot do that (needs a${/^[aeiou]/.test(name) ? 'n' : ''} ${name})`;
  },

  // Every order goes through its ship's kind (build order step 11c, Part 1; sim/kinds.ts).
  needUnit(this: World, cmd: Command, id: string, order?: KindOrder | UnitOrder): string | null {
    const u = this.unit(id);
    if (!u) return `unknown unit ${id}`;
    // Docked (build order step 10b), it does nothing until it undocks.
    if (u.dockedIn && cmd.type !== 'undock' && !this.queuing) return `${u.name} is docked in ${this.unit(u.dockedIn)?.name ?? `the ${KIND_NAME.mothership}`}: undock it first`;
    if (!order || takes(u, order)) return null;
    if (KINDS[u.kind].category === 'structure') {
      if (order === 'follow' || order === 'dock') return `${u.name} is a structure: it doesn't follow or dock`;
      if (order === 'move' || order === 'stop' || order === 'undock') return `${u.name} is in place: a structure's engines are off for good`;
    }
    // The home's own refusal to dock is the dock order's to say.
    if (order === 'dock') return null;
    return this.needs(u, takerOf(order as KindOrder));
  },

  /** The ship others dock in (build order step 10b). */
  needHome(this: World, cmd: Command, id: string): string | null {
    return this.needUnit(cmd, id) ?? (KINDS[this.unit(id)!.kind].home ? null : this.needs(this.unit(id)!, KIND_LIST.find((k) => KINDS[k].home)));
  },

  needAnomaly(this: World, id: string): string | null {
    const a = this.anomaly(id);
    // A Nullspace sighting (build order step 9) is out of reach of everything. In a game world it
    // is refused word for word as an id that doesn't exist, so a guessed id tells nothing (pillar 5).
    if (!a || !a.detected || (a.def.layer === 'null' && !this.sector.lab)) return `no resolved anomaly ${id}`;
    return a.def.layer === 'null' ? `${a.designation} is in Nullspace: nothing of ours reaches it` : null;
  },

  // Instruments need it in space; the logbook works on faded sightings too.
  needLive(this: World, id: string): string | null {
    const err = this.needAnomaly(id);
    const an = this.anomaly(id)!;
    return err ?? (an.left ? `${an.designation} has left the galaxy` : an.faded ? `${an.designation} has faded` : null);
  },
};

export type ChecksPart = typeof checks;
