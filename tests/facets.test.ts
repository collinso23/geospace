// The faceted classification: every measured property a facet with its own tier, names only for
// regular shapes and the kinds of flow, everything else described by what was measured.

import { describe, expect, it } from 'vitest';
import { emptyFilter, matchFacets } from '../src/shared/facets';
import type { Scenario } from '../src/shared/lab';
import type { Evidence } from '../src/shared/protocol';
import { classify, facetsOf } from '../src/sim/classify';
import { labTruth } from '../src/sim/labTruth';
import { ruleDefaults } from '../src/sim/ruleFamilies';
import { scenarioSector } from '../src/sim/scenario';
import { World } from '../src/sim/world';

/** Perfect readings of one rule-family body alone in a lab world. */
function truth(generator: string, params: Record<string, number>, radius = 24) {
  const s: Scenario = { name: 'facets', laws: { G: 1, massScale: 0.15, c: null }, anomalies: [{ id: 'an-f', generator, params, radius, pos: [0, 0, 0] }], units: [] };
  const w = new World(scenarioSector(s));
  w.step();
  return labTruth(w, 'an-f')!;
}
const mirrors = (p: Record<string, number>) => truth('mirrorShape', { ...ruleDefaults('mirrorShape'), ...p });
const facet = (t: ReturnType<typeof truth>, key: string) => t.discovery?.facets.find((f) => f.key === key);

const good = { grade: 'good' as const, reasons: [] as string[] };
const weak = (why: string) => ({ grade: 'weak' as const, reasons: [why] });

describe('facets: each property with its own tier', () => {
  it('a facet is confirmed only when every reading it rests on is good', () => {
    const e: Evidence = {
      dimension: { value: 4, confidence: 0.9, observationId: 'o1', ...good },
      structure: { reading: { kind: 'discrete', vertexCount: 16, edgeCount: 32, edgeCV: 0, regular: true, lengths: [1], sameCorners: true, spectrum: [1, 1.414, 1.732, 2] }, confidence: 0.6, observationId: 'o2', ...weak('parts nearly overlap') },
      dynamics: { regime: 'neutral', lambda: 0, rigid: true, rigidity: 0, confidence: 0.9, observationId: 'o3', ...good },
    };
    const tier = (key: string) => facetsOf(e).find((f) => f.key === key)?.tier;
    expect(tier('dimensions')).toBe('confirmed');
    expect(tier('motion')).toBe('confirmed');
    expect(tier('corners')).toBe('provisional');
    expect(tier('form')).toBe('provisional'); // rests on the shadow too
    expect(facetsOf(e).find((f) => f.key === 'corners')?.reasons).toEqual(['parts nearly overlap']);
    expect(classify(e)).toMatchObject({ tier: 'provisional', name: 'a rigid 16-point shape' });
  });

  it('partial evidence gives partial facets', () => {
    expect(facetsOf({ dimension: { value: 5, confidence: 0.9, observationId: 'o1', ...good } }).map((f) => f.key)).toEqual(['dimensions']);
  });

  it('a probe too close to call leaves the motion provisional, and the verdict with it', () => {
    const e: Evidence = {
      dimension: { value: 5, confidence: 0.9, observationId: 'o1', ...good },
      structure: { reading: { kind: 'continuous', periodicityResidual: 0.2, nonRepeating: true }, confidence: 0.9, observationId: 'o2', ...good },
      dynamics: { regime: 'ambiguous', lambda: 0.01, rigid: false, rigidity: 0.4, confidence: 0.3, observationId: 'o3', ...weak('drift and noise were too close to call — probe again') },
    };
    const r = classify(e);
    expect(r).toMatchObject({ status: 'classified', tier: 'provisional', ruleId: 'described-flow' });
    if (r.status === 'classified') expect(r.facets.find((f) => f.key === 'motion')).toMatchObject({ value: 'too close to call', tier: 'provisional' });
  });

  it('a path that closed within the watch beside a clean chaotic probe is chaos, not a contradiction', () => {
    // A chaotic path can come back near itself for a while: the probe says what it is.
    const r = classify({
      dimension: { value: 5, confidence: 0.9, observationId: 'o1', ...good },
      structure: { reading: { kind: 'continuous', periodicityResidual: 0.01, nonRepeating: false }, confidence: 0.9, observationId: 'o2', ...good },
      dynamics: { regime: 'chaotic', lambda: 0.6, rigid: false, rigidity: 0.4, confidence: 0.9, observationId: 'o3', ...good },
    });
    expect(r).toMatchObject({ status: 'classified', tier: 'confirmed', ruleId: 'chaotic-flow' });
  });
});

describe('filtering by facets (the logbook’s filter row and findDiscoveries)', () => {
  const facets = facetsOf({
    dimension: { value: 4, confidence: 0.9, observationId: 'o1', ...good },
    structure: { reading: { kind: 'discrete', vertexCount: 16, edgeCount: 32, edgeCV: 0, regular: true, lengths: [1], sameCorners: true, spectrum: [1, 1.414, 1.732, 2] }, confidence: 0.9, observationId: 'o2', ...good },
    dynamics: { regime: 'neutral', lambda: 0, rigid: true, rigidity: 0, confidence: 0.9, observationId: 'o3', ...good },
  });

  it('every field asked for must hold; fields left out match anything', () => {
    expect(matchFacets(facets, {})).toBe(true);
    expect(emptyFilter({})).toBe(true);
    expect(matchFacets(facets, { dimensions: 4, form: 'rigid shape', corners: 16 })).toBe(true);
    expect(matchFacets(facets, { dimensions: 4, corners: 24 })).toBe(false);
    expect(matchFacets(facets, { motion: 'chaotic' })).toBe(false);
    expect(matchFacets(facets, { sameCorners: true, edgeLengths: 1 })).toBe(true);
  });

  it('confirmed only and first of its kind ask about the verdict, not a facet', () => {
    expect(matchFacets(facets, { confirmed: true })).toBe(false);
    expect(matchFacets(facets, { confirmed: true }, { tier: 'confirmed' })).toBe(true);
    expect(matchFacets(facets, { firstOfKind: true }, { tier: 'confirmed', firstOfKind: false })).toBe(false);
  });
});

describe('facets from perfect readings of rule-made shapes', () => {
  it('a cube made by three mirrors is confirmed and named, in 3D', () => {
    const t = mirrors({ mirrors: 3, m1: 4, m2: 3 });
    expect(t.discovery).toMatchObject({ tier: 'confirmed', ruleId: 'regular-polytope', name: 'cube', title: 'Regular polyhedron · cube {4,3}' });
    expect(facet(t, 'dimensions')?.value).toBe(3);
    expect(t.discovery?.kind).toMatch(/^shape\/3D\/8c\/12e\/1l\/same\//);
  });

  it('five mirrors make the 5-cube, confirmed with its name and its Greek one', () => {
    const t = mirrors({ mirrors: 5, m1: 4, m2: 3, m3: 3, m4: 3, off: 1 });
    expect(t.discovery).toMatchObject({ tier: 'confirmed', name: '5-cube' });
    expect(t.discovery?.facts['Also called']).toBe('penteract');
  });

  it('a shape with no name is confirmed by description when every reading is good', () => {
    const t = mirrors({ off: 9 }); // the tesseract's mirrors, off both ends
    expect(facet(t, 'corners')?.value).toBe(64);
    expect(t.discovery).toMatchObject({ tier: 'confirmed', ruleId: 'described-shape', name: 'a rigid 4D shape: 64 corners, 192 edges, one edge length, every corner alike' });
  });

  it('a truncated icosahedron (60 corners, 90 edges) is described, and its kind differs from a shape with other counts', () => {
    const t = mirrors({ mirrors: 3, m1: 3, m2: 5, off: 3 });
    expect(t.discovery).toMatchObject({ tier: 'confirmed', ruleId: 'described-shape', title: 'Rigid shape · 3D · 60 corners · 90 edges' });
    expect(t.discovery?.kind).not.toBe(mirrors({ off: 9 }).discovery?.kind);
  });

  it('the 600-cell stays provisional even read perfectly: its shadows are too crowded', () => {
    const t = mirrors({ m1: 3, m2: 3, m3: 5, off: 1 });
    expect(t.discovery?.tier).toBe('provisional');
    expect(t.discovery?.facets.find((f) => f.key === 'dimensions')?.tier).toBe('confirmed');
  });

  it('flows keep their names, and their kind says what can be told apart', () => {
    const t = truth('ringFlow', { N: 5, F: 8 }, 34);
    expect(t.discovery).toMatchObject({ ruleId: 'chaotic-flow', kind: 'flow/chaotic/5D' });
    expect(facet(t, 'motion')?.value).toBe('chaotic');
  });
});
