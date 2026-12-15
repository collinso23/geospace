import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { BELOW_BAR, EDGE, GAP, LayoutStore, TOP, anchorRect, isFolded, keepState, placeBox, resizeRect, snapMove, withFold } from '../src/client/ui/framework/layout';
import { SETTINGS, Settings, type KeyValueStore } from '../src/client/ui/framework/settings';
import { climbLabel } from '../src/client/input/aim';
import { shipPages } from '../src/client/ui/shipGuide';
import type { UnitKind } from '../src/shared/protocol';
import { RIDE, TOW, UNIT_STATS } from '../src/sim/units';
import { HELP } from '../src/client/agentApi';
import { fmtEnergy } from '../src/sim/economy';
import { SURVEY } from '../src/sim/instruments/survey';
import { KINDS, KIND_LIST } from '../src/sim/kinds';
import { UPGRADES, UPGRADE_IDS } from '../src/sim/research';
import { YARD } from '../src/sim/yard';
import { HELD, Keymap, MOUSE_ACTIONS } from '../src/client/input/keymap';
import { ClientStore } from '../src/client/store';

/** An in-memory stand-in for localStorage. */
function memory(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

const vp = { w: 1600, h: 900 };
const min = { w: 160, h: 48 };

describe('panel layout', () => {
  it('stores a panel against the sides it is nearest, and puts it back in the same place', () => {
    for (const r of [
      { x: 12, y: 56, w: 236, h: 300 }, // top left
      { x: 1288, y: 56, w: 300, h: 500 }, // top right
      { x: 12, y: 688, w: 420, h: 200 }, // bottom left
      { x: 640, y: 700, w: 320, h: 60 }, // bottom centre
    ]) {
      const l = anchorRect(r, vp);
      const b = placeBox(l, vp, min);
      expect(b.left).toBeCloseTo(r.x, 0);
      expect(b.width).toBe(r.w);
      if (l.ay === 't') expect(b.top).toBe(r.y);
      else expect(vp.h - b.bottom! - b.height!).toBeCloseTo(r.y, 0);
    }
    expect(anchorRect({ x: 1288, y: 56, w: 300, h: 500 }, vp)).toMatchObject({ ax: 'r', ay: 't', dx: 12 });
    expect(anchorRect({ x: 640, y: 700, w: 320, h: 60 }, vp)).toMatchObject({ ax: 'c', ay: 'b', dx: 0 });
  });

  it('keeps its corner when the window changes size, and stays reachable when it shrinks', () => {
    const l = anchorRect({ x: 1288, y: 56, w: 300, h: 0 }, vp, 0);
    expect(placeBox(l, { w: 1000, h: 700 }, min).left).toBe(1000 - 12 - 300);
    const far = anchorRect({ x: 1500, y: 800, w: 300, h: 100 }, { w: 2000, h: 1200 });
    const b = placeBox({ ...far, ax: 'l', dx: 1900, ay: 't', dy: 1150 }, { w: 800, h: 600 }, min);
    expect(b.left).toBeLessThanOrEqual(800 - 48);
    expect(b.top).toBeLessThanOrEqual(600 - 48);
    expect(placeBox({ ...far, ay: 't', dy: -50 }, vp, min).top).toBe(TOP); // never under the top bar
  });

  it('a panel as tall as its content has no fixed height, only a cap to the screen', () => {
    const b = placeBox(anchorRect({ x: 12, y: 56, w: 236, h: 0 }, vp, 0), vp, min);
    expect(b.height).toBeUndefined();
    expect(b.maxHeight).toBe(vp.h - 56 - EDGE);
  });

  it('snaps to the screen margins and beside other panels', () => {
    expect(snapMove({ x: 17, y: 60, w: 200, h: 100 }, [], vp)).toMatchObject({ x: EDGE, y: BELOW_BAR });
    const other = { x: 12, y: 56, w: 236, h: 300 };
    expect(snapMove({ x: 12 + 236 + 13, y: 200, w: 200, h: 100 }, [other], vp).x).toBe(12 + 236 + GAP);
    expect(snapMove({ x: 400, y: 400, w: 200, h: 100 }, [other], vp)).toMatchObject({ x: 400, y: 400 }); // nothing near: stays
  });

  it('resizes from any edge, keeping a minimum size', () => {
    const start = { x: 300, y: 300, w: 300, h: 200 };
    expect(resizeRect(start, 'se', 50, 40, min, [], vp)).toEqual({ x: 300, y: 300, w: 350, h: 240 });
    expect(resizeRect(start, 'w', -50, 0, min, [], vp)).toEqual({ x: 250, y: 300, w: 350, h: 200 });
    expect(resizeRect(start, 'n', 0, 500, min, [], vp).h).toBe(min.h);
  });

  it('remembers layouts in storage, and forgets them on reset', () => {
    const s = memory();
    const a = new LayoutStore(s);
    a.set('fleet', anchorRect({ x: 100, y: 100, w: 200, h: 0 }, vp, 0));
    expect(new LayoutStore(s).get('fleet')).toMatchObject({ ax: 'l', ay: 't', dx: 100, dy: 100, w: 200 });
    a.clear();
    expect(new LayoutStore(s).get('fleet')).toBeUndefined();
    s.setItem('geometrica.layout', 'not json');
    expect(new LayoutStore(s).get('fleet')).toBeUndefined();
  });

  it('remembers folded sections through a move, a resize and storage, and forgets them on reset', () => {
    const start = anchorRect({ x: 100, y: 100, w: 300, h: 0 }, vp, 0);
    expect(isFolded(start, 'laws', true)).toBe(true); // never touched: its own default
    expect(isFolded(start, 'time', false)).toBe(false);
    const folded = withFold(withFold(start, 'laws', false), 'time', true);
    expect([isFolded(folded, 'laws', true), isFolded(folded, 'time', false)]).toEqual([false, true]);
    const moved = keepState(folded, anchorRect({ x: 900, y: 300, w: 300, h: 0 }, vp, 0));
    const sized = keepState(moved, anchorRect({ x: 900, y: 300, w: 420, h: 500 }, vp, 500));
    expect(sized).toMatchObject({ w: 420, h: 500, folds: { laws: false, time: true } });
    const s = memory();
    const a = new LayoutStore(s);
    a.set('lab', sized);
    expect(new LayoutStore(s).get('lab')?.folds).toEqual({ laws: false, time: true });
    a.clear();
    expect(new LayoutStore(s).get('lab')).toBeUndefined();
    expect(keepState(start, anchorRect({ x: 50, y: 60, w: 200, h: 0 }, vp, 0)).folds).toBeUndefined(); // nothing folded: nothing carried
  });
});

describe('settings', () => {
  it('start at their defaults, and every declared setting has a tab and a sane range', () => {
    const st = new Settings(SETTINGS, memory());
    for (const d of SETTINGS) {
      expect(st.get(d.id)).toBe(d.default);
      if (d.kind === 'range') expect(d.min! <= (d.default as number) && (d.default as number) <= d.max!).toBe(true);
    }
    expect(st.sections()).toEqual(['Interface', 'View', 'Lens', 'Camera', 'Mouse']);
  });

  it('the View tab (step 11g): coverage and the path ahead start at the selected; every visual aid is a setting there', () => {
    const st = new Settings(SETTINGS, memory());
    expect([st.choice('view.coverage'), st.choice('view.pathAhead')]).toEqual(['selected', 'selected']);
    const view = SETTINGS.filter((d) => d.section === 'View').map((d) => d.id);
    for (const id of ['view.spaceGrid', 'view.mapGrid', 'view.orderLines', 'view.tethers', 'view.slotLines', 'view.trails', 'view.bearings', 'view.soundings', 'view.clockRings', 'view.labels']) {
      expect(view).toContain(id);
      expect(st.flag(id)).toBe(true);
    }
    // The path ahead was a toggle: a value saved then falls back to the default.
    const old = memory();
    old.setItem('geometrica.settings', JSON.stringify({ v: 1, values: { 'view.pathAhead': false, 'view.spaceGrid': false } }));
    const back = new Settings(SETTINGS, old);
    expect([back.choice('view.pathAhead'), back.flag('view.spaceGrid')]).toEqual(['selected', false]);
    back.set('view.coverage', 'all');
    back.set('view.coverage', 'sometimes');
    expect(back.choice('view.coverage')).toBe('all');
  });

  it('save, clamp, ignore wrong types, and reset one tab at a time', () => {
    const s = memory();
    const st = new Settings(SETTINGS, s);
    const changed: string[] = [];
    st.onChange((id) => changed.push(id));
    st.set('ui.scale', 9);
    st.set('lens.speed', 40);
    st.set('camera.invertZoom', true);
    st.set('lens.hold', 'slow');
    expect(st.num('ui.scale')).toBe(1.5);
    expect(changed).toEqual(['ui.scale', 'lens.speed', 'camera.invertZoom']);
    const again = new Settings(SETTINGS, s);
    expect([again.num('ui.scale'), again.num('lens.speed'), again.flag('camera.invertZoom')]).toEqual([1.5, 40, true]);
    again.reset('Lens');
    expect([again.num('ui.scale'), again.num('lens.speed')]).toEqual([1.5, 28]);
    again.reset();
    expect(new Settings(SETTINGS, s).num('ui.scale')).toBe(1);
  });

  it('work without any storage at all', () => {
    const st = new Settings(SETTINGS, null);
    st.set('ui.scale', 1.2);
    expect(st.num('ui.scale')).toBe(1.2);
  });
});

describe('mouse and keys', () => {
  it('the mouse buttons are the fixed gestures the game always had', () => {
    const k = new Keymap();
    const buttons = Object.fromEntries(MOUSE_ACTIONS.map((m) => [m.id, k.mouseButton(m.id)]));
    expect(buttons).toEqual({ select: 0, boxSelect: 0, order: 2, orbit: 2, pan: 1, heightMove: 2, focusClick: 0 });
    // Shift adds to the selection and queues; Ctrl previews a move with height (step 11's playtest).
    expect([k.pointerModifier('selectAdd'), k.pointerModifier('queue'), k.pointerModifier('movePreview')]).toEqual(['Shift', 'Shift', 'Control']);
    expect(k.fill('{Mouse:select} or {mouse:boxSelect} · {mouse:orbit} · {mouse:focusClick} · hold {pmod:movePreview}, press the {button:heightMove}')).toBe(
      'Left-click or left-drag · right-drag · double-click · hold Ctrl, press the right button',
    );
  });

  it('a key map saved before queues moves the move preview off Shift, so Shift can queue (step 11’s playtest)', () => {
    const s = memory();
    s.setItem('geometrica.keys', JSON.stringify({ '@pointer': { selectAdd: 'Shift', movePreview: 'Shift' } }));
    vi.stubGlobal('localStorage', s);
    try {
      const k = new Keymap();
      expect([k.pointerModifier('movePreview'), k.pointerModifier('queue')]).toEqual(['Control', 'Shift']);
      // A choice made since queues stays.
      s.setItem('geometrica.keys', JSON.stringify({ '@pointer': { selectAdd: 'Shift', movePreview: 'Alt', queue: 'Shift' } }));
      expect(new Keymap().pointerModifier('movePreview')).toBe('Alt');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('mouse rebinds saved by an earlier build are ignored', () => {
    const s = memory();
    s.setItem('geometrica.keys', JSON.stringify({ '@mouse': { orbit: 1, pan: 2 }, focus: ['KeyF', ''] }));
    vi.stubGlobal('localStorage', s);
    try {
      const k = new Keymap();
      expect([k.mouseButton('orbit'), k.mouseButton('pan'), k.mouseLabel('pan')]).toEqual([2, 1, 'middle-drag']);
      expect(k.label('focus')).toBe('F'); // the rest of the saved keys still load
      k.bind('pause', 1, 'KeyP');
      expect(JSON.parse(s.getItem('geometrica.keys')!)['@mouse']).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('the two view choices (step 11g) have actions but no default keys: every letter is taken', () => {
    const k = new Keymap();
    expect([k.label('cycleCoverage'), k.label('cyclePathAhead')]).toEqual(['unbound', 'unbound']);
  });

  it('Transfer has a key, C; a key added since the player saved leaves alone one they gave another action', () => {
    expect(new Keymap().label('transfer')).toBe('C');
    const s = memory();
    s.setItem('geometrica.keys', JSON.stringify({ stop: ['KeyC', ''] }));
    vi.stubGlobal('localStorage', s);
    try {
      const k = new Keymap();
      expect([k.action('KeyC'), k.label('transfer'), k.label('tow')]).toEqual(['stop', 'unbound', 'Y']);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('every button the interface makes has a tooltip, and no native titles double them', () => {
    const files = ['src/client/ui', 'src/client/ui/framework'].flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.ts')).map((f) => `${d}/${f}`));
    expect(files.length).toBeGreaterThan(5);
    for (const f of files.filter((x) => !x.endsWith('/tooltips.ts'))) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/h\('button'|createElement\('button'\)/); // buttons come from button(), which needs a tip
      for (const tag of src.match(/<button[^>]*>/g) ?? []) expect(tag, f).toMatch(/data-tip="/);
      expect(src, f).not.toMatch(/\.title = | title="/);
    }
  });

  it('a refused order says so once: the store tells the HUD, and no order’s own handler toasts it again', () => {
    const store = new ClientStore();
    const said: string[] = [];
    store.on((e) => {
      if (e.type === 'error') said.push(e.message);
    });
    const { requestId, result } = store.track();
    store.apply({ kind: 'commandResult', requestId, ok: false, error: 'weigh it first' });
    expect(said).toEqual(['weigh it first']);
    void result;
    const files = ['src/client', 'src/client/ui', 'src/client/input'].flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.ts')).map((f) => `${d}/${f}`));
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/toast\(r\.error/);
  });

  it('every kind of ship has a page in the logbook, with its own numbers', () => {
    const kinds: UnitKind[] = ['witness_frame', 'parallax_scout', 'flow_probe', 'anchor', 'tender', 'gravimeter', 'mothership', 'miner', 'research_station', 'listening_buoy'];
    const pages = shipPages();
    expect(pages.map((p) => p.kind).sort()).toEqual([...kinds].sort());
    for (const p of pages) {
      expect(p.purpose.length).toBeGreaterThan(20);
      expect(p.facts[0]).toContain(`Engines ${UNIT_STATS[p.kind].accel}`);
      expect(p.how.length).toBeGreaterThan(0);
    }
  });

  it('a move preview reads its climb or dive in whole degrees', () => {
    expect(climbLabel([0, 0, 0], [100, 0.3, 0])).toBe('level');
    expect(climbLabel([0, 0, 0], [100, 100, 0])).toBe('climbs 45°');
    expect(climbLabel([0, 0, 0], [0, -50, 100])).toBe('dives 27°');
    expect(climbLabel([10, 5, 10], [10, 85, 10])).toBe('climbs 90°');
    expect(climbLabel([0, 0, 0], [0.1, 0, 0.1])).toBe('');
  });


  it('zoom has keys, held like panning', () => {
    const k = new Keymap();
    expect([k.label('zoomIn'), k.label('zoomOut')]).toEqual(['Page Up', 'Page Down']);
    expect(HELD.has('zoomIn') && HELD.has('zoomOut')).toBe(true);
  });

  it('back and forward can be bound like keys; the main buttons cannot', () => {
    const k = new Keymap();
    expect(k.canBind('Mouse3')).toBe(true);
    expect(k.canBind('Mouse0')).toBe(false);
    k.bind('focus', 1, 'Mouse4');
    expect(k.action('Mouse4')).toBe('focus');
    expect(k.label('focus')).toBe('V / Mouse forward');
  });
});

describe('agents find the interface', () => {
  it('the page itself names window.geometrica and help(), in its text and its console', () => {
    const note = readFileSync('index.html', 'utf8').match(/<p id="agent-note"[^>]*>([^<]*)<\/p>/);
    expect(note).not.toBeNull();
    expect(note![0]).not.toMatch(/\shidden|display:\s*none|aria-hidden/); // read by screen readers and page readers
    expect(note![1]).toContain('window.geometrica');
    expect(note![1]).toContain('geometrica.help()');
    expect(readFileSync('src/client/agentApi.ts', 'utf8')).toMatch(/console\.info\(`Geometrica: window\.geometrica/);
  });
});

describe('the text the game builds from the source', () => {
  it('has no hole where a fact should be: the agent help and every Ships page', () => {
    expect(HELP).not.toMatch(/undefined|NaN|\[object/);
    expect(JSON.stringify(shipPages())).not.toMatch(/undefined|NaN|\[object/);
  });

  it('the agent help shows the source’s values', () => {
    const values = [
      fmtEnergy(YARD.maximum), fmtEnergy(YARD.rate), `${SURVEY.deep.views}`, `${TOW.speed} u/s`, `${RIDE.flipSpeed} u/s`,
      ...UPGRADE_IDS.flatMap((id) => [UPGRADES[id].label, ...UPGRADES[id].levels.map((l) => fmtEnergy(l.value))]),
      ...KIND_LIST.map((k) => KINDS[k].name),
    ];
    expect(values.filter((v) => !HELP.includes(v))).toEqual([]);
  });
});
