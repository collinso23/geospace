// Saves as snapshots, with the fingerprint chain (build order step 10c, Part 6). A snapshot is the
// universe whole at one tick, read back exactly: restored and run on, it matches the universe run
// straight through, state for state and hash for hash. A save is a snapshot plus the orders since;
// a save changed since it was made, or a past changed under its fingerprints, is refused. The server
// keeps the saves: no message to a client ever carries one (pillar 5).

import { describe, expect, it } from 'vitest';
import { SECTOR_01 } from '../src/content/sector01';
import { GameHost } from '../src/server/host';
import type { Command, SaveFile, ServerMessage, Vec3 } from '../src/shared/protocol';
import { SNAPSHOTS, loadSnapshotSave, memorySaveStore, snapshotSave, takeSnapshot } from '../src/sim/saves';
import { scenarioSector } from '../src/sim/scenario';
import { replayUniverse, runSession, universeFor } from '../src/sim/session';
import { freezeUniverse, thawUniverse } from '../src/sim/snapshot';
import { CHAIN, Universe } from '../src/sim/universe';
import { buildUniverseSnapshot } from '../src/sim/visibility';

/** A busy player, the same for every copy: every 30 s, work on what is found, else follow the strongest bearing. */
function play(u: Universe): void {
  if (u.tick % 300 !== 0) return;
  const v = buildUniverseSnapshot(u, 1);
  const live = v.anomalies.filter((a) => a.state !== 'faded' && a.state !== 'left' && a.galaxy === 'sector-01');
  if (live.length) {
    const a = live[(u.tick / 300) % live.length];
    const orders: Command[] = [
      { type: 'scan', unitId: 'wf-1', anomalyId: a.id, depth: 'deep' },
      { type: 'probe', unitId: 'fp-1', anomalyId: a.id },
      { type: 'projectionScan', unitIds: ['ps-1', 'ps-2'], anomalyId: a.id, depth: 'quick' },
      { type: 'weigh', unitId: 'gm-1', anomalyId: a.id },
    ];
    for (const cmd of orders) u.submit(cmd);
  } else {
    const s = [...v.signals].sort((x, y) => y.strength - x.strength)[0];
    const wf = v.units.find((x) => x.id === 'wf-1')!;
    if (s) u.submit({ type: 'move', unitIds: ['wf-1', 'ms-1', 'tnd-1'], target: wf.pos.map((x, i) => Math.round(x + s.bearing[i] * 500)) as Vec3 });
  }
}

const runTo = (u: Universe, tick: number) => {
  while (u.tick < tick) {
    play(u);
    u.step();
  }
};

describe('snapshots', () => {
  it('a universe read back from its snapshot runs on exactly as the one run straight through', () => {
    const u = universeFor(SECTOR_01);
    for (const mark of [600, 2400, 4800]) {
      runTo(u, mark);
      const text = freezeUniverse(u);
      const b = thawUniverse(text);
      expect(freezeUniverse(b)).toBe(text);
      runTo(u, mark + 600);
      runTo(b, mark + 600);
      expect(b.logHash()).toBe(u.logHash());
      expect(freezeUniverse(b)).toBe(freezeUniverse(u));
    }
    // It was busy: readings taken, sightings found in both galaxies' worth of play.
    expect(u.player.observations.length).toBeGreaterThan(5);
  });

  it('a crossing caught in the gap carries on exactly: the pair, its fleet, its plan', () => {
    const laws = { G: 1, massScale: 0.15, c: 100 };
    const tess = { generator: 'mirrorShape', params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 }, radius: 24 };
    const g1 = { ...scenarioSector({ name: 'one', laws, edge: 3500, anomalies: [{ id: 'an', ...tess, pos: [0, 0, 0], negative: true }], units: [{ id: 'ms-1', kind: 'mothership', pos: [-150, 0, 40] }, { id: 'd0', kind: 'parallax_scout', pos: [-150, 0, 40] }] }), id: 'g1', name: 'one' };
    const g2 = { ...scenarioSector({ name: 'two', laws, edge: 3500, anomalies: [], units: [] }), id: 'g2', name: 'two', idPrefix: 'g2-' };
    const u = Universe.of([g1, g2], 'cross', { toward: [1, 0, 0] });
    u.galaxies[0].world.unit('d0')!.dockedIn = 'ms-1';
    u.step();
    const an = u.galaxies[0].world.anomaly('an')!;
    an.life = an.lifeMax = Infinity;
    an.evidence = { ...an.evidence, mass: { value: an.mass, sigma: 5, orbits: 0, observationId: 'o', confidence: 1, grade: 'good', reasons: [] } };
    expect(u.submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [0, 0, 0], galaxy: 'g2' })).toMatchObject({ ok: true });
    // Read back before the order has applied: its plan waits with it.
    const pending = thawUniverse(freezeUniverse(u));
    while (!u.galaxy('g1')!.gap!.unit('ms-1')) u.step();
    for (let t = 0; t < 600; t++) u.step();
    const b = thawUniverse(freezeUniverse(u));
    const where = (x: Universe) => x.worlds().find((w) => w.unit('ms-1'))!;
    while (where(u).unit('ms-1')!.order) {
      u.step();
      b.step();
    }
    expect(where(u).sector.id).toBe('g2');
    expect(freezeUniverse(b)).toBe(freezeUniverse(u));
    while (pending.tick < u.tick) pending.step();
    expect(freezeUniverse(pending)).toBe(freezeUniverse(u));
  });

  it('a save is a snapshot and the orders since; loading it picks the world up where it was saved', () => {
    const u = universeFor(SECTOR_01);
    runTo(u, 1200);
    const snap = takeSnapshot(u);
    runTo(u, 1200 + SNAPSHOTS.every - 300);
    const save = JSON.parse(JSON.stringify(snapshotSave(u, snap)));
    expect(save.since.length).toBeGreaterThan(0);
    expect(save.since.length).toBe(u.player.commandLog.length - snap.orders);
    const b = loadSnapshotSave(save);
    expect(b.tick).toBe(u.tick);
    // Messages not yet sent aren't the world: loading leaves none.
    u.drainOutbox();
    expect(freezeUniverse(b)).toBe(freezeUniverse(u));
    runTo(u, u.tick + 900);
    runTo(b, b.tick + 900);
    expect(freezeUniverse(b)).toBe(freezeUniverse(u));
  });

  it('refuses a save changed since it was made, and one whose past was changed', () => {
    const u = universeFor(SECTOR_01);
    runTo(u, CHAIN.every - 300);
    const snap = takeSnapshot(u);
    runTo(u, CHAIN.every + 300);
    const save = snapshotSave(u, snap);
    expect(save.chain.map((l) => l.tick)).toEqual([CHAIN.every]);
    // A hidden fact changed in the state: the seal no longer holds.
    const heavier = { ...save, snapshot: { ...snap, state: snap.state.replace(/"mass":(\d)/, '"mass":9$1') } };
    expect(heavier.snapshot.state).not.toBe(snap.state);
    expect(() => loadSnapshotSave(heavier)).toThrow('changed since it was made');
    // An order since the snapshot taken out: the link after it no longer matches.
    const fewer = structuredClone(save);
    expect(fewer.since.length).toBeGreaterThan(0);
    fewer.since = fewer.since.slice(1);
    expect(() => loadSnapshotSave(fewer)).toThrow(`fingerprints stop matching at tick ${CHAIN.every}`);
    // As it was, it loads.
    expect(loadSnapshotSave(save).tick).toBe(u.tick);
    // From another build's rules: never picked up.
    expect(() => loadSnapshotSave({ ...save, rulesVersion: save.rulesVersion - 1 })).toThrow('rules v');
  });

  // Long: about 14 s alone, past 20 s when another program loads the machine (operator, 2026-12-14: 40 s).
  it('the fingerprint chain: a link every five minutes of play, and a changed past breaks every link after it', () => {
    const u = universeFor(SECTOR_01);
    runTo(u, 4 * CHAIN.every + 100);
    expect(u.chain.map((l) => l.tick)).toEqual([1, 2, 3, 4].map((k) => k * CHAIN.every));
    const save: SaveFile = JSON.parse(JSON.stringify(u.toSave()));
    // Replayed as it was: the same chain, link for link.
    expect(replayUniverse(save).chain).toEqual(u.chain);
    // One early order changed: refused, from the first link after it.
    const changed: SaveFile = structuredClone(save);
    const i = changed.commandLog.findIndex((c) => c.tick > CHAIN.every && c.tick < 2 * CHAIN.every);
    expect(i).toBeGreaterThanOrEqual(0);
    changed.commandLog.splice(i, 1);
    expect(() => replayUniverse(changed)).toThrow(`fingerprints stop matching at tick ${2 * CHAIN.every}`);
    // Every link from there on differs; those before it stand.
    const again = runSession({ seed: changed.seed, untilTick: changed.tick, commands: changed.commandLog }, SECTOR_01).universe.chain;
    expect(again[0]).toEqual(u.chain[0]);
    for (let k = 1; k < u.chain.length; k++) expect(again[k].fingerprint).not.toBe(u.chain[k].fingerprint);
  }, 40_000);

  it('the server keeps the saves: saved and loaded by slot, and nothing hidden ever reaches the client', async () => {
    const sent: ServerMessage[] = [];
    const store = memorySaveStore();
    const host = new GameHost((m) => sent.push(m), SECTOR_01, store);
    host.handle({ kind: 'hello' });
    host.handle({ kind: 'saveSlot', slot: 'auto' });
    await new Promise((r) => setTimeout(r, 0));
    expect(sent.at(-1)).toEqual({ kind: 'slotSaved', slot: 'auto', ok: true, skipped: true });
    host.handle({ kind: 'command', command: { type: 'move', unitIds: ['wf-1'], target: [0, 0, 300] } });
    host.advance(10_000);
    host.handle({ kind: 'saveSlot', slot: 'browser' });
    await new Promise((r) => setTimeout(r, 0));
    const saved = sent.at(-1);
    expect(saved).toMatchObject({ kind: 'slotSaved', slot: 'browser', ok: true });
    host.handle({ kind: 'listSlots' });
    await new Promise((r) => setTimeout(r, 0));
    expect(sent.at(-1)).toMatchObject({ kind: 'slots', slots: { browser: { tick: (saved as { tick: number }).tick } } });
    host.advance(10_000);
    sent.length = 0;
    host.handle({ kind: 'loadSlot', slot: 'browser' });
    await new Promise((r) => setTimeout(r, 0));
    expect(sent[0].kind).toBe('welcome');
    const resync = sent.find((m) => m.kind === 'resync');
    expect(resync?.kind === 'resync' && resync.snapshot.tick).toBe((saved as { tick: number }).tick);
    host.handle({ kind: 'loadSlot', slot: 'auto' });
    await new Promise((r) => setTimeout(r, 0));
    expect(sent.at(-1)).toEqual({ kind: 'commandResult', ok: false, error: 'There is no autosave.' });
    // No message carries a snapshot: no class names, no weights.
    for (const m of sent) expect(JSON.stringify(m)).not.toMatch(/"\$c":|"mass":/);
  });
});
