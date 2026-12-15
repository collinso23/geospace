import type { Command, Discovery, EnergyForm, Snapshot, UnitKind, UnitView, UpgradeView } from '../../shared/protocol';
import { ENERGY_FORMS } from '../../shared/protocol';
import { ENERGY, RESEARCH, convertResult, fmtDuration, fmtEnergy, fmtKeep, storeTotal, storeWeight } from '../../sim/economy';
import type { Panel } from './framework/panels';
import { button, tip } from './framework/tooltips';
import { KIND_NAME, KINDS, KIND_LIST, buildCost } from '../../sim/kinds';
import { UNIT_STATS } from '../../sim/units';
import { YARD, buildSeconds } from '../../sim/yard';
import { UPGRADES } from '../../sim/research';
import { aOrAn, andList, shareWord, upperFirst } from '../../shared/words';
import { JOB_LIMIT } from '../../shared/queue';
import { LAWS_01 } from '../../content/rules01';

// The Economy panel (build order step 11a): the Mothership's store in its three forms, the reactor,
// converting between forms, its yard (build order step 11c, Part 2: ships and ballast built from heat),
// and the research points confirmations have earned. The same numbers an
// agent reads in getView() (pillar 3).

/** The kinds whose charge runs on a form and refills docked, as “the Anchor’s, the Tender’s and …” (the home’s own refills while it isn’t riding). */
function chargesOn(f: EnergyForm): string {
  return andList(KIND_LIST.filter((k) => KINDS[k].charge?.form === f && !KINDS[k].home).map((k) => `the ${KINDS[k].name}’s`));
}

const NAME: Record<EnergyForm, string> = { spin: 'Spin', rhythm: 'Rhythm', heat: 'Heat' };
const WHAT: Record<EnergyForm, string> = {
  spin: `Spin: orderly turning, as a flywheel holds it. The ${KIND_NAME.mothership}’s ride runs on it, refilling its charge from here while it isn’t riding.`,
  rhythm: `Rhythm: steady pulses. ${upperFirst(chargesOn('rhythm'))} charges run on it: they refill from here only while docked in the ${KIND_NAME.mothership}.`,
  heat: `Heat: jumbled motion, the hardest form to use. The ${KIND_NAME.mothership}’s reactor makes it; converted to spin or rhythm, it keeps only ${fmtKeep(ENERGY.keep.heat.spin)}.`,
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
const setText = (e: HTMLElement, text: string) => void (e.textContent !== text && (e.textContent = text));

/** An upgrade's line: its level, and what the next costs and gives (build order step 11c, Part 3). */
function upgradeLine(u: UpgradeView): string {
  const at = `${u.label} ${u.level} of ${u.levels}: ${fmtEnergy(u.now)}`;
  return u.next ? `${at} → ${fmtEnergy(u.next.value)} for ${u.next.points} points, ${fmtEnergy(u.next.rhythm)} rhythm, about ${fmtDuration(u.next.seconds)}` : `${at}, its last level`;
}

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
  private readonly kind: HTMLSelectElement;
  private readonly buildNote: HTMLElement;
  private readonly ballastIn: HTMLInputElement;
  private readonly job: HTMLElement;
  private readonly jobText: HTMLElement;
  private readonly fleetLine: HTMLElement;
  private readonly holdLine: HTMLElement;
  private lightSpeed = LAWS_01.c;
  private readonly loadForm: HTMLSelectElement;
  private readonly loadAmount: HTMLInputElement;
  private readonly upgradeList: HTMLElement;
  private readonly upgradeRows = new Map<string, { text: HTMLElement; go: HTMLButtonElement }>();
  private readonly study: HTMLElement;
  private readonly studyText: HTMLElement;
  private readonly noStation: HTMLElement;
  private latest: Snapshot | null = null;
  private mothership: UnitView | null = null;

  constructor(
    panel: Panel,
    private readonly deps: EconomyDeps,
  ) {
    const body = panel.body;
    body.innerHTML = '';
    this.none = el('p', 'muted', 'No economy in this world: the fleet’s charges refill on their own.');
    body.append(this.none);

    const pick = (value: EnergyForm, what: string) => {
      const s = tip(el('select', 'econ-select'), what);
      for (const f of ENERGY_FORMS) s.append(new Option(NAME[f], f));
      s.value = value;
      return s;
    };
    const energy = panel.section('energy', 'Energy', { tip: `The ${KIND_NAME.mothership}’s store: each form against its limit. Stored energy weighs E/c², so a full store makes the ${KIND_NAME.mothership} heavier` });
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
    this.reactor = tip(el('p', 'muted econ-note'), `The reactor runs all the time, docked or riding, until the heat store is full. What the store weighs counts in the ${KIND_NAME.mothership}’s pull and its ride`);
    this.converting = tip(el('p', 'muted econ-note'), `Its converter, at work: no conversion is instant. It takes in at most ${fmtEnergy(ENERGY.convertRate.heat)} heat, or ${ENERGY.convertRate.spin} spin or rhythm, a second`);
    this.carried = tip(el('p', 'muted econ-note'), `What the ${KIND_NAME.miner}s and ${KIND_NAME.tender}s carry: ${aOrAn(KIND_NAME.miner)} unloads when it docks, ${aOrAn(KIND_NAME.tender)} when it docks or transfers into the ${KIND_NAME.mothership}`);
    // Loading a Tender from the store (build order step 11c, Part 3): to carry to a station or an Anchor in the field.
    this.loadAmount = tip(el('input', 'econ-input'), 'How much to load, in units of energy');
    this.loadAmount.type = 'number';
    this.loadAmount.min = '0';
    this.loadAmount.step = '100';
    this.loadAmount.value = '1000';
    this.loadForm = pick('rhythm', 'The form to load');
    const load = button('action', 'Load', `Send ${aOrAn(KIND_NAME.tender)} alongside the ${KIND_NAME.mothership} to take this much from its store (up to what it has room for), to carry to ${aOrAn(KIND_NAME.research_station)} or ${aOrAn(KIND_NAME.anchor)} out in the field and top up its charge (Transfer)`);
    load.onclick = () => void this.loadTender();
    const loadRow = el('div', 'econ-convert');
    loadRow.append(el('span', 'muted', `Load ${aOrAn(KIND_NAME.tender)}:`), this.loadAmount, this.loadForm, load);
    energy.body.append(this.reactor, this.converting, this.carried, loadRow);

    const convert = panel.section('convert', 'Convert', { tip: `Turn one form into another, over time and at a loss: spin and rhythm keep ${fmtKeep(ENERGY.keep.spin.rhythm)} either way, either becomes heat whole, heat becomes either keeping ${fmtKeep(ENERGY.keep.heat.spin)}. The converter takes in at most ${fmtEnergy(ENERGY.convertRate.heat)} heat, or ${ENERGY.convertRate.spin} spin or rhythm, a second. The rest is radiated away. Spin and rhythm come mainly from mining` });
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

    // The yard (build order step 11c, Part 2): ships and ballast, built from heat.
    const yard = panel.section('yard', 'Yard', { tip: `The ${KIND_NAME.mothership} builds ships from heat, one at a time, in its hold: each costs its weight × c² (${fmtEnergy(LAWS_01.c ** 2)} heat a unit of weight), at ${fmtEnergy(YARD.rate)} heat a second and at least ${YARD.least} s, and comes out docked with its charge full. Ballast is dead weight built into the hold, to balance a partner that weighs well below zero; cleared, it comes back as heat. It can't ride while its yard works` });
    this.kind = tip(el('select', 'econ-select'), 'The kind of ship to build');
    for (const k of KIND_LIST.filter((k) => KINDS[k].buildable)) this.kind.append(new Option(KINDS[k].name, k));
    const build = button('action', 'Build', `Build one of these in the ${KIND_NAME.mothership}’s hold, from its heat: its weight × c². It can’t ride while it builds; done, the new ship is docked in it`);
    build.onclick = () => void this.yardOrder((id) => ({ type: 'build', unitId: id, kind: this.kind.value as UnitKind }));
    const buildRow = el('div', 'econ-convert');
    buildRow.append(this.kind, build);
    this.buildNote = el('p', 'muted econ-note');
    this.ballastIn = tip(el('input', 'econ-input'), `How much ballast, in units of weight (${fmtEnergy(LAWS_01.c ** 2)} heat each)`);
    this.ballastIn.type = 'number';
    this.ballastIn.min = '0';
    this.ballastIn.step = '1';
    this.ballastIn.value = '10';
    const add = button('action', 'Add ballast', `Build this much dead weight into the hold from heat, ${shareWord(YARD.rate / LAWS_01.c ** 2)} a unit a second, up to its maximum (hull and hold together at most ${fmtEnergy(YARD.maximum)} to start)`);
    add.onclick = () => void this.yardOrder((id) => ({ type: 'ballast', unitId: id, amount: Number(this.ballastIn.value) }));
    const clear = button('action', 'Clear ballast', 'Turn this much ballast back into heat in the store, at the same pace; what the store has no room for radiates away');
    clear.onclick = () => void this.yardOrder((id) => ({ type: 'ballast', unitId: id, amount: -Number(this.ballastIn.value) }));
    const ballastRow = el('div', 'econ-convert');
    ballastRow.append(this.ballastIn, add, clear);
    this.job = el('div', 'econ-convert econ-job');
    this.jobText = tip(el('span', 'econ-note'), 'What the yard is doing: how far along, and the time left');
    const cancel = button('action', 'Cancel', 'Stop the yard: a ship half built gives its heat back (what the store has no room for radiates away); ballast stays as it is');
    cancel.onclick = () => void this.yardOrder((id) => ({ type: 'cancelBuild', unitId: id }));
    this.job.append(this.jobText, cancel);
    this.fleetLine = tip(el('p', 'muted econ-note'), `Every ship and structure you have, in every galaxy, counting one being built, against the ${UPGRADES.fleet.label.toLowerCase()} (research raises it)`);
    this.holdLine = tip(el('p', 'muted econ-note'), `The ${KIND_NAME.mothership}’s hull and hold (docked ships, ballast, a ship being built; not its store) against its maximum (research raises it). Heavier, it balances a heavier partner, but steers slower and pulls the ships near it harder`);
    yard.body.append(buildRow, this.buildNote, ballastRow, this.job, this.fleetLine, this.holdLine);
    for (const c of [this.kind, this.ballastIn]) c.addEventListener('input', () => this.showBuild());

    const research = panel.section('research', 'Research', { tip: `Points earned by confirmed sightings: the first of a kind ${RESEARCH.first}, each later one ${RESEARCH.repeat}, and ${RESEARCH.perDimension} for each dimension past three. A provisional verdict earns none. They are spent on upgrades at ${aOrAn(KIND_NAME.research_station)}: points at the start, its rhythm as it works` });
    this.setResearchSummary = research.setSummary;
    this.total = el('p', 'econ-total');
    this.earned = el('div', 'econ-earned');
    // Upgrades (build order step 11c, Part 3): researched at a Research Station in place.
    this.upgradeList = el('div', 'econ-upgrades');
    this.study = el('div', 'econ-convert econ-job');
    this.studyText = tip(el('span', 'econ-note'), `What the ${KIND_NAME.research_station} is researching: how far along, and the time left`);
    const stop = button('action', 'Cancel', 'Stop researching: the points come back; the rhythm spent stays spent');
    stop.onclick = () => void this.stopResearch();
    this.study.append(this.studyText, stop);
    this.noStation = el('p', 'muted econ-note', `Build ${aOrAn(KIND_NAME.research_station)} in the Yard and fly it to its place to research.`);
    research.body.append(this.total, this.upgradeList, this.study, this.noStation, this.earned);
    this.sections.push(energy.el, convert.el, yard.el, research.el);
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
    setText(this.reactor, st ? `Reactor: +${ENERGY.reactor} heat a second · the store weighs ${weighs.toFixed(1)}` : `No ${KIND_NAME.mothership} with a store.`);
    const cv = this.mothership?.converting;
    this.converting.hidden = !cv;
    if (cv) setText(this.converting, `Converting ${cv.from} → ${cv.to}: ${fmtEnergy(cv.left)} still to go in, about ${fmtDuration(cv.left / ENERGY.convertRate[cv.from])}`);
    const carriers = s.units.filter((u) => KINDS[u.kind].carry && u.stores && storeTotal(u.stores) >= 0.5);
    this.carried.hidden = !carriers.length;
    if (carriers.length) setText(this.carried, `Carried: ${carriers.map((u) => `${u.name} ${carriedWords(u.stores!)}`).join(' · ')}`);
    this.showPreview();
    // The yard (build order step 11c, Part 2).
    if (lightSpeed) this.lightSpeed = lightSpeed;
    const m = this.mothership, y = m?.yard;
    this.job.hidden = !y;
    if (y) {
      const what = y.job === 'ship' ? `Building ${y.name}` : y.job === 'ballast' ? 'Building ballast' : 'Clearing ballast';
      setText(this.jobText, `${what}: ${Math.round((100 * y.done) / Math.max(y.need, 1))}%, about ${fmtDuration(y.left)} left${y.waiting ? ' · waiting for heat' : ''}${m?.jobs?.length ? ` · then ${m.jobs.length} more` : ''}`);
    }
    const fleet = s.units.length + s.units.filter((u) => u.yard?.job === 'ship').length;
    setText(this.fleetLine, `Fleet: ${fleet} of ${s.economy!.fleetLimit} ships and structures`);
    if (m) {
      let hold = UNIT_STATS[m.kind].mass + (m.ballast ?? 0);
      for (const d of s.units) if (d.dockedIn === m.id) hold += UNIT_STATS[d.kind].mass;
      if (y?.kind) hold += UNIT_STATS[y.kind].mass;
      setText(this.holdLine, `Hull and hold: ${fmtEnergy(hold)} of at most ${fmtEnergy(s.economy!.maximum)} · ballast ${fmtEnergy(m.ballast ?? 0)}`);
    }
    this.showBuild();
    setText(this.total, `${s.economy!.research} points`);
    this.setResearchSummary(String(s.economy!.research));
    this.latest = s;
    this.showUpgrades(s);
    const lines = [...discoveries]
      .filter((d) => d.research)
      .sort((a, b) => b.tick - a.tick)
      .slice(0, 4)
      .map((d) => `+${d.research!.points} · ${d.research!.why}`);
    const text = lines.length ? lines.join('\n') : 'None yet: confirm a sighting.';
    setText(this.earned, text);
  }

  /** The upgrades the player may research, each with its level and what the next costs; the station's job. */
  private showUpgrades(s: Snapshot): void {
    for (const u of s.economy!.upgrades) {
      let row = this.upgradeRows.get(u.id);
      if (!row) {
        const line = el('div', 'econ-convert');
        const text = el('span', 'econ-note');
        const go = button('action', 'Research', `Research the next level of this at ${aOrAn(KIND_NAME.research_station)} in place: its points now, its rhythm from the station's charge as it works`);
        go.onclick = () => void this.research(u.id);
        line.append(text, go);
        this.upgradeList.append(line);
        row = { text, go };
        this.upgradeRows.set(u.id, row);
      }
      setText(row.text, upgradeLine(u));
      row.go.disabled = !u.next;
    }
    const stations = s.units.filter((u) => KINDS[u.kind].orders.includes('research'));
    const busy = stations.find((u) => u.researching);
    this.study.hidden = !busy;
    if (busy?.researching) {
      const r = busy.researching;
      setText(this.studyText, `${busy.name}: ${r.label} ${r.level}, ${Math.round((100 * r.done) / Math.max(r.need, 1))}%, about ${fmtDuration(r.left)} left${r.waiting ? ' · waiting for rhythm' : ''}${busy.jobs?.length ? ` · then ${busy.jobs.length} more` : ''}`);
    }
    this.noStation.hidden = stations.some((u) => u.placed);
  }

  /** Research an upgrade's next level at the station in place with the fewest jobs: a busy one queues it (step 12). */
  private async research(upgrade: string): Promise<void> {
    const units = this.latest?.units ?? [];
    const placed = units.filter((u) => KINDS[u.kind].orders.includes('research') && u.placed);
    const load = (u: UnitView) => (u.researching ? 1 : 0) + (u.jobs?.length ?? 0);
    const free = [...placed].sort((a, b) => load(a) - load(b)).find((u) => load(u) < JOB_LIMIT);
    if (!free) return this.deps.toast(placed.length ? `Every ${KIND_NAME.research_station}'s queue is full: cancel a job first.` : `Build ${aOrAn(KIND_NAME.research_station)} in the Yard and fly it to its place to research.`, 'error');
    const r = await this.deps.issue({ type: 'research', unitId: free.id, upgrade });
    if (r.ok && r.note) this.deps.toast(r.note);
  }

  private async stopResearch(): Promise<void> {
    const st = (this.latest?.units ?? []).find((u) => u.researching);
    if (st) await this.deps.issue({ type: 'cancelResearch', unitId: st.id });
  }

  /** A Tender sent to load from the Mothership's store: the first one out in space. */
  private async loadTender(): Promise<void> {
    const m = this.mothership;
    const tenders = (this.latest?.units ?? []).filter((u) => KINDS[u.kind].orders.includes('transfer'));
    const t = tenders.find((u) => !u.dockedIn) ?? tenders[0];
    if (!m || !t) return this.deps.toast(!m ? `No ${KIND_NAME.mothership} with a store.` : `There is no ${KIND_NAME.tender} to load.`, 'error');
    await this.deps.issue({ type: 'transfer', unitId: t.id, targetId: m.id, load: { form: this.loadForm.value as EnergyForm, amount: Number(this.loadAmount.value) } });
  }

  /** What the chosen build costs and takes, against what the store holds. */
  private showBuild(): void {
    const st = this.mothership?.stores;
    const kind = this.kind.value as UnitKind;
    if (!st || !KINDS[kind]) return setText(this.buildNote, '');
    const cost = buildCost(kind, this.lightSpeed);
    const short = st.heat < cost ? ` · the store holds only ${fmtEnergy(st.heat)}: the yard waits for the rest` : '';
    setText(this.buildNote, `${upperFirst(aOrAn(KINDS[kind].name))}: ${fmtEnergy(cost)} heat, about ${fmtDuration(buildSeconds(kind, this.lightSpeed))}${short}.`);
  }

  /** A yard order for the Mothership with a store. A refusal is said once, by the store. */
  private async yardOrder(make: (unitId: string) => Command): Promise<void> {
    const m = this.mothership;
    if (!m) return this.deps.toast(`No ${KIND_NAME.mothership} with a store.`, 'error');
    const r = await this.deps.issue(make(m.id));
    if (r.ok && r.note) this.deps.toast(r.note);
  }

  private showPreview(): void {
    const st = this.mothership?.stores;
    const from = this.from.value as EnergyForm, to = this.to.value as EnergyForm, n = Number(this.amount.value);
    if (!st) return setText(this.preview, '');
    if (from === to) return setText(this.preview, 'Pick two different forms.');
    if (!(n > 0)) return setText(this.preview, 'Give an amount above 0.');
    const r = convertResult(st, from, to, Math.min(n, st[from]));
    const short = n > st[from] ? ` The store holds only ${fmtEnergy(st[from])} ${from}.` : '';
    setText(this.preview, `Keeps ${fmtKeep(ENERGY.keep[from][to])}: ${fmtEnergy(r.taken)} ${from} → ${fmtEnergy(r.added)} ${to}${r.capped ? ` (the ${to} store fills)` : ''}, about ${fmtDuration(r.taken / ENERGY.convertRate[from])}.${short}`);
  }

  private async convert(): Promise<void> {
    const m = this.mothership;
    if (!m) return this.deps.toast(`No ${KIND_NAME.mothership} with a store.`, 'error');
    const r = await this.deps.issue({ type: 'convert', unitId: m.id, from: this.from.value as EnergyForm, to: this.to.value as EnergyForm, amount: Number(this.amount.value) });
    // A refusal is said once, by the store; an accepted one says what it gave.
    if (r.ok && r.note) this.deps.toast(r.note);
  }
}
