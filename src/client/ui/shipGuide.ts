import type { UnitKind } from '../../shared/protocol';
import { KINDS, KIND_LIST } from '../../sim/kinds';
import { KIND_CLIENT } from '../kinds';
import type { ShipPage } from '../kinds/parts';

export type { ShipPage } from '../kinds/parts';

// The logbook's Ships page, from each kind's own file (build order step 11c, Part 1: src/client/kinds/).
// Plain words; the numbers come from the ships' own stats, so they never drift from the game. Agents
// read the same page (window.geometrica.ships()).

/** The order ships appear in: finding, seeing, probing, holding, powering, weighing, mining, home. */
export const SHIP_ORDER: readonly UnitKind[] = KIND_LIST;

/** The Ships page as data, for the logbook and for agents. A structure says it is one. */
export function shipPages(): ShipPage[] {
  return SHIP_ORDER.map((kind) => {
    const k = KINDS[kind], p = KIND_CLIENT[kind].page;
    return { kind, title: p.title, role: k.category === 'structure' ? `${k.role} · a structure` : k.role, purpose: p.purpose, facts: p.facts, how: p.how, mind: p.mind };
  });
}
