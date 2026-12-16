import { goneFromSpace, type AnomalyView, type UnitView } from '../shared/protocol';
import { pathAhead, type PathAhead } from '../sim/pathAhead';
import type { Controls } from './input/controls';
import type { ClientStore } from './store';
import type { ViewChoice } from './ui/framework/settings';

/**
 * The path ahead of a sighting or ship (build order step 10c, Part 5), from what this client was told
 * alone: the ships and sightings in its galaxy and the gap beyond (one frame), that galaxy's rim
 * soundings, and the laws its layout states. The same for the HUD and the agent API (pillar 3).
 */
export function pathAheadFor(store: ClientStore, id: string): PathAhead | string {
  const s = store.latest;
  if (!s) return 'nothing seen yet';
  const tag = s.units.find((u) => u.id === id)?.galaxy ?? s.anomalies.find((a) => a.id === id)?.galaxy;
  if (!s.units.some((u) => u.id === id) && !s.anomalies.some((a) => a.id === id)) return 'not one of your ships or sightings';
  const frame = store.frameOf(tag);
  const here = store.galaxies.find((g) => g.id === frame);
  const layout = here?.layout ?? store.layout;
  return pathAhead(id, {
    units: s.units.filter((u) => store.frameOf(u.galaxy) === frame),
    anomalies: s.anomalies.filter((a) => store.frameOf(a.galaxy) === frame),
    rimSoundings: [...store.rimSoundings.values()].filter((r) => store.frameOf(r.galaxy) === frame),
    G: layout?.gravity ?? 1,
    c: layout?.lightSpeed ?? Infinity,
    radius: layout?.radius ?? 1400,
    here,
    galaxies: store.galaxies,
  });
}

const RIDING = new Set(['riding', 'flipping', 'slowing']);
/** What drifts, or rides: a structure in place (its engines off for good), or a Mothership riding a sighting. */
const drifts = (u: UnitView) => !u.dockedIn && (!!u.placed || (u.order?.type === 'ride' && RIDING.has(u.order.phase)));

/**
 * Whose path ahead is drawn (build order step 11g; the brainstorm's *Step 11d session*, point 17): none;
 * the selected sighting, each selected structure in place and a selected riding Mothership; or every
 * sighting in view still in space, every structure in place and every riding pair. A riding
 * Mothership's path is its partner's, so callers merge results by the path's own id.
 */
export function pathTargets(
  view: { units: readonly UnitView[]; anomalies: readonly AnomalyView[] },
  inView: (galaxy?: string) => boolean,
  selection: ReadonlySet<string>,
  selectedAnomaly: string | null,
  mode: ViewChoice,
): string[] {
  if (mode === 'off') return [];
  const sightings = view.anomalies.filter((a) => inView(a.galaxy) && !goneFromSpace(a) && (mode === 'all' || a.id === selectedAnomaly));
  const ships = view.units.filter((u) => inView(u.galaxy) && drifts(u) && (mode === 'all' || selection.has(u.id)));
  return [...sightings.map((a) => a.id), ...ships.map((u) => u.id)];
}

/**
 * The paths drawn now (build order step 11g: many at once). Each is worked out again as the world moves
 * on (every half second of game time, each at most four times a second), one a frame in turn, so drawing
 * everything never comes at once; a new one is worked out on the frame it is first wanted.
 */
export class PathAheadTracker {
  private readonly paths = new Map<string, { key: string; at: number; path: PathAhead | null }>();
  private selectedAnomaly: string | null = null;

  update(store: ClientStore, controls: Controls, mode: ViewChoice): void {
    const s = store.latest;
    this.selectedAnomaly = controls.selectedAnomaly;
    const targets = s ? pathTargets(s, (g) => store.inView(g), controls.selection, controls.selectedAnomaly, mode) : [];
    for (const id of [...this.paths.keys()]) if (!targets.includes(id)) this.paths.delete(id);
    const stamp = `${Math.floor((s?.tick ?? 0) / 5)}|${store.rimSoundings.size}|${store.galaxyInView}`;
    // New ones at once; of the rest, at most one worked out again a frame.
    const now = performance.now();
    let budget = 1;
    for (const id of targets) {
      const had = this.paths.get(id);
      if (had && (had.key === stamp || now - had.at < 250 || budget <= 0)) continue;
      if (had) budget--;
      const r = pathAheadFor(store, id);
      this.paths.set(id, { key: stamp, at: now, path: typeof r === 'string' ? null : r });
    }
  }

  /** Every path drawn, one for each body (a riding pair's once). */
  drawn(): PathAhead[] {
    const out = new Map<string, PathAhead>();
    for (const { path } of this.paths.values()) if (path && !out.has(path.id)) out.set(path.id, path);
    return [...out.values()];
  }

  /** The path drawn for this sighting or ship, if one is. */
  of(id: string): PathAhead | null {
    return this.paths.get(id)?.path ?? null;
  }

  /** The selected sighting's path, while it is drawn (the selection panel names what it leaves out). */
  get current(): PathAhead | null {
    return this.selectedAnomaly ? this.of(this.selectedAnomaly) : null;
  }
}
