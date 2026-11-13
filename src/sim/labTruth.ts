import type { LabTruth } from '../shared/lab';
import type { DynamicsObservation, Evidence, ProjectionObservation, SpatialObservation, ViewAngles } from '../shared/protocol';
import { TICK_DT, TICK_HZ } from '../shared/version';
import { revealFor } from './anomalies/create';
import { classify } from './classify';
import { captureReasons, discoveryOf, probeReasons, scanReasons } from './evidence';
import { energySwing, measureDynamics } from './instruments/dynamicsProbe';
import { PAIR_HALF_BASELINE, WATCH_SECONDS, castShadow, readShadow, seenShadow, sightingBasis, viewClarityOf } from './instruments/projection';
import { SCAN_MODES, SENSOR_DIM, runSpatialAnalyzer } from './instruments/spatialAnalyzer';
import { round } from './math/vec';
import { forkRng } from './rng';
import { UNIT_STATS } from './units';
import type { World } from './world';

// The force lab's hidden truth about one sighting (dev only): what perfect instruments would
// record now, graded by the game's own bars (evidence.ts), and what the rules make of it. It works
// on a copy of the sighting with random streams of its own, so the world, its sightings and its
// random draws are untouched: a lab world asked for its truth still runs as its test does.

/** Views tried for the clearest shadow: enough that even a sighting with few clear views shows one. */
const VIEWS = 96;
/** Perfect instruments. */
const Q = 1;
/** Deep scans at most, 10 s apart, while one hears something at the edge. */
const RESCANS = 5;
const RESCAN_TICKS = 10 * TICK_HZ;

export function labTruth(world: World, anomalyId: string): LabTruth | null {
  const an = world.anomaly(anomalyId);
  if (!an || an.faded) return null;
  const rng = (what: string) => forkRng(world.seed, `lab-truth/${anomalyId}/${what}`);
  const tick = world.tick;
  const id = (what: string) => `lab-${anomalyId}-${what}`;
  const grade = (reasons: string[]) => (reasons.length ? ('weak' as const) : ('good' as const));

  // A copy watched for a full watch from now: a flow's body is its recent path, and a copy starts
  // without one, so this is the path a 50 s watch would see from here.
  const copy = an.model.clone();
  const watchTicks = Math.round(WATCH_SECONDS * TICK_HZ);
  for (let t = 0; t < watchTicks; t++) copy.advance(TICK_DT);

  // Dimension: a deep scan at full quality. Even a perfect scan can hear a faint direction at the
  // edge of hearing; then it does as the game advises, scans again 10 s on, up to five times.
  let r = runSpatialAnalyzer(copy, an.embedding, Q, SCAN_MODES.deep.seconds, rng('scan/0'));
  for (let k = 1; k < RESCANS && scanReasons(r, 'deep').length; k++) {
    for (let t = 0; t < RESCAN_TICKS; t++) copy.advance(TICK_DT);
    r = runSpatialAnalyzer(copy, an.embedding, Q, SCAN_MODES.deep.seconds, rng(`scan/${k}`));
  }
  const spatial: SpatialObservation = {
    id: id('dimension'), tick, anomalyId, unitIds: [], quality: Q,
    instrument: 'spatial_analyzer', depth: 'deep', fullSensitivity: r.fullSensitivity, atEdge: r.atEdge, rulesOut: r.rulesOut,
    sensorDim: SENSOR_DIM, eigenvalues: r.eigenvalues, threshold: r.threshold, dimension: r.dimension,
  };
  const dimReasons = scanReasons(r, 'deep');

  // Shadow: the clearest of a seeded sweep of views, on the meter the game uses.
  const sweep = rng('views');
  let best: { view: ViewAngles; clarity: number } | null = null;
  for (let k = 0; k < VIEWS; k++) {
    const r4 = (x: number) => round(x, 4);
    const view = { azimuth: r4(sweep.range(-Math.PI, Math.PI)), elevation: r4(sweep.range(-1.4, 1.4)), roll: r4(sweep.range(-Math.PI, Math.PI)) };
    const { clarity } = viewClarityOf(copy, an.frame, view);
    if (!best || clarity > best.clarity) best = { view, clarity };
  }
  const shadow = castShadow(copy, sightingBasis(an.frame, best!.view));
  const sr = readShadow(copy, shadow, Q, rng('shadow'), watchTicks);
  const seen = seenShadow(shadow, sr.clusters, sr.merged);
  const projection: ProjectionObservation = {
    id: id('structure'), tick, anomalyId, unitIds: [], quality: Q,
    instrument: 'projection', baseline: 2 * PAIR_HALF_BASELINE, view: best!.view,
    clarity: sr.clarity, stackedSpots: seen.stacked.length, watchedSeconds: WATCH_SECONDS, structure: sr.reading,
    kind: seen.kind, points: seen.points, edges: seen.edges,
  };
  const shadowReasons = captureReasons(sr.reading.kind, seen.stacked.length, sr.clarity, WATCH_SECONDS, sr.closeCall);

  // Dynamics: a full probe at full quality, its x₁ traced as the Flow Probe traces it. Even a perfect
  // probe can find drift and noise too close to call (its estimate's noise sits between 3σ and 4σ about
  // once in 370 probes); then it does as the game advises and probes again, up to five times.
  let series: number[] = [];
  let energies: number[] = [];
  let d!: ReturnType<typeof measureDynamics>;
  for (let k = 0; k < RESCANS; k++) {
    const partsBefore = copy.parts();
    series = [];
    energies = [];
    for (let t = 0; t < Math.round(UNIT_STATS.flow_probe.duration * TICK_HZ); t++) {
      copy.advance(TICK_DT);
      const p = copy.observable();
      series.push(round((p[0] - copy.center[0]) / copy.scale, 4));
      energies.push(copy.energy());
    }
    d = measureDynamics(copy, partsBefore, Q, rng(k ? `probe/${k}` : 'probe'));
    if (d.regime !== 'ambiguous') break;
  }
  const dynamics: DynamicsObservation = {
    id: id('dynamics'), tick, anomalyId, unitIds: [], quality: Q,
    instrument: 'dynamics_probe', lambda: d.lambda, lambdaSigma: d.lambdaSigma, regime: d.regime,
    rigidity: d.rigidity, rigid: d.rigid, divergence: d.divergence, series, seriesDt: TICK_DT, swing: energySwing(energies),
  };
  const dynReasons = probeReasons(d.regime);

  const evidence: Evidence = {
    dimension: { value: r.dimension, confidence: Q, observationId: spatial.id, grade: grade(dimReasons), reasons: dimReasons },
    structure: { reading: sr.reading, confidence: round(Q * (0.3 + 0.7 * sr.clarity), 3), observationId: projection.id, grade: grade(shadowReasons), reasons: shadowReasons },
    dynamics: {
      regime: d.regime, lambda: d.lambda, rigid: d.rigid, rigidity: d.rigidity, swing: dynamics.swing,
      confidence: d.regime === 'ambiguous' ? 0.3 : Q, observationId: dynamics.id, grade: grade(dynReasons), reasons: dynReasons,
    },
  };
  const verdict = classify(evidence);
  const discovery =
    verdict.status === 'classified' ? { ...discoveryOf({ def: an.def, designation: an.designation, n: an.model.n, pos: an.pos, pace: an.pace }, verdict, evidence, tick), id: id('discovery') } : null;
  const shortfall =
    verdict.status === 'classified'
      ? verdict.weakReasons
      : verdict.status === 'inconsistent'
        ? [`the perfect readings contradict each other: ${verdict.why}`]
        : ['the perfect readings were not enough to classify it'];
  const reveal = revealFor(an.def);
  return {
    anomalyId, label: reveal.label, equation: reveal.equation, generator: an.def.generator, params: { ...an.def.params },
    dimension: an.model.n, mass: an.mass, observations: [spatial, projection, dynamics], view: best!.view, evidence, discovery, shortfall,
  };
}
