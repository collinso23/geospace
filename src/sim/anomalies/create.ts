import { ORBIT_REVEAL, PeriodicOrbit, TORUS_REVEAL, TorusFlow } from './flows';
import { LORENZ96_REVEAL, Lorenz96 } from './lorenz96';
import { RegularPolytope, polytopeReveal, type PolytopeKind } from './polytope24';
import type { AnomalyDef, AnomalyModel, GeneratorId, GeneratorReveal } from './spec';

const POLYTOPE: Partial<Record<GeneratorId, PolytopeKind>> = {
  polytope24: '24-cell',
  polytope16cell: '16-cell',
  tesseract: 'tesseract',
  simplex5: '5-cell',
};

export function createModel(def: AnomalyDef): AnomalyModel {
  const model = buildModel(def);
  // Where in its own motion this sighting begins — two sightings of one thing differ here.
  const steps = Math.round((def.phase ?? 0) * 10);
  for (let i = 0; i < steps; i++) model.advance(0.1);
  return model;
}

function buildModel(def: AnomalyDef): AnomalyModel {
  const p = def.params;
  const kind = POLYTOPE[def.generator];
  if (kind) return new RegularPolytope(kind, p.omega1 ?? 0.31, p.omega2 ?? 0.17);
  switch (def.generator) {
    case 'lorenz96':
      return new Lorenz96(p.N ?? 5, p.F ?? 8, p.timeScale ?? 0.5);
    case 'torusFlow':
      return new TorusFlow(p.w1 ?? 0.21, p.w2 ?? 0.34, p.faint ?? 0);
    case 'periodicOrbit':
      return new PeriodicOrbit(p.omega ?? (2 * Math.PI) / 40);
    default:
      throw new Error(`unknown generator ${def.generator}`);
  }
}

export function revealFor(def: AnomalyDef): GeneratorReveal {
  const kind = POLYTOPE[def.generator];
  if (kind) return polytopeReveal(kind);
  switch (def.generator) {
    case 'lorenz96':
      return { ...LORENZ96_REVEAL, label: `${LORENZ96_REVEAL.label} (N=${def.params.N ?? 5}, F=${def.params.F ?? 8})` };
    case 'torusFlow':
      return TORUS_REVEAL;
    case 'periodicOrbit':
      return ORBIT_REVEAL;
    default:
      throw new Error(`unknown generator ${def.generator}`);
  }
}
