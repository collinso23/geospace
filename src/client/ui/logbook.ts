import { emptyFilter, matchDiscovery, matchFacets, type FacetFilter } from '../../shared/facets';
import { fmtPull } from '../../shared/format';
import type { Command, Discovery, EntryView, Evidence, FacetForm, FacetMotion, ProjectionObservation, Vec3 } from '../../shared/protocol';
import { TICK_HZ } from '../../shared/version';
import { nameUnweighed } from '../../sim/unseen';
import { SENSOR_DIM } from '../../sim/instruments/spatialAnalyzer';
import { keymap } from '../input/keymap';
import { CHANGED_TIP, ageTip } from './readingNotes';
import { shipPages } from './shipGuide';
import type { ClientStore } from '../store';
import { button, tip } from './framework/tooltips';
import { KIND_NAME } from '../../sim/kinds';

export type Slot = 'dimension' | 'structure' | 'dynamics';
export const SLOTS: readonly Slot[] = ['dimension', 'structure', 'dynamics'];
const SLOT_LABEL: Record<Slot, string> = { dimension: 'Dimension', structure: 'Shadow', dynamics: 'Dynamics' };
const STATE_LABEL: Record<EntryView['state'], string> = { trace: 'trace', partial: 'partial', provisional: 'provisional', confirmed: 'confirmed' };

export interface LogbookDeps {
  store: ClientStore;
  issue(cmd: Command): Promise<{ ok: boolean; error?: string }>;
  openPlate(anomalyId: string): void;
  /** Select a sighting and bring the camera to it. */
  goTo(anomalyId: string): void;
  /** Bring the camera to a place, seen whole with its error round it (a fix on something unseen). */
  goToPoint(pos: Vec3, radius: number, galaxy?: string): void;
  /** Choose an entry to file this sighting under, coming back to the logbook afterwards. */
  openLinkChooser(anomalyId: string): void;
  /** Redraw whatever logbook view is open, after a link or unlink lands. */
  refresh(): void;
}

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** One evidence slot in plain words, or null when nothing has been measured. */
export function slotText(e: Evidence, k: Slot): string | null {
  if (k === 'dimension') return e.dimension ? `${e.dimension.value} of ${SENSOR_DIM} sensor directions` : null;
  if (k === 'structure') {
    const r = e.structure?.reading;
    if (!r) return null;
    if (r.kind === 'cloud')
      return r.apart
        ? `cloud · ${r.parts} parts apart · each ${(r.partSize ?? 0).toFixed(2)} · fills ${(r.dimension ?? 0).toFixed(2)} dimensions`
        : `cloud · parts meet · ${r.parts} seen`;
    return r.kind === 'discrete'
      ? `${r.vertexCount} points · ${r.edgeCount} edges · ${r.lengths.length === 1 ? 'one length' : `${r.lengths.length} lengths`}${r.sameCorners && r.vertexCount > 0 ? ' · corners alike' : ''}`
      : `continuous path · ${r.nonRepeating ? 'never repeats' : 'closes on itself'}`;
  }
  const d = e.dynamics;
  return d ? `λ ≈ ${d.lambda.toFixed(3)} · ${d.regime} · ${d.rigid ? 'rigid' : 'flowing'}${(d.swing ?? 1) >= 1.05 ? ` · its motion swings ×${d.swing}` : ''}` : null;
}

/** A small drawing of a captured shadow, seen from the front: the player's own observation. */
export function shadowThumb(o: ProjectionObservation | undefined, size = 84): string {
  const pad = 6, r = size / 2 - pad;
  const X = (i: number) => (size / 2 + o!.points[i * 3] * r).toFixed(1);
  const Y = (i: number) => (size / 2 - o!.points[i * 3 + 1] * r).toFixed(1);
  let body = '';
  if (!o) body = `<text x="${size / 2}" y="${size / 2 + 4}" text-anchor="middle" font-size="10" fill="#56627c">no shadow</text>`;
  else if (o.kind === 'discrete') {
    const e = o.edges ?? [];
    for (let i = 0; i < e.length; i += 2) body += `<line x1="${X(e[i])}" y1="${Y(e[i])}" x2="${X(e[i + 1])}" y2="${Y(e[i + 1])}" stroke="#8fdcff" stroke-opacity="0.45" stroke-width="0.8"/>`;
    for (let i = 0; i < o.points.length / 3; i++) body += `<circle cx="${X(i)}" cy="${Y(i)}" r="1.6" fill="#e3bd6b"/>`;
  } else if (o.kind === 'cloud') {
    const n = o.points.length / 3;
    const step = Math.max(1, Math.ceil(n / 300));
    for (let i = 0; i < n; i += step) body += `<circle cx="${X(i)}" cy="${Y(i)}" r="0.7" fill="#8fdcff" fill-opacity="0.75"/>`;
  } else {
    const n = o.points.length / 3;
    const step = Math.max(1, Math.floor(n / 240));
    const pts: string[] = [];
    for (let i = 0; i < n; i += step) pts.push(`${X(i)},${Y(i)}`);
    body = `<polyline points="${pts.join(' ')}" fill="none" stroke="#8fdcff" stroke-opacity="0.7" stroke-width="0.8"/>`;
  }
  return `<svg class="thumb" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" rx="4" fill="#070b16"/>${body}</svg>`;
}

const designation = (store: ClientStore, id: string) => store.latest?.anomalies.find((a) => a.id === id)?.designation ?? id;
const short = (des: string) => des.replace(/^Anomaly /, '');
export const entryName = (store: ClientStore, e: EntryView) => e.anomalyIds.map((id) => short(designation(store, id))).join(' + ');

/** What one sighting has been shown to be, in the words the rules gave it. */
function sightingVerdict(store: ClientStore, anomalyId: string): string {
  const d = store.discoveryFor(anomalyId);
  if (!d) return 'no verdict yet';
  return d.tier === 'confirmed' ? `${d.title}${d.changedSince !== undefined ? ' (it has changed since)' : ''}` : `provisionally ${d.plainName}`;
}

/** What an entry has been shown to be: a confirmed title, the pooled plain words, or how far it got. */
function entryVerdict(store: ClientStore, e: EntryView): string {
  const confirmed = e.confirmed.map((id) => store.discoveries.get(id)).filter((d) => !!d);
  if (confirmed.length) return [...new Set(confirmed.map((d) => d!.title))].join(' · ') + (confirmed.some((d) => d!.firstOfKind) ? ' · first of its kind' : '');
  if (e.pooled) return `Provisionally ${e.pooled}${e.anomalyIds.length > 1 ? ', from the linked sightings together' : ''}`;
  return e.state === 'trace' ? 'Found; nothing measured yet.' : 'Some readings; not enough for a verdict.';
}

/**
 * Why a sighting can't leave its entry, if it can't: it and another sighting there are both
 * confirmed as the same thing (confirmed is never wrong). Mirrors the server's own check.
 */
export function keptTogether(store: ClientStore, e: EntryView | undefined, anomalyId: string): string | null {
  const own = store.discoveryFor(anomalyId);
  if (!e || own?.tier !== 'confirmed') return null;
  const twin = e.anomalyIds.map((id) => store.discoveryFor(id)).find((d) => d && d.anomalyId !== anomalyId && d.tier === 'confirmed' && d.kind === own.kind);
  return twin ? `${own.designation} and ${twin.designation} are both confirmed as ${own.title}; they stay together` : null;
}

/** The newest captured shadow among some sightings, for a thumbnail. */
function latestShadow(store: ClientStore, anomalyIds: string[]): ProjectionObservation | undefined {
  const all = anomalyIds.flatMap((id) => store.observationsFor(id)).filter((o): o is ProjectionObservation => o.instrument === 'projection');
  return all.sort((a, b) => b.tick - a.tick)[0];
}

/** Rows of evidence; anything not yet measured is a redaction bar, never a description. */
function evidenceTable(e: Evidence, store: ClientStore): HTMLElement {
  const t = h('table', 'lb-evidence');
  for (const k of SLOTS) {
    const row = h('tr');
    row.append(h('td', 'ev-label', SLOT_LABEL[k]));
    const cell = h('td');
    const text = slotText(e, k);
    if (text) {
      cell.textContent = text;
      if (e[k]?.grade === 'weak') cell.className = 'weak';
      // Its age is in its tip, worked out when the tip shows, so it never goes stale in an open logbook.
      const id = e[k]?.observationId;
      if (id) tip(cell, () => ageTip(store.readingSeconds(id)));
      if (e[k]?.changedSince !== undefined) cell.append(tip(h('span', 'ev-changed', 'before the change'), CHANGED_TIP));
    } else cell.append(h('span', 'lb-bar'));
    row.append(cell);
    t.append(row);
  }
  return t;
}

/** The logbook: entries you have found (never a count of what remains), and the field guide. */
export type LogbookTab = 'entries' | 'guide' | 'ships' | 'unseen';

export function buildLogbook(deps: LogbookDeps, tab: LogbookTab, switchTab: (t: LogbookTab) => void): HTMLElement {
  const { store } = deps;
  const lb = store.latest?.logbook;
  const layout = store.fieldGuide;
  const notes = [...store.fieldNotes.values()];
  const total = layout?.pages.reduce((s, p) => s + p.notes, 0) ?? 0;
  const box = h('div', 'list logbook-view');
  box.append(h('h2', '', 'Logbook'));
  const tabs = h('div', 'lb-tabs');
  const fleet = store.latest?.units.length ?? 0;
  for (const [id, label, what] of [
    ['entries', `Entries · ${lb ? `${lb.completed}/${lb.seen}` : '0/0'}`, 'Every entry you have found so far'],
    ['guide', `Field guide · ${notes.length}/${total}`, 'What the field guide has written from your play'],
    ['ships', `Ships · ${fleet}`, 'Your fleet: what each ship is for, how to use it, and what to mind'],
    ['unseen', `Unseen · ${(store.latest?.unseen ?? []).filter((f) => f.tier !== 'disagree').length}`, `The ${KIND_NAME.gravimeter}'s soundings of the pull, and the fixes they add up to on what nothing known accounts for`],
  ] as const) {
    const b = button(id === tab ? 'on' : '', label, what);
    b.onclick = () => switchTab(id);
    tabs.append(b);
  }
  box.append(tabs);
  if (tab === 'entries') box.append(entriesTab(deps));
  else if (tab === 'guide') box.append(guideTab(deps));
  else if (tab === 'unseen') box.append(unseenTab(deps));
  else box.append(shipsTab(deps));
  return box;
}

/**
 * The Unseen tab (build order step 9b): fixes on whatever nothing known accounts for, newest first,
 * and the soundings behind them. All of it is the player's own: soundings, and the rules' deduction
 * from them alone. None of it counts toward completed of seen.
 */
function unseenTab(deps: LogbookDeps): HTMLElement {
  const { store } = deps;
  const wrap = h('div');
  wrap.append(h('p', 'muted', `A sounding is the pull the ${KIND_NAME.gravimeter} found where it drifted, less what everything you know gives there. Two unexplained ones whose lines cross fix a place; another that agrees confirms it. Nothing here counts toward completed of seen: nothing unseen can be scanned or classified.`));
  const now = store.latest?.tick ?? 0;
  const des = (id: string) => store.latest?.anomalies.find((a) => a.id === id)?.designation ?? id;
  const age = (tick: number) => ageTip((now - tick) / TICK_HZ) ?? '';
  const fixes = [...(store.latest?.unseen ?? [])].reverse();
  const soundings = [...store.soundings.values()].reverse();
  const rims = [...store.rimSoundings.values()].reverse();
  if (rims.length) {
    // The rim (build order step 10b): where it begins each way sounded, and how deep it is there.
    wrap.append(h('div', 'lb-ship-head', 'The rim'));
    for (const r of rims) {
      const card = h('div', 'lb-note');
      card.append(tip(h('div', 'lb-note-title', `${r.id.replace('rim-', 'Rim sounding ')}${r.thin ? ' · a thin place' : ''}`), age(r.tick)));
      card.append(h('p', '', `It begins ${Math.round(r.begins).toLocaleString('en-GB')} from the centre that way; the speed that would just leave there is about ${r.escape.toFixed(1)} ± ${r.sigma} units/s${r.thin ? ', shallower than the rim’s usual' : ''}. (Thrown at ${r.speed} units/s, it climbed ${r.climbed} units in.)`));
      const go = button('', 'Show on the map', 'Bring the camera to where the rim begins that way');
      go.onclick = () => deps.goToPoint(r.at, 300, r.galaxy);
      card.append(go);
      wrap.append(card);
    }
  }
  if (!soundings.length) {
    wrap.append(h('p', 'muted', rims.length ? 'No soundings of the pull yet.' : `No soundings yet. Select the ${KIND_NAME.gravimeter} and press Sense: it drifts with its engines off and feels for whatever nothing known accounts for. Or sound the rim far out.`));
    return wrap;
  }
  if (fixes.length) {
    wrap.append(h('div', 'lb-ship-head', 'Fixes'));
    for (const f of fixes) {
      const card = h('div', 'lb-note');
      const what = f.tier === 'disagree' ? 'the soundings disagree' : `${f.tier === 'confirmed' ? 'confirmed' : 'a fix'} · ${f.pushes ? 'pushes' : 'pulls'}`;
      card.append(tip(h('div', 'lb-note-title', `${f.id.replace('unseen-', 'Unseen ')} · ${what}`), age(f.tick)));
      card.append(h('p', '', nameUnweighed(f.text, f.unweighed.map(des))));
      if (f.pos) {
        card.append(h('div', 'lb-cites', `near ${f.pos.map((x) => Math.round(x)).join(', ')}, ± ${Math.round(f.posError ?? 0)} units, as of its newest sounding · from ${f.soundingIds.length} soundings`));
        const go = button('', 'Show on the map', 'Bring the camera to where the fix puts it, as of its newest sounding: it may have moved since');
        go.onclick = () => deps.goToPoint(f.pos!, f.posError ?? 100, f.galaxy);
        card.append(go);
      }
      wrap.append(card);
    }
  }
  wrap.append(h('div', 'lb-ship-head', 'Soundings'));
  const ul = h('ul');
  for (const s of soundings) {
    const words = s.unexplained ? `an unexplained pull of ${fmtPull(s.size)} units/s², ${Math.round(s.size / s.sigma)} times its error` : `the known masses explain it, to within ${fmtPull(2 * s.sigma)}`;
    const left = s.unweighed.length ? ` · not weighed: ${s.unweighed.map(des).join(', ')}` : '';
    const rim = s.rim ? ' · taken inside the galaxy’s rim: its pull, as the galaxy’s law gives it, was taken away too' : '';
    ul.append(tip(h('li', '', `${s.id.replace('snd-', 'Sounding ')} · ${words}${left}${rim}`), age(s.tick)));
  }
  wrap.append(ul);
  return wrap;
}

/** The fleet, kind by kind: what each ship is for, its numbers, how to use it, what to mind. */
function shipsTab(deps: LogbookDeps): HTMLElement {
  const units = deps.store.latest?.units ?? [];
  const wrap = h('div');
  wrap.append(h('p', 'muted', 'Every ship flies by thrust in a vacuum: nothing slows it for free, and everything with mass pulls on it. A ship holds its place only while its engines can match the pull, which the bar under its card shows.'));
  for (const page of shipPages()) {
    const mine = units.filter((u) => u.kind === page.kind);
    if (!mine.length) continue;
    const card = h('div', 'lb-ship');
    card.append(h('h3', '', `${page.title} · ${page.role}`));
    card.append(h('div', 'lb-ship-names', mine.map((u) => u.name).join(', ')));
    card.append(h('p', '', page.purpose));
    const list = (title: string, items: string[]) => {
      if (!items.length) return;
      card.append(h('div', 'lb-ship-head', title));
      const ul = h('ul');
      for (const i of items) ul.append(h('li', '', i));
      card.append(ul);
    };
    list('Numbers', page.facts);
    list('How to use it', page.how);
    list('Mind', page.mind);
    wrap.append(card);
  }
  return wrap;
}

/** What the Entries tab shows: kept here, so it outlives the window's redraws. */
let filter: FacetFilter = {};

const FORMS: FacetForm[] = ['rigid shape', 'shifting shape', 'flow', 'cloud'];
const MOTIONS: FacetMotion[] = ['turns rigidly', 'closes on itself', 'never repeats', 'chaotic', 'corners shift', 'too close to call'];

/** An entry matches through its confirmed discoveries, or else through what its pooled readings show (never confirmed). */
function entryMatches(store: ClientStore, e: EntryView, f: FacetFilter): boolean {
  if (emptyFilter(f)) return true;
  const confirmed = e.confirmed.map((id) => store.discoveries.get(id)).filter((d): d is Discovery => !!d);
  return confirmed.length ? confirmed.some((d) => matchDiscovery(d, f)) : matchFacets(e.facets ?? [], f);
}

/** The filter row: look for entries by what was measured. */
function filterRow(deps: LogbookDeps, shown: number, total: number): HTMLElement {
  const row = h('div', 'lb-filters');
  const set = (next: FacetFilter) => {
    filter = next;
    deps.refresh();
  };
  const choose = (label: string, what: string, options: [string, string][], current: string | number | undefined, apply: (v: string) => FacetFilter) => {
    const sel = h('select');
    for (const [value, text] of options) {
      const o = h('option', '', text);
      o.value = value;
      o.selected = String(current ?? '') === value;
      sel.append(o);
    }
    sel.onchange = () => set(apply(sel.value));
    const wrap = tip(h('label', '', label), what);
    wrap.append(sel);
    return wrap;
  };
  row.append(
    choose('Dimensions', 'Only entries in this many dimensions', [['', 'any'], ...Array.from({ length: SENSOR_DIM + 1 }, (_, k) => k).map((k): [string, string] => [String(k), String(k)])], filter.dimensions, (v) => ({ ...filter, dimensions: v === '' ? undefined : Number(v) })),
    choose('Form', 'Rigid shapes, shapes whose corners shift, flows, or clouds', [['', 'any'], ...FORMS.map((f): [string, string] => [f, f])], filter.form, (v) => ({ ...filter, form: (v || undefined) as FacetForm | undefined })),
    choose('Motion', 'How it moves, from the probe and the shadow', [['', 'any'], ...MOTIONS.map((m): [string, string] => [m, m])], filter.motion, (v) => ({ ...filter, motion: (v || undefined) as FacetMotion | undefined })),
  );
  const corners = h('input');
  corners.type = 'number';
  corners.min = '1';
  corners.placeholder = 'any';
  if (filter.corners !== undefined) corners.value = String(filter.corners);
  corners.onchange = () => set({ ...filter, corners: corners.value === '' ? undefined : Math.max(1, Math.round(Number(corners.value))) });
  const cornersLabel = tip(h('label', '', 'Corners'), 'Only shapes with exactly this many corners');
  cornersLabel.append(corners);
  const parts = h('input');
  parts.type = 'number';
  parts.min = '1';
  parts.placeholder = 'any';
  if (filter.parts !== undefined) parts.value = String(filter.parts);
  parts.onchange = () => set({ ...filter, parts: parts.value === '' ? undefined : Math.max(1, Math.round(Number(parts.value))) });
  const partsLabel = tip(h('label', '', 'Parts'), 'Only clouds made of exactly this many parts');
  partsLabel.append(parts);
  const box = (label: string, what: string, on: boolean, apply: (on: boolean) => FacetFilter) => {
    const input = h('input');
    input.type = 'checkbox';
    input.checked = on;
    input.onchange = () => set(apply(input.checked));
    const wrap = tip(h('label', 'lb-box'), what);
    wrap.append(input, document.createTextNode(label));
    return wrap;
  };
  row.append(
    cornersLabel,
    partsLabel,
    box('confirmed only', 'Only entries with a confirmed sighting', !!filter.confirmed, (on) => ({ ...filter, confirmed: on || undefined })),
    box('first of its kind', 'Only entries holding the first confirmation of a kind', !!filter.firstOfKind, (on) => ({ ...filter, firstOfKind: on || undefined })),
  );
  if (!emptyFilter(filter)) {
    const clear = button('', 'Clear', 'Show every entry again');
    clear.onclick = () => set({});
    row.append(clear, h('span', 'muted', `showing ${shown} of ${total}`));
  }
  return row;
}

function entriesTab(deps: LogbookDeps): HTMLElement {
  const { store } = deps;
  const wrap = h('div');
  const all = store.latest?.logbook.entries ?? [];
  const entries = all.filter((e) => entryMatches(store, e, filter));
  wrap.append(
    h('p', 'muted', 'Completed of seen: an entry is complete once one of its sightings is confirmed. Sightings confirmed as the same thing file themselves together. Before that, a link is your guess that two sightings are one thing; the readings pool, but a verdict is still earned on one sighting.'),
  );
  if (all.length) wrap.append(filterRow(deps, entries.length, all.length));
  if (all.length === 0) wrap.append(h('p', 'muted', `Nothing found yet. Follow the ${KIND_NAME.witness_frame}’s bearing.`));
  else if (entries.length === 0) wrap.append(h('p', 'muted', 'No entry matches these filters.'));
  for (const e of entries) {
    const row = h('div', `list-row lb-entry ${e.state}`);
    const head = h('div', 'lb-head');
    head.append(h('span', 'list-main', entryName(store, e)), h('span', `state ${e.state === 'confirmed' ? 'classified' : e.state}`, STATE_LABEL[e.state]));
    row.append(head);
    row.append(h('div', 'lb-verdict', entryVerdict(store, e)));
    const body = h('div', 'lb-body');
    const thumb = h('div');
    thumb.innerHTML = shadowThumb(latestShadow(store, e.anomalyIds), 72);
    body.append(evidenceTable(e.evidence, store), thumb);
    row.append(body);
    for (const c of e.contradictions) row.append(h('div', 'lb-contra', `Readings disagree — ${c.text}`));
    const sightings = h('div', 'lb-sightings');
    for (const id of e.anomalyIds) {
      const state = store.latest?.anomalies.find((a) => a.id === id)?.state;
      const faded = state === 'faded' || state === 'left';
      const chip = h('span', `lb-chip${faded ? ' faded' : ''}`);
      const go = button(
        'lb-go',
        faded ? `${designation(store, id)} · ${state === 'left' ? 'left the galaxy' : 'faded'}` : designation(store, id),
        faded ? `${state === 'left' ? 'Left the galaxy: gone for good' : 'Faded: gone from space'}; what you learned stays here. Shows where it was last.` : 'Select it and bring the camera there',
      );
      go.onclick = () => deps.goTo(id);
      chip.append(go);
      if (store.discoveryFor(id)) {
        const plate = button('', 'plate', 'Open this sighting’s plate');
        plate.onclick = () => deps.openPlate(id);
        chip.append(plate);
      }
      const together = keptTogether(store, e, id);
      const link = button('', 'link to…', together ?? 'File this sighting under another entry: your guess that both are one thing');
      link.disabled = !!together;
      link.onclick = () => deps.openLinkChooser(id);
      chip.append(link);
      if (e.anomalyIds.length > 1) {
        const un = button('', 'unlink', together ?? 'Give this sighting an entry of its own again');
        un.disabled = !!together;
        un.onclick = async () => {
          await deps.issue({ type: 'unlink', anomalyId: id });
          setTimeout(deps.refresh, 60);
        };
        chip.append(un);
      }
      sightings.append(chip);
    }
    row.append(sightings);
    wrap.append(row);
  }
  return wrap;
}

function guideTab(deps: LogbookDeps): HTMLElement {
  const { store } = deps;
  const wrap = h('div');
  wrap.append(h('p', 'muted', 'Notes write themselves from what happens to you out here — mostly from being misled, then finding out.'));
  for (const page of store.fieldGuide?.pages ?? []) {
    wrap.append(h('h3', '', page.title));
    const notes = [...store.fieldNotes.values()].filter((n) => n.page === page.id).sort((a, b) => a.depth - b.depth);
    for (const n of notes) {
      const p = h('div', 'lb-note');
      p.append(h('div', 'lb-note-title', n.title), h('div', '', n.text));
      if (n.cites.length) p.append(h('div', 'lb-cites', `from ${n.cites.join(', ')}`));
      wrap.append(p);
    }
    for (let i = notes.length; i < page.notes; i++) {
      const bar = h('div', 'lb-locked');
      bar.style.width = `${62 + ((i * 17) % 30)}%`;
      wrap.append(bar);
    }
  }
  return wrap;
}

/** Choose an entry to file a sighting under, comparing what each side has shown so far. */
export function buildLinkChooser(deps: LogbookDeps, anomalyId: string, done: () => void): HTMLElement {
  const { store } = deps;
  const a = store.latest?.anomalies.find((x) => x.id === anomalyId);
  const box = h('div', 'list logbook-view');
  box.append(h('h2', '', `Link ${a?.designation ?? anomalyId} to…`));
  box.append(h('p', 'muted', keymap.fill('A link is your guess that both are one thing seen twice. Their readings pool in the logbook; good readings that disagree will say so. You can unlink at any time ({key:logbook} opens the logbook).')));
  const own = store.discoveryFor(anomalyId);
  const self = h('div', 'list-row lb-entry lb-self');
  self.append(h('div', 'lb-head', `This sighting · ${a?.designation ?? ''}`), h('div', 'lb-verdict', sightingVerdict(store, anomalyId)));
  const selfBody = h('div', 'lb-body');
  const selfThumb = h('div');
  selfThumb.innerHTML = shadowThumb(latestShadow(store, [anomalyId]), 72);
  selfBody.append(evidenceTable(a?.evidence ?? {}, store), selfThumb);
  self.append(selfBody);
  box.append(self);
  const candidates = (store.latest?.logbook.entries ?? []).filter((e) => !e.anomalyIds.includes(anomalyId));
  if (candidates.length === 0) box.append(h('p', 'muted', 'No other entries yet.'));
  for (const e of candidates) {
    const row = h('div', 'list-row lb-entry');
    const head = h('div', 'lb-head');
    head.append(h('span', 'list-main', entryName(store, e)), h('span', `state ${e.state === 'confirmed' ? 'classified' : e.state}`, STATE_LABEL[e.state]));
    const link = button('lb-link', 'Link', `File ${a?.designation ?? 'this sighting'} under ${entryName(store, e)}: your guess that they are one thing`);
    const error = h('div', 'lb-contra');
    // Confirmed is never wrong: two different confirmed things can't be one.
    const apart =
      own?.tier === 'confirmed' &&
      e.confirmed.map((id) => store.discoveries.get(id)).find((d) => d && d.kind !== own.kind);
    if (apart) {
      link.disabled = true;
      tip(link, `${own!.designation} is confirmed as ${own!.title}, ${apart.designation} as ${apart.title}: not one thing`);
    }
    link.onclick = async () => {
      const r = await deps.issue({ type: 'link', anomalyId, entryId: e.id });
      if (r.ok) done();
      else error.textContent = r.error ?? 'That link was refused.';
    };
    head.append(link);
    row.append(head, h('div', 'lb-verdict', entryVerdict(store, e)));
    const body = h('div', 'lb-body');
    const thumb = h('div');
    thumb.innerHTML = shadowThumb(latestShadow(store, e.anomalyIds), 72);
    body.append(evidenceTable(e.evidence, store), thumb);
    row.append(body, error);
    box.append(row);
  }
  return box;
}
