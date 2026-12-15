// World's part: readings and what they make: scans, captures, probes, weighings, finding sightings
// (moved whole from world.ts, step 12, Part 1). Its methods are World's own, installed on its prototype
// by world.ts: `this` is the world.

import type { DynamicsObservation, GravimeterObservation, Facet, Observation, ProjectionObservation, SpatialObservation } from '../../shared/protocol';
import { fmtMass } from '../../shared/format';
import { TICK_DT, TICK_HZ } from '../../shared/version';
import { classify } from '../classify';
import { captureReasons, discoveryOf, freshEvidence, probeReasons, scanReasons } from '../evidence';
import { energySwing, measureDynamics } from '../instruments/dynamicsProbe';
import { PAIR_HALF_BASELINE, PAIR_STANDOFF, castShadow, readShadow, seenShadow, sightingBasis } from '../instruments/projection';
import { SENSOR_DIM, runSpatialAnalyzer } from '../instruments/spatialAnalyzer';
import { better } from '../logbook';
import { dist3, round, sub3 } from '../math/vec';
import { forkRng } from '../rng';
import { GRAVIMETER, UNIT_STATS, type Order, type Unit } from '../units';
import { KIND_NAME, senses } from '../kinds';
import { researchFor } from '../economy';
import { atan2, hypot } from '../math/strict';
import { timesWord } from '../../shared/words';
import { type PairOrder, designationFor, type AnomalyRuntime } from '../world/shared';
import type { World } from '../world';

export const evidence = {
  /** The weighing is done: record what it weighs, how sure, and why not surer. */
  weighed(this: World, u: Unit, an: AnomalyRuntime, o: Extract<Order, { type: 'weigh' }>, mass: number, orbits: number, seconds: number, radius: number, short: 'fall' | 'lost' | 'push' | null): void {
    const w = o.w!;
    const s = [...w.samples].sort((a, b) => a - b);
    const at = (q: number) => s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? mass;
    // On sizes: a weight below zero is as sure as one above it of the same size.
    const size = Math.abs(mass);
    const spread = s.length ? (at(0.9) - at(0.1)) / Math.max(Math.abs(at(0.5)), 1e-12) : 0;
    const sigma = Math.max(0.005 * size, (size * spread) / 2);
    const id = this.nextObservationId();
    const obs: GravimeterObservation = {
      id, tick: this.tick, anomalyId: an.def.id, unitIds: [u.id], quality: 1,
      instrument: 'gravimeter', mass: round(mass, 2), sigma: round(sigma, 2), orbits,
      perturbation: round(Math.max(w.worst, w.walled ?? 0), 4), seconds: round(seconds, 1), radius: round(radius, 1),
    };
    u.order = null;
    const reasons: string[] = [];
    if (short === 'fall') reasons.push(`too light to orbit in under ${GRAVIMETER.maxOrbitSeconds / 60} minutes: weighed by its fall alone, which other masses sway`);
    if (short === 'lost') reasons.push('lost its orbit (another mass pulled it off, or the rough mass was far out): weighed by its fall alone');
    if (short === 'push') reasons.push('it pushes, and nothing orbits a push: weighed by its fall alone, away from it, which other masses sway');
    const ships = w.worstShips ?? 0;
    if (w.worst > GRAVIMETER.clean) reasons.push(`other masses pulled or pushed there too (${Math.round(w.worst * 100)}% of this one's pull${ships >= 0.1 * w.worst ? `, ${ships >= 0.9 * w.worst ? 'nearly all of it' : `${Math.round(ships * 100)}% of it`} from your own ships` : ''}): weigh it farther from them`);
    // So near zero, for how sure it is, that it may weigh either side of it.
    if (Math.abs(mass) < GRAVIMETER.eitherSide * sigma) reasons.push(`within ${timesWord(GRAVIMETER.eitherSide)} its ± of zero: it may weigh either side of zero`);
    if ((w.walled ?? 0) > GRAVIMETER.clean) reasons.push(`the galaxy's rim pulled on it too (${Math.round(w.walled! * 100)}% of this one's pull): weigh it farther in`);
    const slot = {
      value: obs.mass, sigma: obs.sigma, orbits, observationId: id,
      confidence: round(Math.max(0.3, 1 - Math.min(0.7, Math.max(w.worst, w.walled ?? 0) * 5) - (orbits ? 0 : 0.3)), 3),
      grade: reasons.length ? ('weak' as const) : ('good' as const), reasons,
    };
    if (better(slot, an.evidence.mass)) an.evidence = { ...an.evidence, mass: slot };
    const how = orbits ? `one orbit in ${round(w.orbitTicks * TICK_DT, 0)} s` : short === 'push' ? 'its fall alone: it pushes' : 'its fall alone';
    this.record(obs, an, `${KIND_NAME.gravimeter} → ${an.designation}: mass ≈ ${fmtMass(obs.mass)} ± ${fmtMass(obs.sigma)} (${how}).`);
  },

  /** 0.5..1 from distance to the surface; `onStation` is the distance that already counts as ideal. */
  quality(this: World, u: Unit, an: AnomalyRuntime, onStation = 0): number {
    const surface = Math.max(0, dist3(u.pos, an.pos) - an.def.radius - onStation);
    const range = UNIT_STATS[u.kind].instrumentRange;
    return round(Math.min(1, Math.max(0.5, 1 - (0.5 * surface) / range)), 3);
  },

  /**
   * Work done while pulled off station: quality falls with the share of the time spent off it
   * (by up to half), and the reading says why.
   */
  pushed(this: World, pushedTicks: number | undefined, workTicks: number): { factor: number; reason: string | null } {
    const t = pushedTicks ?? 0;
    if (t === 0) return { factor: 1, reason: null };
    const share = Math.min(1, t / Math.max(1, workTicks));
    return {
      factor: 1 - 0.5 * share,
      reason: `pulled off station by gravity for ${round(t / TICK_HZ, 1)} s — the engines couldn't hold against the pull there, so the reading is weaker`,
    };
  },

  nextObservationId(this: World): string {
    this.player.obsCounter++;
    return `obs-${this.player.obsCounter}`;
  },

  finishScan(this: World, u: Unit, an: AnomalyRuntime, o: Extract<Order, { type: 'scan' }>): void {
    const push = this.pushed(o.pushedTicks, o.ticks);
    const q = round(this.quality(u, an) * push.factor, 3);
    const id = this.nextObservationId();
    const r = runSpatialAnalyzer(an.model, an.embedding, q, o.seconds, forkRng(this.seed, 'obs/' + id));
    const obs: SpatialObservation = {
      id, tick: this.tick, anomalyId: an.def.id, unitIds: [u.id], quality: q,
      instrument: 'spatial_analyzer', depth: o.depth, fullSensitivity: r.fullSensitivity, atEdge: r.atEdge, rulesOut: r.rulesOut,
      sensorDim: SENSOR_DIM, eigenvalues: r.eigenvalues, threshold: r.threshold, dimension: r.dimension,
    };
    u.order = null;
    // The count is settled when nothing sat at the edge of hearing and that edge is fine enough that
    // any direction worth counting would have shown there: a quick scan can't count a faint
    // direction, but it can rule one out.
    const reasons = scanReasons(r, o.depth);
    if (push.reason) {
      reasons.push(push.reason);
      this.pulledOff.push({ anomalyId: an.def.id, observationId: id, seconds: round((o.pushedTicks ?? 0) / TICK_HZ, 1) });
    }
    const slot = { value: r.dimension, confidence: q, observationId: id, grade: reasons.length ? ('weak' as const) : ('good' as const), reasons };
    if (better(slot, an.evidence.dimension)) an.evidence = { ...an.evidence, dimension: slot };
    const heard = r.atEdge
      ? ' (one more sat at the edge of hearing)'
      : !r.rulesOut
        ? ` (faint directions under ${(r.threshold * 100).toFixed(1)}% can't be heard)`
        : !r.fullSensitivity
          ? ' (nothing fainter stood out)'
          : '';
    this.record(obs, an, `Spatial Analyzer → ${an.designation}: variance in ${r.dimension} of ${SENSOR_DIM} sensor directions${heard}.`);
  },

  /** Record what the pair sees from its current view. Evidence weight follows the view's clarity. Returns the reading's grade. */
  capture(this: World, leader: Unit, follower: Unit, an: AnomalyRuntime, release: boolean): 'good' | 'weak' {
    const o = leader.order as PairOrder;
    // A pair holding its station is ideally placed; what decides the evidence is the view.
    const onStation = hypot(PAIR_STANDOFF, PAIR_HALF_BASELINE) + 10;
    const watchedTicks = this.tick - o.watchFrom;
    const fo = follower.order?.type === 'pair' ? follower.order : null;
    const push = this.pushed(Math.max(o.pushedTicks ?? 0, fo?.pushedTicks ?? 0), watchedTicks);
    const q = round(Math.min(this.quality(leader, an, onStation), this.quality(follower, an, onStation)) * push.factor, 3);
    const id = this.nextObservationId();
    const basis = sightingBasis(an.frame, o.view);
    const shadow = castShadow(an.model, basis);
    const watchedSeconds = round(watchedTicks / TICK_HZ, 1);
    const sr = readShadow(an.model, shadow, q, forkRng(this.seed, 'obs/' + id), watchedTicks);
    const confidence = round(q * (0.3 + 0.7 * sr.clarity), 3);
    const reading = sr.reading;
    // The record keeps the shadow as seen: what the view hid is not in it.
    const seen = seenShadow(shadow, sr.clusters, sr.merged);
    const obs: ProjectionObservation = {
      id, tick: this.tick, anomalyId: an.def.id, unitIds: [leader.id, follower.id], quality: q,
      instrument: 'projection', baseline: round(dist3(leader.pos, follower.pos), 2), view: { ...o.view },
      clarity: sr.clarity, stackedSpots: seen.stacked.length, watchedSeconds, structure: reading,
      kind: seen.kind, points: seen.points, edges: seen.edges,
    };
    if (release) {
      leader.order = null;
      follower.order = null;
    }
    an.basis = basis;
    an.projectionObservationId = id;
    const reasons = captureReasons(reading.kind, seen.stacked.length, sr.clarity, watchedSeconds, sr.closeCall);
    if (push.reason) {
      reasons.push(push.reason);
      this.pulledOff.push({ anomalyId: an.def.id, observationId: id, seconds: round(Math.max(o.pushedTicks ?? 0, fo?.pushedTicks ?? 0) / TICK_HZ, 1) });
    }
    const slot = { reading, confidence, observationId: id, grade: reasons.length ? ('weak' as const) : ('good' as const), reasons };
    if (better(slot, an.evidence.structure)) an.evidence = { ...an.evidence, structure: slot };
    const clarity = `clarity ${Math.round(sr.clarity * 100)}%`;
    const text =
      reading.kind === 'discrete'
        ? `Parallax pair → ${an.designation}: ${reading.vertexCount} distinct points, ${reading.edgeCount} edges seen; ${clarity}` +
          (seen.stacked.length > 0 ? ' — some points overlapped in this view.' : '.')
        : reading.kind === 'cloud'
          ? reading.apart
            ? `Parallax pair → ${an.designation}: a cloud of ${reading.parts} parts standing apart, each ${(reading.partSize ?? 0).toFixed(2)} the size; it fills ${(reading.dimension ?? 0).toFixed(2)} dimensions; ${clarity}.`
            : `Parallax pair → ${an.designation}: a cloud; its parts meet in this view (${reading.parts} seen); ${clarity}.`
          : `Parallax pair → ${an.designation}: a continuous path; ${clarity}; closest self-repeat ${reading.periodicityResidual}.`;
    this.record(obs, an, text);
    return slot.grade;
  },

  finishProbe(this: World, u: Unit, an: AnomalyRuntime, o: Extract<Order, { type: 'probe' }>): void {
    const push = this.pushed(o.pushedTicks, o.ticks);
    const q = round(this.quality(u, an) * push.factor, 3);
    const id = this.nextObservationId();
    const r = measureDynamics(an.model, o.partsBefore ?? an.model.parts(), q, forkRng(this.seed, 'obs/' + id));
    const swing = energySwing(o.energies ?? []);
    const obs: DynamicsObservation = {
      id, tick: this.tick, anomalyId: an.def.id, unitIds: [u.id], quality: q,
      instrument: 'dynamics_probe', lambda: r.lambda, lambdaSigma: r.lambdaSigma, regime: r.regime,
      rigidity: r.rigidity, rigid: r.rigid, divergence: r.divergence, series: o.series, seriesDt: TICK_DT, swing,
    };
    u.order = null;
    const ambiguous = r.regime === 'ambiguous';
    const reasons = probeReasons(r.regime);
    if (push.reason) {
      reasons.push(push.reason);
      this.pulledOff.push({ anomalyId: an.def.id, observationId: id, seconds: round((o.pushedTicks ?? 0) / TICK_HZ, 1) });
    }
    const slot = {
      regime: r.regime, lambda: r.lambda, rigid: r.rigid, rigidity: r.rigidity, swing,
      confidence: ambiguous ? 0.3 : q, observationId: id,
      grade: reasons.length ? ('weak' as const) : ('good' as const),
      reasons,
    };
    if (better(slot, an.evidence.dynamics)) an.evidence = { ...an.evidence, dynamics: slot };
    this.record(obs, an, `${KIND_NAME.flow_probe} → ${an.designation}: λ ≈ ${r.lambda} (${r.regime}); rigidity ${r.rigidity}; ${swing >= 1.05 ? `its motion swings ×${swing}` : 'its motion holds steady'}.`);
  },

  record(this: World, obs: Observation, an: AnomalyRuntime, text: string): void {
    this.observations.push(obs);
    this.log.push({ tick: this.tick, type: 'observation', data: obs });
    this.player.outbox.push({ kind: 'observation', observation: obs });
    this.emit('observation', text, { anomalyId: an.def.id, observationId: obs.id, unitIds: obs.unitIds });
    an.inconsistentReported = false;
    this.evaluate(an);
    this.checkLogbook();
  },

  /**
   * Re-run the rules whenever evidence changes. A provisional verdict can be refined or
   * overturned by better evidence; a confirmed one is final.
   */
  evaluate(this: World, an: AnomalyRuntime): void {
    if (an.discovery?.tier === 'confirmed') return;
    // Readings from before a change a ship saw are kept, but the rules no longer use them.
    const r = classify(freshEvidence(an.evidence));
    if (r.status === 'inconsistent' && !an.inconsistentReported) {
      an.inconsistentReported = true;
      this.emit('evidence_inconsistent', `${an.designation}: the readings contradict each other — ${r.why}. Measure again.`, {
        anomalyId: an.def.id,
      });
    }
    if (r.status !== 'classified') return;
    const prev = an.discovery;
    const tiers = (facets: Facet[]) => facets.map((f) => `${f.key}:${f.tier}`).join('|');
    if (prev && prev.tier === r.tier && prev.ruleId === r.ruleId && prev.name === r.name && prev.title === r.title && tiers(prev.facets) === tiers(r.facets)) return;
    const e = an.evidence;
    const revisedFrom = prev && (prev.ruleId !== r.ruleId || prev.plainName !== r.plainName) ? prev.plainName : undefined;
    const discovery = discoveryOf({ def: an.def, designation: an.designation, n: an.model.n, pos: an.pos, pace: an.pace }, r, e, this.tick, revisedFrom);
    // The first confirmation of its kind in this world: the finder's credit.
    if (discovery.kind) {
      discovery.firstOfKind = !this.player.firstKinds.has(discovery.kind);
      this.player.firstKinds.add(discovery.kind);
    }
    // Research points (build order step 11a): once, when it is first confirmed, from its own facts.
    const earned = this.player.economy && r.tier === 'confirmed' ? researchFor(discovery) : null;
    if (earned) {
      discovery.research = earned;
      this.player.research += earned.points;
    }
    an.discovery = discovery;
    const i = this.discoveries.findIndex((d) => d.id === discovery.id);
    if (i >= 0) this.discoveries[i] = discovery;
    else this.discoveries.push(discovery);
    this.log.push({ tick: this.tick, type: 'classified', data: discovery });
    this.player.outbox.push({ kind: 'discovery', discovery });
    const text =
      r.tier === 'confirmed'
        ? `${an.designation} confirmed: ${r.title}.` + (revisedFrom ? ` The earlier reading — ${revisedFrom} — was wrong.` : '')
        : `${an.designation}, provisionally: ${r.plainName}. Some evidence could still mislead.`;
    this.emit('classified', text, { anomalyId: an.def.id, discoveryId: discovery.id });
    if (earned) this.emit('research', `+${earned.points} research: ${earned.why}.`, { anomalyId: an.def.id, discoveryId: discovery.id });
    if (r.tier === 'confirmed') this.fileConfirmed(an);
  },

  found(this: World, an: AnomalyRuntime, by: Unit | null): void {
    an.detected = true;
    an.foundOrder = this.player.foundCount++;
    an.designation = designationFor(an.foundOrder);
    this.logbook.add(an.def.id);
    this.log.push({ tick: this.tick, type: 'detected', data: { anomaly: an.def.id, by: by?.id ?? null } });
    this.emit('anomaly_detected', by ? `${by.name} resolved a contact: ${an.designation}.` : `Lab: ${an.designation} placed.`, {
      unitIds: by ? [by.id] : [],
      anomalyId: an.def.id,
    });
  },

  detect(this: World): void {
    for (const an of this.anomalies) {
      if (an.detected || an.faded) continue;
      if (this.sector.revealAll) {
        this.found(an, null);
        continue;
      }
      // A Nullspace sighting (build order step 9) is never found and gives no faint signal: only
      // its push says it is there.
      if (an.def.layer === 'null') continue;
      for (const u of this.units) {
        if (!senses(u)) continue; // docked, or a structure not yet placed: it senses nothing
        const surface = dist3(u.pos, an.pos) - an.def.radius;
        // A kind with no detection range (the listening buoy, build order step 11c, Part 4) resolves
        // nothing, even with a sighting right over it: it only hears.
        if (UNIT_STATS[u.kind].detectRange > 0 && surface <= UNIT_STATS[u.kind].detectRange) {
          this.found(an, u);
          break;
        }
        const faint = UNIT_STATS[u.kind].faintRange;
        if (!an.signalled && faint > 0 && surface <= faint) {
          an.signalled = true;
          this.log.push({ tick: this.tick, type: 'signal', data: { anomaly: an.def.id, by: u.id } });
          const to = sub3(an.pos, u.pos);
          const bearing = Math.round(((atan2(to[0], to[2]) * 180) / Math.PI + 360) % 360);
          this.emit('signal_detected', `${u.name} senses a faint distortion on bearing ${bearing}°. Distance unknown.`, { unitIds: [u.id] });
        }
      }
    }
  },
};

export type EvidencePart = typeof evidence;
