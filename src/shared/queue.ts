// Order queues (step 11's playtest, Part 6): which orders may be queued, the ships an order names, and
// an order in a few words, for a queue's note, its lines and the ship's card.

import type { Command } from './protocol';

/** The orders that give a ship something to do: each takes `queue` (the rest act at once, and don't). */
export const QUEUEABLE: ReadonlySet<Command['type']> = new Set<Command['type']>(['move', 'follow', 'scan', 'projectionScan', 'probe', 'stabilize', 'tow', 'weigh', 'sense', 'soundRim', 'dock', 'ride', 'mine', 'transfer']);

/**
 * How many orders a ship's queue holds (step 12): past it, a queued order is refused. Each is saved with
 * the world and sent with every view, so a script can't pile up thousands.
 */
export const QUEUE_LIMIT = 16;

/** A yard's or a Research Station's job (step 12): given while it is busy, it waits its turn in its queue. */
export type JobCommand = Extract<Command, { type: 'build' | 'ballast' | 'research' }>;

/** Whether an order is a yard's or a Research Station's job. */
export const isJob = (cmd: Command): cmd is JobCommand => cmd.type === 'build' || cmd.type === 'ballast' || cmd.type === 'research';

/** How many jobs a yard or a Research Station holds, the one at work included (step 12). */
export const JOB_LIMIT = 5;

/** Whether an order is to be queued (`queue: true`, on an order that may be). */
export const isQueued = (cmd: Command): boolean => QUEUEABLE.has(cmd.type) && 'queue' in cmd && cmd.queue === true;

/** The ships an order names. */
export function unitsOf(cmd: Command): string[] {
  if ('unitIds' in cmd && Array.isArray(cmd.unitIds)) return [...cmd.unitIds];
  return 'unitId' in cmd && typeof cmd.unitId === 'string' ? [cmd.unitId] : [];
}

/** An order in a few words, naming what it works on (`name`: a sighting's designation or a ship's name, by id). */
export function orderWords(cmd: Command, name: (id: string) => string): string {
  switch (cmd.type) {
    case 'move':
      return 'move';
    case 'follow':
      return `follow ${name(cmd.targetId)}`;
    case 'scan':
      return `scan ${name(cmd.anomalyId)}`;
    case 'projectionScan':
      return `survey ${name(cmd.anomalyId)}`;
    case 'probe':
      return `probe ${name(cmd.anomalyId)}`;
    case 'stabilize':
      return `hold ${name(cmd.anomalyId)}`;
    case 'tow':
      return `tow ${name(cmd.anomalyId ?? cmd.structureId ?? '')}`;
    case 'weigh':
      return `weigh ${name(cmd.anomalyId)}`;
    case 'sense':
      return 'sense the pull';
    case 'soundRim':
      return 'sound the rim';
    case 'dock':
      return `dock in ${name(cmd.mothershipId)}`;
    case 'ride':
      return `ride ${name(cmd.anomalyId)}`;
    case 'mine':
      return `mine ${name(cmd.anomalyId)}`;
    case 'transfer':
      return `transfer with ${name(cmd.targetId)}`;
    default:
      return cmd.type;
  }
}

/** A queued order as the view shows it, in a few words (the ship's card; protocol QueuedView). */
export function queuedWords(q: { type: Command['type']; anomalyId?: string; targetId?: string }, name: (id: string) => string): string {
  const on = name(q.anomalyId ?? q.targetId ?? '');
  switch (q.type) {
    case 'move':
      return 'move';
    case 'follow':
      return `follow ${on}`;
    case 'scan':
      return `scan ${on}`;
    case 'projectionScan':
      return `survey ${on}`;
    case 'probe':
      return `probe ${on}`;
    case 'stabilize':
      return `hold ${on}`;
    case 'tow':
      return `tow ${on}`;
    case 'weigh':
      return `weigh ${on}`;
    case 'sense':
      return 'sense the pull';
    case 'soundRim':
      return 'sound the rim';
    case 'dock':
      return `dock in ${on}`;
    case 'ride':
      return `ride ${on}`;
    case 'mine':
      return `mine ${on}`;
    case 'transfer':
      return `transfer with ${on}`;
    default:
      return q.type;
  }
}
