import * as THREE from 'three';
import { LAWS_01 } from '../../content/sector01';
import type { Command, UnitKind, UnitView } from '../../shared/protocol';
import { UNIT_STATS } from '../../sim/units';
import type { Controls } from '../input/controls';

// What every kind's own file on the client side is made of (build order step 11c, Part 1;
// design/GAME_01_FRAMEWORK_PLAN.md): its Ships page, its line in the agent help, its hull and map icon,
// what a right-click on a sighting orders it to do, and its own controls on its fleet card. The sim's
// side of a kind is its entry in src/sim/kinds.ts.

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

/** What a kind's card controls work with: the HUD's, for this ship. */
export interface CardContext {
  controls: Controls;
  issue(cmd: Command): void;
  toast(message: string, kind?: 'error' | 'info'): void;
  /** This ship, as the latest snapshot has it. */
  latest(): UnitView | undefined;
  /** Every ship in the latest snapshot. */
  units(): UnitView[];
  /** Where its charge refills from, in words (with an economy); without one, `otherwise`. */
  refillWords(otherwise: string): string;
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
  /** Its own controls on its fleet card, made once. */
  card?(c: HTMLElement, u: UnitView, ctx: CardContext): void;
  /** Its card's controls lit each frame, from the latest view of it. */
  light?(c: HTMLElement, u: UnitView, controls: Controls): void;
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

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;
