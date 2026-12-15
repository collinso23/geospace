// World's part: the logbook: linked sightings, confirmed entries, the field guide's context (moved whole
// from world.ts, step 12, Part 1). Its methods are World's own, installed on its prototype by world.ts:
// `this` is the world.

import type { Contradiction, Command } from '../../shared/protocol';
import { unlockNotes, type GuideContext } from '../fieldGuide';
import { contradictions, type Member } from '../logbook';
import { type AnomalyRuntime } from '../world/shared';
import type { World } from '../world';



























export const logbook = {
  /** An entry's sightings, in the order they were found. */
  members(this: World, entryId: string): AnomalyRuntime[] {
    const e = this.logbook.entry(entryId);
    return (e?.anomalyIds ?? []).map((id) => (this.anomaly(id) ?? this.player.find(id))!).sort((a, b) => a.foundOrder - b.foundOrder);
  },

  /** Both confirmed as the same object. Confirmed is never wrong, so the player knows this too. */
  knownSame(this: World, a: AnomalyRuntime, b: AnomalyRuntime): boolean {
    return a !== b && a.discovery?.tier === 'confirmed' && b.discovery?.tier === 'confirmed' && !!a.def.identity && a.def.identity === b.def.identity;
  },

  /**
   * Both confirmed as different things: different kinds, or one kind whose revealed rules differ (no
   * reading tells chaos in 5D apart, but a confirmed discovery reveals the rule that made it).
   */
  knownDifferent(this: World, a: AnomalyRuntime, b: AnomalyRuntime): boolean {
    return (
      a !== b &&
      a.discovery?.tier === 'confirmed' &&
      b.discovery?.tier === 'confirmed' &&
      (a.discovery.kind !== b.discovery.kind || a.discovery.reveal?.label !== b.discovery.reveal?.label)
    );
  },

  /** A confirmed sighting can't leave an entry that holds another confirmation of the same object. */
  keptTogether(this: World, an: AnomalyRuntime): string | null {
    const twin = this.members(this.logbook.entryOf(an.def.id)!.id).find((m) => this.knownSame(an, m));
    return twin ? `${an.designation} and ${twin.designation} are both confirmed as ${an.discovery!.title}; they stay together` : null;
  },

  /** A confirmed sighting can't join an entry that holds something confirmed as a different thing. */
  keptApart(this: World, an: AnomalyRuntime, entryId: string): string | null {
    const other = this.members(entryId).find((m) => this.knownDifferent(an, m));
    return other ? `${an.designation} and ${other.designation} are confirmed as different things` : null;
  },

  /**
   * Confirmed sightings file themselves. A second confirmation of the same object joins the
   * first one's entry, bringing the player's own guesses along; a sighting confirmed as something
   * else than an entry-mate leaves. Not a command: replays re-derive it, and the field guide's
   * notes about linking stay about the player's guesses.
   */
  fileConfirmed(this: World, an: AnomalyRuntime): void {
    const from = this.logbook.entryOf(an.def.id)!;
    const twin = this.anomalies.filter((m) => this.knownSame(an, m)).sort((a, b) => a.foundOrder - b.foundOrder)[0];
    if (twin) {
      const into = this.logbook.entryOf(twin.def.id)!;
      if (into === from) return;
      const members = this.members(from.id);
      const stay = members.filter((m) => this.knownDifferent(an, m)).map((m) => m.def.id);
      const moved = members.map((m) => m.def.id).filter((id) => !stay.includes(id));
      this.logbook.merge(from.id, into.id, stay);
      this.log.push({ tick: this.tick, type: 'auto_linked', data: { anomalyIds: moved, entryId: into.id } });
      const along = moved.filter((id) => id !== an.def.id).map((id) => (this.anomaly(id) ?? this.player.find(id))!.designation);
      this.emit(
        'auto_linked',
        `Logbook: ${an.designation} and ${twin.designation} are both confirmed as ${an.discovery!.title} — one entry now` +
          (along.length ? `; ${along.join(' and ')} came along.` : '.'),
        { anomalyId: an.def.id, entryId: into.id },
      );
      return;
    }
    const other = this.members(from.id).find((m) => this.knownDifferent(an, m));
    if (!other) return;
    const entry = this.logbook.unlink(an.def.id);
    this.log.push({ tick: this.tick, type: 'auto_split', data: { anomalyId: an.def.id, entryId: entry.id } });
    // One kind told apart by the rules their discoveries revealed: name the rules.
    const sameTitle = an.discovery!.title === other.discovery!.title;
    const named = (x: AnomalyRuntime) => (sameTitle ? `${x.discovery!.title} (${x.discovery!.reveal?.label})` : x.discovery!.title);
    this.emit(
      'auto_split',
      `Logbook: ${an.designation} is confirmed as ${named(an)}, ${other.designation} as ${named(other)} — not one thing, so ${an.designation} has an entry of its own again.`,
      { anomalyId: an.def.id, entryId: entry.id },
    );
  },

  /** Good readings in one entry that cannot both be true of one thing. */
  entryContradictions(this: World, entryId: string): Contradiction[] {
    return contradictions(this.members(entryId).map((m): Member => ({ designation: m.designation, evidence: m.evidence })));
  },

  /** After evidence or links change: report new contradictions, unlock field-guide notes. */
  checkLogbook(this: World): void {
    const current = new Set<string>();
    for (const e of this.logbook.entries) {
      for (const k of this.entryContradictions(e.id)) {
        const key = k.observationIds.join('|');
        current.add(key);
        if (this.player.reportedContradictions.has(key)) continue;
        this.emit('link_contradicted', `Logbook: readings disagree — ${k.text}. These are not one thing.`, { entryId: e.id, observationId: k.observationIds[1] });
      }
    }
    this.player.reportedContradictions = current;
    const notes = unlockNotes(this.guideContext(), this.tick, (id) => this.fieldNotes.some((n) => n.id === id));
    for (const note of notes) {
      this.fieldNotes.push(note);
      this.log.push({ tick: this.tick, type: 'field_note', data: note.id });
      this.player.outbox.push({ kind: 'fieldNote', note });
      this.emit('field_note', `Field guide: a new note, “${note.title}”.`, { noteId: note.id });
    }
  },

  guideContext(this: World): GuideContext {
    return {
      observations: this.observations,
      discoveries: this.discoveries,
      links: this.links,
      entryOf: (id) => this.logbook.entryOf(id)?.id ?? '',
      members: (entryId) => this.members(entryId).map((m) => m.def.id),
      designation: (id) => this.anomaly(id)?.designation ?? id,
      contradictions: (entryId) => this.entryContradictions(entryId),
      unlockedAt: (noteId) => this.fieldNotes.find((n) => n.id === noteId)?.tick,
      faded: this.fadedSightings,
      edgeBounces: this.edgeBounces,
      light: this.lightMoments,
      fed: this.fedMoments,
      changes: this.seenChanges,
      pulledOff: this.pulledOff,
      soundings: this.soundings,
      unseen: this.unseen,
    };
  },

  validateLink(this: World, cmd: Extract<Command, { type: 'link' }>): string | null {
    const err = this.needAnomaly(cmd.anomalyId);
    if (err) return err;
    if (!this.logbook.entry(cmd.entryId)) return `no logbook entry ${cmd.entryId}`;
    if (this.logbook.entryOf(cmd.anomalyId)?.id === cmd.entryId) return 'that sighting is already in this entry';
    const an = this.anomaly(cmd.anomalyId)!;
    return this.keptTogether(an) ?? this.keptApart(an, cmd.entryId);
  },

  validateUnlink(this: World, cmd: Extract<Command, { type: 'unlink' }>): string | null {
    const err = this.needAnomaly(cmd.anomalyId);
    if (err) return err;
    if ((this.logbook.entryOf(cmd.anomalyId)?.anomalyIds.length ?? 0) <= 1) return 'that sighting is not linked to anything';
    return this.keptTogether(this.anomaly(cmd.anomalyId)!);
  },

  applyLink(this: World, cmd: Extract<Command, { type: 'link' }>): void {
    const an = this.anomaly(cmd.anomalyId)!;
    const others = this.members(cmd.entryId).map((m) => m.designation);
    this.logbook.link(cmd.anomalyId, cmd.entryId);
    this.links.push({ tick: this.tick, anomalyId: cmd.anomalyId, entryId: cmd.entryId });
    this.emit('linked', `Logbook: ${an.designation} linked to ${others.join(', ')}.`, { anomalyId: an.def.id, entryId: cmd.entryId });
    this.checkLogbook();
    return;
  },

  applyUnlink(this: World, cmd: Extract<Command, { type: 'unlink' }>): void {
    const an = this.anomaly(cmd.anomalyId)!;
    const entry = this.logbook.unlink(cmd.anomalyId);
    this.emit('unlinked', `Logbook: ${an.designation} has an entry of its own again.`, { anomalyId: an.def.id, entryId: entry.id });
    this.checkLogbook();
    return;
  },
};

export type LogbookPart = typeof logbook;
