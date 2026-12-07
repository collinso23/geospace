// Seeds (step 11, the small pieces, Part 2): a new world nobody chose a seed for gets a fresh one the
// server picks and never sends (pillar 5); a seed the player types gives that seed's world, the same
// every time, marked custom and stated as such, and the mark is kept through saves of both kinds.

import { describe, expect, it } from 'vitest';
import { SECTOR_01 } from '../src/content/sector01';
import { GameHost } from '../src/server/host';
import type { ServerMessage } from '../src/shared/protocol';
import { MAX_SEED_LENGTH } from '../src/shared/seeds';
import { loadSnapshotSave, snapshotSave, takeSnapshot } from '../src/sim/saves';
import { replayUniverse, universeFor } from '../src/sim/session';

type Welcome = Extract<ServerMessage, { kind: 'welcome' }>;

/** A host whose fresh seeds are counted (fresh-1, fresh-2, …), and everything it sent. */
function host() {
  const sent: ServerMessage[] = [];
  let n = 0;
  const h = new GameHost((m) => sent.push(m), SECTOR_01, null, () => `fresh-${++n}`);
  return { h, sent, welcomes: () => sent.filter((m): m is Welcome => m.kind === 'welcome') };
}
const where = (w: Welcome) => w.galaxies!.map((g) => g.at);

describe('a fresh seed for a world nobody chose one for', () => {
  it('opens on one, and each new game gets another: the galaxies lie elsewhere, and no message carries it', () => {
    const { h, sent, welcomes } = host();
    h.handle({ kind: 'hello' });
    h.handle({ kind: 'newGame' });
    // The welcome goes again with a new game, since the galaxies' places come from the seed.
    expect(welcomes()).toHaveLength(2);
    const [first, second] = welcomes();
    expect(where(first)).not.toEqual(where(second));
    for (const w of welcomes()) expect(w.customSeed).toBeUndefined();
    const text = JSON.stringify(sent);
    expect(text).not.toContain('fresh-1');
    expect(text).not.toContain('fresh-2');
  });

  it('the sector’s own seed by default, so tests and scripts stay fixed', () => {
    const sent: ServerMessage[] = [];
    new GameHost((m) => sent.push(m), SECTOR_01).handle({ kind: 'newGame' });
    const w = sent.find((m): m is Welcome => m.kind === 'welcome')!;
    const fixed = universeFor(SECTOR_01);
    expect(where(w)).toEqual(fixed.galaxies.map((g) => [...g.at]));
    expect(w.customSeed).toBeUndefined();
  });
});

describe('a custom seed', () => {
  it('gives that seed’s world, the same every time, stated in the welcome', () => {
    const { h, welcomes } = host();
    h.handle({ kind: 'newGame', seed: '  test-seed ' });
    h.handle({ kind: 'newGame', seed: 'test-seed' });
    const [a, b] = welcomes();
    expect(a.customSeed).toBe('test-seed');
    expect(b.customSeed).toBe('test-seed');
    expect(where(a)).toEqual(where(b));
    // The same world: the same record after the same time.
    const x = universeFor(SECTOR_01, 'test-seed', { customSeed: true }), y = universeFor(SECTOR_01, 'test-seed', { customSeed: true });
    for (let i = 0; i < 600; i++) x.step(), y.step();
    expect(x.logHash()).toBe(y.logHash());
    expect(x.customSeed).toBe(true);
  });

  it('refuses one longer than the limit and keeps the world it has; a blank one is a fresh seed', () => {
    const { h, sent, welcomes } = host();
    h.handle({ kind: 'hello' });
    h.handle({ kind: 'newGame', seed: 'x'.repeat(MAX_SEED_LENGTH + 1) });
    expect(sent.at(-1)).toMatchObject({ kind: 'commandResult', ok: false });
    expect(welcomes()).toHaveLength(1);
    h.handle({ kind: 'newGame', seed: '   ' });
    expect(welcomes()).toHaveLength(2);
    expect(welcomes()[1].customSeed).toBeUndefined();
  });

  it('stays marked through a snapshot save and a save file; saves without the mark load unmarked', () => {
    const custom = universeFor(SECTOR_01, 'test-seed', { customSeed: true });
    for (let i = 0; i < 50; i++) custom.step();
    expect(loadSnapshotSave(snapshotSave(custom, takeSnapshot(custom))).customSeed).toBe(true);
    const file = custom.toSave();
    expect(file.customSeed).toBe(true);
    expect(replayUniverse(file).customSeed).toBe(true);
    const plain = universeFor(SECTOR_01, 'a-fresh-one');
    expect(plain.toSave().customSeed).toBeUndefined();
    expect(loadSnapshotSave(snapshotSave(plain, takeSnapshot(plain))).customSeed).toBe(false);
    const { customSeed: _gone, ...old } = file;
    expect(replayUniverse(old).customSeed).toBe(false);
  });
});
