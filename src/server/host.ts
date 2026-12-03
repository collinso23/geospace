import { SECTOR_01 } from '../content/sector01';
import { LAB_SPEEDS } from '../shared/lab';
import type { ClientMessage, SectorLayout, ServerMessage } from '../shared/protocol';
import { PROTOCOL_VERSION, RULES_VERSION, TICK_HZ } from '../shared/version';
import { FIELD_GUIDE_LAYOUT } from '../sim/fieldGuide';
import { runLabOp } from '../sim/labView';
import { replayUniverse, universeFor } from '../sim/session';
import { Universe } from '../sim/universe';
import { buildUniverseSnapshot } from '../sim/visibility';
import type { SectorDef, World } from '../sim/world';

const MAX_STEPS_PER_ADVANCE = 8;
/** The fastest a world may run: the game's worlds, and a lab world (dev only). */
const MAX_SPEED = 8;
const LAB_MAX_SPEED = Math.max(...LAB_SPEEDS);

/** What a player is told of a galaxy's layout: never the rim's edge (build order step 10a), which ships find by going there. The lab sends its own. */
function layoutOf(w: World): SectorLayout {
  return { radius: w.sector.radius, ...(Number.isFinite(w.laws.c) ? { lightSpeed: w.laws.c } : {}), gravity: w.laws.G, landmarks: w.sector.landmarks };
}

/**
 * Hosts one authoritative universe: its galaxies on one clock (build order step 10c), the force lab
 * one world alone. Transport-agnostic: today it lives in a Web Worker, later behind a WebSocket on a
 * Node server — the message contract does not change.
 */
export class GameHost {
  private universe: Universe;
  private speed = 1;
  private acc = 0;

  constructor(private readonly send: (m: ServerMessage) => void, sector: SectorDef = SECTOR_01) {
    this.universe = universeFor(sector);
  }

  /** The galaxy the player starts in (its layout is the one sent). */
  private get world(): World {
    return this.universe.home;
  }

  /** The sector follows the world: loading a save may switch it. */
  private get sector(): SectorDef {
    return this.world.sector;
  }

  private welcome(): void {
    this.send({
      kind: 'welcome',
      rulesVersion: RULES_VERSION,
      protocolVersion: PROTOCOL_VERSION,
      sectorId: this.sector.id,
      sectorName: this.sector.name,
      tickHz: TICK_HZ,
      layout: layoutOf(this.world),
      fieldGuide: FIELD_GUIDE_LAYOUT,
      // Every galaxy and where it lies (build order step 10c): public, as the landmarks are.
      galaxies: this.universe.galaxies.map((g) => ({ id: g.world.sector.id, name: g.world.sector.name, at: [...g.at], layout: layoutOf(g.world) })),
    });
  }

  handle(msg: ClientMessage): void {
    switch (msg.kind) {
      case 'hello':
        this.welcome();
        this.resync();
        return;
      case 'command': {
        const r = this.universe.submit(msg.command);
        this.send({ kind: 'commandResult', requestId: msg.requestId, ok: r.ok, error: r.ok ? undefined : r.error });
        // Logbook orders apply at once (even paused): show their effect straight away.
        if (r.ok && (msg.command.type === 'link' || msg.command.type === 'unlink')) {
          for (const m of this.universe.drainOutbox()) this.send(m);
          this.sendSnapshot();
        }
        return;
      }
      case 'setSpeed':
        this.speed = Number.isFinite(msg.speed) ? Math.min(this.maxSpeed(), Math.max(0, msg.speed)) : 1;
        this.sendSnapshot();
        return;
      case 'requestSave':
        this.send({ kind: 'save', save: this.universe.toSave() });
        return;
      case 'load':
        try {
          this.universe = replayUniverse(msg.save);
          this.acc = 0;
          this.speed = Math.min(this.speed, this.maxSpeed());
          this.welcome();
          this.resync();
        } catch (e) {
          this.send({ kind: 'commandResult', ok: false, error: (e as Error).message });
        }
        return;
      case 'newGame':
        this.universe = universeFor(this.sector);
        this.acc = 0;
        this.speed = Math.min(this.speed, this.maxSpeed());
        this.resync();
        return;
      case 'lab':
        // The force lab exists only on the dev server: a built game drops all of it.
        if (import.meta.env.DEV)
          runLabOp(msg.op, {
            world: () => this.world,
            setWorld: (w) => {
              this.universe = Universe.single(w);
              this.acc = 0;
            },
            send: this.send,
            restart: () => {
              this.welcome();
              this.resync();
            },
            snapshot: () => this.sendSnapshot(),
          });
        return;
    }
  }

  /** A lab world (only the dev server makes one) may run faster than the game. */
  private maxSpeed(): number {
    return import.meta.env.DEV && this.world.sector.lab ? LAB_MAX_SPEED : MAX_SPEED;
  }

  /** Feed real elapsed milliseconds; runs as many fixed ticks as the speed allows. */
  advance(ms: number): void {
    if (this.speed <= 0) return;
    const stepMs = 1000 / TICK_HZ;
    this.acc += ms * this.speed;
    // Room for a late interval at the lab's speeds; the game's (8× and under) keep the plain cap.
    const cap = Math.max(MAX_STEPS_PER_ADVANCE, Math.ceil(this.speed * 0.4));
    let steps = 0;
    while (this.acc >= stepMs && steps < cap) {
      this.universe.step();
      this.acc -= stepMs;
      steps++;
    }
    if (this.acc > stepMs * cap) this.acc = 0; // never spiral
    if (steps > 0) {
      for (const m of this.universe.drainOutbox()) this.send(m);
      this.sendSnapshot();
    }
  }

  private sendSnapshot(): void {
    this.send({ kind: 'snapshot', snapshot: buildUniverseSnapshot(this.universe, this.speed) });
  }

  private resync(): void {
    this.universe.drainOutbox();
    this.send({
      kind: 'resync',
      snapshot: buildUniverseSnapshot(this.universe, this.speed),
      observations: this.world.observations,
      soundings: this.world.soundings,
      rimSoundings: this.world.rimSoundings,
      discoveries: this.world.discoveries,
      events: this.world.events.slice(-200),
      fieldNotes: this.world.fieldNotes,
    });
  }
}
