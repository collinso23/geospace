import type { Command, UnitView, UpgradeView } from '../../shared/protocol';
import { JOB_LIMIT } from '../../shared/queue';
import { fmtDuration, fmtEnergy } from '../../sim/economy';
import { KIND_LIST, KIND_NAME, KINDS } from '../../sim/kinds';
import { UPGRADES, isUpgradeId } from '../../sim/research';
import { aOrAn } from '../../shared/words';
import type { ClientStore } from '../store';
import { button } from './framework/tooltips';

// The upgrades window (step 12, Part 5; the mockup's board 4): every upgrade there is, by kind, each with what
// it does, its level, now and next, and what the next costs, and Research, which adds it to the queue of the
// Research Station in place with the fewest jobs (paid when it starts). It opens from a station's command
// card (All upgrades). A ship's own badges show its kind's alone.

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
const setText = (e: HTMLElement, text: string) => void (e.textContent !== text && (e.textContent = text));
const ordinal = (n: number) => ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'][n - 1] ?? `${n}th`;

export interface UpgradesDeps {
  store: ClientStore;
  issue(cmd: Command): Promise<{ ok: boolean; error?: string; note?: string }>;
  toast(message: string, kind?: 'error' | 'info'): void;
}

/** Where an upgrade is in hand: at work at a station, or waiting in its queue. */
type InHand = { st: UnitView; job: number; level: number; done?: number };

export function buildUpgrades(deps: UpgradesDeps): { el: HTMLElement; refresh(): void } {
  const el = h('div', 'upgrades-window');
  el.append(h('h2', '', 'Upgrades'));
  const head = h('p', 'muted upg-head');
  const grid = h('div', 'upg-grid');
  el.append(head, grid);
  let key = '';
  const progress = new Map<string, HTMLElement>();

  const stations = () => (deps.store.latest?.units ?? []).filter((u) => KINDS[u.kind].orders.includes('research') && u.placed);
  const load = (u: UnitView) => (u.researching ? 1 : 0) + (u.jobs?.length ?? 0);
  /** The first place an upgrade is in hand, if any. */
  const inHand = (id: string): InHand | null => {
    for (const st of stations()) {
      if (st.researching?.upgrade === id) return { st, job: 0, level: st.researching.level, done: st.researching.done / Math.max(1, st.researching.need) };
      const i = st.jobs?.findIndex((j) => j.type === 'research' && j.upgrade === id) ?? -1;
      if (i >= 0) {
        const j = st.jobs![i];
        return { st, job: i + 1, level: j.type === 'research' ? j.level : 0 };
      }
    }
    return null;
  };

  const research = (u: UpgradeView) => {
    const free = [...stations()].sort((a, b) => load(a) - load(b)).find((s) => load(s) < JOB_LIMIT);
    if (!free) return deps.toast(stations().length ? `Every ${KIND_NAME.research_station}'s queue is full: cancel a job first.` : `Build ${aOrAn(KIND_NAME.research_station)} and fly it to its place to research.`, 'error');
    void deps.issue({ type: 'research', unitId: free.id, upgrade: u.id }).then((r) => r.ok && r.note && deps.toast(r.note));
  };

  const card = (u: UpgradeView) => {
    const c = h('div', 'upg-card');
    const top = h('div', 'upg-top');
    top.append(h('span', 'upg-name', u.label), h('span', 'upg-pips', `${'●'.repeat(u.level)}${'○'.repeat(u.levels - u.level)}`));
    c.append(top, h('div', 'upg-what', `${u.what}.`));
    c.append(h('div', 'upg-now', u.next ? `Now ${fmtEnergy(u.now)} · next ${fmtEnergy(u.next.value)} · ${u.next.points} points, ${fmtEnergy(u.next.rhythm)} rhythm, about ${fmtDuration(u.next.seconds)}` : `Now ${fmtEnergy(u.now)} · its last level`));
    const row = h('div', 'upg-row');
    const held = inHand(u.id);
    if (held && held.job === 0) {
      const p = h('span', 'upg-progress');
      progress.set(u.id, p);
      const cancel = button('action', 'Cancel', `Stop researching ${u.label} ${held.level} at ${held.st.name}: the points come back; the rhythm spent stays spent`);
      cancel.onclick = () => void deps.issue({ type: 'cancelResearch', unitId: held.st.id });
      row.append(p, cancel);
    } else if (held) {
      const cancel = button('action', 'Cancel', `Take ${u.label} ${held.level} off ${held.st.name}'s queue, for nothing: it isn't paid yet`);
      cancel.onclick = () => void deps.issue({ type: 'cancelResearch', unitId: held.st.id, job: held.job });
      row.append(h('span', 'upg-progress', `${u.label} ${held.level}: waiting at ${held.st.name}, ${ordinal(held.job)} in its queue`), cancel);
    }
    if (u.next) {
      const go = button('action primary', 'Research', `Research ${u.label} ${u.level + 1}${held ? ' after the one in hand' : ''}: it goes to the ${KIND_NAME.research_station} with the fewest jobs, and is paid when it starts`);
      go.disabled = !stations().length;
      go.onclick = () => research(u);
      row.append(go);
    }
    c.append(row);
    return c;
  };

  const refresh = () => {
    const s = deps.store.latest;
    const ups = s?.economy?.upgrades ?? [];
    const sts = stations();
    setText(head, !s?.economy ? 'No economy in this world: nothing to research.' : `${s.economy.research} research points · ${sts.length ? `${sts.length} ${KIND_NAME.research_station}${sts.length > 1 ? 's' : ''} in place` : `no ${KIND_NAME.research_station} in place: build one to research`}`);
    const state = ups.map((u) => {
      const held = inHand(u.id);
      return `${u.id}:${u.level}:${held ? `${held.st.id}/${held.job}/${held.level}` : '-'}`;
    });
    const k = `${state.join('|')}#${sts.map((x) => x.id).join(',')}`;
    if (k !== key) {
      key = k;
      grid.innerHTML = '';
      progress.clear();
      // By kind: the fleet's first, then each kind's in the Ships page's order.
      const groups: [string, UpgradeView[]][] = [['The fleet', ups.filter((u) => !isUpgradeId(u.id) || !UPGRADES[u.id].kind)]];
      for (const kind of KIND_LIST) groups.push([KINDS[kind].name, ups.filter((u) => isUpgradeId(u.id) && UPGRADES[u.id].kind === kind)]);
      for (const [name, list] of groups) {
        if (!list.length) continue;
        const g = h('div', 'upg-group');
        g.append(h('h3', '', name), ...list.map(card));
        grid.append(g);
      }
    }
    for (const u of ups) {
      const p = progress.get(u.id), held = inHand(u.id);
      if (p && held?.done !== undefined) setText(p, `${u.label} ${held.level}: ${Math.round(held.done * 100)}% at ${held.st.name}`);
    }
  };
  refresh();
  return { el, refresh };
}
