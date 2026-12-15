import type { Command, Discovery, FieldNote, GameEvent, GameEventType, Observation, SaveFile, ServerMessage, RimSounding, Sounding, UnseenView, Vec3, ViewAngles } from '../shared/protocol';
import { RULES_VERSION, TICK_DT } from '../shared/version';
import { createModel } from './anomalies/create';
import type { AnomalyDef } from './anomalies/spec';
import type { FeedSettings, LayerView, RimSettings, SpawnDue, SpawnSettings } from '../shared/lab';
import { FADING_BELOW, FEED, SightingSource, type SectorLife } from './lifecycle';
import type { CentreBody } from './orbits';
import { NO_GRAVITY, RIM, anomalyMass, heatedMass, type Laws, type RimLobe } from './physics';
import { SENSOR_DIM } from './instruments/spatialAnalyzer';
import { PlayerRecord } from './record';
import { randomOrthonormalColumns } from './math/linalg';
import { len3, round } from './math/vec';
import { forkRng, hashString } from './rng';
import { meanEnergy } from './weight';
import { JOB_LIMIT, QUEUEABLE, QUEUE_LIMIT, isJob, isQueued, orderWords, unitsOf } from '../shared/queue';
import { UNIT_STATS, type Unit } from './units';
import { KINDS, KIND_NAME, thrustMass } from './kinds';
import { noStores, storeWeight } from './economy';
import { type RidePlan, ordinal, type SectorDef, type AnomalyRuntime, type LogEntry, EDGE_FACTOR, type Spawner, newSpawner, NULL_STREAM, names } from './world/shared';
import { tow, type TowPart } from './orders/tow';
import { ride, type RidePart } from './orders/ride';
import { dock, type DockPart } from './orders/dock';
import { energy, type EnergyPart } from './orders/energy';
import { yard, type YardPart } from './orders/yard';
import { research, type ResearchPart } from './orders/research';
import { mining, type MiningPart } from './orders/mining';
import { survey, type SurveyPart } from './orders/survey';
import { gravimeter, type GravimeterPart } from './orders/gravimeter';
import { moves, type MovesPart } from './orders/moves';
import { sightings, type SightingsPart } from './world/sightings';
import { evidence, type EvidencePart } from './world/evidence';
import { logbook, type LogbookPart } from './world/logbook';
import { lab, type LabPart } from './world/lab';
import { checks, type ChecksPart } from './orders/checks';
import { instruments, type InstrumentsPart } from './orders/instruments';
import { jobs, type JobsPart } from './orders/jobs';

export type { RidePlan, SectorDef, AnomalyRuntime, LogEntry } from './world/shared';
export { EDGE_FACTOR, LAB_LIGHT_CAP } from './world/shared';

/** World's methods that live in its part files (src/sim/orders/, src/sim/world/). */
export interface World extends TowPart, RidePart, DockPart, EnergyPart, YardPart, ResearchPart, MiningPart, SurveyPart, GravimeterPart, MovesPart, SightingsPart, EvidencePart, LogbookPart, LabPart, InstrumentsPart, ChecksPart, JobsPart {}

export class World {
  tick = 0;
  readonly units: Unit[];
  readonly anomalies: AnomalyRuntime[];
  // The player's own record spans galaxies (build order step 10c): it lives in `player`, shared by
  // every galaxy of a universe, and these read it.
  get observations(): Observation[] {
    return this.player.observations;
  }
  /** The Gravimeter's soundings of the pull (build order step 9b), oldest first, every galaxy's. */
  get soundings(): Sounding[] {
    return this.player.soundings;
  }
  /** Its rim soundings (build order step 10b), oldest first, every galaxy's. */
  get rimSoundings(): RimSounding[] {
    return this.player.rimSoundings;
  }
  /** Fixes on something unseen in this galaxy, the rules' deduction from its soundings alone (sim/unseen.ts). */
  unseen: UnseenView[] = [];
  get discoveries(): Discovery[] {
    return this.player.discoveries;
  }
  get events(): GameEvent[] {
    return this.player.events;
  }
  /** This galaxy's honest record (never sent). */
  readonly log: LogEntry[] = [];
  get commandLog(): { tick: number; command: Command }[] {
    return this.player.commandLog;
  }
  /** The player's own record: which sightings they believe are one thing. */
  get logbook() {
    return this.player.logbook;
  }
  get links(): { tick: number; anomalyId: string; entryId: string }[] {
    return this.player.links;
  }
  get fieldNotes(): FieldNote[] {
    return this.player.fieldNotes;
  }
  /** Sightings the player found that have faded since. */
  readonly fadedSightings: { anomalyId: string; tick: number }[] = [];
  /** Found sightings that reached the rim and were turned back, oldest first. */
  readonly edgeBounces: { anomalyId: string; tick: number }[] = [];
  /** Found sightings that left the galaxy, oldest first. */
  readonly leftSightings: { anomalyId: string; tick: number }[] = [];
  /**
   * What the sightings that left carried off (build order step 10a, decision 23), so the galaxy's
   * books still close: each layer's own (its motion, its height on the rim, its heat, and the pulls
   * within the layer it no longer feels) and the pulls between the layers.
   */
  readonly carriedOff = { real: { momentum: [0, 0, 0] as Vec3, energy: 0 }, null: { momentum: [0, 0, 0] as Vec3, energy: 0 }, cross: 0 };
  /** For the field guide: the first time something the player sees nears light speed, and the first time one of their ships' clocks runs 1% slow. */
  readonly lightMoments: { tick: number; kind: 'fast' | 'slow' | 'pushed'; who: string; anomalyId?: string; share: number; lightSpeed: number }[] = [];
  /** For the field guide: the first found sighting fed a minute with a companion found too, and the found ones (the refill). */
  readonly fedMoments: { tick: number; anomalyId: string; companionIds: string[] }[] = [];
  /** Changes a ship saw, oldest first. */
  readonly seenChanges: { anomalyId: string; tick: number; why: string }[] = [];
  /** Readings taken while gravity pulled the ship off its station. */
  readonly pulledOff: { anomalyId: string; observationId: string; seconds: number }[] = [];
  /** The sector's physics (the force lab changes it live). */
  laws: Laws;
  /** Where the rim begins, from the origin (the force lab moves it live). */
  edge: number;
  /** The rim's escape speed, thickness and thin places (the force lab changes them live). */
  rimSettings: RimSettings;
  /** The thin places' directions, from the seed (worked out once). */
  lobes: RimLobe[] | null = null;
  /**
   * The force lab's Show hidden truth (dev only): each sighting's clearest view, for a live
   * hologram in a lab world's snapshots (null: off, and always in the game).
   */
  labTruthViews: Map<string, ViewAngles> | null = null;
  /**
   * The force lab's layer view (dev only): which sightings a lab world's snapshots carry, Realspace's
   * (as the game shows it), Nullspace's, or both. It only draws; a game world never reads it.
   */
  labLayerView: LayerView = 'both';
  /** Where new sightings come from (sectors with a life), and when the next is due. */
  readonly real: Spawner = newSpawner();
  /** The force lab's Nullspace spawner (build order step 9), and the life it runs on while its group is on. */
  readonly nullSpawner: Spawner = newSpawner('null');
  nullSettingsLife: SectorLife | null = null;
  /** The force lab's own spawn settings (null: the game's). */
  labSpawn: SpawnSettings | null = null;
  pending: Command[] = [];
  /** Bodies past the edge now, in the rim: a found sighting turning back from it is said once it is back inside. */
  readonly inWall = new Set<string>();
  /**
   * Bodies past the rim's shell when the world was made or the lab moved the edge: they leave only
   * once they have come back inside and gone out again (the lab never removes what it placed).
   */
  readonly startedOutside = new Set<string>();
  /** Bodies that came in from the gap (build order step 10c): crossing the rim inward isn't turning back from it. */
  readonly crossedIn = new Set<string>();
  /** Crossing rides' plans, by the command carrying one, until it is applied (a Map, so a snapshot keeps one waiting). */
  readonly plans = new Map<Command, RidePlan>();
  /** The warning an order went ahead with (refuse the impossible, warn the uncertain: step 11e), for apply's chronicle line. */
  readonly warnings = new Map<Command, string>();
  /** Checking an order that goes into a queue (step 11's playtest): what the ship's state now says waits for its start. */
  queuing = false;
  /**
   * In a universe of more than one galaxy (build order step 10c): a partner a Mothership is riding
   * goes past the rim with it, into the gap, rather than leaving for good.
   */
  crossing = false;
  /**
   * In a universe of more than one galaxy: what the rims ahead give a ride from its partner's place
   * to a point (both in this world's frame) in a galaxy (its id): what a rim it goes in
   * through gives, less what one it goes out through takes. Bound for another galaxy, both rims at
   * their usual depth (public, as the speed that leaves is); within one, only a rim the player has
   * sounded on the way, at the depth sounded (where a rim begins is never given away).
   */
  rimAhead: ((galaxy: string, from: Vec3, target: Vec3) => number) | null = null;
  /** In a gap (step 11's playtest): how far from the centre the far galaxy's rim begins, for a ride bound there (the universe wires it). */
  rimIn: ((galaxy: string) => number | null) | null = null;

  constructor(
    readonly sector: SectorDef,
    readonly seed: string = sector.seed,
    /** The player's own record, shared by every galaxy of a universe (build order step 10c). */
    readonly player: PlayerRecord = new PlayerRecord(),
  ) {
    this.tick = sector.startTick ?? 0;
    this.laws = sector.laws ?? NO_GRAVITY;
    this.edge = sector.edge ?? EDGE_FACTOR * sector.radius;
    this.rimSettings = { escape: RIM.escape, width: RIM.width, thin: true, ...sector.rim };
    this.units = sector.units.map((u) => this.makeUnit(u));
    // The economy (build order step 11a): on for the player once any galaxy of theirs has one.
    if (sector.economy) this.player.economy = true;
    if (sector.research !== undefined) this.player.research = sector.research;
    this.anomalies = sector.anomalies.map((def) => {
      const an = this.runtime(def, def.life ?? Infinity, [...(def.vel ?? [0, 0, 0])] as Vec3);
      if (def.lifeMax !== undefined) an.lifeMax = def.lifeMax;
      if (def.spawned) an.spawned = true;
      return an;
    });
    // Whatever starts past the edge (a world picked up again) is already in the rim: nothing to say.
    for (const b of [...this.anomalies.map((a) => ({ id: a.def.id, pos: a.pos })), ...this.units]) if (len3(b.pos) > this.edge) this.inWall.add(b.id);
    this.noteStartedOutside();
    this.log.push({ tick: 0, type: 'world_created', data: { sector: sector.id, seed, rulesVersion: RULES_VERSION } });
    this.labSpawn = sector.labSpawn ? (JSON.parse(JSON.stringify(sector.labSpawn)) as SpawnSettings) : null;
    this.real.spawned = sector.spawnedSoFar ?? 0;
    this.real.drawn = sector.spawnDrawn ?? this.real.spawned;
    this.real.source = sector.life ? this.makeSource(this.real, sector.life) : null;
    if (sector.life) this.startSpawning(this.real, sector.life, sector.spawnDue);
    this.nullSettingsLife = sector.nullLife ?? null;
    this.nullSpawner.spawned = sector.nullSpawnedSoFar ?? 0;
    this.nullSpawner.drawn = sector.nullSpawnDrawn ?? this.nullSpawner.spawned;
    const nullLife = this.nullLife();
    if (nullLife) {
      // Built at load, as Realspace's is, rather than at its first arrival.
      this.nullSpawner.source = this.makeSource(this.nullSpawner, nullLife);
      this.startSpawning(this.nullSpawner, nullLife, sector.nullSpawnDue);
    } else if (sector.nullSpawnDue) this.keepTiming(this.nullSpawner, sector.nullSpawnDue); // paused by a push of 0
  }

  /**
   * A spawner's source for this life, caught up with the sightings it had already placed (a lab
   * world picked up again). The lab's settings may leave out the opening or the check, or change how
   * sizes vary; the game's life sets none of these. Nullspace's draws its picks and ids apart.
   */
  makeSource(sp: Spawner, life: SectorLife): SightingSource {
    const lab = life.opening === false || life.check === false || life.sizeSpread !== undefined;
    const opts = { ...(lab ? { opening: life.opening, check: life.check, sizeSpread: life.sizeSpread } : {}), ...(sp.layer ? { stream: NULL_STREAM, idPrefix: 'null' } : {}) };
    const source = new SightingSource(life.seed ?? this.seed, life.recipe, opts);
    for (let i = 0; i < sp.drawn; i++) source.next();
    return source;
  }

  /** The seed a spawner's places, lifetimes and gaps are drawn from (Nullspace's apart from Realspace's). */
  spawnSeed(sp: Spawner, life: SectorLife): string {
    return (life.seed ?? this.seed) + (sp.layer ? NULL_STREAM : '');
  }

  /**
   * The life Nullspace's spawner runs on now (build order step 9), or null: while the sector has
   * one and its spawning is on, and the layers act on each other (unticking the lab's Nullspace box
   * sets the push to 0, which pauses it). The game's is rare and hidden (Sector 01, step 9b); a lab
   * world's comes from its spawn settings.
   */
  nullLife(): SectorLife | null {
    if (!this.nullSettingsLife || !this.sector.life || (this.laws.cross ?? -1) === 0) return null;
    return this.nullSettingsLife;
  }

  /**
   * A spawner's first sightings, staggered so they don't all fade together, then the schedule. A
   * lab world picked up again carries on: its source has skipped what it had already made
   * (makeSource). With its timing kept (`due`, from Save as and Undo) it carries on exactly, with no
   * top-up; from an older file without one, only the spawned sightings short of the starting few
   * arrive (none in a game world, which starts empty) and the next comes a full gap later.
   */
  startSpawning(sp: Spawner, life: SectorLife, due?: SpawnDue): void {
    if (due) {
      this.keepTiming(sp, due);
      return;
    }
    const alive = this.anomalies.filter((a) => !a.faded && a.spawned && a.def.layer === sp.layer).length;
    for (let i = 0; i < life.startAlive - alive; i++) this.spawn(sp, life, 1 - 0.2 * i);
    sp.nextTick = this.tick + this.gapTicks(sp, life);
  }

  /** A spawner's timing as a world picked up again had it. */
  private keepTiming(sp: Spawner, due: SpawnDue): void {
    sp.nextTick = due.next;
    sp.lastTick = due.last;
  }

  /** How many sightings the sector's spawner has made. */
  get spawnedSoFar(): number {
    return this.real.spawned;
  }

  /** How many its current source has made, since the lab's spawn settings last changed. */
  get spawnDrawn(): number {
    return this.real.drawn;
  }

  /** The same two counts for the force lab's Nullspace spawner (build order step 9). */
  get nullSpawnedSoFar(): number {
    return this.nullSpawner.spawned;
  }
  get nullSpawnDrawn(): number {
    return this.nullSpawner.drawn;
  }

  /** The sector's spawner's timing while sightings come and go (null otherwise): Save as and Undo keep it. */
  get spawnTiming(): SpawnDue | null {
    return this.sector.life ? { next: this.real.nextTick, last: this.real.lastTick } : null;
  }

  /** The same for Nullspace's spawner, while the world has a life for it (kept while a push of 0 pauses it). */
  get nullSpawnTiming(): SpawnDue | null {
    return this.sector.life && this.nullSettingsLife ? { next: this.nullSpawner.nextTick, last: this.nullSpawner.lastTick } : null;
  }

  /** The force lab's own spawn settings (null: the game's). */
  get labSpawnSettings(): SpawnSettings | null {
    return this.labSpawn;
  }

  /** The share of its life left below which a sighting is fading: the lab's, or the game's (one line for the warning and the view). */
  get fadingBelow(): number {
    return this.labSpawn ? this.labSpawn.fading : FADING_BELOW;
  }

  /**
   * What feeds a sighting's clock (the refill, rules v43): the lab's own setting (none in settings
   * saved before it); in a lab world without its own, the game's; otherwise the sector's. Null:
   * nothing does.
   */
  get feedRule(): FeedSettings | null {
    if (this.labSpawn) return this.labSpawn.feed ?? null;
    return this.sector.lab ? FEED : (this.sector.life?.feed ?? null);
  }

  /** Sightings and ships as the orbit test sees them (ships count only in the disturbance). */
  centreBodies(): CentreBody[] {
    const sightings = this.anomalies.filter((a) => !a.faded).map((a) => ({ id: a.def.id, kind: 'anomaly', pos: a.pos, vel: a.vel, mass: a.mass, radius: a.def.radius, ...(a.def.layer ? { layer: a.def.layer } : {}) }));
    return [...sightings, ...this.units.filter((u) => !u.dockedIn).map((u) => ({ id: u.id, kind: u.kind as string, pos: u.pos, vel: u.vel, mass: this.massOf(u), radius: UNIT_STATS[u.kind].radius }))];
  }

  /** A ship as the sector places it: at rest unless given a velocity, no orders, full charge. */
  makeUnit(u: SectorDef['units'][number]): Unit {
    return {
      id: u.id,
      kind: u.kind,
      name: u.name,
      pos: [...u.pos] as Vec3,
      vel: [...(u.vel ?? [0, 0, 0])] as Vec3,
      forward: [0, 0, 1] as Vec3,
      order: null,
      ...(KINDS[u.kind].charge ? { charge: 1 } : {}),
      // A store (build order steps 11a and 11b): its own if it brings one, else the home the sector's
      // start, a kind that carries one (a miner, a Tender) an empty one.
      ...(u.stores
        ? { stores: { ...u.stores } }
        : KINDS[u.kind].home && this.sector.economy
          ? { stores: { ...this.sector.economy.start } }
          : KINDS[u.kind].carry && this.sector.economy
            ? { stores: noStores() }
            : {}),
      // A structure set down in place by hand (build order step 11c, Part 1).
      ...(u.placed && KINDS[u.kind].category === 'structure' ? { placed: true } : {}),
      // Ballast in a home's hold (build order step 11c, Part 2).
      ...(u.ballast && u.ballast > 0 && KINDS[u.kind].home ? { ballast: u.ballast } : {}),
    };
  }

  runtime(def: AnomalyDef, life: number, vel: Vec3): AnomalyRuntime {
    const model = createModel(def);
    const mean = meanEnergy(def);
    const pace = def.paces?.at(-1)?.pace ?? 1;
    const size = def.size ?? def.radius;
    const restMass = this.restWeight(def, mean, size);
    const mass = heatedMass(restMass, size, mean, pace, this.laws.c);
    return {
      def,
      model,
      pos: [...def.pos] as Vec3,
      vel,
      meanEnergy: mean,
      pace,
      notedMass: mass,
      notedPace: pace,
      restMass,
      mass,
      life,
      lifeMax: life,
      rate: 1,
      faded: false,
      fadingWarned: false,
      designation: '',
      foundOrder: -1,
      embedding: randomOrthonormalColumns(SENSOR_DIM, model.n, forkRng(this.seed, 'embed/' + def.id)),
      frame: randomOrthonormalColumns(model.n, model.n, forkRng(this.seed, 'frame/' + def.id)),
      detected: false,
      signalled: false,
      evidence: {},
      inconsistentReported: false,
      views: 0,
      shadowHistory: [],
      born: this.tick,
    };
  }

  /**
   * A sighting's weight by the weight law (physics.ts anomalyMass), or minus that for a negative
   * weight (invented: the second premise; placed in the force lab since build order step 9, and the
   * game's rare arrivals since step 10a).
   */
  restWeight(def: AnomalyDef, mean: number, size: number): number {
    const weight = anomalyMass(mean, size, this.laws);
    return def.negative ? -weight : weight;
  }

  get time(): number {
    return round(this.tick * TICK_DT, 2);
  }

  unit(id: string): Unit | undefined {
    return this.units.find((u) => u.id === id);
  }

  anomaly(id: string): AnomalyRuntime | undefined {
    return this.anomalies.find((a) => a.def.id === id);
  }

  /** The galaxy whose frame this world uses: its own, or for the gap beyond a galaxy, that galaxy's (build order step 10c). */
  get frameId(): string {
    return this.sector.frameOf ?? this.sector.id;
  }

  // ------------------------------------------------------------------ commands

  /** An order, with a crossing ride's plan if it has one (the universe's, build order step 10c). */
  submit(cmd: Command, plan?: RidePlan): { ok: true; note?: string } | { ok: false; error: string } {
    // Queued (step 11's playtest): only orders that give a ship something to do, and not a crossing ride.
    if ('queue' in cmd && cmd.queue === true && !QUEUEABLE.has(cmd.type)) return { ok: false, error: `${cmd.type} can't be queued: it acts at once (queue the orders that give a ship something to do)` };
    if (plan && isQueued(cmd)) return { ok: false, error: `a crossing ride can't be queued: its route is worked out when it is given, so give it when the ${KIND_NAME.mothership} is ready` };
    // A yard's or a Research Station's job (step 12): given while it is busy, it waits its turn in its
    // queue, checked now only for what can't change, and paid and checked again when it starts.
    if (isJob(cmd)) {
      const u = this.unit(cmd.unitId);
      if (u && this.jobWaits(u, cmd)) {
        this.queuing = true;
        const error = this.validate(cmd);
        this.queuing = false;
        if (error) return { ok: false, error };
        if (this.jobsHeld(u, cmd) >= JOB_LIMIT) return { ok: false, error: `${u.name}'s queue is full: it holds ${JOB_LIMIT} jobs, the one at work included` };
        this.commandLog.push({ tick: this.tick, command: cmd });
        (u.jobs ??= []).push(cmd);
        return { ok: true, note: `Queued: ${this.jobWords(u, cmd, u.jobs.length - 1)}, ${ordinal(u.jobs.length)} in ${u.name}'s queue; paid when it starts, and checked again then.` };
      }
    }
    // It waits in the queue if any ship it names has something to do (or an order given this tick, still
    // to start), or orders queued, or is docked or launching.
    const waits = isQueued(cmd) && unitsOf(cmd).some((id) => {
      const u = this.unit(id);
      return !!u && (!!u.order || !!u.queue?.length || !!u.dockedIn || !!u.launch || this.pending.some((c) => QUEUEABLE.has(c.type) && unitsOf(c).includes(id)));
    });
    // A ship's queue holds QUEUE_LIMIT orders (step 12).
    if (waits) {
      for (const id of unitsOf(cmd)) {
        const u = this.unit(id);
        if (u && (u.queue?.length ?? 0) >= QUEUE_LIMIT) return { ok: false, error: `${u.name}'s queue is full: it holds ${QUEUE_LIMIT} orders` };
      }
    }
    if (plan) this.plans.set(cmd, plan);
    // Queued, it is checked now only for what can't change before it starts (QUEUED_LATER waits).
    this.queuing = waits;
    const error = this.validate(cmd);
    this.queuing = false;
    if (error) {
      this.plans.delete(cmd);
      return { ok: false, error };
    }
    if (waits) {
      this.commandLog.push({ tick: this.tick, command: cmd });
      const ships = unitsOf(cmd).map((id) => this.unit(id)!);
      for (const u of ships) (u.queue ??= []).push(cmd);
      return { ok: true, note: this.queueNote(cmd, ships) };
    }
    // Not queued, an order replaces what each ship does, and clears its queue; so does stop.
    if (QUEUEABLE.has(cmd.type) || cmd.type === 'stop') for (const id of unitsOf(cmd)) delete this.unit(id)?.queue;
    // What it may fall short of, worked out now from the player's view (step 11e): said at once, and in
    // the chronicle when it is carried out.
    const warning = this.warnOf(cmd);
    if (warning) this.warnings.set(cmd, warning);
    this.commandLog.push({ tick: this.tick, command: cmd });
    // The logbook is the player's own notebook: filing a sighting takes no game time.
    if (cmd.type === 'link' || cmd.type === 'unlink') this.apply(cmd);
    else this.pending.push(cmd);
    // A ship still launching flies clear first (step 11's playtest): said in the reply, not as a warning.
    const note = [this.launchNote(cmd), warning].filter((x): x is string => !!x).join(' ');
    return note ? { ok: true, note } : { ok: true };
  }

  /**
   * What a queued order says (step 11's playtest): where it is in each ship's queue, that it is checked
   * again when it starts, and when the order before it never ends by itself (a hold, a follow), that it
   * waits until that one is stopped.
   */
  private queueNote(cmd: Command, ships: Unit[]): string {
    const words = orderWords(cmd, (id) => this.nameOf(id));
    const where = ships.map((u) => `${u.name}'s ${ordinal(u.queue!.length)}`).join(', ');
    const said = [`Queued: ${words}, ${where} in the queue; checked again when it starts.`];
    for (const u of ships) {
      const o = u.order;
      if (o?.type === 'follow' || o?.type === 'stabilize') said.push(`${u.name} ${o.type === 'follow' ? 'follows' : 'holds'} until stopped, so the queue waits until then.`);
    }
    return said.join(' ');
  }

  /** A sighting's designation or a ship's name, by id. */
  private nameOf(id: string): string {
    return this.anomaly(id)?.designation ?? this.unit(id)?.name ?? id;
  }

  /**
   * Each ship with nothing to do and orders queued starts the next (step 11's playtest), after the
   * tick's own orders: checked in full now, its warning said as any order's is; impossible by now, it is
   * skipped with a line, and the next tried. A docked or launching ship's queue waits; an order for two
   * or more ships waits until each has it next and nothing to do (one of them gone, or no longer holding
   * it, it is skipped).
   */
  private startQueued(): void {
    const idle = (u: Unit | undefined) => !!u && !u.order && !u.dockedIn && !u.launch;
    for (const u of this.units) {
      while (u.queue?.length && idle(u)) {
        const cmd = u.queue[0];
        const ships = unitsOf(cmd).map((id) => this.unit(id));
        const lost = ships.some((s) => !s || !s.queue?.includes(cmd));
        if (!lost && ships.some((s) => s!.queue![0] !== cmd || !idle(s))) break;
        for (const s of ships) if (s?.queue) s.queue = s.queue.filter((c) => c !== cmd);
        const error = lost ? 'one of the ships it names no longer has it' : this.validate(cmd);
        const who = ships.filter((s): s is Unit => !!s);
        if (error) {
          this.emit('order_cancelled', `${names(who)}: skipped a queued order, ${orderWords(cmd, (id) => this.nameOf(id))}: ${error}.`, { unitIds: who.map((s) => s.id) });
          continue;
        }
        const warning = this.warnOf(cmd);
        if (warning) this.warnings.set(cmd, warning);
        this.apply(cmd);
        break;
      }
      if (u.queue && !u.queue.length) delete u.queue;
    }
  }

  validate(cmd: Command): string | null {
    switch (cmd.type) {
      case 'move':
        return this.validateMove(cmd);
      case 'stop':
        return this.validateStop(cmd);
      case 'follow':
        return this.validateFollow(cmd);
      case 'scan':
        return this.validateScan(cmd);
      case 'probe':
        return this.validateProbe(cmd);
      case 'weigh':
        return this.validateWeigh(cmd);
      case 'sense':
        return this.validateSense(cmd);
      case 'dock':
        return this.validateDock(cmd);
      case 'ride':
        return this.validateRide(cmd);
      case 'mine':
        return this.validateMine(cmd);
      case 'transfer':
        return this.validateTransfer(cmd);
      case 'build':
        return this.validateBuild(cmd);
      case 'ballast':
        return this.validateBallast(cmd);
      case 'cancelBuild':
        return this.validateCancelBuild(cmd);
      case 'research':
        return this.validateResearch(cmd);
      case 'cancelResearch':
        return this.validateCancelResearch(cmd);
      case 'convert':
        return this.validateConvert(cmd);
      case 'stopRide':
        return this.validateStopRide(cmd);
      case 'undock':
        return this.validateUndock(cmd);
      case 'soundRim':
        return this.validateSoundRim(cmd);
      case 'projectionScan':
        return this.validateProjectionScan(cmd);
      case 'stabilize':
        return this.validateStabilize(cmd);
      case 'tow':
        return this.validateTow(cmd);
      case 'beam':
        return this.validateBeam(cmd);
      case 'setAnchor':
        return this.validateSetAnchor(cmd);
      case 'link':
        return this.validateLink(cmd);
      case 'unlink':
        return this.validateUnlink(cmd);
      default:
        return 'unknown command';
    }
  }

  apply(cmd: Command): void {
    this.applyOrder(cmd);
    // The warning it went ahead with (step 11e), after the order's own line, in the words its reply gave.
    const warning = this.warnings.get(cmd);
    if (warning === undefined) return;
    this.warnings.delete(cmd);
    const refs: GameEvent['refs'] = {};
    if ('unitId' in cmd) refs.unitIds = [cmd.unitId];
    else if ('unitIds' in cmd) refs.unitIds = [...cmd.unitIds];
    if ('anomalyId' in cmd) refs.anomalyId = cmd.anomalyId;
    this.emit('warning', warning, refs);
  }

  /**
   * What an accepted order may fall short of (refuse the impossible, warn the uncertain: build order
   * step 11e), worked out from the player's own view, for its reply's note and a chronicle line; null
   * when nothing is uncertain. Where the view can't tell (a sighting not weighed), it says so.
   */
  warnOf(cmd: Command): string | null {
    switch (cmd.type) {
      case 'ride':
        return this.warnRide(cmd);
      case 'mine':
        return this.warnMine(cmd);
      case 'transfer':
        return this.warnTransfer(cmd);
      case 'build':
        return this.warnBuild(cmd);
      case 'ballast':
        return this.warnBallast(cmd);
      case 'convert':
        return this.warnConvert(cmd);
      case 'research':
        return this.warnResearch(cmd);
      case 'tow':
        return this.warnTow(cmd);
      case 'move':
        return this.warnMove(cmd);
      default:
        return null;
    }
  }

  private applyOrder(cmd: Command): void {
    this.log.push({ tick: this.tick, type: 'command', data: cmd });
    switch (cmd.type) {
      case 'move':
        return this.applyMove(cmd);
      case 'follow':
        return this.applyFollow(cmd);
      case 'stop':
        return this.applyStop(cmd);
      case 'scan':
      case 'probe':
        return this.applyScanProbe(cmd);
      case 'projectionScan':
        return this.applyProjectionScan(cmd);
      case 'stabilize':
        return this.applyStabilize(cmd);
      case 'tow':
        return this.applyTow(cmd);
      case 'weigh':
        return this.applyWeigh(cmd);
      case 'sense':
        return this.applySense(cmd);
      case 'dock':
        return this.applyDock(cmd);
      case 'ride':
        return this.applyRide(cmd);
      case 'stopRide':
        return this.applyStopRide(cmd);
      case 'build':
        return this.applyBuild(cmd);
      case 'ballast':
        return this.applyBallast(cmd);
      case 'cancelBuild':
        return this.applyCancelBuild(cmd);
      case 'research':
        return this.applyResearch(cmd);
      case 'cancelResearch':
        return this.applyCancelResearch(cmd);
      case 'convert':
        return this.applyConvert(cmd);
      case 'mine':
        return this.applyMine(cmd);
      case 'transfer':
        return this.applyTransfer(cmd);
      case 'undock':
        return this.applyUndock(cmd);
      case 'soundRim':
        return this.applySoundRim(cmd);
      case 'beam':
        return this.applyBeam(cmd);
      case 'setAnchor':
        return this.applySetAnchor(cmd);
      case 'link':
        return this.applyLink(cmd);
      case 'unlink':
        return this.applyUnlink(cmd);
    }
  }

  // ------------------------------------------------------------------ the tick

  step(): void {
    // A lone galaxy gives its own scenario's orders; in a universe of more than one the universe does (it plans crossings).
    if (!this.crossing) for (const s of this.sector.script ?? []) if (s.tick === this.tick) this.submit(s.command);
    for (const c of this.pending) this.apply(c);
    this.pending = [];
    this.plans.clear();
    // Ships with nothing left to do start their next queued order (step 11's playtest).
    this.startQueued();
    // Each free yard or Research Station starts its next job (step 12).
    this.startJobs();
    // Each runs its own motion at its own pace (faster once tides have heated it).
    for (const a of this.anomalies) if (!a.faded) a.model.advance(TICK_DT * a.pace);
    this.ageSightings();
    this.moveSightings();
    // Every ship feels the pull of everything else, where things stood at the start of this phase.
    const bodies = [...this.sightingBodies(), ...this.unitBodies()];
    // What each carries beyond its hull slows its engines: docked ships, ballast, and energy, which weighs (step 11f).
    // A store researched bigger brings engines to match: full, it keeps the push it had (step 11h).
    for (const u of this.units) {
      u.carried = this.massOf(u) - UNIT_STATS[u.kind].mass;
      const tm = thrustMass(u.kind, this.laws.c, this.carryOf(u));
      if (tm > UNIT_STATS[u.kind].mass) u.thrustMass = tm;
      else delete u.thrustMass;
    }
    this.beamPower();
    for (const u of this.units) this.updateUnit(u, bodies);
    this.drawPower();
    this.economyTick();
    this.drainSightings();
    this.noteLight();
    this.noteEdge();
    this.detect();
    this.sampleShadows();
    this.tick++;
  }

  // ------------------------------------------------------------------ what a ship weighs

  /**
   * What a ship weighs: its own, and a Mothership's with every ship docked in it (build order step
   * 10b), and the energy in its store and its charge, which weighs E/c² as any energy does (steps 11a
   * and 11f).
   */
  massOf(u: Unit): number {
    let m = UNIT_STATS[u.kind].mass;
    if (KINDS[u.kind].home) for (const d of this.units) if (d.dockedIn === u.id) m += this.massOf(d);
    if (u.stores) m += storeWeight(u.stores, this.laws.c);
    const charge = this.chargeOf(u);
    if (charge && u.charge && Number.isFinite(this.laws.c) && this.laws.c > 0) m += (u.charge * charge.full) / (this.laws.c * this.laws.c);
    // Its ballast, and the heat a ship being built has taken so far, which weighs what it did in the store (build order step 11c, Part 2).
    if (u.ballast) m += u.ballast;
    if (u.yard?.job === 'ship') m += u.yard.done / (this.laws.c * this.laws.c);
    return m;
  }

  // ------------------------------------------------------------------ io

  emit(type: GameEventType, text: string, refs: GameEvent['refs']): void {
    this.player.eventCounter++;
    const event: GameEvent = { id: `ev-${this.player.eventCounter}`, tick: this.tick, type, text, refs, galaxy: this.sector.id };
    this.events.push(event);
    this.player.outbox.push({ kind: 'event', event });
  }

  drainOutbox(): ServerMessage[] {
    const out = this.player.outbox;
    this.player.outbox = [];
    return out;
  }

  toSave(): SaveFile {
    return {
      format: 'geometrica-save',
      rulesVersion: RULES_VERSION,
      sectorId: this.sector.id,
      seed: this.seed,
      tick: this.tick,
      commandLog: this.commandLog.map((c) => ({ tick: c.tick, command: c.command })),
    };
  }

  /** Fingerprint of the honest record — identical runs produce identical hashes. */
  logHash(): string {
    return hashString(JSON.stringify(this.log)).toString(16).padStart(8, '0');
  }
}

// World's parts (step 12, Part 1): each file's methods go on the prototype, as the class's own would
// (not enumerable, so a snapshot, which walks a world's own fields, never sees them).
for (const part of [tow, ride, dock, energy, yard, research, mining, survey, gravimeter, moves, sightings, evidence, logbook, lab, instruments, checks, jobs]) {
  for (const [name, fn] of Object.entries(part)) Object.defineProperty(World.prototype, name, { value: fn, writable: true, configurable: true });
}
