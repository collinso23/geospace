import { describe, expect, it } from 'vitest';
import type { Observation } from '../src/shared/protocol';
import { notKeptLine } from '../src/client/ui/readingNotes';

const base = { id: 'obs-9', tick: 10, anomalyId: 'an-1', unitIds: ['ps-1', 'ps-2'], quality: 1 };

function projection(over: Record<string, unknown>): Observation {
  return {
    ...base, instrument: 'projection', baseline: 70, view: { azimuth: 0, elevation: 0, roll: 0 },
    clarity: 0.9, stackedSpots: 0, watchedSeconds: 60, kind: 'continuous', points: [], edges: [],
    structure: { kind: 'continuous', periodicityResidual: 0.2, nonRepeating: true },
    ...over,
  } as Observation;
}

describe('the Lens line for a reading that was not kept', () => {
  it('names a crowded view and its clarity', () => {
    expect(notKeptLine(projection({ clarity: 0.62 }), 'β')).toBe('Crowded view (clarity 62%): your earlier capture of β was stronger, so it was kept.');
  });

  it('names overlapping points before clarity', () => {
    expect(notKeptLine(projection({ clarity: 0.5, stackedSpots: 2, kind: 'discrete' }), 'α')).toMatch(/^Some points overlapped/);
  });

  it('names a short watch on a flow', () => {
    expect(notKeptLine(projection({ watchedSeconds: 41.2 }), 'β')).toMatch(/^Watched for only 41 s/);
  });

  it('names a quick scan that could not hear faint directions', () => {
    const o = { ...base, instrument: 'spatial_analyzer', depth: 'quick', fullSensitivity: false } as unknown as Observation;
    expect(notKeptLine(o, 'γ')).toBe("A quick scan can't hear the faintest directions: your earlier scan of γ was stronger, so it was kept.");
  });

  it('names an ambiguous probe', () => {
    const o = { ...base, instrument: 'dynamics_probe', regime: 'ambiguous' } as unknown as Observation;
    expect(notKeptLine(o, 'δ')).toMatch(/^That probe was too close to call/);
  });
});
