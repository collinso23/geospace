import { PeriodicOrbit, TorusFlow } from './flows';
import { Lorenz96 } from './lorenz96';
import { forkRng } from '../rng';
import { familyOf, mirrorChain, rhythmRates, ruleLabel } from '../ruleFamilies';
import { wythoff } from './mirrors';
import { RigidShape } from './polytope24';
import { CoupledRhythms } from './rhythms';
import { SettlingPoints } from './settle';
import { ShrinkingMaps } from './shrinkingMaps';
import { TriadFlow, triadRule } from './triad';
import type { AnomalyDef, AnomalyModel, GeneratorReveal } from './spec';

export function createModel(def: AnomalyDef): AnomalyModel {
  // A sighting the force lab changed begins with its first rates, and takes each change at the step
  // of its motion where it was made, as it did live: so a world picked up again is exactly the same.
  const edits = def.motion?.edits ?? [];
  let model = buildModel(def.motion ? { ...def, params: def.motion.start } : def);
  let next = 0;
  // Tides may have changed its pace along the way: each from its step on, as it happened live.
  const paces = def.paces ?? [];
  let pace = 1, nextPace = 0;
  // Where in its own motion this sighting begins — two sightings of one thing differ here.
  const steps = Math.round((def.phase ?? 0) * 10);
  for (let i = 0; i < steps; i++) {
    while (next < edits.length && edits[next].step <= i) model = withRates(model, def, edits[next++].params);
    while (nextPace < paces.length && paces[nextPace].step <= i) pace = paces[nextPace++].pace;
    model.advance(0.1 * pace);
  }
  while (next < edits.length) model = withRates(model, def, edits[next++].params);
  return model;
}

/**
 * The same object with new rates (the force lab): built afresh for them, so its normalisation suits
 * them, and carrying on from where `model` is in its motion (its state and its trail).
 */
export function withRates(model: AnomalyModel, def: AnomalyDef, params: Record<string, number>): AnomalyModel {
  const next = buildModel({ ...def, params });
  next.takeMotion(model);
  return next;
}

function buildModel(def: AnomalyDef): AnomalyModel {
  const p = def.params;
  switch (def.generator) {
    case 'mirrorShape': {
      const { angles, off } = mirrorChain(p);
      const shape = wythoff(angles, off);
      if ('problem' in shape) throw new Error(`mirrors ${angles.join('·')} make no shape (${shape.problem})`);
      return new RigidShape(shape.corners, p.omega1 ?? 0.27, p.omega2 ?? 0.19, 0, 0, shape.edges);
    }
    case 'settlingPoints':
      // Where each point starts, seeded by the sighting: the same id always settles the same way.
      return new SettlingPoints(p.points ?? 12, p.dims ?? 3, p.s ?? 1, p.settle ?? 1, p.omega1 ?? 0.27, p.omega2 ?? 0.19, forkRng(def.id, 'settle-start'));
    case 'ringFlow':
      // The Lorenz-96 rule at any drive, from rest to chaos.
      return new Lorenz96(p.N ?? 5, p.F ?? 8, 0.5);
    case 'phaseFlow':
      // Steady phases: one closes a knotted loop, two wind round a torus.
      return (p.paths ?? 2) === 1 ? new PeriodicOrbit((2 * Math.PI) / (p.period ?? 40)) : new TorusFlow(p.w1 ?? 0.21, p.w2 ?? 0.34, p.faint ?? 0);
    case 'shrinkingMaps':
      // A cloud piled up by shrinking maps, the same cloud for the same numbers, turning rigidly.
      return new ShrinkingMaps(p);
    case 'triadFlow':
      // Energy traded three at a time, driven and damped: bounded, whatever its numbers.
      return new TriadFlow(triadRule(p), p.pace ?? 0.5);
    case 'coupledRhythms': {
      // Where each rhythm starts, seeded by the sighting, so it can be watched falling in step.
      const rates = rhythmRates(p);
      const rng = forkRng(def.id, 'rhythm-phases');
      return new CoupledRhythms(rates, p.K ?? 0.05, rates.map(() => rng.range(0, 2 * Math.PI)));
    }
    default:
      throw new Error(`unknown generator ${def.generator}`);
  }
}

/** What a confirmed discovery reveals: the rule that made it, with its numbers. */
export function revealFor(def: AnomalyDef): GeneratorReveal {
  const family = familyOf(def.generator);
  if (!family) throw new Error(`unknown generator ${def.generator}`);
  return { label: ruleLabel(def.generator, def.params), equation: family.rule };
}
