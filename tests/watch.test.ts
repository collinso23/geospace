// Watching (a dev tool, 2026-12-03): a second tab shows the world another tab is playing, live and
// read-only. The playing tab passes on what its world says, and catches a watcher up from its own
// store; the watcher sees exactly what the player's client sees, follows its camera, and gives no orders.

import { describe, expect, it } from 'vitest';
import { GameHost } from '../src/server/host';
import { SECTOR_01 } from '../src/content/sector01';
import type { ClientMessage, ServerMessage } from '../src/shared/protocol';
import type { Transport } from '../src/client/net';
import { ClientStore } from '../src/client/store';
import { WatchTransport, broadcastPlay, catchUp, type Pose } from '../src/client/watch';

/** A game tab's link to a world run here: what the host sends reaches the tab's listeners. */
function playing() {
  const listeners: ((m: ServerMessage) => void)[] = [];
  const host = new GameHost((m) => listeners.forEach((l) => l(m)), SECTOR_01);
  const transport: Transport = { send: (m: ClientMessage) => host.handle(m), onMessage: (cb) => void listeners.push(cb) };
  const store = new ClientStore();
  transport.onMessage((m) => store.apply(m));
  return { host, transport, store };
}

const until = async (ok: () => boolean, ms = 3000) => {
  const t0 = Date.now();
  while (!ok() && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 20));
  return ok();
};

describe('watching another tab', () => {
  it('a watcher is caught up, then sees the same world as it moves, and the player’s camera', async () => {
    const game = playing();
    const pose: Pose = { galaxy: 'sector-01', target: [10, 0, 5], distance: 170, yaw: 0.9, pitch: 0.4, selection: ['wf-1'], anomaly: null };
    const stop = broadcastPlay(game.store, game.transport, () => pose);
    game.transport.send({ kind: 'hello' });
    game.transport.send({ kind: 'command', command: { type: 'move', unitIds: ['wf-1'], target: [0, 0, 300] } });
    game.host.advance(3000);
    const watcher = new WatchTransport();
    const seen = new ClientStore();
    watcher.onMessage((m) => seen.apply(m));
    watcher.send({ kind: 'hello' });
    try {
      expect(await until(() => watcher.watching && seen.latest !== null)).toBe(true);
      expect(seen.sectorId).toBe('sector-01');
      expect(seen.galaxies.map((g) => g.id)).toEqual(game.store.galaxies.map((g) => g.id));
      expect(seen.latest).toEqual(game.store.latest);
      // The world moves on: the watcher sees each tick as the player's client does.
      game.host.advance(2000);
      expect(await until(() => seen.latest?.tick === game.store.latest?.tick)).toBe(true);
      expect(seen.latest).toEqual(game.store.latest);
      expect(seen.events).toEqual(game.store.events);
      expect(await until(() => watcher.pose !== null)).toBe(true);
      expect(watcher.pose).toEqual(pose);
      // It gives no orders: nothing it sends reaches the world.
      const before = game.host;
      watcher.send({ kind: 'command', command: { type: 'stop', unitIds: ['wf-1'] } });
      expect(game.host).toBe(before);
      // The game tab goes: the watcher says so, and waits for another.
      let gone = false;
      watcher.onSource = (w) => (gone = !w);
      stop();
      expect(await until(() => gone)).toBe(true);
      expect(watcher.watching).toBe(false);
    } finally {
      stop();
      watcher.close();
    }
  });

  it('catching up is the welcome and the state so far, as the player’s store holds them', () => {
    const game = playing();
    expect(catchUp(game.store)).toBeNull();
    game.transport.send({ kind: 'hello' });
    const c = catchUp(game.store)!;
    expect(c.welcome).toBe(game.store.welcomed);
    expect(c.resync).toMatchObject({ kind: 'resync', snapshot: game.store.latest });
  });
});
