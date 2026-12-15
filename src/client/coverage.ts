import type { UnitKind, Vec3 } from '../shared/protocol';
import { UNIT_STATS } from '../sim/units';
import { senses } from '../sim/kinds';
import type { ViewChoice } from './ui/framework/settings';

/** One ship's or structure's coverage as drawn (build order step 11g): where it is, and how far it resolves and hears. */
export interface Reach {
  id: string;
  pos: Vec3;
  /** Its resolving reach: a sighting is resolved once any part of it comes this near (detectRange). */
  resolve: number;
  /** Its hearing reach, bearings only (faintRange; 0: none): the Witness Frame's, and a ward's (a listening buoy's). */
  hear: number;
}

/**
 * Whose coverage is drawn (build order step 11g; the brainstorm's *Step 11d session*, points 12 and 20):
 * none, the selected ships and structures, or every one out in space. What each senses works whether
 * it is drawn or not; this only chooses the drawing.
 */
export function coverageOf(
  units: readonly { id: string; kind: UnitKind; pos: Vec3; ipos?: Vec3; dockedIn?: string; placed?: boolean }[],
  selection: ReadonlySet<string>,
  mode: ViewChoice,
): Reach[] {
  if (mode === 'off') return [];
  return units
    // Only what senses now: not docked, and a structure once placed (step 12).
    .filter((u) => senses(u) && (mode === 'all' || selection.has(u.id)))
    .map((u) => ({ id: u.id, pos: u.ipos ?? u.pos, resolve: UNIT_STATS[u.kind].detectRange, hear: UNIT_STATS[u.kind].faintRange }))
    .filter((r) => r.resolve > 0 || r.hear > 0);
}
