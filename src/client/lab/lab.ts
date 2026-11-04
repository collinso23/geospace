import * as THREE from 'three';
import { CATALOG_P2 } from '../../content/catalog';
import { LAB_SPEEDS, type LabBody, type LabOp, type LabState, type LabTruth, type Scenario, type ScenarioLaws } from '../../shared/lab';
import type { ClientMessage, ServerMessage, UnitKind, Vec3 } from '../../shared/protocol';
import { TICK_HZ } from '../../shared/version';
import { cross3, sub3 } from '../../sim/math/vec';
import type { Controls } from '../input/controls';
import type { GameView } from '../render/scene';
import type { ClientStore } from '../store';
import { BELOW_BAR, EDGE } from '../ui/framework/layout';
import { button as tipButton, tip } from '../ui/framework/tooltips';
import type { Hud } from '../ui/hud';
import { BodiesPanel } from './bodies';
import { FieldView } from './fieldView';
import { orbitLine } from './orbit';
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
    defaults: (vp) => ({ x: vp.w - 340 - EDGE, y: BELOW_BAR + 260, w: 340, h: 0 }),
  });
  const field = new FieldView(view.scene);
  let current: Scenario | null = null;
  let latest: LabState | null = null;
  let counter = 0;

  // ---- the panel
  const body = panel.body;
  body.innerHTML = '';
  const button = (text: string, what: string) => tipButton('action', text, what);
  const row = (...kids: (HTMLElement | string)[]) => {
    const r = el('div', 'lab-row');
    r.append(...kids);
    body.append(r);
    return r;
  };
  body.append(el('div', 'lab-note', 'Dev only · shows the hidden truth (masses, pulls). Nothing here is saved to the browser. Guide: lab/README.md.'));
  const caption = el('div', 'lab-caption');
  caption.hidden = true;
  body.append(caption);

  const tourBtn = button('Guided tour', 'Walk through the scenarios, one stop at a time, with a caption saying what to watch');
  const frameBtn = button('Frame all', 'Point the camera at everything in this world');
  const bodiesBtn = button('Bodies', 'Show or hide the Bodies panel: every body, its kind, weight and speed');
  row(tourBtn, frameBtn, bodiesBtn);

  const pick = tip(el('select'), 'The scenarios in lab/scenarios');
  const loadBtn = button('Load', 'Load this scenario (Undo goes back to the world before)');
  row(el('label', '', 'Scenario'), pick, loadBtn);
  const note = el('div', 'lab-note');
  body.append(note);
  const nameIn = tip(el('input'), 'Lowercase letters, digits and dashes');
  nameIn.type = 'text';
  nameIn.placeholder = 'name-to-save-as';
  const saveBtn = button('Save as', 'Save the world as it stands now to lab/scenarios/<name>.json (it runs as a test too)');
  row(nameIn, saveBtn);

  const slider = (label: string, what: string, min: number, max: number, step: number, show: (v: number) => string) => {
    const input = tip(el('input'), what);
    input.type = 'range';
    Object.assign(input, { min: String(min), max: String(max), step: String(step) });
    const v = el('span', 'v');
    row(el('label', '', label), input, v);
    return { input, set: (x: number) => ((input.value = String(x)), (v.textContent = show(x))), show: () => (v.textContent = show(Number(input.value))) };
  };
  const gS = slider('G', 'Gravity’s strength, live', 0, 5, 0.01, (x) => fmt(x));
  const mS = slider('Mass scale', 'How much an anomaly’s motion energy weighs, for all of them at once, live', -3, 2, 0.01, (x) => fmt(10 ** x, 3));
  const cS = slider('Light speed', 'Light speed for the relativity preview, live', 1, 4, 0.01, (x) => `${fmt(10 ** x, 0)} u/s`);
  const noLight = tip(el('input'), 'Ticked: the game’s physics, with no light-speed effects');
  noLight.type = 'checkbox';
  row(el('label', '', ''), noLight, 'no light-speed effects (the game)');
  const relNote = el('div', 'lab-note', 'Relativity preview: time dilation and Spin only. No light delay yet, so this is partial physics.');
  body.append(relNote);

  const pause = button('Pause', 'Pause or play · {key:pause}');
  const step1 = button('Step 1 tick', 'Run one tick (0.1 s)');
  const step10 = button('Step 1 s', 'Run one second (10 ticks)');
  row(el('label', '', 'Time'), pause, step1, step10);
  const fast = LAB_SPEEDS.map((s) => {
    const b = button(`${s}×`, `Lab only: run ${s} times faster than real time (the game stops at 4×) · {key:slower} and {key:faster} step through`);
    b.onclick = () => setSpeed(s);
    return [s, b] as const;
  });
  row(el('label', '', ''), ...fast.map(([, b]) => b));

  const addPick = tip(el('select'), 'Any catalogue object, or any ship');
  for (const [i, e] of CATALOG_P2.entries()) addPick.append(new Option(`${e.generator} ${JSON.stringify(e.params)}`, 'a' + i));
  for (const k of SHIPS) addPick.append(new Option(`ship: ${k}`, 's' + k));
  const addBtn = button('Place…', 'Aim where it goes, as you aim a move (wheel or Shift-drag for height), and click to drop it, at rest');
  row(addPick, addBtn);
  const removeBtn = button('Remove selected', 'Remove the selected ships or anomaly');
  const orbitBtn = button('Orbit the heaviest', 'Put the selected body on a circular orbit about the heaviest other body, in the plane chosen under Gravity view');
  row(removeBtn, orbitBtn);
  const pushBtn = button('Push…', 'Set the selected anomaly moving: aim the direction as you aim a move, at the speed beside; then it coasts under gravity alone');
  const pushSpeed = tip(el('input'), 'Push speed, in units a second');
  pushSpeed.type = 'number';
  Object.assign(pushSpeed, { min: '0', max: '200', step: '0.5', value: '2' });
  const stopBtn = button('Stop', 'Bring the selected anomaly to rest; gravity takes it from there');
  row(pushBtn, pushSpeed, el('span', '', 'u/s'), stopBtn);
  const undoBtn = button('Undo', `Go back to the world before the last edit or load (up to ${HISTORY})`);
  const clearBtn = button('Clear', 'Remove every anomaly and ship (Undo brings them back)');
  row(undoBtn, clearBtn);
  const num = (value: string, min: string, max: string, step: string, what: string) => {
    const input = tip(el('input'), what);
    input.type = 'number';
    Object.assign(input, { value, min, max, step });
    return input;
  };
  const scN = num('12', '1', '60', '1', 'How many objects to scatter');
  const scLo = num('0.5', '0.01', '100', '0.1', 'The lightest, against its kind at catalogue size');
  const scHi = num('4', '0.01', '100', '0.1', 'The heaviest, against its kind at catalogue size');
  row(el('label', '', 'Scatter'), scN, el('span', '', 'weighing ×'), scLo, el('span', '', 'to ×'), scHi);
  const scSeed = tip(el('input'), 'The seed: the same seed always gives the same scatter');
  scSeed.type = 'text';
  scSeed.value = 'scatter-1';
  const scDrift = tip(el('input'), 'Ticked: each drifts slowly (0.5–1 u/s, as sightings arrive in the game); else at rest');
  scDrift.type = 'checkbox';
  const scatterBtn = button('Scatter', 'Add random catalogue objects of varied weights through the whole sector, clear of everything (Clear first to start empty; Undo takes them back)');
  row(el('label', '', 'seed'), scSeed, scDrift, 'drifting', scatterBtn);

  const fieldOn = tip(el('input'), 'Arrows of pull on a grid round the selected body (or the view centre)');
  fieldOn.type = 'checkbox';
  const pathsOn = tip(el('input'), 'Where every body would coast in the next 60 s with engines off');
  pathsOn.type = 'checkbox';
  row(el('label', '', 'Gravity view'), fieldOn, 'field', pathsOn, 'free-fall paths (60 s)');
  const planePick = tip(el('select'), 'The plane the field arrows lie in, and the one Orbit the heaviest circles in: flat, or upright and facing the camera');
  planePick.append(new Option('flat', 'flat'), new Option('upright, facing the camera', 'upright'));
  row(el('label', '', 'Plane'), planePick);
  /** The way the camera faces, along the ground (its horizontal part). */
  const facing = (): Vec3 => {
    const d = view.rig.target.clone().sub(view.camera.position);
    const f = Math.hypot(d.x, d.z);
    return f < 1e-6 ? [0, 0, -1] : [d.x / f, 0, d.z / f];
  };
  /** The chosen plane's normal: straight up for flat, the camera's facing for upright. */
  const planeNormal = (): Vec3 => (planePick.value === 'upright' ? facing() : [0, 1, 0]);
  // Weight, for the selected anomaly: the game's rule is weight = mass scale × size³ × its motion
  // energy, so this sets its hidden size (and its apparent radius with it, as the game keeps them).
  const wIn = tip(el('input'), 'What the selected anomaly weighs, against its kind at catalogue size (×0.1 to ×10): sets its hidden size, and its apparent size with it, since weight goes as size³. Applied when you let go.');
  wIn.type = 'range';
  Object.assign(wIn, { min: '-1', max: '1', step: '0.01', value: '0' });
  const wShow = el('span', 'v');
  row(el('label', '', 'Weight'), wIn, wShow);
  let weighing = false;
  const truthOn = tip(el('input'), 'Show each sighting’s hidden truth in its panel and on its plate: what perfect instruments would record now, and what the rules make of it. Marked as lab truth, never a discovery.');
  truthOn.type = 'checkbox';
  row(el('label', '', 'Hidden truth'), truthOn, 'show in each sighting’s panel and plate');
  const readout = el('pre', 'lab-readout');
  body.append(readout);

  // ---- laws: the scenario's as loaded, each one changed only when its own slider moves (the
  // sliders round to their steps, so reading all three back would nudge the others on every edit)
  const lawsNow = (): ScenarioLaws => ({ G: Number(gS.input.value), massScale: 10 ** Number(mS.input.value), c: noLight.checked ? null : 10 ** Number(cS.input.value) });
  let laws: ScenarioLaws = lawsNow();
  const setLaw = (part: Partial<ScenarioLaws>) => {
    laws = { ...laws, ...part };
    lab({ type: 'laws', laws: part });
  };
  const showLaws = (l: ScenarioLaws) => {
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
  // Undo: the world as it stood before each edit or load, newest last.
  const history: Scenario[] = [];
  const remember = () => {
    const s = now();
    if (!s) return;
    history.push(s);
    if (history.length > HISTORY) history.shift();
    undoBtn.disabled = false;
  };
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
  /** The scenario as things stand now: every body where it is, moving as it is, under the laws set. */
  const now = (): Scenario | null => {
    if (!current) return null;
    const at = new Map((latest?.bodies ?? []).map((b) => [b.id, b]));
    const round = (v: Vec3) => v.map((x) => Math.round(x * 1000) / 1000) as Vec3;
    return {
      ...current,
      laws: { ...laws },
      anomalies: current.anomalies.map((a) => (at.has(a.id) ? { ...a, pos: round(at.get(a.id)!.pos), vel: round(at.get(a.id)!.vel) } : a)),
      units: current.units.map((u) => (at.has(u.id) ? { ...u, pos: round(at.get(u.id)!.pos), vel: round(at.get(u.id)!.vel) } : u)),
      // Things as they stand: the scenario's orders and checks belong to its start, not to now.
      commands: undefined,
      expect: undefined,
      ticks: 300,
    };
  };
  loadBtn.onclick = () => void fetchAndLoad(pick.value, true);
  saveBtn.onclick = async () => {
    const s = now();
    const name = nameIn.value.trim();
    if (!s || !name) return hud.toast('Give the scenario a name to save it as.', 'error');
    const r = await fetch(`${API}/${encodeURIComponent(name)}`, { method: 'POST', body: JSON.stringify({ ...s, name }) });
    const out = (await r.json()) as { ok?: boolean; error?: string };
    if (!r.ok) return hud.toast(`Not saved: ${out.error ?? r.status}`, 'error');
    hud.toast(`Saved lab/scenarios/${name}.json (it runs as a test too).`);
    await list(name);
  };

  // ---- time
  const setSpeed = (speed: number) => {
    deps.setSpeed(speed);
    pause.textContent = speed === 0 ? 'Play' : 'Pause';
  };
  pause.onclick = () => setSpeed(store.speed === 0 ? 1 : 0);
  step1.onclick = () => lab({ type: 'step', ticks: 1 });
  step10.onclick = () => lab({ type: 'step', ticks: 10 });

  // ---- editing: each edit rebuilds the world from the scenario as things stand
  const reload = (edit: (s: Scenario) => void) => {
    const s = now();
    if (!s) return;
    remember();
    edit(s);
    load(s);
  };
  undoBtn.onclick = () => {
    const s = history.pop();
    undoBtn.disabled = history.length === 0;
    if (!s) return hud.toast('Nothing to undo.', 'error');
    load(s);
  };
  scatterBtn.onclick = () => {
    const count = Math.round(Number(scN.value));
    const lightest = Number(scLo.value), heaviest = Number(scHi.value);
    if (!(count >= 1 && lightest > 0 && heaviest >= lightest)) return hud.toast('Scatter needs a count of at least 1 and a weight range from a lightest above 0 to a heaviest no lighter.', 'error');
    let added = 0;
    reload((s) => {
      const out = scatter({
        count, lightest, heaviest, seed: scSeed.value.trim() || 'scatter-1', drift: scDrift.checked,
        sectorRadius: s.radius ?? 1400,
        ships: s.units.map((u) => u.pos),
        taken: s.anomalies.map((a) => ({ pos: a.pos, radius: a.radius })),
        ids: new Set([...s.anomalies, ...s.units].map((b) => b.id)),
      });
      added = out.length;
      s.anomalies.push(...out);
    });
    if (added < count) hud.toast(`Room for only ${added} of ${count}: the sector is crowded.`, 'error');
  };
  clearBtn.onclick = () =>
    reload((s) => {
      s.anomalies = [];
      s.units = [];
    });
  /** An id no body in the scenario has yet. */
  const freshId = (s: Scenario, prefix: string) => {
    let id = '';
    do id = `${prefix}${++counter}`;
    while ([...s.anomalies, ...s.units].some((b) => b.id === id));
    return id;
  };
  /** An edit, then select the body it names once the rebuilt world has arrived. */
  const reloadAndSelect = async (edit: (s: Scenario) => string) => {
    if (!current) return;
    let id = '';
    const done = resynced();
    reload((s) => (id = edit(s)));
    await done;
    select(id);
  };
  addBtn.onclick = () => {
    const t = view.rig.target;
    const v = addPick.value;
    const entry = v.startsWith('a') ? CATALOG_P2[Number(v.slice(1))] : null;
    controls.aimPoint({
      from: [t.x, t.y, t.z],
      label: `Place ${entry ? entry.generator : v.slice(1).replace(/_/g, ' ')}`,
      onPick: (pos) =>
        void reloadAndSelect((s) => {
          if (entry) {
            const id = freshId(s, 'an-l');
            s.anomalies.push({ id, generator: entry.generator, params: { ...entry.params }, radius: entry.radius, pos });
            return id;
          }
          // Clear of every ship already there (never stacked on one).
          const at: Vec3 = [...pos];
          while (s.units.some((u) => Math.hypot(u.pos[0] - at[0], u.pos[1] - at[1], u.pos[2] - at[2]) < 25)) at[2] += 25;
          const id = freshId(s, 'u-l');
          s.units.push({ id, kind: v.slice(1) as UnitKind, pos: at });
          return id;
        }),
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
        const vel = d.map((x) => Math.round((x / l) * speed * 1000) / 1000) as Vec3;
        reload((s) => {
          for (const x of s.anomalies) if (x.id === a.id) x.vel = vel;
        });
      },
    });
  };
  /** The selected anomaly as the scenario has it (its size and radius), for the weight slider. */
  const scenarioAnomaly = () => {
    const a = selectedAnomaly();
    return a ? (current?.anomalies.find((x) => x.id === a.id) ?? null) : null;
  };
  const showWeight = (factor: number | null, mass?: number) => {
    wIn.disabled = factor === null;
    wShow.textContent = factor === null ? 'select an anomaly' : `×${fmt(factor, factor < 1 ? 2 : 1)}${mass !== undefined ? ` · ${fmt(mass)}` : ''}`;
  };
  wIn.addEventListener('input', () => {
    const a = scenarioAnomaly();
    const b = selectedAnomaly();
    if (!a || !b) return;
    weighing = true;
    // Exact: what it weighs goes as its size cubed.
    const factor = 10 ** Number(wIn.value);
    showWeight(factor, (b.mass * factor) / weightFactor(a));
  });
  wIn.addEventListener('change', () => {
    const a = scenarioAnomaly();
    weighing = false;
    if (!a) return;
    const k = Math.cbrt(10 ** Number(wIn.value) / weightFactor(a));
    reload((s) => {
      for (const x of s.anomalies)
        if (x.id === a.id) {
          x.size = Math.round((x.size ?? x.radius) * k * 1000) / 1000;
          x.radius = Math.round(x.radius * k * 1000) / 1000;
        }
    });
  });
  stopBtn.onclick = () => {
    const a = selectedAnomaly();
    if (!a) return hud.toast('Select an anomaly to stop.', 'error');
    reload((s) => {
      for (const x of s.anomalies) if (x.id === a.id) x.vel = [0, 0, 0];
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
  removeBtn.onclick = () => {
    const ids = new Set([...controls.selection, ...(controls.selectedAnomaly ? [controls.selectedAnomaly] : [])]);
    if (!ids.size) return hud.toast('Select a ship or an anomaly first.', 'error');
    reload((s) => {
      s.anomalies = s.anomalies.filter((a) => !ids.has(a.id));
      s.units = s.units.filter((u) => !ids.has(u.id));
    });
  };
  orbitBtn.onclick = () => {
    const id = selected();
    const b = latest?.bodies.find((x) => x.id === id);
    const heavy = latest?.bodies.filter((x) => x.id !== id).sort((p, q) => q.mass - p.mass)[0];
    if (!b || !heavy || !latest) return hud.toast('Select a body, with something heavier to orbit.', 'error');
    // A circular orbit about it: relative speed √(G(M + m)/r) (both masses: the two circle their
    // shared centre), across the line to it and along the chosen plane
    // (r × n lies in the plane and across r; the orbit's own plane holds r, so a body off the
    // chosen plane circles in a tilted one).
    const r = sub3(b.pos, heavy.pos);
    const d = len(r);
    const across = cross3(r, planeNormal());
    const a = len(across);
    if (a < 0.05 * d) return hud.toast('From here it lies straight along the way that plane faces: turn the camera, or choose the other plane.', 'error');
    const speed = Math.sqrt((latest.laws.G * (heavy.mass + b.mass)) / Math.max(d, 1e-6));
    const vel = [0, 1, 2].map((k) => Math.round((heavy.vel[k] + (across[k] / a) * speed) * 1000) / 1000) as Vec3;
    reload((s) => {
      for (const x of [...s.anomalies, ...s.units]) if (x.id === id) x.vel = vel;
    });
  };

  // ---- the Bodies panel: every body, a click to select and focus
  const bodies = new BodiesPanel({
    panels: hud.panels,
    select,
    focus: (id) => (store.latest?.units.some((u) => u.id === id) ? controls.focusUnits([id], true, 'lab bodies') : controls.focusAnomaly(id, 'lab bodies')),
    selected,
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
      planePick.value = s.upright ? 'upright' : 'flat';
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
  truthOn.addEventListener('change', () => hud.setLabTruth(truthOn.checked ? truthOf : null));
  deps.onMessage((m) => {
    if (m.kind === 'labTruth') truths.set(m.anomalyId, m.truth);
  });
  store.on((e) => {
    if (e.type !== 'resync') return;
    truths.clear();
    asked.clear();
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
    bodies.update(m.state);
    field.setField(m.state.field);
    field.setPaths(m.state.paths);
    for (const [s, b] of fast) b.classList.toggle('on', store.speed === s);
    const sa = scenarioAnomaly();
    if (!weighing) {
      const factor = sa ? weightFactor(sa) : null;
      if (factor !== null) wIn.value = String(Math.log10(factor));
      showWeight(factor, selectedAnomaly()?.mass);
    }
    readout.textContent = [pace(m.state.tick), describe(m.state, selected(), sa ? weightFactor(sa) : undefined)].filter(Boolean).join('\n');
  });
  setInterval(() => {
    const focus = latest?.bodies.find((b) => b.id === selected())?.pos;
    const t = view.rig.target;
    lab({
      type: 'state',
      ...(fieldOn.checked
        ? {
            field: {
              center: focus ?? [t.x, t.y, t.z],
              half: 400,
              n: 17,
              // Upright: across the camera's view and straight up.
              ...(planePick.value === 'upright' ? { axes: [[-facing()[2], 0, facing()[0]], [0, 1, 0]] as [Vec3, Vec3] } : {}),
            },
          }
        : {}),
      ...(pathsOn.checked ? { paths: 60 } : {}),
    });
  }, 250);

  void list().then((names) => fetchAndLoad(names.includes('sandbox') ? 'sandbox' : names[0]));
}

function describe(s: LabState, id: string | null, factor?: number): string {
  const b: LabBody | undefined = s.bodies.find((x) => x.id === id);
  const head = `tick ${s.tick} · ${s.bodies.length} bodies · G ${fmt(s.laws.G)} · mass scale ${fmt(s.laws.massScale, 3)} · c ${s.laws.c === null ? '∞' : fmt(s.laws.c, 0)}`;
  if (!b) return `${head}\nSelect a ship or an anomaly to read its truth.`;
  const lines = [
    head,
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
