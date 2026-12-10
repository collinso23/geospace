import type { Command, Discovery, FieldNote, GameEvent, Observation, RimSounding, ServerMessage, Sounding, UnitKind } from '../shared/protocol';
import { Logbook } from './logbook';
import type { Unit } from './units';
import type { AnomalyRuntime } from './world';
import { YARD } from './yard';

/**
 * The player's own record (build order step 10c): what they have learned and done, which spans
 * every galaxy they play in. Each galaxy's `World` writes to one record: its readings, soundings,
 * discoveries (the first of a kind is the first in any galaxy), events, orders, logbook and field
 * guide, and the counters that name things (one Anomaly α, whichever galaxy it was found in). The
 * honest log and each galaxy's physics stay with the galaxy.
 */
export class PlayerRecord {
  readonly observations: Observation[] = [];
  /** The Gravimeter's soundings of the pull (build order step 9b), oldest first, each with its galaxy. */
  readonly soundings: Sounding[] = [];
  /** Its rim soundings (build order step 10b), oldest first, each with its galaxy. */
  readonly rimSoundings: RimSounding[] = [];
  readonly discoveries: Discovery[] = [];
  readonly events: GameEvent[] = [];
  /** Every order given, in the order given, with the tick: a save is this, replayed. */
  readonly commandLog: { tick: number; command: Command }[] = [];
  /** The player's own record: which sightings they believe are one thing. */
  readonly logbook = new Logbook();
  readonly links: { tick: number; anomalyId: string; entryId: string }[] = [];
  readonly fieldNotes: FieldNote[] = [];
  /** What is to be sent to the player next. */
  outbox: ServerMessage[] = [];
  obsCounter = 0;
  soundingCounter = 0;
  eventCounter = 0;
  /** How many sightings have been found, in any galaxy: the next one's designation. */
  foundCount = 0;
  /** Every kind confirmed so far: the next confirmation of one is not the first. */
  readonly firstKinds = new Set<string>();
  /**
   * The economy is on (build order step 11a): the fleet's charges are drawn from a Mothership's store,
   * and confirmations earn research points. On once any galaxy of the player's has one.
   */
  economy = false;
  /** Research points so far (build order step 11a). */
  research = 0;
  /** The most ships and structures the player may have, counting one being built (build order step 11c, Part 2; research raises it). */
  fleetLimit: number = YARD.fleetLimit;
  /** The most a Mothership's hull and hold may weigh: docked ships, ballast, a build under way, not its store (build order step 11c, Part 2; research raises it). */
  maximum: number = YARD.maximum;
  /** Each upgrade's level reached so far (build order step 11c, Part 3). */
  upgrades: Record<string, number> = {};
  /** What a kind's store holds at most, where research has raised it (build order step 11h); else its kind's. */
  carry: Partial<Record<UnitKind, number>> = {};
  /** A kind's full charge, where research has raised it (build order step 11h); else its kind's. */
  chargeFull: Partial<Record<UnitKind, number>> = {};
  /** Every ship and structure of the player's, in every galaxy (a universe sets it; a lone world counts its own). */
  fleet: (() => readonly Unit[]) | null = null;
  reportedContradictions = new Set<string>();
  /**
   * A sighting by its id in any galaxy (a universe sets it; a lone world has only its own): the
   * logbook's entries can hold sightings from more than one.
   */
  find: (id: string) => AnomalyRuntime | undefined = () => undefined;
}
