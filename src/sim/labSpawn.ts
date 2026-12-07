import { SECTOR_01 } from '../content/sector01';
import type { NegativeSpawn, NullspaceSpawn, SpawnEntry, SpawnSettings } from '../shared/lab';
import { ANCHOR_FACTOR, FADING_BELOW, FEED, RATE_FLOOR, WITNESS_FACTOR, type SectorLife } from './lifecycle';
import { baseNumbers, type RecipeEntry } from './recipe';
import { familyOf, numbersInUse, ruleProblem } from './ruleFamilies';
import type { Rng } from './rng';

// The force lab's spawn settings (dev only; build order step 8b): what the lab's spawner makes, how
// many, how often, where and for how long. The game never reads these: its sector keeps its own life
// (src/content/sector01.ts), and a lab world without settings of its own uses that.

/** One setting's reach: what is allowed, what "draw at random" draws from, and what it is called. */
export interface SpawnLimit {
  min: number;
  max: number;
  step: number;
  label: string;
  what: string;
  /** "Draw at random" draws from this (within min and max). */
  draw: readonly [number, number];
}

export const SPAWN_LIMITS = {
  startAlive: { min: 0, max: 20, step: 1, label: 'alive at the start', what: 'How many of the spawner’s own sightings appear at once when it is switched on, or the settings applied', draw: [0, 8] },
  minAlive: { min: 0, max: 20, step: 1, label: 'fewest alive', what: 'Fewer of its own alive than this, and the next comes soon (20 s after the last); a system held in orbit counts once', draw: [0, 8] },
  maxAlive: { min: 1, max: 20, step: 1, label: 'most alive', what: 'Never more of its own alive at once (hand-placed ones don’t count; a system held in orbit counts once)', draw: [1, 12] },
  spawnEvery: { min: 5, max: 1800, step: 1, label: 'gap', what: 'Seconds between new sightings, on average', draw: [10, 300] },
  gapSpread: { min: 0, max: 0.9, step: 0.05, label: 'spread', what: 'How much each gap varies either way (0.25: ±25%)', draw: [0, 0.5] },
  radius: { min: 100, max: 20000, step: 10, label: 'spawn zone', what: 'New sightings appear within this distance of the centre (never past the edge)', draw: [300, 3000] },
  clearOfShips: { min: 0, max: 5000, step: 10, label: 'clear of ships', what: 'A new sighting appears at least this far from every ship, so it is found by bearing', draw: [0, 1000] },
  separation: { min: 0, max: 5000, step: 10, label: 'apart', what: 'A new sighting appears at least this far from every other live sighting', draw: [0, 1000] },
  arrival: { min: 0, max: 1000, step: 0.1, label: 'arrival speed', what: 'The speed a new sighting coasts in at, units a second, in a random direction (below light speed); after that only gravity changes it', draw: [0, 10] },
  lifetime: { min: 10, max: 7200, step: 10, label: 'lifetime', what: 'Seconds of its own clock a sighting lasts unwatched', draw: [60, 1200] },
  lifeSpread: { min: 0, max: 0.9, step: 0.05, label: 'spread', what: 'How much each lifetime varies either way (0.15: ±15%)', draw: [0, 0.5] },
  lifeWeight: { min: 0, max: 1, step: 0.01, label: 'weight’s share', what: 'How much its weight stretches a sighting’s life: the lifetime × (weight ÷ 100) to this power. 0: weight counts for nothing; the game’s 0.1 makes a heavy flow last 1.3 to 1.7 times a light shape', draw: [0, 0.4] },
  fading: { min: 0, max: 0.9, step: 0.05, label: 'fading warning', what: 'The last share of its life, when it is said to be fading', draw: [0.05, 0.5] },
  witness: { min: 0.05, max: 1, step: 0.05, label: 'each watching ship', what: 'Each ship working on a sighting multiplies its clock by this (1: watching doesn’t slow it)', draw: [0.5, 1] },
  anchor: { min: 0.05, max: 1, step: 0.05, label: 'the Anchor’s hold', what: 'The Anchor holding a sighting’s clock multiplies it by this as well', draw: [0.1, 1] },
  floor: { min: 0.01, max: 1, step: 0.01, label: 'slowest clock', what: 'However many watch, a clock never runs slower than this', draw: [0.05, 0.6] },
  sizeSpread: { min: 0, max: 0.5, step: 0.05, label: 'size variation', what: 'How much each object’s size, and each sighting’s apparent size, varies either way (0.1: ±10%)', draw: [0, 0.3] },
  weight: { min: 0, max: 10, step: 0.1, label: 'weight', what: 'How often it is drawn against the others, once each has appeared (0: only in the opening)', draw: [0.1, 3] },
  entryRadius: { min: 5, max: 200, step: 1, label: 'size', what: 'Its standard size (radius); what it weighs follows its size³', draw: [15, 60] },
  redraws: { min: 0, max: 200, step: 1, label: 'redraws', what: 'How many times its numbers may be drawn again, failing the check, before it falls back to its base', draw: [0, 50] },
  clearViews: { min: 1, max: 200, step: 1, label: 'views tried', what: 'How many random views the check tries for a clear one', draw: [8, 96] },
  clearShare: { min: 0, max: 1, step: 0.01, label: 'clear share', what: 'The share of random views that must be clear (otherwise one clear view is enough)', draw: [0, 0.6] },
  feedEach: { min: 0.05, max: 1, step: 0.05, label: 'each companion ×', what: 'Each companion it holds in a true orbit multiplies how fast its clock drains by this (the game’s 0.5)', draw: [0.2, 1] },
  feedRefillAt: { min: 1, max: 20, step: 1, label: 'runs back up with', what: 'With this many companions in a true orbit or more, its clock runs back up instead (the game’s 3)', draw: [1, 6] },
  feedRefillSeconds: { min: 10, max: 3600, step: 10, label: 'empty to full (s)', what: 'Running back up, seconds of its own clock from empty to full (the game’s 180)', draw: [30, 900] },
  negativeShare: { min: 0, max: 1, step: 0.01, label: 'share', what: 'The share of Realspace’s arrivals that weigh below zero (the game’s 0.25: about one every 10 minutes)', draw: [0, 0.5] },
  negativeMost: { min: 1, max: 20, step: 1, label: 'most alive', what: 'Never more of its own negative weights alive at once', draw: [1, 4] },
} as const satisfies Record<string, SpawnLimit>;
export type SpawnLimitKey = keyof typeof SPAWN_LIMITS;

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/**
 * The game's own values (Sector 01's life and recipe, the spawner's fixed spreads and clock factors,
 * and its Nullspace spawner: build order step 9b).
 */
export function gameSpawnSettings(): SpawnSettings {
  const life = SECTOR_01.life!;
  const nul = SECTOR_01.nullLife;
  return {
    startAlive: life.startAlive,
    minAlive: life.minAlive,
    maxAlive: life.maxAlive,
    spawnEvery: life.spawnEvery,
    gapSpread: 0.25,
    radius: SECTOR_01.radius,
    clearOfShips: life.clearOfShips,
    separation: life.separation,
    arrival: [life.arrival[0], life.arrival[1]],
    lifetime: life.lifetime,
    lifeSpread: 0.15,
    lifeWeight: life.lifeWeight ?? 0,
    fading: FADING_BELOW,
    witness: WITNESS_FACTOR,
    anchor: ANCHOR_FACTOR,
    floor: RATE_FLOOR,
    recipe: life.recipe.map((e) => ({ ...clone(e as RecipeEntry), on: true })),
    sizeSpread: 0.1,
    opening: true,
    check: true,
    ...(nul ? { nullspace: { on: true, minAlive: nul.minAlive, maxAlive: nul.maxAlive, spawnEvery: nul.spawnEvery, radius: nul.zone ?? SECTOR_01.radius } } : {}),
    ...(life.negative ? { negative: { ...life.negative } } : {}),
    ...(life.feed ? { feed: { ...life.feed } } : {}),
  };
}

/** A recipe entry as the spawner draws it: its on/off and "added" marks left off. */
export function entryOf(e: SpawnEntry): RecipeEntry {
  const { on: _on, added: _added, ...entry } = e;
  return entry;
}

/** The life the settings make: what the world's spawner runs on. */
export function lifeOf(s: SpawnSettings): SectorLife {
  return {
    recipe: s.recipe.filter((e) => e.on).map(entryOf),
    lifetime: s.lifetime,
    startAlive: s.startAlive,
    minAlive: s.minAlive,
    maxAlive: s.maxAlive,
    spawnEvery: s.spawnEvery,
    arrival: [s.arrival[0], s.arrival[1]],
    clearOfShips: s.clearOfShips,
    separation: s.separation,
    gapSpread: s.gapSpread,
    lifeSpread: s.lifeSpread,
    lifeWeight: s.lifeWeight ?? 0,
    sizeSpread: s.sizeSpread,
    zone: s.radius,
    ...(s.seed ? { seed: s.seed } : {}),
    opening: s.opening,
    check: s.check,
    ...(s.negative ? { negative: { ...s.negative } } : {}),
    ...(s.feed ? { feed: { ...s.feed } } : {}),
  };
}

/**
 * Nullspace's spawner when it is first shown (build order step 9): off, up to 2 alive, on the
 * Realspace gap, in the Realspace zone.
 */
export function nullspaceDefaults(s: SpawnSettings): NullspaceSpawn {
  return { on: false, minAlive: 0, maxAlive: 2, spawnEvery: s.spawnEvery, radius: s.radius };
}

/**
 * The life Nullspace's spawner runs on (build order step 9), or null while its group is off: the
 * Realspace life with Nullspace's own counts, gap and zone. It tops up to its fewest at the start.
 */
export function nullLifeOf(s: SpawnSettings): SectorLife | null {
  const n = s.nullspace;
  if (!n?.on) return null;
  // Never a negative weight in Nullspace (build order step 10a, Part 4).
  const { negative: _negative, ...life } = lifeOf(s);
  return { ...life, startAlive: n.minAlive, minAlive: n.minAlive, maxAlive: n.maxAlive, spawnEvery: n.spawnEvery, zone: n.radius };
}

/**
 * Negative arrivals when first shown in settings saved before them (build order step 10a, Part 4):
 * off, at the game's share and most alive.
 */
export function feedDefaults(): NonNullable<SpawnSettings['feed']> {
  return { ...FEED };
}

export function negativeDefaults(): NegativeSpawn {
  const g = SECTOR_01.life?.negative;
  return { on: false, share: g?.share ?? 0.25, most: g?.most ?? 2 };
}

/** What is wrong with these settings, in plain words, or null. `c`: light speed (Infinity for none); `edge`: the map's edge. */
export function settingsProblem(s: SpawnSettings, c: number, edge: number): string | null {
  const within = (key: SpawnLimitKey, v: number, what: string = SPAWN_LIMITS[key].label): string | null => {
    const l = SPAWN_LIMITS[key];
    if (!Number.isFinite(v) || v < l.min || v > l.max) return `${what} must be from ${l.min} to ${l.max}`;
    if (l.step === 1 && !Number.isInteger(v)) return `${what} must be a whole number`;
    return null;
  };
  for (const key of ['startAlive', 'minAlive', 'maxAlive', 'spawnEvery', 'gapSpread', 'radius', 'clearOfShips', 'separation', 'lifetime', 'lifeSpread', 'fading', 'witness', 'anchor', 'floor', 'sizeSpread'] as const) {
    const problem = within(key, s[key]);
    if (problem) return problem;
  }
  const weightShare = within('lifeWeight', s.lifeWeight ?? 0);
  if (weightShare) return weightShare;
  if (s.minAlive > s.maxAlive) return 'fewest alive can’t be more than most alive';
  if (s.startAlive > s.maxAlive) return 'alive at the start can’t be more than most alive';
  if (s.radius > edge) return `the spawn zone can’t reach past the edge (${Math.round(edge)})`;
  const [lo, hi] = s.arrival;
  for (const v of [lo, hi]) {
    const problem = within('arrival', v);
    if (problem) return problem;
  }
  if (lo > hi) return 'the slowest arrival can’t be faster than the fastest';
  if (Number.isFinite(c) && hi >= c) return `arrivals must be slower than light speed (${c} u/s here)`;
  if (s.seed !== undefined && typeof s.seed !== 'string') return 'the spawn seed must be words';
  if (s.nullspace !== undefined) {
    const n = s.nullspace;
    if (typeof n !== 'object' || n === null || typeof n.on !== 'boolean') return 'Nullspace’s spawner must be on or off';
    for (const [key, v, what] of [
      ['minAlive', n.minAlive, 'Nullspace’s fewest alive'],
      ['maxAlive', n.maxAlive, 'Nullspace’s most alive'],
      ['spawnEvery', n.spawnEvery, 'Nullspace’s gap'],
      ['radius', n.radius, 'Nullspace’s spawn zone'],
    ] as const) {
      const problem = within(key, v, what);
      if (problem) return problem;
    }
    if (n.minAlive > n.maxAlive) return 'Nullspace’s fewest alive can’t be more than its most alive';
    if (n.radius > edge) return `Nullspace’s spawn zone can’t reach past the edge (${Math.round(edge)})`;
  }
  if (s.feed !== undefined) {
    const f = s.feed;
    if (typeof f !== 'object' || f === null) return 'feeding must be on with its numbers, or off';
    const problem = within('feedEach', f.each, 'each companion’s ×') ?? within('feedRefillAt', f.refillAt, 'companions to run back up') ?? within('feedRefillSeconds', f.refillSeconds, 'empty to full');
    if (problem) return problem;
  }
  if (s.negative !== undefined) {
    const g = s.negative;
    if (typeof g !== 'object' || g === null || typeof g.on !== 'boolean') return 'negative weight must be on or off';
    const problem = within('negativeShare', g.share, 'the negative share') ?? within('negativeMost', g.most, 'negative weights’ most alive');
    if (problem) return problem;
  }
  if (!s.recipe.some((e) => e.on && e.weight > 0) && !(s.opening && s.recipe.some((e) => e.on))) return 'at least one entry must be on (with a weight above 0, or the opening on)';
  for (const e of s.recipe) {
    const name = e.label || e.family;
    const family = familyOf(e.family);
    if (!family) return `${name}: there is no rule family “${e.family}”`;
    for (const [key, v] of [['weight', e.weight], ['entryRadius', e.radius]] as const) {
      const problem = within(key, v, `${name}’s ${SPAWN_LIMITS[key].label}`);
      if (problem) return problem;
    }
    if (e.redraws !== undefined) {
      const problem = within('redraws', e.redraws, `${name}’s redraws`);
      if (problem) return problem;
    }
    if (e.clearViews !== undefined) {
      const problem = within('clearViews', e.clearViews, `${name}’s views tried`);
      if (problem) return problem;
    }
    if (e.clearShare) {
      const [a, b] = e.clearShare;
      if (!(a >= 0 && b <= 1 && a <= b)) return `${name}’s clear share must run from a lower share to a higher one, within 0 to 1`;
    }
    const base = baseNumbers(e);
    const problem = ruleProblem(e.family, base);
    if (problem) return `${name}: ${problem}`;
    const used = new Map(numbersInUse(family, base).map((x) => [x.key, x]));
    for (const [key, v] of Object.entries(e.numbers)) {
      const n = used.get(key);
      const [a, b] = typeof v === 'number' ? [v, v] : v;
      if (!(Number.isFinite(a) && Number.isFinite(b))) return `${name}: ${key} must be a number`;
      if (a > b) return `${name}: ${n?.label ?? key} runs from a lower value to a higher one`;
      if (n && (a < n.min || b > n.max)) return `${name}: ${n.label} must stay within ${n.min} to ${n.max}`;
    }
  }
  return null;
}

/** The groups "draw at random" works on. */
export type SpawnGroup = 'count' | 'place' | 'life' | 'recipe' | 'nullspace' | 'negative';

/** A value drawn on a setting's grid, within its draw reach (and within `cap`, if given). */
function drawOn(key: SpawnLimitKey, rng: Rng, cap = Infinity, floor = -Infinity): number {
  const l = SPAWN_LIMITS[key];
  const lo = Math.max(l.draw[0], floor), hi = Math.min(l.draw[1], cap);
  if (hi <= lo) return Number(lo.toFixed(6));
  const count = Math.floor((hi - lo) / l.step + 1e-9) + 1;
  return Number((lo + l.step * Math.floor(rng.next() * count)).toFixed(6));
}

/** The settings with one group drawn at random within its reach, from `rng` (the lab's seed and a count). */
export function drawGroup(group: SpawnGroup, s: SpawnSettings, rng: Rng, c: number, edge: number): SpawnSettings {
  const out = clone(s);
  if (group === 'count') {
    out.maxAlive = drawOn('maxAlive', rng);
    out.minAlive = drawOn('minAlive', rng, out.maxAlive);
    out.startAlive = drawOn('startAlive', rng, out.maxAlive);
    out.spawnEvery = drawOn('spawnEvery', rng);
    out.gapSpread = drawOn('gapSpread', rng);
  } else if (group === 'place') {
    out.radius = drawOn('radius', rng, edge);
    out.clearOfShips = drawOn('clearOfShips', rng);
    out.separation = drawOn('separation', rng);
    const top = Number.isFinite(c) ? 0.5 * c : Infinity;
    const a = drawOn('arrival', rng, top), b = drawOn('arrival', rng, top);
    out.arrival = [Math.min(a, b), Math.max(a, b)];
  } else if (group === 'nullspace') {
    // Its counts, gap and zone; whether it is on stays as it was.
    const maxAlive = drawOn('maxAlive', rng);
    out.nullspace = {
      on: out.nullspace?.on ?? false,
      maxAlive,
      minAlive: drawOn('minAlive', rng, maxAlive),
      spawnEvery: drawOn('spawnEvery', rng),
      radius: drawOn('radius', rng, edge),
    };
  } else if (group === 'negative') {
    // Its share and most alive; whether it is on stays as it was.
    out.negative = { on: out.negative?.on ?? false, share: drawOn('negativeShare', rng), most: drawOn('negativeMost', rng) };
  } else if (group === 'life') {
    out.lifetime = drawOn('lifetime', rng);
    out.lifeSpread = drawOn('lifeSpread', rng);
    out.lifeWeight = drawOn('lifeWeight', rng);
    // Feeding's numbers, if it is on; whether it is on stays as it was.
    if (out.feed) out.feed = { each: drawOn('feedEach', rng), refillAt: drawOn('feedRefillAt', rng), refillSeconds: drawOn('feedRefillSeconds', rng) };
    out.fading = drawOn('fading', rng);
    out.witness = drawOn('witness', rng);
    out.anchor = drawOn('anchor', rng);
    out.floor = drawOn('floor', rng);
  } else {
    for (const e of out.recipe) {
      e.on = rng.next() < 0.6;
      e.weight = drawOn('weight', rng);
    }
    if (!out.recipe.some((e) => e.on) && out.recipe.length) out.recipe[Math.floor(rng.next() * out.recipe.length)].on = true;
    out.sizeSpread = drawOn('sizeSpread', rng);
  }
  return out;
}
