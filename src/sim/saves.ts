import type { ChainLink, Command, SaveSlot } from '../shared/protocol';
import { RULES_VERSION } from '../shared/version';
import { hashString } from './rng';
import { brokenLink } from './session';
import { freezeUniverse, thawUniverse } from './snapshot';
import type { Universe } from './universe';

/**
 * How old a snapshot may be before a save takes a new one (build order step 10c, Part 6): five
 * minutes of play. In between, a save is the last snapshot plus the orders given since, so a save a
 * minute stays cheap however long the game; loading replays at most those five minutes.
 */
export const SNAPSHOTS = { every: 3000 } as const;

/** The universe whole at one tick: its text, how many orders had been given, the fingerprint of everything before it, and a seal over both. */
export interface Snapshot {
  tick: number;
  orders: number;
  state: string;
  fingerprint: string;
  /** The fingerprint and the state's own hash together: a state changed since is refused. */
  seal: string;
}

/**
 * A snapshot save (build order step 10c, Part 6): a snapshot, the orders given since it (each at its
 * tick), and the fingerprint chain. Kept by the server, never sent to a client: it holds every hidden
 * fact (pillar 5).
 */
export interface SnapshotSave {
  format: 'geometrica-snapshot';
  rulesVersion: number;
  sectorId: string;
  seed: string;
  /** Where it was saved: the snapshot's tick, then the orders since, played on to here. */
  tick: number;
  snapshot: Snapshot;
  since: { tick: number; command: Command }[];
  chain: ChainLink[];
  savedAt?: string;
}

/** Where the server keeps its snapshot saves: IndexedDB in the browser's worker, memory in tests. */
export interface SaveStore {
  get(slot: SaveSlot): Promise<SnapshotSave | undefined>;
  put(slot: SaveSlot, save: SnapshotSave): Promise<void>;
  list(): Promise<Partial<Record<SaveSlot, { tick: number; savedAt: string }>>>;
}

const hex = (h: number) => h.toString(16).padStart(8, '0');
const sealOf = (fingerprint: string, state: string) => hex(hashString(`${fingerprint}|${hex(hashString(state))}`));

/** The universe as it stands, whole. */
export function takeSnapshot(u: Universe): Snapshot {
  const state = freezeUniverse(u);
  const { fingerprint, orders } = u.fingerprint();
  return { tick: u.tick, orders, state, fingerprint, seal: sealOf(fingerprint, state) };
}

/** A save of the universe as it stands, from one of its own snapshots: the snapshot, the orders since, the chain. */
export function snapshotSave(u: Universe, s: Snapshot): SnapshotSave {
  return {
    format: 'geometrica-snapshot',
    rulesVersion: RULES_VERSION,
    sectorId: u.home.sector.id,
    seed: u.seed,
    tick: u.tick,
    snapshot: s,
    since: u.player.commandLog.slice(s.orders).map((c) => ({ tick: c.tick, command: c.command })),
    chain: u.chain.map((l) => ({ ...l })),
  };
}

/**
 * A snapshot save picked up: the snapshot read back exactly (refused if it was changed since it was
 * made), then the orders since given again at their ticks, played on to where it was saved. Every
 * link of the chain it carries must match the universe's own, those after the snapshot made again
 * just now.
 */
export function loadSnapshotSave(save: SnapshotSave): Universe {
  if (save.format !== 'geometrica-snapshot') throw new Error('not a Geometrica snapshot save');
  if (save.rulesVersion !== RULES_VERSION)
    throw new Error(`That world was played under rules v${save.rulesVersion}; this build plays v${RULES_VERSION}, so it can't be picked up`);
  const s = save.snapshot;
  if (sealOf(s.fingerprint, s.state) !== s.seal) throw new Error('That save has been changed since it was made');
  const u = thawUniverse(s.state);
  const now = u.fingerprint();
  if (u.tick !== s.tick || now.fingerprint !== s.fingerprint || now.orders !== s.orders) throw new Error('That save has been changed since it was made');
  for (const c of save.since) {
    while (u.tick < c.tick) u.step();
    const r = u.submit(c.command);
    if (!r.ok) throw new Error(`That save's orders don't replay: ${r.error}`);
  }
  while (u.tick < save.tick) u.step();
  const broken = brokenLink(save.chain, u.chain);
  if (broken !== null) throw new Error(`That save's past has been changed: its fingerprints stop matching at tick ${broken}`);
  u.drainOutbox();
  return u;
}

/** Snapshot saves in memory (tests, and anywhere without IndexedDB). */
export function memorySaveStore(): SaveStore {
  const saves = new Map<SaveSlot, SnapshotSave>();
  return {
    get: async (slot) => saves.get(slot),
    put: async (slot, save) => void saves.set(slot, save),
    list: async () => Object.fromEntries([...saves].map(([k, v]) => [k, { tick: v.tick, savedAt: v.savedAt ?? '' }])),
  };
}
