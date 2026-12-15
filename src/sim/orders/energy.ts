// World's part: energy: charges, the Tender's beam and transfers, conversion, the economy's tick (moved
// whole from world.ts, step 12, Part 1). Its methods are World's own, installed on its prototype by
// world.ts: `this` is the world.

import { type Command, type UnitKind, type Vec3, type EnergyForm, type Stores, ENERGY_FORMS } from '../../shared/protocol';
import { TICK_DT } from '../../shared/version';
import { dist3, len3 } from '../math/vec';
import { RIDING, TENDER, ownEngines, type Unit } from '../units';
import { KINDS, KIND_NAME, takes } from '../kinds';
import { ENERGY, convertStartWords, convertWords, fmtEnergy, noStores, storeTotal, isEnergyForm } from '../economy';
import { type AnomalyRuntime, transferWay } from '../world/shared';
import type { World } from '../world';
import { aOrAn } from '../../shared/words';

export const energy = {
  /** A transfer that moves less than it might (step 11e): what fits, or what there is, from the stores as they are now. */
  transferWarning(this: World, cmd: Extract<Command, { type: 'transfer' }>): string | null {
    const t = this.unit(cmd.unitId)!, to = this.unit(cmd.targetId)!, s = t.stores ?? noStores();
    const room = Math.max(0, this.carryOf(t) - storeTotal(s));
    if (cmd.load) {
      const have = to.stores?.[cmd.load.form] ?? 0, can = Math.min(have, room);
      if (cmd.load.amount <= can + 1e-6) return null;
      return `${t.name} can load only ${fmtEnergy(can)} ${cmd.load.form} of the ${fmtEnergy(cmd.load.amount)} asked: ${room < have ? `it has room for ${fmtEnergy(room)} more` : `${to.name}'s store holds ${fmtEnergy(have)}`}.`;
    }
    const way = transferWay(to);
    if (way === 'take') {
      const there = storeTotal(to.stores ?? noStores());
      return there > room + 1e-6 ? `${t.name} has room for ${fmtEnergy(room)}, and ${to.name} carries ${fmtEnergy(there)}: the rest stays in ${to.name}.` : null;
    }
    if (way === 'unload') {
      const free = (f: EnergyForm) => Math.max(0, ENERGY.capacity[f] - (to.stores?.[f] ?? 0));
      const over = ENERGY_FORMS.filter((f) => s[f] > free(f) + 1e-6);
      return over.length ? `${to.name}'s store has room for only ${over.map((f) => `${fmtEnergy(free(f))} more ${f}`).join(' and ')}: the rest stays in ${t.name}.` : null;
    }
    const c = this.chargeOf(to);
    if (!c) return null;
    const lacks = (1 - (to.charge ?? 0)) * c.full, has = s[c.form];
    if (lacks <= 1e-6) return null;
    if (has <= 1e-6) return `${t.name} carries no ${c.form}: it has nothing to top up ${to.name}'s charge with.`;
    return has < lacks - 1e-6 ? `${t.name} carries ${fmtEnergy(has)} ${c.form}, and ${to.name}'s charge lacks ${fmtEnergy(lacks)}: it fills ${Math.round((has / lacks) * 100)}% of what is missing.` : null;
  },

  /** Where an Anchor's charge comes back: docked, from the Mothership's rhythm, in a world with an economy. */
  anchorRefills(this: World): string {
    return this.player.economy ? `it refills docked in the ${KIND_NAME.mothership}, from its ${KINDS.anchor.charge!.form}` : 'it refills while not holding';
  },

  /**
   * Each beaming Tender shares its output (as thrust) among the ships it reaches: as extra
   * acceleration, a light ship gains more from the same power than a heavy one.
   */
  beamPower(this: World): void {
    for (const u of this.units) u.boost = 0;
    for (const t of this.units) {
      if (!takes(t, 'beam') || !t.beam || (t.charge ?? 0) <= 0 || t.dockedIn) {
        t.beamTo = [];
        continue;
      }
      const to =
        t.beam.mode === 'wide'
          ? this.units.filter((u) => u.id !== t.id && !u.dockedIn && dist3(u.pos, t.pos) <= TENDER.wideRange)
          : this.units.filter((u) => u.id === t.beam!.targetId && !u.dockedIn && dist3(u.pos, t.pos) <= TENDER.narrowRange);
      t.beamTo = to.map((u) => u.id);
      for (const u of to) u.boost! += TENDER.thrust / to.length / this.massOf(u);
    }
  },

  /**
   * What each Tender's ships drew: only the thrust their engines gave beyond their own, shared
   * back among the Tenders by what each gave. That drains the charge; nothing drawn, it refills.
   */
  drawPower(this: World): void {
    const dt = TICK_DT;
    for (const t of this.units) {
      if (!takes(t, 'beam')) continue;
      let drawn = 0;
      for (const id of t.beamTo ?? []) {
        const u = this.unit(id)!;
        const extra = Math.max(0, (u.thrustUsed ?? 0) - ownEngines(u));
        const mine = TENDER.thrust / (t.beamTo!.length * this.massOf(u));
        drawn += extra * this.massOf(u) * (mine / Math.max(u.boost ?? 0, 1e-9));
      }
      t.beamDrawing = Math.min(1, drawn / TENDER.thrust);
      if (t.beamDrawing > 0) t.charge = Math.max(0, (t.charge ?? 0) - (t.beamDrawing * dt) / TENDER.drainSeconds);
      // With an economy (build order step 11a) it refills only docked, from the store (economyTick).
      else if (!this.player.economy) t.charge = Math.min(1, (t.charge ?? 0) + dt / KINDS[t.kind].charge!.seconds);
      if (t.beam && t.charge === 0) {
        t.beam = undefined;
        if (t.order?.type === 'follow' && t.order.byBeam) t.order = null;
        this.emit('order_cancelled', `${t.name}: charge spent; beam off.`, { unitIds: [t.id] });
      }
    }
  },

  /**
   * The economy, each tick (build order step 11a): every Mothership's reactor makes heat, up to its
   * store's limit; its ride charge refills from spin while it isn't riding; the Anchors and Tenders
   * docked in it refill from rhythm, each in its own recharge time, as far as the store holds out.
   */
  economyTick(this: World): void {
    if (!this.player.economy) return;
    const dt = TICK_DT;
    const built: Unit[] = [];
    for (const m of this.units) {
      if (!KINDS[m.kind].home || !m.stores) continue;
      const s = m.stores;
      s.heat = Math.min(ENERGY.capacity.heat, s.heat + ENERGY.reactor * dt);
      // Its converter, over time (no conversion is instant: the operator, 2026-12-07).
      if (m.converting) this.convertStep(m, s, dt);
      // Its yard (build order step 11c, Part 2).
      if (m.yard) {
        const ship = this.yardStep(m, s, dt);
        if (ship) built.push(ship);
      }
      if (!(m.order?.type === 'ride' && RIDING.has(m.order.phase))) this.refillFrom(m, s, dt);
      for (const d of this.units) {
        if (d.dockedIn !== m.id) continue;
        if (KINDS[d.kind].charge) this.refillFrom(d, s, dt);
        // A docked ship that carries a store (a miner, a Tender) unloads it (build order step 11b).
        if (d.stores && KINDS[d.kind].carry) this.unload(d.stores, s, ENERGY.transferRate * dt);
      }
    }
    this.units.push(...built);
    // Research Stations at work (build order step 11c, Part 3).
    for (const u of this.units) if (u.researching) this.researchStep(u, dt);
    // A ship out in the field that carries a store and has a charge (the Tender) refills it from what it carries, while nothing draws on it (build order step 11b).
    for (const t of this.units) if (KINDS[t.kind].carry && KINDS[t.kind].charge && !t.dockedIn && t.stores && !(t.beamDrawing ?? 0)) this.refillFrom(t, t.stores, dt);
  },

  /** What a ship carries into a Mothership's store, up to its limits and `budget` in all. */
  unload(this: World, from: Stores, into: Stores, budget: number): void {
    let left = budget;
    for (const f of ENERGY_FORMS) {
      const a = Math.min(from[f], ENERGY.capacity[f] - into[f], left);
      if (!(a > 0)) continue;
      from[f] -= a;
      into[f] += a;
      left -= a;
    }
  },

  /** A tick of a Mothership's converter: in at its rate for the form, out at the loss table's share, until done, out of what it converts, or the store it fills is full. */
  convertStep(this: World, m: Unit, s: Stores, dt: number): void {
    const cv = m.converting!;
    // Nowhere to put it: it stops before taking any more in.
    if (ENERGY.capacity[cv.to] - s[cv.to] <= 1e-9) return this.endConversion(m, `the ${cv.to} store is full`);
    const take = Math.min(ENERGY.convertRate[cv.from] * dt, cv.left, s[cv.from]);
    const out = take * ENERGY.keep[cv.from][cv.to];
    const add = Math.min(out, Math.max(0, ENERGY.capacity[cv.to] - s[cv.to]));
    s[cv.from] -= take;
    s[cv.to] += add;
    cv.left -= take;
    cv.taken += take;
    cv.added += add;
    if (add < out) return this.endConversion(m, `the ${cv.to} store is full`);
    if (cv.left <= 1e-9) return this.endConversion(m, '');
    if (s[cv.from] <= 1e-9) this.endConversion(m, `its ${cv.from} ran out`);
  },

  /** A conversion done, or stopped (`why`): said in the chronicle. */
  endConversion(this: World, m: Unit, why: string): void {
    const cv = m.converting;
    if (!cv) return;
    delete m.converting;
    const said = convertWords(m.name, cv.from, cv.to, { taken: cv.taken, added: cv.added, lost: cv.taken - cv.added, capped: false });
    this.emit('converted', why ? `${said.slice(0, -1)} (${why}).` : said, { unitIds: [m.id] });
  },

  /**
   * Energy moving between a Tender and another ship (build order step 11b), up to `budget` this tick:
   * a miner's store into the Tender's (up to what it carries), the Tender's into a Mothership's (up
   * to its limits), or the Tender's rhythm into an Anchor's or a Tender's charge. What moved goes into
   * `moved`; the amount is returned (0: nothing left to move).
   */
  exchange(this: World, t: Unit, to: Unit, moved: Stores, budget: number, load?: { form: EnergyForm; amount: number }): number {
    const s = (t.stores ??= noStores());
    let left = budget;
    const take = (from: Stores, into: Stores, f: EnergyForm, room: number) => {
      const a = Math.min(from[f], room, left);
      if (!(a > 1e-6)) return;
      from[f] -= a;
      into[f] += a;
      moved[f] += a;
      left -= a;
    };
    // A load (build order step 11c, Part 3): from the home's store, up to the amount and the Tender's room.
    if (load) {
      take((to.stores ??= noStores()), s, load.form, Math.min(load.amount - moved[load.form], this.carryOf(t) - storeTotal(s)));
      return budget - left;
    }
    const way = transferWay(to);
    if (way === 'take') for (const f of ENERGY_FORMS) take((to.stores ??= noStores()), s, f, this.carryOf(t) - storeTotal(s));
    else if (way === 'unload') for (const f of ENERGY_FORMS) take(s, (to.stores ??= noStores()), f, ENERGY.capacity[f] - (to.stores?.[f] ?? 0));
    else {
      const c = this.chargeOf(to);
      const a = c ? Math.min((1 - (to.charge ?? 0)) * c.full, s[c.form], left) : 0;
      if (c && a > 1e-6) {
        s[c.form] -= a;
        to.charge = Math.min(1, (to.charge ?? 0) + a / c.full);
        moved[c.form] += a;
        left -= a;
      }
    }
    return budget - left;
  },

  /**
   * A warning as a miner lets go (step 11e): held still by its engines, its own weight pulls the
   * sighting toward it, as the Anchor's gravity tractor does. Too slow to get away from that pull, the
   * sighting comes back to it, in time.
   */
  drawsBack(this: World, u: Unit, an: AnomalyRuntime): string {
    return this.draws(u, an, u.pos) ? ` Held still, its own weight draws ${an.designation} back to it, slowly: move it on before long.` : '';
  },

  /** Whether a ship held still at `at` draws the sighting to it: the sighting too slow to get away from its pull there. */
  draws(this: World, u: Unit, an: AnomalyRuntime, at: Vec3): boolean {
    const r = Math.max(dist3(at, an.pos), 1), v = len3(an.vel);
    return v * v < (2 * this.laws.G * this.massOf(u)) / r;
  },

  /** What a conversion says as it starts, as the chronicle will (build order step 11a): for the order's note, at once. */
  convertNote(this: World, cmd: Extract<Command, { type: 'convert' }>): string | null {
    const m = this.unit(cmd.unitId);
    if (!m?.stores) return null;
    return convertStartWords(m.name, cmd.from, cmd.to, cmd.amount);
  },

  /** What a ship's store holds at most: its kind's, or more where research has raised it (build order step 11h). */
  carryOf(this: World, u: { kind: UnitKind }): number {
    return this.player.carry[u.kind] ?? KINDS[u.kind].carry ?? 0;
  },

  /** A ship's charge: its kind's, with a bigger full charge where research has raised it (build order step 11h). */
  chargeOf(this: World, u: { kind: UnitKind }): { form: EnergyForm; full: number; seconds: number } | undefined {
    const c = KINDS[u.kind].charge, full = this.player.chargeFull[u.kind];
    return c && full !== undefined ? { ...c, full } : c;
  },

  /** The standard charge over this ship's: what share of its charge a standard charge's worth of drain takes (build order step 11h). */
  chargeScale(this: World, u: { kind: UnitKind }): number {
    const base = KINDS[u.kind].charge?.full, now = this.chargeOf(u)?.full;
    return base && now ? base / now : 1;
  },

  validateTransfer(this: World, cmd: Extract<Command, { type: 'transfer' }>): string | null {
    // The Tender carries energy (build order step 11b).
    const err = this.needUnit(cmd, cmd.unitId, cmd.type);
    if (err) return err;
    const t = this.unit(cmd.unitId)!, to = this.unit(cmd.targetId);
    if (!this.player.economy) return 'there is nothing to transfer: this world has no economy';
    if (!to || to.id === t.id) return 'a transfer needs another ship (targetId)';
    if (to.dockedIn && !this.queuing) return `${to.name} is docked: undock it first`;
    if (!transferWay(to)) return `${to.name} has nothing to transfer: ${aOrAn(KIND_NAME.tender)} takes ${aOrAn(KIND_NAME.miner)}'s store, unloads into ${aOrAn(KIND_NAME.mothership)}, or tops up ${aOrAn(KIND_NAME.anchor)}'s or ${aOrAn(KIND_NAME.tender)}'s charge`;
    // A load (build order step 11c, Part 3): energy taken from a home's store.
    if (cmd.load === undefined) return null;
    if (!KINDS[to.kind].home || !to.stores) return `${aOrAn(KIND_NAME.tender)} loads only from ${aOrAn(KIND_NAME.mothership)}'s store, not from ${to.name}`;
    if (!cmd.load || !isEnergyForm(cmd.load.form)) return 'forms are spin, rhythm or heat';
    return typeof cmd.load.amount === 'number' && Number.isFinite(cmd.load.amount) && cmd.load.amount > 0 ? null : 'an amount above 0 to load';
  },

  validateConvert(this: World, cmd: Extract<Command, { type: 'convert' }>): string | null {
    // Energy from one form to another, at a loss (build order step 11a).
    const err = this.needUnit(cmd, cmd.unitId, cmd.type);
    if (err) return err;
    const m = this.unit(cmd.unitId)!;
    if (!this.player.economy || !m.stores) return 'there is no store to convert in: this world has no economy';
    if (!isEnergyForm(cmd.from) || !isEnergyForm(cmd.to)) return 'forms are spin, rhythm or heat';
    if (cmd.from === cmd.to) return 'convert from one form to another';
    if (!(typeof cmd.amount === 'number' && Number.isFinite(cmd.amount) && cmd.amount > 0)) return 'an amount above 0';
    return null;
  },

  validateBeam(this: World, cmd: Extract<Command, { type: 'beam' }>): string | null {
    const err = this.needUnit(cmd, cmd.unitId, cmd.type);
    if (err) return err;
    if (cmd.mode !== 'wide' && cmd.mode !== 'narrow' && cmd.mode !== 'off') return "beam mode is 'wide', 'narrow' or 'off'";
    if (cmd.mode === 'narrow') {
      const t = cmd.targetId ? this.unit(cmd.targetId) : undefined;
      if (!t || t.id === cmd.unitId || t.dockedIn) return 'a narrow beam needs another ship to beam to (targetId), not one docked';
    }
    const u = this.unit(cmd.unitId)!;
    return cmd.mode !== 'off' && (u.charge ?? 0) < TENDER.minCharge ? `${u.name} needs more charge to beam; it refills while nothing draws` : null;
  },

  warnTransfer(this: World, cmd: Extract<Command, { type: 'transfer' }>): string | null {
    return this.transferWarning(cmd);
  },

  warnConvert(this: World, cmd: Extract<Command, { type: 'convert' }>): string | null {
    const m = this.unit(cmd.unitId)!, have = m.stores![cmd.from];
    return cmd.amount > have ? `${m.name}'s store holds only ${Math.floor(have)} ${cmd.from}: it converts what there is, and stops when its ${cmd.from} runs out.` : null;
  },

  applyConvert(this: World, cmd: Extract<Command, { type: 'convert' }>): void {
    // Over time, in its converter (economyTick): no conversion is instant (the operator, 2026-12-07).
    const m = this.unit(cmd.unitId)!;
    if (m.converting) this.endConversion(m, 'replaced by a new one');
    m.converting = { from: cmd.from, to: cmd.to, left: cmd.amount, taken: 0, added: 0 };
    this.emit('converted', convertStartWords(m.name, cmd.from, cmd.to, cmd.amount), { unitIds: [m.id] });
    return;
  },

  applyTransfer(this: World, cmd: Extract<Command, { type: 'transfer' }>): void {
    const t = this.unit(cmd.unitId)!, to = this.unit(cmd.targetId)!;
    this.cancel(t);
    t.stores ??= noStores();
    const way = transferWay(to);
    if (way === 'take') to.stores ??= noStores();
    t.order = { type: 'transfer', targetId: to.id, station: [...t.pos] as Vec3, phase: 'travel', moved: noStores(), ...(cmd.load ? { load: { form: cmd.load.form, amount: cmd.load.amount } } : {}) };
    const what = cmd.load ? `load ${fmtEnergy(cmd.load.amount)} ${cmd.load.form} from ${to.name}` : way === 'take' ? `take ${to.name}'s store` : way === 'unload' ? `unload into ${to.name}` : `top up ${to.name}'s charge`;
    this.emit('order_issued', `${t.name}: to ${what}.`, { unitIds: [t.id, to.id] });
    return;
  },

  applyBeam(this: World, cmd: Extract<Command, { type: 'beam' }>): void {
    const u = this.unit(cmd.unitId)!;
    u.beam = cmd.mode === 'off' ? undefined : { mode: cmd.mode, ...(cmd.mode === 'narrow' ? { targetId: cmd.targetId } : {}) };
    // A narrow beam keeps the Tender with the ship it powers; off or wide, it stays where it is.
    const keeps = cmd.mode === 'narrow' && this.followBeam(u, this.unit(cmd.targetId!)!);
    if (cmd.mode !== 'narrow' && u.order?.type === 'follow' && u.order.byBeam) u.order = null;
    const words =
      cmd.mode === 'off'
        ? 'beam off'
        : cmd.mode === 'wide'
          ? `beaming power to every ship within ${TENDER.wideRange}`
          : `beaming power to ${this.unit(cmd.targetId!)!.name}${keeps ? ', and keeping with it' : ''}`;
    this.emit('order_issued', `${u.name}: ${words}.`, { unitIds: [u.id, ...(cmd.mode === 'narrow' ? [cmd.targetId!] : [])] });
    return;
  },
};

export type EnergyPart = typeof energy;
