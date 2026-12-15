import type { ChainLink, Command, SaveFile, ServerMessage, Vec3 } from '../shared/protocol';
import { RULES_VERSION } from '../shared/version';
import { add3, dot3, len3, norm3, scale3, sub3 } from './math/vec';
import { acos, cos, sin } from './math/strict';
import { PlayerRecord } from './record';
import { rimDepth } from './physics';
import { forkRng, hashString } from './rng';
import { RIDE, RIDING, type Order, type Unit } from './units';
import { KIND_NAME, takes } from './kinds';
import { World, type AnomalyRuntime, type RidePlan, type SectorDef } from './world';
import { UNIVERSE } from './crossingRules';

export { UNIVERSE } from './crossingRules';

/** The fingerprint chain (decision 36; build order step 10c, Part 6): a link every `every` ticks (five minutes of play). */
export const CHAIN = { every: 3000 } as const;

const hex = (h: number) => h.toString(16).padStart(8, '0');

/** A galaxy: its world, where its centre sits in the universe, and the gap beyond its rim (crossing on). */
export interface Galaxy {
  world: World;
  at: Vec3;
  gap?: World;
}

/** What crosses together: a ship and any docked in it, a Mothership's partner while it rides one, or a sighting alone in the gap. */
interface Party {
  units: Unit[];
  partner: AnomalyRuntime | null;
}

/** The move from the gap beyond one galaxy into another: how far everything shifts (directions and velocities are kept). */
type Shift = Vec3;

/** The gap beyond a galaxy's rim (build order step 10c): in its frame, with its laws, no rim and nothing in it. */
function gapSector(s: SectorDef): SectorDef {
  return { id: `${s.id}:gap`, name: `the gap beyond ${s.name}`, seed: `${s.seed}:gap`, radius: s.radius, edge: Infinity, units: [], anomalies: [], landmarks: [], frameOf: s.id, ...(s.laws ? { laws: s.laws } : {}), ...(s.tides === false ? { tides: false as const } : {}), ...(s.startTick !== undefined ? { startTick: s.startTick } : {}) };
}

/** Names in a line: "A", "A and B", "A, B and C". */
const listed = (xs: string[]): string => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/**
 * The universe (build order step 10c): its galaxies, each its own `World` (gravity stays inside a
 * galaxy, decision 7), on one clock, and the player's own record, which spans them. A galaxy with
 * none of the player's units sleeps (when `sleep` is on) and catches up when one arrives: it runs
 * the ticks it missed, exactly as it would have run them live, so nothing depends on when it woke.
 * Orders go to the galaxy that holds the unit they name, at once, wherever it is (a world rule:
 * the player has no place in the sim).
 *
 * With more than one galaxy, ships cross (Part 3). A ship past a galaxy's rim moving out goes into
 * the gap beyond it, a world of its own in that galaxy's frame where nothing pulls but the
 * travellers (decision 17: the gap is a journey, not simulated space); a Mothership goes with
 * whatever is docked in it and the partner it rides, once both are past. From the gap a traveller
 * comes back in through the rim it left by, or, once as far out as another galaxy and within the
 * cone of the line to it, reaches that galaxy's rim on its near side, as far off its middle as it
 * was off the line, the same side of it, and goes in, moving as it was (as a straight flight would:
 * leaving from the middle straight along the line reaches the other's middle, and the cone's 30°
 * spans the other galaxy's whole width).
 */
export class Universe {
  tick: number;
  /** The fingerprint chain so far, a link every CHAIN.every ticks (build order step 10c, Part 6). */
  chain: ChainLink[] = [];

  private constructor(
    readonly galaxies: Galaxy[],
    readonly player: PlayerRecord,
    readonly seed: string,
    /**
     * Whether a galaxy with none of the player's units sleeps (point 12: built to change), and whether
     * the player chose the seed (step 11: a custom seed, shown and stated as such; absent, not).
     */
    readonly settings: { sleep: boolean; customSeed?: true },
  ) {
    this.tick = galaxies[0].world.tick;
    this.wire();
  }

  /**
   * The universe's wiring, made when it is made and again when a snapshot is read (build order step
   * 10c, Part 6: functions aren't saved): the player's record finds a sighting in any galaxy, and
   * each galaxy and gap knows what the rims on a ride's way give and take: bound for another galaxy,
   * out through this one's and in through that one's; within one, out through its rim or back in from
   * the gap, as far as the player's soundings say where the rim is on the way, and how deep.
   */
  wire(): void {
    // The fleet, against its limit (build order step 11c, Part 2): every ship in every galaxy and gap.
    this.player.fleet = () => this.worlds().flatMap((w) => w.units);
    this.player.find = (id) => {
      for (const w of this.worlds()) {
        const an = w.anomaly(id);
        if (an) return an;
      }
      return undefined;
    };
    if (this.galaxies.length > 1)
      for (const g of this.galaxies) {
        const id = g.world.sector.id;
        const within = (from: Vec3, target: Vec3) => {
          const way = this.soundedOnWay(id, from, target);
          return (way.in?.depth ?? 0) - (way.out?.depth ?? 0);
        };
        g.world.crossing = true;
        g.world.rimAhead = (goal, from, target) => (goal !== id ? this.depthOf(goal) - this.depthOf(id) : within(from, target));
        g.gap!.rimAhead = (goal, from, target) => (goal !== id ? this.depthOf(goal) : within(from, target));
        // In the gap (its frame is its galaxy's), the far galaxy's rim begins this far from the centre.
        g.gap!.rimIn = (goal) => {
          const H = this.galaxy(goal);
          return H && H !== g ? len3(sub3(H.at, g.at)) - this.shell(H.world) : null;
        };
      }
  }

  /**
   * Galaxies from their sectors, the first at the centre of the universe with the universe's seed,
   * each other one its own seed and a place the seed gives (or `toward`, for tests), UNIVERSE.gap
   * beyond the first's rim. With more than one, each has its gap.
   */
  static of(sectors: SectorDef[], seed: string, opts: { sleep?: boolean; toward?: Vec3; customSeed?: boolean } = {}): Universe {
    const player = new PlayerRecord();
    const rng = forkRng(seed, 'galaxies');
    const worlds = sectors.map((s, i) => new World(s, i === 0 ? seed : `${seed}/${s.id}`, player));
    const galaxies = worlds.map((world, i): Galaxy => {
      const gap = sectors.length > 1 ? { gap: new World(gapSector(world.sector), `${seed}/${world.sector.id}:gap`, player) } : {};
      if (i === 0) return { world, at: [0, 0, 0], ...gap };
      // A direction from the seed, uniform over the sky; rim to rim, the gap.
      const u = rng.range(-1, 1), th = rng.range(0, 2 * Math.PI), s = Math.sqrt(1 - u * u);
      const dir: Vec3 = opts.toward ? norm3(opts.toward, [1, 0, 0]) : [s * cos(th), u, s * sin(th)];
      const far = worlds[0].edge + UNIVERSE.gap + world.edge;
      return { world, at: scale3(dir, far), ...gap };
    });
    return new Universe(galaxies, player, seed, { sleep: opts.sleep ?? true, ...(opts.customSeed ? { customSeed: true as const } : {}) });
  }

  /** One world as a universe of one galaxy (the force lab, the test fixtures): it never sleeps, and nothing crosses. */
  static single(world: World): Universe {
    return new Universe([{ world, at: [0, 0, 0] }], world.player, world.seed, { sleep: false });
  }

  /** The player chose this universe's seed (step 11): it is shown, and the world is marked custom. */
  get customSeed(): boolean {
    return this.settings.customSeed === true;
  }

  /** The galaxy the player starts in. */
  get home(): World {
    return this.galaxies[0].world;
  }

  /** Every world, in a fixed order: the galaxies, then the gaps. */
  worlds(): World[] {
    return [...this.galaxies.map((g) => g.world), ...this.galaxies.flatMap((g) => (g.gap ? [g.gap] : []))];
  }

  /** A galaxy by its id. */
  galaxy(id: string): Galaxy | undefined {
    return this.galaxies.find((g) => g.world.sector.id === id);
  }

  /**
   * A galaxy runs live while it holds any of the player's units, or always with sleeping off; a gap
   * while anything is in it (a sighting let go there drifts on, and may come back in).
   */
  awake(w: World): boolean {
    return !this.settings.sleep || w.units.length > 0 || (w.sector.frameOf !== undefined && w.anomalies.some((a) => !a.faded));
  }

  /** A sleeping galaxy runs the ticks it missed, as it would have run them live. */
  catchUp(w: World): void {
    while (w.tick < this.tick) w.step();
  }

  /** One tick: every world that is awake, in a fixed order, then whatever crosses. */
  step(): void {
    this.advance();
    this.cross();
    if (this.tick % CHAIN.every === 0) this.chain.push(this.fingerprint());
  }

  /**
   * The fingerprint of everything so far (decision 36): the chain's last link (the seed before the
   * first), every order given since it, and the honest record of every galaxy as it stands. A changed
   * past changes it, and every link after.
   */
  fingerprint(): ChainLink {
    const last = this.chain[this.chain.length - 1];
    const log = this.player.commandLog;
    const since = log.slice(last?.orders ?? 0).map((c) => ({ tick: c.tick, command: c.command }));
    return { tick: this.tick, orders: log.length, fingerprint: hex(hashString(`${last?.fingerprint ?? this.seed}|${this.tick}|${JSON.stringify(since)}|${this.logHash()}`)) };
  }

  /** A tick's motion: every world that is awake, in a fixed order (step(); apart for tests). */
  advance(): void {
    // A two-galaxy lab world's orders at set ticks (its first galaxy's script), given as the world gives a lone galaxy's.
    if (this.galaxies.length > 1) for (const s of this.home.sector.script ?? []) if (s.tick === this.home.tick) this.submit(s.command);
    for (const w of this.worlds()) {
      if (!this.awake(w)) continue;
      this.catchUp(w);
      w.step();
    }
    this.tick++;
  }

  /** The world an order belongs to: the one holding the unit it names, or the sighting; else the first galaxy. */
  worldOf(cmd: Command): World {
    const unit = 'unitId' in cmd ? cmd.unitId : 'unitIds' in cmd && Array.isArray(cmd.unitIds) ? cmd.unitIds[0] : undefined;
    if (unit !== undefined) return this.worlds().find((w) => w.unit(unit)) ?? this.home;
    if ('anomalyId' in cmd && cmd.anomalyId !== undefined) return this.worlds().find((w) => w.anomaly(cmd.anomalyId!)) ?? this.home;
    return this.home;
  }

  submit(cmd: Command): { ok: true; note?: string } | { ok: false; error: string } {
    const w = this.worldOf(cmd);
    this.catchUp(w);
    // A ride to a point in another galaxy is a crossing: the universe plans it (the world checks the rest).
    if (cmd.type === 'ride' && cmd.galaxy !== undefined && cmd.galaxy !== w.frameId) {
      // A crossing ride isn't queued (step 11's playtest): its route is worked out when it is given.
      if (cmd.queue) return { ok: false, error: `a crossing ride can't be queued: its route is worked out when it is given, so give it when the ${KIND_NAME.mothership} is ready` };
      const m = w.unit(cmd.unitId), an = w.anomaly(cmd.anomalyId);
      const fine = !!m && takes(m, 'ride') && !m.dockedIn && an?.detected && !an.faded && an.def.layer !== 'null' && Array.isArray(cmd.target) && cmd.target.length === 3 && cmd.target.every((x) => Number.isFinite(x));
      if (fine) {
        const plan = this.planCrossing(w, m, an, cmd.galaxy, cmd.target);
        if (typeof plan === 'string') return { ok: false, error: plan };
        const r = w.submit(cmd, plan);
        // Its words as the chronicle will give them, at once: an agent needn't wait for a tick (the step 10 playtest).
        const coming = r.ok ? w.notAboard(cmd.unitId) : null;
        return r.ok ? { ok: true, note: `${m.name}: to ride ${an.designation} to the point chosen${plan.words}${coming ? ' ' + coming : ''}${r.note ? ' ' + r.note : ''}` } : r;
      }
    }
    // Converting says at once what it gives (build order step 11a), as the chronicle will.
    const note = cmd.type === 'convert' ? w.convertNote(cmd) : null;
    const r = w.submit(cmd);
    if (!r.ok) return r;
    // A ride with ships still on their way to dock says so at once (step 11), as the chronicle will;
    // then any warning the order goes ahead with (step 11e).
    const coming = cmd.type === 'ride' ? w.notAboard(cmd.unitId) : null;
    const said = [note, coming, r.note].filter((x): x is string => !!x).join(' ');
    return said ? { ok: true, note: said } : { ok: true };
  }

  /** What is to be sent to the player: one outbox for every galaxy. */
  drainOutbox(): ServerMessage[] {
    return this.home.drainOutbox();
  }

  toSave(): SaveFile {
    return {
      format: 'geometrica-save',
      rulesVersion: RULES_VERSION,
      sectorId: this.home.sector.id,
      seed: this.seed,
      ...(this.customSeed ? { customSeed: true as const } : {}),
      tick: this.tick,
      commandLog: this.player.commandLog.map((c) => ({ tick: c.tick, command: c.command })),
      chain: this.chain.map((l) => ({ ...l })),
    };
  }

  /** The honest record's fingerprint: the first galaxy's alone, or every world's together. */
  logHash(): string {
    if (this.galaxies.length === 1) return this.home.logHash();
    return hashString(this.worlds().map((w) => w.logHash()).join('|')).toString(16).padStart(8, '0');
  }

  // ---------------------------------------------------------------- crossing (build order step 10c)

  /** Where a galaxy's rim ends, from its centre: past this, nothing of the rim holds a body. */
  private shell(w: World): number {
    return w.edge + w.rimSettings.width;
  }

  /** A galaxy's rim's usual depth (its thin places aside), or nothing for an id that isn't a galaxy. */
  private depthOf(id: string): number {
    return this.galaxy(id)?.world.rim()?.depth ?? 0;
  }

  /**
   * Where a straight way from `from` to `to` (in a galaxy's frame) goes out through its rim, and
   * where it comes in, as far as the player's rim soundings say: each by the sounding nearest where
   * the way meets the sphere it sounded (within UNIVERSE.sounded degrees of its direction there),
   * with how far along the way that is, the speed that leaves there and the depth that gives.
   * Nothing for a crossing no sounding is near (where a rim begins is never given away).
   */
  private soundedOnWay(id: string, from: Vec3, to: Vec3): Partial<Record<'out' | 'in', { run: number; escape: number; depth: number }>> & { nearestOut?: number } {
    const w = this.galaxy(id)?.world, length = len3(sub3(to, from));
    if (!w || length === 0) return {};
    const d = scale3(sub3(to, from), 1 / length), near = cos((UNIVERSE.sounded * Math.PI) / 180);
    const best: Partial<Record<'out' | 'in', { near: number; run: number; escape: number }>> = {};
    let closestOut = -Infinity;
    for (const s of this.player.rimSoundings) {
      if ((s.galaxy ?? this.home.sector.id) !== id) continue;
      // Where |from + d·t| is where it begins: in at the first root (from outside), out at the second (to outside).
      const pd = dot3(from, d), disc = pd * pd - dot3(from, from) + s.begins * s.begins;
      if (disc < 0) continue;
      const hits: ['in' | 'out', number, boolean][] = [['in', -pd - Math.sqrt(disc), len3(from) > s.begins], ['out', -pd + Math.sqrt(disc), len3(to) > s.begins]];
      for (const [kind, t, crosses] of hits) {
        if (!crosses || t < 0 || t > length) continue;
        const close = dot3(norm3(add3(from, scale3(d, t)), d), s.direction);
        if (kind === 'out') closestOut = Math.max(closestOut, close);
        if (close >= near && !(best[kind] && best[kind]!.near >= close)) best[kind] = { near: close, run: t, escape: s.escape };
      }
    }
    const out: Partial<Record<'out' | 'in', { run: number; escape: number; depth: number }>> & { nearestOut?: number } = {};
    if (closestOut > -Infinity) out.nearestOut = (acos(Math.max(-1, Math.min(1, closestOut))) * 180) / Math.PI;
    for (const kind of ['out', 'in'] as const) {
      const b = best[kind];
      if (b) out[kind] = { run: b.run, escape: b.escape, depth: rimDepth(b.escape, w.laws.c) };
    }
    return out;
  }

  /** What crosses together in a world. A gap's sightings let go there drift alone, and can come back in. */
  private parties(w: World): Party[] {
    const out: Party[] = [];
    const ridden = new Set<string>();
    for (const u of w.units) {
      if (u.dockedIn) continue;
      const o = u.order;
      const an = o?.type === 'ride' && RIDING.has(o.phase) ? w.anomaly(o.anomalyId) : undefined;
      const partner = an && !an.faded ? an : null;
      if (partner) ridden.add(partner.def.id);
      out.push({ units: [u, ...w.units.filter((d) => d.dockedIn === u.id)], partner });
    }
    if (w.sector.frameOf !== undefined) for (const an of w.anomalies) if (!an.faded && !ridden.has(an.def.id)) out.push({ units: [], partner: an });
    return out;
  }

  /** Where each of a party is and how it moves: its lead ship (docked ones ride with it) and its partner. */
  private members(p: Party): { pos: Vec3; vel: Vec3 }[] {
    return [...(p.units.length ? [p.units[0]] : []), ...(p.partner ? [p.partner] : [])];
  }

  /**
   * After each tick: who leaves each galaxy (every one of a party past the rim, moving out), and who
   * in each gap comes back in (any one of a party back inside the rim it left by) or reaches another
   * galaxy (any one as far out as it and within the cone of the line to it). (step(); apart for tests.)
   */
  cross(): void {
    if (this.galaxies.length < 2) return;
    const coneCos = cos((UNIVERSE.cone * Math.PI) / 180);
    for (const F of this.galaxies) {
      const S = this.shell(F.world);
      if (this.awake(F.world))
        for (const p of this.parties(F.world)) {
          if (this.members(p).every((m) => len3(m.pos) > S && dot3(m.pos, m.vel) > 0)) this.move(p, F.world, F.gap!, null, F, 'out');
        }
      if (!this.awake(F.gap!)) continue;
      for (const p of this.parties(F.gap!)) {
        const ms = this.members(p);
        if (ms.some((m) => len3(m.pos) <= S)) {
          this.move(p, F.gap!, F.world, null, F, 'back');
          continue;
        }
        for (const H of this.galaxies) {
          if (H === F) continue;
          const axis = norm3(sub3(H.at, F.at), [1, 0, 0]), far = len3(sub3(H.at, F.at)) - this.shell(H.world);
          const lead = ms.find((m) => len3(m.pos) >= far && dot3(norm3(m.pos, axis), axis) >= coneCos);
          if (!lead) continue;
          this.move(p, F.gap!, H.world, this.arrival(F, H, norm3(lead.pos, axis)), H, 'in');
          break;
        }
      }
    }
  }

  /**
   * The move from the gap beyond F into H for a traveller reaching it along `n` (from F's centre,
   * as far out as H): the point that far out along `n` goes to H's rim on its near side, as far off
   * its middle as `n` is off the line from F to H, the same side of the line (`n` mirrored across
   * the plane square to the line); everything shifts with it, moving as it was.
   */
  private arrival(F: Galaxy, H: Galaxy, n: Vec3): Shift {
    const axis = norm3(sub3(H.at, F.at), [1, 0, 0]);
    const far = len3(sub3(H.at, F.at)) - this.shell(H.world);
    const mirrored = sub3(n, scale3(axis, 2 * dot3(n, axis)));
    return sub3(scale3(mirrored, this.shell(H.world)), scale3(n, far));
  }

  /**
   * A party crosses from one world to another: the world it goes to catches up first (asleep, it is
   * behind), then everything is carried over, shifted by `map` (null: the same frame, the galaxy
   * and its gap). Orders that name something left behind end; a move survives only into the same
   * frame; a ride, its partner with it, is carried over whole.
   */
  private move(p: Party, from: World, to: World, map: Shift | null, G: Galaxy, kind: 'out' | 'back' | 'in'): void {
    this.catchUp(to);
    from.takeOut(p.units, p.partner, to.sector.id);
    const ended: Unit[] = [];
    for (const u of p.units) {
      delete u.stall;
      if (map) u.pos = add3(u.pos, map);
      const o = u.order;
      const keep = !o || (o.type === 'ride' && !!p.partner && o.anomalyId === p.partner.def.id) || (o.type === 'move' && !map);
      if (!keep) {
        u.order = null;
        ended.push(u);
      } else if (o && map) this.carryOrder(o, map);
    }
    if (p.partner && map) p.partner.pos = add3(p.partner.pos, map);
    to.bringIn(p.units, p.partner, from.sector.id);
    // What it says: who crossed, which way, and for a departure whether its line reaches a galaxy.
    const who = listed([...p.units.filter((u) => !u.dockedIn).map((u) => u.name), ...(p.partner?.detected ? [p.partner.designation] : [])]);
    if (!who) return;
    const plural = p.units.filter((u) => !u.dockedIn).length + (p.partner?.detected ? 1 : 0) > 1;
    const docked = p.units.filter((u) => u.dockedIn);
    const aboard = docked.length ? ` (${listed(docked.map((u) => u.name))} docked)` : '';
    const refs = { unitIds: p.units.map((u) => u.id), ...(p.partner?.detected ? { anomalyId: p.partner.def.id } : {}) };
    const name = G.world.sector.name;
    if (kind === 'out') {
      const bound = this.boundFor(G, this.members(p)[0]);
      to.announce('crossing', `${who}${aboard} ${plural ? 'have' : 'has'} left ${name}: out past its rim, into the gap, on a line ${bound ? `that reaches ${bound.world.sector.name}` : 'that reaches no galaxy: into empty space, unless turned back'}.`, refs);
    } else if (kind === 'back') to.announce('crossing', `${who}${aboard} ${plural ? 'are' : 'is'} back in through ${name}’s rim, from the gap.`, refs);
    else to.announce('crossing', `${who}${aboard} ${plural ? 'have' : 'has'} reached ${name}: in through its rim, from the gap.`, refs);
    if (ended.length) to.announce('order_cancelled', `${listed(ended.map((u) => u.name))}: ${ended.length > 1 ? 'orders end' : 'order ends'} crossing the rim.`, { unitIds: ended.map((u) => u.id) });
  }

  /** A ride carried into another galaxy's frame: its points shifted (its directions stay). */
  private carryOrder(o: Order, map: Shift): void {
    if (o.type !== 'ride') return;
    o.target = add3(o.target, map);
    o.station = add3(o.station, map);
    if (o.start) o.start = add3(o.start, map);
    if (o.away) o.away = add3(o.away, map);
  }

  /** The galaxy a traveller just out of F is on a line to: where its way, straight on, gets as far out as each, within the cone. */
  private boundFor(F: Galaxy, m: { pos: Vec3; vel: Vec3 }): Galaxy | undefined {
    const coneCos = cos((UNIVERSE.cone * Math.PI) / 180);
    const d = norm3(m.vel, norm3(m.pos, [1, 0, 0]));
    for (const H of this.galaxies) {
      if (H === F) continue;
      const axis = norm3(sub3(H.at, F.at), [1, 0, 0]), far = len3(sub3(H.at, F.at)) - this.shell(H.world);
      const pd = dot3(m.pos, d), t = -pd + Math.sqrt(Math.max(0, pd * pd - dot3(m.pos, m.pos) + far * far));
      if (dot3(norm3(add3(m.pos, scale3(d, t)), axis), axis) >= coneCos) return H;
    }
    return undefined;
  }

  /**
   * A crossing ride's plan (build order step 10c): the point in this frame the pair rides for, on
   * the straight line from its partner that the crossing carries to the goal (found by rounds:
   * where the line gets as far out as H decides how far the crossing shifts it). Refused if that
   * way is outside the cone. From inside a galaxy, a rim sounding near the way out says where the
   * rim begins and the speed that leaves there: if the pair, at its push from here, would meet it short
   * of that by the margin, or run out of charge in the gap, the order goes ahead and says so (step 11e).
   * With no sounding near, the order says the rim is unsounded.
   */
  private planCrossing(w: World, m: Unit, an: AnomalyRuntime, galaxy: string, goal: Vec3): RidePlan | string {
    const F = this.galaxy(w.frameId), H = this.galaxy(galaxy);
    if (!F || !H || H === F || this.galaxies.length < 2) return `unknown galaxy ${galaxy}`;
    const axis = norm3(sub3(H.at, F.at), [1, 0, 0]), far = len3(sub3(H.at, F.at)) - this.shell(H.world);
    const p = an.pos;
    let n = axis, target = p, d = axis;
    for (let k = 0; k < 80; k++) {
      target = sub3(goal, this.arrival(F, H, n));
      d = norm3(sub3(target, p), axis);
      const pd = dot3(p, d), t = -pd + Math.sqrt(Math.max(0, pd * pd - dot3(p, p) + far * far));
      n = norm3(add3(p, scale3(d, t)), axis);
    }
    if (dot3(n, axis) < cos((UNIVERSE.cone * Math.PI) / 180))
      return `that point can't be reached on a straight ride from here: a crossing reaches ${H.world.sector.name} only within ${UNIVERSE.cone}° of the line to it, on its near side. Ride to a point nearer its middle, and on from there`;
    let words = ` in ${H.world.sector.name}, across the gap.`;
    // Holding the gap all the way, at the strain the player's weighing says (Part 0: unbalanced, a
    // heavy partner costs over two charges), as World.rideEstimate works it out, and the climbs
    // through the two rims (the step 10 playtest: the steady hold alone said 24% where 36% went).
    const weighed = an.evidence.mass?.value;
    if (weighed !== undefined && weighed < 0) {
      const need = w.rideEstimate(m, an, target, weighed).charge + 2 * RIDE.perRim, has = m.charge ?? 0;
      // Short of it, the ride goes ahead with a warning (refuse the impossible, warn the uncertain: step 11e).
      if (need > has) words += ` Holding the gap to ${an.designation} all the way across would take about ${Math.round(need * 100)}% of ${m.name}’s charge (by your weighing), and it has ${Math.round(has * 100)}%: it may run out in the gap, and then the pair parts.`;
      else words += ` Holding the gap across takes about ${Math.round(need * 100)}% of its charge.`;
    }
    if (w === F.world) {
      // The rim on the way out, as far as the player's soundings say.
      const way = this.soundedOnWay(F.world.sector.id, p, add3(p, scale3(d, far))), best = way.out;
      if (best) {
        const c = w.laws.c, gap = w.rideGap(m, an), push = (w.laws.G * w.massOf(m)) / (gap * gap);
        const g = 1 + (push * best.run) / (Number.isFinite(c) ? c * c : Infinity);
        const speed = Number.isFinite(c) ? c * Math.sqrt(1 - 1 / (g * g)) : Math.sqrt(2 * push * best.run);
        const need = best.escape + UNIVERSE.margin;
        if (speed < need) words += ` From here the pair would meet the rim, where it was sounded that way, at about ${speed.toFixed(0)} units/s, short of the ${need.toFixed(0)} it needs to get out: it may turn back, and the pair part. Starting the ride farther back gives it more speed.`;
        else words += ` By the rim sounded that way, the pair meets it at about ${speed.toFixed(0)} units/s, enough to get out.`;
      } else {
        // The nearest sounding, if any, and how far off the way out it is (the playtest: one 14° off read as "not sounded that way").
        const off = way.nearestOut !== undefined ? ` (the nearest sounding is ${Math.round(way.nearestOut)}° off; within ${UNIVERSE.sounded}° counts)` : '';
        words += ` No rim sounding is near where the pair goes out${off}: if it meets the rim too slowly, it turns back and the pair parts.`;
      }
    }
    return { target, goal: { galaxy: H.world.sector.id, target: [...goal] as Vec3 }, words };
  }
}
