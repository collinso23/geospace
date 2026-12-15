import type {
  Contradiction,
  Discovery,
  DynamicsObservation,
  FieldGuideLayout,
  GravimeterObservation,
  FieldNote,
  FieldPage,
  Sounding,
  UnseenView,
  Observation,
  ProjectionObservation,
  SpatialObservation,
} from '../shared/protocol';
import { fmtMass } from '../shared/format';
import { KIND_NAME } from './kinds';
import { CLEAR, WATCH_SECONDS } from './instruments/projection';

/**
 * The field guide: notes about how the senses work, unlocked by experience — mostly by
 * being misled and then corrected. Each note quotes the player's own data and cites the
 * observations behind it. No note ever gives an exact threshold: judgement stays the
 * player's. Locked notes never leave the server; clients only learn how many lines each
 * page has, so the guide can be drawn blacked out.
 */

/** What the rules can see of the player's history. */
export interface GuideContext {
  observations: readonly Observation[];
  discoveries: readonly Discovery[];
  links: readonly { tick: number; anomalyId: string; entryId: string }[];
  /** Entry id a sighting belongs to now. */
  entryOf(anomalyId: string): string;
  /** Sightings in an entry, in the order they were found. */
  members(entryId: string): string[];
  designation(anomalyId: string): string;
  contradictions(entryId: string): Contradiction[];
  /** Tick a note was unlocked at, if it has been. */
  unlockedAt(noteId: string): number | undefined;
  /** Sightings the player found that have since faded, oldest first. */
  faded: readonly { anomalyId: string; tick: number }[];
  /** Sightings the player found that reached the edge and were turned back, oldest first. */
  edgeBounces: readonly { anomalyId: string; tick: number }[];
  /**
   * The first time something the player sees neared light speed, the first time one of their ships'
   * clocks ran 1% slow at work, and the first time one ran 1% fast at work (pushed: build order step 9b).
   */
  light: readonly { tick: number; kind: 'fast' | 'slow' | 'pushed'; who: string; anomalyId?: string; share: number; lightSpeed: number }[];
  /** The first found sighting fed a minute by a companion found too, and the found ones (the refill, rules v43). */
  fed: readonly { tick: number; anomalyId: string; companionIds: readonly string[] }[];
  /** Changes a ship saw, oldest first. */
  changes: readonly { anomalyId: string; tick: number; why: string }[];
  /** Readings taken while gravity pulled the ship off its station, oldest first. */
  pulledOff: readonly { anomalyId: string; observationId: string; seconds: number }[];
  /** The Gravimeter's soundings, oldest first, and the fixes they add up to (build order step 9b). */
  soundings: readonly Sounding[];
  unseen: readonly UnseenView[];
}

interface NoteDef {
  id: string;
  page: FieldPage;
  depth: number;
  title: string;
  requires?: string;
  /** The player's experience that unlocks this note, and the text it writes from it. */
  find(c: GuideContext): { cites: string[]; text: string } | null;
}

const PAGES: { id: FieldPage; title: string }[] = [
  { id: 'dimension', title: 'Dimension' },
  { id: 'shadow', title: 'Shadow' },
  { id: 'dynamics', title: 'Dynamics' },
  { id: 'sightings', title: 'Sightings' },
  { id: 'forces', title: 'Forces' },
];

const spatial = (c: GuideContext) => c.observations.filter((o): o is SpatialObservation => o.instrument === 'spatial_analyzer');
const shadows = (c: GuideContext) => c.observations.filter((o): o is ProjectionObservation => o.instrument === 'projection');
const probes = (c: GuideContext) => c.observations.filter((o): o is DynamicsObservation => o.instrument === 'dynamics_probe');

/** An earlier reading `a` and a later one `b` of the same entry that together teach something. */
function pairUp<T extends Observation>(c: GuideContext, list: T[], misled: (a: T) => boolean, corrected: (a: T, b: T) => boolean): [T, T] | null {
  for (const a of list) {
    if (!misled(a)) continue;
    for (const b of list) if (b.tick > a.tick && c.entryOf(a.anomalyId) === c.entryOf(b.anomalyId) && corrected(a, b)) return [a, b];
  }
  return null;
}

/** "At Anomaly β …" or "at Anomaly ε, which you linked to it, …" — the player's own places. */
function where(c: GuideContext, a: Observation, b: Observation): { first: string; second: string } {
  const da = c.designation(a.anomalyId), db = c.designation(b.anomalyId);
  return a.anomalyId === b.anomalyId ? { first: `At ${da}`, second: '' } : { first: `At ${da}`, second: ` at ${db}, which you linked to it,` };
}

const NOTES: NoteDef[] = [
  {
    id: 'dim-1', page: 'dimension', depth: 1, title: 'Directions',
    find: (c) => {
      const o = spatial(c)[0];
      return o && {
        cites: [o.id],
        text: `The ${KIND_NAME.witness_frame} listens for how many independent directions a thing moves in. Our space has three; at ${c.designation(o.anomalyId)} it heard ${o.dimension}. Anything beyond three can only reach us as a shadow.`,
      };
    },
  },
  {
    id: 'dim-2', page: 'dimension', depth: 2, title: 'Quiet directions', requires: 'dim-1',
    find: (c) => {
      const p = pairUp(c, spatial(c), (a) => !a.fullSensitivity, (a, b) => b.fullSensitivity && b.dimension > a.dimension);
      if (!p) return null;
      const [a, b] = p, w = where(c, a, b);
      return {
        cites: [a.id, b.id],
        text: `${w.first} a quick listen heard ${a.dimension} directions;${w.second} a closer, longer one heard ${b.dimension}. Some directions are faint: present, but quiet. A far, short listen can miss them.`,
      };
    },
  },
  {
    id: 'dim-3', page: 'dimension', depth: 3, title: 'Listening on purpose', requires: 'dim-2',
    find: (c) => {
      const since = c.unlockedAt('dim-2') ?? Infinity;
      for (const d of c.discoveries) {
        if (d.tier !== 'confirmed' || d.tick < since) continue;
        const first = spatial(c).find((o) => o.anomalyId === d.anomalyId);
        if (first && first.fullSensitivity && first.id === d.evidence.dimension)
          return {
            cites: [first.id],
            text: `At ${c.designation(d.anomalyId)} you listened closely from the start, and that first reading held to the end. Quick scans find things; close, long ones settle them.`,
          };
      }
      return null;
    },
  },
  {
    id: 'shadow-1', page: 'shadow', depth: 1, title: 'Shadows',
    find: (c) => {
      const o = shadows(c)[0];
      if (!o) return null;
      const saw = o.structure.kind === 'discrete' ? `${o.structure.vertexCount} points` : o.structure.kind === 'cloud' ? 'a cloud of points' : 'a path';
      return {
        cites: [o.id],
        text: `A shadow keeps some of a thing and loses the rest. At ${c.designation(o.anomalyId)} the scouts saw ${saw}. Moving the scouts changes the shadow, never the thing itself.`,
      };
    },
  },
  {
    id: 'shadow-2', page: 'shadow', depth: 2, title: 'Hidden corners', requires: 'shadow-1',
    find: (c) => {
      const p = pairUp(
        c,
        shadows(c),
        (a) => a.structure.kind === 'discrete' && a.stackedSpots > 0,
        (a, b) => a.structure.kind === 'discrete' && b.structure.kind === 'discrete' && b.structure.vertexCount > a.structure.vertexCount,
      );
      if (!p) return null;
      const [a, b] = p, w = where(c, a, b);
      const n = (o: ProjectionObservation) => (o.structure.kind === 'discrete' ? o.structure.vertexCount : 0);
      return {
        cites: [a.id, b.id],
        text: `${w.first} you counted ${n(a)} points from one angle;${w.second} from another, ${n(b)}. Parts can hide behind one another; a count is only as good as the view it came from.`,
      };
    },
  },
  {
    id: 'shadow-5', page: 'shadow', depth: 2, title: 'Copies inside copies', requires: 'shadow-1',
    find: (c) => {
      // A cloud whose parts met from one angle, then stood apart from another.
      const p = pairUp(
        c,
        shadows(c),
        (a) => a.structure.kind === 'cloud' && !a.structure.apart,
        (_, b) => b.structure.kind === 'cloud' && b.structure.apart,
      );
      if (!p) return null;
      const [a, b] = p, w = where(c, a, b);
      const n = (o: ProjectionObservation) => (o.structure.kind === 'cloud' ? o.structure.parts : 0);
      return {
        cites: [a.id, b.id],
        text: `${w.first} the cloud's parts ran together and you made out ${n(a)};${w.second} they stood apart: ${n(b)}, each a smaller copy of the whole. Only parts seen apart can be counted, and only then does their size tell how fully the cloud fills its space.`,
      };
    },
  },
  {
    id: 'shadow-4', page: 'shadow', depth: 2, title: 'Folded paths', requires: 'shadow-1',
    find: (c) => {
      // Misled by a crowded view into a "return", then shown otherwise by a clear one.
      const p = pairUp(
        c,
        shadows(c),
        (a) => a.structure.kind === 'continuous' && !a.structure.nonRepeating && a.clarity < CLEAR,
        (_, b) => b.structure.kind === 'continuous' && b.structure.nonRepeating && b.clarity >= CLEAR,
      );
      if (!p) return null;
      const [a, b] = p, w = where(c, a, b);
      return {
        cites: [a.id, b.id],
        text: `${w.first} the path seemed to come back on itself;${w.second} from a clearer angle it never did. Where strands crowd in a shadow, the eye can follow the wrong one, and a near miss looks like a return. Trust a return only from a clear view.`,
      };
    },
  },
  {
    id: 'shadow-3', page: 'shadow', depth: 3, title: 'Slow returns', requires: 'shadow-1',
    find: (c) => {
      // A short watch hid a real return, which a long watch from a clear view then showed.
      const p = pairUp(
        c,
        shadows(c),
        (a) => a.structure.kind === 'continuous' && a.structure.nonRepeating && a.watchedSeconds < WATCH_SECONDS,
        (a, b) =>
          b.structure.kind === 'continuous' && !b.structure.nonRepeating && b.watchedSeconds >= WATCH_SECONDS && b.clarity >= CLEAR && b.watchedSeconds > a.watchedSeconds,
      );
      if (!p) return null;
      const [a, b] = p, w = where(c, a, b);
      return {
        cites: [a.id, b.id],
        text: `${w.first} a short watch said the path never came back;${w.second} a longer watch saw it close. Some paths are slow to return. Give a moving shadow time before you trust it.`,
      };
    },
  },
  {
    id: 'dyn-1', page: 'dynamics', depth: 1, title: 'Drift',
    find: (c) => {
      const o = probes(c)[0];
      if (!o) return null;
      const saw = o.regime === 'chaotic' ? 'they drifted apart' : o.regime === 'neutral' ? 'they kept their distance' : 'the probe could not tell';
      return {
        cites: [o.id],
        text: `The ${KIND_NAME.flow_probe} starts two copies of a thing a hair apart and watches whether they drift. At ${c.designation(o.anomalyId)} ${saw}. Chaos drifts apart; calm things keep their distance; rigid things also keep their shape.`,
      };
    },
  },
  {
    id: 'dyn-2', page: 'dynamics', depth: 2, title: 'Undecided', requires: 'dyn-1',
    find: (c) => {
      const p = pairUp(c, probes(c), (a) => a.regime === 'ambiguous', (_, b) => b.regime !== 'ambiguous');
      if (!p) return null;
      const [a, b] = p, w = where(c, a, b);
      return {
        cites: [a.id, b.id],
        text: `${w.first} the first probe couldn't decide;${w.second} another could. Drift and noise can look alike, and a reading that can't decide is telling you to look again.`,
      };
    },
  },
  {
    id: 'link-1', page: 'sightings', depth: 1, title: 'A guess',
    find: (c) => {
      const l = c.links[0];
      if (!l) return null;
      const others = c.members(l.entryId).filter((id) => id !== l.anomalyId).map((id) => c.designation(id));
      return {
        cites: [],
        text: `You linked ${c.designation(l.anomalyId)} to ${others.join(' and ') || 'an entry'}: a guess that one thing was seen twice. The logbook pools their readings, but a confirmed verdict still has to be earned on one sighting.`,
      };
    },
  },
  {
    id: 'link-2', page: 'sightings', depth: 2, title: 'Disagreement', requires: 'link-1',
    find: (c) => {
      for (const l of c.links) {
        const k = c.contradictions(c.entryOf(l.anomalyId))[0];
        if (k)
          return {
            cites: [...k.observationIds],
            text: `Two confident readings disagree — ${k.text}. Good readings are never wrong, so they can't both describe one thing: the link must be wrong. Unlinking costs nothing.`,
          };
      }
      return null;
    },
  },
  {
    id: 'fall-1', page: 'forces', depth: 1, title: 'Everything falls',
    find: (c) => {
      const p = c.pulledOff[0];
      if (!p) return null;
      return {
        cites: [p.observationId],
        text: `At ${c.designation(p.anomalyId)}, gravity pulled a ship off its station for ${p.seconds} s while it worked, and its reading suffered. Out here everything with mass pulls on everything else, and nothing slows for free: a ship holds its place only while its engines can match the pull. Some sightings pull far harder than others, and closer in is always harder.`,
      };
    },
  },
  {
    id: 'weigh-1', page: 'forces', depth: 2, title: 'A weight',
    find: (c) => {
      const o = c.observations.find((x): x is GravimeterObservation => x.instrument === 'gravimeter');
      if (!o) return null;
      const how = o.orbits ? 'by timing one orbit round it, the way a moon weighs a planet' : 'by its fall alone';
      return {
        cites: [o.id],
        text: `The ${KIND_NAME.gravimeter} weighed ${c.designation(o.anomalyId)} at about ${fmtMass(o.mass)}, ${how}. What a thing weighs follows from what it is and how it moves over the long run: a motion that surges and ebbs still weighs the same from one moment to the next.`,
      };
    },
  },
  {
    id: 'weigh-2', page: 'forces', depth: 3, title: 'A weight below zero', requires: 'weigh-1',
    find: (c) => {
      const o = c.observations.find((x): x is GravimeterObservation => x.instrument === 'gravimeter' && x.mass < 0);
      if (!o) return null;
      return {
        cites: [o.id],
        text: `The ${KIND_NAME.gravimeter} weighed ${c.designation(o.anomalyId)} at about ${fmtMass(o.mass)}: below zero. Let go beside it, the ${KIND_NAME.gravimeter} fell away instead of toward it, and nothing orbits a push, so it was weighed by its fall alone. A weight below zero pushes everything away while everything still pulls on it, so it falls toward whatever it pushes and chases it off, the two speeding up together; the books still balance, since its own motion counts below zero too. Very rarely something arrives in our space like this. The sign is the sighting's own: another sighting of the same thing may weigh above zero.`,
      };
    },
  },
  {
    id: 'tides-1', page: 'forces', depth: 3, title: 'Tides',
    find: (c) => {
      const ch = c.changes.find((x) => /close pass/.test(x.why));
      if (!ch) return null;
      const seen = c.observations.filter((o) => o.anomalyId === ch.anomalyId).map((o) => o.id);
      return {
        cites: seen.slice(-3),
        text: `${c.designation(ch.anomalyId)} changed in a close pass. Passing near something heavy, its near side was pulled harder than its far side: a tide. The stretch put heat into its own motion, which sped up. Energy has weight, so it weighs a little more, but only a little: the heat over light speed squared. The energy came out of the two bodies' motion past each other, so nothing came from nowhere. Something falling to and fro through a heavier body loses a little of its swing to heat on every pass, until it is caught, swinging inside it. If its weight moved enough to matter, your weighing from before is marked: weigh it again to know it as it is.`,
      };
    },
  },
  {
    id: 'light-1', page: 'forces', depth: 3, title: 'Light speed',
    find: (c) => {
      const m = c.light.find((x) => x.kind !== 'pushed');
      if (!m) return null;
      const cites = m.anomalyId ? c.observations.filter((o) => o.anomalyId === m.anomalyId).map((o) => o.id).slice(-3) : [];
      const limit = `Nothing with weight reaches light speed, ${m.lightSpeed} units a second here: push harder and it gains momentum, but its speed only creeps closer.`;
      return {
        cites,
        text:
          m.kind === 'fast'
            ? `${m.who} moved at ${Math.round(m.share * 100)}% of light speed. ${limit} Moving that fast, its clock runs slow, and so does any clock deep in a heavy pull.`
            : `${m.who}'s clock ran ${Math.max(1, Math.round(m.share * 100))}% slow${m.anomalyId ? ` beside ${c.designation(m.anomalyId)}` : ''}. Deep in a heavy pull, or moving fast, time itself passes slower (it was measured on airliners in 1971), so work there takes that much longer, and the ship's status says so. ${limit}`,
      };
    },
  },
  {
    id: 'push-1', page: 'forces', depth: 3, title: 'A clock that runs fast',
    find: (c) => {
      const m = c.light.find((x) => x.kind === 'pushed');
      if (!m) return null;
      const cites = m.anomalyId ? c.observations.filter((o) => o.anomalyId === m.anomalyId).map((o) => o.id).slice(-3) : [];
      return {
        cites,
        text: `${m.who}'s clock ran ${Math.max(1, Math.round(m.share * 100))}% fast${m.anomalyId ? ` beside ${c.designation(m.anomalyId)}` : ''}, so its work there ended that much sooner. A clock runs slow at the bottom of a well, deep in a pull, and fast on a hill, where something pushes it away. Most things pull; what pushes is rare: a sighting that weighs below zero, or something you can't see.`,
      };
    },
  },
  {
    id: 'sense-1', page: 'forces', depth: 3, title: 'Something unseen',
    find: (c) => {
      const s = c.soundings.find((x) => x.unexplained);
      if (!s) return null;
      return {
        cites: [],
        text: `The ${KIND_NAME.gravimeter} drifted with its engines off and found a pull nothing you know accounts for: its fall, less what the sightings you have weighed and your own ships give there, left ${s.size < 0.01 ? s.size.toFixed(4) : s.size.toFixed(3)} units/s² over, ${Math.round(s.size / s.sigma)} times its error. Whatever gives it lies along that line: ahead if it pulls, behind if it pushes, and one sounding can't tell which. Sense from somewhere else: where the two lines cross is where it is. This is how Neptune was found, from what Uranus did.`,
      };
    },
  },
  {
    id: 'nullspace-1', page: 'forces', depth: 3, title: 'Nullspace', requires: 'sense-1',
    find: (c) => {
      const f = c.unseen.find((x) => x.tier === 'confirmed' && x.pushes);
      if (!f) return null;
      return {
        cites: [],
        text: `Three soundings agree: something about ${fmtMass(f.weight!)} pushes from a place where nothing can be seen. Either it is in our space and weighs below zero, which is rare, and a ship sent there would find it; or it isn't here at all: it is in Nullspace, a layer beside ours. Things there pull each other as ours do, and push ours away, equal and opposite, so the books still balance. Nothing of it reaches a ship's senses. It is found only by what it does: a push from an empty place, a clock that runs fast, a sighting shoved by nothing.`,
      };
    },
  },
  {
    id: 'edge-1', page: 'forces', depth: 3, title: 'Turned back far out',
    find: (c) => {
      const b = c.edgeBounces[0];
      if (!b) return null;
      const seen = c.observations.filter((o) => o.anomalyId === b.anomalyId).map((o) => o.id);
      return {
        cites: seen.slice(-3),
        text: `${c.designation(b.anomalyId)} turned back sharply, far out, as if something beyond pulled it in. In a vacuum nothing slows a moving thing; only a pull bends its path, and this one turned it round in about a second. Something out there holds in what moves slower than some speed; what moves faster may get away. The ${KIND_NAME.anchor} can bring a sighting to rest, but only by pulling.`,
      };
    },
  },
  {
    id: 'fade-1', page: 'sightings', depth: 1, title: 'Nothing waits',
    find: (c) => {
      const f = c.faded[0];
      if (!f) return null;
      const seen = c.observations.filter((o) => o.anomalyId === f.anomalyId).map((o) => o.id);
      return {
        cites: seen.slice(-3),
        text: `${c.designation(f.anomalyId)} faded${seen.length ? ' before you were done with it' : ' before you got to it'}. Things out here don't wait. Ships at work on a sighting slow its clock; holding it truly steady takes something more.`,
      };
    },
  },
  {
    id: 'life-1', page: 'sightings', depth: 2, title: 'Heavier lasts longer', requires: 'fade-1',
    find: (c) => {
      const weighed = c.observations.filter((x): x is GravimeterObservation => x.instrument === 'gravimeter');
      if (weighed.length < 2) return null;
      // By the size of each weight: one below zero lasts as one above it of the same size.
      const size = (o: GravimeterObservation) => Math.abs(o.mass);
      const light = weighed.reduce((a, b) => (size(b) < size(a) ? b : a)), heavy = weighed.reduce((a, b) => (size(b) > size(a) ? b : a));
      if (!(size(heavy) >= 10 * size(light)) || light.anomalyId === heavy.anomalyId) return null;
      return {
        cites: [light.id, heavy.id],
        text: `You weighed ${c.designation(light.anomalyId)} at about ${fmtMass(light.mass)} and ${c.designation(heavy.anomalyId)} at about ${fmtMass(heavy.mass)}. The heavier a sighting, the longer its clock lasts, though not by much: something a hundred times heavier lasts about half as long again. Each still varies by about a sixth either way, so a ring that empties slowly only hints that a sighting is heavy.`,
      };
    },
  },
  {
    id: 'life-2', page: 'sightings', depth: 2, title: 'Held in orbit', requires: 'fade-1',
    find: (c) => {
      const f = c.fed[0];
      if (!f) return null;
      const names = f.companionIds.map((id) => c.designation(id));
      const seen = c.observations.filter((o) => o.anomalyId === f.anomalyId).map((o) => o.id);
      return {
        cites: seen.slice(-3),
        text: `${c.designation(f.anomalyId)}'s clock slowed while ${names.join(' and ')} circled it. A sighting that holds others in orbit drains more slowly, the more it holds the slower, and with enough of them its clock runs back up. Something only falling through it doesn't count, nor does anything that pushes. And what circles it need not be anything you have found: a ring that slows for no reason you can see is a clue.`,
      };
    },
  },
  {
    id: 'link-3', page: 'sightings', depth: 3, title: 'Second chances', requires: 'link-1',
    find: (c) => {
      for (const d of c.discoveries) {
        if (d.tier !== 'confirmed') continue;
        const members = c.members(c.entryOf(d.anomalyId));
        const earlier = members.slice(0, members.indexOf(d.anomalyId)).find((id) => !c.discoveries.some((x) => x.anomalyId === id && x.tier === 'confirmed'));
        if (earlier)
          return {
            cites: [d.evidence.dimension, d.evidence.structure, d.evidence.dynamics],
            text: `You met this at ${c.designation(earlier)} and couldn't settle it; at ${c.designation(d.anomalyId)} you could. What one encounter leaves open, the next can close.`,
          };
      }
      return null;
    },
  },
];

export const FIELD_GUIDE_LAYOUT: FieldGuideLayout = {
  pages: PAGES.map((p) => ({ id: p.id, title: p.title, notes: NOTES.filter((n) => n.page === p.id).length })),
};

/** Notes the player's history has just earned (their prerequisites already met). */
export function unlockNotes(c: GuideContext, tick: number, has: (id: string) => boolean): FieldNote[] {
  const out: FieldNote[] = [];
  const done = (id: string) => has(id) || out.some((n) => n.id === id);
  let changed = true;
  while (changed) {
    changed = false;
    for (const def of NOTES) {
      if (done(def.id) || (def.requires && !done(def.requires))) continue;
      const hit = def.find(c);
      if (!hit) continue;
      out.push({ id: def.id, page: def.page, depth: def.depth, title: def.title, text: hit.text, cites: hit.cites, tick });
      changed = true;
    }
  }
  return out;
}
