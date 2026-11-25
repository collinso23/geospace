// Nullspace in the game (build order step 9b): a hidden sighting sends the player nothing (pillar 5).
// Its push is felt, honestly; its id, its layer's name, its count and any trace of it in a message,
// a snapshot, a refusal or a save are not.

import { describe, expect, it } from 'vitest';
import { SECTOR_01 } from '../src/content/sector01';
import type { Command, ServerMessage, Snapshot, Vec3 } from '../src/shared/protocol';
import { dist3, dot3, norm3, sub3 } from '../src/sim/math/vec';
import { buildSnapshot } from '../src/sim/visibility';
import { World, type SectorDef } from '../src/sim/world';

/** The game's sector, with its hidden sighting there from the start (the game's first comes minutes in). */
const sector: SectorDef = { ...SECTOR_01, nullLife: { ...SECTOR_01.nullLife!, startAlive: 1, minAlive: 1 } };
const FLEET = SECTOR_01.units.map((u) => u.id);

/** Six minutes of play: the fleet goes to the nearest visible sighting, scans and weighs it, then visits the hidden one's place. */
function play(seed: string) {
  const w = new World(sector, seed);
  const hidden = w.anomalies.find((a) => a.def.layer === 'null')!;
  const messages: ServerMessage[] = [];
  const snapshots: Snapshot[] = [];
  /** Where each unfound visible sighting was at each snapshot (the truth a faint signal points at). */
  const unfound: Vec3[][] = [];
  const order = (c: Command) => expect(w.submit(c)).toEqual({ ok: true });
  let target: string | null = null;
  let worked = false;
  for (let i = 0; i < 3600; i++) {
    if (i === 1) {
      const near = w.anomalies.filter((a) => a.def.layer !== 'null').sort((a, b) => dist3(a.pos, [0, 0, 0]) - dist3(b.pos, [0, 0, 0]))[0];
      target = near.def.id;
      order({ type: 'move', unitIds: FLEET, target: near.pos.map((x) => x * 0.8) as [number, number, number] });
    }
    const t = target ? w.anomaly(target) : undefined;
    if (t?.detected && !t.faded && !worked) {
      worked = true;
      order({ type: 'scan', unitId: 'wf-1', anomalyId: t.def.id });
      order({ type: 'weigh', unitId: 'gm-1', anomalyId: t.def.id });
      order({ type: 'probe', unitId: 'fp-1', anomalyId: t.def.id });
    }
    // Then the Anchor and the Tender go where the hidden one is: nothing there to find.
    if (i === 2400 && !hidden.faded) order({ type: 'move', unitIds: ['anc-1', 'tnd-1'], target: hidden.pos.map((x) => x * 0.98) as [number, number, number] });
    // And the Gravimeter senses the pull near it: an honest reading, which names nothing hidden.
    if (i === 2600 && !hidden.faded) order({ type: 'sense', unitId: 'gm-1', target: hidden.pos.map((x) => x * 0.9) as [number, number, number] });
    w.step();
    messages.push(...w.drainOutbox());
    if (i % 50 === 0) {
      snapshots.push(buildSnapshot(w, 1));
      unfound.push(w.anomalies.filter((a) => a.def.layer !== 'null' && !a.detected && !a.faded).map((a) => [...a.pos] as Vec3));
    }
  }
  return { w, hidden, messages, snapshots, unfound };
}

describe('a hidden Nullspace sighting in the game', () => {
  const { w, hidden, messages, snapshots, unfound } = play('hidden-1');
  const sent = JSON.stringify({ messages, snapshots });

  it('is there, and pushes, but is never found', () => {
    expect(hidden.def.id).toMatch(/^null-/);
    expect(hidden.detected).toBe(false);
    expect(w.anomalies.some((a) => a.def.layer !== 'null' && a.detected)).toBe(true);
    expect(messages.some((m) => m.kind === 'observation')).toBe(true);
    expect(messages.some((m) => m.kind === 'sounding')).toBe(true);
  });

  it('leaves no trace in any message or snapshot: not its id, not its layer, not a null- id', () => {
    expect(sent).not.toContain(hidden.def.id);
    expect(sent).not.toMatch(/"null-[0-9a-f]/);
    expect(sent.toLowerCase()).not.toContain('nullspace');
    for (const s of snapshots) for (const a of s.anomalies) expect(w.anomaly(a.id)!.def.layer).toBeUndefined();
  });

  it('leaves no gap in what is counted: events, observations, designations and logbook entries', () => {
    const events = messages.flatMap((m) => (m.kind === 'event' ? [Number(m.event.id.slice(3))] : []));
    expect(events).toEqual(events.map((_, i) => i + 1));
    const obs = messages.flatMap((m) => (m.kind === 'observation' ? [Number(m.observation.id.replace(/\D/g, ''))] : []));
    expect(obs).toEqual(obs.map((_, i) => i + 1));
    const found = w.anomalies.filter((a) => a.detected).sort((a, b) => a.foundOrder - b.foundOrder);
    expect(found.map((a) => a.foundOrder)).toEqual(found.map((_, i) => i));
    const last = snapshots.at(-1)!;
    expect(last.logbook.seen).toBe(found.length);
    for (const e of last.logbook.entries) for (const id of e.anomalyIds) expect(w.anomaly(id)!.def.layer).toBeUndefined();
  });

  it('sends no faint signal toward it: every signal points at an unfound visible sighting', () => {
    let signals = 0;
    for (const [k, s] of snapshots.entries()) {
      for (const sig of s.signals) {
        signals++;
        const from = s.units.find((u) => u.id === sig.fromUnitId)!.pos;
        const toward = unfound[k].some((p) => dot3(norm3(sub3(p, from)), sig.bearing) > 0.999);
        expect(toward).toBe(true);
      }
    }
    expect(signals).toBeGreaterThan(0);
  });

  it('refuses an order naming it word for word as an order naming nothing at all', () => {
    const fake = 'an-zzzz';
    const tries: ((id: string) => Command)[] = [
      (id) => ({ type: 'scan', unitId: 'wf-1', anomalyId: id }),
      (id) => ({ type: 'probe', unitId: 'fp-1', anomalyId: id }),
      (id) => ({ type: 'weigh', unitId: 'gm-1', anomalyId: id }),
      (id) => ({ type: 'stabilize', unitId: 'anc-1', anomalyId: id, time: true, place: true }),
      (id) => ({ type: 'projectionScan', unitIds: ['ps-1', 'ps-2'], anomalyId: id }),
      (id) => ({ type: 'link', anomalyId: id, entryId: 'entry-1' }),
      (id) => ({ type: 'unlink', anomalyId: id }),
    ];
    for (const make of tries) {
      const real = w.submit(make(hidden.def.id));
      const none = w.submit(make(fake));
      expect(real.ok).toBe(false);
      expect(!real.ok && real.error.replace(hidden.def.id, 'X')).toBe(!none.ok && none.error.replace(fake, 'X'));
    }
  });

  it('is not in the save file', () => {
    expect(JSON.stringify(w.toSave())).not.toContain(hidden.def.id);
  });
});
