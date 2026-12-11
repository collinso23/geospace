import type { LabBody, LabEdit, LabState } from '../../shared/lab';
import type { Vec3 } from '../../shared/protocol';
import type { Controls } from '../input/controls';
import { BELOW_BAR, EDGE } from '../ui/framework/layout';
import type { Panel, PanelManager } from '../ui/framework/panels';
import { button as tipButton, tip } from '../ui/framework/tooltips';
import { fmt } from './fmt';
import { circularOrbit, orbitCentre, orbitLine } from './orbit';
import { CLOUD_DRAW, CLOUD_REACH, SECTOR_01_RECIPE, TRIAD_DRAW } from '../../content/recipes';
import { BASE_SHAPE_NAMES } from '../../sim/anomalies/shrinkingMaps';
import { kindLabel, turnTime } from '../../sim/labRates';
import { baseNumbers, cloudNumbers, drawNumbers, recipeEntryFor, triadNumbers } from '../../sim/recipe';
import { forkRng } from '../../sim/rng';
import { RULE_FAMILIES, familyOf, numbersInUse, ruleDefaults, ruleLabel, ruleProblem, type RuleNumber } from '../../sim/ruleFamilies';
import { weightFactor } from './weight';

// The force lab's Selected panel (dev only): the selected ship or anomaly, its hidden truth above
// the changes you can make to it alone. Its sections are built when the selection changes and
// their numbers updated four times a second, so a control is never replaced under the pointer and
// a box being typed in is never overwritten.

export interface SelectedDeps {
  panels: PanelManager;
  controls: Controls;
  /** Change the running world (Undo keeps the world as it stood before). */
  edit(e: LabEdit): void;
  toast(message: string, kind?: 'error'): void;
  /** Bring the camera to it, as Focus does. */
  focus(id: string): void;
  /** The selected body, if it is in this world. */
  selected(): string | null;
  /** Whether a field of pull is kept round this body (the Bodies panel's tick, kept in step). */
  sphere(id: string): boolean;
  setSphere(id: string, on: boolean): void;
  /** Every body has a field (View's every body). */
  everySphere(): boolean;
}

const len = (v: Vec3) => Math.hypot(v[0], v[1], v[2]);

/** How many triad flows Draw another has drawn: each draw is seeded by it, so a session's draws repeat. */
let labDraws = 0;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** What a sighting weighs against its standard size (weight goes as size³). */
export function factorOf(b: LabBody | null): number | null {
  return b?.generator && b.params ? weightFactor({ generator: b.generator, params: b.params, radius: b.radius, size: b.size }) : null;
}

/** The truth about one body, in plain lines (its name is in the panel's header). */
export function describe(s: LabState, b: LabBody, sphere?: number): string {
  const factor = factorOf(b);
  const lines = [
    `mass ${fmt(b.mass)}${factor !== null ? ` (×${fmt(factor, factor < 1 ? 2 : 1)} its standard size)` : ''} · radius ${fmt(b.radius, 1)}`,
    `speed ${fmt(len(b.vel))} u/s${s.laws.c !== null ? ` (${(len(b.vel) / s.laws.c).toFixed(2)} of light)` : ''} · pull ${fmt(len(b.pull), 3)} u/s²`,
  ];
  const nature = layerWords(s, b);
  if (nature) lines.splice(1, 0, nature);
  if (b.steps !== undefined) lines.push(`steps ${b.steps} a tick${b.steps > 1 ? ': a close pass, stepped finer' : ''}`);
  const orbit = orbitLine(b, s.bodies, s.laws);
  if (orbit) lines.push(orbit);
  if (b.strain !== undefined) lines.push(`engines ${Math.round(b.strain * 100)}%`);
  // The refill (rules v43): what it holds in a true orbit, and what that does to its clock.
  if (b.companions) lines.push(`holds ${b.companions} in orbit: ${b.feed === 0 ? 'its clock runs back up' : b.feed !== undefined ? `its clock × ${fmt(b.feed, 3)}` : 'nothing feeds a clock here'}`);
  if (s.laws.c !== null) lines.push(`clock rate ${b.clockRate.toFixed(4)}${b.spin ? ` · spin |J| ${fmt(len(b.spin))}` : ''}`);
  if (sphere !== undefined) lines.push(`field of pull: strongest arrow ${sphere.toExponential(2)} u/s²`);
  return lines.join('\n');
}

/** What its layer and the sign of its weight make it do, in plain words (build order step 9); null for a plain body. */
function layerWords(s: LabState, b: LabBody): string | null {
  if (!b.layer && !b.negative) return null;
  const verb = (k: number) => (k > 0 ? 'pulls' : k < 0 ? 'pushes' : 'does nothing to');
  const sign = b.negative ? -1 : 1;
  if (b.layer === 'null') return `in Nullspace${b.negative ? ', its weight negative' : ''}: it ${verb(sign)} its own layer’s bodies and ${verb(sign * (s.laws.cross ?? -1))} Realspace’s, ships included`;
  return 'its weight is negative: it pushes what it would pull, and still falls as everything does';
}

/** The Pair section's tip: what it makes, and what to expect of a made pair (measured, step 9a). */
const PAIR_WHAT =
  'Make a runaway pair from it (lab only): a partner whose weight is its exact opposite. The positive one is pushed away, the negative one falls after it, and both speed up together for ever, nothing spent. ' +
  'What to expect: it runs until it reaches the rim. Faster than the escape speed by then, it leaves the galaxy; slower, the rim turns it back, its drive turns it out again, and it bounces there. Flip pair is how to slow it';

/** Which way a made pair will run: along or against the body's motion, or along an axis. */
const PAIR_WAYS: [string, string][] = [
  ['along', 'along its motion'],
  ['against', 'against its motion'],
  ['+x', '+x'], ['-x', '−x'], ['+y', '+y'], ['-y', '−y'], ['+z', '+z'], ['-z', '−z'],
];

/** The unit direction a made pair is to run: along its motion (+x when at rest), against it, or an axis. */
export function pairDirection(way: string, vel: Vec3): Vec3 {
  const speed = len(vel);
  const along: Vec3 = speed > 1e-9 ? [vel[0] / speed, vel[1] / speed, vel[2] / speed] : [1, 0, 0];
  if (way === 'along') return along;
  if (way === 'against') return [-along[0], -along[1], -along[2]];
  const axis = 'xyz'.indexOf(way[1]);
  const out: Vec3 = [0, 0, 0];
  out[axis < 0 ? 0 : axis] = way[0] === '-' ? -1 : 1;
  return out;
}

/** A sighting's partner: the nearest other sighting whose weight has the opposite sign (either layer), or null. */
export function partnerOf(s: LabState, id: string): LabBody | null {
  const a = s.bodies.find((x) => x.id === id);
  if (!a || a.kind !== 'anomaly' || a.mass === 0) return null;
  let best: LabBody | null = null, bestD = Infinity;
  for (const o of s.bodies) {
    if (o.id === id || o.kind !== 'anomaly' || Math.sign(o.mass) !== -Math.sign(a.mass)) continue;
    const d = len([o.pos[0] - a.pos[0], o.pos[1] - a.pos[1], o.pos[2] - a.pos[2]]);
    if (d < bestD) (best = o), (bestD = d);
  }
  return best;
}

/** The Pair readout: its partner, the gap, how fast the pair moves, and how far the weights are from matching. */
export function pairText(s: LabState, a: LabBody): string {
  const p = partnerOf(s, a.id);
  if (!p) return 'no partner: no sighting here has a weight of the opposite sign';
  const gap = len([p.pos[0] - a.pos[0], p.pos[1] - a.pos[1], p.pos[2] - a.pos[2]]);
  const speed = (len(a.vel) + len(p.vel)) / 2;
  const off = Math.abs(a.mass + p.mass) / Math.max(Math.abs(a.mass), Math.abs(p.mass));
  return [
    `partner ${p.label}${p.layer !== a.layer ? ` (in ${p.layer === 'null' ? 'Nullspace' : 'Realspace'})` : ''} · gap ${fmt(gap)}`,
    `speed ${fmt(speed)} u/s${s.laws.c !== null ? ` (${(speed / s.laws.c).toFixed(3)} of light)` : ''}`,
    off === 0 ? 'weights match exactly' : `weights differ by ${off < 1e-3 ? off.toExponential(1) : `${(off * 100).toFixed(1)}%`}`,
  ].join('\n');
}

export class SelectedPanel {
  readonly panel: Panel;
  /** What the panel was built for: the body's id and kind ('' for nothing selected). */
  private builtFor: string | null = null;
  /** Updates the numbers of what was built, from the newest truth. */
  private refresh: ((s: LabState, b: LabBody, sphere?: number) => void) | null = null;
  private state: LabState | null = null;

  constructor(private readonly deps: SelectedDeps) {
    this.panel = deps.panels.register({
      id: 'labSelected', title: 'Selected', kind: 'panel', className: 'lab lab-selected', min: { w: 260, h: 90 },
      tip: 'Dev only: the selected ship or anomaly, its hidden truth, and the changes you can make to it alone',
      defaults: (vp) => ({ x: vp.w - EDGE - 320, y: BELOW_BAR + 300, w: 320, h: 0 }),
    });
  }

  /** The newest truth (four times a second), with this body's field of pull if it has one. */
  update(state: LabState, sphere?: number): void {
    this.state = state;
    const id = this.deps.selected();
    const b = state.bodies.find((x) => x.id === id) ?? null;
    // Rebuilt for another body, or the same one given new numbers (its controls follow them).
    const what = b?.generator && b.params ? `${b.generator} ${JSON.stringify(b.params)}` : '';
    const key = b ? `${b.id} ${b.kind} ${what}` : '';
    if (key !== this.builtFor) {
      this.builtFor = key;
      this.build(b);
    }
    if (b) this.refresh?.(state, b, sphere);
  }

  /** The body as the newest truth has it. */
  private now(id: string): LabBody | null {
    return this.state?.bodies.find((x) => x.id === id) ?? null;
  }

  private build(b: LabBody | null): void {
    const body = this.panel.body;
    body.innerHTML = '';
    this.refresh = null;
    if (!b) {
      body.append(el('div', 'lab-note', 'Nothing selected. Click a ship or an anomaly in the view, or a row in Bodies.'));
      return;
    }
    const { controls, edit, toast } = this.deps;
    const anomaly = b.kind === 'anomaly';
    const button = (text: string, what: string) => tipButton('action', text, what);
    let into: HTMLElement = body;
    const row = (...kids: (HTMLElement | string)[]) => {
      const r = el('div', 'lab-row');
      r.append(...kids);
      into.append(r);
      return r;
    };
    const section = (key: string, title: string, what: string) => {
      const s = this.panel.section(key, title, { tip: what });
      body.append(s.el);
      into = s.body;
      return s;
    };
    const rowName = (text: string, what: string) => tip(el('label', '', text), what);
    const boxed = (input: HTMLInputElement, words: string) => {
      const l = tip(el('label', 'lab-check'), input.dataset.tip ?? '');
      l.append(input, words);
      return l;
    };
    const beside = (text: string, of: HTMLElement) => tip(el('span', '', text), of.dataset.tip ?? '');
    /** Three number boxes for x, y, z: applied on Enter or on leaving them, and never overwritten while one is being typed in. */
    const vecRow = (label: string, what: string, apply: (v: Vec3) => void) => {
      const boxes = [0, 1, 2].map((k) => {
        const i = tip(el('input', 'lab-vec'), `${what} · ${'xyz'[k]}`);
        i.type = 'number';
        i.step = 'any';
        return i;
      });
      for (const i of boxes)
        i.addEventListener('change', () => {
          const v = boxes.map((x) => Number(x.value)) as Vec3;
          if (boxes.every((x) => x.value.trim() !== '') && v.every(Number.isFinite)) apply(v);
        });
      row(rowName(label, what), ...boxes);
      return (v: Vec3) => boxes.forEach((x, k) => void (document.activeElement !== x && (x.value = String(Math.round(v[k] * 100) / 100))));
    };
    let showVel: ((v: Vec3) => void) | null = null;
    let showClock: ((a: LabBody) => void) | null = null;

    // ---- who it is
    const name = el('span', 'lab-sel-name', b.label);
    const kind = el('span', 'lab-note', anomaly ? (b.generator && b.params ? kindLabel({ generator: b.generator, params: b.params }) : 'anomaly') : b.kind.replace(/_/g, ' '));
    const focus = button('Focus', `Bring the camera to ${b.label}`);
    focus.onclick = () => this.deps.focus(b.id);
    const head = row(name, kind, focus);
    head.classList.add('lab-sel-head');
    const many = el('div', 'lab-note');
    body.append(many);
    // ---- what it is: any object the sector draws, or any rule family, keeping its place, velocity, name and size
    if (anomaly && b.generator && b.params) {
      const kindPick = tip(el('select'), 'What it is: one of the objects the sector draws, or a rule family; pick another, then Change');
      for (const [i, e] of SECTOR_01_RECIPE.entries()) kindPick.append(new Option(`${e.label} · sector`, 'r' + i));
      for (const fam of RULE_FAMILIES) kindPick.append(new Option(`rule: ${fam.label}`, 'f' + fam.id));
      const found = recipeEntryFor(SECTOR_01_RECIPE, b.generator, b.params);
      const now = found ? 'r' + found.index : 'f' + b.generator;
      kindPick.value = now;
      const change = button('Change', 'Make it the object picked (one the sector draws, at the middle of its ranges, or a rule family at its default numbers): it keeps its place, speed, name and size, and its weight follows its new motion. What was learned about it is cleared.');
      change.onclick = () => {
        const v = kindPick.value;
        if (v === now) return;
        if (v.startsWith('f')) edit({ kind: 'rule', id: b.id, generator: v.slice(1), params: ruleDefaults(v.slice(1) as (typeof RULE_FAMILIES)[number]['id']) });
        else {
          const entry = SECTOR_01_RECIPE[Number(v.slice(1))];
          edit({ kind: 'rule', id: b.id, generator: entry.family, params: baseNumbers(entry) });
        }
      };
      row(rowName('Kind', kindPick.dataset.tip ?? ''), kindPick, change);
    }

    // ---- its truth
    section('truth', 'Truth', 'What it truly is and how it moves: hidden truth, never a reading');
    const readout = el('pre', 'lab-readout');
    into.append(readout);

    // ---- its layer, and the sign of its weight (build order step 9; the lab only)
    let showLayer: ((a: LabBody) => void) | null = null;
    if (anomaly) {
      section('layer', 'Layer and weight', 'Which layer it is in, and whether its weight is negative (lab only). Each change is one Undo step');
      const layerPick = tip(el('select'), 'Its layer: Realspace, ours, or Nullspace, the hidden second layer, whose sightings push ours where ours pull. Moving it releases any ship at work on it, since no order reaches Nullspace');
      layerPick.append(new Option('Realspace', 'real'), new Option('Nullspace', 'null'));
      layerPick.onchange = () => edit({ kind: 'layer', id: b.id, layer: layerPick.value === 'null' ? 'null' : null });
      const negBox = tip(el('input'), 'Ticked: it weighs minus what its motion gives. It pushes what it would pull, and still falls as everything does. A Gravimeter weighing it, or an Anchor holding its place, is released');
      negBox.type = 'checkbox';
      negBox.onchange = () => edit({ kind: 'sign', id: b.id, negative: negBox.checked });
      row(rowName('Layer', layerPick.dataset.tip ?? ''), layerPick, boxed(negBox, 'negative weight'));
      showLayer = (a) => {
        if (document.activeElement !== layerPick) layerPick.value = a.layer ?? 'real';
        negBox.checked = !!a.negative;
      };
    }

    // ---- the pair maker (build order step 9; the lab only): a runaway pair from it, and Flip pair
    let showPair: ((s: LabState, a: LabBody) => void) | null = null;
    if (anomaly) {
      section('pair', 'Pair', PAIR_WHAT);
      const gapIn = tip(el('input'), 'How far apart the two centres start, in units; Add partner uses it');
      gapIn.type = 'number';
      Object.assign(gapIn, { min: '1', step: '1', value: String(Math.round(4 * b.radius)) });
      const way = tip(el('select'), 'Which way the pair will run. A pair in one layer is driven from its negative weight toward its positive one, so the partner is placed to give this way. Along its motion, with the body at rest, is along +x');
      for (const [v, words] of PAIR_WAYS) way.append(new Option(words, v));
      row(rowName('gap', gapIn.dataset.tip ?? ''), gapIn);
      row(rowName('runs', way.dataset.tip ?? ''), way);
      const add = button('Add partner', 'A copy of it with its weight’s sign turned, so the two weights match exactly: same object, size, rates, heat and clock, in its layer, moving as it moves, placed at the gap so the pair runs the way picked. One Undo step');
      add.onclick = () => {
        const a = this.now(b.id);
        const gap = Number(gapIn.value);
        if (!a || !(gap > 0)) return toast('Can’t add a partner: the gap needs a number of units above 0.', 'error');
        const d = pairDirection(way.value, a.vel);
        // It runs from the negative weight toward the positive one: the partner sits behind a positive body, ahead of a negative one.
        const k = a.negative ? gap : -gap;
        const taken = new Set(this.state?.bodies.map((x) => x.id));
        let newId = `${b.id}-pair`;
        for (let n = 2; taken.has(newId); n++) newId = `${b.id}-pair${n}`;
        edit({ kind: 'partner', id: b.id, newId, offset: [d[0] * k, d[1] * k, d[2] * k] });
      };
      const flip = button('Flip pair', 'Swap it and its partner’s places, each keeping how it moves: the drive turns round, so the pair slows to rest in as long as it took to speed up, then runs back the other way. One Undo step');
      flip.onclick = () => {
        const p = this.state ? partnerOf(this.state, b.id) : null;
        if (!p) return toast('Can’t flip: no sighting here has a weight of the opposite sign.', 'error');
        edit({ kind: 'swap', a: b.id, b: p.id });
      };
      row(add, flip);
      const pairOut = tip(el('pre', 'lab-readout'), 'Its partner (the nearest sighting whose weight has the opposite sign, in either layer), how far apart they are, how fast the pair moves, and how far the two weights are from matching');
      into.append(pairOut);
      showPair = (s, a) => (pairOut.textContent = pairText(s, a));
    }

    // ---- moving it
    let sizeIn: HTMLInputElement | null = null;
    let sizeShow: HTMLElement | null = null;
    let sizing = false;
    section('place', anomaly ? 'Place and velocity' : 'Place', anomaly ? 'Where it is and how it moves: gravity alone moves it from then on, as in the game' : 'Where it is (its engines hold it there)');
    const showPos = vecRow('position', 'Where it is, in units from the sector’s centre', (pos) => edit({ kind: 'position', id: b.id, pos }));
    if (anomaly) {
      showVel = vecRow('velocity', 'How it moves, in units a second (gravity alone changes it from then on)', (vel) => edit({ kind: 'velocity', id: b.id, vel }));
      const pushBtn = button('Push…', 'Set it moving: aim the direction as you aim a 3D move (hold {pmod:movePreview} and move the mouse for height), left-click to push at the speed beside; then it coasts under gravity alone');
      const pushSpeed = tip(el('input'), 'Push speed, in units a second');
      pushSpeed.type = 'number';
      // Nothing can be pushed to light speed: the field tops out below it when light speed is on.
      Object.assign(pushSpeed, { min: '0', max: String(this.state?.laws.c ?? 200), step: '0.5', value: '2' });
      const stopBtn = button('Stop', 'Bring it to rest; gravity takes it from there');
      row(pushBtn, pushSpeed, beside('u/s', pushSpeed), stopBtn);
      // About the sighting whose sphere of influence it is in (orbitCentre), named beside the buttons.
      const holder = 'what it orbits, named beside: the sighting whose sphere of influence it is in (its pull holds it more than the rest disturb it), or the one pulling hardest when none holds it';
      const orbitFlat = button('flat', `A circular orbit about ${holder}, setting off sideways: the most level orbit through the line between them`);
      const orbitUp = button('upright', `A circular orbit about ${holder}, setting off upward: the upright orbit through the line between them`);
      const about = tip(el('span', 'lab-note'), 'What it would orbit: the sighting whose sphere of influence it is in, though another may pull harder (the Truth readout then says so), or the one pulling hardest when none holds it. Never a ship: ships fly on their engines');
      row(rowName('Orbit', `A circular orbit (from both their weights) about ${holder}`), orbitFlat, orbitUp, about);
      const showAbout = (s: LabState, a: LabBody) => {
        const found = orbitCentre(a, s.bodies, s.laws);
        about.textContent = found ? `about ${found.centre.label}` : 'nothing to orbit';
      };
      pushBtn.onclick = () => {
        const a = this.now(b.id);
        if (!a) return;
        const speed = Math.max(0, Number(pushSpeed.value) || 0);
        const c = this.state?.laws.c ?? null;
        if (c !== null && speed >= c) return toast(`Light speed is ${c} u/s here: nothing can be pushed to it. Push at less.`, 'error');
        controls.aimPoint({
          from: a.pos,
          label: `Push ${a.label} at ${speed} u/s`,
          onPick: (p) => {
            const at = this.now(b.id)?.pos ?? a.pos;
            const d: Vec3 = [p[0] - at[0], p[1] - at[1], p[2] - at[2]];
            const l = len(d);
            if (l < 0.5) return toast('Aim away from it to give it a direction.', 'error');
            edit({ kind: 'velocity', id: b.id, vel: d.map((x) => Math.round((x / l) * speed * 1000) / 1000) as Vec3 });
          },
        });
      };
      stopBtn.onclick = () => edit({ kind: 'velocity', id: b.id, vel: [0, 0, 0] });
      const orbit = (plane: 'flat' | 'upright') => {
        const a = this.now(b.id);
        if (!a || !this.state) return;
        const all = this.state.bodies;
        const centre = orbitCentre(a, all, this.state.laws)?.centre;
        if (!centre)
          return toast(all.some((x) => x.id !== b.id && x.kind === 'anomaly') ? 'Nothing pulls on it (G, or the weights, are zero).' : 'There is no other sighting here to orbit (ships fly on their engines, so none can be orbited).', 'error');
        const vel = circularOrbit(a, centre, this.state.laws, plane);
        if (typeof vel === 'string') return toast(`Can’t orbit ${centre.label}: ${vel}.`, 'error');
        // The host works the circle out again as the edit applies: these numbers are a moment old.
        edit({ kind: 'orbit', id: b.id, plane });
      };
      orbitFlat.onclick = () => orbit('flat');
      orbitUp.onclick = () => orbit('upright');

      // ---- its rule (a rule family's body): the numbers that decide what it is. Each applies when
      // you let go and is one Undo step; numbers the family can't use are refused before they are sent.
      const family = b.generator ? familyOf(b.generator) : null;
      if (family && b.params) {
        const params = { ...b.params };
        section('rule', 'Rule', `${family.what} A rate keeps its place in its motion; any other number builds it afresh. Either way it is another object: what was learned about it is cleared.`);
        const apply = (next: Record<string, number>): boolean => {
          const problem = ruleProblem(family.id, next);
          if (problem) {
            toast(`Can’t: ${problem}.`, 'error');
            return false;
          }
          edit({ kind: 'rule', id: b.id, generator: family.id, params: next });
          return true;
        };
        const RATES = new Set(['omega1', 'omega2', 'w1', 'w2', 'w3', 'w4', 'K']);
        const cloud = family.id === 'shrinkingMaps';
        const words = (x: RuleNumber, v: number) =>
          /^m\d$/.test(x.key)
            ? `π/${v} · ${Math.round(180 / v)}°`
            : RATES.has(x.key)
              ? `${v.toFixed(3)} rad/s · a turn every ${turnTime(v)}`
              : x.key === 'period'
                ? `${v.toFixed(1)} s`
                : cloud && x.key === 'base'
                  ? (BASE_SHAPE_NAMES[v - 1] ?? String(v))
                  : cloud && /^twist\d$/.test(x.key)
                    ? `${v}°`
                    : cloud && x.key === 'midpoints'
                      ? v ? 'corners and edge midpoints' : 'corners only'
                      : cloud && x.key === 'ratio'
                        ? `${v.toFixed(2)} of the whole`
                        : x.whole
                          ? String(v)
                          : v.toFixed(2);
        // The sector's own object this body is: its ranges are shaded under the sliders.
        const sectorEntry = recipeEntryFor(SECTOR_01_RECIPE, family.id, params)?.entry;
        // A rate keeps its place in its motion (the motion edit); the family must still take it.
        const setRate = (x: RuleNumber, v: number): boolean => {
          const problem = ruleProblem(family.id, { ...params, [x.key]: v });
          if (problem) {
            toast(`Can’t: ${problem}.`, 'error');
            return false;
          }
          edit({ kind: 'motion', id: b.id, rates: { [x.key]: v } });
          return true;
        };
        for (const x of numbersInUse(family, params)) {
          if (family.id === 'mirrorShape' && x.key === 'off') {
            // One tick a mirror: the starting point sits off the ticked ones.
            const n = params.mirrors ?? 4;
            const boxes = Array.from({ length: n }, (_, i) => {
              const c = tip(el('input'), `Ticked: the starting point sits off mirror ${i + 1}, so each corner joins its image in it`);
              c.type = 'checkbox';
              c.checked = ((params.off >> i) & 1) === 1;
              return c;
            });
            for (const c of boxes)
              c.onchange = () => {
                const mask = boxes.reduce((m, box, i) => m + (box.checked ? 1 << i : 0), 0);
                if (!mask || !apply({ ...params, off: mask })) c.checked = !c.checked;
                if (!mask) toast('The starting point must sit off at least one mirror.', 'error');
              };
            row(rowName(x.label, x.what), ...boxes.map((c, i) => boxed(c, String(i + 1))));
            continue;
          }
          if (x.whole) {
            const pick = tip(el('select'), x.what);
            for (let v = x.min; v <= x.max; v += x.step) pick.append(new Option(words(x, v), String(v)));
            pick.value = String(params[x.key] ?? x.base);
            pick.onchange = () => {
              const next = { ...params, [x.key]: Number(pick.value) };
              // Fewer mirrors: the point can only sit off mirrors that are still there.
              if (x.key === 'mirrors') next.off = (next.off & ((1 << next.mirrors) - 1)) || 1;
              // More parts or rhythms: the numbers it didn't use before start at their defaults.
              for (const y of numbersInUse(family, next)) if (next[y.key] === undefined) next[y.key] = y.base;
              if (!apply(next)) pick.value = String(params[x.key]);
            };
            row(rowName(x.label, x.what), pick);
            continue;
          }
          const range = sectorEntry?.numbers[x.key];
          const drawn = Array.isArray(range) ? (range as readonly [number, number]) : null;
          const input = tip(
            el('input'),
            `${x.what}. Applied when you let go${x.rate ? ', keeping its place in its motion' : ''}.${drawn ? ` Shaded: what the sector draws for the ${sectorEntry!.label} (${drawn[0]} to ${drawn[1]}).` : ''}`,
          );
          input.type = 'range';
          Object.assign(input, { min: String(x.min), max: String(x.max), step: String(x.step), value: String(params[x.key] ?? x.base) });
          let slider: HTMLElement = input;
          if (drawn) {
            const track = el('span', 'lab-rate');
            const band = el('span', 'lab-rate-band');
            const pc = (v: number) => (100 * (v - x.min)) / (x.max - x.min);
            band.style.left = `${pc(drawn[0])}%`;
            band.style.width = `${Math.max(0.6, pc(drawn[1]) - pc(drawn[0]))}%`;
            track.append(input, band);
            slider = track;
          }
          const show = tip(el('span', 'v'), input.dataset.tip ?? '');
          show.textContent = words(x, Number(input.value));
          input.addEventListener('input', () => (show.textContent = words(x, Number(input.value))));
          input.addEventListener('change', () => {
            const v = Number((Math.round(Number(input.value) / x.step) * x.step).toFixed(6));
            if (!(x.rate ? setRate(x, v) : apply({ ...params, [x.key]: v }))) {
              input.value = String(params[x.key]);
              show.textContent = words(x, params[x.key]);
            }
          });
          row(rowName(x.label, input.dataset.tip ?? ''), slider, show);
        }
        if (family.id === 'triadFlow') {
          const d = params.dims ?? 4;
          const again = button(
            'Draw another',
            `A new triad flow with ${d} parts, drawn as the lab draws them: each triad’s numbers −2 to 2, each turning pair −1 to 1, each drive 0 to 12 (its pace kept). Most come to rest, lie flat or settle into a loop or a torus; Show hidden truth (View) shows what it makes. One Undo step.`,
          );
          again.onclick = () =>
            apply(drawNumbers({ label: 'drawn in the lab', family: 'triadFlow', weight: 0, radius: family.radius, numbers: triadNumbers(d, { ...TRIAD_DRAW, pace: params.pace ?? TRIAD_DRAW.pace }) }, forkRng('lab-draw', String(++labDraws))));
          row(again);
        }
        if (cloud) {
          const d = params.dims ?? 4;
          // The sector's own reach in 4D and 5D; elsewhere the lab's wider one.
          const reach = d === 4 || d === 5 ? CLOUD_REACH[d] : CLOUD_DRAW;
          const again = button(
            'Draw another',
            `A new cloud in ${d} dimensions, drawn as ${d === 4 || d === 5 ? 'the sector draws them' : 'the lab draws them'}: a simplex or a cross, each part ${reach.ratio[0]} to ${reach.ratio[1]} the size, twisted ${reach.twist[0]} to ${reach.twist[1]}° in steps of 15 (its spins kept). Show hidden truth (View) shows whether its parts can stand apart. One Undo step.`,
          );
          again.onclick = () =>
            apply(drawNumbers({ label: 'drawn in the lab', family: 'shrinkingMaps', weight: 0, radius: family.radius, numbers: cloudNumbers(d, reach, { omega1: params.omega1 ?? 0.27, omega2: params.omega2 ?? 0.19 }) }, forkRng('lab-draw', String(++labDraws))));
          row(again);
        }
        row(tip(el('span', 'lab-note', ruleLabel(family.id, params)), 'What this rule makes with these numbers. Show hidden truth (View) shows what perfect instruments read from it.'));
      }

      // ---- its size: weight = mass scale × size³ × the energy of its motion, so a factor on weight
      // is a cube root on size (its apparent size follows, as the game keeps the two together)
      section('shape', 'Size', 'Its size, which its weight follows (weight = mass scale × size³ × the energy of its motion; its rates are in Rule)');
      row(el('span', 'lab-note', 'Changing it makes it another object: what was learned about it is cleared, and ships working it are released.'));
      const sIn = tip(el('input'), 'Its hidden size, against its standard size (weight ×0.1 to ×10, since weight goes as size³); its apparent size follows. Applied when you let go.');
      sIn.type = 'range';
      Object.assign(sIn, { min: '-1', max: '1', step: '0.01', value: '0' });
      const sShow = tip(el('span', 'v lab-sel-size'), sIn.dataset.tip ?? '');
      row(rowName('Size', sIn.dataset.tip ?? ''), sIn, sShow);
      sizeIn = sIn;
      sizeShow = sShow;

      const sizeLine = (a: LabBody, factor: number) => {
        const size = (a.size ?? a.radius) * Math.cbrt(factor / (factorOf(a) ?? factor));
        return `${fmt(size, 1)} (×${fmt(Math.cbrt(factor), 2)} standard) · weighs ${fmt((a.mass * factor) / (factorOf(a) ?? factor))}`;
      };
      sIn.addEventListener('input', () => {
        const a = this.now(b.id);
        if (!a) return;
        sizing = true;
        sShow.textContent = sizeLine(a, 10 ** Number(sIn.value));
      });
      sIn.addEventListener('change', () => {
        sizing = false;
        const a = this.now(b.id);
        const was = factorOf(a);
        if (!a || was === null) return;
        const k = Math.cbrt(10 ** Number(sIn.value) / was);
        const r3 = (x: number) => Math.round(x * 1000) / 1000;
        edit({ kind: 'resize', id: b.id, size: r3((a.size ?? a.radius) * k), radius: r3(a.radius * k) });
      });
      const refreshSize = (a: LabBody) => {
        const factor = factorOf(a);
        if (sizing || factor === null || !sizeIn || !sizeShow) return;
        sizeIn.value = String(Math.log10(factor));
        sizeShow.textContent = sizeLine(a, factor);
      };
      // ---- its clock: how long it lasts before it fades, as sightings do in the game
      section('clock', 'Clock', 'How long it lasts before it fades, as sightings do in the game');
      const forever = tip(el('input'), 'Ticked: it lasts (as hand-placed sightings do). Unticked: it fades when the minutes beside run out, and its ships are released');
      forever.type = 'checkbox';
      const minutes = tip(el('input'), 'Minutes left on its clock (it runs slower while ships work on it, as in the game); Enter applies');
      minutes.type = 'number';
      Object.assign(minutes, { min: '0.05', step: '0.1' });
      row(boxed(forever, 'lasts forever'), beside('or', minutes), minutes, beside('min left', minutes));
      forever.onchange = () => edit({ kind: 'clock', id: b.id, seconds: forever.checked ? null : Math.round((Number(minutes.value) > 0 ? Number(minutes.value) : 5) * 600) / 10 });
      minutes.onchange = () => {
        const m = Number(minutes.value);
        if (m > 0) edit({ kind: 'clock', id: b.id, seconds: Math.round(m * 600) / 10 });
      };
      showClock = (a) => {
        forever.checked = a.life === undefined;
        if (document.activeElement !== minutes) minutes.value = a.life === undefined ? '' : (a.life / 60).toFixed(2);
      };
      this.refresh = (s, a, sphere) => {
        readout.textContent = describe(s, a, sphere);
        showPos(a.pos);
        showVel?.(a.vel);
        showAbout(s, a);
        refreshSize(a);
        showClock?.(a);
        showLayer?.(a);
        showPair?.(s, a);
        footer(a);
      };
    } else {
      row(el('span', 'lab-note', 'Kind, rule, velocity, Push, Stop, Orbit, size and the clock are for anomalies: a ship with no orders uses its engines to hold still.'));
      into = body;
      this.refresh = (s, a, sphere) => {
        readout.textContent = describe(s, a, sphere);
        showPos(a.pos);
        const n = controls.selection.size;
        many.textContent = n > 1 ? `1 of ${n} selected ships · Remove takes them all` : '';
        footer(a);
      };
    }

    // ---- its field of pull, and taking it out
    into = body;
    const sphereOn = tip(el('input'), () => (this.deps.everySphere() ? 'Every body has a field: untick every body (View) to choose' : `Keep a field of pull round ${b.label}, as well as round the selected body (the Bodies panel's tick)`));
    sphereOn.type = 'checkbox';
    sphereOn.onchange = () => this.deps.setSphere(b.id, sphereOn.checked);
    const remove = button('Remove', 'Take it out of the world (with every selected ship); Undo brings it back');
    remove.onclick = () => {
      const ids = new Set([...controls.selection, ...(controls.selectedAnomaly ? [controls.selectedAnomaly] : [])]);
      if (ids.size) edit({ kind: 'remove', ids: [...ids] });
    };
    const foot = row(boxed(sphereOn, 'field round this body'), remove);
    foot.classList.add('lab-sel-foot');
    const footer = (a: LabBody) => {
      const every = this.deps.everySphere();
      sphereOn.checked = every || this.deps.sphere(a.id);
      sphereOn.disabled = every;
    };
  }
}
