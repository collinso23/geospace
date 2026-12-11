// One ride, run headless and measured (step 11's playtest, Part 3): a partner weighing `weight` below
// zero (and weighed so), a Mothership carrying `ballast`, a ride of `distance` along +x. Used by the ride
// sweep (npm run sweep -- ride) and its test. Dev only: it sets the partner's hidden weight, as the lab can.

import { scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';

const LAWS = { G: 1, massScale: 0.15, c: 100 };
const TESSERACT = { generator: 'mirrorShape', params: { mirrors: 4, m1: 4, m2: 3, m3: 3, off: 1, omega1: 0.27, omega2: 0.19 }, radius: 24 };

export interface RideCase {
  weight: number;
  ballast: number;
  distance: number;
  /** The order's answer: refused, or accepted with or without a warning. */
  refused?: string;
  warned: boolean;
  /** Where the partner came to rest against the point, along the way (above zero: past it), and how fast it still drifts. */
  rest: number;
  drift: number;
  parted: boolean;
  /** The share of a full charge spent, the order's estimate of it, and how long the ride took (game seconds). */
  spent: number;
  said: number;
  seconds: number;
  /** The fastest the pair went. */
  top: number;
}

/** Within the margin: within 1% of the way or 50 units, whichever is more. */
export const nearEnough = (c: RideCase): boolean => Math.abs(c.rest) <= Math.max(50, 0.01 * c.distance);

export function rideCase(weight: number, ballast: number, distance: number): RideCase {
  const w = new World(scenarioSector({ name: 'ride', laws: LAWS, edge: 1e6, anomalies: [{ id: 'an', ...TESSERACT, pos: [0, 0, 0], negative: true }], units: [{ id: 'ms-1', kind: 'mothership', pos: [-150, 0, 40], ballast }] }));
  w.step();
  const an = w.anomaly('an')!, m = w.unit('ms-1')!;
  an.mass = -weight;
  an.life = an.lifeMax = Infinity;
  an.evidence = { ...an.evidence, mass: { value: -weight, sigma: 5, orbits: 0, observationId: 'sweep', confidence: 1, grade: 'good', reasons: [] } };
  m.charge = 1;
  const r = w.submit({ type: 'ride', unitId: 'ms-1', anomalyId: 'an', target: [distance, 0, 0] });
  const out: RideCase = { weight, ballast, distance, warned: false, rest: NaN, drift: NaN, parted: false, spent: 0, said: NaN, seconds: 0, top: 0 };
  if (!r.ok) return { ...out, refused: r.error };
  out.warned = !!r.note;
  out.said = w.rideEstimate(m, an, [distance, 0, 0], -weight).charge * 100;
  let tick = 0, before = 1;
  for (; tick < 30000; tick++) {
    before = m.charge ?? 0;
    w.step();
    out.top = Math.max(out.top, Math.hypot(...an.vel));
    const o = m.order;
    if (o?.type === 'ride' && (o.phase === 'riding' || o.phase === 'flipping' || o.phase === 'slowing')) out.spent += (before - (m.charge ?? 0)) * 100;
    if (!o) break;
  }
  out.parted = w.events.some((e) => e.type === 'cant_hold' || /ran out of charge/.test(e.text));
  out.rest = Math.round(an.pos[0] - distance);
  out.drift = Math.round(Math.hypot(...an.vel) * 100) / 100;
  out.seconds = Math.round(tick / 10);
  out.spent = Math.round(out.spent * 10) / 10;
  out.said = Math.round(out.said * 10) / 10;
  out.top = Math.round(out.top * 10) / 10;
  return out;
}
