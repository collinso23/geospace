import { SECTOR_01 } from '../content/sector01';
import type { Command, SaveFile, ServerMessage } from '../shared/protocol';
import { RULES_VERSION } from '../shared/version';
import { buildSnapshot } from './visibility';
import { World, type SectorDef } from './world';

export interface SessionScript {
  seed?: string;
  untilTick: number;
  commands: { tick: number; command: Command }[];
}

export interface SessionResult {
  world: World;
  outbound: ServerMessage[];
  rejected: { tick: number; command: Command; error: string }[];
}

/** Run a scripted session headless: commands are submitted at their ticks, exactly as a live client would. */
export function runSession(script: SessionScript, sector: SectorDef = SECTOR_01, snapshotEvery = 0): SessionResult {
  const world = new World(sector, script.seed ?? sector.seed);
  const commands = [...script.commands].sort((a, b) => a.tick - b.tick);
  const outbound: ServerMessage[] = [];
  const rejected: SessionResult['rejected'] = [];
  let next = 0;
  while (world.tick < script.untilTick) {
    while (next < commands.length && commands[next].tick <= world.tick) {
      const { command } = commands[next++];
      const r = world.submit(command);
      if (!r.ok) rejected.push({ tick: world.tick, command, error: r.error });
    }
    world.step();
    outbound.push(...world.drainOutbox());
    if (snapshotEvery > 0 && world.tick % snapshotEvery === 0) {
      outbound.push({ kind: 'snapshot', snapshot: buildSnapshot(world, 1) });
    }
  }
  return { world, outbound, rejected };
}

/** Rebuild a world from a save by replaying its command log. */
export function replay(save: SaveFile, sector: SectorDef = SECTOR_01): World {
  if (save.format !== 'geometrica-save') throw new Error('not a Geometrica save file');
  if (save.rulesVersion !== RULES_VERSION) throw new Error(`save uses rules v${save.rulesVersion}; this build runs v${RULES_VERSION}`);
  if (save.sectorId !== sector.id) throw new Error(`save is for ${save.sectorId}, not ${sector.id}`);
  const { world } = runSession({ seed: save.seed, untilTick: save.tick, commands: save.commandLog }, sector);
  world.drainOutbox();
  return world;
}
