import type { ClientMessage, ServerMessage, Vec3 } from '../shared/protocol';
import type { Transport } from './net';
import type { ClientStore } from './store';

/**
 * Watching (a dev tool, agreed 2026-12-03): a second tab in the same browser shows the world
 * another tab is playing, live and read-only, with a camera of its own or following the player's.
 * The playing tab passes on every message its world sends it, over a BroadcastChannel (this origin
 * only), and catches a watcher up from its own store when one joins. Nothing new leaves the world:
 * a watcher sees exactly what the player's client sees (pillar 5), and gives no orders.
 */
const CHANNEL = 'geometrica-watch';

/** How long a playing tab keeps passing messages on after it last heard from a watcher. */
const HEARD_MS = 6000;
/** How often a watcher says it is there (and asks to be caught up until it is). */
const HERE_MS = 2000;

/** The player's camera, and what they have selected, as a watcher follows it. */
export interface Pose {
  galaxy: string;
  target: Vec3;
  distance: number;
  yaw: number;
  pitch: number;
  selection: string[];
  anomaly: string | null;
}

type WatchMessage =
  | { kind: 'here'; watcher: string; caughtUp: boolean }
  /** A tab opening the game asks whether another tab plays it already (the step 10 playtest), and one that does says so. */
  | { kind: 'playing?'; from: string; tab: string }
  | { kind: 'playing'; from: string; to: string }
  | { kind: 'server'; from: string; m: ServerMessage }
  | { kind: 'catchUp'; from: string; to: string; welcome: ServerMessage; resync: ServerMessage }
  | { kind: 'pose'; from: string; pose: Pose }
  | { kind: 'bye'; from: string };

const someId = () => Math.random().toString(36).slice(2, 10);
/** This tab: its own channels hear each other, so it mustn't answer its own question. */
const TAB = someId();

/**
 * The playing side: while a watcher is about, every message its world sends is passed on, with the
 * camera and selection ten times a second; a watcher not yet caught up gets the welcome and the
 * state so far, built from this tab's store.
 */
export function broadcastPlay(store: ClientStore, transport: Transport, pose: () => Pose | null, game = false, tab = TAB): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  const channel = new BroadcastChannel(CHANNEL);
  const me = someId();
  let heard = -Infinity;
  const watched = () => performance.now() - heard < HEARD_MS;
  channel.onmessage = (e: MessageEvent<WatchMessage>) => {
    const w = e.data;
    // A game tab (not the lab) says it plays the game to another tab opening it.
    if (w.kind === 'playing?') return void (game && w.tab !== tab && channel.postMessage({ kind: 'playing', from: me, to: w.from } satisfies WatchMessage));
    if (w.kind !== 'here') return;
    heard = performance.now();
    if (w.caughtUp) return;
    const caught = catchUp(store);
    if (caught) channel.postMessage({ kind: 'catchUp', from: me, to: w.watcher, ...caught } satisfies WatchMessage);
  };
  let open = true;
  transport.onMessage((m) => {
    if (open && watched()) channel.postMessage({ kind: 'server', from: me, m } satisfies WatchMessage);
  });
  const timer = setInterval(() => {
    const p = watched() ? pose() : null;
    if (p) channel.postMessage({ kind: 'pose', from: me, pose: p } satisfies WatchMessage);
  }, 100);
  const bye = () => {
    if (!open) return;
    open = false;
    clearInterval(timer);
    channel.postMessage({ kind: 'bye', from: me } satisfies WatchMessage);
    channel.close();
  };
  globalThis.addEventListener?.('pagehide', bye);
  return bye;
}

/**
 * Whether another tab of this browser plays the game already (the step 10 playtest): two tabs would
 * each run a world of their own and overwrite each other's autosave. Asked once, answered within `ms`.
 */
export function anotherTabPlaying(ms = 300, tab = TAB): Promise<boolean> {
  if (typeof BroadcastChannel === 'undefined') return Promise.resolve(false);
  const channel = new BroadcastChannel(CHANNEL);
  const me = someId();
  return new Promise((resolve) => {
    const done = (yes: boolean) => {
      clearTimeout(timer);
      channel.close();
      resolve(yes);
    };
    const timer = setTimeout(() => done(false), ms);
    channel.onmessage = (e: MessageEvent<WatchMessage>) => {
      if (e.data.kind === 'playing' && e.data.to === me) done(true);
    };
    channel.postMessage({ kind: 'playing?', from: me, tab } satisfies WatchMessage);
  });
}

/** The welcome and the state so far, as this tab's store holds them (null before the world has spoken). */
export function catchUp(store: ClientStore): { welcome: ServerMessage; resync: ServerMessage } | null {
  const snapshot = store.latest;
  if (!store.welcomed || !snapshot) return null;
  return {
    welcome: store.welcomed,
    resync: {
      kind: 'resync',
      snapshot,
      observations: [...store.observations.values()],
      soundings: [...store.soundings.values()],
      rimSoundings: [...store.rimSoundings.values()],
      discoveries: [...store.discoveries.values()],
      events: store.events.slice(-200),
      fieldNotes: [...store.fieldNotes.values()],
    },
  };
}

/**
 * The watching side, as a transport: the world it hears is the playing tab's, passed on. It says
 * it is there every two seconds (asking to be caught up until it is), sticks with the first tab that
 * catches it up, and sends no orders.
 */
export class WatchTransport implements Transport {
  private readonly channel = new BroadcastChannel(CHANNEL);
  private readonly me = someId();
  private readonly listeners: ((m: ServerMessage) => void)[] = [];
  private source: string | null = null;
  private readonly timer: ReturnType<typeof setInterval>;
  /** The player's camera and selection, newest. */
  pose: Pose | null = null;
  /** Called when the watched tab closes, or a new one is found. */
  onSource: ((watching: boolean) => void) | null = null;

  constructor() {
    this.channel.onmessage = (e: MessageEvent<WatchMessage>) => {
      const w = e.data;
      if (w.kind === 'catchUp') {
        if (w.to !== this.me || (this.source && this.source !== w.from)) return;
        const fresh = !this.source;
        this.source = w.from;
        this.emit(w.welcome);
        this.emit(w.resync);
        if (fresh) this.onSource?.(true);
      } else if (!this.source || w.kind === 'here' || w.from !== this.source) return;
      else if (w.kind === 'server') this.emit(w.m);
      else if (w.kind === 'pose') this.pose = w.pose;
      else if (w.kind === 'bye') {
        this.source = null;
        this.pose = null;
        this.onSource?.(false);
        this.here();
      }
    };
    this.timer = setInterval(() => this.here(), HERE_MS);
  }

  /** Stops watching. */
  close(): void {
    clearInterval(this.timer);
    this.channel.close();
  }

  /** Whether a playing tab is being watched now. */
  get watching(): boolean {
    return this.source !== null;
  }

  private here(): void {
    this.channel.postMessage({ kind: 'here', watcher: this.me, caughtUp: this.source !== null } satisfies WatchMessage);
  }

  private emit(m: ServerMessage): void {
    for (const l of this.listeners) l(m);
  }

  /** Only \`hello\` means anything here: it asks to be caught up. A watcher gives no orders. */
  send(m: ClientMessage): void {
    if (m.kind === 'hello') this.here();
  }

  onMessage(cb: (m: ServerMessage) => void): void {
    this.listeners.push(cb);
  }
}
