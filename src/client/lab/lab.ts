import * as THREE from 'three';
import { SECTOR_01_RECIPE } from '../../content/recipes';
import { LAWS_01 } from '../../content/sector01';
import { ENERGY } from '../../sim/economy';
import { KINDS, KIND_LIST } from '../../sim/kinds';
import { RIM } from '../../sim/physics';
import { baseNumbers } from '../../sim/recipe';
import { type LabEdit, type LabOp, type LabState, type LabTotal, type LabTruth, type LayerView, type Scenario, type ScenarioLaws } from '../../shared/lab';
import { goneFromSpace, type ClientMessage, type ServerMessage, type UnitKind, type Vec3 } from '../../shared/protocol';
import { TICK_HZ } from '../../shared/version';
import type { Controls } from '../input/controls';
import type { GameView } from '../render/scene';
import type { ClientStore } from '../store';
import { BELOW_BAR, EDGE, GAP } from '../ui/framework/layout';
import { button as tipButton, tip } from '../ui/framework/tooltips';
import type { Hud } from '../ui/hud';
import { BodiesPanel } from './bodies';
import { FieldView } from './fieldView';
import { fmt as fmtSmall } from './fmt';
import { NullspaceSphere } from './nullspace';
import { RULE_FAMILIES, familyOf, ruleDefaults } from '../../sim/ruleFamilies';
import { scatter } from './scatter';
import { SelectedPanel } from './selected';
import { SpawnControls } from './spawn';
import { TOUR } from './tour';

// The force lab (dev only, ?lab): any anomaly, ship or law, placed by hand, with the hidden truth
// on show. Scenarios are files in lab/scenarios, saved through the dev server, and each one also
// runs as a test. A guided tour walks through them. Nothing here is ever part of the built game.
// How to use it: lab/README.md.

export interface LabDeps {
  send(m: ClientMessage): void;
  onMessage(cb: (m: ServerMessage) => void): void;
  store: ClientStore;
  view: GameView;
  hud: Hud;
  controls: Controls;
  setSpeed(speed: number): void;
}

const API = '/__lab/scenarios';
/** How many edits Undo can step back through. */
const HISTORY = 20;
/** Every kind, for the add list (build order step 11c, Part 1). */
const SHIPS: readonly UnitKind[] = KIND_LIST;
const fmt = (x: number, d = 2) => (Math.abs(x) >= 1000 ? x.toExponential(2) : x.toFixed(d));
const len = (v: Vec3) => Math.hypot(v[0], v[1], v[2]);

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

export function startLab(deps: LabDeps): void {
  const { send, store, view, hud, controls } = deps;
  const lab = (op: LabOp) => send({ kind: 'lab', op });
  const panel = hud.panels.register({
    id: 'lab', title: 'Force lab', kind: 'panel', className: 'lab', min: { w: 280, h: 200 },
    tip: 'Dev only: the whole lab world, and the hidden truth (masses, pulls). No lab world is saved to the browser. Guide: lab/README.md.',
    // First run: on the left, beside Fleet (as wide as the Fleet panel starts).
    defaults: (vp) => ({ x: EDGE + Math.min(236, vp.w * 0.3) + GAP, y: BELOW_BAR, w: 340, h: 0 }),
  });
  const field = new FieldView(view.scene);
  const nullSphere = new NullspaceSphere(view.scene);
  let current: Scenario | null = null;
  let latest: LabState | null = null;
  let counter = 0;

  // ---- the panel: a status at the top, then sections that fold (each remembered with the layout)
  const body = panel.body;
  body.innerHTML = '';
  const button = (text: string, what: string) => tipButton('action', text, what);
  /** Where the next rows go: the panel's body, or the section being filled. */
  let into: HTMLElement = body;
  const row = (...kids: (HTMLElement | string)[]) => {
    const r = el('div', 'lab-row');
    r.append(...kids);
    into.append(r);
    return r;
  };
  /** A section that folds, in `parent` (the panel's body unless nested); the rows that follow go into it. */
  const section = (key: string, title: string, what: string, folded = false, parent: HTMLElement = body) => {
    const s = panel.section(key, title, { folded, tip: what });
    parent.append(s.el);
    into = s.body;
    return s;
  };
  /** A row's name, with a tip saying what the row is for. */
  const rowName = (text: string, what: string) => tip(el('label', '', text), what);
  /** A checkbox and its words as one control: hovering the words shows its tip, and clicking them ticks it. */
  const boxed = (input: HTMLInputElement, words: string) => {
    const l = tip(el('label', 'lab-check'), input.dataset.tip ?? '');
    l.append(input, words);
    return l;
  };
  /** Words beside a control, carrying its tip. */
  const beside = (text: string, of: HTMLElement) => tip(el('span', '', text), of.dataset.tip ?? '');
  const caption = el('div', 'lab-caption');
  caption.hidden = true;
  body.append(caption);
  // The status: whether the computer keeps up, the tick, the bodies and the laws, the gravity view.
  const status = tip(el('pre', 'lab-status'), 'The lab world now: its tick, how many bodies, its laws, and the fields of pull shown');
  body.append(status);

  const tourBtn = button('Guided tour', 'Walk through the scenarios, one stop at a time, with a caption saying what to watch');
  const frameBtn = button('Frame all', 'Point the camera at everything in this world');
  const bodiesBtn = button('Bodies', 'Show or hide the Bodies panel: every body, its kind, weight and speed');
  const selectedBtn = button('Selected', 'Show or hide the Selected panel: the selected body’s truth, and the changes you can make to it');
  row(tourBtn, frameBtn, selectedBtn, bodiesBtn);

  section('scenario', 'Scenario', 'Load a ready-made world, save this one, or undo an edit');
  const pick = tip(el('select'), 'The scenarios in lab/scenarios');
  const loadBtn = button('Load', 'Load this scenario: a new world (Undo goes back to the world before)');
  row(rowName('Scenario', 'Ready-made worlds in lab/scenarios: pick one, then Load it'), pick, loadBtn);
  const note = el('div', 'lab-note');
  into.append(note);
  const nameIn = tip(el('input'), 'Lowercase letters, digits and dashes');
  nameIn.type = 'text';
  nameIn.placeholder = 'name-to-save-as';
  const saveBtn = button('Save as', 'Save the world as it stands now to lab/scenarios/<name>.json (it runs as a test too)');
  row(nameIn, saveBtn);
  const undoBtn = button('Undo', `Go back to the world before the last edit or load (up to ${HISTORY})`);
  const clearBtn = button('Clear', 'Remove every anomaly and ship (Undo brings them back)');
  row(undoBtn, clearBtn);

  section('time', 'Time', 'Step the world on. Pause and the speeds, the lab’s own 16× and 32× too, are in the top bar');
  const step1 = button('Step 1 tick', 'Run one tick (0.1 s)');
  const step10 = button('Step 1 s', 'Run one second (10 ticks)');
  row(rowName('Step', 'Run the world on by one tick or one second (pause first, in the top bar)'), step1, step10);

  const lawsSec = section('laws', 'Laws', 'This world’s laws, live: gravity’s strength, how much motion weighs, light speed', true);
  const slider = (label: string, what: string, min: number, max: number, step: number, show: (v: number) => string) => {
    const input = tip(el('input'), what);
    input.type = 'range';
    Object.assign(input, { min: String(min), max: String(max), step: String(step) });
    const v = el('span', 'v');
    row(rowName(label, what), input, tip(v, what));
    return { input, set: (x: number) => ((input.value = String(x)), (v.textContent = show(x))), show: () => (v.textContent = show(Number(input.value))) };
  };
  const gS = slider('G', 'Gravity’s strength, live', 0, 5, 0.01, (x) => fmt(x));
  const mS = slider('Mass scale', 'How much an anomaly’s motion energy weighs, for all of them at once, live', -3, 2, 0.01, (x) => fmt(10 ** x, 3));
  const cS = slider('Light speed', `Light speed, live (the game’s is ${LAWS_01.c} u/s). Lowering it past anything faster slows that to 0.99 of it`, 1, 4, 0.01, (x) => `${fmt(10 ** x, 0)} u/s`);
  const noLight = tip(el('input'), `Ticked: Newton’s motion, with no light-speed effects at all (the game has light speed ${LAWS_01.c})`);
  noLight.type = 'checkbox';
  row(el('label', '', ''), boxed(noLight, 'no light-speed effects (Newton’s motion)'));
  // Build order step 9: the second layer, Nullspace, and how the two layers act on each other.
  const nullOn = tip(el('input'), 'Ticked: the two layers act on each other, by the push below. Unticked: nothing passes between Realspace and Nullspace (the push is 0); every body stays, so you can tick it again and compare');
  nullOn.type = 'checkbox';
  nullOn.checked = true;
  row(rowName('Nullspace', 'The hidden second layer: the same space again, whose sightings push ours where ours pull (lab only, build order step 9)'), boxed(nullOn, 'acts on Realspace'));
  const xS = slider(
    'Push between layers',
    'How a body in one layer moves one in the other, against the pull within a layer: −1 (the default) a push as strong as that pull, 0 nothing, +1 a pull as within a layer. Live; with Nullspace unticked it is 0',
    -1, 1, 0.05,
    (x) => (x === 0 ? '0 · none' : `${x > 0 ? '+' : '−'}${Math.abs(x).toFixed(2)} · ${x > 0 ? 'pull' : 'push'}`),
  );
  const eS = slider(
    'Edge',
    'Where the galaxy’s rim begins, from the centre: past it a steep hill, the same for every weight, turns back whatever coasts out slower than the escape speed and lets the rest leave for good. The lab draws it; the game never shows it. Moving it is an edit (Undo takes it back); bodies already past its new shell stay there',
    Math.log10(200), Math.log10(20000), 0.01,
    (x) => `${Math.round(10 ** x).toLocaleString('en-US')} u`,
  );
  // Build order step 10a: the rim past the edge.
  const rS = slider('Escape speed', `The speed that just leaves past the edge, where the rim is deepest (the game’s is ${RIM.escape} u/s). Slower turns back; faster leaves the galaxy for good. Under a lower light speed it is held just below light`, 5, 99, 0.5, (x) => `${fmt(x, 1)} u/s`);
  const wS = slider('Rim thickness', `How thick the rim’s climb is (the game’s is ${RIM.width} u). Thin, its pull beats every engine, so no ship climbs out; thicker is gentler, and engines can`, Math.log10(2), Math.log10(500), 0.01, (x) => `${fmt(10 ** x, 0)} u`);
  const thinOn = tip(el('input'), `Ticked: the rim has its thin places, ${RIM.lobes} directions from the seed, ${Math.round(RIM.cut * 100)}% shallower at their centres (an escape speed of 32 there in the game). Unticked: as deep all round`);
  thinOn.type = 'checkbox';
  row(rowName('Thin places', 'Directions where the rim is shallower, so slower bodies leave there. Hidden in the game'), boxed(thinOn, 'shallower in some directions'));
  const relNote = el('div', 'lab-note', 'Light speed: nothing with weight reaches it; clocks run slow deep in a pull and moving fast; spinning shapes drag what passes. No light delay yet, so this is partial physics.');
  into.append(relNote);

  // The economy (build order step 11a): set the Mothership's store and the research points, turning
  // the economy on for this world (charges are then drawn from the store, as in the game).
  section('stores', 'Stores', 'The Mothership’s store and the research points: set them to test the economy. Setting them turns it on for this world', true);
  const storeIn = (form: 'spin' | 'rhythm' | 'heat') => {
    const input = tip(el('input', 'lab-store'), `${form}, 0 to ${ENERGY.capacity[form].toLocaleString('en-US')}`);
    input.type = 'number';
    input.min = '0';
    input.max = String(ENERGY.capacity[form]);
    input.step = form === 'heat' ? '10000' : '100';
    input.value = String(ENERGY.start[form]);
    row(rowName(form[0].toUpperCase() + form.slice(1), `The store's ${form}`), input);
    return input;
  };
  const spinIn = storeIn('spin'), rhythmIn = storeIn('rhythm'), heatIn = storeIn('heat');
  const setStores = button('Set store', 'Set the first Mothership’s store to these amounts (within its limits), turning the economy on');
  const gameStart = button('Game’s start', 'Fill in the store a new game starts with');
  gameStart.onclick = () => ((spinIn.value = String(ENERGY.start.spin)), (rhythmIn.value = String(ENERGY.start.rhythm)), (heatIn.value = String(ENERGY.start.heat)));
  setStores.onclick = () => {
    const ms = store.latest?.units.find((u) => KINDS[u.kind].home);
    if (!ms) return hud.toast('There is no Mothership in this world: add one first.', 'error');
    edit({ kind: 'stores', unitId: ms.id, stores: { spin: Number(spinIn.value), rhythm: Number(rhythmIn.value), heat: Number(heatIn.value) } });
  };
  row(setStores, gameStart);
  const pointsIn = tip(el('input', 'lab-store'), 'Research points so far');
  pointsIn.type = 'number';
  pointsIn.min = '0';
  pointsIn.value = '0';
  const setPoints = button('Set points', 'Set the research points so far');
  setPoints.onclick = () => edit({ kind: 'research', points: Number(pointsIn.value) });
  row(rowName('Research', 'Research points so far'), pointsIn, setPoints);

  const addSec = section('add', 'Add', 'Put new bodies into the world: by hand, at random, or as the game spawns them');
  const addPick = tip(el('select'), 'Any object the sector draws (at the middle of its ranges), any rule family (a rule whose numbers decide the shape), or any ship');
  for (const [i, e] of SECTOR_01_RECIPE.entries()) addPick.append(new Option(`${e.label} · sector`, 'a' + i));
  for (const fam of RULE_FAMILIES) addPick.append(new Option(`rule: ${fam.label}`, 'f' + fam.id));
  for (const k of SHIPS) addPick.append(new Option(`ship: ${k}`, 's' + k));
  const addBtn = button('Place…', 'Aim where it goes as you aim a 3D move: hold {pmod:movePreview} and move the mouse for height (or turn the wheel), left-click to drop it at rest, right-click to cancel');
  row(addPick, addBtn);
  const addLayer = tip(el('select'), 'The layer a sighting placed goes into: Realspace, ours, or Nullspace, the hidden second layer, whose sightings push ours where ours pull. Ships are always in Realspace');
  addLayer.append(new Option('Realspace', 'real'), new Option('Nullspace', 'null'));
  const addNeg = tip(el('input'), 'Ticked: a sighting placed weighs minus what its motion gives: it pushes what it would pull, and still falls as everything does (lab only)');
  addNeg.type = 'checkbox';
  row(rowName('placed in', 'For a sighting placed: its layer, and whether its weight is negative'), addLayer, boxed(addNeg, 'negative weight'));
  /** A sighting placed: its layer and sign, as picked. */
  const placedAs = () => ({ ...(addLayer.value === 'null' ? { layer: 'null' as const } : {}), ...(addNeg.checked ? { negative: true as const } : {}) });
  const placedWords = () => `${addLayer.value === 'null' ? ' in Nullspace' : ''}${addNeg.checked ? ', weight negative' : ''}`;
  const scatterSec = section('scatter', 'Scatter', 'Random objects from the sector’s recipe, of varied weights, through the whole sector', true, addSec.body);
  const num = (value: string, min: string, max: string, step: string, what: string) => {
    const input = tip(el('input'), what);
    input.type = 'number';
    Object.assign(input, { value, min, max, step });
    return input;
  };
  const scN = num('12', '1', '60', '1', 'How many objects to scatter');
  const scLo = num('0.5', '0.01', '100', '0.1', 'The lightest, against its standard size');
  const scHi = num('4', '0.01', '100', '0.1', 'The heaviest, against its standard size');
  row(rowName('How many', 'How many random objects from the sector’s recipe, and how heavy against their standard size'), scN, beside('weighing ×', scLo), scLo, beside('to ×', scHi), scHi);
  const scSeed = tip(el('input'), 'The seed: the same seed always gives the same scatter');
  scSeed.type = 'text';
  scSeed.value = 'scatter-1';
  const scDrift = tip(el('input'), 'Ticked: each drifts slowly (0.5–1 u/s, as sightings arrive in the game); else at rest');
  scDrift.type = 'checkbox';
  const scatterBtn = button('Scatter', 'Add random objects from the sector’s recipe, of varied weights, through the whole sector, clear of everything (Clear first to start empty; Undo takes them back)');
  row(rowName('seed', scSeed.dataset.tip ?? ''), scSeed, boxed(scDrift, 'drifting'), scatterBtn);
  const scatterSummary = () => scatterSec.setSummary(`${scN.value} · ×${scLo.value} to ×${scHi.value} · ${scSeed.value}${scDrift.checked ? ' · drifting' : ''}`);
  for (const i of [scN, scLo, scHi, scSeed, scDrift]) i.addEventListener('input', scatterSummary);
  scatterSummary();
  into = addSec.body;
  // Sightings that come and go: the lab's spawner and its settings (src/client/lab/spawn.ts).
  const spawn = new SpawnControls({
    panel,
    parent: addSec.body,
    edit: (e) => edit(e),
    toast: (t, k) => hud.toast(t, k),
    lightSpeed: () => latest?.laws.c ?? Infinity,
    edge: () => latest?.edge ?? 3500,
  });

  const viewSec = section('view', 'View', 'What is drawn: the layers, gravity made visible, the hidden truth and the totals. Nothing here changes the world');
  const layerPick = tip(el('select'), 'Which sightings are drawn: Realspace as the game shows it (no Nullspace sightings, no lab marks), Nullspace alone, or both (Nullspace sightings as ghosts in their own colour, negative weights tinted, and a faint sphere where Nullspace’s sightings will spawn). It only draws: the world, the Bodies panel and the truth are untouched');
  layerPick.append(new Option('Realspace (as the game shows it)', 'real'), new Option('Nullspace', 'null'), new Option('both', 'both'));
  layerPick.value = 'both';
  row(rowName('Layers', layerPick.dataset.tip ?? ''), layerPick);
  /** Whether the first galaxy is in view: the lab's drawings are in its frame (a scenario with a second galaxy). */
  const home = () => store.galaxyInView === store.sectorId;
  /** Nullspace's sphere: while Nullspace is in view, in a world that has a Nullspace sighting (or in the Nullspace view). */
  const showSphere = () => {
    const shown = layerPick.value as LayerView;
    const any = (latest?.bodies ?? []).some((b) => b.layer === 'null');
    // At Nullspace's own spawn zone once its spawner has one (build order step 9), else the sector's.
    nullSphere.set(home() && (shown === 'null' || (shown === 'both' && any)), latest?.spawn?.nullspace?.radius ?? latest?.spawn?.radius ?? current?.radius ?? 1400);
  };
  layerPick.onchange = () => {
    lab({ type: 'layerView', show: layerPick.value as LayerView });
    showSphere();
  };
  const fieldOn = tip(el('input'), 'Arrows spread evenly round the selected body, and round any ticked in the Bodies panel: the pull at each point of everything else, scaled to the strongest of them (the status gives it). Each arrow is what a Realspace body would feel there, as a ship does, so round a Nullspace sighting they point away. It only draws: the world is untouched');
  fieldOn.type = 'checkbox';
  const pathsOn = tip(el('input'), 'Where every body would coast in the next 60 s with engines off');
  pathsOn.type = 'checkbox';
  row(rowName('Gravity view', 'Gravity made visible: fields of arrows showing the pull round bodies, and the paths everything would coast along'), boxed(fieldOn, 'field of pull'), boxed(pathsOn, 'free-fall paths (60 s)'));
  const sphereSize = tip(el('input'), 'How far out the arrows sit, against the body’s own radius (at least 30 units): each arrow is the real pull at its point, so farther out shows the field farther out');
  sphereSize.type = 'number';
  Object.assign(sphereSize, { min: '1.2', max: '20', step: '0.5', value: '3' });
  const ownOn = tip(el('input'), 'Add the body’s own pull (then the arrows mostly point straight in)');
  ownOn.type = 'checkbox';
  const tidesOn = tip(el('input'), 'Tides: take away what the rest pull at the body’s centre, leaving the stretch along the line to a heavy neighbour and the squeeze across it');
  tidesOn.type = 'checkbox';
  const everyOn = tip(el('input'), 'A field round every body, not just the selected one and those ticked in the Bodies panel');
  everyOn.type = 'checkbox';
  const sameOn = tip(el('input'), 'With several fields: one scale for all, so arrow lengths compare from field to field (else each is scaled to its own strongest arrow)');
  sameOn.type = 'checkbox';
  row(rowName('distance ×', sphereSize.dataset.tip ?? ''), sphereSize, boxed(ownOn, 'own pull'), boxed(tidesOn, 'tides'));
  row(el('label', '', ''), boxed(everyOn, 'every body'), boxed(sameOn, 'same scale'));
  /** Bodies with a field of pull kept round them (ticked in the Bodies panel), besides the selected one. */
  const kept = new Set<string>();
  const truthOn = tip(el('input'), 'Show each sighting’s hidden truth in its panel and on its plate: what perfect instruments would record now, and what the rules make of it. Marked as lab truth, never a discovery.');
  truthOn.type = 'checkbox';
  row(rowName('Hidden truth', 'Show what each sighting truly is, beyond what the ships have earned: lab only, never a discovery'), boxed(truthOn, 'panels, plates and holograms'));
  const totalsWhat =
    'The sightings’ momentum and energy (their motion, the pulls between them, the heat in their own motion, their height on the rim, and what sightings that left the galaxy carried off): Realspace’s, Nullspace’s, and together, with the pulls between the layers. Each drift is counted from the last load, edit or change of laws, or a sighting arriving or fading, and set against how much changes hands. While the layers act on each other, each layer alone is not kept (the push hands momentum and energy across); together is. Ships are left out: they fly by thrust, which keeps neither';
  const totalsSec = section('totals', 'Totals', totalsWhat, true, viewSec.body);
  const totalsOut = tip(el('pre', 'lab-readout'), totalsWhat);
  into.append(totalsOut);
  into = body;

  // ---- laws: the scenario's as loaded, each one changed only when its own slider moves (the
  // sliders round to their steps, so reading all three back would nudge the others on every edit)
  const lawsNow = (): ScenarioLaws => ({ G: Number(gS.input.value), massScale: 10 ** Number(mS.input.value), c: noLight.checked ? null : 10 ** Number(cS.input.value) });
  let laws: ScenarioLaws = lawsNow();
  const setLaw = (part: Partial<ScenarioLaws>) => {
    laws = { ...laws, ...part };
    lawsSec.setSummary(lawsLine(laws, shownEdge));
    lab({ type: 'laws', laws: part });
  };
  const showLaws = (l: ScenarioLaws) => {
    lawsSec.setSummary(lawsLine(l, shownEdge));
    gS.set(l.G);
    mS.set(Math.log10(Math.max(l.massScale, 1e-3)));
    noLight.checked = l.c === null;
    cS.set(Math.log10(l.c ?? LAWS_01.c));
    relNote.hidden = l.c === null;
    // A push of 0 is Nullspace unticked; the slider keeps the push it would go back to.
    const cross = l.cross ?? -1;
    nullOn.checked = cross !== 0;
    xS.set(cross !== 0 ? cross : Number(xS.input.value) || -1);
  };
  gS.input.addEventListener('input', () => (gS.show(), setLaw({ G: lawsNow().G })));
  mS.input.addEventListener('input', () => (mS.show(), setLaw({ massScale: lawsNow().massScale })));
  cS.input.addEventListener('input', () => (cS.show(), setLaw({ c: lawsNow().c })));
  noLight.addEventListener('change', () => ((relNote.hidden = noLight.checked), setLaw({ c: lawsNow().c })));
  // The push between layers: the slider's while Nullspace is ticked, 0 while it isn't.
  const crossNow = () => (nullOn.checked ? Number(xS.input.value) : 0);
  xS.input.addEventListener('input', () => (xS.show(), nullOn.checked && setLaw({ cross: crossNow() })));
  nullOn.addEventListener('change', () => setLaw({ cross: crossNow() }));
  // The edge moves on release, as one edit (Undo goes back to the edge before).
  let shownEdge: number | null = null;
  // A world's welcome never says where its rim is (the game hides it), and drawing its layout wipes
  // the border: draw the lab's again (a scenario whose edge matches the last one's sends no new one).
  store.on((e) => {
    if ((e.type !== 'welcome' && e.type !== 'view') || shownEdge === null) return;
    view.setEdge(shownEdge);
    if (store.layout) store.layout = { ...store.layout, edge: shownEdge };
  });
  eS.input.addEventListener('input', () => eS.show());
  eS.input.addEventListener('change', () => edit({ kind: 'edge', radius: Math.round(10 ** Number(eS.input.value)) }));
  // The rim's settings change on release, each one edit.
  let shownRim = '';
  rS.input.addEventListener('input', () => rS.show());
  rS.input.addEventListener('change', () => edit({ kind: 'rim', escape: Number(rS.input.value) }));
  wS.input.addEventListener('input', () => wS.show());
  wS.input.addEventListener('change', () => edit({ kind: 'rim', width: Math.round(10 ** Number(wS.input.value) * 10) / 10 }));
  thinOn.addEventListener('change', () => edit({ kind: 'rim', thin: thinOn.checked }));

  // ---- framing: on each scenario loaded, and on request (an edit leaves the camera where it is)
  const frame = (distance?: number) => {
    const s = store.latest;
    if (!s) return;
    const pts: { p: Vec3; r: number }[] = [
      ...s.units.map((u) => ({ p: u.pos, r: 10 })),
      ...s.anomalies.filter((a) => !goneFromSpace(a)).map((a) => ({ p: a.pos, r: a.radius })),
    ];
    if (!pts.length) return;
    const c = pts.reduce<Vec3>((m, x) => [m[0] + x.p[0] / pts.length, m[1] + x.p[1] / pts.length, m[2] + x.p[2] / pts.length], [0, 0, 0]);
    const extent = Math.max(...pts.map((x) => len([x.p[0] - c[0], x.p[1] - c[1], x.p[2] - c[2]]) + x.r));
    view.rig.focus(new THREE.Vector3(...c), distance ?? Math.min(4000, Math.max(140, extent * 2.4)), null, 'lab frame');
  };
  frameBtn.onclick = () => frame();
  const resynced = () =>
    new Promise<void>((resolve) => {
      const off = store.on((e) => {
        if (e.type !== 'resync') return;
        off();
        resolve();
      });
    });
  let reframe = true;
  store.on((e) => {
    if (e.type !== 'resync' || !reframe) return;
    reframe = false;
    frame();
  });

  // ---- scenarios
  const list = async (select?: string) => {
    const names = (await (await fetch(API)).json()) as string[];
    pick.innerHTML = '';
    for (const n of names) pick.append(new Option(n, n));
    if (select && names.includes(select)) pick.value = select;
    return names;
  };
  // Undo: the world as it stood before each edit or load, newest last. The host builds it; its ops
  // run in order, so a snapshot asked for just before an edit is the world before that edit.
  const history: Scenario[] = [];
  const remember = () => {
    if (current) lab({ type: 'scenario', purpose: 'undo' });
  };
  let saving: ((s: Scenario) => void) | null = null;
  deps.onMessage((m) => {
    if (m.kind !== 'labScenario') return;
    const s: Scenario = { ...m.scenario, name: current?.name ?? m.scenario.name, ...(current?.note ? { note: current.note } : {}) };
    if (m.purpose === 'save') {
      saving?.(s);
      saving = null;
      return;
    }
    history.push(s);
    if (history.length > HISTORY) history.shift();
    undoBtn.disabled = false;
  });
  undoBtn.disabled = true;
  const load = (s: Scenario) => {
    current = JSON.parse(JSON.stringify(s)) as Scenario;
    laws = { ...s.laws };
    showLaws(s.laws);
    note.textContent = s.note ?? '';
    if ([...pick.options].some((o) => o.value === s.name)) pick.value = s.name;
    lab({ type: 'load', scenario: s });
  };
  const fetchAndLoad = async (name: string, keep = false) => {
    if (keep) remember();
    reframe = true;
    const done = resynced();
    load((await (await fetch(`${API}/${name}`)).json()) as Scenario);
    await done;
  };
  /** The world as it stands, from the host. */
  const asItStands = () =>
    new Promise<Scenario>((resolve) => {
      saving = resolve;
      lab({ type: 'scenario', purpose: 'save' });
    });
  loadBtn.onclick = () => void fetchAndLoad(pick.value, true);
  saveBtn.onclick = async () => {
    const name = nameIn.value.trim();
    if (!current || !name) return hud.toast('Give the scenario a name to save it as.', 'error');
    // Things as they stand: a scenario's own orders and checks belong to its start, not to now.
    // Positions and speeds to 6 places, for a readable file.
    const r6 = (v: Vec3) => v.map((x) => Math.round(x * 1e6) / 1e6) as Vec3;
    const all = await asItStands();
    const s: Scenario = {
      ...all,
      anomalies: all.anomalies.map((a) => ({ ...a, pos: r6(a.pos), ...(a.vel ? { vel: r6(a.vel) } : {}) })),
      units: all.units.map((u) => ({ ...u, pos: r6(u.pos), ...(u.vel ? { vel: r6(u.vel) } : {}) })),
      ticks: 300,
    };
    const r = await fetch(`${API}/${encodeURIComponent(name)}`, { method: 'POST', body: JSON.stringify({ ...s, name }) });
    const out = (await r.json()) as { ok?: boolean; error?: string };
    if (!r.ok) return hud.toast(`Not saved: ${out.error ?? r.status}`, 'error');
    hud.toast(`Saved lab/scenarios/${name}.json (it runs as a test too).`);
    await list(name);
  };

  // ---- time (pause and the speeds, the lab's own too, are in the top bar)
  const setSpeed = (speed: number) => deps.setSpeed(speed);
  step1.onclick = () => lab({ type: 'step', ticks: 1 });
  step10.onclick = () => lab({ type: 'step', ticks: 10 });

  // ---- editing: each edit changes the running world and the clock runs on (Undo keeps the world
  // as it stood before each one)
  const edit = (e: LabEdit) => {
    if (!current) return;
    remember();
    lab({ type: 'edit', edit: e });
    // Its weight or its layer changed: its truth is asked for again.
    if (e.kind === 'sign' || e.kind === 'layer') forgetTruth(e.id);
  };
  /** Undo rebuilds the world as it stood; the camera stays where it is. */
  let keepCamera: { target: THREE.Vector3; distance: number; yaw: number; pitch: number } | null = null;
  undoBtn.onclick = () => {
    const s = history.pop();
    undoBtn.disabled = history.length === 0;
    if (!s) return hud.toast('Nothing to undo.', 'error');
    const r = view.rig;
    keepCamera = { target: r.target.clone(), distance: r.distance, yaw: r.yaw, pitch: r.pitch };
    load(s);
  };
  store.on((e) => {
    if (e.type !== 'resync' || !keepCamera) return;
    view.rig.set(keepCamera.target, keepCamera.distance, keepCamera.yaw, keepCamera.pitch);
    keepCamera = null;
  });
  /** Bodies as the lab's truth has them now. */
  const anomaliesNow = () => (latest?.bodies ?? []).filter((b) => b.kind === 'anomaly');
  const shipsNow = () => (latest?.bodies ?? []).filter((b) => b.kind !== 'anomaly');
  /** Every id in the world, a sighting that has faded or left included (the world keeps those). */
  const takenIds = () => new Set([...(latest?.bodies ?? []).map((b) => b.id), ...(store.latest?.anomalies ?? []).map((a) => a.id)]);
  scatterBtn.onclick = () => {
    const count = Math.round(Number(scN.value));
    const lightest = Number(scLo.value), heaviest = Number(scHi.value);
    if (!(count >= 1 && lightest > 0 && heaviest >= lightest)) return hud.toast('Scatter needs a count of at least 1 and a weight range from a lightest above 0 to a heaviest no lighter.', 'error');
    const out = scatter({
      count, lightest, heaviest, seed: scSeed.value.trim() || 'scatter-1', drift: scDrift.checked,
      sectorRadius: current?.radius ?? 1400,
      ships: shipsNow().map((u) => u.pos),
      taken: anomaliesNow().map((a) => ({ pos: a.pos, radius: a.radius })),
      ids: takenIds(),
    });
    if (out.length) edit({ kind: 'add', sightings: out });
    const added = out.length;
    if (added < count) hud.toast(`Room for only ${added} of ${count}: the sector is crowded.`, 'error');
  };
  clearBtn.onclick = () => edit({ kind: 'clear' });
  /** An id no body in the world has yet. */
  const freshId = (prefix: string) => {
    const taken = takenIds();
    let id = '';
    do id = `${prefix}${++counter}`;
    while (taken.has(id));
    return id;
  };
  addBtn.onclick = () => {
    const t = view.rig.target;
    const v = addPick.value;
    const entry = v.startsWith('a') ? SECTOR_01_RECIPE[Number(v.slice(1))] : null;
    const family = v.startsWith('f') ? familyOf(v.slice(1)) : null;
    controls.aimPoint({
      from: [t.x, t.y, t.z],
      label: `Place ${entry ? entry.label : family ? family.label : v.slice(1).replace(/_/g, ' ')}${entry || family ? placedWords() : ''}`,
      onPick: (pos) => {
        if (family) {
          const id = freshId('an-l');
          edit({ kind: 'add', sightings: [{ id, generator: family.id, params: ruleDefaults(family.id), radius: family.radius, pos, ...placedAs() }] });
          controls.select([]);
          controls.selectAnomaly(id);
          return;
        }
        if (entry) {
          const id = freshId('an-l');
          edit({ kind: 'add', sightings: [{ id, generator: entry.family, params: baseNumbers(entry), radius: entry.radius, pos, ...placedAs() }] });
          controls.select([]);
          controls.selectAnomaly(id);
          return;
        }
        // Clear of every ship already there (never stacked on one).
        const at: Vec3 = [...pos];
        while (shipsNow().some((u) => Math.hypot(u.pos[0] - at[0], u.pos[1] - at[1], u.pos[2] - at[2]) < 25)) at[2] += 25;
        const id = freshId('u-l');
        edit({ kind: 'add', ships: [{ id, kind: v.slice(1) as UnitKind, pos: at }] });
        controls.selectAnomaly(null);
        controls.select([id]);
      },
    });
  };
  /** The selected body, if it is in this world (a selection can outlive a reload). */
  const selected = (): string | null => {
    const here = new Set((latest?.bodies ?? []).map((b) => b.id));
    return [controls.selectedAnomaly, ...controls.selection].find((id): id is string => !!id && here.has(id)) ?? null;
  };
  const select = (id: string) => {
    if (store.latest?.units.some((u) => u.id === id)) {
      controls.selectAnomaly(null);
      controls.select([id]);
    } else {
      controls.select([]);
      controls.selectAnomaly(id);
    }
  };

  // ---- the Bodies and Selected panels: every body (a click selects and focuses), and the selected
  // one's truth and changes. A body's field of pull is ticked in either, kept in step.
  const focusOn = (id: string) => (store.latest?.units.some((u) => u.id === id) ? controls.focusUnits([id], true, 'lab bodies') : controls.focusAnomaly(id, 'lab bodies'));
  const spheres = {
    sphere: (id: string) => kept.has(id),
    setSphere: (id: string, on: boolean) => {
      if (!on) return void kept.delete(id);
      kept.add(id);
      fieldOn.checked = true;
    },
    everySphere: () => everyOn.checked,
  };
  const bodies = new BodiesPanel({ panels: hud.panels, select, focus: focusOn, selected, ...spheres });
  bodiesBtn.onclick = () => bodies.panel.toggle();
  const chosen = new SelectedPanel({ panels: hud.panels, controls, edit, toast: (t, k) => hud.toast(t, k), focus: focusOn, selected, ...spheres });
  selectedBtn.onclick = () => chosen.panel.toggle();

  // ---- the guided tour: each stop loads a scenario, sets the view, and says what to watch
  let touring = 0; // bumps on start and on stop, so a stopped tour's wait ends quietly
  const wait = (ms: number, run: number) =>
    new Promise<boolean>((resolve) => {
      const start = performance.now();
      const tick = () => (touring !== run ? resolve(false) : performance.now() - start >= ms ? resolve(true) : void setTimeout(tick, 100));
      tick();
    });
  const stopTour = () => {
    touring++;
    tourBtn.textContent = 'Guided tour';
    caption.hidden = true;
  };
  const runTour = async () => {
    const run = ++touring;
    tourBtn.textContent = 'Stop tour';
    caption.hidden = false;
    for (const [i, s] of TOUR.entries()) {
      caption.textContent = `${i + 1} / ${TOUR.length} · loading ${s.scenario}…`;
      await fetchAndLoad(s.scenario);
      if (touring !== run) return;
      fieldOn.checked = !!s.field;
      pathsOn.checked = !!s.paths;
      if (s.select) select(s.select);
      frame(s.distance);
      setSpeed(s.speed ?? 1);
      caption.textContent = `${i + 1} / ${TOUR.length} · ${s.title}\n${s.caption}`;
      if (!(await wait(s.seconds * 1000, run))) return;
    }
    stopTour();
    caption.hidden = false;
    caption.textContent = 'Tour over. Load any scenario to look again, or change the laws and watch what follows.';
  };
  tourBtn.onclick = () => (tourBtn.textContent === 'Stop tour' ? stopTour() : void runTour());
  // For driving the lab from the console (or an agent): tour, stop, load a scenario, select a body.
  // `edit`: any lab edit, as the panel makes it (Undo keeps the world before it), e.g. a Mothership's store (build order step 11a).
  (window as unknown as { __lab: unknown }).__lab = { tour: () => void runTour(), stop: stopTour, load: fetchAndLoad, select, frame, edit: (e: LabEdit) => edit(e) };

  // ---- Show hidden truth: asked once per sighting per lab world, kept until a new world loads
  const truths = new Map<string, LabTruth | null>();
  const asked = new Set<string>();
  const forgetTruth = (id: string) => {
    truths.delete(id);
    asked.delete(id);
  };
  const truthOf = (id: string): LabTruth | 'pending' | null => {
    if (truths.has(id)) return truths.get(id)!;
    if (!asked.has(id)) {
      asked.add(id);
      lab({ type: 'truth', anomalyId: id });
    }
    return 'pending';
  };
  truthOn.addEventListener('change', () => {
    lab({ type: 'truthShadows', on: truthOn.checked });
    hud.setLabTruth(truthOn.checked ? truthOf : null);
  });
  /** Truths for the holograms, a couple at a time (each takes the worker about 50 ms), newcomers too. */
  const TRUTHS_PER_UPDATE = 2;
  const askSome = () => {
    if (!truthOn.checked) return;
    let n = 0;
    for (const b of latest?.bodies ?? []) {
      if (n >= TRUTHS_PER_UPDATE) break;
      if (b.kind !== 'anomaly' || truths.has(b.id) || asked.has(b.id)) continue;
      truthOf(b.id);
      n++;
    }
  };
  deps.onMessage((m) => {
    if (m.kind === 'labTruth') truths.set(m.anomalyId, m.truth);
    // A sighting changed in itself: its truth (and hologram) is asked for again.
    if (m.kind === 'labForget') {
      truths.delete(m.anomalyId);
      asked.delete(m.anomalyId);
    }
  });
  store.on((e) => {
    if (e.type !== 'resync') return;
    truths.clear();
    asked.clear();
    // A new world (a load or Undo): its spawn settings are shown, unapplied changes dropped.
    spawn.newWorld();
    // A new world starts with no holograms: ask again.
    if (truthOn.checked) lab({ type: 'truthShadows', on: true });
    // And it draws both layers: the layer view picked is asked for again.
    if (layerPick.value !== 'both') lab({ type: 'layerView', show: layerPick.value as LayerView });
  });

  // ---- the speed actually reached: the game never lies, and neither does the lab
  const paced: { t: number; tick: number }[] = [];
  const pace = (tick: number): string => {
    const t = performance.now();
    if (paced.length && tick < paced[paced.length - 1].tick) paced.length = 0; // a new world
    paced.push({ t, tick });
    while (paced.length > 2 && t - paced[0].t > 2000) paced.shift();
    const asked = store.speed;
    if (asked <= 0 || t - paced[0].t < 1000) return '';
    const reached = (tick - paced[0].tick) / ((t - paced[0].t) / 1000) / TICK_HZ;
    return reached < asked * 0.9 ? `asked ${asked}×, running ${reached.toFixed(reached < 10 ? 1 : 0)}×: the computer can't keep up` : '';
  };

  // ---- the truth, four times a second
  deps.onMessage((m) => {
    if (m.kind !== 'labState') return;
    latest = m.state;
    spawn.update(m.state);
    if (m.state.edge !== shownEdge) {
      shownEdge = m.state.edge;
      eS.set(Math.log10(m.state.edge));
      lawsSec.setSummary(lawsLine(laws, shownEdge));
      view.setEdge(m.state.edge);
      // The lab shows its edge (getView().edge too); the game never does.
      if (store.layout) store.layout = { ...store.layout, edge: m.state.edge };
    }
    if (JSON.stringify(m.state.rim) !== shownRim) {
      shownRim = JSON.stringify(m.state.rim);
      rS.set(m.state.rim.escape);
      wS.set(Math.log10(m.state.rim.width));
      thinOn.checked = m.state.rim.thin;
    }
    askSome();
    bodies.update(m.state);
    field.setField(home() ? m.state.field : undefined, sameOn.checked);
    field.setPaths(home() ? m.state.paths : undefined);
    const shown = m.state.field?.spheres ?? [];
    const sphere = shown.find((s) => s.id === selected()) ?? shown[0];
    const most = Math.max(0, ...shown.map((s) => s.strongest));
    const u = (x: number) => `${x.toExponential(2)} u/s²`;
    const tides = tidesOn.checked ? ' (tides)' : '';
    const nameOf = (id: string) => m.state.bodies.find((b) => b.id === id)?.label ?? id;
    const sphereLine = !fieldOn.checked
      ? ''
      : !sphere
        ? 'field of pull: select a body, tick one in Bodies, or tick every body'
        : shown.length === 1
          ? `field of pull: strongest arrow ${u(sphere.strongest)}${tides}`
          : `fields of pull: ${shown.length}${tides} · ${sameOn.checked ? `one scale, strongest arrow ${u(most)}` : `each scaled to its own strongest (${nameOf(sphere.id)}: ${u(sphere.strongest)})`}`;
    status.textContent = [pace(m.state.tick), `tick ${m.state.tick} · ${m.state.bodies.length} bodies · ${lawsLine(m.state.laws, m.state.edge)}`, sphereLine].filter(Boolean).join('\n');
    chosen.update(m.state, shown.find((s) => s.id === selected())?.strongest);
    totalsOut.textContent = totalsText(m.state.totals);
    const all = m.state.totals.all;
    totalsSec.setSummary(all.energyScale > 0 ? `energy drift ${(Math.abs(all.drift.energy) / all.energyScale).toExponential(0)}` : '');
    showSphere();
  });
  setInterval(() => {
    const sel = selected();
    const here = (latest?.bodies ?? []).map((b) => b.id);
    const around = everyOn.checked ? here : here.filter((id) => id === sel || kept.has(id));
    lab({
      type: 'state',
      ...(fieldOn.checked
        ? { field: { around, scale: Math.max(1.2, Number(sphereSize.value) || 3), n: around.length > 4 ? 80 : 160, own: ownOn.checked, tides: tidesOn.checked } }
        : {}),
      ...(pathsOn.checked ? { paths: 60 } : {}),
    });
  }, 250);

  void list().then((names) => fetchAndLoad(names.includes('sandbox') ? 'sandbox' : names[0]));
}

/** The laws in one line, and the edge: the Laws section's summary and the status line. The push between layers only when it isn't the default. */
function lawsLine(l: ScenarioLaws, edge: number | null): string {
  const e = edge === null || !Number.isFinite(edge) ? '' : ` · edge ${Math.round(edge).toLocaleString('en-US')}`;
  const x = l.cross === undefined || l.cross === -1 ? '' : ` · between layers ${l.cross === 0 ? 'nothing' : fmt(l.cross)}`;
  return `G ${fmt(l.G)} · mass scale ${fmt(l.massScale, 3)} · c ${l.c === null ? '∞' : fmt(l.c, 0)}${x}${e}`;
}

/** View › Totals: momentum and energy for each layer and together, and how far each has drifted. */
function totalsText(t: LabState['totals']): string {
  const share = (d: number, of: number) => (of > 0 && d !== 0 ? `, ${(Math.abs(d) / of).toExponential(0)} of what changes hands` : '');
  const line = (name: string, x: LabTotal) =>
    `${name}: momentum ${fmtSmall(Math.hypot(x.momentum[0], x.momentum[1], x.momentum[2]))} · energy ${fmtSmall(x.energy)}\n` +
    `  drifted: momentum ${fmtSmall(x.drift.momentum)}${share(x.drift.momentum, x.momentumScale)} · energy ${x.drift.energy > 0 ? '+' : ''}${fmtSmall(x.drift.energy)}${share(x.drift.energy, x.energyScale)}`;
  return [line('Realspace', t.real), line('Nullspace', t.null), line('Together', t.all)].join('\n');
}
