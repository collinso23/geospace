import { SECTOR_01 } from '../content/sector01';
import type { Scenario, ScenarioLaws } from '../shared/lab';
import type { AnomalyDef, GeneratorId } from './anomalies/spec';
import { RIM, type Laws } from './physics';
import type { Vec3 } from '../shared/protocol';
import { TICK_DT } from '../shared/version';
import { round } from './math/vec';
import { EDGE_FACTOR, type SectorDef, type World } from './world';
import { lifeOf, nullLifeOf } from './labSpawn';
import { hypot } from './math/strict';

export const lawsOf = (l: ScenarioLaws): Laws => ({ G: l.G, massScale: l.massScale, c: l.c ?? Infinity, ...(l.cross !== undefined ? { cross: l.cross } : {}) });

/** A body set moving at or above light speed (a speed nothing with weight can have): why, or null. */
export function tooFast(id: string, vel: Vec3 | undefined, c: number | null): string | null {
  if (!vel || c === null || !(c > 0)) return null;
  return hypot(vel[0], vel[1], vel[2]) >= c ? `${id} would move at or above light speed (${c} u/s here)` : null;
}

/** A scenario that starts a body at or above its own light speed: why, or null. */
export function lightProblem(s: Scenario): string | null {
  for (const b of [...s.anomalies, ...s.units]) {
    const problem = tooFast(b.id, b.vel, s.laws.c);
    if (problem) return problem;
  }
  return null;
}
export const scenarioLaws = (l: Laws): ScenarioLaws => ({ G: l.G, massScale: l.massScale, c: Number.isFinite(l.c) ? l.c : null, ...(l.cross !== undefined ? { cross: l.cross } : {}) });

const UNIT_NAMES: Record<string, string> = {
  witness_frame: 'Witness Frame',
  parallax_scout: 'Parallax Scout',
  flow_probe: 'Flow Probe',
  anchor: 'Anchor',
  tender: 'Tender',
  gravimeter: 'Gravimeter',
  mothership: 'Mothership',
};

/** A scenario's sighting as the world defines it. */
export function sightingDef(a: Scenario['anomalies'][number]): AnomalyDef {
  return {
    id: a.id,
    generator: a.generator as GeneratorId,
    params: { ...a.params },
    pos: a.pos,
    radius: a.radius,
    ...(a.size !== undefined ? { size: a.size } : {}),
    ...(a.vel ? { vel: a.vel } : {}),
    ...(a.phase !== undefined ? { phase: a.phase } : {}),
    ...(a.motion ? { motion: { start: { ...a.motion.start }, edits: a.motion.edits.map((x) => ({ step: x.step, params: { ...x.params } })) } } : {}),
    ...(a.life !== undefined ? { life: a.life } : {}),
    ...(a.lifeMax !== undefined ? { lifeMax: a.lifeMax } : {}),
    ...(a.spawned ? { spawned: true } : {}),
    ...(a.paces ? { paces: a.paces.map((p) => ({ ...p })) } : {}),
    ...(a.layer ? { layer: a.layer } : {}),
    ...(a.negative ? { negative: true as const } : {}),
  };
}

/** A scenario's ship as the sector places it (named after its class unless it has a name). */
export function shipDef(u: Scenario['units'][number]): SectorDef['units'][number] {
  return { id: u.id, kind: u.kind, name: u.name ?? UNIT_NAMES[u.kind] ?? u.kind, pos: u.pos, ...(u.vel ? { vel: u.vel } : {}) };
}

/**
 * The force-lab world as it stands, as a scenario a new world can start from (dev only: the lab's
 * Undo and Save as): every body where it is and moving as it is, under the laws as they are, with
 * the world's own seed (so every sighting keeps its orientation, whatever the file is called), its
 * tick, and each sighting's place in its own motion and its clock, so a new world picks up exactly
 * where this one is. Ships keep their place and motion, not their orders or charges.
 */
export function scenarioFromWorld(w: World): Scenario {
  return {
    name: w.sector.id.replace(/^lab-/, ''),
    seed: w.seed,
    laws: scenarioLaws(w.laws),
    radius: w.sector.radius,
    ...(Number.isFinite(w.edge) ? { edge: w.edge } : {}),
    ...(rimChanged(w) ? { rim: { ...w.rimSettings } } : {}),
    ...(w.sector.tides === false ? { tides: false as const } : {}),
    ...(w.sector.revealAll ? {} : { finding: 'game' as const }),
    tick: w.tick,
    ...(w.sector.life ? { spawning: true } : {}),
    ...(w.spawnedSoFar ? { spawnedSoFar: w.spawnedSoFar } : {}),
    ...(w.labSpawnSettings ? { spawn: JSON.parse(JSON.stringify(w.labSpawnSettings)) } : {}),
    ...(w.spawnDrawn !== w.spawnedSoFar ? { spawnDrawn: w.spawnDrawn } : {}),
    ...(w.nullSpawnedSoFar ? { nullSpawnedSoFar: w.nullSpawnedSoFar } : {}),
    ...(w.nullSpawnDrawn !== w.nullSpawnedSoFar ? { nullSpawnDrawn: w.nullSpawnDrawn } : {}),
    // Each spawner's timing, so the world picked up again carries on exactly.
    ...(w.spawnTiming ? { spawnDue: w.spawnTiming } : {}),
    ...(w.nullSpawnTiming ? { nullSpawnDue: w.nullSpawnTiming } : {}),
    anomalies: w.anomalies
      .filter((a) => !a.faded)
      .map((an) => ({
        id: an.def.id,
        generator: an.def.generator,
        params: { ...an.def.params },
        radius: an.def.radius,
        ...(an.def.size !== undefined ? { size: an.def.size } : {}),
        pos: [...an.pos] as Vec3,
        vel: [...an.vel] as Vec3,
        phase: round((an.def.phase ?? 0) + (w.tick - an.born) * TICK_DT, 1),
        ...(an.def.motion ? { motion: an.def.motion } : {}),
        ...(Number.isFinite(an.life) ? { life: an.life, lifeMax: an.lifeMax } : {}),
        ...(an.spawned ? { spawned: true } : {}),
        ...(an.def.paces ? { paces: an.def.paces.map((p) => ({ ...p })) } : {}),
        ...(an.def.layer ? { layer: an.def.layer } : {}),
        ...(an.def.negative ? { negative: true as const } : {}),
      })),
    units: w.units.map((u) => ({ id: u.id, kind: u.kind, name: u.name, pos: [...u.pos] as Vec3, vel: [...u.vel] as Vec3 })),
  };
}

/** Whether a world's rim differs from the game's: only then does Save as write it. */
function rimChanged(w: World): boolean {
  const s = w.rimSettings;
  return s.escape !== RIM.escape || s.width !== RIM.width || !s.thin;
}

/** A scenario as a sector: hand-placed, every sighting found from the start (unless it finds as the game does), its own laws. */
export function scenarioSector(s: Scenario): SectorDef {
  return {
    id: 'lab-' + s.name,
    name: `Force lab · ${s.name}`,
    seed: s.seed ?? 'lab-' + s.name,
    radius: s.radius ?? 1400,
    edge: s.edge ?? EDGE_FACTOR * (s.radius ?? 1400),
    ...(s.rim ? { rim: { ...s.rim } } : {}),
    ...(s.tides === false ? { tides: false as const } : {}),
    units: s.units.map(shipDef),
    anomalies: s.anomalies.map(sightingDef),
    landmarks: [],
    laws: lawsOf(s.laws),
    revealAll: s.finding !== 'game',
    lab: true,
    ...(s.tick !== undefined ? { startTick: s.tick } : {}),
    // Sightings come and go by the lab's own settings, or the sector's (src/content/sector01.ts).
    ...(s.spawning ? { life: s.spawn ? lifeOf(s.spawn) : SECTOR_01.life } : {}),
    ...(s.spawn ? { labSpawn: s.spawn } : {}),
    ...(s.spawnedSoFar ? { spawnedSoFar: s.spawnedSoFar } : {}),
    ...(s.spawnDrawn !== undefined ? { spawnDrawn: s.spawnDrawn } : {}),
    // Nullspace's spawner (build order step 9), while its group is on (with the game's values, the
    // game's own: step 9b), and how far it had got.
    ...(s.spawn ? (nullLifeOf(s.spawn) ? { nullLife: nullLifeOf(s.spawn)! } : {}) : s.spawning && SECTOR_01.nullLife ? { nullLife: SECTOR_01.nullLife } : {}),
    ...(s.nullSpawnedSoFar ? { nullSpawnedSoFar: s.nullSpawnedSoFar } : {}),
    ...(s.nullSpawnDrawn !== undefined ? { nullSpawnDrawn: s.nullSpawnDrawn } : {}),
    ...(s.spawnDue ? { spawnDue: { ...s.spawnDue } } : {}),
    ...(s.nullSpawnDue ? { nullSpawnDue: { ...s.nullSpawnDue } } : {}),
    ...(s.commands?.length ? { script: s.commands } : {}),
  };
}
