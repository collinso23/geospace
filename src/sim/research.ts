import type { UnitKind, UpgradeView } from '../shared/protocol';
import { KINDS, KIND_NAME } from './kinds';
import { fmtEnergy } from './economy';
import type { PlayerRecord } from './record';

// Research (build order step 11c, Part 3; design/GAME_01_RESEARCH_PLAN.md): a Research Station turns
// research points, rhythm and time into upgrade levels. Research is a game rule, not a claim about
// physics (step 11's flag B); what it costs is physical: the rhythm it draws from its charge. The first
// upgrades (the operator, 2026-12-07) raise the fleet limit and the Mothership's maximum; the rest come
// from 11d. Each level costs points (paid when it starts), rhythm (drawn over its seconds) and time.

export type UpgradeId = 'fleet' | 'maximum' | 'minerStore' | 'tenderStore' | 'anchorCharge';

export interface UpgradeLevel {
  points: number;
  rhythm: number;
  seconds: number;
  /** What the level sets (the fleet limit, the maximum). */
  value: number;
}

export interface Upgrade {
  label: string;
  /** What it does, in a line. */
  what: string;
  /** What a level reached gives, in words (the chronicle's line when it is done). */
  done(value: number): string;
  levels: readonly UpgradeLevel[];
  /** What it gives now. */
  now(p: PlayerRecord): number;
  /** A level reached takes effect. */
  apply(p: PlayerRecord, value: number): void;
  /**
   * A kind that must have been confirmed first. An upgrade whose kind isn't found yet never appears, in
   * the view or in a refusal (pillar 5: the list never names kinds not yet found).
   */
  requires?: string;
  /** The kind of ship it upgrades, shown as a badge on each one (step 12); none for the fleet as a whole. */
  kind?: UnitKind;
  /** Its badge's word on each ship of its kind (step 12): short, as the ship's own name is beside it. */
  badge: string;
}

// A flat step per level for now (step 11d's point 19, the operator: scaled later if too easy): each level
// costs the first's price times its number. Rhythm is a tenth of 11d's figures since step 11f.
const COSTS = [
  { points: 100, rhythm: 100, seconds: 60 },
  { points: 200, rhythm: 200, seconds: 120 },
  { points: 300, rhythm: 300, seconds: 180 },
] as const;

export const UPGRADES: Record<UpgradeId, Upgrade> = {
  fleet: {
    label: 'Fleet limit',
    badge: 'Fleet',
    what: 'More ships and structures, in every galaxy',
    done: (value) => `the fleet may have ${value} ships and structures`,
    levels: [20, 24, 28].map((value, i) => ({ ...COSTS[i], value })),
    now: (p) => p.fleetLimit,
    apply: (p, value) => void (p.fleetLimit = value),
  },
  // Two levels for now: past about 3,900 the Mothership's pull at its docking reach beats a Miner's
  // engines (the yard's Part 0); higher levels come in 11d, with undocking looked at.
  maximum: {
    kind: 'mothership',
    label: `${KIND_NAME.mothership}’s maximum`,
    badge: 'Maximum',
    what: 'A heavier hull and hold: room for more ballast and ships aboard',
    done: (value) => `the ${KIND_NAME.mothership}'s hull and hold may weigh ${fmtEnergy(value)}`,
    levels: [3_400, 3_800].map((value, i) => ({ ...COSTS[i], value })),
    now: (p) => p.maximum,
    apply: (p, value) => void (p.maximum = value),
  },
  // Build order step 11h (the operator, 2026-12-09): the stores grow with engines to match, so a full ship
  // keeps its push and a Miner works where it did; the Anchor's bigger charge lasts longer in every hold
  // and tow. They name ships, not sightings, so none waits on a kind being found.
  minerStore: {
    kind: 'miner',
    // Named Storage capacity (step 12, the operator): the room in its store, not what is in it.
    label: `${KIND_NAME.miner}’s storage capacity`,
    badge: 'Storage',
    what: `More room in every ${KIND_NAME.miner}’s store, with engines to move its weight`,
    done: (value) => `every ${KIND_NAME.miner}'s store holds ${fmtEnergy(value)}, with engines to move its weight`,
    levels: [300_000, 400_000].map((value, i) => ({ ...COSTS[i], value })),
    now: (p) => p.carry.miner ?? KINDS.miner.carry!,
    apply: (p, value) => void (p.carry.miner = value),
  },
  tenderStore: {
    kind: 'tender',
    label: `${KIND_NAME.tender}’s storage capacity`,
    badge: 'Storage',
    what: `More room in every ${KIND_NAME.tender}’s store, with engines to move its weight`,
    done: (value) => `every ${KIND_NAME.tender}'s store holds ${fmtEnergy(value)}, with engines to move its weight`,
    levels: [450_000, 600_000].map((value, i) => ({ ...COSTS[i], value })),
    now: (p) => p.carry.tender ?? KINDS.tender.carry!,
    apply: (p, value) => void (p.carry.tender = value),
  },
  anchorCharge: {
    kind: 'anchor',
    label: `${KIND_NAME.anchor}’s charge`,
    badge: 'Charge',
    what: `A bigger charge for every ${KIND_NAME.anchor}: its holds and tows last longer`,
    done: (value) => `every ${KIND_NAME.anchor}'s charge holds ${fmtEnergy(value)} ${KINDS.anchor.charge!.form}, so its holds and tows last longer`,
    levels: [120, 180].map((value, i) => ({ ...COSTS[i], value })),
    now: (p) => p.chargeFull.anchor ?? KINDS.anchor.charge!.full,
    apply: (p, value) => void (p.chargeFull.anchor = value),
  },
};

export const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[];

export const isUpgradeId = (x: unknown): x is UpgradeId => typeof x === 'string' && Object.prototype.hasOwnProperty.call(UPGRADES, x);

/** Whether the player may see and research it: its kind, if it needs one, has been confirmed. */
export function available(p: PlayerRecord, id: UpgradeId): boolean {
  const u = UPGRADES[id];
  return !u.requires || p.firstKinds.has(u.requires);
}

/** The level reached so far. */
export const levelOf = (p: PlayerRecord, id: UpgradeId): number => p.upgrades[id] ?? 0;

/** The upgrades the player may see, as the snapshot carries them. */
export function upgradeViews(p: PlayerRecord): UpgradeView[] {
  return UPGRADE_IDS.filter((id) => available(p, id)).map((id) => {
    const u = UPGRADES[id], level = levelOf(p, id), next = u.levels[level];
    return { id, label: u.label, what: u.what, level, levels: u.levels.length, now: u.now(p), ...(next ? { next: { ...next } } : {}) };
  });
}
