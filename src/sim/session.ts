import { sectorById } from '../content/sector01';
import type { Command, SaveFile, ServerMessage } from '../shared/protocol';
import { RULES_VERSION } from '../shared/version';
import { buildSnapshot } from './visibility';
import { World, type SectorDef } from './world';

export interface SessionScript {
  /** Which sector to play; defaults to the live sector. Scripted tests use 'fixture-01'. */
  sectorId?: string;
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
export function runSession(script: SessionScript, sector?: SectorDef, snapshotEvery = 0): SessionResult {
  const s = sector ?? sectorById(script.sectorId ?? 'sector-01');
  const world = new World(s, script.seed ?? s.seed);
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

/** Rebuild a world from a save by replaying its command log. The save names its own sector. */
export function replay(save: SaveFile): World {
  if (save.format !== 'geometrica-save') throw new Error('not a Geometrica save file');
  if (save.rulesVersion !== RULES_VERSION)
    throw new Error(`That world was played under rules v${save.rulesVersion}; this build plays v${RULES_VERSION}, so it can't be replayed`);
  const sector = sectorById(save.sectorId);
  const { world } = runSession({ seed: save.seed, untilTick: save.tick, commands: save.commandLog }, sector);
  world.drainOutbox();
  return world;
}
