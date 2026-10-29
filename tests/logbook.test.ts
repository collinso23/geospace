import { describe, expect, it } from 'vitest';
import { CATALOG_P2 } from '../src/content/catalog';
import { createModel } from '../src/sim/anomalies/create';
import { CLEAR } from '../src/sim/instruments/projection';
import { FIXTURE_03, SECTOR_01, START_FLEET } from '../src/content/sector01';
import type { Command, ServerMessage } from '../src/shared/protocol';
import { generateSector } from '../src/sim/sectorGen';
import { replay } from '../src/sim/session';
import { buildSnapshot } from '../src/sim/visibility';
import { World } from '../src/sim/world';

/** Plays fixture-03 (one tesseract sighted twice, and a 16-cell) through the masked view only. */
class Player {
  readonly world = new World(FIXTURE_03);
  readonly outbound: ServerMessage[] = [];
  constructor() {
    this.run(5); // everything here resolves at once
  }
  order(command: Command): void {
    const r = this.world.submit(command);
    if (!r.ok) throw new Error(`${command.type}: ${r.error}`);
    this.outbound.push(...this.world.drainOutbox());
  }
  run(ticks: number): void {
    for (let i = 0; i < ticks; i++) {
      this.world.step();
      this.outbound.push(...this.world.drainOutbox());
    }
  }
  view() {
    return buildSnapshot(this.world, 1);
  }
  anomaly(id: string) {
    return this.view().anomalies.find((a) => a.id === id)!;
  }
  entryOf(id: string) {
    return this.view().logbook.entries.find((e) => e.anomalyIds.includes(id))!;
  }
  until(pred: () => boolean, max: number): void {
    for (let t = 0; t < max && !pred(); t += 10) this.run(10);
  }
  deepScan(id: string): void {
    this.order({ type: 'scan', unitId: 'wf-1', anomalyId: id, depth: 'deep' });
    this.until(() => this.anomaly(id).evidence.dimension?.grade === 'good', 1500);
  }
  probe(id: string): void {
    this.order({ type: 'probe', unitId: 'fp-1', anomalyId: id });
    this.until(() => !!this.anomaly(id).evidence.dynamics, 1500);
  }
  /** Swing the pair around the anomaly until a view reads clear, then capture it. */
  cleanShadow(id: string): void {
    for (const az of [0.3, 1.1, 1.9, 2.7, 3.5, 4.3, 5.1, 5.9])
      for (const el of [-0.9, -0.3, 0.4, 1.0])
        for (const roll of [az * 0.7, az * 0.7 + 1.6]) {
        this.order({ type: 'positionPair', unitIds: ['ps-1', 'ps-2'], anomalyId: id, view: { azimuth: az, elevation: el, roll } });
        this.run(1); // the new view takes over on the next tick
        this.until(() => this.anomaly(id).pair?.phase === 'live', 600);
        if ((this.anomaly(id).pair?.clarity ?? 0) >= CLEAR) {
          this.order({ type: 'capture', anomalyId: id });
          this.run(2);
          if (this.anomaly(id).evidence.structure?.grade === 'good') return;
        }
      }
    throw new Error('no clean view found');
  }
  /** Earn all three good readings on one sighting, and with them its confirmed verdict. */
  confirm(id: string): void {
    this.deepScan(id);
    this.probe(id);
    this.cleanShadow(id);
    this.until(() => this.world.discoveries.some((d) => d.anomalyId === id && d.tier === 'confirmed'), 400);
    if (!this.world.discoveries.some((d) => d.anomalyId === id && d.tier === 'confirmed')) throw new Error(`${id} did not confirm`);
  }
  events(type: string) {
    return this.outbound.flatMap((m) => (m.kind === 'event' && m.event.type === type ? [m.event] : []));
  }
}

describe('sightings', () => {
  it('a sector repeats some objects, with ids that say nothing about order or identity', () => {
    const s = generateSector({ id: 't', name: 't', seed: 'a', radius: 1400, units: START_FLEET, catalog: CATALOG_P2, sightings: 14, clearZone: 420, separation: 300 });
    expect(s.anomalies).toHaveLength(14);
    expect(new Set(s.anomalies.map((a) => a.identity)).size).toBe(CATALOG_P2.length);
    expect(new Set(s.anomalies.map((a) => a.id)).size).toBe(14);
    for (const a of s.anomalies) expect(a.id).toMatch(/^an-[0-9a-f]{4}$/);
    // The playable sector spawns its sightings as it runs instead.
    expect(SECTOR_01.anomalies).toHaveLength(0);
    expect(SECTOR_01.life).toMatchObject({ lifetime: 480, minAlive: 3, maxAlive: 5 });
  });

  it('nothing in the view ties two sightings of one thing together; names follow the order found', () => {
    const p = new Player();
    const v = p.view();
    expect(v.anomalies.map((a) => a.designation)).toEqual(['Anomaly α', 'Anomaly β', 'Anomaly γ']);
    const all = JSON.stringify([...p.outbound, v]);
    for (const word of ['tesseract-1', 'sixteen-1', 'identity', '"phase"']) expect(all).not.toContain(word);
    expect(v.logbook).toMatchObject({ seen: 3, completed: 0 });
  });
});

describe('the logbook', () => {
  it('linking pools readings, but a confirmed verdict still needs one sighting’s own evidence', () => {
    const p = new Player();
    p.deepScan('an-x'); // dimension, on one sighting
    p.probe('an-y'); // dynamics and a clean shadow, on the other
    p.cleanShadow('an-y');
    p.order({ type: 'link', anomalyId: 'an-x', entryId: p.entryOf('an-y').id });
    const e = p.entryOf('an-x');
    expect(e.anomalyIds).toEqual(['an-x', 'an-y']);
    expect(e.evidence.dimension?.observationId).toBe(p.anomaly('an-x').evidence.dimension?.observationId);
    expect(e.evidence.structure?.observationId).toBe(p.anomaly('an-y').evidence.structure?.observationId);
    expect(e.pooled).toBe('a rigid 16-point shape');
    expect(e.state).toBe('provisional');
    expect(p.world.discoveries.filter((d) => d.tier === 'confirmed')).toEqual([]);
    expect(p.view().logbook).toMatchObject({ seen: 2, completed: 0 });
    // Earned on one sighting, it confirms — and completes the entry.
    p.deepScan('an-y');
    p.until(() => p.world.discoveries.some((d) => d.tier === 'confirmed'), 400);
    expect(p.world.discoveries.find((d) => d.tier === 'confirmed')?.anomalyId).toBe('an-y');
    expect(p.view().logbook).toMatchObject({ seen: 2, completed: 1 });
  });

  it('good readings that disagree flag the link; unlinking clears it; the field guide learns from both', () => {
    const p = new Player();
    p.cleanShadow('an-x'); // 16 points
    p.cleanShadow('an-z'); // 8 points
    expect(p.world.fieldNotes.map((n) => n.id)).toContain('shadow-1');
    expect(JSON.stringify(p.outbound)).not.toContain('Disagreement');
    p.order({ type: 'link', anomalyId: 'an-z', entryId: p.entryOf('an-x').id });
    const e = p.entryOf('an-x');
    expect(e.contradictions.map((c) => c.slot)).toEqual(['structure']);
    expect(e.pooled).toBeUndefined();
    expect(p.outbound.some((m) => m.kind === 'event' && m.event.type === 'link_contradicted')).toBe(true);
    expect(p.world.fieldNotes.map((n) => n.id)).toEqual(expect.arrayContaining(['link-1', 'link-2']));
    const note = p.world.fieldNotes.find((n) => n.id === 'link-2')!;
    expect(note.cites).toHaveLength(2);
    expect(note.text).not.toMatch(/\d+(\.\d+)?\s*(%|s\b|seconds)/); // never a threshold
    p.order({ type: 'unlink', anomalyId: 'an-z' });
    expect(p.entryOf('an-x').contradictions).toEqual([]);
    expect(p.view().logbook.seen).toBe(3);
  });

  it('links apply at once, even with time stopped, and replay exactly', () => {
    const p = new Player();
    const before = p.world.tick;
    p.order({ type: 'link', anomalyId: 'an-y', entryId: p.entryOf('an-x').id });
    expect(p.world.tick).toBe(before);
    expect(p.entryOf('an-y').anomalyIds).toEqual(['an-x', 'an-y']);
    expect(() => p.order({ type: 'link', anomalyId: 'an-y', entryId: p.entryOf('an-x').id })).toThrow(/already/);
    p.run(30);
    const restored = replay(JSON.parse(JSON.stringify(p.world.toSave())));
    expect(restored.logHash()).toBe(p.world.logHash());
    expect(buildSnapshot(restored, 1)).toEqual(p.view());
  });
});

describe('auto-linking', () => {
  it('in the catalogue, a confirmed verdict names exactly one object, so filing by it reveals nothing more', () => {
    const RULE: Record<string, string> = { lorenz96: 'chaotic', torusFlow: 'quasi-periodic', periodicOrbit: 'periodic' };
    const verdicts = CATALOG_P2.map((c) => {
      const m = createModel({ id: 'x', generator: c.generator, params: c.params, pos: [0, 0, 0], radius: c.radius });
      const s = m.structure();
      return s.kind === 'discrete' ? `polytope with ${s.vertices.length} points` : `${RULE[c.generator]} in ${m.n} dimensions`;
    });
    expect(new Set(verdicts).size).toBe(CATALOG_P2.length);
  });

  it('two confirmations of one object file themselves as one entry, with no command and no leak', () => {
    const p = new Player();
    p.confirm('an-x');
    p.confirm('an-y');
    expect(p.entryOf('an-x').anomalyIds).toEqual(['an-x', 'an-y']);
    expect(p.view().logbook).toMatchObject({ seen: 2, completed: 1 });
    expect(p.events('auto_linked')).toHaveLength(1);
    expect(p.world.commandLog.some((c) => c.command.type === 'link')).toBe(false);
    expect(p.world.links).toEqual([]);
    expect(p.world.fieldNotes.map((n) => n.id)).not.toContain('link-1'); // "a guess" is about the player's guesses
    const all = JSON.stringify([...p.outbound, p.view()]);
    for (const word of ['tesseract-1', 'sixteen-1', 'identity']) expect(all).not.toContain(word);
    // Confirmed is never wrong, so the pair stays together.
    expect(p.world.submit({ type: 'unlink', anomalyId: 'an-y' })).toMatchObject({ ok: false, error: expect.stringMatching(/stay together/) });
    const restored = replay(JSON.parse(JSON.stringify(p.world.toSave())));
    expect(restored.logHash()).toBe(p.world.logHash());
    expect(buildSnapshot(restored, 1)).toEqual(p.view());
  });

  it('a confirmation splits a wrong guess, and a link it rules out is refused', () => {
    const p = new Player();
    p.order({ type: 'link', anomalyId: 'an-z', entryId: p.entryOf('an-x').id }); // a wrong guess
    p.confirm('an-x');
    expect(p.entryOf('an-z').anomalyIds).toEqual(['an-x', 'an-z']); // only one side is confirmed yet
    p.confirm('an-z');
    expect(p.entryOf('an-z').anomalyIds).toEqual(['an-z']);
    expect(p.entryOf('an-x').anomalyIds).toEqual(['an-x']);
    expect(p.events('auto_split')).toHaveLength(1);
    expect(p.world.submit({ type: 'link', anomalyId: 'an-z', entryId: p.entryOf('an-x').id })).toMatchObject({
      ok: false,
      error: expect.stringMatching(/different things/),
    });
  });

  it('a guess linked to a confirmed sighting comes along when it is filed', () => {
    const p = new Player();
    p.confirm('an-x');
    p.order({ type: 'link', anomalyId: 'an-z', entryId: p.entryOf('an-y').id }); // guess: z is y
    p.confirm('an-y');
    expect(p.entryOf('an-x').anomalyIds).toEqual(['an-x', 'an-y', 'an-z']);
    expect(p.events('auto_linked')[0].text).toMatch(/came along/);
  });
});
