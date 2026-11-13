import type { Discovery, DynamicsRegime, Evidence, StructureReading, Vec3 } from '../shared/protocol';
import { round } from './math/vec';
import { RULES_VERSION } from '../shared/version';
import { revealFor } from './anomalies/create';
import type { AnomalyDef } from './anomalies/spec';
import type { ClassifyResult } from './classify';
import { CLEAR, WATCH_SECONDS } from './instruments/projection';
import type { ScanDepth } from './instruments/spatialAnalyzer';

// How readings become evidence: the bars each instrument's reading must clear to count as good, and
// the discovery the rules' verdict makes. Shared by the world and the force lab's hidden truth, so
// the lab grades a perfect reading by exactly the game's bars.

/** Why a scan's count is weak (none: good). The count is settled when nothing sat at the edge of hearing and that edge is fine enough to rule out any direction worth counting. */
/** Evidence without the readings marked "before the change": what the rules may still use. */
export function freshEvidence(e: Evidence): Evidence {
  const out: Evidence = {};
  if (e.dimension && e.dimension.changedSince === undefined) out.dimension = e.dimension;
  if (e.structure && e.structure.changedSince === undefined) out.structure = e.structure;
  if (e.dynamics && e.dynamics.changedSince === undefined) out.dynamics = e.dynamics;
  if (e.mass && e.mass.changedSince === undefined) out.mass = e.mass;
  return out;
}

export function scanReasons(r: { atEdge: boolean; rulesOut: boolean; threshold: number }, depth: ScanDepth): string[] {
  return r.atEdge
    ? [`a direction sat at the edge of hearing, too faint to tell from noise this time — there may be one more; ${depth === 'quick' ? 'a deep scan, closer and longer, can tell' : 'scan again later, as the object moves'}`]
    : !r.rulesOut
      ? [`a ${depth} scan this noisy can't hear directions fainter than ${(r.threshold * 100).toFixed(1)}% of the strongest, nor rule them out — a deep scan, closer and longer, can`]
      : [];
}

/** Why a captured shadow is weak (none: good): what the view hid, a path watched too briefly, or one too close to call. */
export function captureReasons(kind: StructureReading['kind'], stacked: number, clarity: number, watchedSeconds: number, closeCall = false): string[] {
  const reasons: string[] = [];
  if (kind === 'cloud') {
    if (stacked > 0) reasons.push('its parts meet from this angle — one may hide in another, so they can’t all be counted; find a view where they stand apart');
    else if (clarity < CLEAR) reasons.push(`its parts nearly meet from this angle (clarity ${Math.round(clarity * 100)}%) — find a cleaner view`);
  } else if (kind === 'discrete') {
    if (stacked > 0) reasons.push('some points overlap from this angle — parts may be hidden behind others');
    else if (clarity < CLEAR) reasons.push(`parts nearly overlap from this angle (clarity ${Math.round(clarity * 100)}%) — find a cleaner view`);
  } else {
    if (watchedSeconds < WATCH_SECONDS)
      reasons.push(`watched for only ${Math.round(watchedSeconds)} s — a slow loop may not have come back around yet; hold the view longer before capturing, or run a deep survey`);
    if (clarity < CLEAR)
      reasons.push(
        `strands crowd from this angle (clarity ${Math.round(clarity * 100)}%) — the scouts may follow the wrong strand, so the path can seem to close; find a cleaner view`,
      );
    if (closeCall) reasons.push('the path almost closes: too close to call whether it returns from this reading — another moment or view can settle it');
  }
  return reasons;
}

/** Why a probe's reading is weak (none: good). */
export function probeReasons(regime: DynamicsRegime): string[] {
  return regime === 'ambiguous' ? ['drift and noise were too close to call — probe again'] : [];
}

/** The discovery a verdict makes; a confirmed one reveals the hidden object. */
export function discoveryOf(
  an: { def: AnomalyDef; designation: string; n: number; pos: Vec3; pace?: number },
  r: Extract<ClassifyResult, { status: 'classified' }>,
  e: Evidence,
  tick: number,
  revisedFrom?: string,
): Discovery {
  const discovery: Discovery = {
    id: `disc-${an.def.id}`,
    anomalyId: an.def.id,
    designation: an.designation,
    tick,
    tier: r.tier,
    ruleId: r.ruleId,
    name: r.name,
    plainName: r.plainName,
    title: r.title,
    family: r.family,
    taxonomy: r.taxonomy,
    facts: r.facts,
    weakReasons: r.weakReasons,
    evidence: { dimension: e.dimension!.observationId, structure: e.structure!.observationId, dynamics: e.dynamics!.observationId },
    facets: r.facets,
    foundAt: an.pos.map((x) => round(x, 1)) as Vec3,
    rulesVersion: RULES_VERSION,
  };
  if (r.kind) discovery.kind = r.kind;
  if (revisedFrom) discovery.revisedFrom = revisedFrom;
  if (r.tier === 'confirmed') {
    const reveal = revealFor(an.def);
    const pace = an.pace ?? 1;
    discovery.reveal = {
      generator: an.def.generator,
      label: reveal.label + (pace > 1.0005 ? ` · its motion sped up ×${round(pace, 2)} since it appeared (tides)` : ''),
      dimension: an.n,
      params: { ...an.def.params },
      equation: reveal.equation,
    };
  }
  return discovery;
}
