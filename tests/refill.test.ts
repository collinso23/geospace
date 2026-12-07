// The refill (rules v43; design/done/GAME_01_REFILL_PLAN.md): a sighting fed by what it holds. Each
// companion in a true orbit (bound, its nearest point outside both bodies) halves how fast its clock
// drains; with three or more its clock runs back up, empty to full in 3 minutes, never past full.
// A fall through doesn't count, a negative weight neither feeds nor is fed, nothing counts across the
// layers, and ships never do. Unfound companions count (a slowed ring is a clue), and nothing sent
// names them.

import { describe, expect, it } from 'vitest';
import { SECTOR_01 } from '../src/content/sector01';
import { clockState, clockWords } from '../src/client/ui/clock';
import type { Scenario } from '../src/shared/lab';
import type { ServerMessage, Snapshot, Vec3 } from '../src/shared/protocol';
import { circularOrbit } from '../src/sim/labOrbit';
import { drawGroup, gameSpawnSettings, lifeOf, settingsProblem } from '../src/sim/labSpawn';
import { applyEdit } from '../src/sim/labView';
import { FEED, lifeByWeight, type SectorLife } from '../src/sim/lifecycle';
import { companionsOf, type CentreBody } from '../src/sim/orbits';
import { forkRng } from '../src/sim/rng';
import { scenarioFromWorld, scenarioSector } from '../src/sim/scenario';
import { buildSnapshot } from '../src/sim/visibility';
import { World, type SectorDef } from '../src/sim/world';

const run = (w: World, ticks: number, each?: () => void) => {
  for (let i = 0; i < ticks; i++) {
    w.step();
    each?.();
  }
};

// ---------------------------------------------------------------- counting, alone

const CORE: CentreBody = { id: 'core', kind: 'anomaly', pos: [0, 0, 0], vel: [0, 0, 0], mass: 13000, radius: 34 };
/** A light sighting on a round orbit about CORE, `r` out along `axis`, moving along `along`. */
function circling(id: string, r: number, axis: Vec3 = [1, 0, 0], along: Vec3 = [0, 0, 1], extra: Partial<CentreBody> = {}): CentreBody {
  const v = Math.sqrt((13000 + 50) / r);
  return { id, kind: 'anomaly', pos: [axis[0] * r, axis[1] * r, axis[2] * r], vel: [along[0] * v, along[1] * v, along[2] * v], mass: 50, radius: 20, ...extra };
}

describe('what a sighting holds in a true orbit', () => {
  it('counts a round orbit, and each of three, by id', () => {
    expect(companionsOf([CORE, circling('a', 150)], 1).get('core')).toEqual(['a']);
    expect(companionsOf([CORE, circling('a', 150), circling('b', 250, [0, 1, 0]), circling('c', 350, [0, 0, 1], [1, 0, 0])], 1).get('core')).toEqual(['a', 'b', 'c']);
  });

  it('not a fall through it, nor a fly-by fast enough to leave', () => {
    expect(companionsOf([CORE, { ...circling('a', 150), vel: [0, 0, 0] }], 1).get('core')).toBeUndefined();
    expect(companionsOf([CORE, { ...circling('a', 150), vel: [0, 0, 2 * Math.sqrt((2 * 13050) / 150)] }], 1).get('core')).toBeUndefined();
  });

  it('not a negative weight, either way; not across the layers, whatever passes between them', () => {
    expect(companionsOf([{ ...CORE, mass: -13000 }, circling('a', 150)], 1).size).toBe(0);
    expect(companionsOf([CORE, circling('a', 150, [1, 0, 0], [0, 0, 1], { mass: -50 })], 1).size).toBe(0);
    for (const cross of [-1, 1]) expect(companionsOf([{ ...CORE, layer: 'null' }, circling('a', 150)], { G: 1, cross }).size).toBe(0);
  });

  it('never a ship: neither a centre nor a companion', () => {
    const anchor: CentreBody = { ...circling('anc-1', 200, [0, 1, 0]), kind: 'anchor', mass: 250 };
    expect(companionsOf([CORE, circling('a', 150), anchor], 1).get('core')).toEqual(['a']);
    expect(companionsOf([{ ...anchor, pos: [5000, 0, 0], vel: [0, 0, 0] }, { ...circling('a', 30), pos: [5030, 0, 0] }], 1).size).toBe(0);
  });
});

// ---------------------------------------------------------------- in a world

const ring = { generator: 'ringFlow', params: { N: 5, F: 8.5 }, radius: 34 };
const LIGHT: { generator: string; params: Record<string, number>; radius: number }[] = [
  { generator: 'mirrorShape', params: { mirrors: 4, m1: 3, m2: 3, m3: 3, off: 1, omega1: 0.35, omega2: 0.21 }, radius: 20 },
  { generator: 'mirrorShape', params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 }, radius: 24 },
  { generator: 'phaseFlow', params: { paths: 2, w1: 0.21, w2: 0.34, faint: 0 }, radius: 22 },
];
const OUT: Vec3[] = [[150, 0, 0], [0, 0, 250], [-350 / Math.SQRT2, 0, -350 / Math.SQRT2]];

/**
 * A lab world (the game's feeding): a ring of 5 at rest with `k` light companions on round orbits,
 * the core's clock at `share` of its drawn life, the companions' clocks lasting or drawn by weight.
 */
function system(k: number, opts: { lasting?: boolean; share?: number; units?: Scenario['units']; finding?: 'game' } = {}): World {
  const anomalies: Scenario['anomalies'] = [{ id: 'core', ...ring, pos: [0, 0, 0] }];
  for (let i = 0; i < k; i++) anomalies.push({ id: `c${i}`, ...LIGHT[i], pos: OUT[i] });
  const w = new World(scenarioSector({ name: 'system', laws: { G: 1, massScale: 0.15, c: 100 }, edge: 20000, anomalies, units: opts.units ?? [], ...(opts.finding ? { finding: opts.finding } : {}) }));
  const core = w.anomaly('core')!;
  for (let i = 0; i < k; i++) {
    const c = w.anomaly(`c${i}`)!;
    const v = circularOrbit({ pos: c.pos, vel: c.vel, mass: c.mass, radius: c.def.radius }, { pos: core.pos, vel: core.vel, mass: core.mass, radius: core.def.radius }, 1, i % 2 ? 'upright' : 'flat');
    if (typeof v === 'string') throw new Error(v);
    c.vel = v;
    c.life = c.lifeMax = opts.lasting ? Infinity : lifeByWeight(480, c.mass, 0.1);
  }
  core.lifeMax = lifeByWeight(480, core.mass, 0.1);
  core.life = core.lifeMax * (opts.share ?? 1);
  return w;
}
const share = (w: World, id = 'core') => w.anomaly(id)!.life / w.anomaly(id)!.lifeMax;

describe('a sighting fed by what it holds', () => {
  it('the game’s rule: each companion halves the drain, and three run it back up', () => {
    expect(FEED).toEqual({ each: 0.5, refillAt: 3, refillSeconds: 180 });
    expect(SECTOR_01.life!.feed).toBe(FEED);
    const rates = [0, 1, 2, 3].map((k) => {
      const w = system(k, { lasting: true });
      w.step();
      expect(w.anomaly('core')!.companions).toBe(k);
      return w.anomaly('core')!.rate;
    });
    expect(rates).toEqual([1, 0.5, 0.25, 0]);
  });

  it('runs back up empty to full in 3 minutes of its own time, the same share for every weight, never past full', () => {
    const w = system(3, { lasting: true, share: 0.1 });
    run(w, 900);
    // Its own clock runs a little slow beside the companions and in its own motion's pull.
    expect(share(w)).toBeGreaterThan(0.58);
    expect(share(w)).toBeLessThanOrEqual(0.6);
    let most = 0;
    run(w, 1500, () => (most = Math.max(most, share(w))));
    expect(share(w)).toBe(1);
    expect(most).toBe(1);
  });

  it('one companion halves the drain over a minute', () => {
    const alone = system(0, { lasting: true }), fed = system(1, { lasting: true });
    run(alone, 600);
    run(fed, 600);
    const lost = (w: World) => w.anomaly('core')!.lifeMax - w.anomaly('core')!.life;
    expect(lost(fed) / lost(alone)).toBeCloseTo(0.5, 2);
  });

  it('the fading warning lifts as it runs back up, with an event for a found one that says no why', () => {
    const w = system(3, { lasting: true, share: 0.1 });
    run(w, 400);
    const des = w.anomaly('core')!.designation;
    const said = w.events.filter((e) => e.type === 'anomaly_fading' || e.type === 'anomaly_no_longer_fading');
    expect(said.map((e) => [e.type, e.text])).toEqual([
      ['anomaly_fading', `${des} is fading.`],
      ['anomaly_no_longer_fading', `${des} is no longer fading.`],
    ]);
    expect(w.anomaly('core')!.fadingWarned).toBe(false);
    // Nobody found it: neither is said.
    const unfound = system(3, { lasting: true, share: 0.1, finding: 'game' });
    run(unfound, 400);
    expect(unfound.anomaly('core')!.detected).toBe(false);
    expect(unfound.events.some((e) => e.type === 'anomaly_fading' || e.type === 'anomaly_no_longer_fading')).toBe(false);
  });

  it('a core kept with three companions stays full; with companions that fade, it fades later than alone', () => {
    const kept = system(3, { lasting: true });
    let least = 1;
    run(kept, 6000, () => (least = Math.min(least, share(kept))));
    expect(least).toBeGreaterThan(0.999);
    const fadesAt = (w: World) => {
      for (let t = 0; t < 30000; t++) {
        w.step();
        if (w.anomaly('core')!.faded) return t / 600;
      }
      return Infinity;
    };
    const alone = fadesAt(system(0)), broken = fadesAt(system(3));
    expect(broken).toBeGreaterThan(alone + 3);
    expect(broken).toBeLessThan(Infinity);
  });

  it('picked up again mid-run (Save as, Undo), it carries on exactly', () => {
    const a = system(3, { share: 0.4 });
    run(a, 155);
    const b = new World(scenarioSector(JSON.parse(JSON.stringify(scenarioFromWorld(a))) as Scenario));
    b.labFindAll();
    const state = (w: World) => w.anomalies.filter((x) => !x.faded).map((x) => ({ id: x.def.id, pos: x.pos, vel: x.vel, life: x.life, rate: x.rate }));
    run(a, 400);
    run(b, 400);
    expect(state(b)).toEqual(state(a));
  });
});

// ---------------------------------------------------------------- a system takes one place

/**
 * A game world (not the lab's) with a hand-placed ring of 5 holding `k` light companions on round
 * orbits, none fading, and a spawner of its own: Realspace's, or Nullspace's with the system there.
 * `feed` off: no refill rule, so nothing is found held and every sighting counts.
 */
function spawningSystem(k: number, opts: { feed?: boolean; layer?: 'null' } = {}): World {
  const layer = opts.layer ? { layer: opts.layer } : {};
  const anomalies: SectorDef['anomalies'] = [{ id: 'core', ...ring, pos: [0, 0, 0], life: 1e6, ...layer } as SectorDef['anomalies'][number]];
  for (let i = 0; i < k; i++) anomalies.push({ id: `c${i}`, ...LIGHT[i], pos: OUT[i], life: Infinity, ...layer } as SectorDef['anomalies'][number]);
  const spawner: SectorLife = { recipe: SECTOR_01.life!.recipe, lifetime: 5000, startAlive: 0, minAlive: 5, maxAlive: 5, spawnEvery: 10, arrival: [2, 4], clearOfShips: 500, separation: 300, ...(opts.feed === false ? {} : { feed: FEED }) };
  const quiet: SectorLife = { ...spawner, minAlive: 0, maxAlive: 1, spawnEvery: 1e6 };
  const w = new World({
    id: 'system-test', name: 'System test', seed: 'system-test', radius: 1400, units: [], anomalies, landmarks: [],
    laws: { G: 1, massScale: 0.15, c: 100 },
    life: opts.layer ? quiet : spawner,
    ...(opts.layer ? { nullLife: { ...spawner, minAlive: 3, maxAlive: 3 } } : {}),
  });
  const core = w.anomaly('core')!;
  for (let i = 0; i < k; i++) {
    const c = w.anomaly(`c${i}`)!;
    const v = circularOrbit({ pos: c.pos, vel: c.vel, mass: c.mass, radius: c.def.radius }, { pos: core.pos, vel: core.vel, mass: core.mass, radius: core.def.radius }, 1, i % 2 ? 'upright' : 'flat');
    if (typeof v === 'string') throw new Error(v);
    c.vel = v;
  }
  return w;
}
const living = (w: World, layer?: 'null') => w.anomalies.filter((a) => !a.faded && a.def.layer === layer);
/** Places taken: the living less every companion held in a true orbit (each has one centre). */
const places = (w: World, layer?: 'null') => living(w, layer).reduce((n, a) => n - (a.companions ?? 0), living(w, layer).length);

/**
 * Runs `ticks`, watching one layer: the most alive at once, the most places taken, and whether any
 * arrival came while the places were full (the count the spawner made is this tick's, before it).
 */
function watchPlaces(w: World, ticks: number, layer?: 'null') {
  let most = 0, mostPlaces = 0, whileFull = 0, arrivals = 0;
  const spawned = () => w.log.filter((e) => e.type === 'spawned').length;
  let before = spawned();
  run(w, ticks, () => {
    const now = spawned();
    if (now > before) {
      arrivals += now - before;
      if (places(w, layer) - (now - before) >= 5) whileFull++;
    }
    before = now;
    most = Math.max(most, living(w, layer).length);
    mostPlaces = Math.max(mostPlaces, places(w, layer));
  });
  return { most, mostPlaces, whileFull, arrivals };
}

describe('a system takes one place (step 11, rules v54)', () => {
  it('a core and what it holds count once: arrivals come while fewer than five places are taken, past five sightings', () => {
    const w = spawningSystem(3);
    w.step();
    expect(w.anomaly('core')!.companions).toBe(3);
    expect(places(w)).toBe(1);
    const seen = watchPlaces(w, 1500);
    // Four arrivals fill the five places beside the system; any it catches in orbit join it, and one
    // knocked loose takes a place again (more than five, with no arrival while they are).
    expect(seen.arrivals).toBeGreaterThanOrEqual(4);
    expect(seen.most).toBeGreaterThanOrEqual(8);
    expect(seen.whileFull).toBe(0);
  });

  it('with nothing found held, every sighting counts: five at most', () => {
    const seen = watchPlaces(spawningSystem(3, { feed: false }), 1500);
    expect(seen.most).toBe(5);
    expect(seen.arrivals).toBe(1);
  });

  it('Nullspace counts its own systems the same way', () => {
    const held = spawningSystem(2, { layer: 'null' });
    held.step();
    expect(held.anomaly('core')!.companions).toBe(2);
    const seen = watchPlaces(held, 1500, 'null');
    expect(seen.most).toBeGreaterThanOrEqual(5);
    expect(seen.whileFull).toBe(0);
    expect(watchPlaces(spawningSystem(2, { layer: 'null', feed: false }), 1500, 'null').most).toBe(3);
  });
});

// ---------------------------------------------------------------- what is shown

describe('what the view says of it', () => {
  it('fed, running back up, or held by the Anchor: each from the view’s own flags', () => {
    const clock = (w: World) => buildSnapshot(w, 1).anomalies.find((a) => a.id === 'core')!.clock!;
    const plain = system(0, { lasting: true }), fed = system(1, { lasting: true }), full = system(3, { lasting: true, share: 0.5 });
    for (const w of [plain, fed, full]) w.step();
    expect(clock(plain)).toEqual({ left: 1, rate: 1 });
    expect(clock(fed)).toMatchObject({ rate: 0.5, fed: true });
    expect(clock(full)).toMatchObject({ rate: 0, refilling: true });
    expect(clockState(clock(fed))).toBe('fed');
    expect(clockWords(clock(fed))).toContain('slowed: something circles it');
    expect(clockState(clock(full), true)).toBe('refilling');
    expect(clockWords(clock(full))).toContain('running back up');
    // The Anchor holding its clock says so outright: a low rate alone no longer means the Anchor.
    const held = system(0, { lasting: true, units: [{ id: 'anc-1', kind: 'anchor', pos: [0, 0, 110] }] });
    held.step();
    expect(held.submit({ type: 'stabilize', unitId: 'anc-1', anomalyId: 'core', time: true, place: false }).ok).toBe(true);
    for (let t = 0; t < 1200 && !clock(held).held; t++) held.step();
    expect(clock(held)).toMatchObject({ held: true });
    expect(clockState(clock(held))).toBe('held');
  });

  it('names no unfound companion, and the view carries no count', () => {
    // A Witness Frame above the companion's flat orbit finds the core (396 from its surface); the
    // companion, 150 out in that plane, stays 435 or more from it: unfound.
    const w = system(1, { lasting: true, finding: 'game', units: [{ id: 'wf-1', kind: 'witness_frame', pos: [0, 430, 0] }] });
    const sent: (ServerMessage | Snapshot)[] = [];
    run(w, 600, () => {
      sent.push(...w.drainOutbox());
      if (w.tick % 50 === 0) sent.push(buildSnapshot(w, 1));
    });
    expect(w.anomaly('core')!.detected).toBe(true);
    expect(w.anomaly('c0')!.detected).toBe(false);
    const core = buildSnapshot(w, 1).anomalies.find((a) => a.id === 'core')!;
    expect(core.clock).toMatchObject({ fed: true });
    expect(Object.keys(core.clock!).sort()).toEqual(['fed', 'left', 'rate']);
    expect(JSON.stringify(sent)).not.toContain('c0');
  });
});

// ---------------------------------------------------------------- the field guide

describe('the field guide’s “Held in orbit”', () => {
  it('comes once a found sighting has been fed a minute by a found companion, naming found ones only', () => {
    // A light sighting far off fades first, for the page's first note ("Nothing waits").
    const w = system(2, { lasting: true });
    w.labAddSighting({ id: 'brief', ...LIGHT[0], pos: [3000, 0, 0], life: 2 } as never);
    run(w, 700);
    const note = w.fieldNotes.find((n) => n.id === 'life-2');
    expect(note).toBeDefined();
    const des = (id: string) => w.anomaly(id)!.designation;
    expect(note!.title).toBe('Held in orbit');
    expect(note!.text.startsWith(`${des('core')}'s clock slowed while ${des('c0')} and ${des('c1')} circled it.`)).toBe(true);
    // With its companion unfound, no note: nothing found to name.
    const unseen = system(1, { lasting: true, finding: 'game', units: [{ id: 'wf-1', kind: 'witness_frame', pos: [0, 430, 0] }] });
    unseen.labAddSighting({ id: 'brief', ...LIGHT[0], pos: [0, 470, 60], life: 2 } as never);
    run(unseen, 900);
    expect(unseen.anomaly('core')!.detected).toBe(true);
    expect(unseen.fieldNotes.some((n) => n.id === 'life-2')).toBe(false);
  });
});

// ---------------------------------------------------------------- the lab's settings

describe('the lab’s feeding settings', () => {
  it('carry the game’s, refuse what can’t run, and draw within their limits leaving them on or off', () => {
    expect(gameSpawnSettings().feed).toEqual(FEED);
    expect(lifeOf(gameSpawnSettings()).feed).toEqual(FEED);
    const s = gameSpawnSettings();
    expect(settingsProblem({ ...s, feed: { ...FEED, each: 0 } }, 100, 3500)).toMatch(/each companion’s × must be from 0.05 to 1/);
    expect(settingsProblem({ ...s, feed: { ...FEED, refillAt: 1.5 } }, 100, 3500)).toMatch(/companions to run back up must be a whole number/);
    expect(settingsProblem({ ...s, feed: { ...FEED, refillSeconds: 5 } }, 100, 3500)).toMatch(/empty to full must be from 10/);
    const drawn = drawGroup('life', s, forkRng('feed', '1'), 100, 3500);
    expect(drawn.feed).toBeDefined();
    expect(settingsProblem(drawn, 100, 3500)).toBeNull();
    const { feed: _feed, ...off } = s;
    expect(drawGroup('life', off, forkRng('feed', '1'), 100, 3500).feed).toBeUndefined();
  });

  it('settings saved before it feed nothing; the game’s values feed as the game does', () => {
    const w = system(2, { lasting: true });
    const { feed: _feed, ...before } = gameSpawnSettings();
    expect(applyEdit(w, { kind: 'spawnSettings', settings: before })).toBeNull();
    expect(w.feedRule).toBeNull();
    w.step();
    expect(w.anomaly('core')!.rate).toBe(1);
    expect(applyEdit(w, { kind: 'spawnSettings', settings: gameSpawnSettings() })).toBeNull();
    expect(w.feedRule).toEqual(FEED);
    w.step();
    expect(w.anomaly('core')!.rate).toBe(0.25);
  });
});
