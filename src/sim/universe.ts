import type { Command, SaveFile, ServerMessage, Vec3 } from '../shared/protocol';
import { RULES_VERSION } from '../shared/version';
import { PlayerRecord } from './record';
import { forkRng, hashString } from './rng';
import { cos, sin } from './math/strict';
import { World, type SectorDef } from './world';

/**
 * The universe's numbers (build order step 10c): galaxies sit `gap` apart rim to rim (Part 0: a
 * trip of about 11 minutes for a Mothership of 1,500 with a light partner).
 */
export const UNIVERSE = { gap: 30000 } as const;

/** A galaxy: its world, and where its centre sits in the universe. */
export interface Galaxy {
  world: World;
  at: Vec3;
}

/**
 * The universe (build order step 10c): its galaxies, each its own `World` (gravity stays inside a
 * galaxy, decision 7), on one clock, and the player's own record, which spans them. A galaxy with
 * none of the player's units sleeps (when `sleep` is on) and catches up when one arrives: it runs
 * the ticks it missed, exactly as it would have run them live, so nothing depends on when it woke.
 * Orders go to the galaxy that holds the unit they name, at once, wherever it is (a world rule:
 * the player has no place in the sim).
 */
export class Universe {
  tick: number;

  private constructor(
    readonly galaxies: Galaxy[],
    readonly player: PlayerRecord,
    readonly seed: string,
    /** Whether a galaxy with none of the player's units sleeps (point 12: built to change). */
    readonly settings: { sleep: boolean },
  ) {
    this.tick = galaxies[0].world.tick;
    player.find = (id) => {
      for (const g of this.galaxies) {
        const an = g.world.anomaly(id);
        if (an) return an;
      }
      return undefined;
    };
  }

  /**
   * Galaxies from their sectors, the first at the centre of the universe with the universe's seed,
   * each other one its own seed and a place the seed gives, UNIVERSE.gap beyond the first's rim.
   */
  static of(sectors: SectorDef[], seed: string, opts: { sleep?: boolean } = {}): Universe {
    const player = new PlayerRecord();
    const rng = forkRng(seed, 'galaxies');
    const worlds = sectors.map((s, i) => new World(s, i === 0 ? seed : `${seed}/${s.id}`, player));
    const galaxies = worlds.map((world, i): Galaxy => {
      if (i === 0) return { world, at: [0, 0, 0] };
      // A direction from the seed, uniform over the sky; rim to rim, the gap.
      const u = rng.range(-1, 1), th = rng.range(0, 2 * Math.PI), s = Math.sqrt(1 - u * u);
      const far = worlds[0].edge + UNIVERSE.gap + world.edge;
      return { world, at: [far * s * cos(th), far * u, far * s * sin(th)] };
    });
    return new Universe(galaxies, player, seed, { sleep: opts.sleep ?? true });
  }

  /** One world as a universe of one galaxy (the force lab, the test fixtures): it never sleeps. */
  static single(world: World): Universe {
    return new Universe([{ world, at: [0, 0, 0] }], world.player, world.seed, { sleep: false });
  }

  /** The galaxy the player starts in. */
  get home(): World {
    return this.galaxies[0].world;
  }

  /** A galaxy runs live while it holds any of the player's units, or always with sleeping off. */
  awake(w: World): boolean {
    return !this.settings.sleep || w.units.length > 0;
  }

  /** A sleeping galaxy runs the ticks it missed, as it would have run them live. */
  catchUp(w: World): void {
    while (w.tick < this.tick) w.step();
  }

  /** One tick: every galaxy that is awake, in a fixed order. */
  step(): void {
    for (const g of this.galaxies) {
      if (!this.awake(g.world)) continue;
      this.catchUp(g.world);
      g.world.step();
    }
    this.tick++;
  }

  /** The galaxy an order belongs to: the one holding the unit it names, or the sighting; else the first. */
  galaxyOf(cmd: Command): World {
    const unit = 'unitId' in cmd ? cmd.unitId : 'unitIds' in cmd && Array.isArray(cmd.unitIds) ? cmd.unitIds[0] : undefined;
    if (unit !== undefined) return this.galaxies.find((g) => g.world.unit(unit))?.world ?? this.home;
    if ('anomalyId' in cmd) return this.galaxies.find((g) => g.world.anomaly(cmd.anomalyId))?.world ?? this.home;
    return this.home;
  }

  submit(cmd: Command): { ok: true } | { ok: false; error: string } {
    const w = this.galaxyOf(cmd);
    this.catchUp(w);
    return w.submit(cmd);
  }

  /** What is to be sent to the player: one outbox for every galaxy. */
  drainOutbox(): ServerMessage[] {
    return this.home.drainOutbox();
  }

  toSave(): SaveFile {
    return {
      format: 'geometrica-save',
      rulesVersion: RULES_VERSION,
      sectorId: this.home.sector.id,
      seed: this.seed,
      tick: this.tick,
      commandLog: this.player.commandLog.map((c) => ({ tick: c.tick, command: c.command })),
    };
  }

  /** The honest record's fingerprint: the first galaxy's alone, or every galaxy's together. */
  logHash(): string {
    if (this.galaxies.length === 1) return this.home.logHash();
    return hashString(this.galaxies.map((g) => g.world.logHash()).join('|')).toString(16).padStart(8, '0');
  }
}
