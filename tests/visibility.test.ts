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

  it('the live watch clock matches what a capture records, and restarts when the view moves', () => {
    const { world, order, step, run } = setup();
    const view = { azimuth: 0.7, elevation: 0.3, roll: 0.4 };
    order({ type: 'positionPair', unitIds: ['ps-1', 'ps-2'], anomalyId: 'an-o', view });
    const pair = () => buildSnapshot(world, 1).anomalies.find((a) => a.id === 'an-o')!.pair;
    for (let t = 0; t < 2000 && pair()?.phase !== 'live'; t++) step();
    run(200);
    const shown = pair()!.watchedSeconds!;
    expect(shown).toBeGreaterThan(20);
    order({ type: 'capture', anomalyId: 'an-o' });
    const obs = step().find((m) => m.kind === 'observation');
    expect(obs?.kind === 'observation' && obs.observation.instrument === 'projection' && obs.observation.watchedSeconds).toBe(shown);

    order({ type: 'positionPair', unitIds: ['ps-1', 'ps-2'], anomalyId: 'an-o', view: { ...view, azimuth: 1.4 } });
    for (let t = 0; t < 2000 && pair()?.phase !== 'calibrating'; t++) step();
    expect(pair()!.watchedSeconds!).toBeLessThan(1);
  });
});
