import type { UnitView, UpgradeView } from '../../shared/protocol';
import { queuedWords } from '../../shared/queue';
import { KINDS, KIND_NAME } from '../../sim/kinds';
import { aOrAn } from '../../shared/words';
import { UNIT_STATS } from '../../sim/units';
import { UPGRADES, isUpgradeId } from '../../sim/research';
import { ENERGY, fmtDuration, fmtEnergy, storeTotal } from '../../sim/economy';
import type { Controls } from '../input/controls';
import type { ClientStore } from '../store';
import { Portrait } from '../render/portrait';
import type { CommandCard } from './commandCard';
import { FORM_NAME, FORM_WHAT, carriedWords } from './energyWords';
import { ENERGY_FORMS } from '../../shared/protocol';
import type { Panel } from './framework/panels';
import { button, tip } from './framework/tooltips';

// The selection panel (step 12, Part 4; the mockup's boards 1 and 2): what is selected, at the bottom in the
// middle, as in the strategy games players know. One ship: its portrait, name, status, bars, stats, queue and
// upgrade badges. Several: a tile each, with a tab for each kind (the command card shows the tab's kind, and
// Tab steps through them). A sighting: what the Anomaly panel showed, here. With both a sighting and ships
// selected, a tab for each. Every fact comes from its source (the view, or the sim's own tables).

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
const setText = (e: HTMLElement, text: string) => void (e.textContent !== text && (e.textContent = text));
const pct = (x: number) => `${Math.round(x * 100)}%`;
/** How many queued orders show as chips before "+N more". */
const CHIPS = 4;

/** Where the sighting's content goes: what the Anomaly panel was to `renderAnomaly`. */
export interface SightingHost {
  readonly body: HTMLElement;
  readonly extra: HTMLElement;
  setActive(active: boolean): void;
  setTitle(text: string): void;
}

export interface SelectionDeps {
  store: ClientStore;
  controls: Controls;
  card: CommandCard;
  /** A ship's status line, as the roster says it. */
  statusOf(u: UnitView): string;
  /** Its charge bar's tip, from its kind's file. */
  barTip(u: UnitView): string | null;
}

interface Bar {
  id: string;
  label: string;
  value: string;
  frac: number;
  cls: string;
  tip?: () => string | null;
}

export class SelectionPanel {
  /** Which the panel shows when both are selected: the one picked last. */
  private focus: 'ships' | 'sighting' = 'ships';
  private lastShips = '';
  private lastSighting = '';
  private hasSighting = false;
  private readonly portrait = new Portrait(112);
  readonly sighting: SightingHost;
  private readonly tabs = h('div', 'sel-tabs');
  private readonly tabShips: HTMLButtonElement;
  private readonly tabSighting: HTMLButtonElement;
  private readonly empty = h('div', 'sel-empty', 'Nothing selected: click a ship or a sighting, or drag a box round ships.');
  private readonly one = h('div', 'sel-one');
  private readonly name = h('div', 'sel-name');
  private readonly sub = h('span', 'sel-sub');
  private readonly status = h('div', 'sel-status');
  private readonly bars = h('div', 'sel-bars');
  private readonly chips = h('div', 'sel-chips');
  private readonly badges = h('div', 'sel-badges');
  private readonly badgeCard = h('div', 'sel-badge-card');
  private readonly stats = h('dl', 'sel-stats');
  private readonly many = h('div', 'sel-many');
  private readonly tiles = h('div', 'sel-tiles');
  /** With several ships selected, the one whose card shows (the operator, 2026-12-16): Tab or a tile moves it. */
  private focusedId: string | null = null;
  /** Classed `anomaly` too, so the Anomaly panel's styles still dress its content. */
  private readonly sightingView = h('div', 'sel-sighting anomaly');
  private barRefs: { label: HTMLElement; value: HTMLElement; fill: HTMLElement }[] = [];
  private barKey = '';
  private statKey = '';
  private statValues: HTMLElement[] = [];
  private chipKey = '';
  private badgeKey = '';
  private openBadge: string | null = null;
  private tileKey = '';
  private shownId = '';

  constructor(private readonly panel: Panel, private readonly deps: SelectionDeps) {
    this.tabShips = button('sel-tab', 'Ships', 'The selected ships');
    this.tabShips.onclick = () => (this.focus = 'ships');
    this.tabSighting = button('sel-tab', 'Sighting', 'The selected sighting');
    this.tabSighting.onclick = () => (this.focus = 'sighting');
    this.tabs.append(this.tabShips, this.tabSighting);
    // One ship: the portrait, then what it is and does, then its numbers.
    const pic = tip(h('div', 'sel-portrait'), 'Its hull, as the map draws it');
    pic.append(this.portrait.canvas);
    const info = h('div', 'sel-info');
    this.name.append(h('span', 'sel-title'), this.sub);
    this.badgeCard.hidden = true;
    info.append(this.name, this.status, this.bars, this.chips, this.badges, this.badgeCard);
    this.one.append(pic, info, this.stats);
    this.many.append(this.tiles);
    // The sighting: its title and state, then what renderAnomaly draws.
    const head = h('div', 'sel-sighting-head');
    const title = h('span', 'sel-title');
    const extra = h('span', 'sel-sighting-extra');
    head.append(title, extra);
    const body = h('div', 'sel-sighting-body');
    this.sightingView.append(head, body);
    this.sighting = {
      body,
      extra,
      setActive: (on) => (this.hasSighting = on),
      setTitle: (text) => {
        setText(title, text);
        setText(this.tabSighting, text);
      },
    };
    // Several ships: the tile strip above the card of the one in focus.
    panel.body.append(this.tabs, this.empty, this.many, this.one, this.sightingView);
  }

  /**
   * Tab with several things selected (ships, or ships and a sighting): the focus moves to the next, keeping
   * the selection: each ship in turn, then the sighting, then the first ship again. False when there is one
   * thing or none: Tab then picks the next ship.
   */
  cycleFocus(): boolean {
    const { store, controls } = this.deps;
    const selected = (store.latest?.units ?? []).filter((u) => controls.selection.has(u.id));
    const sighting = this.hasSighting && selected.length > 0;
    const stops = selected.length + (sighting ? 1 : 0);
    if (stops < 2) return false;
    // The sighting is the last stop (the operator, 2026-12-16).
    const at = sighting && this.focus === 'sighting' ? selected.length : selected.findIndex((u) => u.id === this.focusedId);
    const next = (at + 1) % stops;
    if (next === selected.length) this.focus = 'sighting';
    else {
      this.focusedId = selected[next].id;
      this.focus = 'ships';
    }
    return true;
  }

  /** Each frame (not only the HUD's): the portrait turns. */
  tick(dt: number): void {
    this.portrait.tick(dt);
  }

  update(): void {
    const { store, controls } = this.deps;
    const selected = (store.latest?.units ?? []).filter((u) => controls.selection.has(u.id));
    // What was picked last shows, when both are selected.
    const shipsKey = selected.map((u) => u.id).join(',');
    const sightingKey = controls.selectedAnomaly ?? '';
    if (sightingKey !== this.lastSighting) {
      this.lastSighting = sightingKey;
      if (sightingKey) this.focus = 'sighting';
    }
    if (shipsKey !== this.lastShips) {
      this.lastShips = shipsKey;
      if (shipsKey) this.focus = 'ships';
    }
    if (!selected.length) this.focus = 'sighting';
    if (!this.hasSighting) this.focus = 'ships';
    const both = selected.length > 0 && this.hasSighting;
    this.tabs.hidden = !both;
    setText(this.tabShips, selected.length > 1 ? `Ships · ${selected.length}` : (selected[0]?.name ?? 'Ships'));
    this.tabShips.classList.toggle('on', this.focus === 'ships');
    this.tabSighting.classList.toggle('on', this.focus === 'sighting');
    const showSighting = this.focus === 'sighting' && this.hasSighting;
    this.sightingView.hidden = !showSighting;
    this.empty.hidden = showSighting || selected.length > 0;
    // The ship in focus: the only one, or with several the one Tab or a tile picked (the first at first).
    if (!selected.some((u) => u.id === this.focusedId)) this.focusedId = selected[0]?.id ?? null;
    const focused = selected.find((u) => u.id === this.focusedId) ?? null;
    // The command card shows the orders of the ship in focus.
    if (selected.length > 1 && focused) this.deps.card.setKind(focused.kind);
    this.one.hidden = showSighting || !focused;
    this.many.hidden = showSighting || selected.length < 2;
    this.panel.setTitle(showSighting ? 'Sighting' : selected.length > 1 ? `Selected ships · ${selected.length}` : selected.length ? 'Selected' : 'Selection');
    this.portrait.show(!this.one.hidden && focused ? focused.kind : null);
    if (!this.one.hidden && focused) this.showOne(focused);
    if (!this.many.hidden) this.showMany(selected);
  }

  // ---------------------------------------------------------------- one ship

  private showOne(u: UnitView): void {
    if (u.id !== this.shownId) {
      this.shownId = u.id;
      this.openBadge = null;
    }
    const k = KINDS[u.kind], st = UNIT_STATS[u.kind];
    setText(this.name.firstElementChild as HTMLElement, u.name);
    setText(this.sub, `${u.id} · ${k.role}${k.category === 'structure' ? ' · structure' : ''}`);
    setText(this.status, this.deps.statusOf(u));
    this.showBars(this.barsOf(u));
    // Its numbers, each from its source.
    const s = this.deps.store;
    const rows: [string, string][] = [
      ['Top speed', `${st.maxSpeed} u/s`],
      ['Engines', `${st.accel} u/s²`],
      ['Weight', `${st.mass}`],
      ...(st.detectRange > 0 ? ([['Resolves within', `${st.detectRange}`]] as [string, string][]) : []),
      ...(st.faintRange > 0 ? ([['Hears to', fmtEnergy(st.faintRange)]] as [string, string][]) : []),
      ...(u.carry ? ([['Storage capacity', fmtEnergy(u.carry)]] as [string, string][]) : []),
      ['Where', u.dockedIn ? `docked in ${s.latest?.units.find((d) => d.id === u.dockedIn)?.name ?? u.dockedIn}` : s.placeName(u.galaxy)],
    ];
    // A home's hull and hold against its maximum, its ballast and its reactor (step 12, Part 5).
    const eco = s.latest?.economy;
    if (k.home && eco) {
      let hold = st.mass + (u.ballast ?? 0);
      for (const d of s.latest!.units) if (d.dockedIn === u.id) hold += UNIT_STATS[d.kind].mass;
      if (u.yard?.kind) hold += UNIT_STATS[u.yard.kind].mass;
      rows.splice(3, 0, ['Hull and hold', `${fmtEnergy(hold)} of ${fmtEnergy(eco.maximum)}`], ['Ballast', fmtEnergy(u.ballast ?? 0)], ['Reactor', `+${ENERGY.reactor} heat/s`]);
    }
    const key = rows.map((r) => r[0]).join('|');
    if (key !== this.statKey) {
      this.statKey = key;
      this.stats.innerHTML = '';
      this.statValues = rows.map(([label]) => {
        const v = h('dd');
        this.stats.append(h('dt', '', label), v);
        return v;
      });
    }
    rows.forEach(([, value], i) => setText(this.statValues[i], value));
    this.showChips(u);
    this.showBadges(u);
  }

  /** Its bars: charge, what it carries, its yard or research, and the thrust it is spending. */
  private barsOf(u: UnitView): Bar[] {
    const k = KINDS[u.kind], out: Bar[] = [];
    if (k.charge) out.push({ id: 'charge', label: `Charge (${k.charge.form})`, value: pct(u.charge ?? 0), frac: u.charge ?? 0, cls: 'charge', tip: () => this.deps.barTip(u) });
    // A home's store in its three forms, and its converter at work (the Economy panel's, step 12, Part 5).
    if (k.home && u.stores) {
      for (const f of ENERGY_FORMS) out.push({ id: f, label: FORM_NAME[f], value: `${fmtEnergy(u.stores[f])} of ${fmtEnergy(ENERGY.capacity[f])}`, frac: u.stores[f] / ENERGY.capacity[f], cls: `store ${f}`, tip: () => FORM_WHAT[f] });
      if (u.converting) {
        const cv = u.converting;
        out.push({ id: 'convert', label: `Converting ${cv.from} → ${cv.to}`, value: `${fmtEnergy(cv.left)} to go`, frac: cv.done / Math.max(1, cv.done + cv.left), cls: 'work' });
      }
    }
    if (k.carry && u.carry) {
      const held = u.stores ? storeTotal(u.stores) : 0;
      out.push({ id: 'carried', label: held >= 0.5 ? `Carried: ${carriedWords(u.stores!)}` : 'Carried: nothing', value: `${fmtEnergy(held)} of ${fmtEnergy(u.carry)}`, frac: held / u.carry, cls: 'carried' });
    }
    if (u.yard) {
      const y = u.yard, what = y.job === 'ship' ? `Building ${y.name}` : y.job === 'ballast' ? 'Building ballast' : 'Clearing ballast';
      out.push({ id: 'yard', label: `${what}${y.waiting ? ' · waiting for heat' : ''}`, value: `${pct(y.done / Math.max(y.need, 1))} · ${fmtDuration(y.left)}`, frac: y.done / Math.max(y.need, 1), cls: 'work' });
    }
    if (u.researching) {
      const r = u.researching;
      out.push({ id: 'research', label: `${r.label} ${r.level}${r.waiting ? ' · waiting for rhythm' : ''}`, value: `${pct(r.done / Math.max(r.need, 1))} · ${fmtDuration(r.left)}`, frac: r.done / Math.max(r.need, 1), cls: 'work' });
    }
    if (!u.dockedIn && !(k.category === 'structure' && u.placed)) {
      const own = u.engines !== undefined ? ` · its load leaves ${u.engines.toFixed(1)} of ${UNIT_STATS[u.kind].accel}` : '';
      out.push({ id: 'thrust', label: `Thrust in use${own}`, value: pct(u.strain), frac: u.strain, cls: u.strain >= 0.99 ? 'thrust full' : 'thrust' });
    }
    return out;
  }

  private showBars(bars: Bar[]): void {
    const key = bars.map((b) => b.id).join('|');
    if (key !== this.barKey) {
      this.barKey = key;
      this.bars.innerHTML = '';
      this.barRefs = bars.map((b) => {
        const row = h('div', `sel-bar ${b.cls}`);
        const top = h('div', 'sel-bar-top');
        const label = h('span'), value = h('span', 'sel-bar-value');
        top.append(label, value);
        const track = h('div', 'sel-bar-track'), fill = h('i');
        track.append(fill);
        row.append(top, track);
        if (b.tip) tip(row, b.tip);
        this.bars.append(row);
        return { label, value, fill };
      });
    }
    bars.forEach((b, i) => {
      const r = this.barRefs[i];
      setText(r.label, b.label);
      setText(r.value, b.value);
      r.fill.style.width = `${Math.round(Math.min(1, Math.max(0, b.frac)) * 100)}%`;
      r.fill.parentElement!.parentElement!.className = `sel-bar ${b.cls}`;
    });
  }

  /** Its queued orders (four, then "+N more") and the jobs waiting at its yard or station. */
  private showChips(u: UnitView): void {
    const s = this.deps.store.latest;
    const name = (id: string) => s?.anomalies.find((a) => a.id === id)?.designation ?? s?.units.find((x) => x.id === id)?.name ?? id;
    const q = (u.queue ?? []).map((x) => queuedWords(x, name));
    const jobs = (u.jobs ?? []).map((j) => (j.type === 'build' ? `build ${KINDS[j.kind].name}` : j.type === 'ballast' ? `${j.amount > 0 ? 'build' : 'clear'} ballast` : `${j.label} ${j.level}`));
    const docked = (s?.units ?? []).filter((d) => d.dockedIn === u.id).map((d) => d.name);
    const key = `${q.join('|')}#${jobs.join('|')}#${u.jobWaiting ? 'w' : ''}#${docked.join('|')}`;
    if (key === this.chipKey) return;
    this.chipKey = key;
    this.chips.innerHTML = '';
    const add = (label: string, items: string[], tipText: string) => {
      if (!items.length) return;
      const row = tip(h('div', 'sel-chip-row'), tipText);
      row.append(h('span', 'sel-chip-label', label));
      for (const t of items.slice(0, CHIPS)) row.append(h('span', 'sel-chip', t));
      if (items.length > CHIPS) row.append(h('span', 'sel-chip more', `+${items.length - CHIPS} more`));
      this.chips.append(row);
    };
    add('Queue', q, 'Its queued orders, next first: each starts when the one before it ends (hold {pmod:queue} to queue an order)');
    add(u.jobWaiting ? 'Then (waiting for points)' : 'Then', jobs, 'Jobs waiting at its yard or station, next first: each is paid when it starts');
    add('Docked', docked, 'The ships docked in it: they ride as part of its weight, and come out with Undock');
  }

  /** A badge for each upgrade of its kind, with its level pips; a badge's card says what it does (display only). */
  private showBadges(u: UnitView): void {
    const ups = (this.deps.store.latest?.economy?.upgrades ?? []).filter((x) => isUpgradeId(x.id) && UPGRADES[x.id].kind === u.kind);
    const key = ups.map((x) => `${x.id}:${x.level}`).join('|');
    if (key !== this.badgeKey) {
      this.badgeKey = key;
      this.badges.innerHTML = '';
      if (ups.length) this.badges.append(h('span', 'sel-chip-label', 'Upgrades'));
      for (const x of ups) {
        const b = button('sel-badge', `${isUpgradeId(x.id) ? UPGRADES[x.id].badge : x.label} ${'●'.repeat(x.level)}${'○'.repeat(x.levels - x.level)}`, `${x.label}: level ${x.level} of ${x.levels} · click for what it does`);
        b.onclick = () => {
          this.openBadge = this.openBadge === x.id ? null : x.id;
          this.badgeKey = '';
        };
        this.badges.append(b);
      }
    }
    const open = ups.find((x) => x.id === this.openBadge);
    this.badgeCard.hidden = !open;
    if (open) setText(this.badgeCard, badgeWords(open));
  }

  // ---------------------------------------------------------------- several

  private showMany(units: UnitView[]): void {
    const { controls } = this.deps;
    const tileKey = units.map((u) => u.id).join(',');
    if (tileKey !== this.tileKey) {
      this.tileKey = tileKey;
      this.tiles.innerHTML = '';
      for (const u of units) {
        const t = button('sel-tile', '', () => `${u.name}: ${this.deps.statusOf(this.deps.store.latest?.units.find((x) => x.id === u.id) ?? u)} · click: its card below ({key:cycleShips} steps through them) · double-click: select it alone`);
        t.dataset.id = u.id;
        t.append(h('span', 'sel-tile-tag', u.id), h('span', 'sel-tile-bar'));
        (t.lastElementChild as HTMLElement).append(h('i'));
        t.onclick = () => (this.focusedId = u.id);
        t.ondblclick = () => controls.select([u.id]);
        this.tiles.append(t);
      }
    }
    for (const u of units) {
      const t = this.tiles.querySelector<HTMLElement>(`.sel-tile[data-id="${u.id}"]`);
      if (!t) continue;
      t.classList.toggle('shown', u.id === this.focusedId);
      const frac = KINDS[u.kind].charge ? (u.charge ?? 0) : u.carry && u.stores ? storeTotal(u.stores) / u.carry : 0;
      (t.querySelector('.sel-tile-bar i') as HTMLElement).style.width = pct(Math.min(1, frac));
    }
  }
}

/** A badge's card: what the upgrade does, its level, now and next, and what the next costs at a station. */
function badgeWords(x: UpgradeView): string {
  const next = x.next ? ` Next: ${fmtEnergy(x.next.value)}, for ${x.next.points} points, ${fmtEnergy(x.next.rhythm)} rhythm and about ${fmtDuration(x.next.seconds)} at ${aOrAn(KIND_NAME.research_station)}.` : ' It is at its last level.';
  return `${x.label}, level ${x.level} of ${x.levels}: ${x.what}. Now ${fmtEnergy(x.now)}.${next}`;
}

/**
 * The groups bar (step 12, Part 4), above the selection panel: an Idle button that steps through the ships
 * with nothing to do, and a button for each control group with ships in it.
 */
export class GroupsBar {
  private key = '';
  private idleAt = -1;
  private readonly idle: HTMLButtonElement;
  private readonly groups = h('span', 'grp-list');

  constructor(panel: Panel, private readonly deps: { store: ClientStore; controls: Controls; toast(text: string): void }) {
    this.idle = button('grp idle', 'Idle', 'Ships with nothing to do, not docked: click to select the next and bring the camera to it');
    this.idle.onclick = () => this.nextIdle();
    panel.body.append(this.idle, this.groups);
  }

  /** Ships (not structures) out in space with no order, nothing queued and not launching. */
  private idleShips(): UnitView[] {
    return (this.deps.store.latest?.units ?? []).filter((u) => KINDS[u.kind].category === 'unit' && !u.dockedIn && !u.order && !u.queue?.length && !u.launching);
  }

  private nextIdle(): void {
    const idle = this.idleShips();
    if (!idle.length) return this.deps.toast('No ship is idle.');
    this.idleAt = (this.idleAt + 1) % idle.length;
    const u = idle[this.idleAt];
    if (this.deps.store.inView(u.galaxy)) {
      this.deps.controls.select([u.id]);
      this.deps.controls.focusUnits([u.id], false, 'idle');
    } else this.deps.controls.goToUnit(u.id, false, 'idle');
  }

  update(): void {
    const { controls, store } = this.deps;
    const idle = this.idleShips().length;
    setText(this.idle, idle ? `Idle · ${idle}` : 'Idle');
    this.idle.classList.toggle('none', !idle);
    const live = new Set((store.latest?.units ?? []).map((u) => u.id));
    const groups = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n) => ({ n, size: controls.groups.members(n, live).length })).filter((g) => g.size > 0);
    const key = groups.map((g) => `${g.n}:${g.size}`).join(' ');
    if (key === this.key) return;
    this.key = key;
    this.groups.innerHTML = '';
    for (const g of groups) {
      const b = button('grp', `${g.n} · ${g.size}`, `Group ${g.n}: ${g.size} ship${g.size > 1 ? 's' : ''} · click to select, twice to bring the camera · {mod:groupSet} + ${g.n} sets it`);
      b.onclick = () => controls.recallGroup(g.n);
      this.groups.append(b);
    }
  }
}
