import { describe, expect, it } from 'vitest';
import { sectorById } from '../src/content/sector01';
import type { Vec3 } from '../src/shared/protocol';
import { FORMATION_CLEARANCE, formationSlots } from '../src/sim/formation';
import { UNIT_STATS } from '../src/sim/units';
import { buildSnapshot } from '../src/sim/visibility';
import { World } from '../src/sim/world';

const d = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const ship = (id: string, pos: Vec3, radius = 4) => ({ id, pos, radius });

describe('even spacing', () => {
  it('a lone ship lands on the target, or beside a ship already resting there', () => {
    const target: Vec3 = [100, 20, 50];
    expect(formationSlots('even', { ships: [ship('a', [0, 0, 0])], target, others: [] })).toEqual([target]);
    const [slot] = formationSlots('even', { ships: [ship('a', [0, 0, 0])], target, others: [{ pos: target, radius: 7 }] });
    expect(d(slot, target)).toBeGreaterThanOrEqual(7 + 4 + FORMATION_CLEARANCE - 0.02);
    expect(d(slot, target)).toBeLessThan(2 * (7 + 4 + FORMATION_CLEARANCE)); // as close as it can, not far off
  });

  it('packs a group round the target as tightly as the hulls allow, no two touching', () => {
    const ships = Array.from({ length: 10 }, (_, i) => ship(`s${i}`, [-300 + i * 9, 40, 20], i === 0 ? 7 : 4));
    const target: Vec3 = [120, 60, -40];
    const slots = formationSlots('even', { ships, target, others: [] });
    const spacing = 2 * 7 + FORMATION_CLEARANCE;
    for (let i = 0; i < slots.length; i++) {
      expect(d(slots[i], target)).toBeLessThanOrEqual(spacing + 0.02); // the target and the 12 places round it
      for (let j = i + 1; j < slots.length; j++) expect(d(slots[i], slots[j])).toBeGreaterThanOrEqual(spacing - 0.02);
    }
    expect(formationSlots('even', { ships, target, others: [] })).toEqual(slots); // the same every time
  });

  it('keeps clear of where other ships will rest', () => {
    const others = [{ pos: [0, 0, 0] as Vec3, radius: 7 }, { pos: [14, 0, 0] as Vec3, radius: 4 }];
    const slots = formationSlots('even', { ships: [ship('a', [200, 0, 0]), ship('b', [210, 0, 0]), ship('c', [205, 0, 9])], target: [0, 0, 0], others });
    for (const s of slots) for (const o of others) expect(d(s, o.pos)).toBeGreaterThanOrEqual(o.radius + 4 + FORMATION_CLEARANCE - 0.02);
  });
});

describe('group moves in the sim', () => {
  const ids = ['wf-1', 'ps-1', 'ps-2', 'fp-1'];
  const target: Vec3 = [140, 30, -90];
  const settle = (w: World) => {
    for (let t = 0; t < 3000 && w.units.some((u) => u.order); t++) w.step();
    expect(w.units.every((u) => !u.order)).toBe(true);
  };
  const apart = (w: World) => {
    for (const a of w.units)
      for (const b of w.units)
        if (a.id < b.id) expect(d(a.pos, b.pos)).toBeGreaterThanOrEqual(UNIT_STATS[a.kind].radius + UNIT_STATS[b.kind].radius + FORMATION_CLEARANCE - 0.05);
  };

  it('place the ships where the preview says, and they come to rest without touching', () => {
    const w = new World(sectorById('fixture-01'));
    // The preview works from a snapshot, as the HUD does.
    const view = buildSnapshot(w, 1);
    const preview = formationSlots('even', {
      ships: ids.map((id) => {
        const u = view.units.find((x) => x.id === id)!;
        return { id, pos: u.pos, radius: UNIT_STATS[u.kind].radius };
      }),
      target,
      others: [],
    });
    expect(w.submit({ type: 'move', unitIds: ids, target }).ok).toBe(true);
    w.step();
    const after = buildSnapshot(w, 1);
    ids.forEach((id, i) => {
      const restAt = after.units.find((u) => u.id === id)!.order!.restAt!;
      for (let k = 0; k < 3; k++) expect(restAt[k]).toBeCloseTo(preview[i][k], 1);
    });
    settle(w);
    apart(w);
  });

  it('a second group sent to the same place keeps clear of the first', () => {
    const w = new World(sectorById('fixture-01'));
    expect(w.submit({ type: 'move', unitIds: ['wf-1', 'fp-1'], target }).ok).toBe(true);
    w.step();
    expect(w.submit({ type: 'move', unitIds: ['ps-1', 'ps-2'], target }).ok).toBe(true);
    w.step();
    settle(w);
    apart(w);
  });

  it('refuses an unknown formation, and a ship named twice', () => {
    const w = new World(sectorById('fixture-01'));
    expect(w.submit({ type: 'move', unitIds: ['wf-1'], target, formation: 'wedge' as never }).ok).toBe(false);
    expect(w.submit({ type: 'move', unitIds: ['wf-1', 'wf-1'], target }).ok).toBe(false);
  });
});
