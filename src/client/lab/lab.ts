import * as THREE from 'three';
import { CATALOG_P2 } from '../../content/catalog';
import { type LabBody, type LabEdit, type LabOp, type LabState, type LabTruth, type Scenario, type ScenarioLaws } from '../../shared/lab';
import type { ClientMessage, ServerMessage, UnitKind, Vec3 } from '../../shared/protocol';
import { TICK_HZ } from '../../shared/version';
import type { Controls } from '../input/controls';
import type { GameView } from '../render/scene';
import type { ClientStore } from '../store';
import { BELOW_BAR, EDGE } from '../ui/framework/layout';
import { button as tipButton, tip } from '../ui/framework/tooltips';
import type { Hud } from '../ui/hud';
import { BodiesPanel } from './bodies';
import { FieldView } from './fieldView';
import { circularOrbit, orbitLine } from './orbit';
import { scatter } from './scatter';
import { weightFactor } from './weight';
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
const SHIPS: UnitKind[] = ['witness_frame', 'parallax_scout', 'flow_probe', 'anchor', 'tender', 'gravimeter'];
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
    defaults: () => ({ x: EDGE, y: BELOW_BAR + 230, w: 340, h: 0 }),
  });
  const field = new FieldView(view.scene);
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
  const status = tip(el('pre', 'lab-status'), 'The lab world now: its tick, how many bodies, its laws, and the gravity spheres shown');
  body.append(status);

  const tourBtn = button('Guided tour', 'Walk through the scenarios, one stop at a time, with a caption saying what to watch');
  const frameBtn = button('Frame all', 'Point the camera at everything in this world');
  const bodiesBtn = button('Bodies', 'Show or hide the Bodies panel: every body, its kind, weight and speed');
  row(tourBtn, frameBtn, bodiesBtn);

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
  const cS = slider('Light speed', 'Light speed for the relativity preview, live', 1, 4, 0.01, (x) => `${fmt(10 ** x, 0)} u/s`);
  const noLight = tip(el('input'), 'Ticked: the game’s physics, with no light-speed effects');
  noLight.type = 'checkbox';
  row(el('label', '', ''), boxed(noLight, 'no light-speed effects (the game)'));
  const relNote = el('div', 'lab-note', 'Relativity preview: time dilation and Spin only. No light delay yet, so this is partial physics.');
  into.append(relNote);

  const addSec = section('add', 'Add', 'Put new bodies into the world: by hand, at random, or as the game spawns them');
  const addPick = tip(el('select'), 'Any catalogue object, or any ship');
  for (const [i, e] of CATALOG_P2.entries()) addPick.append(new Option(`${e.generator} ${JSON.stringify(e.params)}`, 'a' + i));
  for (const k of SHIPS) addPick.append(new Option(`ship: ${k}`, 's' + k));
  const addBtn = button('Place…', 'Aim where it goes as you aim a 3D move: hold Shift and move the mouse for height (or turn the wheel), left-click to drop it at rest, right-click to cancel');
  row(addPick, addBtn);
  const scatterSec = section('scatter', 'Scatter', 'Random catalogue objects of varied weights through the whole sector', true, addSec.body);
  const num = (value: string, min: string, max: string, step: string, what: string) => {
    const input = tip(el('input'), what);
    input.type = 'number';
    Object.assign(input, { value, min, max, step });
    return input;
  };
  const scN = num('12', '1', '60', '1', 'How many objects to scatter');
  const scLo = num('0.5', '0.01', '100', '0.1', 'The lightest, against its kind at catalogue size');
  const scHi = num('4', '0.01', '100', '0.1', 'The heaviest, against its kind at catalogue size');
  row(rowName('How many', 'How many random catalogue objects, and how heavy against their kind at catalogue size'), scN, beside('weighing ×', scLo), scLo, beside('to ×', scHi), scHi);
  const scSeed = tip(el('input'), 'The seed: the same seed always gives the same scatter');
  scSeed.type = 'text';
  scSeed.value = 'scatter-1';
  const scDrift = tip(el('input'), 'Ticked: each drifts slowly (0.5–1 u/s, as sightings arrive in the game); else at rest');
  scDrift.type = 'checkbox';
  const scatterBtn = button('Scatter', 'Add random catalogue objects of varied weights through the whole sector, clear of everything (Clear first to start empty; Undo takes them back)');
  row(rowName('seed', scSeed.dataset.tip ?? ''), scSeed, boxed(scDrift, 'drifting'), scatterBtn);
  const scatterSummary = () => scatterSec.setSummary(`${scN.value} · ×${scLo.value} to ×${scHi.value} · ${scSeed.value}${scDrift.checked ? ' · drifting' : ''}`);
  for (const i of [scN, scLo, scHi, scSeed, scDrift]) i.addEventListener('input', scatterSummary);
  scatterSummary();
  into = addSec.body;
  const spawnOn = tip(el('input'), 'Sightings come and go as in the game: 3 to 5 of the spawner’s own alive, a new one about every 2 minutes, each fading after about 8 (hand-placed ones don’t count, and last). Switching on tops up to 3 at once; off, no new ones come and those there fade on their own clocks.');
  spawnOn.type = 'checkbox';
  row(rowName('Spawning', 'Whether new sightings arrive and fade on their own, as in the game'), boxed(spawnOn, 'sightings come and go'));
  spawnOn.addEventListener('change', () => edit({ kind: 'spawning', on: spawnOn.checked }));

  section('body', 'Selected body', 'The selected ship or anomaly: its truth, and changes to it alone');
  const readout = el('pre', 'lab-readout');
  into.append(readout);
  const removeBtn = button('Remove selected', 'Remove the selected ships or anomaly');
  const orbitFlat = button('Orbit flat', 'Put the selected anomaly on a circular orbit about the heaviest other body, setting off sideways: the most level orbit through the line between them');
  const orbitUp = button('Orbit upright', 'Put the selected anomaly on a circular orbit about the heaviest other body, setting off upward: the upright orbit through the line between them');
  row(removeBtn, orbitFlat, orbitUp);
  const pushBtn = button('Push…', 'Set the selected anomaly moving: aim the direction as you aim a 3D move (hold Shift and move the mouse for height), left-click to push at the speed beside; then it coasts under gravity alone');
  const pushSpeed = tip(el('input'), 'Push speed, in units a second');
  pushSpeed.type = 'number';
  Object.assign(pushSpeed, { min: '0', max: '200', step: '0.5', value: '2' });
  const stopBtn = button('Stop', 'Bring the selected anomaly to rest; gravity takes it from there');
  row(pushBtn, pushSpeed, beside('u/s', pushSpeed), stopBtn);
  // Weight, for the selected anomaly: the game's rule is weight = mass scale × size³ × its motion
  // energy, so this sets its hidden size (and its apparent radius with it, as the game keeps them).
  const wIn = tip(el('input'), 'What the selected anomaly weighs, against its kind at catalogue size (×0.1 to ×10): sets its hidden size, and its apparent size with it, since weight goes as size³. Applied when you let go.');
  wIn.type = 'range';
  Object.assign(wIn, { min: '-1', max: '1', step: '0.01', value: '0' });
  const wShow = tip(el('span', 'v'), wIn.dataset.tip ?? '');
  row(rowName('Weight', wIn.dataset.tip ?? ''), wIn, wShow);
  let weighing = false;

  section('view', 'View', 'What is drawn: gravity made visible, and the hidden truth. Nothing here changes the world');
  const fieldOn = tip(el('input'), 'A sphere of arrows round the selected body, and round any ticked in the Bodies panel: the pull at each point of everything else, scaled to the strongest on the sphere (the status gives it)');
  fieldOn.type = 'checkbox';
  const pathsOn = tip(el('input'), 'Where every body would coast in the next 60 s with engines off');
  pathsOn.type = 'checkbox';
  row(rowName('Gravity view', 'Gravity made visible: spheres of arrows showing the pull round bodies, and the paths everything would coast along'), boxed(fieldOn, 'sphere of pull'), boxed(pathsOn, 'free-fall paths (60 s)'));
  const sphereSize = tip(el('input'), 'The sphere’s size, against the body’s own radius (at least 30 units)');
  sphereSize.type = 'number';
  Object.assign(sphereSize, { min: '1.2', max: '20', step: '0.5', value: '3' });
  const ownOn = tip(el('input'), 'Add the body’s own pull (then the arrows mostly point straight in)');
  ownOn.type = 'checkbox';
  const tidesOn = tip(el('input'), 'Tides: take away what the rest pull at the body’s centre, leaving the stretch along the line to a heavy neighbour and the squeeze across it');
  tidesOn.type = 'checkbox';
  const everyOn = tip(el('input'), 'A sphere round every body, not just the selected one and those ticked in the Bodies panel');
  everyOn.type = 'checkbox';
  const sameOn = tip(el('input'), 'With several spheres: one scale for all, so arrow lengths compare from sphere to sphere (else each is scaled to its own strongest arrow)');
  sameOn.type = 'checkbox';
  row(rowName('sphere ×', sphereSize.dataset.tip ?? ''), sphereSize, boxed(ownOn, 'own pull'), boxed(tidesOn, 'tides'));
  row(el('label', '', ''), boxed(everyOn, 'every body'), boxed(sameOn, 'same scale'));
  /** Bodies with a sphere kept round them (ticked in the Bodies panel), besides the selected one. */
  const kept = new Set<string>();
  const truthOn = tip(el('input'), 'Show each sighting’s hidden truth in its panel and on its plate: what perfect instruments would record now, and what the rules make of it. Marked as lab truth, never a discovery.');
  truthOn.type = 'checkbox';
  row(rowName('Hidden truth', 'Show what each sighting truly is, beyond what the ships have earned: lab only, never a discovery'), boxed(truthOn, 'panels, plates and holograms'));
  into = body;

  // ---- laws: the scenario's as loaded, each one changed only when its own slider moves (the
  // sliders round to their steps, so reading all three back would nudge the others on every edit)
  const lawsNow = (): ScenarioLaws => ({ G: Number(gS.input.value), massScale: 10 ** Number(mS.input.value), c: noLight.checked ? null : 10 ** Number(cS.input.value) });
  let laws: ScenarioLaws = lawsNow();
  const setLaw = (part: Partial<ScenarioLaws>) => {
    laws = { ...laws, ...part };
    lawsSec.setSummary(lawsLine(laws));
    lab({ type: 'laws', laws: part });
  };
  const showLaws = (l: ScenarioLaws) => {
    lawsSec.setSummary(lawsLine(l));
    gS.set(l.G);
    mS.set(Math.log10(Math.max(l.massScale, 1e-3)));
    noLight.checked = l.c === null;
    cS.set(Math.log10(l.c ?? 1000));
    relNote.hidden = l.c === null;
  };
  gS.input.addEventListener('input', () => (gS.show(), setLaw({ G: lawsNow().G })));
  mS.input.addEventListener('input', () => (mS.show(), setLaw({ massScale: lawsNow().massScale })));
  cS.input.addEventListener('input', () => (cS.show(), setLaw({ c: lawsNow().c })));
  noLight.addEventListener('change', () => ((relNote.hidden = noLight.checked), setLaw({ c: lawsNow().c })));

  // ---- framing: on each scenario loaded, and on request (an edit leaves the camera where it is)
  const frame = (distance?: number) => {
    const s = store.latest;
    if (!s) return;
    const pts: { p: Vec3; r: number }[] = [
      ...s.units.map((u) => ({ p: u.pos, r: 10 })),
      ...s.anomalies.filter((a) => a.state !== 'faded').map((a) => ({ p: a.pos, r: a.radius })),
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
    const entry = v.startsWith('a') ? CATALOG_P2[Number(v.slice(1))] : null;
    controls.aimPoint({
      from: [t.x, t.y, t.z],
      label: `Place ${entry ? entry.generator : v.slice(1).replace(/_/g, ' ')}`,
      onPick: (pos) => {
        if (entry) {
          const id = freshId('an-l');
          edit({ kind: 'add', sightings: [{ id, generator: entry.generator, params: { ...entry.params }, radius: entry.radius, pos }] });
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
  /** The selected anomaly, as the lab's truth has it now. */
  const selectedAnomaly = (): LabBody | null => latest?.bodies.find((b) => b.id === selected() && b.kind === 'anomaly') ?? null;
  pushBtn.onclick = () => {
    const a = selectedAnomaly();
    if (!a) return hud.toast('Select an anomaly to push.', 'error');
    const speed = Math.max(0, Number(pushSpeed.value) || 0);
    controls.aimPoint({
      from: a.pos,
      label: `Push ${a.label} at ${speed} u/s`,
      onPick: (p) => {
        const at = latest?.bodies.find((b) => b.id === a.id)?.pos ?? a.pos;
        const d: Vec3 = [p[0] - at[0], p[1] - at[1], p[2] - at[2]];
        const l = len(d);
        if (l < 0.5) return hud.toast('Aim away from it to give it a direction.', 'error');
        edit({ kind: 'velocity', id: a.id, vel: d.map((x) => Math.round((x / l) * speed * 1000) / 1000) as Vec3 });
      },
    });
  };
  /** What a sighting weighs against its kind at catalogue size, from the lab's truth. */
  const factorOf = (b: LabBody | null): number | null =>
    b?.generator && b.params ? weightFactor({ generator: b.generator, params: b.params, radius: b.radius, size: b.size }) : null;
  const showWeight = (factor: number | null, mass?: number) => {
    wIn.disabled = factor === null;
    wShow.textContent = factor === null ? 'select an anomaly' : `×${fmt(factor, factor < 1 ? 2 : 1)}${mass !== undefined ? ` · ${fmt(mass)}` : ''}`;
  };
  wIn.addEventListener('input', () => {
    const b = selectedAnomaly();
    const was = factorOf(b);
    if (!b || was === null) return;
    weighing = true;
    // Exact: what it weighs goes as its size cubed.
    const factor = 10 ** Number(wIn.value);
    showWeight(factor, (b.mass * factor) / was);
  });
  wIn.addEventListener('change', () => {
    const b = selectedAnomaly();
    const was = factorOf(b);
    weighing = false;
    if (!b || was === null) return;
    const k = Math.cbrt(10 ** Number(wIn.value) / was);
    const r3 = (x: number) => Math.round(x * 1000) / 1000;
    edit({ kind: 'resize', id: b.id, size: r3((b.size ?? b.radius) * k), radius: r3(b.radius * k) });
  });
  stopBtn.onclick = () => {
    const a = selectedAnomaly();
    if (!a) return hud.toast('Select an anomaly to stop.', 'error');
    edit({ kind: 'velocity', id: a.id, vel: [0, 0, 0] });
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
  removeBtn.onclick = () => {
    const ids = new Set([...controls.selection, ...(controls.selectedAnomaly ? [controls.selectedAnomaly] : [])]);
    if (!ids.size) return hud.toast('Select a ship or an anomaly first.', 'error');
    edit({ kind: 'remove', ids: [...ids] });
  };
  /** A circular orbit about the heaviest other body, for the selected anomaly. Anomalies only: a ship with no orders uses its engines to hold still, so it can't keep one. */
  const orbit = (plane: 'flat' | 'upright') => {
    const b = selectedAnomaly();
    if (!b || !latest) return hud.toast('Select an anomaly to orbit. A ship with no orders uses its engines to hold still, so it can’t keep an orbit.', 'error');
    const heavy = latest.bodies.filter((x) => x.id !== b.id).sort((p, q) => q.mass - p.mass)[0];
    if (!heavy) return hud.toast('There is nothing else here to orbit.', 'error');
    const vel = circularOrbit(b, heavy, latest.laws.G, plane);
    if (typeof vel === 'string') return hud.toast(`Can’t orbit ${heavy.label}: ${vel}.`, 'error');
    edit({ kind: 'velocity', id: b.id, vel: vel.map((x) => Math.round(x * 1000) / 1000) as Vec3 });
  };
  orbitFlat.onclick = () => orbit('flat');
  orbitUp.onclick = () => orbit('upright');

  // ---- the Bodies panel: every body, a click to select and focus
  const bodies = new BodiesPanel({
    panels: hud.panels,
    select,
    focus: (id) => (store.latest?.units.some((u) => u.id === id) ? controls.focusUnits([id], true, 'lab bodies') : controls.focusAnomaly(id, 'lab bodies')),
    selected,
    sphere: (id) => kept.has(id),
    setSphere: (id, on) => {
      if (!on) return void kept.delete(id);
      kept.add(id);
      fieldOn.checked = true;
    },
    everySphere: () => everyOn.checked,
  });
  bodiesBtn.onclick = () => bodies.panel.toggle();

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
  (window as unknown as { __lab: unknown }).__lab = { tour: () => void runTour(), stop: stopTour, load: fetchAndLoad, select, frame };

  // ---- Show hidden truth: asked once per sighting per lab world, kept until a new world loads
  const truths = new Map<string, LabTruth | null>();
  const asked = new Set<string>();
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
  });
  store.on((e) => {
    if (e.type !== 'resync') return;
    truths.clear();
    asked.clear();
    // A new world starts with no holograms: ask again.
    if (truthOn.checked) lab({ type: 'truthShadows', on: true });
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
    spawnOn.checked = m.state.spawning;
    askSome();
    bodies.update(m.state);
    field.setField(m.state.field, sameOn.checked);
    field.setPaths(m.state.paths);
    const factor = factorOf(selectedAnomaly());
    if (!weighing) {
      if (factor !== null) wIn.value = String(Math.log10(factor));
      showWeight(factor, selectedAnomaly()?.mass);
    }
    const spheres = m.state.field?.spheres ?? [];
    const sphere = spheres.find((s) => s.id === selected()) ?? spheres[0];
    const most = Math.max(0, ...spheres.map((s) => s.strongest));
    const u = (x: number) => `${x.toExponential(2)} u/s²`;
    const tides = tidesOn.checked ? ' (tides)' : '';
    const nameOf = (id: string) => m.state.bodies.find((b) => b.id === id)?.label ?? id;
    const sphereLine = !fieldOn.checked
      ? ''
      : !sphere
        ? 'gravity sphere: select a body, tick one in Bodies, or tick every body'
        : spheres.length === 1
          ? `gravity sphere: strongest arrow ${u(sphere.strongest)}${tides}`
          : `gravity spheres: ${spheres.length}${tides} · ${sameOn.checked ? `one scale, strongest arrow ${u(most)}` : `each scaled to its own strongest (${nameOf(sphere.id)}: ${u(sphere.strongest)})`}`;
    status.textContent = [pace(m.state.tick), `tick ${m.state.tick} · ${m.state.bodies.length} bodies · ${lawsLine(m.state.laws)}`, sphereLine].filter(Boolean).join('\n');
    readout.textContent = describe(m.state, selected(), factor ?? undefined);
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

/** The laws in one line: the Laws section's summary and the status line. */
function lawsLine(l: ScenarioLaws): string {
  return `G ${fmt(l.G)} · mass scale ${fmt(l.massScale, 3)} · c ${l.c === null ? '∞' : fmt(l.c, 0)}`;
}

function describe(s: LabState, id: string | null, factor?: number): string {
  const b: LabBody | undefined = s.bodies.find((x) => x.id === id);
  if (!b) return 'Select a ship or an anomaly to read its truth.';
  const lines = [
    `${b.label} (${b.generator ?? b.kind})`,
    `mass ${fmt(b.mass)}${factor !== undefined ? ` (×${fmt(factor, factor < 1 ? 2 : 1)} its kind at catalogue size)` : ''} · radius ${fmt(b.radius, 1)}`,
    `speed ${fmt(len(b.vel))} u/s · pull ${fmt(len(b.pull), 3)} u/s²`,
  ];
  const orbit = orbitLine(b, s.bodies, s.laws.G);
  if (orbit) lines.push(orbit);
  if (b.strain !== undefined) lines.push(`engines ${Math.round(b.strain * 100)}%`);
  if (s.laws.c !== null) lines.push(`clock rate ${b.clockRate.toFixed(4)}${b.spin ? ` · spin |J| ${fmt(len(b.spin))}` : ''}`);
  return lines.join('\n');
}
