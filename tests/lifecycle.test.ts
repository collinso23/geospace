import { describe, expect, it } from 'vitest';
import { SECTOR_01_RECIPE } from '../src/content/recipes';
import { SECTOR_01, START_FLEET } from '../src/content/sector01';
import fs from 'node:fs';
import path from 'node:path';
import type { Scenario } from '../src/shared/lab';
import { applyEdit } from '../src/sim/labView';
import { gameSpawnSettings } from '../src/sim/labSpawn';
import { LIFE_WEIGHT_REF, RATE_FLOOR, clockRate, lifeByWeight, type SectorLife } from '../src/sim/lifecycle';
import { scenarioSector } from '../src/sim/scenario';
import { add3, dist3 } from '../src/sim/math/vec';
import { buildSnapshot } from '../src/sim/visibility';
import { World, type AnomalyRuntime, type SectorDef } from '../src/sim/world';

// The live sector's rules at test speed: half-minute lives, a new sighting every ten seconds.
const life: SectorLife = { recipe: SECTOR_01_RECIPE, lifetime: 30, startAlive: 3, minAlive: 3, maxAlive: 5, spawnEvery: 10, arrival: [2, 4], clearOfShips: 500, separation: 300 };
const sector = (seed = 'life-test'): SectorDef => ({ id: 'life-test', name: 'Life test', seed, radius: 1400, units: START_FLEET, anomalies: [], landmarks: [], life });
const alive = (w: World) => w.anomalies.filter((a) => !a.faded).length;
const run = (w: World, ticks: number) => {
  for (let i = 0; i < ticks; i++) w.step();
};
/** Put the Flow Probe beside a sighting so it is found, as if it had flown there. */
const find = (w: World, an: AnomalyRuntime) => {
  w.unit('fp-1')!.pos = add3(an.pos, [an.def.radius + 60, 0, 0]);
  w.step();
  expect(an.detected).toBe(true);
};

describe('sightings that come and go', () => {
  it('appear on a seeded schedule, staggered at first, never more than five at once, clear of the ships', () => {
    const w = new World(sector());
    expect(alive(w)).toBe(3);
    expect(w.anomalies.map((a) => Math.round((a.life / a.lifeMax) * 10) / 10)).toEqual([1, 0.8, 0.6]);
    let most = 0;
    for (let t = 0; t < 2400; t++) {
      w.step();
      most = Math.max(most, alive(w));
    }
    expect(most).toBeLessThanOrEqual(5);
    expect(w.anomalies.length).toBeGreaterThan(12); // they kept coming
    // Every object in the catalogue appears once before any repeats.
    const opening = w.anomalies.slice(0, SECTOR_01_RECIPE.length).map((a) => a.def.identity);
    expect(new Set(opening).size).toBe(SECTOR_01_RECIPE.length);
    // The ships never moved, so every sighting appeared clear of them.
    for (const a of w.anomalies) for (const u of START_FLEET) expect(dist3(a.def.pos, u.pos)).toBeGreaterThanOrEqual(life.clearOfShips - 1e-6);
  });

  it('is the same every time for one seed, and differs for another', () => {
    const a = new World(sector('one')), b = new World(sector('one')), c = new World(sector('two'));
    for (const w of [a, b, c]) run(w, 900);
    const trace = (w: World) => w.anomalies.map((x) => `${x.def.id}@${x.def.pos.join(',')}:${x.faded}`);
    expect(trace(a)).toEqual(trace(b));
    expect(trace(a)).not.toEqual(trace(c));
  }, 20_000); // about 2.5 s alone; more while the whole suite runs

  it('a clock slows with each watcher, with diminishing returns and a floor, and never stops', () => {
    expect(clockRate(0, false)).toBe(1);
    expect(clockRate(1, false)).toBeCloseTo(0.85);
    expect(clockRate(3, false)).toBeCloseTo(0.614, 3);
    expect(clockRate(3, true)).toBe(RATE_FLOOR);
    expect(clockRate(20, true)).toBe(RATE_FLOOR);
  });

  it('watching slows a sighting\'s clock, not its motion, and the station follows it', () => {
    const w = new World(sector());
    const [a, b] = w.anomalies;
    find(w, a);
    expect(w.submit({ type: 'probe', unitId: 'fp-1', anomalyId: a.def.id }).ok).toBe(true);
    w.step(); // the order takes over on the next tick
    for (let t = 0; t < 400 && (w.unit('fp-1')!.order as { phase?: string } | null)?.phase !== 'measuring'; t++) w.step();
    expect((w.unit('fp-1')!.order as { phase?: string } | null)?.phase).toBe('measuring');
    w.step(); // the clock counts the probe from the tick after it arrives
    const before = { a: a.life, b: b.life, pos: [...a.pos] };
    run(w, 50);
    expect(a.rate).toBeCloseTo(0.85);
    expect(before.a - a.life).toBeCloseTo(50 * 0.1 * 0.85, 5);
    expect(before.b - b.life).toBeCloseTo(50 * 0.1, 5);
    const moved = dist3(before.pos as [number, number, number], a.pos);
    // No gravity in this sector: it coasts on at its arrival speed (2–4 units/s), watched or not.
    expect(moved).toBeGreaterThan(50 * 0.1 * 2 - 1e-6);
    expect(moved).toBeLessThan(50 * 0.1 * 4 + 1e-6);
    // The probe kept its station beside the moving sighting.
    expect(Math.abs(dist3(w.unit('fp-1')!.pos, a.pos) - (a.def.radius + 15))).toBeLessThan(1);
    run(w, 200);
    expect(w.observations.some((o) => o.anomalyId === a.def.id && o.instrument === 'dynamics_probe')).toBe(true);
  });

  it('a found sighting warns, then fades: work stops, new orders are refused, the logbook keeps it', () => {
    const w = new World(sector());
    const a = w.anomalies[0];
    find(w, a);
    expect(w.submit({ type: 'probe', unitId: 'fp-1', anomalyId: a.def.id }).ok).toBe(true);
    w.step();
    a.life = 0.19 * a.lifeMax;
    w.step();
    expect(w.events.some((e) => e.type === 'anomaly_fading' && e.refs.anomalyId === a.def.id)).toBe(true);
    expect(buildSnapshot(w, 1).anomalies.find((x) => x.id === a.def.id)!.fading).toBe(true);
    a.life = 0.01;
    w.step();
    expect(a.faded).toBe(true);
    expect(w.unit('fp-1')!.order).toBeNull();
    const faded = w.events.find((e) => e.type === 'anomaly_faded')!;
    expect(faded.text).toMatch(new RegExp(`${a.designation} has faded; Flow Probe released`));
    const err = w.submit({ type: 'probe', unitId: 'fp-1', anomalyId: a.def.id });
    expect(err.ok).toBe(false);
    const view = buildSnapshot(w, 1);
    const seen = view.anomalies.find((x) => x.id === a.def.id)!;
    expect(seen.state).toBe('faded');
    expect(seen.clock).toBeUndefined();
    expect(view.logbook.entries.some((e) => e.anomalyIds.includes(a.def.id))).toBe(true);
    expect(w.fieldNotes.map((n) => n.id)).toContain('fade-1');
  });

  it('a sighting nobody found fades without a trace', () => {
    const w = new World(sector());
    const a = w.anomalies[1];
    expect(a.detected).toBe(false);
    a.life = 0.01;
    w.step();
    expect(a.faded).toBe(true);
    expect(w.events.some((e) => e.type === 'anomaly_faded' || e.type === 'anomaly_fading')).toBe(false);
    expect(JSON.stringify(buildSnapshot(w, 1))).not.toContain(a.def.id);
    expect(w.fieldNotes).toEqual([]);
  });

  it('nothing in what players see says which object a sighting is', () => {
    const w = new World(sector());
    find(w, w.anomalies[0]);
    run(w, 600);
    const all = JSON.stringify([w.drainOutbox(), buildSnapshot(w, 1)]);
    for (const word of ['identity', 'object-', 'generator', 'lifeMax', '"life"', 'drift', '"mass"', '"size"', 'energy']) expect(all).not.toContain(word);
  });
});

describe('heavier lasts longer (build order step 10a, Part 3)', () => {
  it('a life is the lifetime drawn × (|weight| ÷ 100) to the weight’s share; no weight or no share leaves it as drawn', () => {
    expect(LIFE_WEIGHT_REF).toBe(100);
    expect(lifeByWeight(480, 100, 0.1)).toBe(480);
    expect(lifeByWeight(480, 10000, 0.1)).toBeCloseTo(480 * 100 ** 0.1, 1);
    expect(lifeByWeight(480, 10000, 0.1) / 480).toBeCloseTo(1.585, 3);
    expect(lifeByWeight(480, -10000, 0.1)).toBe(lifeByWeight(480, 10000, 0.1));
    expect(lifeByWeight(480, 10000, 0)).toBe(480);
    expect(lifeByWeight(480, 10000)).toBe(480);
    expect(lifeByWeight(480, 0, 0.1)).toBe(480);
    expect(lifeByWeight(Infinity, 10000, 0.1)).toBe(Infinity);
    expect(Number.isInteger(lifeByWeight(480, 37, 0.1) * 10)).toBe(true);
  });

  it('in the game, every sighting’s life is its draw (10 minutes ±15%, step 11f) stretched by its weight: the heavy flows last 1.3 to 1.7 times as long', () => {
    expect(SECTOR_01.life!.lifeWeight).toBe(0.1);
    const LIFE = SECTOR_01.life!.lifetime;
    expect(LIFE).toBe(600);
    const w = new World(SECTOR_01);
    run(w, 36000);
    const born = w.anomalies.filter((a) => a.spawned && a.def.layer !== 'null');
    expect(born.length).toBeGreaterThan(20);
    const light: number[] = [], heavy: number[] = [];
    for (const a of born) {
      const drawn = a.lifeMax / (Math.abs(a.restMass) / LIFE_WEIGHT_REF) ** 0.1;
      expect(drawn, a.def.id).toBeGreaterThanOrEqual(LIFE * 0.85 - 0.2);
      expect(drawn, a.def.id).toBeLessThanOrEqual(LIFE * 1.15 + 0.2);
      (Math.abs(a.restMass) > 1000 ? heavy : light).push(a.lifeMax / LIFE);
    }
    expect(heavy.length).toBeGreaterThan(3);
    const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
    expect(mean(heavy)).toBeGreaterThan(1.3);
    expect(mean(heavy) / mean(light)).toBeGreaterThan(1.4);
  });

  it('one line for fading: the view says fading exactly when the warning comes, with the lab’s line as with the game’s', () => {
    const w = new World(scenarioSector(JSON.parse(fs.readFileSync(path.resolve(__dirname, '../lab/scenarios/empty.json'), 'utf8')) as Scenario));
    w.step();
    const s = gameSpawnSettings();
    s.fading = 0.5;
    expect(applyEdit(w, { kind: 'spawnSettings', settings: s })).toBeNull();
    expect(applyEdit(w, { kind: 'spawning', on: true })).toBeNull();
    expect(w.fadingBelow).toBe(0.5);
    for (let t = 0; t < 6000 && !w.events.some((e) => e.type === 'anomaly_fading'); t++) w.step();
    const warned = w.events.find((e) => e.type === 'anomaly_fading')!;
    expect(warned).toBeDefined();
    const view = buildSnapshot(w, 1).anomalies.find((a) => a.id === warned.refs.anomalyId)!;
    expect(view.fading).toBe(true);
    // (The share it shows is rounded: 0.4998 shows as 0.5, fading all the same.)
    expect(view.clock!.left).toBeLessThanOrEqual(0.5);
  });
});
