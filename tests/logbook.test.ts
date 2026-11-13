import { describe, expect, it } from 'vitest';
import { CLASSIC, SECTOR_01_RECIPE, TRIADS, TRIAD_BASES } from '../src/content/recipes';
import { settingOf } from '../src/sim/recipe';
import { createModel } from '../src/sim/anomalies/create';
import { FIXTURE_03, SECTOR_01, START_FLEET } from '../src/content/sector01';
import type { Command, ServerMessage } from '../src/shared/protocol';
import { generateSector } from '../src/sim/sectorGen';
import { replay } from '../src/sim/session';
import { buildSnapshot } from '../src/sim/visibility';
import { World, type SectorDef } from '../src/sim/world';

/** Plays fixture-03 (one tesseract sighted twice, and a 16-cell), or another sector, through the masked view only. */
class Player {
  readonly world: World;
  readonly outbound: ServerMessage[] = [];
  constructor(def: SectorDef = FIXTURE_03) {
    this.world = new World(def);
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
  /** Deep surveys until the shadow reads good: the pair finds its own clear view. */
  cleanShadow(id: string): void {
    for (let i = 0; i < 3; i++) {
      this.order({ type: 'projectionScan', unitIds: ['ps-1', 'ps-2'], anomalyId: id, depth: 'deep' });
      this.run(1);
      this.until(() => !this.world.unit('ps-1')!.order, 4000);
      if (this.anomaly(id).evidence.structure?.grade === 'good') return;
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

/** A ring of 5 and the triad flow in 5D: one kind (chaos in 5D), two objects. */
const SHARED_KIND: SectorDef = {
  ...FIXTURE_03,
  id: 'fixture-shared-kind',
  anomalies: [
    { id: 'an-x', identity: 'ring-5', generator: 'ringFlow', params: { N: 5, F: 8.5 }, pos: [260, 60, 0], radius: 34 },
    { id: 'an-y', identity: 'triad-5', generator: 'triadFlow', params: { ...TRIAD_BASES.chaos5 }, pos: [-260, -60, 0], radius: 32 },
  ],
};

describe('sightings', () => {
  it('a sector repeats some objects, with ids that say nothing about order or identity', () => {
    const s = generateSector({ id: 't', name: 't', seed: 'a', radius: 1400, units: START_FLEET, recipe: SECTOR_01_RECIPE, sightings: 14, clearZone: 420, separation: 300 });
    expect(s.anomalies).toHaveLength(14);
    expect(new Set(s.anomalies.map((a) => a.identity)).size).toBe(SECTOR_01_RECIPE.length);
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
  it('in the sector, a confirmed verdict names one object, except chaos in 5D: the ring of 5 or the triad flow in 5D', () => {
    const verdicts = SECTOR_01_RECIPE.map((e) => {
      const c = settingOf(e);
      const m = createModel({ id: 'x', ...c, pos: [0, 0, 0] });
      const s = m.structure();
      const flow = e.family === 'ringFlow' || e.want === 'chaotic' ? 'chaotic' : c.params.paths === 1 ? 'periodic' : 'quasi-periodic';
      if (s.kind === 'cloud') return `cloud of ${s.parts} parts at ${s.ratio} in ${m.n} dimensions`;
      return s.kind === 'discrete' ? `polytope with ${s.vertices.length} points` : `${flow} in ${m.n} dimensions`;
    });
    expect(verdicts.filter((v, i) => verdicts.indexOf(v) !== i)).toEqual(['chaotic in 5 dimensions']);
    expect(SECTOR_01_RECIPE.filter((_, i) => verdicts[i] === 'chaotic in 5 dimensions')).toEqual([CLASSIC.ring5, TRIADS.chaos5]);
  });

  it('two confirmations of one kind whose revealed rules differ are two things: the ring of 5 and the triad flow in 5D', () => {
    const p = new Player(SHARED_KIND);
    p.order({ type: 'link', anomalyId: 'an-y', entryId: p.entryOf('an-x').id }); // a guess: one thing
    p.confirm('an-x');
    p.confirm('an-y');
    const disc = (id: string) => p.world.discoveries.find((d) => d.anomalyId === id)!;
    expect([disc('an-x').kind, disc('an-y').kind]).toEqual(['flow/chaotic/5D', 'flow/chaotic/5D']);
    expect([disc('an-x').firstOfKind, disc('an-y').firstOfKind]).toEqual([true, false]); // credit is per kind
    expect(p.entryOf('an-y').anomalyIds).toEqual(['an-y']);
    expect(p.events('auto_split')).toHaveLength(1);
    expect(p.events('auto_split')[0].text).toMatch(/triad flow in 5D.*ring of 5 cells/);
  });

  it('two confirmations of one object file themselves as one entry, with no command and no leak', () => {
    const p = new Player();
    p.confirm('an-x');
    p.confirm('an-y');
    expect(p.entryOf('an-x').anomalyIds).toEqual(['an-x', 'an-y']);
    expect(p.view().logbook).toMatchObject({ seen: 2, completed: 1 });
    expect(p.events('auto_linked')).toHaveLength(1);
    // One kind, so only the first confirmation is the first of its kind.
    const disc = (id: string) => p.world.discoveries.find((d) => d.anomalyId === id)!;
    expect(disc('an-x').kind).toBe(disc('an-y').kind);
    expect([disc('an-x').firstOfKind, disc('an-y').firstOfKind]).toEqual([true, false]);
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
