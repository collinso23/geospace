// Following: a ship keeps a place beside another as it flies, and a Tender beaming narrow keeps
// with the ship it powers. Ships are light, as spacecraft are; only the Anchor is built heavy, and
// it is not so dense that Anchors lock together.

import { describe, expect, it } from 'vitest';
import type { UnitKind, Vec3 } from '../src/shared/protocol';
import { dist3, sub3 } from '../src/sim/math/vec';
import { TENDER, UNIT_STATS } from '../src/sim/units';
import { buildSnapshot } from '../src/sim/visibility';
import { World, type SectorDef } from '../src/sim/world';

const sector = (units: { id: string; kind: UnitKind; pos: Vec3 }[]): SectorDef => ({
  id: 'follow', name: 'Follow', seed: 'follow', radius: 1400, anomalies: [], landmarks: [],
  units: units.map((u) => ({ ...u, name: u.id })),
});

const run = (w: World, seconds: number) => {
  for (let i = 0; i < seconds * 10; i++) w.step();
};

const trio = () =>
  new World(
    sector([
      { id: 'wf-1', kind: 'witness_frame', pos: [0, 0, 0] },
      { id: 'fp-1', kind: 'flow_probe', pos: [40, 0, 0] },
      { id: 'ps-1', kind: 'parallax_scout', pos: [-40, 0, 0] },
    ]),
  );

describe('following', () => {
  it('keeps a place beside the ship it follows, clear of its hull, as that ship flies', () => {
    const w = trio();
    expect(w.submit({ type: 'follow', unitIds: ['fp-1', 'ps-1'], targetId: 'wf-1' }).ok).toBe(true);
    run(w, 20);
    const lead = w.unit('wf-1')!;
    for (const id of ['fp-1', 'ps-1']) {
      const u = w.unit(id)!;
      expect(dist3(u.pos, lead.pos)).toBeGreaterThanOrEqual(UNIT_STATS[lead.kind].radius + UNIT_STATS[u.kind].radius);
    }
    const offsets = ['fp-1', 'ps-1'].map((id) => sub3(w.unit(id)!.pos, lead.pos));
    w.submit({ type: 'move', unitIds: ['wf-1'], target: [300, 0, 200] });
    run(w, 60);
    expect(dist3(lead.pos, [300, 0, 200])).toBeLessThan(1);
    ['fp-1', 'ps-1'].forEach((id, i) => expect(dist3(sub3(w.unit(id)!.pos, lead.pos), offsets[i])).toBeLessThan(1));
    const view = buildSnapshot(w, 1).units.find((u) => u.id === 'fp-1')!;
    expect(view.order).toMatchObject({ type: 'follow', phase: 'following', targetId: 'wf-1' });
  });

  it("a ship can't follow itself or its own follower; a chain is fine", () => {
    const w = trio();
    expect(w.submit({ type: 'follow', unitIds: ['fp-1'], targetId: 'fp-1' }).ok).toBe(false);
    expect(w.submit({ type: 'follow', unitIds: ['fp-1'], targetId: 'wf-1' }).ok).toBe(true);
    w.step();
    expect(w.submit({ type: 'follow', unitIds: ['ps-1'], targetId: 'fp-1' }).ok).toBe(true);
    w.step();
    expect(w.submit({ type: 'follow', unitIds: ['wf-1'], targetId: 'ps-1' }).ok).toBe(false);
  });

  it('a Tender beaming narrow keeps with the ship it powers; wide or off, it stops following', () => {
    const w = new World(
      sector([
        { id: 'tnd-1', kind: 'tender', pos: [0, 0, 0] },
        { id: 'wf-1', kind: 'witness_frame', pos: [60, 0, 0] },
      ]),
    );
    w.submit({ type: 'beam', unitId: 'tnd-1', mode: 'narrow', targetId: 'wf-1' });
    w.step();
    const t = w.unit('tnd-1')!;
    expect(t.order).toMatchObject({ type: 'follow', targetId: 'wf-1', byBeam: true });
    w.submit({ type: 'move', unitIds: ['wf-1'], target: [600, 0, 300] });
    let farthest = 0;
    for (let i = 0; i < 900; i++) {
      w.step();
      farthest = Math.max(farthest, dist3(t.pos, w.unit('wf-1')!.pos));
    }
    expect(farthest).toBeLessThan(TENDER.narrowRange);
    expect(t.beamTo).toEqual(['wf-1']);
    w.submit({ type: 'beam', unitId: 'tnd-1', mode: 'wide' });
    w.step();
    expect(t.order).toBeNull();
  });
});

describe('ship masses', () => {
  it("an Anchor's pull at its hull stays under its engines, even with two Anchors touching it", () => {
    const a = UNIT_STATS.anchor;
    expect((2 * a.mass) / a.radius ** 2).toBeLessThan(a.accel);
  });

  it('one of three Anchors stacked on one spot can still leave the other two', () => {
    const w = new World(
      sector([
        { id: 'a1', kind: 'anchor', pos: [0, 0, 0] },
        { id: 'a2', kind: 'anchor', pos: [0, 0, 0] },
        { id: 'a3', kind: 'anchor', pos: [0, 0, 0] },
      ]),
    );
    w.submit({ type: 'move', unitIds: ['a1'], target: [150, 0, 0] });
    run(w, 60);
    expect(dist3(w.unit('a1')!.pos, [150, 0, 0])).toBeLessThan(1);
  });
});
