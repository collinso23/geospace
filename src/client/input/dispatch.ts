import type { UnitKind, UnitView, Vec3 } from '../../shared/protocol';

/**
 * Who goes when the player sends an instrument without naming the ships: the selected ships
 * of that kind, even busy ones (selecting a ship is how you reassign it); otherwise the
 * nearest idle one, never a busy one. Scouts go as a pair: the selected ones first, made up
 * with the nearest idle scout. Interface only: every order still names its ships, so agents
 * and the rules never see this.
 */

const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const nearest = (to: Vec3) => (a: UnitView, b: UnitView) => dist(a.pos, to) - dist(b.pos, to);

export interface ShipPick {
  ids: string[];
  /** The ships came from the selection, not the nearest idle one. */
  selected: boolean;
}

/** The selected ships of a kind, else the nearest idle one to `at`, else none. */
export function shipsFor(kind: UnitKind, at: Vec3, units: readonly UnitView[], selection: ReadonlySet<string>): ShipPick {
  const ofKind = units.filter((u) => u.kind === kind);
  const chosen = ofKind.filter((u) => selection.has(u.id));
  if (chosen.length > 0) return { ids: chosen.map((u) => u.id), selected: true };
  const idle = ofKind.filter((u) => !u.order).sort(nearest(at));
  return { ids: idle.slice(0, 1).map((u) => u.id), selected: false };
}

/**
 * Two scouts for a view of `at`: the selected ones first (the two nearest, if more), made up
 * with the nearest idle scout. Empty when no pair can be made. `selected` counts how many of
 * the two came from the selection.
 */
export function pairFor(at: Vec3, units: readonly UnitView[], selection: ReadonlySet<string>): { ids: string[]; selected: number } {
  const scouts = units.filter((u) => u.kind === 'parallax_scout');
  const chosen = scouts.filter((u) => selection.has(u.id)).sort(nearest(at)).slice(0, 2);
  const idle = scouts.filter((u) => !u.order && !chosen.includes(u)).sort(nearest(at));
  const pair = [...chosen, ...idle].slice(0, 2);
  return pair.length === 2 ? { ids: pair.map((u) => u.id), selected: chosen.length } : { ids: [], selected: 0 };
}
