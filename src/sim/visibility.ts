import type { AnomalyView, OrderView, Signal, Snapshot, UnitView, Vec3 } from '../shared/protocol';
import { TICK_HZ } from '../shared/version';
import { castShadow } from './instruments/projection';
import { dist3, norm3, round, sub3 } from './math/vec';
import { UNIT_STATS, type Unit } from './units';
import type { World } from './world';

// The masking layer. A snapshot contains only what the player's units can sense; the
// honest record and hidden specs stay inside the World. (Same principle as
// emergence-world's witness views: hide at the view layer, never in the record.)

const r3 = (v: Vec3): Vec3 => [round(v[0], 3), round(v[1], 3), round(v[2], 3)];

function orderView(u: Unit): OrderView | null {
  const o = u.order;
  if (!o) return null;
  if (o.type === 'move') return { type: 'move', phase: 'travel', target: r3(o.target), progress: 0 };
  const need = Math.round(UNIT_STATS[u.kind].duration * TICK_HZ);
  return {
    type: o.type,
    phase: o.phase,
    anomalyId: o.anomalyId,
    progress: o.phase === 'measuring' ? round(Math.min(1, o.ticks / need), 3) : 0,
  };
}

export function buildSnapshot(world: World, speed: number): Snapshot {
  const units: UnitView[] = world.units.map((u) => ({
    id: u.id,
    kind: u.kind,
    name: u.name,
    instrument: UNIT_STATS[u.kind].instrument,
    pos: r3(u.pos),
    vel: r3(u.vel),
    forward: r3(u.forward),
    order: orderView(u),
  }));

  const anomalies: AnomalyView[] = [];
  const signals: Signal[] = [];
  for (const an of world.anomalies) {
    if (!an.detected) {
      for (const u of world.units) {
        const faint = UNIT_STATS[u.kind].faintRange;
        const surface = dist3(u.pos, an.def.pos) - an.def.radius;
        if (faint > 0 && surface <= faint) {
          signals.push({ fromUnitId: u.id, bearing: r3(norm3(sub3(an.def.pos, u.pos))), strength: round(1 - surface / faint, 3) });
        }
      }
      continue;
    }
    const view: AnomalyView = {
      id: an.def.id,
      designation: an.def.designation,
      pos: r3(an.def.pos),
      radius: an.def.radius,
      state: an.discovery ? 'classified' : an.basis ? 'projected' : 'detected',
      evidence: structuredCloneJson(an.evidence),
    };
    if (an.basis && an.projectionObservationId) {
      view.projection = { ...castShadow(an.model, an.basis), observationId: an.projectionObservationId };
    }
    if (an.discovery) view.discoveryId = an.discovery.id;
    anomalies.push(view);
  }

  return { tick: world.tick, time: world.time, speed, units, anomalies, signals };
}

function structuredCloneJson<T>(x: T): T {
  return JSON.parse(JSON.stringify(x)) as T;
}
