import { CATALOG_P2 } from '../../content/catalog';
import type { LabBody, LabOp, LabState, Scenario, ScenarioLaws } from '../../shared/lab';
import type { ClientMessage, ServerMessage, UnitKind, Vec3 } from '../../shared/protocol';
import type { Controls } from '../input/controls';
import type { GameView } from '../render/scene';
import type { ClientStore } from '../store';
import { BELOW_BAR, EDGE } from '../ui/framework/layout';
import type { Hud } from '../ui/hud';
import { FieldView } from './fieldView';

// The force lab (dev only, ?lab): any anomaly, ship or law, placed by hand, with the hidden truth
// on show. Scenarios are files in lab/scenarios, saved through the dev server, and each one also
// runs as a test. Nothing here is ever part of the built game.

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
const SHIPS: UnitKind[] = ['witness_frame', 'parallax_scout', 'flow_probe', 'anchor'];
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
  const row = (...kids: (HTMLElement | string)[]) => {
    const r = el('div', 'lab-row');
    r.append(...kids);
    body.append(r);
    return r;
  };
  body.append(el('div', 'lab-note', 'Dev only · shows the hidden truth (masses, pulls). Nothing here is saved to the browser.'));

  const pick = el('select');
  const loadBtn = el('button', '', 'Load');
  row(el('label', '', 'Scenario'), pick, loadBtn);
  const nameIn = el('input');
  nameIn.type = 'text';
  nameIn.placeholder = 'name-to-save-as';
  const saveBtn = el('button', '', 'Save as');
  row(nameIn, saveBtn);

  const slider = (label: string, min: number, max: number, step: number, show: (v: number) => string) => {
    const input = el('input');
    input.type = 'range';
    Object.assign(input, { min: String(min), max: String(max), step: String(step) });
    const v = el('span', 'v');
    row(el('label', '', label), input, v);
    return { input, set: (x: number) => ((input.value = String(x)), (v.textContent = show(x))), show: () => (v.textContent = show(Number(input.value))) };
  };
  const gS = slider('G', 0, 5, 0.01, (x) => fmt(x));
  const mS = slider('Mass scale', -3, 2, 0.01, (x) => fmt(10 ** x, 3));
  const cS = slider('Light speed', 1, 4, 0.01, (x) => `${fmt(10 ** x, 0)} u/s`);
  const noLight = el('input');
  noLight.type = 'checkbox';
  row(el('label', '', ''), noLight, 'no light-speed effects (the game)');
  const relNote = el('div', 'lab-note', 'Relativity preview: time dilation and Spin only. No light delay yet, so this is partial physics.');
  body.append(relNote);

  const pause = el('button', '', 'Pause');
  const step1 = el('button', '', 'Step 1 tick');
  const step10 = el('button', '', 'Step 1 s');
  row(el('label', '', 'Time'), pause, step1, step10);

  const addPick = el('select');
  for (const [i, e] of CATALOG_P2.entries()) addPick.append(new Option(`${e.generator} ${JSON.stringify(e.params)}`, 'a' + i));
  for (const k of SHIPS) addPick.append(new Option(`ship: ${k}`, 's' + k));
  const addBtn = el('button', '', 'Add at view centre');
  row(addPick, addBtn);
  const removeBtn = el('button', '', 'Remove selected');
  const orbitBtn = el('button', '', 'Orbit the heaviest');
  row(removeBtn, orbitBtn);

  const fieldOn = el('input');
  fieldOn.type = 'checkbox';
  const pathsOn = el('input');
  pathsOn.type = 'checkbox';
  row(el('label', '', 'Gravity view'), fieldOn, 'field', pathsOn, 'free-fall paths (60 s)');
  const readout = el('pre', 'lab-readout');
  body.append(readout);

  // ---- laws
  const lawsNow = (): ScenarioLaws => ({ G: Number(gS.input.value), massScale: 10 ** Number(mS.input.value), c: noLight.checked ? null : 10 ** Number(cS.input.value) });
  const showLaws = (l: ScenarioLaws) => {
    gS.set(l.G);
    mS.set(Math.log10(Math.max(l.massScale, 1e-3)));
    noLight.checked = l.c === null;
    cS.set(Math.log10(l.c ?? 1000));
    relNote.hidden = l.c === null;
  };
  for (const s of [gS, mS, cS]) s.input.addEventListener('input', () => (s.show(), lab({ type: 'laws', laws: lawsNow() })));
  noLight.addEventListener('change', () => ((relNote.hidden = noLight.checked), lab({ type: 'laws', laws: { c: lawsNow().c } })));

  // ---- scenarios
  const list = async (select?: string) => {
    const names = (await (await fetch(API)).json()) as string[];
    pick.innerHTML = '';
    for (const n of names) pick.append(new Option(n, n));
    if (select && names.includes(select)) pick.value = select;
    return names;
  };
  const load = (s: Scenario) => {
    current = JSON.parse(JSON.stringify(s)) as Scenario;
    showLaws(s.laws);
    lab({ type: 'load', scenario: s });
  };
  const fetchAndLoad = async (name: string) => load((await (await fetch(`${API}/${name}`)).json()) as Scenario);
  /** The scenario as things stand now: every body where it is, moving as it is, under the laws set. */
  const now = (): Scenario | null => {
    if (!current) return null;
    const at = new Map((latest?.bodies ?? []).map((b) => [b.id, b]));
    const round = (v: Vec3) => v.map((x) => Math.round(x * 1000) / 1000) as Vec3;
    return {
      ...current,
      laws: lawsNow(),
      anomalies: current.anomalies.map((a) => (at.has(a.id) ? { ...a, pos: round(at.get(a.id)!.pos), vel: round(at.get(a.id)!.vel) } : a)),
      units: current.units.map((u) => (at.has(u.id) ? { ...u, pos: round(at.get(u.id)!.pos), vel: round(at.get(u.id)!.vel) } : u)),
      commands: undefined,
      expect: undefined,
      ticks: 300,
    };
  };
  loadBtn.onclick = () => void fetchAndLoad(pick.value);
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
  pause.onclick = () => {
    const paused = store.speed === 0;
    deps.setSpeed(paused ? 1 : 0);
    pause.textContent = paused ? 'Pause' : 'Play';
  };
  step1.onclick = () => lab({ type: 'step', ticks: 1 });
  step10.onclick = () => lab({ type: 'step', ticks: 10 });

  // ---- editing: each edit rebuilds the world from the scenario as things stand
  const reload = (edit: (s: Scenario) => void) => {
    const s = now();
    if (!s) return;
    edit(s);
    load(s);
  };
  addBtn.onclick = () =>
    reload((s) => {
      const t = view.rig.target;
      const pos: Vec3 = [Math.round(t.x), Math.round(t.y), Math.round(t.z)];
      const v = addPick.value;
      if (v.startsWith('a')) {
        const e = CATALOG_P2[Number(v.slice(1))];
        s.anomalies.push({ id: `an-l${++counter}`, generator: e.generator, params: { ...e.params }, radius: e.radius, pos });
      } else s.units.push({ id: `u-l${++counter}`, kind: v.slice(1) as UnitKind, pos: [pos[0] + 20, pos[1], pos[2]] });
    });
  const selected = (): string | null => controls.selectedAnomaly ?? [...controls.selection][0] ?? null;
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
    // A circular orbit in the horizontal plane: speed √(G·M/r), across the line to it.
    const r: Vec3 = [b.pos[0] - heavy.pos[0], 0, b.pos[2] - heavy.pos[2]];
    const d = len(r);
    const speed = Math.sqrt((latest.laws.G * heavy.mass) / Math.max(d, 1e-6));
    const vel: Vec3 = [heavy.vel[0] - (r[2] / d) * speed, heavy.vel[1], heavy.vel[2] + (r[0] / d) * speed];
    reload((s) => {
      for (const x of [...s.anomalies, ...s.units]) if (x.id === id) x.vel = vel;
    });
  };

  // ---- the truth, four times a second
  deps.onMessage((m) => {
    if (m.kind !== 'labState') return;
    latest = m.state;
    field.setField(m.state.field);
    field.setPaths(m.state.paths);
    readout.textContent = describe(m.state, selected());
  });
  setInterval(() => {
    const focus = latest?.bodies.find((b) => b.id === selected())?.pos;
    const t = view.rig.target;
    lab({
      type: 'state',
      ...(fieldOn.checked ? { field: { center: focus ?? [t.x, t.y, t.z], half: 400, n: 17 } } : {}),
      ...(pathsOn.checked ? { paths: 60 } : {}),
    });
  }, 250);

  void list().then((names) => fetchAndLoad(names.includes('sandbox') ? 'sandbox' : names[0]));
}

function describe(s: LabState, id: string | null): string {
  const b: LabBody | undefined = s.bodies.find((x) => x.id === id);
  const head = `tick ${s.tick} · ${s.bodies.length} bodies · G ${fmt(s.laws.G)} · mass scale ${fmt(s.laws.massScale, 3)} · c ${s.laws.c === null ? '∞' : fmt(s.laws.c, 0)}`;
  if (!b) return `${head}\nSelect a ship or an anomaly to read its truth.`;
  const lines = [
    head,
    `${b.label} (${b.generator ?? b.kind})`,
    `mass ${fmt(b.mass)} · radius ${fmt(b.radius, 1)}`,
    `speed ${fmt(len(b.vel))} u/s · pull ${fmt(len(b.pull), 3)} u/s²`,
  ];
  if (b.strain !== undefined) lines.push(`engines ${Math.round(b.strain * 100)}%`);
  if (s.laws.c !== null) lines.push(`clock rate ${b.clockRate.toFixed(4)}${b.spin ? ` · spin |J| ${fmt(len(b.spin))}` : ''}`);
  return lines.join('\n');
}
