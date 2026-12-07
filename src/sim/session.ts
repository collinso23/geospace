import { GALAXY_02, SECTOR_01, sectorById } from '../content/sector01';
import type { ChainLink, Command, SaveFile, ServerMessage } from '../shared/protocol';
import { RULES_VERSION } from '../shared/version';
import { buildUniverseSnapshot } from './visibility';
import { Universe } from './universe';
import type { SectorDef, World } from './world';

export interface SessionScript {
  /** Which sector to play; defaults to the live sector. Scripted tests use 'fixture-01'. */
  sectorId?: string;
  seed?: string;
  /** The player chose the seed (step 11): the universe is marked custom. */
  customSeed?: boolean;
  untilTick: number;
  commands: { tick: number; command: Command }[];
}

export interface SessionResult {
  /** The first galaxy (where the player starts). */
  world: World;
  /** Every galaxy, on one clock (build order step 10c). */
  universe: Universe;
  outbound: ServerMessage[];
  rejected: { tick: number; command: Command; error: string }[];
}

/**
 * The universe a sector starts (build order step 10c): Sector 01 with the second galaxy, which
 * sleeps until one of the player's units is in it; any other sector (a fixture, the force lab) alone.
 */
export function universeFor(sector: SectorDef, seed: string = sector.seed, opts: { customSeed?: boolean } = {}): Universe {
  const customSeed = opts.customSeed === true;
  return sector.id === SECTOR_01.id ? Universe.of([SECTOR_01, GALAXY_02], seed, { customSeed }) : Universe.of([sector], seed, { sleep: false, customSeed });
}

/** Run a scripted session headless: commands are submitted at their ticks, exactly as a live client would. */
export function runSession(script: SessionScript, sector?: SectorDef, snapshotEvery = 0): SessionResult {
  const s = sector ?? sectorById(script.sectorId ?? 'sector-01');
  const universe = universeFor(s, script.seed ?? s.seed, { customSeed: script.customSeed === true });
  const commands = [...script.commands].sort((a, b) => a.tick - b.tick);
  const outbound: ServerMessage[] = [];
  const rejected: SessionResult['rejected'] = [];
  let next = 0;
  while (universe.tick < script.untilTick) {
    while (next < commands.length && commands[next].tick <= universe.tick) {
      const { command } = commands[next++];
      const r = universe.submit(command);
      if (!r.ok) rejected.push({ tick: universe.tick, command, error: r.error });
    }
    universe.step();
    outbound.push(...universe.drainOutbox());
    if (snapshotEvery > 0 && universe.tick % snapshotEvery === 0) {
      outbound.push({ kind: 'snapshot', snapshot: buildUniverseSnapshot(universe, 1) });
    }
  }
  return { world: universe.home, universe, outbound, rejected };
}

/** Rebuild a universe from a save by replaying its command log. The save names its own sector. */
export function replayUniverse(save: SaveFile): Universe {
  if (save.format !== 'geometrica-save') throw new Error('not a Geometrica save file');
  if (save.rulesVersion !== RULES_VERSION)
    throw new Error(`That world was played under rules v${save.rulesVersion}; this build plays v${RULES_VERSION}, so it can't be replayed`);
  const sector = sectorById(save.sectorId);
  const { universe } = runSession({ seed: save.seed, ...(save.customSeed ? { customSeed: true } : {}), untilTick: save.tick, commands: save.commandLog }, sector);
  universe.drainOutbox();
  // The fingerprint chain (build order step 10c, Part 6): a replay whose past was changed is refused.
  const broken = brokenLink(save.chain, universe.chain);
  if (broken !== null) throw new Error(`That save's past has been changed: its fingerprints stop matching at tick ${broken}`);
  return universe;
}

/** Where two fingerprint chains first part (the tick of the first link that differs), or null where `saved` matches throughout. */
export function brokenLink(saved: readonly ChainLink[] | undefined, made: readonly ChainLink[]): number | null {
  for (const [i, l] of (saved ?? []).entries()) {
    const m = made[i];
    if (!m || m.tick !== l.tick || m.orders !== l.orders || m.fingerprint !== l.fingerprint) return l.tick;
  }
  return null;
}

/** Rebuild a save's first galaxy (where the player starts): its universe replayed. */
export function replay(save: SaveFile): World {
  return replayUniverse(save).home;
}
