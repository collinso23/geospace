import * as THREE from 'three';
import { LAWS_01 } from '../../content/rules01';
import type { AnomalyView, Command, Snapshot, UnitKind, UnitView } from '../../shared/protocol';
import { UNIT_STATS } from '../../sim/units';
import type { Controls } from '../input/controls';
import type { Action, MouseAction } from '../input/keymap';

// What every kind's own file on the client side is made of (build order step 11c, Part 1;
// design/GAME_01_FRAMEWORK_PLAN.md): its Ships page, its line in the agent help, its hull and map icon,
// what a right-click on a sighting orders it to do, its buttons on the command card (step 12, Part 3)
// and its fleet card's bar. The sim's side of a kind is its entry in src/sim/kinds.ts.

/**
 * The logbook's Ships page: what each kind of ship is for, how to use it, and what to mind.
 * Plain words; the numbers come from the ships' own stats, so they never drift from the game.
 * Agents read the same page (window.geometrica.ships()).
 */
export interface ShipPage {
  kind: UnitKind;
  title: string;
  role: string;
  purpose: string;
  facts: string[];
  how: string[];
  mind: string[];
}

/** What a kind's fleet-card bar's tooltip works from: the HUD's, for this ship. */
export interface BarContext {
  /** This ship, as the latest snapshot has it. */
  latest(): UnitView | undefined;
  /** Where its charge refills from, in words (with an economy); without one, `otherwise`. */
  refillWords(otherwise: string): string;
}

/** What the command card's buttons work with (step 12, Part 3): the selected ships of the kind it shows. */
export interface CommandContext {
  controls: Controls;
  /** The selected ships of the kind the card shows, as the latest snapshot has them; the first leads. */
  units: UnitView[];
  /** Every selected ship, of any kind. */
  selected: UnitView[];
  /** Every ship in the latest snapshot. */
  all: UnitView[];
  /** The world's economy, if it has one. */
  economy?: Snapshot['economy'];
  /** Light speed in this world. */
  c: number;
  /** The selected sighting, if any. */
  anomaly?: AnomalyView;
  /** Send an order. With `sayNote`, an accepted order's note is said too (a refusal always is). */
  issue(cmd: Command, sayNote?: boolean): void;
  toast(message: string, kind?: 'error' | 'info'): void;
  /** Ask for an amount in the hint above the card; `send` gets it. */
  askAmount(ask: AmountAsk): void;
  /** Open the upgrades window (step 12, Part 5). */
  openUpgrades(): void;
}

/** An amount a command needs (Convert, Ballast, Load): presets of a quarter, half and all of `most`, or a number typed. */
export interface AmountAsk {
  /** What it is for: "Convert heat → rhythm". */
  title: string;
  /** The most it can take now. */
  most: number;
  /** A line under it for this amount (what a conversion keeps, say). */
  note?(n: number): string;
  send(n: number): void;
}

/** A button on the command card (step 12, Part 3): each kind lists its own, in order, in `commands`. */
export interface CardCommand {
  /** Unique on its card. */
  id: string;
  label: string | ((x: CommandContext) => string);
  /** The keymap action whose key it shows (read from keymap.ts); clicked, it does what that key does, unless `run` says otherwise. */
  action?: Action;
  /** Where no key does it, the mouse gesture that does, shown in place of a key. */
  mouse?: MouseAction;
  /** Its tooltip (binding tokens such as {key:tow} are filled when it shows). */
  tip: string | ((x: CommandContext) => string);
  /** What a click does. */
  run?(x: CommandContext): void;
  /** Lit: a setting that is on (the Anchor's Time hold, the Tender's beam). */
  lit?(x: CommandContext): boolean;
  /** Shown only while this holds; its place on the card stays its own. */
  shown?(x: CommandContext): boolean;
  /** A submenu: clicked, the card shows these instead, with Back. */
  menu?(x: CommandContext): CardCommand[];
}

/** The selected sighting, or a toast asking for one: `what` says what it is for. */
export function sighting(x: CommandContext, what: string): AnomalyView | undefined {
  if (!x.anomaly) x.toast(`Select a sighting first: ${what}.`, 'error');
  return x.anomaly;
}

/** One order for each selected ship of the kind, at the selected sighting. */
export function atSighting(x: CommandContext, what: string, make: (unitId: string, anomalyId: string) => Command): void {
  const a = sighting(x, what);
  if (a) for (const u of x.units) x.issue(make(u.id, a.id));
}

/** A map icon's canvas: its centre, and a filled, stroked polygon round it. */
export interface IconKit {
  c: number;
  poly(n: number, r: number, rot: number): void;
}

export interface KindClient {
  /** Its Ships page (its role is its definition's, in src/sim/kinds.ts). */
  page: Omit<ShipPage, 'kind' | 'role'>;
  /** Its line in the agent help's ship table, after its cruise and engines. */
  brief: string;
  /** Its hull, built from primitives, nose along +z; `engine`, where its glow sits. */
  hull(): { mesh: THREE.Group; engine: THREE.Vector3 };
  /** Its map icon, white on a 64-pixel canvas. */
  icon(g: CanvasRenderingContext2D, k: IconKit): void;
  /** Its map icon's size (the default 0.026). */
  iconScale?: number;
  /** What a right-click on a sighting orders it to do, with it selected. */
  deploy?: 'scan' | 'probe' | 'stabilize' | 'weigh' | 'mine';
  /** Its buttons on the command card, after every ship's own (step 12, Part 3; ui/commandCard.ts lays them out). */
  commands?: CardCommand[];
  /** Its fleet card's bar's tooltip: its charge, or what it carries. */
  barTip?(x: BarContext): string;
}

// Original low-poly hulls built from primitives. Noses point along +z.
export const HULL = new THREE.MeshStandardMaterial({ color: 0x8d97aa, metalness: 0.35, roughness: 0.6, flatShading: true });
export const DARK = new THREE.MeshStandardMaterial({ color: 0x485066, metalness: 0.4, roughness: 0.72, flatShading: true });
export const ACCENT = new THREE.MeshStandardMaterial({ color: 0xd8b25a, emissive: 0x4a3608, metalness: 0.6, roughness: 0.35, flatShading: true });
export const LENS = new THREE.MeshStandardMaterial({ color: 0xa6e8ff, emissive: 0x3aa6d8, emissiveIntensity: 1.3, flatShading: true });

export function cone(r: number, h: number, seg: number, mat: THREE.Material, z: number, forward = true): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat);
  m.rotation.x = forward ? Math.PI / 2 : -Math.PI / 2;
  m.position.z = z;
  return m;
}

/** The facts every Ships page starts and ends with, from the kind's own stats. */
export function facts(kind: UnitKind, extra: string[] = []): string[] {
  const s = UNIT_STATS[kind];
  return [
    `Engines ${s.accel} units/s²: it can hold against pulls up to that`,
    `Cruises at up to ${s.maxSpeed} units/s under its own power toward where it is going, on top of that place's own speed when it moves (a ship it follows, say); gravity can carry it faster, never to light speed, ${LAWS_01.c} · mass ${s.mass}`,
    `Resolves a contact within ${s.detectRange} of its surface`,
    ...extra,
    'Far out, the galaxy’s rim holds it in, like everything else: no engine climbs it. Sent there, it gets no nearer, stops and says so',
  ];
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;
