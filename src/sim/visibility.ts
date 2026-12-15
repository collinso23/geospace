import type { AnomalyView, Command, EntryView, JobView, LivePair, LogbookView, OrderView, QueuedView, Signal, Snapshot, UnitView, Vec3 } from '../shared/protocol';
import { CLOCK_SHOWN } from '../shared/protocol';
import { noStores, storeTotal } from './economy';
import { KINDS, senses } from './kinds';
import { YARD, buildSeconds } from './yard';
import { UPGRADES, isUpgradeId, upgradeViews } from './research';
import type { JobCommand } from '../shared/queue';
import { MINING } from './mining';
import { TICK_HZ } from '../shared/version';
import { WATCH_SECONDS, castSeen, castShadow, seenShadow, shadowClarity, sightingBasis } from './instruments/projection';
import { SURVEY } from './instruments/survey';
import { entryState, pooledEvidence, pooledFacets, pooledVerdict } from './logbook';
import { dist3, len3, norm3, round, sub3 } from './math/vec';
import { CALIBRATE_SECONDS, GRAVIMETER, UNIT_STATS, ownEngines, type Unit } from './units';
import type { Universe } from './universe';
import type { AnomalyRuntime, World } from './world';
import { hypot } from './math/strict';

// The masking layer. A snapshot contains only what the player's units can sense; the
// honest record and hidden specs stay inside the World. (Same principle as
// emergence-world's witness views: hide at the view layer, never in the record.)

const r3 = (v: Vec3): Vec3 => [round(v[0], 3), round(v[1], 3), round(v[2], 3)];

/** A queued order as the view shows it (step 11's playtest): its type, and its point, sighting or ship. */
function queuedView(c: Command): QueuedView {
  const target = 'target' in c && Array.isArray(c.target) ? { target: r3(c.target) } : {};
  const anomalyId = 'anomalyId' in c && c.anomalyId ? { anomalyId: c.anomalyId } : {};
  const targetId = c.type === 'follow' || c.type === 'transfer' ? { targetId: c.targetId } : c.type === 'dock' ? { targetId: c.mothershipId } : c.type === 'tow' && c.structureId ? { targetId: c.structureId } : {};
  return { type: c.type, ...target, ...anomalyId, ...targetId };
}

function orderView(u: Unit, tick: number, carry = KINDS[u.kind].carry ?? 0): OrderView | null {
  const o = u.order;
  if (!o) return null;
  if (o.type === 'move') return { type: 'move', phase: 'travel', target: r3(o.target), restAt: r3(o.target), progress: 0 };
  if (o.type === 'follow') return { type: 'follow', phase: 'following', targetId: o.targetId, restAt: r3(o.station), progress: 0 };
  if (o.type === 'weigh') {
    const w = o.w;
    const progress =
      o.phase === 'falling' && w
        ? 0.2 * Math.max(o.ticks / (GRAVIMETER.fallSeconds * 10), Math.min(1, w.prev ? (w.r0 - hypot(...w.prev)) / (GRAVIMETER.fallShare * w.r0) : 0))
        : o.phase === 'orbiting' && w
          ? 0.2 + 0.8 * Math.min(1, w.swept / (2 * Math.PI))
          : 0;
    return { type: 'weigh', phase: o.phase, anomalyId: o.anomalyId, restAt: r3(o.station), progress: round(progress, 3) };
  }
  if (o.type === 'sense') {
    const need = GRAVIMETER.sense.seconds * TICK_HZ;
    return { type: 'sense', phase: o.phase, restAt: r3(o.station), progress: o.phase === 'drifting' ? round(Math.min(1, o.ticks / need), 3) : 0 };
  }
  if (o.type === 'dock') return { type: 'dock', phase: o.phase, targetId: o.mothershipId, restAt: r3(o.station), progress: 0 };
  // The miner (build order step 11b): tuning, then its store filling; backing out, how far out (step 11e).
  if (o.type === 'mine') {
    const progress =
      o.phase === 'tuning' ? Math.min(1, o.ticks / (MINING.tuneSeconds * TICK_HZ))
      : o.phase === 'working' ? Math.min(1, storeTotal(u.stores ?? noStores()) / carry)
      : o.phase === 'clearing' ? Math.min(1, len3(o.offset) / (o.clearTo ?? 1))
      : 0;
    return { type: 'mine', phase: o.phase, anomalyId: o.anomalyId, restAt: r3(o.station), progress: round(progress, 3), mine: { form: o.form, rate: round(o.rate ?? 0, 2), gathered: round(o.gathered, 0) } };
  }
  if (o.type === 'transfer') return { type: 'transfer', phase: o.phase, targetId: o.targetId, restAt: r3(o.station), progress: 0 };
  if (o.type === 'ride')
    return {
      type: 'ride',
      phase: o.phase,
      anomalyId: o.anomalyId,
      target: r3(o.target),
      restAt: r3(o.station),
      // Flipping: how far round, from where it began (the mirror of where it ends) to where it ends.
      progress: o.phase === 'flipping' && o.flipTo !== undefined ? round(((o.angle ?? 0) - (Math.PI - o.flipTo)) / (2 * o.flipTo - Math.PI), 3) : o.phase === 'slowing' || o.phase === 'leaving' ? 1 : 0,
      ...(o.seen ? { ride: o.seen } : {}),
      ...(o.goal ? { goal: { galaxy: o.goal.galaxy, target: r3(o.goal.target) } } : {}),
    };
  if (o.type === 'soundRim')
    // Heading out, it rests nowhere yet (the step 10 playtest: a point a million out read as where it would stop).
    return { type: 'soundRim', phase: o.phase, ...(o.contact !== undefined ? { target: r3(o.station), restAt: r3(o.station) } : {}), progress: o.phase === 'measuring' ? 0.5 : 0 };
  // What an Anchor holds: a sighting (anomalyId), or a structure in place (targetId; step 11's playtest).
  const held = (s: Extract<typeof o, { type: 'stabilize' }>) => (s.structure ? { targetId: s.anomalyId } : { anomalyId: s.anomalyId });
  if (o.type === 'stabilize' && o.tow)
    return { type: 'tow', phase: o.phase, ...held(o), target: r3(o.tow.target), restAt: r3(o.station), progress: o.phase === 'holding' ? 1 : 0, holds: { time: o.time, place: o.place }, ...(o.tow.orbit ? { orbitOf: o.tow.orbit } : {}) };
  if (o.type === 'stabilize')
    return { type: 'stabilize', phase: o.phase, ...held(o), restAt: r3(o.station), progress: o.phase === 'holding' ? 1 : 0, holds: { time: o.time, place: o.place } };
  if (o.type === 'pair') {
    const cal = Math.round(CALIBRATE_SECONDS * TICK_HZ);
    const s = o.survey;
    // A survey's progress is how far through its views it is, or through a path's watch.
    const live = s.watching ? Math.min(1, (tick - o.watchFrom) / (WATCH_SECONDS * TICK_HZ)) : (s.views - 1) / SURVEY[s.depth].views;
    return {
      type: 'projectionScan',
      phase: o.phase,
      anomalyId: o.anomalyId,
      view: { ...o.view },
      restAt: r3(o.station),
      progress: o.phase === 'calibrating' ? round(Math.min(1, o.ticks / cal), 3) : o.phase === 'live' ? round(live, 3) : 0,
      survey: { depth: s.depth, view: s.views, of: SURVEY[s.depth].views, clearest: s.clearest.clarity < 0 ? null : round(s.clearest.clarity, 3), watching: s.watching },
    };
  }
  // A scan's length depends on its depth; the other instruments have one duration.
  const need = Math.round((o.type === 'scan' ? o.seconds : UNIT_STATS[u.kind].duration) * TICK_HZ);
  return {
    type: o.type,
    phase: o.phase,
    anomalyId: o.anomalyId,
    restAt: r3(o.station),
    progress: o.phase === 'measuring' ? round(Math.min(1, o.ticks / need), 3) : 0,
  };
}

/** The live pair at an anomaly and, once it is on station, the shadow it is seeing right now. */
function livePair(world: World, an: AnomalyRuntime): { pair: LivePair; feed?: AnomalyView['projection'] } | null {
  const p = world.pairAt(an.def.id);
  if (!p) return null;
  const phase = p.order.phase === 'live' ? 'live' : p.order.phase === 'calibrating' ? 'calibrating' : 'travel';
  const pair: LivePair = { unitIds: [p.leader.id, p.follower.id], phase, view: { ...p.order.view }, clarity: 0 };
  pair.history = an.shadowHistory.map((h) => ({ ...h }));
  if (phase === 'travel') return { pair };
  // The player's own watch so far, on the same clock capture() grades with.
  pair.watchedSeconds = round((world.tick - p.order.watchFrom) / TICK_HZ, 1);
  const shadow = castShadow(an.model, sightingBasis(an.frame, p.order.view));
  const s = an.model.structure();
  const c = shadowClarity(shadow, s.kind === 'continuous' ? s.trail : undefined, an.model.scale);
  pair.clarity = c.clarity;
  // Only what the view shows leaves the sim: overlapping points arrive as one.
  const seen = seenShadow(shadow, c.clusters, c.merged);
  if (shadow.kind === 'discrete') pair.apparentPoints = seen.points.length / 3;
  return { pair, feed: { ...seen, live: true } };
}

/** A yard's job as its card and agents read it (build order step 11c, Part 2). */
function yardView(y: NonNullable<Unit['yard']>, c: number): NonNullable<UnitView['yard']> {
  const rate = y.job === 'ship' ? y.need / buildSeconds(y.kind, c) : YARD.rate;
  return {
    job: y.job,
    ...(y.job === 'ship' ? { kind: y.kind, name: y.name } : {}),
    done: round(y.done, 0),
    need: round(y.need, 0),
    left: round(Math.max(0, y.need - y.done) / rate, 0),
    ...(y.waiting ? { waiting: true as const } : {}),
  };
}

/** A job waiting in a yard's or a station's queue, as its card and agents read it (step 12). */
function jobView(world: World, u: Unit, j: JobCommand, ahead: number): JobView {
  if (j.type === 'build') return { type: 'build', kind: j.kind };
  if (j.type === 'ballast') return { type: 'ballast', amount: j.amount };
  return { type: 'research', upgrade: j.upgrade, label: isUpgradeId(j.upgrade) ? UPGRADES[j.upgrade].label : j.upgrade, level: world.queuedLevel(u, j.upgrade, ahead) };
}

/** A station's research as its card and agents read it (build order step 11c, Part 3). */
function researchView(r: NonNullable<Unit['researching']>): NonNullable<UnitView['researching']> {
  const up = UPGRADES[r.upgrade], lv = up.levels[r.level - 1];
  return {
    upgrade: r.upgrade,
    label: up.label,
    level: r.level,
    done: round(r.done, 0),
    need: r.need,
    left: round(Math.max(0, r.need - r.done) / (lv.rhythm / lv.seconds), 0),
    ...(r.waiting ? { waiting: true as const } : {}),
  };
}

export function buildSnapshot(world: World, speed: number): Snapshot {
  const units: UnitView[] = world.units.map((u) => ({
    id: u.id,
    kind: u.kind,
    name: u.name,
    instrument: UNIT_STATS[u.kind].instrument,
    pos: r3(u.pos),
    vel: r3(u.vel),
    forward: r3(u.forward),
    order: orderView(u, world.tick, world.carryOf(u)),
    // What its store holds at most now (build order step 11h: research raises a Miner's and a Tender's).
    ...(KINDS[u.kind].carry ? { carry: world.carryOf(u) } : {}),
    ...(u.charge !== undefined ? { charge: round(u.charge, 3) } : {}),
    // A Mothership's store (build order step 11a): the player's own.
    ...(u.stores ? { stores: { spin: round(u.stores.spin, 0), rhythm: round(u.stores.rhythm, 0), heat: round(u.stores.heat, 0) } } : {}),
    ...(u.converting ? { converting: { from: u.converting.from, to: u.converting.to, left: round(u.converting.left, 0), done: round(u.converting.taken, 0) } } : {}),
    strain: round(u.strain ?? 0, 3),
    // What its own engines give now, when its load slows them by 1% or more (step 11f: energy weighs).
    ...(ownEngines(u) <= 0.99 * UNIT_STATS[u.kind].accel ? { engines: round(ownEngines(u), 2) } : {}),
    ...(u.boost ? { boost: round(u.boost, 3) } : {}),
    // Its own clock, when CLOCK_SHOWN off or more: slow deep in a pull or moving fast, fast where something pushes it away.
    ...(u.clock !== undefined && (u.clock <= 1 - CLOCK_SHOWN || u.clock >= 1 + CLOCK_SHOWN) ? { clock: round(u.clock, 3) } : {}),
    ...(u.beam ? { beam: { ...u.beam, to: u.beamTo ?? [], drawing: round(u.beamDrawing ?? 0, 3) } } : {}),
    ...(u.dockedIn ? { dockedIn: u.dockedIn } : {}),
    ...(u.launch ? { launching: true as const } : {}),
    ...(u.queue?.length ? { queue: u.queue.map(queuedView) } : {}),
    ...(u.placed ? { placed: true } : {}),
    // A Mothership's yard and ballast (build order step 11c, Part 2).
    ...(u.yard ? { yard: yardView(u.yard, world.laws.c) } : {}),
    ...(u.ballast ? { ballast: round(u.ballast, 2) } : {}),
    // A Research Station at work (build order step 11c, Part 3).
    ...(u.researching ? { researching: researchView(u.researching) } : {}),
    // Jobs waiting their turn at its yard or station (step 12).
    ...(u.jobs?.length ? { jobs: u.jobs.map((j, i) => jobView(world, u, j, i)) } : {}),
    ...(u.jobWaiting ? { jobWaiting: true as const } : {}),
  }));

  const found: { order: number; view: AnomalyView }[] = [];
  const signals: Signal[] = [];
  // The force lab's layer view (dev only): a lab world's snapshots carry Realspace's sightings, as
  // the game shows them, Nullspace's, or both. A game world carries what its ships found.
  const lab = world.sector.lab === true;
  const layers = lab ? world.labLayerView : 'both';
  const shown = (an: AnomalyRuntime) => layers === 'both' || (layers === 'null') === (an.def.layer === 'null');
  for (const an of world.anomalies) {
    if (!an.detected) {
      // Faded, or in Nullspace (build order step 9): nothing of it reaches a ship's senses.
      if (an.faded || an.def.layer === 'null') continue;
      for (const u of world.units) {
        if (!senses(u)) continue; // docked, or a structure not yet placed: it senses nothing
        const faint = UNIT_STATS[u.kind].faintRange;
        const surface = dist3(u.pos, an.pos) - an.def.radius;
        if (faint > 0 && surface <= faint) {
          signals.push({ fromUnitId: u.id, bearing: r3(norm3(sub3(an.pos, u.pos))), strength: round(1 - surface / faint, 3) });
        }
      }
      continue;
    }
    if (!shown(an)) continue;
    const view: AnomalyView = {
      id: an.def.id,
      designation: an.designation,
      pos: r3(an.pos),
      vel: r3(an.vel),
      radius: an.def.radius,
      state: an.left ? 'left' : an.faded ? 'faded' : an.discovery ? (an.discovery.tier === 'confirmed' ? 'classified' : 'provisional') : an.basis ? 'projected' : 'detected',
      evidence: structuredCloneJson(an.evidence),
      entryId: world.logbook.entryOf(an.def.id)!.id,
    };
    if (Number.isFinite(an.life) && !an.faded) {
      const left = round(an.life / an.lifeMax, 3);
      // Fed by what it holds (the refill): slowed, or running back up. Unfound companions count, so a
      // slowed ring is a clue, as a push from an empty place is; nothing says what or how many.
      const n = an.companions ?? 0, feed = world.feedRule;
      view.clock = {
        left,
        rate: round(an.rate, 2),
        ...(an.clockHeld ? { held: true as const } : {}),
        ...(feed && n > 0 ? (n >= feed.refillAt ? { refilling: true as const } : { fed: true as const }) : {}),
      };
      // The warning's own test (World.ageSightings), unrounded, so the two never disagree.
      if (an.life < world.fadingBelow * an.lifeMax) view.fading = true;
    }
    // A faded sighting is no longer in space: no live view, nothing to draw.
    const live = an.faded ? null : livePair(world, an);
    if (live) view.pair = live.pair;
    if (live?.feed) {
      view.projection = live.feed;
    } else if (an.basis && an.projectionObservationId && !an.faded) {
      view.projection = { ...castSeen(an.model, an.basis), observationId: an.projectionObservationId };
    } else if (!an.faded && world.labTruthViews?.has(an.def.id)) {
      // The force lab's Show hidden truth (dev only, a lab world): its clearest view, live, marked
      // as lab truth. An earned shadow always wins.
      view.projection = castSeen(an.model, sightingBasis(an.frame, world.labTruthViews.get(an.def.id)!));
      view.labTruth = true;
    }
    if (an.discovery) view.discoveryId = an.discovery.id;
    // The lab's own marks (a lab world only, pillar 5), left off in the Realspace view: as the game shows it.
    if (lab && layers !== 'real') {
      if (an.def.layer) view.labLayer = an.def.layer;
      if (an.def.negative) view.labNegative = true;
    }
    found.push({ order: an.foundOrder, view });
  }

  // Listed in the order they were found: list position says nothing about what a sighting is.
  const anomalies = found.sort((a, b) => a.order - b.order).map((f) => f.view);
  // Fixes on something unseen come from the player's own soundings alone (sim/unseen.ts).
  // Every ship and sighting says its galaxy (build order step 10c); the logbook's entries can hold
  // sightings from another galaxy.
  const galaxy = world.sector.id;
  return {
    tick: world.tick,
    time: world.time,
    speed,
    units: units.map((u) => ({ ...u, galaxy })),
    anomalies: anomalies.map((a) => ({ ...a, galaxy })),
    signals,
    logbook: logbookView(world, (id) => shown((world.anomaly(id) ?? world.player.find(id))!)),
    unseen: structuredCloneJson(world.unseen),
    ...(world.player.economy ? { economy: { research: world.player.research, fleetLimit: world.player.fleetLimit, maximum: world.player.maximum, upgrades: upgradeViews(world.player) } } : {}),
  };
}

/**
 * The universe's snapshot (build order step 10c): the first galaxy's, with every other world's
 * ships, sightings, signals and fixes added, each saying its galaxy (the gap beyond a galaxy's rim
 * says `<galaxy>:gap`, in that galaxy's frame). The player's record is one, so the logbook is the
 * first's. A sleeping galaxy holds none of the player's ships and nothing found; an empty gap is
 * left out.
 */
export function buildUniverseSnapshot(u: Universe, speed: number): Snapshot {
  const s = buildSnapshot(u.home, speed);
  for (const w of u.worlds().slice(1)) {
    if (!w.units.length && !w.anomalies.length) continue;
    const o = buildSnapshot(w, speed);
    s.units.push(...o.units);
    s.anomalies.push(...o.anomalies);
    s.signals.push(...o.signals);
    s.unseen.push(...o.unseen);
  }
  return { ...s, tick: u.tick };
}

/**
 * The player's logbook: pooled readings per entry, contradictions, and seen/completed counts. Only
 * the sightings `shown` (all of them but in the force lab's layer view); an entry with none is left out.
 */
function logbookView(world: World, shown: (id: string) => boolean): LogbookView {
  const entries = world.logbook.entries.flatMap((e): EntryView[] => {
    const members = e.anomalyIds.filter(shown).map((id) => (world.anomaly(id) ?? world.player.find(id))!).sort((a, b) => a.foundOrder - b.foundOrder);
    if (!members.length) return [];
    const evidence = pooledEvidence(members.map((m) => m.evidence));
    const contradictions = world.entryContradictions(e.id);
    const confirmed = members.flatMap((m) => (m.discovery?.tier === 'confirmed' ? [m.discovery.id] : []));
    // Disagreeing readings make any pooled verdict meaningless.
    const pooled = contradictions.length ? undefined : pooledVerdict(evidence);
    const view: EntryView = {
      id: e.id,
      anomalyIds: members.map((m) => m.def.id),
      state: entryState(evidence, confirmed.length > 0, !!pooled || members.some((m) => m.discovery)),
      evidence: structuredCloneJson(evidence),
      confirmed,
      contradictions,
    };
    if (pooled) view.pooled = pooled;
    const facets = contradictions.length ? [] : pooledFacets(evidence);
    if (facets.length) view.facets = facets;
    return [view];
  });
  return { seen: entries.length, completed: entries.filter((x) => x.state === 'confirmed').length, entries };
}

function structuredCloneJson<T>(x: T): T {
  return JSON.parse(JSON.stringify(x)) as T;
}
