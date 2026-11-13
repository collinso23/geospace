import type { FormationId, Vec3 } from '../shared/protocol';
import { add3, cross3, dist3, len3, norm3, round, scale3, sub3 } from './math/vec';

export type { FormationId };

/**
 * Formations: where each ship of a move ends up. A move order may name one (absent: the
 * default); the sim places the ships with it, and the HUD's move preview calls this very
 * function, so the preview shows where the ships will be. A formation is given the moving
 * ships, the target, the direction of travel and where every other ship will come to rest,
 * and returns one slot per moving ship, in the order given. Today there is one, even spacing;
 * a dedicated formations step adds more (lines, wedges, keeping a group's shape).
 */

export interface FormationShip {
  id: string;
  pos: Vec3;
  /** Hull radius. */
  radius: number;
}

export interface FormationInput {
  ships: readonly FormationShip[];
  target: Vec3;
  /** Where every ship not in the move will come to rest: slots keep clear of them. */
  others: readonly { pos: Vec3; radius: number }[];
  /** The map's edge, from the origin: no slot lies past it (absent: none). */
  edge?: number;
}

export interface Formation {
  id: FormationId;
  label: string;
  /** One slot per ship, in the order given. `heading`: the group's direction of travel, level. */
  slots(input: FormationInput, heading: Vec3): Vec3[];
}

/** Space left between two hulls at rest. */
export const FORMATION_CLEARANCE = 3;
/** Lattice shells searched before giving up on free points (never reached in practice). */
const MAX_SHELLS = 40;

/**
 * Even spacing: the ships close round the target as tightly as their hulls allow without
 * touching, on a face-centred cubic lattice (the densest packing of equal spheres), one cell
 * per largest hull. The lattice faces the direction of travel. Points nearest the target come
 * first, and any that would overlap another ship's resting place, or lie past the edge, are skipped. Each point,
 * nearest first, takes the nearest ship still without one, so a lone ship lands exactly on the
 * target unless another ship rests there.
 */
function evenSlots(input: FormationInput, heading: Vec3): Vec3[] {
  const { ships, target, others, edge = Infinity } = input;
  if (ships.length === 0) return [];
  const r = Math.max(...ships.map((s) => s.radius));
  // Lattice points (i, j, l)·k with i + j + l even sit exactly `spacing` apart.
  const spacing = 2 * r + FORMATION_CLEARANCE;
  const k = spacing / Math.SQRT2;
  const up: Vec3 = [0, 1, 0];
  const fwd = heading;
  const side = cross3(up, fwd);
  const free = (p: Vec3) => len3(p) <= edge - r && others.every((o) => dist3(p, o.pos) >= o.radius + r + FORMATION_CLEARANCE);
  // Grow the search until enough free points lie within it: everything outside shell n is
  // further away than anything inside, so the nearest ones are then all found.
  let points: { p: Vec3; d2: number; key: number[] }[] = [];
  for (let n = 1; n <= MAX_SHELLS; n++) {
    points = [];
    for (let i = -n; i <= n; i++)
      for (let j = -n; j <= n; j++)
        for (let l = -n; l <= n; l++) {
          const d2 = i * i + j * j + l * l;
          if ((i + j + l) % 2 !== 0 || d2 > n * n) continue;
          const p = add3(target, add3(scale3(side, i * k), add3(scale3(up, j * k), scale3(fwd, l * k))));
          // Ties: level first, then nearest the side the group arrives from.
          if (free(p)) points.push({ p, d2, key: [Math.abs(j), l, i, j] });
        }
    if (points.length >= ships.length) break;
  }
  points.sort((a, b) => a.d2 - b.d2 || a.key[0] - b.key[0] || a.key[1] - b.key[1] || a.key[2] - b.key[2] || a.key[3] - b.key[3]);
  const slots: Vec3[] = new Array(ships.length);
  const left = ships.map((s, i) => i);
  for (const { p } of points) {
    if (left.length === 0) break;
    let best = 0;
    for (let q = 1; q < left.length; q++) if (dist3(ships[left[q]].pos, p) < dist3(ships[left[best]].pos, p)) best = q;
    slots[left[best]] = p.map((x) => round(x, 2)) as Vec3;
    left.splice(best, 1);
  }
  // Nowhere free at all (not reachable with real fleets): the rest go to the target.
  for (const i of left) slots[i] = [...target];
  return slots;
}

export const FORMATIONS: Record<FormationId, Formation> = {
  even: { id: 'even', label: 'Even spacing', slots: evenSlots },
};

export const DEFAULT_FORMATION: FormationId = 'even';

export function isFormation(x: unknown): x is FormationId {
  return typeof x === 'string' && Object.prototype.hasOwnProperty.call(FORMATIONS, x);
}

/** Where each ship of a move ends up, in the order given: the sim's placement and the preview's. */
export function formationSlots(id: FormationId, input: FormationInput): Vec3[] {
  const n = input.ships.length;
  const centre = scale3(input.ships.reduce<Vec3>((s, x) => add3(s, x.pos), [0, 0, 0]), 1 / Math.max(1, n));
  const to = sub3(input.target, centre);
  const heading = norm3([to[0], 0, to[2]], [0, 0, 1]);
  return FORMATIONS[id].slots(input, heading);
}
