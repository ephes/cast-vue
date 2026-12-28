import type { Facet } from '../components/types';

export const FACET_SEARCH_LIMIT = 20;

function compareNames(a: Facet, b: Facet): number {
  return a.name.localeCompare(b.name) || a.slug.localeCompare(b.slug);
}

function searchText(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function searchFacets(facets: Facet[], query: string): Facet[] {
  const needle = searchText(query.trim());
  if (!needle) return [];
  const matches = facets.flatMap((facet) => {
    const name = searchText(facet.name);
    if (!name.includes(needle)) return [];
    const rank = name === needle ? 0 : name.startsWith(needle) ? 1 : 2;
    return [{ facet, rank }];
  });
  return matches
    .sort((a, b) => a.rank - b.rank || b.facet.count - a.facet.count || compareNames(a.facet, b.facet))
    .slice(0, FACET_SEARCH_LIMIT)
    .map(({ facet }) => facet);
}
