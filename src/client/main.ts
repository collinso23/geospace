import * as THREE from 'three';
import { SPEEDS, type ClientMessage, type Command } from '../shared/protocol';
import { installAgentApi } from './agentApi';
import { Controls } from './input/controls';
import { WorkerTransport } from './net';
import { Labels } from './render/labels';
import { GameView } from './render/scene';
import { ClientStore } from './store';
import { Companion } from './ui/companion';
import { Hud } from './ui/hud';
import './style.css';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const transport = new WorkerTransport();
const store = new ClientStore();
const view = new GameView(canvas);
const send = (m: ClientMessage) => transport.send(m);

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

let hud: Hud;
const controls = new Controls(canvas, view, store, {
  issue: (c) => void issue(c),
  setSpeed,
  togglePause: () => setSpeed(store.speed > 0 ? 0 : resumeSpeed),
  stepSpeed: (dir) => {
    const live = SPEEDS.filter((s) => s > 0);
    const i = live.indexOf(store.speed as (typeof live)[number]);
    setSpeed(live[Math.min(live.length - 1, Math.max(0, (i < 0 ? 2 : i) + dir))]);
  },
  selectionChanged: () => {},
  openHelp: () => hud.openHelp(),
  closeModal: () => hud.closeModal(),
});
hud = new Hud(document.getElementById('hud')!, { store, controls, send, issue, setSpeed });
const labels = new Labels(document.getElementById('labels')!);
const companion = new Companion(document.getElementById('companion')!, store);
installAgentApi({ store, send, issue, plate: (id) => hud.plateSvg(id) });

// Frame the fleet whenever a world (re)starts.
store.on((e) => {
  if (e.type !== 'resync') return;
  const units = store.latest?.units ?? [];
  if (units.length === 0) return;
  const c = new THREE.Vector3();
  for (const u of units) c.add(new THREE.Vector3(...u.pos));
  c.multiplyScalar(1 / units.length);
  view.rig.focus(c, 170);
});

transport.onMessage((m) => store.apply(m));
send({ kind: 'hello' });

let last = performance.now();
function loop(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  store.advance(dt);
  const frame = store.frame();
  if (frame) {
    controls.tick(frame, dt);
    view.render(frame, { selection: controls.selection, selectedAnomaly: controls.selectedAnomaly, gizmo: controls.gizmo }, dt);
    labels.update(frame, view, controls.selection, store.discoveries);
    hud.update(frame, dt);
  }
  companion.tick(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
