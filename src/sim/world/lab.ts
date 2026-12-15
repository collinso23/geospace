// World's part: the force lab's hands on a world (dev only) (moved whole from world.ts, step 12, Part
// 1). Its methods are World's own, installed on its prototype by world.ts: `this` is the world. These
// change the world outside the command log, so a world edited this way is never saved or replayed: only
// the dev server's force lab calls them (sim/labView.ts). The clock runs on.

import type { Vec3 } from '../../shared/protocol';
import { createModel, withRates } from '../anomalies/create';
import type { AnomalyDef } from '../anomalies/spec';
import type { RimSettings, SpawnSettings } from '../../shared/lab';
import type { SectorLife } from '../lifecycle';
import { heatedMass, type Laws } from '../physics';
import { SENSOR_DIM } from '../instruments/spatialAnalyzer';
import { randomOrthonormalColumns } from '../math/linalg';
import { len3, scale3 } from '../math/vec';
import { forkRng } from '../rng';
import { meanEnergy } from '../weight';
import { sightingOf, type SectorDef, type AnomalyRuntime, LAB_LIGHT_CAP } from '../world/shared';
import type { World } from '../world';

export const lab = {
  /** Lab: a sighting placed by hand, found at once (a lab sector finds everything). */
  labAddSighting(this: World, def: AnomalyDef): void {
    const an = this.runtime(def, def.life ?? Infinity, [...(def.vel ?? [0, 0, 0])] as Vec3);
    this.anomalies.push(an);
    if (this.sector.revealAll) this.found(an, null);
  },

  /** Lab: a ship placed by hand, without orders. */
  labAddShip(this: World, ship: SectorDef['units'][number]): void {
    this.units.push(this.makeUnit(ship));
  },

  /**
   * Lab: take bodies out of the world. A sighting leaves the logbook too. Any ship working a
   * sighting taken out, or tied to a ship taken out (following it, its pair partner, a Tender's
   * narrow beam on it), is released.
   */
  labRemove(this: World, ids: readonly string[]): void {
    const gone = new Set(ids);
    for (const id of gone) {
      const i = this.anomalies.findIndex((a) => a.def.id === id);
      if (i >= 0) {
        this.anomalies.splice(i, 1);
        this.logbook.remove(id);
      }
      const j = this.units.findIndex((u) => u.id === id);
      if (j >= 0) this.units.splice(j, 1);
      this.inWall.delete(id);
    }
    this.labRelease(gone);
  },

  /** Lab: release every ship working with these bodies (on a sighting, following, paired, beaming). */
  labRelease(this: World, ids: ReadonlySet<string>): void {
    for (const u of this.units) {
      const o = u.order;
      if (o && (ids.has(sightingOf(o) ?? '') || (o.type === 'follow' && ids.has(o.targetId)) || (o.type === 'pair' && ids.has(o.partnerId)) || (o.type === 'stabilize' && o.structure && ids.has(o.anomalyId)))) u.order = null;
      if (u.beam?.targetId && ids.has(u.beam.targetId)) u.beam = { mode: u.beam.mode };
    }
  },

  /**
   * Lab: a sighting changed (its size, rates or kind) is no longer what was measured, so what was
   * learned about it goes: its evidence, discovery and records, and its logbook entry (it gets a
   * fresh one of its own and keeps its designation). It is no longer the same object as its repeats,
   * so its hidden identity goes too (it never auto-links with them). Its truth view is asked again,
   * and ships working it are released, so no reading mixes the old object with the new.
   */
  labForget(this: World, an: AnomalyRuntime): void {
    const id = an.def.id;
    an.evidence = {};
    an.discovery = undefined;
    an.inconsistentReported = false;
    an.views = 0;
    an.shadowHistory = [];
    an.surveyBest = undefined;
    an.basis = undefined;
    an.projectionObservationId = undefined;
    if (an.def.identity) {
      const def = { ...an.def };
      delete def.identity;
      an.def = def;
    }
    for (let i = this.observations.length - 1; i >= 0; i--) if (this.observations[i].anomalyId === id) this.observations.splice(i, 1);
    for (let i = this.discoveries.length - 1; i >= 0; i--) if (this.discoveries[i].anomalyId === id) this.discoveries.splice(i, 1);
    if (this.logbook.entryOf(id)) this.logbook.unlink(id);
    this.labTruthViews?.delete(id);
    this.labRelease(new Set([id]));
  },

  /** Lab: put a sighting or a ship somewhere else; how it moves is unchanged. */
  labSetPosition(this: World, id: string, pos: Vec3): void {
    const b = this.anomaly(id) ?? this.unit(id);
    if (b) b.pos = [...pos] as Vec3;
  },

  /**
   * Lab: a sighting's clock, `seconds` left (and to begin with, so its clock ring reads full), or
   * null to last. Run out, it fades as in the game: its ships are released, and it stays in the
   * logbook. Ships working on it slow it, as always.
   */
  labSetClock(this: World, id: string, seconds: number | null): void {
    const an = this.anomaly(id);
    if (!an || an.faded) return;
    an.life = an.lifeMax = seconds ?? Infinity;
    an.fadingWarned = false;
  },

  /** Lab: set how a sighting or a ship is moving. */
  labSetVelocity(this: World, id: string, vel: Vec3): void {
    const b = this.anomaly(id) ?? this.unit(id);
    if (b) b.vel = [...vel] as Vec3;
  },

  /**
   * Lab: move a sighting into Nullspace ('null') or back to Realspace (null). It keeps its place,
   * motion and readings. Any ship at work on it is released: no order reaches Nullspace.
   */
  labSetLayer(this: World, id: string, layer: 'null' | null): void {
    const an = this.anomaly(id);
    if (!an) return;
    const def = { ...an.def };
    if (layer) def.layer = layer;
    else delete def.layer;
    an.def = def;
    this.labRelease(new Set([id]));
  },

  /**
   * Lab: make a sighting's weight negative (minus what its motion gives) or positive again, at once.
   * A Gravimeter weighing it and an Anchor holding its place are released, since both work by a pull,
   * and a weighing from before is marked as before the change.
   */
  labSetSign(this: World, id: string, negative: boolean): void {
    const an = this.anomaly(id);
    if (!an || !!an.def.negative === negative) return;
    const def = { ...an.def };
    if (negative) def.negative = true;
    else delete def.negative;
    an.def = def;
    this.reweigh(an);
    for (const u of this.units) {
      const o = u.order;
      if ((o?.type === 'weigh' || (o?.type === 'stabilize' && o.place)) && o.anomalyId === id) u.order = null;
    }
    const m = an.evidence.mass;
    if (m) an.evidence = { ...an.evidence, mass: { ...m, changedSince: this.tick } };
  },

  /**
   * Lab: a sighting's hidden size and apparent radius. What it weighs follows: mass scale × size³ ×
   * its long-run motion energy. It is no longer what was measured, so what was learned about it goes.
   */
  labResize(this: World, id: string, size: number, radius: number): void {
    const an = this.anomaly(id);
    if (!an) return;
    an.def = { ...an.def, size, radius };
    this.reweigh(an);
    this.labForget(an);
  },

  /**
   * Lab: new rates for a sighting's own motion, carrying on from where it is in its motion. The change
   * is recorded at its step, so a world picked up again replays it exactly (createModel). What it
   * weighs follows its new motion's long-run energy; it is another object now, so what was learned goes.
   */
  labSetMotion(this: World, id: string, rates: Record<string, number>): void {
    const an = this.anomaly(id);
    if (!an || an.faded) return;
    const params = { ...an.def.params, ...rates };
    const step = Math.round((an.def.phase ?? 0) * 10) + this.tick - an.born;
    const was = an.def.motion ?? { start: { ...an.def.params }, edits: [] };
    an.def = { ...an.def, params, motion: { start: was.start, edits: [...was.edits, { step, params }] } };
    an.model = withRates(an.model, an.def, params);
    this.reweigh(an);
    this.labForget(an);
  },

  /**
   * Lab: make a sighting a body of a rule family with these numbers, keeping its id and
   * name, its place, velocity and size (what it weighs follows the new kind's motion). Its model,
   * sensor embedding and frame are built afresh for its new dimension (the same seeded draws by id),
   * and its motion is counted from now. It is another object, so what was learned about it goes.
   */
  labChangeKind(this: World, id: string, generator: AnomalyDef['generator'], params: Record<string, number>): void {
    const an = this.anomaly(id);
    if (!an || an.faded) return;
    const def: AnomalyDef = { ...an.def, generator, params: { ...params }, phase: 0 };
    delete def.motion;
    delete def.paces;
    an.def = def;
    an.model = createModel(def);
    // Another object: whatever tides did to the old one is gone with it.
    an.pace = 1;
    this.reweigh(an);
    an.embedding = randomOrthonormalColumns(SENSOR_DIM, an.model.n, forkRng(this.seed, 'embed/' + id));
    an.frame = randomOrthonormalColumns(an.model.n, an.model.n, forkRng(this.seed, 'frame/' + id));
    an.orientation = undefined;
    an.born = this.tick;
    this.labForget(an);
  },

  /**
   * Lab: sightings come and go as in the game (the sector's `life`), or no new ones (null). Switched
   * on, it tops up to the starting few, counting only the spawner's own; its source carries on from
   * where it was, so no sighting comes twice. Off, the ones there fade on their own clocks.
   */
  labSetSpawning(this: World, life: SectorLife | null): void {
    if (!life) {
      this.sector.life = undefined;
      return;
    }
    if (this.sector.life) return;
    this.sector.life = life;
    this.real.source ??= this.makeSource(this.real, life);
    this.startSpawning(this.real, life);
    // Nullspace's too, if its group is on (build order step 9).
    const nullLife = this.nullLife();
    if (nullLife) this.startSpawning(this.nullSpawner, nullLife);
    // Found at once, even while paused (a lab sector finds everything).
    if (this.sector.revealAll) this.detect();
  },

  /**
   * Lab: the spawner's own settings (null: the game's) and the life they make, and Nullspace's (null
   * while its group is off). Their clock factors apply to every sighting at once. With spawning on,
   * the new lives take over now: fresh sources, counting their sightings from nought, topped up to
   * their starting few, on their own schedules.
   */
  labSetSpawnSettings(this: World, settings: SpawnSettings | null, life: SectorLife, nullLife: SectorLife | null = null): void {
    this.labSpawn = settings ? (JSON.parse(JSON.stringify(settings)) as SpawnSettings) : null;
    this.nullSettingsLife = nullLife;
    for (const sp of [this.real, this.nullSpawner]) {
      sp.source = null;
      sp.drawn = 0;
      sp.waiting = null;
    }
    if (!this.sector.life) return;
    this.sector.life = life;
    this.real.source = this.makeSource(this.real, life);
    this.startSpawning(this.real, life);
    const running = this.nullLife();
    if (running) this.startSpawning(this.nullSpawner, running);
    if (this.sector.revealAll) this.detect();
  },

  /** What a sighting weighs, from its long-run motion, its size, the laws and its pace (the heat in it). */
  reweigh(this: World, an: AnomalyRuntime): void {
    an.meanEnergy = meanEnergy(an.def);
    const size = an.def.size ?? an.def.radius;
    an.restMass = this.restWeight(an.def, an.meanEnergy, size);
    an.mass = heatedMass(an.restMass, size, an.meanEnergy, an.pace, this.laws.c);
    an.notedMass = an.mass;
    an.notedPace = an.pace;
  },

  /**
   * Lab: new laws, live; every sighting is weighed again under them. Under a light speed, anything
   * already at or above it (it was set moving while light speed was off, or higher) is slowed to
   * LAB_LIGHT_CAP of it, its direction kept: who was slowed, by name.
   */
  labSetLaws(this: World, laws: Laws): string[] {
    this.laws = laws;
    for (const an of this.anomalies) this.reweigh(an);
    const slowed: string[] = [];
    if (!(Number.isFinite(laws.c) && laws.c > 0)) return slowed;
    const slow = (b: { vel: Vec3 }) => {
      const s = len3(b.vel);
      if (!(s >= laws.c)) return false;
      b.vel = scale3(b.vel, (LAB_LIGHT_CAP * laws.c) / s);
      return true;
    };
    for (const an of this.anomalies) if (!an.faded && slow(an)) slowed.push(an.designation || an.def.id);
    for (const u of this.units) if (slow(u)) slowed.push(u.name);
    return slowed;
  },

  /** Lab: move the rim's edge. Bodies already past its new shell stay (they never count as leaving until back inside). */
  labSetEdge(this: World, radius: number): void {
    this.edge = radius;
    this.noteStartedOutside();
  },

  /** Lab: the rim's escape speed, thickness and thin places. */
  labSetRim(this: World, settings: Partial<RimSettings>): void {
    this.rimSettings = { ...this.rimSettings, ...settings };
    this.noteStartedOutside();
  },

  /** Lab: find everything at once, without running a tick (a world picked up again resumes exactly). */
  labFindAll(this: World): void {
    this.detect();
  },

  /** Lab: take every sighting and ship out of the world. */
  labClear(this: World): void {
    this.labRemove([...this.anomalies.map((a) => a.def.id), ...this.units.map((u) => u.id)]);
  },
};

export type LabPart = typeof lab;
