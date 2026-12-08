import type { UnitKind } from '../shared/protocol';
import { buildCost } from './kinds';

/**
 * The yard (build order step 11c, Part 2; design/GAME_01_YARD_PLAN.md). A world rule (CLAUDE.md): the
 * Mothership turns stored heat into a built thing's weight exactly by E = mc², 10,000 heat a unit of
 * weight at light speed 100, and ballast back into heat the same way. Matter from light is real (the
 * Breit–Wheeler process, seen at Brookhaven in 2021), only not a ship at a time; no law is broken and
 * the books balance.
 *
 * It works at `rate` heat a second, and no build takes less than `least` seconds (the operator,
 * 2026-12-07): small ships 30 s, a Miner 80 s, an Anchor about 8 minutes; ballast grows half a unit of
 * weight a second. A player has at most `fleetLimit` ships and structures, in every galaxy, counting
 * one being built. A Mothership's hull and hold (docked ships, ballast, a build under way; not its
 * store) weigh at most `maximum` (Part 0, chosen by the operator: below where a heavy partner's ride is
 * refused, and where its pull at its docking reach beats a Miner's engines). Research raises both
 * (11c, Part 3): the player's record holds them.
 */
export const YARD = { rate: 5_000, least: 30, fleetLimit: 16, maximum: 3_000 } as const;

/** How long the yard takes to build one of a kind: its cost at the yard's pace, at least `least`. */
export function buildSeconds(kind: UnitKind, c: number): number {
  return Math.max(YARD.least, buildCost(kind, c) / YARD.rate);
}
