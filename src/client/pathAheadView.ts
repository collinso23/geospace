import { pathAhead, type PathAhead } from '../sim/pathAhead';
import type { Controls } from './input/controls';
import type { ClientStore } from './store';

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

/**
 * The path drawn now: the selected sighting's (in view), or a selected Mothership's while it rides.
 * Worked out again as the world moves on (every half second of game time, at most four times a
 * second), or when the choice changes.
 */
export class PathAheadTracker {
  current: PathAhead | null = null;
  private key = '';
  private last = 0;

  update(store: ClientStore, controls: Controls, on: boolean): void {
    const id = on ? this.target(store, controls) : null;
    if (!id) {
      this.current = null;
      this.key = '';
      return;
    }
    const key = `${id}|${Math.floor((store.latest?.tick ?? 0) / 5)}|${store.rimSoundings.size}|${store.galaxyInView}`;
    if (key === this.key) return;
    const now = performance.now();
    if (this.key.startsWith(`${id}|`) && now - this.last < 250) return;
    this.key = key;
    this.last = now;
    const r = pathAheadFor(store, id);
    this.current = typeof r === 'string' ? null : r;
  }

  private target(store: ClientStore, controls: Controls): string | null {
    const s = store.latest;
    const a = controls.selectedAnomaly;
    if (a && s?.anomalies.some((x) => x.id === a && store.inView(x.galaxy))) return a;
    if (controls.selection.size !== 1) return null;
    const u = s?.units.find((x) => controls.selection.has(x.id));
    return u?.kind === 'mothership' && u.order?.type === 'ride' ? u.id : null;
  }
}
