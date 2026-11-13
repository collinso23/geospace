import type { Discovery, Facet, FacetForm, FacetMotion } from './protocol';

// Filtering by facets: one rule for the logbook's filter row and for agents
// (`geometrica.findDiscoveries`), so humans and AI see the same thing.

/** What to look for. Every field set must hold; fields left out match anything. */
export interface FacetFilter {
  dimensions?: number;
  form?: FacetForm;
  motion?: FacetMotion;
  corners?: number;
  edges?: number;
  edgeLengths?: number;
  sameCorners?: boolean;
  /** A cloud's parts. */
  parts?: number;
  /** Only confirmed verdicts. */
  confirmed?: boolean;
  /** Only the first confirmation of a kind. */
  firstOfKind?: boolean;
}

const FACET_FIELDS = ['dimensions', 'form', 'motion', 'corners', 'edges', 'edgeLengths', 'sameCorners', 'parts'] as const;

/** True when nothing is asked for. */
export const emptyFilter = (f: FacetFilter) => FACET_FIELDS.every((k) => f[k] === undefined) && !f.confirmed && !f.firstOfKind;

/** Do these facets (and this verdict) hold everything the filter asks? */
export function matchFacets(facets: readonly Facet[], f: FacetFilter, verdict: { tier?: 'provisional' | 'confirmed'; firstOfKind?: boolean } = {}): boolean {
  if (f.confirmed && verdict.tier !== 'confirmed') return false;
  if (f.firstOfKind && !verdict.firstOfKind) return false;
  return FACET_FIELDS.every((k) => f[k] === undefined || facets.some((x) => x.key === k && x.value === f[k]));
}

export const matchDiscovery = (d: Discovery, f: FacetFilter) => matchFacets(d.facets, f, { tier: d.tier, firstOfKind: d.firstOfKind });
