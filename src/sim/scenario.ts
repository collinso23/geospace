import type { Scenario, ScenarioLaws } from '../shared/lab';
import type { AnomalyDef, GeneratorId } from './anomalies/spec';
import type { Laws } from './physics';
import type { SectorDef } from './world';

export const lawsOf = (l: ScenarioLaws): Laws => ({ G: l.G, massScale: l.massScale, c: l.c ?? Infinity });
export const scenarioLaws = (l: Laws): ScenarioLaws => ({ G: l.G, massScale: l.massScale, c: Number.isFinite(l.c) ? l.c : null });

const UNIT_NAMES: Record<string, string> = {
  witness_frame: 'Witness Frame',
  parallax_scout: 'Parallax Scout',
  flow_probe: 'Flow Probe',
  anchor: 'Anchor',
  tender: 'Tender',
  gravimeter: 'Gravimeter',
};

/** A scenario as a sector: hand-placed, every sighting found from the start, its own laws. */
export function scenarioSector(s: Scenario): SectorDef {
  return {
    id: 'lab-' + s.name,
    name: `Force lab · ${s.name}`,
    seed: s.seed ?? 'lab-' + s.name,
    radius: s.radius ?? 1400,
    units: s.units.map((u) => ({ id: u.id, kind: u.kind, name: u.name ?? UNIT_NAMES[u.kind] ?? u.kind, pos: u.pos, ...(u.vel ? { vel: u.vel } : {}) })),
    anomalies: s.anomalies.map(
      (a): AnomalyDef => ({
        id: a.id,
        generator: a.generator as GeneratorId,
        params: { ...a.params },
        pos: a.pos,
        radius: a.radius,
        ...(a.size !== undefined ? { size: a.size } : {}),
        ...(a.vel ? { vel: a.vel } : {}),
        ...(a.phase !== undefined ? { phase: a.phase } : {}),
        ...(a.life !== undefined ? { life: a.life } : {}),
      }),
    ),
    landmarks: [],
    laws: lawsOf(s.laws),
    revealAll: true,
    lab: true,
    ...(s.commands?.length ? { script: s.commands } : {}),
  };
}
