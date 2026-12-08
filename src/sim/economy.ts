import type { Discovery, EnergyForm, Stores, UnitKind } from '../shared/protocol';
import { ENERGY_FORMS } from '../shared/protocol';

// Energy, the currency (build order step 11a; design/GAME_01_ENERGY_PLAN.md). It comes in three forms:
// spin (from shapes and clouds), rhythm (from tori and the loop) and heat (from chaos, and the
// Mothership's reactor). A Mothership keeps it in its store and draws the fleet's charges from it.
// Converting between forms loses some, as real machines do: orderly motion swaps cheaply, anything
// becomes heat easily, and heat becomes the others worst, as in any heat engine. Stored energy weighs
// E/c², as any energy does. Research points (step 11's point 21) come from confirmed sightings.
// Every number here is a first guess, to be tuned in the lab.

/**
 * A Mothership's store holds at most `capacity` of each form, and a new game starts with `start`.
 * Its reactor makes `reactor` heat a second. A full charge holds `charge[kind].full` of its form: the
 * Anchor's and the Tender's rhythm, the Mothership's ride spin. Converting keeps `keep[from][to]` of
 * what goes in; the rest is radiated away as waste heat. Its converter takes in at most
 * `convertRate[from]` a second: no conversion is instant (the operator, 2026-12-07), and a mountain of
 * heat turns into spin or rhythm only so fast. A miner carries at most `carry.miner` in all, a Tender
 * `carry.tender`; energy moves between ships at `transferRate` a second.
 *
 * Re-tuned for step 11b (Part 0, measured 2026-12-07): a light sighting's motion holds only about
 * 1,000 (a shape) to 2,000 (a torus), a chaotic flow's millions, so spin and rhythm, which pay for
 * charges, are counted in hundreds and thousands, and heat, which pays for building (weight × c²),
 * in millions.
 */
export const ENERGY: {
  capacity: Stores;
  start: Stores;
  reactor: number;
  charge: Partial<Record<UnitKind, { form: EnergyForm; full: number }>>;
  keep: Record<EnergyForm, Record<EnergyForm, number>>;
  convertRate: Record<EnergyForm, number>;
  carry: { miner: number; tender: number };
  transferRate: number;
} = {
  capacity: { spin: 20_000, rhythm: 20_000, heat: 3_000_000 },
  start: { spin: 4_000, rhythm: 4_000, heat: 500_000 },
  reactor: 50,
  charge: { anchor: { form: 'rhythm', full: 600 }, tender: { form: 'rhythm', full: 300 }, mothership: { form: 'spin', full: 3_000 } },
  convertRate: { spin: 20, rhythm: 20, heat: 500 },
  carry: { miner: 200_000, tender: 300_000 },
  transferRate: 5_000,
  keep: {
    spin: { spin: 1, rhythm: 0.9, heat: 1 },
    rhythm: { spin: 0.9, rhythm: 1, heat: 1 },
    heat: { spin: 0.4, rhythm: 0.4, heat: 1 },
  },
};

/** Research points for a confirmation: the first of its kind `first`, each later one `repeat`, and `perDimension` for each dimension past three. */
export const RESEARCH = { first: 100, repeat: 20, perDimension: 10 } as const;

export const isEnergyForm = (x: unknown): x is EnergyForm => typeof x === 'string' && (ENERGY_FORMS as readonly string[]).includes(x);

/** Nothing in any form. */
export const noStores = (): Stores => ({ spin: 0, rhythm: 0, heat: 0 });

/** All the energy in a store. */
export const storeTotal = (s: Stores): number => s.spin + s.rhythm + s.heat;

/** What a store weighs: its energy over c² (light speed `c`); with no light speed, nothing. */
export const storeWeight = (s: Stores, c: number): number => (Number.isFinite(c) && c > 0 ? storeTotal(s) / (c * c) : 0);

/** What converting `amount` of `from` into `to` gives a store: what is taken, what arrives (capped at the store's limit), and what is lost. */
export function convertResult(s: Stores, from: EnergyForm, to: EnergyForm, amount: number): { taken: number; added: number; lost: number; capped: boolean } {
  const kept = amount * ENERGY.keep[from][to];
  const room = Math.max(0, ENERGY.capacity[to] - s[to]);
  const added = Math.min(kept, room);
  return { taken: amount, added, lost: amount - added, capped: added < kept };
}

/** An amount of energy as the player reads it: whole units, with thousands marked (no locale: the sim reads the same everywhere). */
export const fmtEnergy = (x: number): string => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** What a finished conversion says, in the chronicle. */
export function convertWords(name: string, from: EnergyForm, to: EnergyForm, r: ReturnType<typeof convertResult>): string {
  const lost = r.lost > 0 ? `; ${fmtEnergy(r.lost)} radiated away as waste heat${r.capped ? `, the ${to} store being full` : ''}` : '';
  return `${name}: ${fmtEnergy(r.taken)} ${from} converted to ${fmtEnergy(r.added)} ${to}${lost}.`;
}

/** A span of seconds as the player reads it: "45 s", "3 min 20 s", "1 h 5 min". */
export function fmtDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`;
  const m = Math.round(s / 60);
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
}

/** What a conversion says as it starts, in the chronicle and in the order's note: how long it takes, and what it keeps. */
export function convertStartWords(name: string, from: EnergyForm, to: EnergyForm, amount: number): string {
  const seconds = amount / ENERGY.convertRate[from];
  return `${name}: converting ${fmtEnergy(amount)} ${from} to ${to}, keeping ${Math.round(ENERGY.keep[from][to] * 100)}%: ${seconds < 1 ? 'in under a second' : `about ${fmtDuration(seconds)}`}.`;
}

/** The research points a confirmed discovery earns, and why (its own facts only: first of its kind, its dimensions). */
export function researchFor(d: Pick<Discovery, 'firstOfKind' | 'name' | 'reveal'>): { points: number; why: string } {
  const dims = d.reveal?.dimension ?? 3;
  const points = (d.firstOfKind ? RESEARCH.first : RESEARCH.repeat) + RESEARCH.perDimension * Math.max(0, Math.round(dims) - 3);
  return { points, why: `${d.firstOfKind ? 'the first' : 'another'} ${d.name} confirmed (${dims} dimensions)` };
}
