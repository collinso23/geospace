import { describe, expect, it } from 'vitest';
import { FIXTURE_02 } from '../src/content/sector01';
import type { Command, ServerMessage } from '../src/shared/protocol';
import { buildSnapshot } from '../src/sim/visibility';
import { World } from '../src/sim/world';

function setup(): { world: World; order(c: Command): void; step(): ServerMessage[]; run(ticks: number): void } {
  const world = new World(FIXTURE_02);
  const step = () => {
    world.step();
    return world.drainOutbox();
  };
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) step();
  };
  const order = (c: Command) => {
    const r = world.submit(c);
    if (!r.ok) throw new Error(`${c.type}: ${r.error}`);
  };
  run(5); // fixture anomalies resolve at once
  return { world, order, step, run };
}

describe('what the HUD is told about measurements in progress', () => {
  it("a deep scan's progress reaches 1 only when it completes, not on the quick scan's clock", () => {
    const { world, order, step } = setup();
    order({ type: 'scan', unitId: 'wf-1', anomalyId: 'an-t', depth: 'deep' });
    let measuring = 0;
    let last = 0;
    let done = false;
    for (let t = 0; t < 4000 && !done; t++) {
      done = step().some((m) => m.kind === 'observation');
      if (done) break;
      const o = buildSnapshot(world, 1).units.find((u) => u.id === 'wf-1')!.order;
      if (o?.phase !== 'measuring') continue;
      measuring++;
      last = o.progress;
      expect(o.progress).toBeLessThan(1);
    }
    expect(done).toBe(true);
    expect(measuring).toBeGreaterThanOrEqual(249); // 25 s at 10 Hz
    expect(last).toBeGreaterThan(0.99);
  });
});
