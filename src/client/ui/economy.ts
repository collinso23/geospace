import type { Command, Discovery, EnergyForm, Snapshot, UnitView } from '../../shared/protocol';
import { ENERGY_FORMS } from '../../shared/protocol';
import { ENERGY, convertResult, fmtDuration, fmtEnergy, storeTotal, storeWeight } from '../../sim/economy';
import type { Panel } from './framework/panels';
import { button, tip } from './framework/tooltips';
import { KINDS } from '../../sim/kinds';

// The Economy panel (build order step 11a): the Mothership's store in its three forms, the reactor,
// converting between forms, and the research points confirmations have earned. The same numbers an
// agent reads in getView() (pillar 3).

const NAME: Record<EnergyForm, string> = { spin: 'Spin', rhythm: 'Rhythm', heat: 'Heat' };
const WHAT: Record<EnergyForm, string> = {
  spin: 'Spin: orderly turning, as a flywheel holds it. The Mothership’s ride runs on it, refilling its charge from here while it isn’t riding.',
  rhythm: 'Rhythm: steady pulses. The Anchor’s and the Tender’s charges run on it: they refill from here only while docked in the Mothership.',
  heat: 'Heat: jumbled motion, the hardest form to use. The Mothership’s reactor makes it; converted to spin or rhythm, it keeps only 40%.',
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
const setText = (e: HTMLElement, text: string) => void (e.textContent !== text && (e.textContent = text));

/** What a ship carries, in words: each form it holds any of (build order step 11b). */
export function carriedWords(s: Partial<Record<EnergyForm, number>>): string {
  const parts = ENERGY_FORMS.filter((f) => (s[f] ?? 0) >= 0.5).map((f) => `${fmtEnergy(s[f]!)} ${f}`);
  return parts.length ? parts.join(', ') : 'nothing';
}

export interface EconomyDeps {
  issue(cmd: Command): Promise<{ ok: boolean; error?: string; note?: string }>;
  toast(message: string, kind?: 'error' | 'info'): void;
}

export class EconomyPanel {
  private readonly none: HTMLElement;
  private readonly sections: HTMLElement[] = [];
  private readonly bars = new Map<EnergyForm, { fill: HTMLElement; amount: HTMLElement }>();
  private readonly reactor: HTMLElement;
  private readonly converting: HTMLElement;
  private readonly carried: HTMLElement;
  private readonly preview: HTMLElement;
  private readonly from: HTMLSelectElement;
  private readonly to: HTMLSelectElement;
  private readonly amount: HTMLInputElement;
  private readonly total: HTMLElement;
  private readonly earned: HTMLElement;
  private readonly setResearchSummary: (text: string) => void;
  private mothership: UnitView | null = null;

  constructor(
    panel: Panel,
    private readonly deps: EconomyDeps,
  ) {
    const body = panel.body;
    body.innerHTML = '';
    this.none = el('p', 'muted', 'No economy in this world: the fleet’s charges refill on their own.');
    body.append(this.none);

    const energy = panel.section('energy', 'Energy', { tip: 'The Mothership’s store: each form against its limit. Stored energy weighs E/c², so a full store makes the Mothership heavier' });
    for (const f of ENERGY_FORMS) {
      const row = tip(el('div', 'econ-row'), WHAT[f]);
      const amount = el('span', 'econ-amount');
      const bar = el('div', `bar econ-${f}`);
      const fill = el('i');
      bar.append(fill);
      row.append(el('span', 'econ-name', NAME[f]), amount, bar);
      energy.body.append(row);
      this.bars.set(f, { fill, amount });
    }
    this.reactor = tip(el('p', 'muted econ-note'), 'The reactor runs all the time, docked or riding, until the heat store is full. What the store weighs counts in the Mothership’s pull and its ride');
    this.converting = tip(el('p', 'muted econ-note'), 'Its converter, at work: no conversion is instant. It takes in at most 500 heat, or 20 spin or rhythm, a second');
    this.carried = tip(el('p', 'muted econ-note'), 'What the miners and Tenders carry: a miner unloads when it docks, a Tender when it docks or transfers into the Mothership');
    energy.body.append(this.reactor, this.converting, this.carried);

    const convert = panel.section('convert', 'Convert', { tip: 'Turn one form into another, over time and at a loss: spin and rhythm keep 90% either way, either becomes heat whole, heat becomes either keeping 40%. The converter takes in at most 500 heat, or 20 spin or rhythm, a second. The rest is radiated away' });
    const pick = (value: EnergyForm, what: string) => {
      const s = tip(el('select', 'econ-select'), what);
      for (const f of ENERGY_FORMS) s.append(new Option(NAME[f], f));
      s.value = value;
      return s;
    };
    this.from = pick('heat', 'The form to convert from');
    this.to = pick('rhythm', 'The form to convert to');
    this.amount = tip(el('input', 'econ-input'), 'How much to convert, in units of energy');
    this.amount.type = 'number';
    this.amount.min = '0';
    this.amount.step = '100';
    this.amount.value = '10000';
    const go = button('action', 'Convert', 'Start converting that much: it takes time, and what is lost is radiated away as waste heat. A new conversion replaces one under way');
    go.onclick = () => void this.convert();
    const line = el('div', 'econ-convert');
    line.append(this.from, el('span', 'muted', '→'), this.to, this.amount, go);
    this.preview = el('p', 'muted econ-note');
    convert.body.append(line, this.preview);
    for (const c of [this.from, this.to, this.amount]) c.addEventListener('input', () => this.showPreview());

    const research = panel.section('research', 'Research', { tip: 'Points earned by confirmed sightings: the first of a kind 100, each later one 20, and 10 for each dimension past three. A provisional verdict earns none. They will be spent on upgrades (step 11c)' });
    this.setResearchSummary = research.setSummary;
    this.total = el('p', 'econ-total');
    this.earned = el('div', 'econ-earned');
    research.body.append(this.total, this.earned);
    this.sections.push(energy.el, convert.el, research.el);
    for (const s of this.sections) body.append(s);
  }

  /** Each HUD frame: the Mothership's store, and the points so far. */
  update(s: Snapshot | null, discoveries: Iterable<Discovery>, lightSpeed: number | undefined): void {
    const on = !!s?.economy;
    this.none.hidden = on;
    for (const sec of this.sections) sec.hidden = !on;
    if (!on || !s) return;
    this.mothership = s.units.find((u) => KINDS[u.kind].home && u.stores) ?? null;
    const st = this.mothership?.stores;
    for (const f of ENERGY_FORMS) {
      const b = this.bars.get(f)!;
      const have = st?.[f] ?? 0;
      setText(b.amount, `${fmtEnergy(have)} / ${fmtEnergy(ENERGY.capacity[f])}`);
      const w = `${Math.min(100, (have / ENERGY.capacity[f]) * 100).toFixed(1)}%`;
      if (b.fill.style.width !== w) b.fill.style.width = w;
    }
    const weighs = st && lightSpeed ? storeWeight(st, lightSpeed) : 0;
    setText(this.reactor, st ? `Reactor: +${ENERGY.reactor} heat a second · the store weighs ${weighs.toFixed(1)}` : 'No Mothership with a store.');
    const cv = this.mothership?.converting;
    this.converting.hidden = !cv;
    if (cv) setText(this.converting, `Converting ${cv.from} → ${cv.to}: ${fmtEnergy(cv.left)} still to go in, about ${fmtDuration(cv.left / ENERGY.convertRate[cv.from])}`);
    const carriers = s.units.filter((u) => KINDS[u.kind].carry && u.stores && storeTotal(u.stores) >= 0.5);
    this.carried.hidden = !carriers.length;
    if (carriers.length) setText(this.carried, `Carried: ${carriers.map((u) => `${u.name} ${carriedWords(u.stores!)}`).join(' · ')}`);
    this.showPreview();
    setText(this.total, `${s.economy!.research} points`);
    this.setResearchSummary(String(s.economy!.research));
    const lines = [...discoveries]
      .filter((d) => d.research)
      .sort((a, b) => b.tick - a.tick)
      .slice(0, 4)
      .map((d) => `+${d.research!.points} · ${d.research!.why}`);
    const text = lines.length ? lines.join('\n') : 'None yet: confirm a sighting.';
    setText(this.earned, text);
  }

  private showPreview(): void {
    const st = this.mothership?.stores;
    const from = this.from.value as EnergyForm, to = this.to.value as EnergyForm, n = Number(this.amount.value);
    if (!st) return setText(this.preview, '');
    if (from === to) return setText(this.preview, 'Pick two different forms.');
    if (!(n > 0)) return setText(this.preview, 'Give an amount above 0.');
    const r = convertResult(st, from, to, Math.min(n, st[from]));
    const short = n > st[from] ? ` The store holds only ${fmtEnergy(st[from])} ${from}.` : '';
    setText(this.preview, `Keeps ${Math.round(ENERGY.keep[from][to] * 100)}%: ${fmtEnergy(r.taken)} ${from} → ${fmtEnergy(r.added)} ${to}${r.capped ? ` (the ${to} store fills)` : ''}, about ${fmtDuration(r.taken / ENERGY.convertRate[from])}.${short}`);
  }

  private async convert(): Promise<void> {
    const m = this.mothership;
    if (!m) return this.deps.toast('No Mothership with a store.', 'error');
    const r = await this.deps.issue({ type: 'convert', unitId: m.id, from: this.from.value as EnergyForm, to: this.to.value as EnergyForm, amount: Number(this.amount.value) });
    // A refusal is said once, by the store; an accepted one says what it gave.
    if (r.ok && r.note) this.deps.toast(r.note);
  }
}
