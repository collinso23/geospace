import type { Snapshot } from '../../shared/protocol';
import { ENERGY_FORMS } from '../../shared/protocol';
import { ENERGY, RESEARCH, fmtEnergy } from '../../sim/economy';
import { KIND_NAME, KINDS } from '../../sim/kinds';
import { UPGRADES } from '../../sim/research';
import { aOrAn } from '../../shared/words';
import { FORM_NAME, FORM_WHAT } from './energyWords';
import { tip } from './framework/tooltips';

// The top bar's resources (step 12, Part 5; the mockup's part 1): the Mothership's store in its three forms,
// the research points, and the fleet against its limit, as the strategy games players know show theirs.
// Hidden in a world with no economy. The Mothership's own panel has its store in full.

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
const setText = (e: HTMLElement, text: string) => void (e.textContent !== text && (e.textContent = text));
/** Short, for the top bar's room ("500K / 3M"): the Mothership's panel has them exact. */
const SHORT = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

export class TopResources {
  readonly el = h('div', 'top-res');
  private readonly values = new Map<string, HTMLElement>();
  /** The store's exact amounts, for each form's tip. */
  private exact: Partial<Record<string, string>> = {};

  constructor() {
    const cell = (id: string, label: string, what: string) => {
      const c = tip(h('span', `top-res-cell ${id}`), () => (this.exact[id] ? `${this.exact[id]}. ${what}` : what));
      const value = h('span', 'top-res-value');
      c.append(h('span', 'top-res-label', label), value);
      this.values.set(id, value);
      this.el.append(c);
    };
    for (const f of ENERGY_FORMS) cell(f, FORM_NAME[f], `${FORM_WHAT[f]} In the ${KIND_NAME.mothership}’s store, against its limit; stored energy weighs E/c².`);
    cell('research', 'Research', `Points earned by confirmed sightings: the first of a kind ${RESEARCH.first}, each later one ${RESEARCH.repeat}, and ${RESEARCH.perDimension} for each dimension past three. A provisional verdict earns none. They are spent on upgrades at ${aOrAn(KIND_NAME.research_station)}, paid when each starts`);
    cell('fleet', 'Fleet', `Every ship and structure you have, in every galaxy, counting one being built, against the ${UPGRADES.fleet.label.toLowerCase()} (research raises it)`);
    this.el.hidden = true;
  }

  update(s: Snapshot | null): void {
    const e = s?.economy;
    this.el.hidden = !e;
    if (!s || !e) return;
    const home = s.units.find((u) => KINDS[u.kind].home && u.stores);
    for (const f of ENERGY_FORMS) {
      const v = this.values.get(f)!;
      setText(v, home?.stores ? `${SHORT.format(home.stores[f])} / ${SHORT.format(ENERGY.capacity[f])}` : '—');
      this.exact[f] = home?.stores ? `${FORM_NAME[f]}: ${fmtEnergy(home.stores[f])} of ${fmtEnergy(ENERGY.capacity[f])}` : '';
    }
    setText(this.values.get('research')!, `${e.research}`);
    const fleet = s.units.length + s.units.filter((u) => u.yard?.job === 'ship').length;
    setText(this.values.get('fleet')!, `${fleet} / ${e.fleetLimit}`);
  }
}
