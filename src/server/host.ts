import { SECTOR_01 } from '../content/sector01';
import type { ClientMessage, ServerMessage } from '../shared/protocol';
import { PROTOCOL_VERSION, RULES_VERSION, TICK_HZ } from '../shared/version';
import { FIELD_GUIDE_LAYOUT } from '../sim/fieldGuide';
import { runLabOp } from '../sim/labView';
import { replay } from '../sim/session';
import { buildSnapshot } from '../sim/visibility';
import { World, type SectorDef } from '../sim/world';

const MAX_STEPS_PER_ADVANCE = 8;

/**
 * Hosts one authoritative world. Transport-agnostic: today it lives in a Web Worker,
 * later behind a WebSocket on a Node server — the message contract does not change.
 */
export class GameHost {
  private world: World;
  private speed = 1;
  private acc = 0;

  constructor(private readonly send: (m: ServerMessage) => void, sector: SectorDef = SECTOR_01) {
    this.world = new World(sector);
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
      layout: { radius: this.sector.radius, landmarks: this.sector.landmarks },
      fieldGuide: FIELD_GUIDE_LAYOUT,
    });
  }

  handle(msg: ClientMessage): void {
    switch (msg.kind) {
      case 'hello':
        this.welcome();
        this.resync();
        return;
      case 'command': {
        const r = this.world.submit(msg.command);
        this.send({ kind: 'commandResult', requestId: msg.requestId, ok: r.ok, error: r.ok ? undefined : r.error });
        // Logbook orders apply at once (even paused): show their effect straight away.
        if (r.ok && (msg.command.type === 'link' || msg.command.type === 'unlink')) {
          for (const m of this.world.drainOutbox()) this.send(m);
          this.sendSnapshot();
        }
        return;
      }
      case 'setSpeed':
        this.speed = Number.isFinite(msg.speed) ? Math.min(8, Math.max(0, msg.speed)) : 1;
        this.sendSnapshot();
        return;
      case 'requestSave':
        this.send({ kind: 'save', save: this.world.toSave() });
        return;
      case 'load':
        try {
          this.world = replay(msg.save);
          this.acc = 0;
          this.welcome();
          this.resync();
        } catch (e) {
          this.send({ kind: 'commandResult', ok: false, error: (e as Error).message });
        }
        return;
      case 'newGame':
        this.world = new World(this.sector);
        this.acc = 0;
        this.resync();
        return;
      case 'lab':
        // The force lab exists only on the dev server: a built game drops all of it.
        if (import.meta.env.DEV)
          runLabOp(msg.op, {
            world: () => this.world,
            setWorld: (w) => {
              this.world = w;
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

  /** Feed real elapsed milliseconds; runs as many fixed ticks as the speed allows. */
  advance(ms: number): void {
    if (this.speed <= 0) return;
    const stepMs = 1000 / TICK_HZ;
    this.acc += ms * this.speed;
    let steps = 0;
    while (this.acc >= stepMs && steps < MAX_STEPS_PER_ADVANCE) {
      this.world.step();
      this.acc -= stepMs;
      steps++;
    }
    if (this.acc > stepMs * MAX_STEPS_PER_ADVANCE) this.acc = 0; // never spiral
    if (steps > 0) {
      for (const m of this.world.drainOutbox()) this.send(m);
      this.sendSnapshot();
    }
  }

  private sendSnapshot(): void {
    this.send({ kind: 'snapshot', snapshot: buildSnapshot(this.world, this.speed) });
  }

  private resync(): void {
    this.world.drainOutbox();
    this.send({
      kind: 'resync',
      snapshot: buildSnapshot(this.world, this.speed),
      observations: this.world.observations,
      discoveries: this.world.discoveries,
      events: this.world.events.slice(-200),
      fieldNotes: this.world.fieldNotes,
    });
  }
}
