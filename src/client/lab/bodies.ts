import type { LabBody, LabState } from '../../shared/lab';
import { BELOW_BAR, EDGE, GAP } from '../ui/framework/layout';
import type { Panel, PanelManager } from '../ui/framework/panels';
import { tip } from '../ui/framework/tooltips';
import { fmt } from './fmt';
import { familyOf } from '../../sim/ruleFamilies';

// The force lab's Bodies panel (dev only): every body in the lab world with its kind, weight,
// speed and steps a tick, from the hidden truth the lab already shows. A click selects a body and brings the camera
// to it; a tick keeps a field of pull round it. Rows are rebuilt only when the set of bodies changes, so a click never lands on a row
// being replaced; otherwise only their numbers change.

export interface BodiesDeps {
  panels: PanelManager;
  /** Select this body, as a click on it in the view would. */
  select(id: string): void;
  /** Bring the camera to it, as Focus does. */
  focus(id: string): void;
  /** The selected body, if any. */
  selected(): string | null;
  /** Whether a field of pull is kept round this body. */
  sphere(id: string): boolean;
  /** Keep a field of pull round this body, or stop. */
  setSphere(id: string, on: boolean): void;
  /** Every body has a field (Gravity view's every body), so the ticks are all on and fixed. */
  everySphere(): boolean;
}


/** Anomalies first, heaviest first; then ships, in the world's order. */
export function bodyOrder(bodies: readonly LabBody[]): LabBody[] {
  const anomalies = bodies.filter((b) => b.kind === 'anomaly').sort((a, b) => b.mass - a.mass || a.id.localeCompare(b.id));
  return [...anomalies, ...bodies.filter((b) => b.kind !== 'anomaly')];
}

export class BodiesPanel {
  readonly panel: Panel;
  private readonly list: HTMLTableSectionElement;
  private readonly empty: HTMLElement;
  private shown = '';
  private readonly rows = new Map<string, { tr: HTMLTableRowElement; weight: HTMLElement; speed: HTMLElement; steps: HTMLElement; sphere: HTMLInputElement }>();

  constructor(private readonly deps: BodiesDeps) {
    this.panel = deps.panels.register({
      id: 'labBodies', title: 'Bodies', kind: 'panel', className: 'lab-bodies', min: { w: 240, h: 90 },
      defaults: (vp) => ({ x: vp.w - EDGE - 320 - GAP - 300, y: BELOW_BAR + 300, w: 300, h: 0 }),
    });
    const body = this.panel.body;
    body.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'bodies-wrap';
    const table = document.createElement('table');
    table.className = 'bodies';
    const head = table.createTHead().insertRow();
    for (const [text, what] of [
      ['Body', 'Its designation or ship name'],
      ['Kind', 'What it is: the object (hidden truth) or the ship class'],
      ['Weight', 'What it truly weighs (hidden truth)'],
      ['Speed', 'How fast it moves, in units a second'],
      ['Steps', 'How many steps it took last tick: 1 in open space, up to 256 in a close pass (the finest of its pairs). Ships always take whole ticks'],
      ['Field', 'Keep a field of pull round it (Gravity view), as well as round the selected body'],
    ]) {
      const th = document.createElement('th');
      th.textContent = text;
      head.append(tip(th, what));
    }
    this.list = table.createTBody();
    wrap.append(table);
    this.empty = document.createElement('div');
    this.empty.className = 'lab-note';
    this.empty.textContent = 'Nothing in this world yet: Place or Scatter something.';
    body.append(wrap, this.empty);
  }

  update(state: LabState): void {
    const bodies = bodyOrder(state.bodies);
    const ids = bodies.map((b) => b.id).join(',');
    if (ids !== this.shown) this.rebuild(bodies, ids);
    const sel = this.deps.selected();
    const every = this.deps.everySphere();
    for (const b of bodies) {
      const r = this.rows.get(b.id)!;
      r.sphere.checked = every || this.deps.sphere(b.id);
      r.sphere.disabled = every;
      r.weight.textContent = fmt(b.mass);
      const speed = Math.hypot(b.vel[0], b.vel[1], b.vel[2]);
      r.speed.textContent = fmt(speed) + (state.laws.c !== null ? ` · ${(speed / state.laws.c).toFixed(2)} c` : '');
      r.steps.textContent = b.steps === undefined ? '–' : String(b.steps);
      r.tr.classList.toggle('on', b.id === sel);
    }
  }

  private rebuild(bodies: LabBody[], ids: string): void {
    this.shown = ids;
    this.rows.clear();
    this.list.innerHTML = '';
    this.empty.hidden = bodies.length > 0;
    for (const b of bodies) {
      const tr = this.list.insertRow();
      const cell = (text: string) => {
        const td = tr.insertCell();
        td.textContent = text;
        return td;
      };
      cell(b.label);
      cell(b.generator ? familyOf(b.generator)?.label ?? b.generator : b.kind.replace(/_/g, ' '));
      const weight = cell('');
      const speed = cell('');
      const steps = cell('');
      const sphere = document.createElement('input');
      sphere.type = 'checkbox';
      tip(sphere, () => (this.deps.everySphere() ? 'Every body has a field: untick every body (Gravity view) to choose' : `Keep a field of pull round ${b.label}`));
      // A tick is not a click on the row: it neither selects nor moves the camera.
      sphere.onclick = (e) => e.stopPropagation();
      sphere.onchange = () => this.deps.setSphere(b.id, sphere.checked);
      tr.insertCell().append(sphere);
      tip(tr, `Select ${b.label} and bring the camera to it`);
      tr.onclick = () => {
        this.deps.select(b.id);
        this.deps.focus(b.id);
      };
      this.rows.set(b.id, { tr, weight, speed, steps, sphere });
    }
  }
}
