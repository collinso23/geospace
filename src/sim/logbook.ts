import type { Contradiction, EvidenceGrade, Evidence, EntryState, Facet } from '../shared/protocol';
import { freshEvidence } from './evidence';
import { classify, facetsOf } from './classify';

/**
 * The player's logbook: which sightings they believe are one thing. Linking is a
 * hypothesis — the world never says whether two sightings share an identity. Evidence is
 * pooled per entry so the player can reason across encounters, but a confirmed verdict is
 * still earned on one sighting's own evidence: a wrong link can never make the game lie.
 */
export interface Entry {
  id: string;
  /** Sightings in this entry, in the order they were linked in. */
  anomalyIds: string[];
}

export class Logbook {
  readonly entries: Entry[] = [];
  private counter = 0;

  /** A sighting found for the first time gets an entry of its own. */
  add(anomalyId: string): Entry {
    this.counter++;
    const e = { id: `entry-${this.counter}`, anomalyIds: [anomalyId] };
    this.entries.push(e);
    return e;
  }

  entry(id: string): Entry | undefined {
    return this.entries.find((e) => e.id === id);
  }

  entryOf(anomalyId: string): Entry | undefined {
    return this.entries.find((e) => e.anomalyIds.includes(anomalyId));
  }

  /** Move a sighting into another entry; an entry left empty is gone. */
  link(anomalyId: string, entryId: string): void {
    this.detach(anomalyId);
    this.entry(entryId)!.anomalyIds.push(anomalyId);
  }

  /** Move every sighting of one entry into another, except those in `stay`. */
  merge(fromEntryId: string, intoEntryId: string, stay: string[] = []): void {
    for (const id of [...this.entry(fromEntryId)!.anomalyIds]) if (!stay.includes(id)) this.link(id, intoEntryId);
  }

  /** Take a sighting out of its entry and give it one of its own again. */
  unlink(anomalyId: string): Entry {
    this.detach(anomalyId);
    return this.add(anomalyId);
  }

  /** The force lab took a sighting out of the world: it leaves the logbook too (an entry left empty is gone). */
  remove(anomalyId: string): void {
    this.detach(anomalyId);
  }

  private detach(anomalyId: string): void {
    const from = this.entryOf(anomalyId);
    if (!from) return;
    from.anomalyIds = from.anomalyIds.filter((id) => id !== anomalyId);
    if (from.anomalyIds.length === 0) this.entries.splice(this.entries.indexOf(from), 1);
  }
}

/** Good evidence always beats weak; between equals, the more confident reading wins. */
export function better(next: { grade: EvidenceGrade; confidence: number; changedSince?: number }, current?: { grade: EvidenceGrade; confidence: number; changedSince?: number }): boolean {
  if (!current) return true;
  // A reading from before a change never beats one from after it, whatever its confidence.
  if ((next.changedSince === undefined) !== (current.changedSince === undefined)) return next.changedSince === undefined;
  if (next.grade !== current.grade) return next.grade === 'good';
  return next.confidence >= current.confidence;
}

/** The best reading in each slot across an entry's sightings. */
export function pooledEvidence(all: Evidence[]): Evidence {
  const out: Evidence = {};
  for (const e of all) {
    if (e.dimension && better(e.dimension, out.dimension)) out.dimension = e.dimension;
    if (e.structure && better(e.structure, out.structure)) out.structure = e.structure;
    if (e.dynamics && better(e.dynamics, out.dynamics)) out.dynamics = e.dynamics;
  }
  return out;
}

export interface Member {
  /** Short name used in plain-language text, e.g. "Anomaly β". */
  designation: string;
  evidence: Evidence;
}

/**
 * Good readings are never wrong, so two good readings that disagree cannot both be true of
 * one thing: the link joining them is wrong. Weak readings never contradict — they can mislead.
 */
export function contradictions(members: Member[]): Contradiction[] {
  const out: Contradiction[] = [];
  for (let i = 0; i < members.length; i++)
    for (let j = i + 1; j < members.length; j++) {
      const a = members[i], b = members[j];
      const at = (x: string, y: string) => `${x} at ${a.designation}, ${y} at ${b.designation}`;
      const da = a.evidence.dimension, db = b.evidence.dimension;
      if (da?.grade === 'good' && db?.grade === 'good' && da.value !== db.value)
        out.push({ slot: 'dimension', text: `directions: ${at(String(da.value), String(db.value))}`, observationIds: [da.observationId, db.observationId] });
      const sa = a.evidence.structure, sb = b.evidence.structure;
      if (sa?.grade === 'good' && sb?.grade === 'good') {
        const ra = sa.reading, rb = sb.reading;
        const describe = (r: typeof ra) =>
          r.kind === 'discrete'
            ? `${r.vertexCount} points and ${r.edgeCount} edges`
            : r.kind === 'cloud'
              ? `a cloud of ${r.parts} parts at ${(r.partSize ?? 0).toFixed(2)}`
              : r.nonRepeating
                ? 'a path that never repeats'
                : 'a path that closes';
        const differ =
          ra.kind !== rb.kind ||
          (ra.kind === 'discrete' &&
            rb.kind === 'discrete' &&
            (ra.vertexCount !== rb.vertexCount || ra.edgeCount !== rb.edgeCount || ra.lengths.length !== rb.lengths.length || ra.sameCorners !== rb.sameCorners)) ||
          (ra.kind === 'continuous' && rb.kind === 'continuous' && ra.nonRepeating !== rb.nonRepeating) ||
          (ra.kind === 'cloud' && rb.kind === 'cloud' && (ra.parts !== rb.parts || ra.partSize !== rb.partSize));
        if (differ) out.push({ slot: 'structure', text: `shadow: ${at(describe(ra), describe(rb))}`, observationIds: [sa.observationId, sb.observationId] });
      }
      const ya = a.evidence.dynamics, yb = b.evidence.dynamics;
      if (ya?.grade === 'good' && yb?.grade === 'good' && (ya.regime !== yb.regime || ya.rigid !== yb.rigid)) {
        const describe = (y: typeof ya) => `${y.regime === 'chaotic' ? 'chaotic' : 'calm'}, ${y.rigid ? 'rigid' : 'flowing'}`;
        out.push({ slot: 'dynamics', text: `motion: ${at(describe(ya), describe(yb))}`, observationIds: [ya.observationId, yb.observationId] });
      }
    }
  return out;
}

/** Plain-words verdict from pooled readings. Never the real name: confirmation needs one sighting's own evidence. */
export function pooledVerdict(pooled: Evidence): string | undefined {
  const r = classify(freshEvidence(pooled));
  return r.status === 'classified' ? r.plainName : undefined;
}

/** The facets pooled readings show, all provisional: a link is a guess, so pooling confirms nothing. */
export function pooledFacets(pooled: Evidence): Facet[] {
  return facetsOf(pooled).map((f) => ({ ...f, tier: 'provisional' }));
}

export function entryState(pooled: Evidence, hasConfirmed: boolean, hasVerdict: boolean): EntryState {
  if (hasConfirmed) return 'confirmed';
  if (hasVerdict) return 'provisional';
  return pooled.dimension || pooled.structure || pooled.dynamics ? 'partial' : 'trace';
}
