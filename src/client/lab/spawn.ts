import type { LabEdit, LabState, NegativeSpawn, NullspaceSpawn, SpawnEntry, SpawnSettings } from '../../shared/lab';
import { drawGroup, feedDefaults, gameSpawnSettings, negativeDefaults, nullspaceDefaults, settingsProblem, SPAWN_LIMITS, type SpawnGroup, type SpawnLimitKey } from '../../sim/labSpawn';
import { baseNumbers, triadNumbers } from '../../sim/recipe';
import { forkRng } from '../../sim/rng';
import { RULE_FAMILIES, familyOf, numbersInUse, ruleDefaults, type FamilyId, type RuleNumber } from '../../sim/ruleFamilies';
import type { Panel, PanelSection } from '../ui/framework/panels';
import { button as tipButton, tip } from '../ui/framework/tooltips';

// The force lab's Spawning section (dev only; build order step 8b): the lab's spawner, switched on or
// off, and its settings: how many sightings, how often, where, for how long and what. Changes wait
// until Apply, then go to the world as one edit (Undo takes it back); "Game’s values" puts the game's
// back. Each group can be drawn at random, from the lab's seed and a count, within its limits
// (src/sim/labSpawn.ts SPAWN_LIMITS).

export interface SpawnDeps {
  panel: Panel;
  /** Where the section goes (the Force lab's Add section). */
  parent: HTMLElement;
  edit(e: LabEdit): void;
  toast(text: string, kind?: 'error' | 'info'): void;
  /** Light speed now (Infinity: none), and the map's edge. */
  lightSpeed(): number;
  edge(): number;
}

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
const row = (into: HTMLElement, ...kids: (HTMLElement | string)[]) => {
  const r = el('div', 'lab-row');
  r.append(...kids);
  into.append(r);
  return r;
};
const rowName = (text: string, what: string) => tip(el('label', '', text), what);
const words = (text: string, what: string) => tip(el('span', '', text), what);
const boxed = (input: HTMLInputElement, text: string) => {
  const l = tip(el('label', 'lab-check'), input.dataset.tip ?? '');
  l.append(input, text);
  return l;
};
const checkbox = (what: string, on: boolean) => {
  const c = tip(el('input'), what);
  c.type = 'checkbox';
  c.checked = on;
  return c;
};
const button = (text: string, what: string) => tipButton('action', text, what);

/** A number field within a reach. */
function numberField(value: number, min: number, max: number, step: number, what: string): HTMLInputElement {
  const input = tip(el('input'), what);
  input.type = 'number';
  Object.assign(input, { min: String(min), max: String(max), step: String(step), value: String(value) });
  return input;
}

const GROUPS: { key: SpawnGroup | 'check'; title: string; what: string }[] = [
  { key: 'count', title: 'How many and how often', what: 'How many of the spawner’s own sightings, and how often a new one comes' },
  { key: 'place', title: 'Where and how fast', what: 'Where new sightings appear, and how fast they coast in' },
  { key: 'life', title: 'How long they last', what: 'How long each lasts, and how much watching slows its clock (this applies to every sighting in the lab world)' },
  { key: 'recipe', title: 'What appears', what: 'The kinds of object it draws, each on or off, how often, how big, and its numbers' },
  { key: 'check', title: 'The check at spawn', what: 'Numbers the game couldn’t read are drawn again, then fall back to the entry’s base' },
  { key: 'nullspace', title: 'Nullspace', what: 'Nullspace’s own spawner (build order step 9, lab only): the same objects from the same entries, with the lifetimes, arrival speeds and spacing above, but its own counts, gap and zone. It runs while spawning is on and the layers act on each other (Laws › Nullspace ticked)' },
  { key: 'negative', title: 'Negative weight', what: 'Rare arrivals that weigh below zero (build order step 10a): on or off, the share of Realspace’s arrivals, and the most alive at once. One pushes what it would pull and still falls as everything does. Never in Nullspace' },
];

export class SpawnControls {
  /** The settings being edited, not yet applied. */
  private staged: SpawnSettings = gameSpawnSettings();
  /** The world's settings (as JSON) that `staged` began from. */
  private shown = '';
  private dirty = false;
  private draws = 0;
  private spawning = false;
  /** Entries whose numbers are unfolded. */
  private readonly open = new Set<number>();
  private readonly on: HTMLInputElement;
  private readonly note: HTMLElement;
  private readonly section: PanelSection;
  private readonly groups = new Map<string, PanelSection>();

  constructor(private readonly deps: SpawnDeps) {
    this.section = deps.panel.section('spawn', 'Spawning', {
      folded: true,
      tip: 'Sightings that come and go, as in the game, by the lab’s own settings if it has some: how many, how often, where, for how long and what. Changes wait for Apply, one Undo step',
    });
    deps.parent.append(this.section.el);
    const body = this.section.body;
    this.on = checkbox('Sightings come and go by these settings (the game’s, unless changed): switching on tops up to “alive at the start” at once; off, no new ones come and those there fade on their own clocks. Hand-placed ones don’t count, and last.', false);
    row(body, rowName('Spawning', 'Whether new sightings arrive and fade on their own'), boxed(this.on, 'sightings come and go'));
    this.on.addEventListener('change', () => deps.edit({ kind: 'spawning', on: this.on.checked }));
    const apply = button('Apply', 'Send these settings to the world as one edit (Undo takes it back). With spawning on, they take over at once');
    const reset = button('Game’s values', 'Back to the game’s own settings, at once (one Undo step)');
    this.note = el('span', 'lab-note');
    row(body, apply, reset, this.note);
    apply.onclick = () => this.apply();
    reset.onclick = () => {
      this.dirty = false;
      this.shown = '';
      deps.edit({ kind: 'spawnSettings', settings: null });
    };
    for (const g of GROUPS) {
      const s = deps.panel.section(`spawn-${g.key}`, g.title, { folded: true, tip: g.what });
      body.append(s.el);
      this.groups.set(g.key, s);
    }
    this.render();
  }

  /** The world's state: the on/off box, and its settings (shown unless there are unapplied changes). */
  update(state: LabState): void {
    this.spawning = state.spawning;
    this.on.checked = state.spawning;
    const world = JSON.stringify(state.spawn ?? null);
    if (!this.dirty && world !== this.shown) {
      this.shown = world;
      this.staged = state.spawn ? clone(state.spawn) : gameSpawnSettings();
      this.render();
    }
    this.showNote(!!state.spawn);
  }

  /** A new world was loaded: show its settings, dropping unapplied changes. */
  newWorld(): void {
    this.dirty = false;
    this.shown = '';
  }

  private apply(): void {
    const problem = settingsProblem(this.staged, this.deps.lightSpeed(), this.deps.edge());
    if (problem) return this.deps.toast(`Can’t apply: ${problem}.`, 'error');
    this.dirty = false;
    this.shown = '';
    this.deps.edit({ kind: 'spawnSettings', settings: clone(this.staged) });
  }

  private changed(): void {
    this.dirty = true;
    this.showNote(true);
  }

  private showNote(own: boolean): void {
    const s = this.staged;
    this.note.textContent = this.dirty ? 'changes not applied' : own ? 'the lab’s own settings' : 'the game’s values';
    const on = s.recipe.filter((e) => e.on).length;
    this.section.setSummary(`${this.spawning ? 'on' : 'off'} · ${s.maxAlive} alive · every ${s.spawnEvery} s · ${on} of ${s.recipe.length} entries${s.nullspace?.on ? ` · Nullspace ${s.nullspace.maxAlive} alive` : ''}${s.negative?.on ? ` · ${Math.round(s.negative.share * 100)}% negative` : ''}${this.dirty ? ' · not applied' : ''}`);
  }

  /** A number field for one setting, writing into the staged settings. */
  private field(key: SpawnLimitKey, get: () => number, set: (v: number) => void): HTMLInputElement {
    const l = SPAWN_LIMITS[key];
    const input = numberField(get(), l.min, l.max, l.step, `${l.what} (${l.min} to ${l.max})`);
    input.addEventListener('change', () => {
      set(Number(input.value));
      this.changed();
    });
    return input;
  }

  private drawButton(group: SpawnGroup): HTMLElement {
    const b = button('Draw at random', 'Draw this group’s settings at random within their limits, from the lab’s seed and a count (each press draws anew). Apply to use them');
    b.onclick = () => {
      this.staged = drawGroup(group, this.staged, forkRng('lab-spawn', String(++this.draws)), this.deps.lightSpeed(), this.deps.edge());
      this.changed();
      this.render();
    };
    return b;
  }

  /** Build every group's rows from the staged settings. */
  private render(): void {
    const s = this.staged;
    const body = (key: string) => {
      const b = this.groups.get(key)!.body;
      b.innerHTML = '';
      return b;
    };

    // A. How many and how often
    let b = body('count');
    row(b, rowName('alive', 'How many of its own sightings: at the start, the fewest before the next comes soon, and the most at once'),
      this.field('startAlive', () => s.startAlive, (v) => (s.startAlive = v)), words('fewest', SPAWN_LIMITS.minAlive.what),
      this.field('minAlive', () => s.minAlive, (v) => (s.minAlive = v)), words('most', SPAWN_LIMITS.maxAlive.what),
      this.field('maxAlive', () => s.maxAlive, (v) => (s.maxAlive = v)));
    row(b, rowName('gap (s)', SPAWN_LIMITS.spawnEvery.what), this.field('spawnEvery', () => s.spawnEvery, (v) => (s.spawnEvery = v)),
      words('spread ±', SPAWN_LIMITS.gapSpread.what), this.field('gapSpread', () => s.gapSpread, (v) => (s.gapSpread = v)));
    const seed = tip(el('input'), 'Seeds which object comes when, where and for how long; blank: the world’s own seed');
    seed.type = 'text';
    seed.placeholder = 'the world’s seed';
    seed.value = s.seed ?? '';
    seed.addEventListener('change', () => {
      const v = seed.value.trim();
      if (v) s.seed = v;
      else delete s.seed;
      this.changed();
    });
    row(b, rowName('spawn seed', seed.dataset.tip ?? ''), seed);
    row(b, this.drawButton('count'));

    // B. Where and how fast
    b = body('place');
    row(b, rowName('spawn zone', SPAWN_LIMITS.radius.what), this.field('radius', () => s.radius, (v) => (s.radius = v)));
    row(b, rowName('clear of ships', SPAWN_LIMITS.clearOfShips.what), this.field('clearOfShips', () => s.clearOfShips, (v) => (s.clearOfShips = v)),
      words('apart', SPAWN_LIMITS.separation.what), this.field('separation', () => s.separation, (v) => (s.separation = v)));
    row(b, rowName('arrival (u/s)', SPAWN_LIMITS.arrival.what), this.field('arrival', () => s.arrival[0], (v) => (s.arrival[0] = v)),
      words('to', SPAWN_LIMITS.arrival.what), this.field('arrival', () => s.arrival[1], (v) => (s.arrival[1] = v)));
    row(b, this.drawButton('place'));

    // C. How long they last
    b = body('life');
    row(b, rowName('lifetime (s)', SPAWN_LIMITS.lifetime.what), this.field('lifetime', () => s.lifetime, (v) => (s.lifetime = v)),
      words('spread ±', SPAWN_LIMITS.lifeSpread.what), this.field('lifeSpread', () => s.lifeSpread, (v) => (s.lifeSpread = v)));
    row(b, rowName('weight’s share', SPAWN_LIMITS.lifeWeight.what), this.field('lifeWeight', () => s.lifeWeight ?? 0, (v) => (s.lifeWeight = v)));
    row(b, rowName('fading warning', SPAWN_LIMITS.fading.what), this.field('fading', () => s.fading, (v) => (s.fading = v)));
    // Fed by what it holds (the refill, rules v43): off in settings saved before it.
    const fed = () => s.feed ?? feedDefaults();
    const setFed = (change: Partial<ReturnType<typeof feedDefaults>>) => (s.feed = { ...fed(), ...change });
    const fedOn = checkbox('Each companion a sighting holds in a true orbit slows its clock, and enough of them run it back up (the game’s: each halves it, three run it back up, empty to full in 3 minutes). Off: nothing feeds a clock', !!s.feed);
    fedOn.addEventListener('change', () => {
      if (fedOn.checked) s.feed = fed();
      else delete s.feed;
      this.changed();
    });
    row(b, rowName('fed', 'What feeds a sighting’s clock: companions it holds in a true orbit'), boxed(fedOn, 'by what it holds'),
      words('×', SPAWN_LIMITS.feedEach.what), this.field('feedEach', () => fed().each, (v) => setFed({ each: v })),
      words('back up with', SPAWN_LIMITS.feedRefillAt.what), this.field('feedRefillAt', () => fed().refillAt, (v) => setFed({ refillAt: v })),
      words('in (s)', SPAWN_LIMITS.feedRefillSeconds.what), this.field('feedRefillSeconds', () => fed().refillSeconds, (v) => setFed({ refillSeconds: v })));
    row(b, rowName('clock ×', 'How much watching slows a sighting’s clock: each watching ship, the Anchor’s hold, and the slowest it may run (every sighting in the lab world)'),
      words('each ship', SPAWN_LIMITS.witness.what), this.field('witness', () => s.witness, (v) => (s.witness = v)),
      words('Anchor', SPAWN_LIMITS.anchor.what), this.field('anchor', () => s.anchor, (v) => (s.anchor = v)),
      words('slowest', SPAWN_LIMITS.floor.what), this.field('floor', () => s.floor, (v) => (s.floor = v)));
    row(b, this.drawButton('life'));

    // D. What appears
    b = body('recipe');
    const opening = checkbox('Every entry once first, in a shuffled order; off, every pick is by weight from the first', s.opening);
    opening.addEventListener('change', () => ((s.opening = opening.checked), this.changed()));
    row(b, rowName('size ±', SPAWN_LIMITS.sizeSpread.what), this.field('sizeSpread', () => s.sizeSpread, (v) => (s.sizeSpread = v)), boxed(opening, 'the opening'));
    s.recipe.forEach((e, i) => this.entryRows(b, e, i));
    const pick = tip(el('select'), 'A rule family to add as an entry, at its default numbers (give its numbers ranges under Numbers…)');
    for (const f of RULE_FAMILIES) pick.append(new Option(f.label, f.id));
    const add = button('Add entry', 'Add the family picked as a new entry, on, at its default numbers');
    add.onclick = () => {
      const f = familyOf(pick.value)!;
      s.recipe.push({ label: `${f.label} (lab)`, family: f.id as FamilyId, weight: 1, radius: f.radius, numbers: ruleDefaults(f.id as FamilyId), on: true, added: true });
      this.changed();
      this.render();
    };
    row(b, pick, add);
    row(b, this.drawButton('recipe'));

    // E. The check at spawn
    b = body('check');
    const check = checkbox('Draw an object’s numbers again while the game couldn’t read it (no clear view, too still, or not the wanted flow), up to its redraws, then use its base; off, each object keeps its first numbers', s.check);
    check.addEventListener('change', () => ((s.check = check.checked), this.changed()));
    row(b, boxed(check, 'the check at spawn'));
    row(b, el('span', 'lab-note', 'Each entry’s own redraws, views and wanted flow are under its Numbers… (What appears).'));

    // F. Nullspace (build order step 9): its own counts, gap and zone; shown at its defaults until changed
    b = body('nullspace');
    const n = (): NullspaceSpawn => s.nullspace ?? nullspaceDefaults(s);
    const setN = (change: Partial<NullspaceSpawn>) => (s.nullspace = { ...n(), ...change });
    const nOn = checkbox('Nullspace sightings come and go too, by the numbers below: switched on, it tops up to its fewest at once. Ships never find them; the lab shows them (View › Layers). Unticking Laws › Nullspace pauses it', n().on);
    nOn.addEventListener('change', () => (setN({ on: nOn.checked }), this.changed()));
    row(b, boxed(nOn, 'Nullspace sightings come and go'));
    row(b, rowName('alive', 'How many Nullspace sightings of its own: the fewest before the next comes soon, and the most at once (it counts only its own)'),
      words('fewest', 'Fewer of its own alive than this, and the next comes soon (20 s after the last); switched on, it tops up to this at once'),
      this.field('minAlive', () => n().minAlive, (v) => setN({ minAlive: v })), words('most', 'Never more of its own Nullspace sightings alive at once'),
      this.field('maxAlive', () => n().maxAlive, (v) => setN({ maxAlive: v })));
    row(b, rowName('gap (s)', 'Seconds between new Nullspace sightings, on average (the spread is Realspace’s)'), this.field('spawnEvery', () => n().spawnEvery, (v) => setN({ spawnEvery: v })));
    row(b, rowName('spawn zone', 'New Nullspace sightings appear within this distance of the centre (never past the edge): the ball Nullspace’s sphere shows'), this.field('radius', () => n().radius, (v) => setN({ radius: v })));
    row(b, this.drawButton('nullspace'));

    // G. Negative weight (build order step 10a, Part 4): rare arrivals below zero; shown at its defaults until changed
    b = body('negative');
    const g = (): NegativeSpawn => s.negative ?? negativeDefaults();
    const setG = (change: Partial<NegativeSpawn>) => (s.negative = { ...g(), ...change });
    const gOn = checkbox('A share of Realspace’s arrivals weigh below zero, by the numbers below (the game’s safeguard: off, none). Never in Nullspace; nothing about one gives its sign away until it is weighed', g().on);
    gOn.addEventListener('change', () => (setG({ on: gOn.checked }), this.changed()));
    row(b, boxed(gOn, 'some arrivals weigh below zero'));
    row(b, rowName('share', SPAWN_LIMITS.negativeShare.what), this.field('negativeShare', () => g().share, (v) => setG({ share: v })),
      words('most alive', SPAWN_LIMITS.negativeMost.what), this.field('negativeMost', () => g().most, (v) => setG({ most: v })));
    row(b, this.drawButton('negative'));

    this.showNote(!!this.shown && this.shown !== 'null');
  }

  /** One entry: a row (on, name, weight, size, its numbers, Remove if added), and its numbers when unfolded. */
  private entryRows(into: HTMLElement, e: SpawnEntry, i: number): void {
    const s = this.staged;
    const on = checkbox(`Draw the ${e.label}`, e.on);
    on.addEventListener('change', () => ((e.on = on.checked), this.changed()));
    const name = boxed(on, e.label);
    const weight = this.field('weight', () => e.weight, (v) => (e.weight = v));
    const size = this.field('entryRadius', () => e.radius, (v) => (e.radius = v));
    const numbers = button(this.open.has(i) ? 'Numbers ▾' : 'Numbers…', 'Its numbers (a value, or a range drawn on the family’s grid) and its check');
    numbers.onclick = () => {
      if (this.open.has(i)) this.open.delete(i);
      else this.open.add(i);
      this.render();
    };
    const kids: (HTMLElement | string)[] = [name, words('×', SPAWN_LIMITS.weight.what), weight, words('size', SPAWN_LIMITS.entryRadius.what), size, numbers];
    if (e.added) {
      const remove = button('Remove', 'Take this added entry out');
      remove.onclick = () => {
        s.recipe.splice(i, 1);
        this.open.clear();
        this.changed();
        this.render();
      };
      kids.push(remove);
    }
    row(into, ...kids);
    if (!this.open.has(i)) return;
    const box = el('div', 'lab-spawn-numbers');
    into.append(box);
    const family = familyOf(e.family);
    if (!family) return void row(box, el('span', 'lab-note', `There is no rule family “${e.family}”.`));
    if (e.family === 'triadFlow') this.triadRows(box, e);
    else {
      const used = new Map<string, RuleNumber>(numbersInUse(family, baseNumbers(e)).map((x) => [x.key, x]));
      for (const [key, v] of Object.entries(e.numbers)) {
        const n = used.get(key) ?? family.numbers.find((x) => x.key === key);
        const [lo, hi] = typeof v === 'number' ? [v, v] : v;
        const what = `${n?.what ?? key}. A value, or a range (low to high) drawn on its grid${n ? ` (${n.min} to ${n.max}, steps of ${n.step})` : ''}`;
        const a = numberField(lo, n?.min ?? -1e9, n?.max ?? 1e9, n?.step ?? 0.001, what);
        const z = numberField(hi, n?.min ?? -1e9, n?.max ?? 1e9, n?.step ?? 0.001, what);
        const write = () => {
          const x = Number(a.value), y = Number(z.value);
          e.numbers = { ...e.numbers, [key]: x === y ? x : [x, y] };
          this.changed();
        };
        a.addEventListener('change', write);
        z.addEventListener('change', write);
        row(box, rowName(n?.label ?? key, what), a, words('to', what), z);
      }
    }
    // Its own check.
    const redraws = this.field('redraws', () => e.redraws ?? 8, (v) => (e.redraws = v));
    const views = this.field('clearViews', () => e.clearViews ?? 24, (v) => (e.clearViews = v));
    row(box, rowName('check', 'Its own check at spawn: how many redraws, and how many random views are tried for a clear one'), words('redraws', SPAWN_LIMITS.redraws.what), redraws, words('views', SPAWN_LIMITS.clearViews.what), views);
    const shareWhat = `${SPAWN_LIMITS.clearShare.what}; both 0: one clear view is enough`;
    const s0 = numberField(e.clearShare?.[0] ?? 0, 0, 1, 0.01, shareWhat), s1 = numberField(e.clearShare?.[1] ?? 0, 0, 1, 0.01, shareWhat);
    const writeShare = () => {
      const x = Number(s0.value), y = Number(s1.value);
      if (x === 0 && y === 0) delete e.clearShare;
      else e.clearShare = [x, y];
      this.changed();
    };
    s0.addEventListener('change', writeShare);
    s1.addEventListener('change', writeShare);
    row(box, rowName('clear share', shareWhat), s0, words('to', shareWhat), s1);
    if (e.want !== undefined || e.family === 'triadFlow' || e.family === 'ringFlow') {
      const chaos = checkbox('Kept only if it is chaos at every moment it could be watched, read cleanly by every instrument (src/sim/flowJudge.ts)', e.want === 'chaotic');
      chaos.addEventListener('change', () => {
        if (chaos.checked) e.want = 'chaotic';
        else delete e.want;
        this.changed();
      });
      row(box, boxed(chaos, 'must be chaotic'));
    }
  }

  /** A triad flow's numbers by their reach: every triad's, every turning pair's and every drive, and its pace. */
  private triadRows(box: HTMLElement, e: SpawnEntry): void {
    const nums = e.numbers;
    const dims = typeof nums.dims === 'number' ? nums.dims : 4;
    const rangeOf = (re: RegExp, fallback: readonly [number, number]): [number, number] => {
      const key = Object.keys(nums).find((k) => re.test(k));
      const v = key ? nums[key] : undefined;
      return v === undefined ? [fallback[0], fallback[1]] : typeof v === 'number' ? [v, v] : [v[0], v[1]];
    };
    const reach = { triads: rangeOf(/^t\d+[ab]$/, [-2, 2]), turning: rangeOf(/^w\d\d$/, [-1, 1]), drive: rangeOf(/^F\d+$/, [0, 12]), pace: typeof nums.pace === 'number' ? nums.pace : 0.3 };
    const write = () => {
      e.numbers = triadNumbers(dims, reach);
      this.changed();
    };
    row(box, el('span', 'lab-note', `${dims} parts. Its many numbers are drawn over these reaches.`));
    const pair = (label: string, what: string, r: [number, number], min: number, max: number, step: number) => {
      const a = numberField(r[0], min, max, step, what), z = numberField(r[1], min, max, step, what);
      const set = () => ((r[0] = Number(a.value)), (r[1] = Number(z.value)), write());
      a.addEventListener('change', set);
      z.addEventListener('change', set);
      row(box, rowName(label, what), a, words('to', what), z);
    };
    pair('triads', 'Each triad’s two numbers', reach.triads, -4, 4, 1);
    pair('turning', 'Each turning pair’s number', reach.turning, -4, 4, 1);
    pair('drive', 'Each part’s drive', reach.drive, 0, 20, 0.5);
    const pace = numberField(reach.pace, 0.1, 2, 0.05, 'How fast it runs: its own time a game second (it changes how fast it moves and so what it weighs, not what it does)');
    pace.addEventListener('change', () => ((reach.pace = Number(pace.value)), write()));
    row(box, rowName('pace', pace.dataset.tip ?? ''), pace);
  }
}
