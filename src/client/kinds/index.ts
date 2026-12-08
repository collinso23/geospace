import type { UnitKind } from '../../shared/protocol';
import type { KindClient } from './parts';
import { witnessFrame } from './witnessFrame';
import { parallaxScout } from './parallaxScout';
import { flowProbe } from './flowProbe';
import { anchor } from './anchor';
import { tender } from './tender';
import { gravimeter } from './gravimeter';
import { miner } from './miner';
import { mothership } from './mothership';
import { researchStation } from './researchStation';
import { listeningBuoy } from './listeningBuoy';

/**
 * Every kind's client side (build order step 11c, Part 1; design/GAME_01_FRAMEWORK_PLAN.md), keyed by
 * kind, so a kind left out doesn't compile. Its sim side is its entry in src/sim/kinds.ts.
 */
export const KIND_CLIENT: Record<UnitKind, KindClient> = {
  witness_frame: witnessFrame,
  parallax_scout: parallaxScout,
  flow_probe: flowProbe,
  anchor: anchor,
  tender: tender,
  gravimeter: gravimeter,
  miner: miner,
  mothership: mothership,
  research_station: researchStation,
  listening_buoy: listeningBuoy,
};
