import { goneFromSpace, type Discovery, type Vec3 } from '../../shared/protocol';
import type { Frame } from '../store';
import type { GameView } from './scene';

/** Crisp DOM labels positioned over the 3D view. Anomalies always; ships when zoomed out or selected. */
export class Labels {
  private readonly els = new Map<string, HTMLDivElement>();

  constructor(private readonly root: HTMLElement) {}

  private el(id: string, cls: string): HTMLDivElement {
    let e = this.els.get(id);
    if (!e) {
      e = document.createElement('div');
      this.root.appendChild(e);
      this.els.set(id, e);
    }
    e.className = 'label ' + cls;
    return e;
  }

  update(frame: Frame, view: GameView, selection: Set<string>, discoveries: Map<string, Discovery>, groupsOf: (unitId: string) => number[], galaxies: readonly { id: string; name: string; pos: Vec3 }[] = [], names = true): void {
    const live = new Set<string>();
    // Each other galaxy's name under its smudge in the sky (build order step 10c).
    for (const g of galaxies) {
      const s = view.toScreen(g.pos);
      if (!s.visible) continue;
      const id = `galaxy:${g.id}`;
      const e = this.el(id, 'galaxy');
      e.textContent = g.name;
      e.style.transform = `translate(${Math.round(s.x - e.offsetWidth / 2)}px, ${Math.round(s.y + 16)}px)`;
      live.add(id);
    }
    const blend = view.rig.mapBlend;
    // Ships' and sightings' names are a setting (build order step 11g); the galaxies' stay.
    for (const u of names ? frame.units : []) {
      const show = blend > 0.35 || selection.has(u.id);
      if (!show) continue;
      const s = view.toScreen(u.ipos);
      if (!s.visible) continue;
      const e = this.el(u.id, selection.has(u.id) ? 'unit selected' : 'unit');
      const groups = groupsOf(u.id);
      e.textContent = groups.length ? `${u.name} [${groups.join(' ')}]` : u.name;
      e.style.transform = `translate(${Math.round(s.x + 12)}px, ${Math.round(s.y - 8)}px)`;
      live.add(u.id);
    }
    for (const a of names ? frame.anomalies.filter((x) => !goneFromSpace(x)) : []) {
      const s = view.toScreen(a.pos);
      if (!s.visible) continue;
      const d = a.discoveryId ? discoveries.get(a.discoveryId) : undefined;
      const e = this.el(a.id, 'anomaly ' + a.state);
      e.textContent = d ? `${a.designation} · ${d.name}` : a.designation;
      const r = view.screenRadius(a.pos, a.radius);
      e.style.transform = `translate(${Math.round(s.x - e.offsetWidth / 2)}px, ${Math.round(s.y + Math.min(r, 220) + 10)}px)`;
      live.add(a.id);
    }
    for (const [id, e] of this.els) e.style.display = live.has(id) ? '' : 'none';
  }
}
