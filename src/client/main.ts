import * as THREE from 'three';
import { LAB_SPEEDS } from '../shared/lab';
import { SPEEDS, type ClientMessage, type Command, type SaveFile } from '../shared/protocol';
import { installAgentApi } from './agentApi';
import { CameraRecorder } from './debug/cameraRecorder';
import { Controls } from './input/controls';
import { WorkerTransport } from './net';
import { Labels } from './render/labels';
import { GameView } from './render/scene';
import { ClientStore } from './store';
import { PathAheadTracker } from './pathAheadView';
import { Companion } from './ui/companion';
import { settings } from './ui/framework/settings';
import { Tooltips } from './ui/framework/tooltips';
import { Hud } from './ui/hud';
import './style.css';

/** The force lab: the dev server only, with ?lab in the address. A lab world is never saved. */
const LAB = import.meta.env.DEV && new URLSearchParams(location.search).has('lab');

const canvas = document.getElementById('view') as HTMLCanvasElement;
const transport = new WorkerTransport();
const store = new ClientStore();
const view = new GameView(canvas);
const send = (m: ClientMessage) => transport.send(m);
const recorder = new CameraRecorder();

function issue(command: Command): Promise<{ ok: boolean; error?: string }> {
  const { requestId, result } = store.track();
  send({ kind: 'command', requestId, command });
  return result;
}

let resumeSpeed = 1;
function setSpeed(speed: number): void {
  if (speed > 0) resumeSpeed = speed;
  send({ kind: 'setSpeed', speed });
}

// The path ahead of the selected sighting or riding pair (build order step 10c, Part 5).
const paths = new PathAheadTracker();
let hud: Hud;
const controls = new Controls(canvas, view, store, {
  // A refusal shows once, through the store's error event (the HUD toasts it).
  issue: (c) => void issue(c),
  setSpeed,
  togglePause: () => setSpeed(store.speed > 0 ? 0 : resumeSpeed),
  stepSpeed: (dir) => {
    // The lab's faster speeds come after the game's.
    const live: number[] = [...SPEEDS, ...(LAB ? LAB_SPEEDS : [])].filter((s) => s > 0);
    const i = live.indexOf(store.speed);
    setSpeed(live[Math.min(live.length - 1, Math.max(0, (i < 0 ? 2 : i) + dir))]);
  },
  selectionChanged: () => {},
  openHelp: () => hud.openHelp(),
  openSettings: () => hud.openSettings(),
  openLogbook: () => hud.toggleLogbook(),
  togglePanel: (id) => hud.panels.get(id)?.toggle(),
  toast: (message, kind) => hud.toast(message, kind),
  closeModal: () => hud.closeModal(),
  markIncident: () => {
    const n = recorder.mark(store.latest?.tick ?? 0, view.rig, controls.heldInput(), controls.inputLog);
    hud.toast(`Camera moment #${n} marked and saved for debugging.`);
  },
});
hud = new Hud(document.getElementById('hud')!, { store, controls, send, issue, setSpeed, say: (text) => companion.say(text), lab: LAB, pathAhead: () => paths.current });
const labels = new Labels(document.getElementById('labels')!);
const companion = new Companion(hud.lens.body, store, hud.lens.frame);
installAgentApi({ store, send, issue, plate: (id) => hud.plateSvg(id) });
const tooltips = new Tooltips(document.getElementById('hud')!, canvas);
tooltips.setBusy(() => controls.busy);
tooltips.setScene((x, y) => hud.sceneTip(x, y));

// ---- dev: keep the playtest world (and camera) across code reloads
interface DevResume {
  save: SaveFile;
  speed: number;
  cam: { target: [number, number, number]; distance: number; yaw: number; pitch: number };
}
const RESUME_KEY = 'geometrica.dev.resume';
let resume: DevResume | null = null;
if (import.meta.hot && !LAB) {
  try {
    const raw = sessionStorage.getItem(RESUME_KEY);
    sessionStorage.removeItem(RESUME_KEY);
    resume = raw ? (JSON.parse(raw) as DevResume) : null;
  } catch {
    resume = null;
  }
  // Start from the resumed world, so a second reload before the first save lands still keeps it.
  let latest: SaveFile | null = resume?.save ?? null;
  store.on((e) => {
    if (e.type === 'save') latest = e.save;
  });
  setInterval(() => send({ kind: 'requestSave' }), 2000);
  import.meta.hot.on('vite:beforeFullReload', () => {
    if (!latest) return;
    const r = view.rig;
    const state: DevResume = {
      save: latest,
      speed: store.speed,
      cam: { target: [r.target.x, r.target.y, r.target.z], distance: r.distance, yaw: r.yaw, pitch: r.pitch },
    };
    try {
      sessionStorage.setItem(RESUME_KEY, JSON.stringify(state));
    } catch {
      /* best-effort */
    }
  });
}
(window as unknown as { __geoDebug: unknown }).__geoDebug = {
  input: () => controls.inputLog,
  camera: () => recorder.entries,
  incidents: () => CameraRecorder.incidents(),
  /** Where a ship or sighting is on screen (viewport pixels), from the client's own frame: for scripted checks. */
  screenOf: (id: string) => {
    const f = store.frame();
    const p = f?.units.find((u) => u.id === id)?.ipos ?? f?.anomalies.find((a) => a.id === id)?.pos;
    if (!p) return null;
    const s = view.toScreen(p);
    const rect = canvas.getBoundingClientRect();
    return { x: Math.round(rect.left + s.x), y: Math.round(rect.top + s.y), visible: s.visible };
  },
};

// The galaxy in view (build order step 10c): its landmarks, and every other galaxy a smudge in its sky.
store.on((e) => {
  if (e.type !== 'welcome' && e.type !== 'view') return;
  view.setLayout(store.inViewGalaxy?.layout ?? store.layout);
  view.setGalaxies(store.galaxies, store.galaxyInView);
});

// Frame the fleet whenever a world (re)starts — or restore the camera after a dev reload.
store.on((e) => {
  if (e.type !== 'resync') return;
  // Control groups survive reloads and loaded saves; a new world starts without any.
  const tick = store.latest?.tick ?? 0;
  if (LAB) {
    // Nothing a lab world does is kept: not even control groups.
  } else if (tick > 0) controls.groups.load(store.sectorId);
  else if (!resume) controls.groups.clear(store.sectorId);
  if (resume && tick > 0) {
    const c = resume.cam;
    view.rig.set(new THREE.Vector3(...c.target), c.distance, c.yaw, c.pitch);
    if (resume.speed !== 1) setSpeed(resume.speed);
    resume = null;
    return;
  }
  // The galaxy with the fleet in view (build order step 10c): a loaded world may have none at home.
  const fleet = (store.latest?.units ?? []).filter((u) => !u.dockedIn);
  if (fleet.length && !fleet.some((u) => store.inView(u.galaxy))) store.setGalaxyInView(store.frameOf(fleet[0].galaxy));
  const units = fleet.filter((u) => store.inView(u.galaxy));
  if (units.length === 0) return;
  const c = new THREE.Vector3();
  for (const u of units) c.add(new THREE.Vector3(...u.pos));
  c.multiplyScalar(1 / units.length);
  view.rig.focus(c, 170, null, 'new world');
});

transport.onMessage((m) => store.apply(m));
send({ kind: 'hello' });
// Loaded only in the lab: a built game doesn't contain it.
if (LAB) void import('./lab/lab').then((m) => m.startLab({ send, onMessage: (cb) => transport.onMessage(cb), store, view, hud, controls, setSpeed }));
if (resume) {
  send({ kind: 'load', save: resume.save });
  // A world from older rules can't be replayed: the fresh world from 'hello' stays, and says so.
  const off = store.on((e) => {
    if (e.type === 'resync' && (store.latest?.tick ?? 0) > 0) off();
    if (e.type !== 'error' || !resume) return;
    resume = null;
    off();
    hud.toast('A new world has started.');
  });
}

let last = performance.now();
function loop(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  store.advance(dt);
  const frame = store.frame();
  if (frame) {
    controls.tick(frame, dt);
    paths.update(store, controls, settings.flag('view.pathAhead'));
    view.setPath(paths.current);
    view.render(
      frame,
      { selection: controls.selection, selectedAnomaly: controls.selectedAnomaly, gizmo: controls.gizmo, grid: settings.flag('view.spaceGrid'), slotLines: settings.flag('view.slotLines'), cloudPointSize: settings.num('view.cloudPointSize'), edgeBrightness: settings.num('view.edgeBrightness'), soundings: [...store.soundings.values()].filter((s) => store.inView(s.galaxy)), rimSoundings: [...store.rimSoundings.values()].filter((s) => store.inView(s.galaxy)), unseen: (store.latest?.unseen ?? []).filter((x) => store.inView(x.galaxy)) },
      dt,
    );
    recorder.sample(now, view.rig, controls.heldInput());
    labels.update(frame, view, controls.selection, store.discoveries, (id) => controls.groups.groupsOf(id), view.galaxyLabels());
    hud.update(frame, dt);
  }
  companion.tick(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
