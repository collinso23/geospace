import type { Command, UnitKind } from '../../shared/protocol';
import { fmtEnergy } from '../../sim/economy';
import { KIND_LIST, KIND_NAME, KINDS, takes } from '../../sim/kinds';
import { LAWS_01 } from '../../content/rules01';
import { KIND_CLIENT } from '../kinds';
import type { AmountAsk, CardCommand, CommandContext } from '../kinds/parts';
import type { Controls } from '../input/controls';
import { codeLabel, keymap } from '../input/keymap';
import type { ClientStore } from '../store';
import type { Panel } from './framework/panels';
import { button, tip } from './framework/tooltips';

/**
 * The command card (step 12, Part 3; design/done/GAME_01_STEP12_UI_PLAN.md): the selected ships' orders on a
 * grid of five by three. The top row is every ship's own (Move, Hold, Follow, Dock); the rows below are
 * its kind's, from its file in src/client/kinds/ (`commands`), each in its own place. A button shows the
 * key its action is bound to in keymap.ts and, clicked, does what that key does. A submenu (Build,
 * Ballast, Convert, Load) takes the grid's place, with Back; an amount it needs is asked in a row in
 * the hint above the card.
 */

const COLS = 5;
const CELLS = 3 * COLS;
/** Where a kind's own commands start (the second row), and where Back sits in a submenu (the last cell). */
const OWN = COLS;
const BACK = CELLS - 1;

/** Every ship's own orders: the top row, shown while any selected ship takes them. */
const COMMON: CardCommand[] = [
  {
    id: 'move',
    label: 'Move',
    action: 'moveMode',
    tip: 'Move ({key:moveMode}): aim on the disc, {mouse:select} to send · or {mouse:order} in space for a quick move',
    shown: (x) => x.selected.some((u) => takes(u, 'move')),
  },
  {
    id: 'hold',
    label: 'Hold',
    action: 'stop',
    tip: 'Hold position ({key:stop}): it stops what it is doing and holds where it is',
    shown: (x) => x.selected.some((u) => takes(u, 'stop')),
  },
  {
    id: 'follow',
    label: 'Follow',
    mouse: 'order',
    tip: 'Follow a ship: {mouse:select} the ship next · or {mouse:order} a ship at any time',
    shown: (x) => x.selected.some((u) => takes(u, 'follow')),
    run: (x) => x.controls.startFollow(),
  },
  {
    id: 'dock',
    label: (x) => (x.selected.some((u) => !u.dockedIn && takes(u, 'dock')) ? 'Dock' : 'Undock'),
    action: 'dock',
    tip: `Dock ({key:dock}): each flies to the ${KIND_NAME.mothership} and docks, and docked it does nothing and rides as part of its weight · the docked ones undock`,
    shown: (x) => x.selected.some((u) => (u.dockedIn ? takes(u, 'undock') : takes(u, 'dock'))),
  },
];

const BACK_CMD: CardCommand = { id: 'back', label: 'Back', action: 'clear', tip: 'Back to its orders ({key:clear})' };

const PRESETS: readonly [label: string, share: number][] = [['¼', 0.25], ['½', 0.5], ['All', 1]];

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

const setText = (e: HTMLElement, text: string) => void (e.textContent !== text && (e.textContent = text));
const labelOf = (c: CardCommand, x: CommandContext) => (typeof c.label === 'function' ? c.label(x) : c.label);
/** The key its action is bound to (the first), or the mouse gesture, as keymap.ts has them now. */
const keyOf = (c: CardCommand) => (c.action ? (keymap.keysFor(c.action).map(codeLabel)[0] ?? '') : c.mouse ? keymap.mouseLabel(c.mouse) : '');

export interface CommandCardDeps {
  store: ClientStore;
  controls: Controls;
  issue(cmd: Command): Promise<{ ok: boolean; error?: string; note?: string }>;
  toast(message: string, kind?: 'error' | 'info'): void;
  /** Open the upgrades window (step 12, Part 5). */
  openUpgrades(): void;
}

export class CommandCard {
  /** The kind whose commands show: the first selected ship's, kept while one of that kind stays selected. */
  private kind: UnitKind | null = null;
  /** The submenu open, if any. */
  private menu: CardCommand | null = null;
  /** The amount being asked in the hint, if any. */
  private asking: AmountAsk | null = null;
  private x: CommandContext | null = null;
  /** What each cell holds now. */
  private placed: (CardCommand | null)[] = [];
  /** What the cells were drawn from: they are redrawn only when it changes. */
  private drawn = '';
  private readonly cells: HTMLButtonElement[] = [];
  private readonly row: HTMLElement;
  private readonly rowTitle: HTMLElement;
  private readonly presets: HTMLElement;
  private readonly field: HTMLInputElement;
  private readonly note: HTMLElement;

  constructor(private readonly panel: Panel, hint: Panel, private readonly deps: CommandCardDeps) {
    for (let i = 0; i < CELLS; i++) {
      const b = button('cc-cell empty', '', () => this.tipOf(i));
      b.append(h('span', 'cc-label'), h('span', 'cc-key'));
      b.onclick = (e) => {
        e.stopPropagation();
        this.click(i);
      };
      this.cells.push(b);
      panel.body.append(b);
    }
    // The amount row, in the hint above the card: presets, a number, Enter or Send.
    this.row = h('div', 'cc-amount');
    this.row.hidden = true;
    this.rowTitle = h('span', 'cc-amount-title');
    this.presets = h('span', 'cc-amount-row');
    this.field = tip(h('input'), 'How much: type a number, then Enter');
    this.field.type = 'number';
    this.field.min = '0';
    this.field.addEventListener('input', () => this.showNote());
    this.field.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.send(Number(this.field.value));
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.back();
      }
    });
    const go = button('action primary', 'Send', 'Send this amount · Enter');
    go.onclick = () => this.send(Number(this.field.value));
    const shut = button('action', '×', 'Close · {key:clear}');
    shut.onclick = () => this.back();
    const line = h('div', 'cc-amount-row');
    line.append(this.rowTitle, this.presets, this.field, go, shut);
    this.note = h('div', 'cc-amount-note');
    this.row.append(line, this.note);
    hint.body.append(this.row);
    // A key rebound shows on its button at once.
    keymap.onChange(() => (this.drawn = ''));
  }

  /** Whether an amount is being asked (the hint shows that instead of its line). */
  get amountOpen(): boolean {
    return !!this.asking;
  }

  /** The kind whose orders show (step 12, Part 4: the selection panel's tabs and Tab choose it). */
  get kindShown(): UnitKind | null {
    return this.kind;
  }

  setKind(kind: UnitKind): void {
    if (kind === this.kind) return;
    this.kind = kind;
    this.menu = null;
    this.close();
    this.redraw();
  }

  /** The next kind among the selected ships' (Tab); false when they are all of one kind, or none. */
  nextKind(): boolean {
    const { store, controls } = this.deps;
    const kinds = KIND_LIST.filter((k) => (store.latest?.units ?? []).some((u) => u.kind === k && controls.selection.has(u.id)));
    if (kinds.length < 2) return false;
    const i = this.kind ? kinds.indexOf(this.kind) : -1;
    this.setKind(kinds[(i + 1) % kinds.length]);
    return true;
  }

  /** Each HUD frame: what is selected, its commands, and which are lit. */
  update(): void {
    const x = this.context();
    this.x = x;
    const kind = x?.units[0]?.kind ?? null;
    if (kind !== this.kind) {
      this.kind = kind;
      this.menu = null;
      this.close();
    }
    this.placed = this.layout(x);
    // Its heading: the kind shown, how many, and the submenu open.
    const name = kind ? `${KINDS[kind].name}${x && x.units.length > 1 ? ` ×${x.units.length}` : ''}` : 'nothing selected';
    const heading = this.menu && x ? `${name} · ${labelOf(this.menu, x)}` : name;
    const key = `${heading}|${this.placed.map((c) => (c && x ? `${c.id}:${labelOf(c, x)}:${keyOf(c)}` : '-')).join('|')}`;
    if (key !== this.drawn) {
      this.drawn = key;
      this.placed.forEach((c, i) => {
        const b = this.cells[i];
        b.classList.toggle('empty', !c);
        setText(b.firstElementChild as HTMLElement, c && x ? labelOf(c, x) : '');
        setText(b.lastElementChild as HTMLElement, c ? keyOf(c) : '');
      });
      setText(this.panel.extra, heading);
    }
    this.placed.forEach((c, i) => this.cells[i].classList.toggle('on', !!(c?.lit && x && c.lit(x))));
  }

  /** Esc: close the amount asked, else the submenu. False when there was neither. */
  back(): boolean {
    if (this.asking) {
      this.close();
      return true;
    }
    if (!this.menu) return false;
    this.menu = null;
    this.redraw();
    return true;
  }

  /** The selected ships, the kind shown and what its commands work with; null with nothing selected. */
  private context(): CommandContext | null {
    const { store, controls, issue, toast } = this.deps;
    const s = store.latest;
    const selected = s?.units.filter((u) => controls.selection.has(u.id)) ?? [];
    if (!s || !selected.length) return null;
    const kind = this.kind && selected.some((u) => u.kind === this.kind) ? this.kind : selected[0].kind;
    return {
      controls,
      units: selected.filter((u) => u.kind === kind),
      selected,
      all: s.units,
      economy: s.economy,
      c: store.layout?.lightSpeed ?? LAWS_01.c,
      anomaly: s.anomalies.find((a) => a.id === controls.selectedAnomaly),
      // A refusal is said once, by the store; an accepted order's note when asked (the yard's and the converter's).
      issue: (cmd, sayNote) => void issue(cmd).then((r) => sayNote && r.ok && r.note && toast(r.note)),
      toast: (m, k) => toast(m, k),
      askAmount: (a) => this.ask(a),
      openUpgrades: () => this.deps.openUpgrades(),
    };
  }

  /** What each of the fifteen cells holds. */
  private layout(x: CommandContext | null): (CardCommand | null)[] {
    const cells: (CardCommand | null)[] = Array.from({ length: CELLS }, () => null);
    if (!x) return cells;
    const show = (c: CardCommand) => (!c.shown || c.shown(x) ? c : null);
    if (this.menu) {
      (this.menu.menu?.(x) ?? []).slice(0, BACK).forEach((c, i) => (cells[i] = show(c)));
      cells[BACK] = BACK_CMD;
      return cells;
    }
    COMMON.forEach((c, i) => (cells[i] = show(c)));
    (KIND_CLIENT[x.units[0].kind].commands ?? []).slice(0, CELLS - OWN).forEach((c, i) => (cells[OWN + i] = show(c)));
    return cells;
  }

  private tipOf(i: number): string | null {
    const c = this.placed[i], x = this.x;
    if (!c || !x) return null;
    return typeof c.tip === 'function' ? c.tip(x) : c.tip;
  }

  private click(i: number): void {
    const c = this.placed[i], x = this.x;
    if (!c || !x) return;
    if (c === BACK_CMD) {
      this.back();
      return;
    }
    if (c.menu) {
      this.menu = c;
      this.close();
      return this.redraw();
    }
    const inMenu = !!this.menu;
    if (c.run) c.run(x);
    else if (c.action) x.controls.perform(c.action, 'command card');
    // Done in a submenu, the card goes back to its orders (unless an amount is still to be given).
    if (inMenu && !this.asking) this.menu = null;
    this.redraw();
  }

  private redraw(): void {
    this.drawn = '';
    this.update();
  }

  /** Ask for an amount in the hint above the card: a quarter, half or all of the most it can take, or a number. */
  private ask(a: AmountAsk): void {
    this.asking = a;
    setText(this.rowTitle, a.title);
    this.presets.replaceChildren(
      ...PRESETS.map(([label, share]) => {
        const n = share === 1 ? a.most : Math.floor(a.most * share);
        const b = button('action cc-preset', `${label} · ${fmtEnergy(n)}`, share === 1 ? `Send ${fmtEnergy(n)}: all it can take now` : `Send ${fmtEnergy(n)}: ${label} of all it can take now`);
        b.onclick = () => this.send(n);
        return b;
      }),
    );
    this.field.value = String(Math.floor(a.most));
    this.showNote();
    this.row.hidden = false;
    this.field.focus();
    this.field.select();
  }

  private showNote(): void {
    setText(this.note, this.asking?.note?.(Number(this.field.value)) ?? '');
  }

  private send(n: number): void {
    const a = this.asking;
    if (!a) return;
    if (!(n > 0)) return this.deps.toast('Give an amount above 0.', 'error');
    a.send(n);
    this.close();
    this.menu = null;
    this.redraw();
  }

  private close(): void {
    this.asking = null;
    this.row.hidden = true;
    if (document.activeElement === this.field) this.field.blur();
  }
}
