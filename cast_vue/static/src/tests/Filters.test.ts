import { describe, expect, test } from 'vitest';
import { searchFacets } from '@/helpers/filters';

const facet = (slug: string, count = 1, name = slug) => ({ slug, name, count });

describe('facet discovery', () => {
  test('search matches anywhere across case and accents and caps the results', () => {
    const catalog = [
      ...Array.from({ length: 21 }, (_, index) => facet(`tag-${index}`, 3, `Déjà vu ${index}`)),
      facet('unrelated'),
    ].sort((a, b) => a.name.localeCompare(b.name));
    expect(searchFacets(catalog, '  EJA V ')).toEqual(catalog.slice(0, 20));
    expect(searchFacets(catalog, 'déjà vu 20')).toEqual([facet('tag-20', 3, 'Déjà vu 20')]);
    expect(searchFacets(catalog, '  ')).toEqual([]);
    expect(searchFacets(catalog, 'missing')).toEqual([]);
  });

  test('ranks exact and prefix matches before more frequent substring matches', () => {
    const catalog = [
      facet('cpython', 99, 'CPython'), facet('europython', 21, 'EuroPython'),
      facet('python-tools', 4, 'Python Tools'), facet('python-ai', 4, 'Python AI'),
      facet('python', 1, 'Pýthon'), facet('python-news', 5, 'Python News'),
    ];
    expect(searchFacets(catalog, ' PYTHON ').map(({ slug }) => slug)).toEqual([
      'python', 'python-news', 'python-ai', 'python-tools', 'cpython', 'europython',
    ]);
  });
});
