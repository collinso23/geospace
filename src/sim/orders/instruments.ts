// World's part: the instruments' orders: the Witness Frame's scan, the Flow Probe's probe, the Scouts'
// survey (step 12, Part 1). Its methods are World's own, installed on its prototype by world.ts: `this`
// is the world.

import type { World } from '../world';
import type { Command } from '../../shared/protocol';
import { PROBE } from '../instruments/dynamicsProbe';
import { pairStations, viewFrom } from '../instruments/projection';
import { startSurvey } from '../instruments/survey';
import { SCAN_MODES } from '../instruments/spatialAnalyzer';
import { add3, norm3, scale3, sub3 } from '../math/vec';
import { KIND_NAME } from '../kinds';







export const instruments = {
  validateScan(this: World, cmd: Extract<Command, { type: 'scan' }>): string | null {
    return this.needUnit(cmd, cmd.unitId, cmd.type) ?? this.needLive(cmd.anomalyId);
  },

  validateProbe(this: World, cmd: Extract<Command, { type: 'probe' }>): string | null {
    return this.needUnit(cmd, cmd.unitId, cmd.type) ?? this.needLive(cmd.anomalyId);
  },

  validateProjectionScan(this: World, cmd: Extract<Command, { type: 'projectionScan' }>): string | null {
    if (!Array.isArray(cmd.unitIds) || cmd.unitIds.length !== 2 || cmd.unitIds[0] === cmd.unitIds[1])
      return `projection needs two different ${KIND_NAME.parallax_scout}s`;
    return this.needUnit(cmd, cmd.unitIds[0], cmd.type) ?? this.needUnit(cmd, cmd.unitIds[1], cmd.type) ?? this.needLive(cmd.anomalyId);
  },

  applyScanProbe(this: World, cmd: Extract<Command, { type: 'scan' | 'probe' }>): void {
    const u = this.unit(cmd.unitId)!;
    const an = this.anomaly(cmd.anomalyId)!;
    this.cancel(u);
    const depth = cmd.type === 'scan' && cmd.depth === 'deep' ? 'deep' : 'quick';
    const standoff = cmd.type === 'scan' ? SCAN_MODES[depth].standoff : PROBE.standoff;
    const dir = norm3(sub3(u.pos, an.pos), [1, 0, 0]);
    const offset = scale3(dir, an.def.radius + standoff);
    const station = add3(an.pos, offset);
    u.order =
      cmd.type === 'scan'
        ? { type: 'scan', anomalyId: an.def.id, station, offset, phase: 'travel', ticks: 0, depth, seconds: SCAN_MODES[depth].seconds }
        : { type: 'probe', anomalyId: an.def.id, station, offset, phase: 'travel', ticks: 0, series: [] };
    const verb = cmd.type === 'scan' ? `${depth} spatial scan of` : 'dynamics probe of';
    this.emit('order_issued', `${u.name}: ${verb} ${an.designation}.`, { unitIds: [u.id], anomalyId: an.def.id });
    return;
  },

  applyProjectionScan(this: World, cmd: Extract<Command, { type: 'projectionScan' }>): void {
    const [a, b] = cmd.unitIds.map((id) => this.unit(id)!);
    const an = this.anomaly(cmd.anomalyId)!;
    // Surveying again with the same pair is not a cancellation worth announcing.
    if (a.order?.type === 'pair' && a.order.partnerId === b.id) a.order = b.order = null;
    this.cancel(a);
    this.cancel(b);
    // A survey starts from the clearest view an earlier one read here, or from where the scouts come in.
    const view = an.surveyBest?.view ?? viewFrom(an.pos, scale3(add3(a.pos, b.pos), 0.5));
    const [sa, sb] = pairStations(an.pos, an.def.radius, view);
    an.views++;
    const survey = startSurvey(cmd.depth === 'deep' ? 'deep' : 'quick', view);
    const base = {
      type: 'pair' as const,
      anomalyId: an.def.id,
      view,
      phase: 'travel' as const,
      ticks: 0,
      watchFrom: this.tick,
      survey,
    };
    a.order = { ...base, station: sa, partnerId: b.id, leader: true };
    b.order = { ...base, station: sb, partnerId: a.id, leader: false };
    const what = survey.depth === 'deep' ? 'deep survey of' : 'survey of';
    this.emit('order_issued', `${a.name} + ${b.name}: ${what} ${an.designation}.`, {
      unitIds: [a.id, b.id],
      anomalyId: an.def.id,
    });
    return;
  },
};

export type InstrumentsPart = typeof instruments;
