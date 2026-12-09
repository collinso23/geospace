// After the step 10 playtest (Part 2, no rules change): opening the game picks up its autosave, so a
// reload or a crash loses nothing; a second tab hears that the game is open already; an agent saves,
// loads and starts worlds itself, and hears a crossing ride's plan at once; a rim sounding heading out
// says nowhere it will stop.

import { describe, expect, it } from 'vitest';
import { SECTOR_01 } from '../src/content/sector01';
import { GameHost } from '../src/server/host';
import type { ClientMessage, ServerMessage } from '../src/shared/protocol';
import { installAgentApi } from '../src/client/agentApi';
import type { Transport } from '../src/client/net';
import { ClientStore } from '../src/client/store';
import { anotherTabPlaying, broadcastPlay } from '../src/client/watch';
import { memorySaveStore, type SaveStore } from '../src/sim/saves';
import { buildSnapshot } from '../src/sim/visibility';
import { World } from '../src/sim/world';
import { scenarioSector } from '../src/sim/scenario';

const tick = () => new Promise((r) => setTimeout(r, 0));
const resyncTick = (sent: ServerMessage[]) => {
  const r = sent.filter((m) => m.kind === 'resync').at(-1);
  return r?.kind === 'resync' ? r.snapshot.tick : null;
};

/** A world played a while and autosaved into `store`. */
async function autosaved(store: SaveStore): Promise<number> {
  const sent: ServerMessage[] = [];
  const host = new GameHost((m) => sent.push(m), SECTOR_01, store);
  host.handle({ kind: 'hello' });
  host.handle({ kind: 'command', command: { type: 'move', unitIds: ['wf-1'], target: [0, 0, 300] } });
  host.advance(20_000);
  host.handle({ kind: 'saveSlot', slot: 'auto' });
  await tick();
  const saved = sent.at(-1);
  expect(saved).toMatchObject({ kind: 'slotSaved', slot: 'auto', ok: true });
  return saved?.kind === 'slotSaved' ? saved.tick! : -1;
}

describe('opening the game', () => {
  it('picks up the autosave, at its tick', async () => {
    const store = memorySaveStore();
    const at = await autosaved(store);
    expect(at).toBeGreaterThan(0);
    const sent: ServerMessage[] = [];
    const host = new GameHost((m) => sent.push(m), SECTOR_01, store);
    host.handle({ kind: 'hello', resume: true });
    await tick();
    expect(sent.map((m) => m.kind)).toEqual(['welcome', 'resync']);
    expect(resyncTick(sent)).toBe(at);
  });

  it('with no autosave, a new world, and nothing said', async () => {
    const sent: ServerMessage[] = [];
    new GameHost((m) => sent.push(m), SECTOR_01, memorySaveStore()).handle({ kind: 'hello', resume: true });
    await tick();
    expect(sent.map((m) => m.kind)).toEqual(['welcome', 'resync']);
    expect(resyncTick(sent)).toBe(0);
  });

  it('with an autosave from older rules, a new world, saying why', async () => {
    const store = memorySaveStore();
    await autosaved(store);
    const old = (await store.get('auto'))!;
    await store.put('auto', { ...old, rulesVersion: old.rulesVersion - 1 });
    const sent: ServerMessage[] = [];
    new GameHost((m) => sent.push(m), SECTOR_01, store).handle({ kind: 'hello', resume: true });
    await tick();
    expect(resyncTick(sent)).toBe(0);
    const said = sent.find((m) => m.kind === 'commandResult');
    expect(said?.kind === 'commandResult' && said.error).toMatch(/^A new world has started: the autosave couldn't be picked up\. That world was played under rules v\d+/);
  });

  it('a tab opening the game hears whether another tab plays it already (the lab doesn’t count)', async () => {
    const store = new ClientStore();
    const transport: Transport = { send: () => {}, onMessage: () => {} };
    expect(await anotherTabPlaying(100, 'new')).toBe(false);
    const lab = broadcastPlay(store, transport, () => null, false, 'lab');
    expect(await anotherTabPlaying(100, 'new')).toBe(false);
    lab();
    const game = broadcastPlay(store, transport, () => null, true, 'old');
    expect(await anotherTabPlaying(100, 'new')).toBe(true);
    // A tab doesn't answer its own question.
    expect(await anotherTabPlaying(100, 'old')).toBe(false);
    game();
  });
});

describe('an agent manages its own world', () => {
  it('saves, lists, loads and starts worlds through window.geometrica', async () => {
    const listeners: ((m: ServerMessage) => void)[] = [];
    const host = new GameHost((m) => listeners.forEach((l) => l(m)), SECTOR_01, memorySaveStore());
    const store = new ClientStore();
    listeners.push((m) => store.apply(m));
    const send = (m: ClientMessage) => host.handle(m);
    const g = globalThis as unknown as { window?: unknown; geometrica?: Record<string, (...a: unknown[]) => Promise<unknown>> };
    const hadWindow = 'window' in g;
    if (!hadWindow) g.window = g;
    try {
      installAgentApi({ store, send, issue: async () => ({ ok: true }), plate: () => null });
      const api = (g.window as typeof g).geometrica!;
      send({ kind: 'hello' });
      host.handle({ kind: 'command', command: { type: 'move', unitIds: ['wf-1'], target: [0, 0, 300] } });
      host.advance(5_000);
      const saved = (await api.save()) as { ok: boolean; tick: number };
      expect(saved).toMatchObject({ ok: true });
      expect(await api.slots()).toMatchObject({ browser: { tick: saved.tick } });
      expect(await api.newGame()).toEqual({ ok: true, tick: 0 });
      expect(await api.load()).toEqual({ ok: true, tick: saved.tick });
      expect(await api.load('auto')).toEqual({ ok: false, error: 'There is no autosave.' });
    } finally {
      if (!hadWindow) delete g.window;
    }
  });

  it('in a watching tab, is refused saves, loads and new worlds at once, and sends nothing', async () => {
    const g = globalThis as unknown as { window?: unknown; geometrica?: Record<string, (...a: unknown[]) => Promise<unknown>> };
    const hadWindow = 'window' in g;
    if (!hadWindow) g.window = g;
    try {
      const sent: ClientMessage[] = [];
      installAgentApi({ store: new ClientStore(), send: (m) => void sent.push(m), issue: async () => ({ ok: false }), plate: () => null, watching: true });
      const api = (g.window as typeof g).geometrica!;
      for (const call of [api.save, api.load, api.slots, api.newGame]) expect(await call()).toEqual({ ok: false, error: 'Watching: this tab only reads. Saves, loads and new worlds belong to the tab being watched.' });
      expect(sent).toEqual([]);
    } finally {
      if (!hadWindow) delete g.window;
    }
  });

  it('hears a crossing ride’s whole plan on its order’s result', async () => {
    // The crossing test's own setup is long; here the universe's answer is enough: a note on an accepted crossing ride.
    const { scenarioUniverse } = await import('../src/sim/scenario');
    const fs = await import('node:fs');
    const path = await import('node:path');
    const s = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../lab/scenarios/cross.json'), 'utf8'));
    const ride = s.commands.find((c: { command: { type: string } }) => c.command.type === 'ride');
    s.commands = s.commands.filter((c: unknown) => c !== ride);
    const u = scenarioUniverse(s);
    for (let t = 0; t < ride.tick; t++) u.step();
    const r = u.submit(ride.command);
    expect(r.ok && r.note).toMatch(/^Mothership: to ride Anomaly α to the point chosen in Galaxy 2 · force lab · cross, across the gap\. Holding the gap across takes about \d+% of its charge\./);
  });
});

describe('a rim sounding heading out', () => {
  it('says nowhere it will stop until it has felt the rim', () => {
    const w = new World(scenarioSector({ name: 'rim-view', laws: { G: 1, massScale: 0.15, c: 100 }, edge: 500, anomalies: [], units: [{ id: 'gm-1', kind: 'gravimeter', pos: [0, 0, 0] }] }));
    w.step();
    expect(w.submit({ type: 'soundRim', unitId: 'gm-1', direction: [1, 0, 0] })).toEqual({ ok: true });
    w.step();
    const out = buildSnapshot(w, 1).units.find((x) => x.id === 'gm-1')!.order!;
    expect(out).toMatchObject({ type: 'soundRim' });
    expect(out.target).toBeUndefined();
    expect(out.restAt).toBeUndefined();
    for (let t = 0; t < 600 && w.unit('gm-1')!.order?.type === 'soundRim' && (w.unit('gm-1')!.order as { contact?: number }).contact === undefined; t++) w.step();
    const there = buildSnapshot(w, 1).units.find((x) => x.id === 'gm-1')!.order!;
    expect(there.restAt?.[0]).toBeLessThan(500);
  });
});
