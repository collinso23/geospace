// World's part: sightings over time: ageing, motion, the rim, leaving, tides, arrivals and fading (moved
// whole from world.ts, step 12, Part 1). Its methods are World's own, installed on its prototype by
// world.ts: `this` is the world.

import type { EvidenceSlot, GameEvent, GameEventType, Vec3 } from '../../shared/protocol';
import type { Stores } from '../../shared/protocol';
import { MINING } from '../mining';
import { TICK_DT, TICK_HZ } from '../../shared/version';
import { clockRate, lifeByWeight, spawnGap, spawnPlan, type SectorLife } from '../lifecycle';
import { companionsOf } from '../orbits';
import { TIDES, closePass, heatedMass, clockRate as relativeClock, internalEnergy, kineticEnergy, layerFactor, lorentzFactor, potentialAt, properVelocity, rimDepth, rimLobes, rimPotential, stepFree, tidalPass, type Body, type Rim, type TidalBody } from '../physics';
import { startSurvey } from '../instruments/survey';
import { randomOrthonormalColumns } from '../math/linalg';
import { add3, cross3, dist3, dot3, len3, round, scale3, sub3, subN } from '../math/vec';
import { forkRng } from '../rng';
import { RIDING, UNIT_STATS, type Unit } from '../units';
import { KIND_NAME, senses, takes } from '../kinds';
import { pow, powInt } from '../math/strict';
import { aOrAn } from '../../shared/words';
import { sightingOf, shipOf, type AnomalyRuntime, FED_NOTE_SECONDS, SHORT_GAP_SECONDS, type Spawner, witnessing, names } from '../world/shared';
import type { World } from '../world';

export const sightings = {
  /**
   * Each sighting's clock: ships at work on it from their stations slow it (witnessing). Its
   * life drains at that rate; it warns when fading and goes when the clock runs out. Then any new
   * sighting that is due appears.
   */
  ageSightings(this: World): void {
    const watchers = new Map<string, number>();
    const anchored = new Set<string>();
    for (const u of this.units) {
      if (u.order && witnessing(u.order)) watchers.set(u.order.anomalyId, (watchers.get(u.order.anomalyId) ?? 0) + 1);
      // Riding counts as work on the partner (build order step 10c), the riding Mothership and each
      // ship docked in it, as many ships at work.
      else if (u.order?.type === 'ride' && (u.order.phase === 'riding' || u.order.phase === 'flipping' || u.order.phase === 'slowing'))
        watchers.set(u.order.anomalyId, (watchers.get(u.order.anomalyId) ?? 0) + 1 + this.units.filter((d) => d.dockedIn === u.id).length);
      if (u.order?.type === 'stabilize' && u.order.phase === 'holding' && u.order.time) anchored.add(u.order.anomalyId);
    }
    // Where everything is, for clocks (built once, and only under light speed).
    const bodies = Number.isFinite(this.laws.c) ? [...this.sightingBodies(), ...this.unitBodies()] : [];
    // The lab's own clock factors, if it has set them (the game's otherwise).
    const lab = this.labSpawn;
    const clocks = lab ? { witness: lab.witness, anchor: lab.anchor, floor: lab.floor } : undefined;
    const fadingBelow = this.fadingBelow;
    // Fed by what it holds (the refill, rules v43): companions in a true orbit, counted from where
    // everything is now, so a world picked up again counts the same. Only while some clock runs.
    const feed = this.feedRule;
    const held = feed && this.anomalies.some((a) => !a.faded && Number.isFinite(a.life)) ? companionsOf(this.centreBodies(), { G: this.laws.G, cross: this.laws.cross }) : null;
    const fedBefore = this.fedMoments.length;
    for (const an of this.anomalies) {
      if (an.faded) continue;
      const ids = held?.get(an.def.id) ?? [];
      const n = ids.length;
      an.companions = n;
      // The field guide's "Held in orbit" (the first time only): found, and fed a minute by a companion found too.
      const found = an.detected ? ids.filter((id) => this.anomaly(id)?.detected) : [];
      an.fedFound = found.length ? (an.fedFound ?? 0) + 1 : 0;
      if (an.fedFound === FED_NOTE_SECONDS * TICK_HZ && !this.fedMoments.length) this.fedMoments.push({ tick: this.tick, anomalyId: an.def.id, companionIds: found });
      an.clockHeld = anchored.has(an.def.id);
      const refilling = !!feed && n >= feed.refillAt;
      an.rate = refilling ? 0 : clockRate(watchers.get(an.def.id) ?? 0, anchored.has(an.def.id), clocks) * (feed && n > 0 ? powInt(feed.each, n) : 1);
      if (!Number.isFinite(an.life)) continue;
      // Deep in a well or moving fast, its own clock runs slower still (its own pull aside).
      const own = this.properRate(an.pos, an.vel, bodies, an.def.id, an.def.radius, an.def.layer);
      // Holding enough in orbit, its clock runs back up: the same share of its life a second, whatever it weighs.
      an.life = refilling ? Math.min(an.lifeMax, an.life + (TICK_DT * own * an.lifeMax) / feed!.refillSeconds) : Math.max(0, an.life - TICK_DT * an.rate * own);
      if (an.detected && !an.fadingWarned && an.life < fadingBelow * an.lifeMax) {
        an.fadingWarned = true;
        this.emit('anomaly_fading', `${an.designation} is fading.`, { anomalyId: an.def.id });
      } else if (an.fadingWarned && an.life >= fadingBelow * an.lifeMax) {
        // Run back up past the fading line: said without why, so an unfound companion stays unnamed.
        an.fadingWarned = false;
        this.emit('anomaly_no_longer_fading', `${an.designation} is no longer fading.`, { anomalyId: an.def.id });
      }
      if (an.life <= 0) this.fade(an);
    }
    // A moment the field guide reads (as the light moments do).
    if (this.fedMoments.length > fedBefore) this.checkLogbook();
    // A system takes one place (step 11, rules v54): what a core holds in orbit counts with it.
    const companions = held ? new Set([...held.values()].flat()) : undefined;
    this.spawnDue(this.real, this.sector.life, companions);
    this.spawnDue(this.nullSpawner, this.nullLife(), companions);
  },

  /**
   * Sightings coast through the vacuum, each pulled by every other's gravity, in world time:
   * watching slows a clock, not motion. Each weighs what its long-run motion gives it, steady from
   * tick to tick. At the edge the rim turns them back, unless one coasts out fast enough to leave.
   */
  moveSightings(this: World): void {
    const live = this.anomalies.filter((a) => !a.faded);
    for (const an of live) an.spin = Number.isFinite(this.laws.c) ? this.spinOf(an) : undefined;
    const bodies = this.sightingBodies();
    // Ships pull on sightings too: slightly, unless one is built heavy.
    stepFree(bodies, this.unitBodies(), this.laws, TICK_DT, this.rim());
    live.forEach((an, i) => {
      an.pos = bodies[i].pos;
      an.vel = bodies[i].vel;
      an.steps = bodies[i].steps;
    });
    this.tides(live);
    this.leaveGalaxy();
  },

  /** The rim as the physics sees it now (null: a map with no edge). */
  rim(this: World): Rim | null {
    if (!Number.isFinite(this.edge)) return null;
    const { escape, width, thin } = this.rimSettings;
    this.lobes ??= rimLobes(forkRng(this.seed, 'rim/lobes'));
    // Under a light speed below its escape speed nothing coasting could leave: the rim is then as
    // deep as a speed just under light (the lab can slow light that far).
    const c = this.laws.c;
    const speed = Number.isFinite(c) && c > 0 ? Math.min(escape, 0.99 * c) : escape;
    return { edge: this.edge, width, depth: rimDepth(speed, c), lobes: thin ? this.lobes : [] };
  },

  /** Bodies past the rim's shell now: they never count as leaving until they have come back inside. */
  noteStartedOutside(this: World): void {
    this.startedOutside.clear();
    const rim = this.rim();
    if (!rim) return;
    for (const a of this.anomalies) if (!a.faded && len3(a.pos) > rim.edge + rim.width) this.startedOutside.add(a.def.id);
  },

  /**
   * Who has left the galaxy: a sighting past the rim's shell, moving outward, whose motion beats
   * the pull of everything still inside. Sightings out there that hold each other are judged
   * together (their centre of weight and its motion), so a bound pair leaves as one. Gone for good;
   * what each carried off goes on the galaxy's books.
   */
  leaveGalaxy(this: World): void {
    const rim = this.rim();
    if (!rim) return;
    const live = this.anomalies.filter((a) => !a.faded);
    for (const a of live) if (this.startedOutside.has(a.def.id) && len3(a.pos) <= rim.edge) this.startedOutside.delete(a.def.id);
    // Crossing (build order step 10c), a partner being ridden goes into the gap with its Mothership.
    const ridden = this.crossing ? new Set(this.units.flatMap((u) => (u.order?.type === 'ride' && RIDING.has(u.order.phase) ? [u.order.anomalyId] : []))) : null;
    const beyond = live.filter((a) => len3(a.pos) > rim.edge + rim.width && !this.startedOutside.has(a.def.id) && !ridden?.has(a.def.id));
    if (beyond.length === 0) return;
    const out = new Set(beyond);
    const inside: Body[] = [...this.sightingBodies().filter((b) => !beyond.some((a) => a.def.id === b.id)), ...this.unitBodies()];
    // Which of them hold each other: two positive weights whose motion past each other is short of
    // what would part them.
    const group = beyond.map((_, i) => i);
    const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i])));
    const G = this.laws.G;
    for (let i = 0; i < beyond.length; i++)
      for (let j = i + 1; j < beyond.length; j++) {
        const a = beyond[i], b = beyond[j];
        const f = layerFactor(a.def.layer, b.def.layer, this.laws);
        if (!(G > 0 && a.mass > 0 && b.mass > 0 && f > 0)) continue;
        const v = sub3(a.vel, b.vel);
        if (0.5 * dot3(v, v) < (G * f * (a.mass + b.mass)) / Math.max(dist3(a.pos, b.pos), a.def.radius + b.def.radius)) group[root(i)] = root(j);
      }
    const groups = new Map<number, AnomalyRuntime[]>();
    beyond.forEach((a, i) => groups.set(root(i), [...(groups.get(root(i)) ?? []), a]));
    for (const members of groups.values()) {
      const m = members.reduce((s, a) => s + Math.abs(a.mass), 0) || members.length;
      const w = (a: AnomalyRuntime) => (m > 0 ? Math.abs(a.mass) / m : 1 / members.length);
      const pos = members.reduce<Vec3>((s, a) => add3(s, scale3(a.pos, w(a))), [0, 0, 0]);
      const vel = members.reduce<Vec3>((s, a) => add3(s, scale3(a.vel, w(a))), [0, 0, 0]);
      if (dot3(pos, vel) <= 0) continue;
      const c = this.laws.c;
      const motion = Number.isFinite(c) && c > 0 ? c * c * (lorentzFactor(len3(vel), c) - 1) : 0.5 * dot3(vel, vel);
      const well = potentialAt(pos, inside, this.laws, { layer: members[0].def.layer });
      if (motion <= well) continue;
      for (const a of members) this.leave(a, out);
    }
  },

  /**
   * A sighting's books as it goes (`sign` 1) or comes (-1; build order step 10c): its motion, its
   * height on the rim, its heat, and the pulls between it and the sightings here, so the galaxy's
   * totals close across it.
   */
  book(this: World, an: AnomalyRuntime, leaving: ReadonlySet<AnomalyRuntime>, sign: 1 | -1): void {
    // The pulls between it and the sightings it leaves behind go with it.
    const c = this.laws.c;
    const book = an.def.layer === 'null' ? this.carriedOff.null : this.carriedOff.real;
    book.momentum = add3(book.momentum, scale3(properVelocity(an.vel, c), sign * an.mass));
    book.energy += sign * (kineticEnergy(an.mass, an.vel, c) + an.mass * rimPotential(an.pos, this.rim()));
    book.energy += sign * internalEnergy({ mass: an.mass, size: an.def.size ?? an.def.radius, energy: an.meanEnergy, pace: an.pace, rest: an.restMass });
    for (const o of this.anomalies) {
      if (o === an || o.faded || leaving.has(o)) continue;
      const pull = -an.mass * potentialAt(an.pos, [{ id: o.def.id, pos: o.pos, vel: o.vel, mass: o.mass, radius: o.def.radius, ...(o.def.layer ? { layer: o.def.layer } : {}) }], this.laws, { radius: an.def.radius, layer: an.def.layer });
      if ((o.def.layer ?? 'real') === (an.def.layer ?? 'real')) book.energy += sign * pull;
      else this.carriedOff.cross += sign * pull;
    }
    // Leaving with others (a bound pair): the pulls among them go too, each pair once, by the first.
    for (const o of leaving) {
      if (o === an || o.faded) continue;
      const pull = -an.mass * potentialAt(an.pos, [{ id: o.def.id, pos: o.pos, vel: o.vel, mass: o.mass, radius: o.def.radius, ...(o.def.layer ? { layer: o.def.layer } : {}) }], this.laws, { radius: an.def.radius, layer: an.def.layer });
      if ((o.def.layer ?? 'real') === (an.def.layer ?? 'real')) book.energy += sign * pull;
      else this.carriedOff.cross += sign * pull;
    }
  },

  /** A sighting leaves the galaxy: gone for good, ships at work on it released, what it carried off booked. */
  leave(this: World, an: AnomalyRuntime, leaving: ReadonlySet<AnomalyRuntime>): void {
    this.book(an, leaving, 1);
    an.faded = true;
    an.left = true;
    this.inWall.delete(an.def.id);
    this.log.push({ tick: this.tick, type: 'left', data: { anomaly: an.def.id, pos: an.pos.map((x) => round(x, 1)), vel: an.vel.map((x) => round(x, 3)) } });
    const released = this.units.filter((u) => sightingOf(u.order) === an.def.id);
    for (const u of released) u.order = null;
    // Never found: nothing is said, so nothing hints it was there.
    if (!an.detected) return;
    this.leftSightings.push({ anomalyId: an.def.id, tick: this.tick });
    this.emit('anomaly_left', `${an.designation} has left the galaxy${released.length ? `; ${names(released)} released` : ''}.`, {
      anomalyId: an.def.id,
      unitIds: released.map((u) => u.id),
    });
    this.checkLogbook();
  },

  /**
   * What crosses out of this world (build order step 10c): ships (with any docked), and a partner
   * a Mothership rides, which the universe carries into the gap or another galaxy. The partner's
   * books go with it, as a sighting that leaves takes its own; ships here at work on what goes are
   * released.
   */
  takeOut(this: World, units: readonly Unit[], partner: AnomalyRuntime | null, to: string): void {
    if (partner) {
      this.book(partner, new Set([partner]), 1);
      this.anomalies.splice(this.anomalies.indexOf(partner), 1);
      this.inWall.delete(partner.def.id);
      this.startedOutside.delete(partner.def.id);
      this.crossedIn.delete(partner.def.id);
    }
    for (const u of units) {
      this.units.splice(this.units.indexOf(u), 1);
      this.inWall.delete(u.id);
      this.crossedIn.delete(u.id);
    }
    const gone = new Set([...units.map((u) => u.id), ...(partner ? [partner.def.id] : [])]);
    this.log.push({ tick: this.tick, type: 'crossed_out', data: { to, units: units.map((u) => u.id), ...(partner ? { anomaly: partner.def.id } : {}) } });
    const released = this.units.filter((u) => gone.has(sightingOf(u.order) ?? '') || gone.has(shipOf(u.order) ?? ''));
    for (const u of released) u.order = null;
    if (released.length) this.emit('order_cancelled', `${names(released)}: released; what ${released.length > 1 ? 'they were' : 'it was'} working with has left.`, { unitIds: released.map((u) => u.id) });
  },

  /** What crosses into this world (build order step 10c): crossing the rim inward isn't turning back from it, and the partner's books come with it. */
  bringIn(this: World, units: readonly Unit[], partner: AnomalyRuntime | null, from: string): void {
    for (const u of units) {
      this.units.push(u);
      this.crossedIn.add(u.id);
    }
    if (partner) {
      this.anomalies.push(partner);
      this.crossedIn.add(partner.def.id);
      this.book(partner, new Set(), -1);
    }
    this.log.push({ tick: this.tick, type: 'crossed_in', data: { from, units: units.map((u) => u.id), ...(partner ? { anomaly: partner.def.id } : {}) } });
  },

  /** Says something to the player from this world (the universe's crossings, build order step 10c). */
  announce(this: World, type: GameEventType, text: string, refs: GameEvent['refs']): void {
    this.emit(type, text, refs);
  },

  /** A sighting as tides see it: its weight, size, long-run motion and pace, and its layer. */
  tidalBody(this: World, an: AnomalyRuntime): TidalBody {
    return { id: an.def.id, pos: an.pos, vel: an.vel, mass: an.mass, radius: an.def.radius, size: an.def.size ?? an.def.radius, energy: an.meanEnergy, pace: an.pace, rest: an.restMass, ...(an.def.layer ? { layer: an.def.layer } : {}) };
  },

  /**
   * Close passes heat both bodies (physics.ts tidalPass), fly-bys and falls alike, paid for by their
   * motion past each other, by how much the tide changes over the pass (tideChange: nothing on a
   * round orbit). A pass is taken in the tick its closest approach falls in, judged from where
   * things are now, so a world picked up again finds the same passes. A body whose own motion
   * runs TIDES.notice.pace faster, or whose weight has moved TIDES.notice.weight, since its last noted
   * change has changed: in the honest record, and said if a ship sees it. Only a weight change marks
   * a reading: no other depends on how fast its motion runs.
   */
  tides(this: World, live: readonly AnomalyRuntime[]): void {
    if (!(this.laws.G > 0) || this.sector.tides === false) return;
    for (let i = 0; i < live.length; i++)
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i], b = live[j];
        const ta = this.tidalBody(a), tb = this.tidalBody(b);
        const near = closePass(ta, tb, this.laws, TICK_DT);
        if (!near || near.minDist > TIDES.reach) continue;
        const { minDist, change } = near;
        const others = [...this.sightingBodies().filter((x) => x.id !== a.def.id && x.id !== b.def.id), ...this.unitBodies()];
        const pass = tidalPass(ta, tb, others, this.laws, minDist, change);
        if (!pass) continue;
        this.log.push({ tick: this.tick, type: 'tide', data: { a: a.def.id, b: b.def.id, minDist: round(minDist, 3), heat: [pass.a.heat, pass.b.heat], weight: [pass.a.mass / a.mass, pass.b.mass / b.mass] } });
        for (const [an, out, other] of [[a, pass.a, b], [b, pass.b, a]] as const) {
          an.pace = out.pace;
          // From its next step on: a world picked up again replays it (createModel).
          const step = Math.round((an.def.phase ?? 0) * 10) + this.tick - an.born + 1;
          an.def = { ...an.def, paces: [...(an.def.paces ?? []), { step, pace: an.pace }] };
          an.mass = heatedMass(an.restMass, an.def.size ?? an.def.radius, an.meanEnergy, an.pace, this.laws.c);
          an.vel = out.vel;
          const weighs = Math.abs(an.mass / an.notedMass - 1) >= TIDES.notice.weight;
          const by = an.pace / an.notedPace;
          if (!weighs && Math.abs(by - 1) < TIDES.notice.pace) continue;
          an.notedPace = an.pace;
          if (weighs) an.notedMass = an.mass;
          this.noteChange(an, weighs ? ['mass'] : [], `its motion sped up ×${by.toFixed(2)} in a close pass${other.detected ? ` with ${other.designation}` : ''}${weighs ? ', and it weighs more' : ''}`);
        }
      }
  },

  /**
   * Who is in the rim. A found sighting that turns back from it is said once it is back inside
   * (pillar 2: nothing turns round unexplained), in words for what is seen: the map doesn't show
   * the rim, so nothing names it (build order step 10a). A sighting nobody has found says nothing,
   * so nothing hints it is there; a ship that can't go further says so itself (`cant_hold`). The
   * honest record notes every body entering it.
   */
  noteEdge(this: World): void {
    if (!Number.isFinite(this.edge)) return;
    const turned = (id: string, pos: Vec3): boolean => {
      // In from the gap (build order step 10c): through the rim, not turned back by it.
      if (this.crossedIn.has(id)) {
        if (len3(pos) <= this.edge) this.crossedIn.delete(id);
        return false;
      }
      if (len3(pos) > this.edge) {
        if (!this.inWall.has(id)) {
          this.inWall.add(id);
          this.log.push({ tick: this.tick, type: 'edge', data: { body: id } });
        }
        return false;
      }
      return this.inWall.delete(id);
    };
    for (const an of this.anomalies) {
      if (an.faded || !turned(an.def.id, an.pos) || !an.detected) continue;
      this.edgeBounces.push({ anomalyId: an.def.id, tick: this.tick });
      this.emit('edge_bounce', `${an.designation} turned back sharply, as if pulled from outside.`, { anomalyId: an.def.id });
      this.checkLogbook();
    }
    for (const u of this.units) turned(u.id, u.pos);
  },

  /**
   * For the field guide, once each: the first time one of the player's ships, or a sighting they
   * found, moves at a third of light speed or more, the first time a ship at work beside a sighting
   * has a clock 1% slow (deep in a heavy pull, or moving fast), so its work takes longer, and the
   * first time one has a clock 1% fast (something pushes there), so its work ends sooner.
   * (A ship in flight is slowed too, but nothing it does waits on its clock.)
   */
  noteLight(this: World): void {
    const c = this.laws.c;
    if (!Number.isFinite(c)) return;
    const has = (k: 'fast' | 'slow' | 'pushed') => this.lightMoments.some((m) => m.kind === k);
    let noted = false;
    if (!has('fast')) {
      const u = this.units.find((x) => !x.dockedIn && len3(x.vel) >= c / 3);
      const an = u ? undefined : this.anomalies.find((a) => !a.faded && a.detected && len3(a.vel) >= c / 3);
      if (u) this.lightMoments.push({ tick: this.tick, kind: 'fast', who: u.name, share: len3(u.vel) / c, lightSpeed: c });
      else if (an) this.lightMoments.push({ tick: this.tick, kind: 'fast', who: an.designation, anomalyId: an.def.id, share: len3(an.vel) / c, lightSpeed: c });
      noted ||= !!(u || an);
    }
    if (!has('slow')) {
      const u = this.units.find((x) => (x.clock ?? 1) <= 0.99 && x.order && x.order.type !== 'move' && x.order.type !== 'follow' && x.order.type !== 'ride' && x.order.phase !== 'travel');
      const o = u?.order;
      if (u && o && o.type !== 'move' && o.type !== 'follow') {
        const near = this.anomaly(sightingOf(o) ?? '');
        this.lightMoments.push({ tick: this.tick, kind: 'slow', who: u.name, ...(near?.detected ? { anomalyId: near.def.id } : {}), share: 1 - u.clock!, lightSpeed: c });
        noted = true;
      }
    }
    // A clock 1% fast at work: only a push does that, a hill rather than a well (build order step 9b).
    if (!has('pushed')) {
      const u = this.units.find((x) => (x.clock ?? 1) >= 1.01 && x.order && x.order.type !== 'move' && x.order.type !== 'follow' && x.order.type !== 'ride' && x.order.phase !== 'travel');
      const o = u?.order;
      if (u && o && o.type !== 'move' && o.type !== 'follow') {
        const near = this.anomaly(sightingOf(o) ?? '');
        this.lightMoments.push({ tick: this.tick, kind: 'pushed', who: u.name, ...(near?.detected ? { anomalyId: near.def.id } : {}), share: u.clock! - 1, lightSpeed: c });
        noted = true;
      }
    }
    if (noted) this.checkLogbook();
  },

  /** Is one of the player's ships near enough to see a sighting change: within its detection range of the surface, or at work on it? */
  seenBy(this: World, an: AnomalyRuntime): boolean {
    return this.units.some(
      (u) =>
        senses(u) &&
        // A kind with no detection range (the listening buoy) sees no change (build order step 11c, Part 4).
        (sightingOf(u.order) === an.def.id || (UNIT_STATS[u.kind].detectRange > 0 && dist3(u.pos, an.pos) - an.def.radius <= UNIT_STATS[u.kind].detectRange)),
    );
  },

  /**
   * A sighting changed during its life (tides; later, growth): `touches` are the readings it makes
   * stale, `why` says what happened in plain words. The honest record keeps every change. The player
   * learns of one only through their own ships: if one sees it, each touched reading is marked
   * "before the change" (kept, not used by the rules, replaced by any fresh one), a confirmed
   * discovery is dated (never cleared), and work in progress whose reading it would mix starts
   * again. Unseen, nothing is said and nothing marked: readings keep their age.
   */
  noteChange(this: World, an: AnomalyRuntime, touches: readonly EvidenceSlot[], why: string): void {
    this.log.push({ tick: this.tick, type: 'changed', data: { anomaly: an.def.id, touches: [...touches], why } });
    if (an.faded || !an.detected || !this.seenBy(an)) return;
    this.seenChanges.push({ anomalyId: an.def.id, tick: this.tick, why });
    const marked: EvidenceSlot[] = [];
    for (const k of touches) {
      const s = an.evidence[k];
      if (!s) continue;
      an.evidence = { ...an.evidence, [k]: { ...s, changedSince: this.tick } };
      marked.push(k);
    }
    if (an.discovery?.tier === 'confirmed') {
      const discovery = { ...an.discovery, changedSince: this.tick };
      an.discovery = discovery;
      const i = this.discoveries.findIndex((d) => d.id === discovery.id);
      if (i >= 0) this.discoveries[i] = discovery;
      this.player.outbox.push({ kind: 'discovery', discovery });
    }
    const restarted = this.restartWork(an, touches);
    const words: Record<EvidenceSlot, string> = { dimension: 'its scan', structure: 'its shadow', dynamics: 'its probe', mass: 'its weighing' };
    const what = marked.map((k) => words[k]);
    const list = what.length > 1 ? `${what.slice(0, -1).join(', ')} and ${what.at(-1)}` : what[0];
    this.emit(
      'anomaly_changed',
      `${an.designation} changed: ${why}.${list ? ` ${list[0].toUpperCase() + list.slice(1)} from before ${marked.length > 1 ? 'are' : 'is'} marked.` : ''}${restarted.length ? ` ${names(restarted)} start${restarted.length > 1 ? '' : 's'} again.` : ''}`,
      { anomalyId: an.def.id, unitIds: restarted.map((u) => u.id) },
    );
    this.evaluate(an);
    this.checkLogbook();
  },

  /** Work in progress at a changed sighting, whose reading would mix before and after, starts again. */
  restartWork(this: World, an: AnomalyRuntime, touches: readonly EvidenceSlot[]): Unit[] {
    const out: Unit[] = [];
    for (const u of this.units) {
      const o = u.order;
      if (!o || o.type === 'move' || o.type === 'follow' || o.type === 'sense' || o.type === 'soundRim' || o.type === 'dock' || o.type === 'ride' || o.type === 'transfer' || o.anomalyId !== an.def.id) continue;
      if (o.type === 'weigh' && touches.includes('mass') && o.phase !== 'travel') {
        o.phase = 'travel';
        o.ticks = 0;
        delete o.w;
        out.push(u);
      } else if (o.type === 'scan' && touches.includes('dimension') && o.phase === 'measuring') {
        o.ticks = 0;
        o.pushedTicks = 0;
        out.push(u);
      } else if (o.type === 'probe' && touches.includes('dynamics') && o.phase === 'measuring') {
        o.ticks = 0;
        o.pushedTicks = 0;
        o.series = [];
        o.energies = [];
        o.partsBefore = an.model.parts();
        out.push(u);
      } else if (o.type === 'pair' && touches.includes('structure') && o.phase !== 'travel') {
        // The pair starts its survey afresh from the view it holds, both scouts together.
        const partner = this.unit(o.partnerId);
        const po = partner?.order?.type === 'pair' && partner.order.partnerId === u.id ? partner.order : null;
        const fresh = startSurvey(o.survey.depth, o.view);
        for (const x of [o, po]) if (x) Object.assign(x, { survey: fresh, phase: 'travel', ticks: 0, pushedTicks: 0 });
        out.push(u);
        if (partner && po) out.push(partner);
      }
    }
    return out;
  },

  /**
   * What miners have drawn comes out of each sighting's motion (build order step 11b): in steps of
   * MINING.step of its motion's energy while a miner is drawing, or at once when none is. Its pace
   * falls by √(1 − ΔE/E) and its weight by ΔE/c² (the reverse of tidal heat), its clock shortens by
   * the life-by-weight rule, the books record what left, and a change past TIDES.notice is noted, so
   * readings taken after are marked. The pace is recorded, so a world picked up again replays it.
   */
  drainSightings(this: World): void {
    for (const an of this.anomalies) {
      const pending = an.drainPending ?? 0;
      if (!(pending > 0)) continue;
      if (an.faded) {
        an.drainPending = 0;
        continue;
      }
      const E = internalEnergy({ mass: an.mass, size: an.def.size ?? an.def.radius, energy: an.meanEnergy, pace: an.pace, rest: an.restMass });
      const miner = this.units.find((u) => u.order?.type === 'mine' && u.order.anomalyId === an.def.id && u.order.phase === 'working');
      if (miner && pending < MINING.step * E) continue;
      an.drainPending = 0;
      if (!(E > 0)) continue;
      const dE = Math.min(pending, E);
      this.book(an, new Set(), 1);
      const before = an.mass;
      an.pace *= Math.sqrt(Math.max(0, 1 - dE / E));
      const step = Math.round((an.def.phase ?? 0) * 10) + this.tick - an.born + 1;
      an.def = { ...an.def, paces: [...(an.def.paces ?? []), { step, pace: an.pace }] };
      an.mass = heatedMass(an.restMass, an.def.size ?? an.def.radius, an.meanEnergy, an.pace, this.laws.c);
      this.book(an, new Set(), -1);
      // Lighter, it lasts less long (the life-by-weight rule).
      const lw = this.sector.life?.lifeWeight ?? 0;
      if (lw && before > 0 && an.mass > 0 && Number.isFinite(an.life)) {
        const f = pow(an.mass / before, lw);
        an.life *= f;
        an.lifeMax *= f;
      }
      this.log.push({ tick: this.tick, type: 'drained', data: { anomaly: an.def.id, energy: round(dE, 3), pace: round(an.pace, 6) } });
      const weighs = Math.abs(an.mass / an.notedMass - 1) >= TIDES.notice.weight;
      const by = an.pace / an.notedPace;
      if (!weighs && Math.abs(by - 1) < TIDES.notice.pace) continue;
      an.notedPace = an.pace;
      if (weighs) an.notedMass = an.mass;
      const who = miner ?? this.units.find((u) => takes(u, 'mine'));
      this.noteChange(an, weighs ? ['mass'] : [], `its motion slowed ×${by.toFixed(2)} as ${who?.name ?? aOrAn(KIND_NAME.miner)} drew on it${weighs ? ', and it weighs less' : ''}`);
    }
  },

  /** A ship's charge refilled from a store: full in its kind's `charge.seconds`, as far as the store holds out (build order step 11a). */
  refillFrom(this: World, u: Unit, s: Stores, dt: number): void {
    const c = this.chargeOf(u);
    const now = u.charge ?? 0;
    if (!c || now >= 1) return;
    const take = Math.min((1 - now) * c.full, (c.full * dt) / c.seconds, s[c.form]);
    if (!(take > 0)) return;
    s[c.form] -= take;
    u.charge = Math.min(1, now + take / c.full);
  },

  /**
   * Spin preview: a rigid shape's angular momentum in our space, from its parts' motion seen
   * through its fixed hidden orientation (its shadow's spin), times what it weighs.
   */
  spinOf(this: World, an: AnomalyRuntime): Vec3 | undefined {
    const m = an.model;
    if (!m.partVelocities) return undefined;
    an.orientation ??= randomOrthonormalColumns(m.n, 3, forkRng(this.seed, 'orient/' + an.def.id));
    const q = an.orientation;
    const to3 = (p: number[]): Vec3 => [0, 1, 2].map((k) => p.reduce((s, x, j) => s + x * q[j][k], 0)) as Vec3;
    const size = (an.def.size ?? an.def.radius) / m.scale;
    const parts = m.parts(), vels = m.partVelocities();
    let j: Vec3 = [0, 0, 0];
    parts.forEach((p, i) => (j = add3(j, cross3(to3(subN(p, m.center)), to3(vels[i])))));
    return scale3(j, (an.mass * size * size * an.pace) / parts.length);
  },

  /** Its clock ran out: gone from space. Work on it stops; the logbook keeps what was learned. */
  fade(this: World, an: AnomalyRuntime): void {
    an.faded = true;
    this.log.push({ tick: this.tick, type: 'faded', data: { anomaly: an.def.id } });
    const released = this.units.filter((u) => sightingOf(u.order) === an.def.id);
    for (const u of released) u.order = null;
    // Never found: it leaves no trace and nothing is said, so nothing hints it was there.
    if (!an.detected) return;
    this.fadedSightings.push({ anomalyId: an.def.id, tick: this.tick });
    this.emit('anomaly_faded', `${an.designation} has faded${released.length ? `; ${names(released)} released` : ''}.`, {
      anomalyId: an.def.id,
      unitIds: released.map((u) => u.id),
    });
    this.checkLogbook();
  },

  /**
   * A spawner's next sighting when one is due: on the schedule, sooner if too few places are taken,
   * never too many. Each spawner counts only its own layer's sightings, and counts places: a
   * sighting no one holds in orbit, with whatever it holds (step 11, rules v54), so a system takes
   * one place. `companions`: the ids held in a true orbit now (the refill's; absent, none are).
   */
  spawnDue(this: World, sp: Spawner, life: SectorLife | null | undefined, companions?: ReadonlySet<string>): void {
    if (!life) return;
    // A lab world counts only the spawner's own: it adds the game's traffic to a hand-built scene.
    const alive = this.anomalies.filter((a) => !a.faded && (!this.sector.lab || a.spawned) && a.def.layer === sp.layer && !companions?.has(a.def.id)).length;
    if (alive >= life.maxAlive) return;
    const short = alive < life.minAlive && this.tick - sp.lastTick >= SHORT_GAP_SECONDS * TICK_HZ;
    if (this.tick < sp.nextTick && !short) return;
    if (this.spawn(sp, life, 1, true)) sp.nextTick = this.tick + this.gapTicks(sp, life);
  },

  gapTicks(this: World, sp: Spawner, life: SectorLife): number {
    return Math.round(spawnGap(this.spawnSeed(sp, life), sp.spawned, life) * TICK_HZ);
  },

  /**
   * Whether a spawner's next arrival weighs below zero (build order step 10a, Part 4): a share of
   * them, drawn from a stream of its own (the k-th spawn's), so no other draw shifts and nothing
   * about it gives its sign away; never more than the most alive (a lab world counts only its
   * spawner's own). Off, or no setting: never.
   */
  arrivesNegative(this: World, sp: Spawner, life: SectorLife): boolean {
    const n = life.negative;
    if (!n?.on || !(n.share > 0)) return false;
    if (forkRng(this.spawnSeed(sp, life), `sign/${sp.spawned}`).next() >= n.share) return false;
    const alive = this.anomalies.filter((a) => !a.faded && a.def.negative && a.def.layer === sp.layer && (!this.sector.lab || a.spawned)).length;
    return alive < n.most;
  },

  /**
   * A spawner's next sighting appears somewhere clear of ships and of its own layer's sightings;
   * `share` of its life left (staggered at the start). `afterMotion`: this tick's motion step has
   * already run, so it starts moving on the next.
   */
  spawn(this: World, sp: Spawner, life: SectorLife, share = 1, afterMotion = false): boolean {
    sp.source ??= this.makeSource(sp, life);
    let next = sp.waiting ?? sp.source.next();
    // Its galaxy's own name for it (build order step 10c), so no two galaxies share an id.
    const prefix = this.sector.idPrefix ?? '';
    if (!next.id.startsWith(prefix)) next = { ...next, id: prefix + next.id };
    // A source rebuilt for new lab settings can draw an id already in use: it gets a fresh one.
    if (this.anomalies.some((a) => a.def.id === next.id)) next = { ...next, id: `${next.id}-${sp.spawned}` };
    const alive = this.anomalies.filter((a) => !a.faded && a.def.layer === sp.layer).map((a) => a.pos);
    const plan = spawnPlan(this.spawnSeed(sp, life), sp.spawned, life, this.sector.radius, next.radius, this.units.map((u) => u.pos), alive);
    // Nowhere clear right now: the same sighting tries again later.
    if (!plan) {
      sp.waiting = next;
      return false;
    }
    sp.waiting = null;
    // Rarely, it weighs below zero (build order step 10a, Part 4): Realspace's arrivals only.
    const sign = !sp.layer && this.arrivesNegative(sp, life) ? { negative: true as const } : {};
    const an = this.runtime({ ...next, pos: plan.pos, ...(sp.layer ? { layer: sp.layer } : {}), ...sign }, plan.lifetime, plan.vel);
    // Heavier lasts longer (build order step 10a, Part 3): its weight stretches the lifetime drawn.
    an.lifeMax = lifeByWeight(plan.lifetime, an.mass, life.lifeWeight);
    an.life = round(an.lifeMax * share, 1);
    an.born = this.tick + (afterMotion ? 1 : 0);
    an.spawned = true;
    this.anomalies.push(an);
    sp.spawned++;
    sp.drawn++;
    sp.lastTick = this.tick;
    this.log.push({ tick: this.tick, type: 'spawned', data: { anomaly: an.def.id } });
    return true;
  },

  /** Live sightings as bodies, each in its layer (copies: moving one doesn't move the sighting). Ships are always in Realspace. */
  sightingBodies(this: World): Body[] {
    return this.anomalies
      .filter((a) => !a.faded)
      .map((an) => ({ id: an.def.id, pos: an.pos, vel: an.vel, mass: an.mass, radius: an.def.radius, ...(an.spin ? { spin: an.spin } : {}), ...(an.def.layer ? { layer: an.def.layer } : {}) }));
  },

  unitBodies(this: World): Body[] {
    return this.units.filter((u) => !u.dockedIn).map((u) => ({ id: u.id, pos: u.pos, vel: u.vel, mass: this.massOf(u), radius: UNIT_STATS[u.kind].radius }));
  },

  /**
   * How fast a clock here, moving so, runs against one far away and at rest, among `bodies` (the
   * tick's sightings and ships): 1 with no light speed. `layer`: the clock's own (absent:
   * Realspace); beside a body in the other layer it runs slightly fast.
   */
  properRate(this: World, pos: Vec3, vel: Vec3, bodies: readonly Body[], excludeId?: string, radius = 0, layer?: Body['layer']): number {
    if (!Number.isFinite(this.laws.c)) return 1;
    return relativeClock(pos, vel, bodies, this.laws, { exclude: excludeId, radius, layer }, this.rim());
  },
};

export type SightingsPart = typeof sightings;
