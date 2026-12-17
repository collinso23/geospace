import * as THREE from 'three';
import { LAB_SPEEDS } from '../shared/lab';
import { SPEEDS, type ClientMessage, type Command, type SaveFile } from '../shared/protocol';
import { QUEUEABLE } from '../shared/queue';
import { installAgentApi } from './agentApi';
import { CameraRecorder } from './debug/cameraRecorder';
import { Controls } from './input/controls';
import { WorkerTransport, type Transport } from './net';
import { WatchTransport, anotherTabPlaying, broadcastPlay } from './watch';
import { Labels } from './render/labels';
import { GameView } from './render/scene';
import { ClientStore } from './store';
import { PathAheadTracker } from './pathAheadView';
import { Companion } from './ui/companion';
import { settings } from './ui/framework/settings';
import { Tooltips } from './ui/framework/tooltips';
import { Hud } from './ui/hud';
import './style.css';

/**
 * Watching another tab's game (a dev tool, 2026-12-03): ?watch in the address. No world of its own:
 * it shows the playing tab's, live and read-only, following its camera or with its own.
 */
const WATCH = new URLSearchParams(location.search).has('watch');
/** The force lab: the dev server only, with ?lab in the address. A lab world is never saved. */
const LAB = import.meta.env.DEV && !WATCH && new URLSearchParams(location.search).has('lab');

const canvas = document.getElementById('view') as HTMLCanvasElement;
const watcher = WATCH ? new WatchTransport() : null;
const transport: Transport = watcher ?? new WorkerTransport();
const store = new ClientStore();
const view = new GameView(canvas);
const send = (m: ClientMessage) => transport.send(m);
const recorder = new CameraRecorder();

function issue(command: Command): Promise<{ ok: boolean; error?: string; note?: string }> {
  if (watcher) {
    const error = 'Watching: orders belong to the tab being watched.';
    hud?.toast(error, 'error');
    return Promise.resolve({ ok: false, error });
  }
  // Holding the queue modifier (Shift, by default), an order waits its turn (step 11's playtest).
  if (QUEUEABLE.has(command.type) && controls.queueHeld()) command = { ...command, queue: true } as Command;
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
  cycleFocus: () => hud.cycleFocus(),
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
// Watching: follow the player's camera (and what they select) until told otherwise.
let following = true;
hud = new Hud(document.getElementById('hud')!, {
  store, controls, view, send, issue, setSpeed, say: (text) => companion.say(text), lab: LAB, pathAhead: () => paths.current, pathOf: (id) => paths.of(id),
  ...(watcher ? { watch: { watching: () => watcher.watching, following: () => following, setFollowing: (on: boolean) => (following = on) } } : {}),
});
// Playing: a watching tab, if any, sees this world, this camera and this selection. The camera as it
// is heading (set at once by any move), not as far as it has eased: a tab out of sight draws no
// frames, so its easing stops while it is watched from another tab; the watcher eases there itself.
if (!watcher)
  broadcastPlay(store, transport, () => {
    const r = view.rig;
    const t = r.desiredTarget;
    return { galaxy: store.galaxyInView, target: [t.x, t.y, t.z], distance: r.desiredDistance, yaw: r.desiredYaw, pitch: r.desiredPitch, selection: [...controls.selection], anomaly: controls.selectedAnomaly };
  }, !LAB);
let followedSelection = '';
/** A watching tab following: the player's galaxy, camera and selection, eased. */
function followPlayer(): void {
  const p = watcher?.pose;
  if (!p || !following) return;
  if (store.galaxyInView !== p.galaxy) controls.showGalaxy(p.galaxy, 'none', 'watch');
  view.rig.aim(new THREE.Vector3(...p.target), p.distance, p.yaw, p.pitch);
  const chosen = `${p.selection.join(' ')}|${p.anomaly}`;
  if (chosen === followedSelection) return;
  followedSelection = chosen;
  controls.select(p.selection);
  controls.selectAnomaly(p.anomaly);
}
const labels = new Labels(document.getElementById('labels')!);
const companion = new Companion(hud.lens.body, store, hud.lens.frame);
installAgentApi({ store, send, issue, plate: (id) => hud.plateSvg(id), watching: WATCH });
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
if (import.meta.hot && !LAB && !WATCH) {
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
  if (e.type !== 'resync' || WATCH) return;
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
// A watched force-lab world: its border, as the lab draws it (the lab's panel isn't loaded here).
if (watcher) transport.onMessage((m) => m.kind === 'labState' && view.setEdge(m.state.edge));
// Opening the game picks up its autosave (the step 10 playtest: a reload or a crash loses nothing),
// unless the dev server's resume holds a newer world, or another tab plays the game already: then a
// new world here, and the choice of watching that tab instead.
if (LAB || WATCH || resume) send({ kind: 'hello' });
else
  void anotherTabPlaying().then((elsewhere) => {
    if (!elsewhere) return send({ kind: 'hello', resume: true });
    send({ kind: 'hello' });
    hud.openElsewhere(() => (location.search = '?watch'));
  });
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
    followPlayer();
    paths.update(store, controls, settings.choice('view.pathAhead'));
    view.setPaths(paths.drawn());
    view.render(
      frame,
      { selection: controls.selection, selectedAnomaly: controls.selectedAnomaly, gizmo: controls.gizmo, grid: settings.flag('view.spaceGrid'), coverage: settings.choice('view.coverage'), aids: { mapGrid: settings.flag('view.mapGrid'), orderLines: settings.flag('view.orderLines'), tethers: settings.flag('view.tethers'), trails: settings.flag('view.trails'), bearings: settings.flag('view.bearings'), soundings: settings.flag('view.soundings'), clockRings: settings.flag('view.clockRings') }, slotLines: settings.flag('view.slotLines'), cloudPointSize: settings.num('view.cloudPointSize'), edgeBrightness: settings.num('view.edgeBrightness'), soundings: [...store.soundings.values()].filter((s) => store.inView(s.galaxy)), rimSoundings: [...store.rimSoundings.values()].filter((s) => store.inView(s.galaxy)), unseen: (store.latest?.unseen ?? []).filter((x) => store.inView(x.galaxy)) },
      dt,
    );
    recorder.sample(now, view.rig, controls.heldInput());
    labels.update(frame, view, controls.selection, store.discoveries, (id) => controls.groups.groupsOf(id), view.galaxyLabels(), settings.flag('view.labels'));
    hud.update(frame, dt);
  }
  companion.tick(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
