import { LORENZ96_REVEAL, Lorenz96 } from './lorenz96';
import { POLYTOPE24_REVEAL, Polytope24 } from './polytope24';
import type { AnomalyDef, AnomalyModel, GeneratorReveal } from './spec';

export function createModel(def: AnomalyDef): AnomalyModel {
  switch (def.generator) {
    case 'polytope24':
      return new Polytope24(def.params.omega1 ?? 0.31, def.params.omega2 ?? 0.17);
    case 'lorenz96':
      return new Lorenz96(def.params.N ?? 5, def.params.F ?? 8, def.params.timeScale ?? 0.5);
  }
}

export function revealFor(def: AnomalyDef): GeneratorReveal {
  switch (def.generator) {
    case 'polytope24':
      return POLYTOPE24_REVEAL;
    case 'lorenz96':
      return {
        ...LORENZ96_REVEAL,
        label: `${LORENZ96_REVEAL.label} (N=${def.params.N ?? 5}, F=${def.params.F ?? 8})`,
      };
  }
}
