import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, expect, test, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

const { store, config } = vi.hoisted(() => ({
  store: { fetchJson: vi.fn(), setSlugToId: vi.fn() },
  config: {
    postListUrl: new URL('http://localhost/posts'),
    blogDetailUrl: new URL('http://localhost/blog'),
    apiFacetCountsUrl: new URL('http://localhost/facets'),
    paginationPageSize: 10,
    dateRangeEnabled: true,
    styleguideData: null as Record<string, unknown> | null,
  },
}));

vi.mock('@/stores/dataStore', () => ({ useDataStore: () => store }));
vi.mock('@/config', () => ({ default: config }));

afterEach(() => {
  config.styleguideData = null;
  store.fetchJson.mockReset();
});

// What django-cast's styleguide view hands the Vue theme (synthetic values).
const styleguidePayload = (overrides: Record<string, unknown> = {}) => ({
  styleguide_url: '/cast/styleguide/',
  theme_choices: [{ slug: 'plain', name: 'Plain' }, { slug: 'vue', name: 'Cast Vue' }],
  active_theme: 'vue',
  active_label: 'Cast Vue',
  warning: null,
  query_params: [['preview', 'synthetic']],
  media_post_slug: '',
  ...overrides,
});

const emptyApi = async (url: URL) => {
  if (url.pathname === '/facets') return { facet_counts: {} };
  return url.pathname === '/posts' ? { items: [], meta: { total_count: 0 } } : {};
};

async function mountStyleguide(path: string, stubs: Record<string, boolean> = { PostList: true, PostItem: true }) {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: Styleguide }] });
  await router.push(path);
  const wrapper = mount(Styleguide, { global: { plugins: [router], stubs } });
  await flushPromises();
  return { router, wrapper };
}

import FilterForm from '@/components/FilterForm.vue';
import Styleguide from '@/components/Styleguide.vue';

test('the styleguide keeps the complete catalog and the applied archive selection', async () => {
  store.fetchJson.mockImplementation(async (url: URL) => {
    if (url.pathname === '/facets') {
      return { facet_counts: { date_facets: [{ slug: '2026-11', name: '2026-11', count: 2 }] } };
    }
    return url.pathname === '/posts' ? { items: [], meta: { total_count: 2 } } : {};
  });
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: Styleguide }] });
  await router.push('/?theme=vue&page=2');
  const wrapper = mount(Styleguide, { global: { plugins: [router], stubs: { PostList: true, PostItem: true } } });
  await flushPromises();

  await wrapper.get('.cv-archive__years button').trigger('click');
  await flushPromises();
  expect(wrapper.findComponent(FilterForm).props('form')).toMatchObject({
    date_after: '2026-01-01', date_before: '2026-12-31', page: 1,
  });

  await wrapper.get('.cv-archive__months button').trigger('click');
  await flushPromises();
  expect(router.currentRoute.value.query).toMatchObject({ date_facets: '2026-11', theme: 'vue', page: '1' });
  const responseUrls = store.fetchJson.mock.calls.map(([url]) => new URL(url));
  expect(responseUrls.filter((url) => url.pathname === '/facets').every((url) => url.search === '')).toBe(true);
  expect(responseUrls.at(-1)?.searchParams.get('offset')).toBe('0');
  wrapper.unmount();
});

test('the styleguide sends the default API order when switching back to Newest first', async () => {
  const postOrders: (string | null)[] = [];
  store.fetchJson.mockImplementation(async (url: URL) => {
    if (url.pathname === '/posts') {
      postOrders.push(url.searchParams.get('order'));
      return { items: [], meta: { total_count: 2 } };
    }
    return url.pathname === '/facets' ? { facet_counts: {} } : {};
  });
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: Styleguide }] });
  await router.push('/?theme=vue&order=title');
  const wrapper = mount(Styleguide, { global: { plugins: [router], stubs: { PostList: true, PostItem: true } } });
  await flushPromises();

  await wrapper.get('#id_o').setValue('');
  await flushPromises();

  expect(postOrders).toEqual(['title', '-visible_date']);
  expect(router.currentRoute.value.query).toEqual({ theme: 'vue', page: '1' });
  wrapper.unmount();
});

test('every section link of the styleguide has a target on the page', async () => {
  store.fetchJson.mockImplementation(emptyApi);
  const { wrapper } = await mountStyleguide('/?theme=vue');

  const targets = wrapper.findAll('.cast-styleguide-nav a').map((link) => link.attributes('href'));
  expect(targets).toHaveLength(6);
  for (const target of targets) {
    expect(target).toMatch(/^#[a-z-]+$/);
    expect(wrapper.find(`.cast-styleguide-content ${target}`).exists()).toBe(true);
  }
  wrapper.unmount();
});

test('the theme choice reloads the styleguide with the server query and the chosen theme', async () => {
  config.styleguideData = styleguidePayload();
  store.fetchJson.mockImplementation(emptyApi);
  const assign = vi.fn();
  const original = Object.getOwnPropertyDescriptor(window, 'location')!;
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { origin: 'http://localhost', pathname: '/cast/styleguide/', assign },
  });
  try {
    const { wrapper } = await mountStyleguide('/?theme=vue');
    expect(wrapper.get('.cast-styleguide-heading p').text()).toBe('Theme: Cast Vue');
    expect(wrapper.find('.cast-styleguide-warning').exists()).toBe(false);
    const select = wrapper.get<HTMLSelectElement>('#styleguide-theme');
    expect(select.element.value).toBe('vue');
    expect(wrapper.findAll('#styleguide-theme option').map((option) => option.text())).toEqual(['Plain', 'Cast Vue']);
    const postsUrl = store.fetchJson.mock.calls.map(([url]) => new URL(url)).find((url) => url.pathname === '/posts');
    expect(postsUrl?.searchParams.get('template_base_dir')).toBe('vue');

    await select.setValue('plain');
    expect(assign).toHaveBeenCalledTimes(1);
    const target = new URL(assign.mock.calls[0][0]);
    expect(target.pathname).toBe('/cast/styleguide/');
    expect(target.search).toBe('?preview=synthetic&theme=plain');

    await wrapper.get('.cast-styleguide-theme-switcher').trigger('submit');
    expect(assign).toHaveBeenCalledTimes(2);
    wrapper.unmount();
  } finally {
    Object.defineProperty(window, 'location', original);
  }
});

test('the styleguide shows a fallback warning from the server', async () => {
  config.styleguideData = styleguidePayload({ warning: 'Theme "missing" has no styleguide.' });
  store.fetchJson.mockImplementation(emptyApi);
  const { wrapper } = await mountStyleguide('/?theme=missing');

  expect(wrapper.get('.cast-styleguide-warning').text()).toBe('Theme "missing" has no styleguide.');
  wrapper.unmount();
});

test('an empty post list shows the empty state and a single page', async () => {
  store.fetchJson.mockImplementation(emptyApi);
  const { wrapper } = await mountStyleguide('/?theme=vue', { PostItem: true });

  const empty = wrapper.get('#post-list .cv-empty');
  expect(empty.text()).toBe('No posts found.');
  expect(wrapper.find('#post-list .cv-post-list').exists()).toBe(false);
  expect(wrapper.get('#post-list .cv-pagination__status').text()).toBe('Page 1 of 1');
  expect(wrapper.findAll('#post-list .cv-pagination > button').every((button) => button.attributes('disabled') !== undefined)).toBe(true);
  wrapper.unmount();
});

test('an empty filtered post list suggests changing the filters', async () => {
  store.fetchJson.mockImplementation(emptyApi);
  const { wrapper } = await mountStyleguide('/?theme=vue&search=synthetic-nothing', { PostItem: true });

  const empty = wrapper.get('#post-list .cv-empty');
  expect(empty.get('strong').text()).toBe('No posts found.');
  expect(empty.get('span').text()).toBe('Try a different search or remove a filter.');
  wrapper.unmount();
});

test('a failed refresh does not keep an earlier empty state for the new filters', async () => {
  store.fetchJson.mockImplementation(emptyApi);
  const { wrapper } = await mountStyleguide('/?theme=vue&search=synthetic-nothing', { PostItem: true });
  expect(wrapper.find('#post-list .cv-empty').exists()).toBe(true);

  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    store.fetchJson.mockImplementation(async (url: URL) => {
      if (url.pathname === '/posts') throw new Error('synthetic outage');
      return emptyApi(url);
    });
    await wrapper.getComponent(FilterForm).vm.$emit('submit-filter-form', { search: '' });
    await flushPromises();

    expect(wrapper.find('#post-list .cv-empty').exists()).toBe(false);
    expect(consoleError).toHaveBeenCalled();
  } finally {
    consoleError.mockRestore();
  }
  wrapper.unmount();
});

test('an older list request that fails late cannot hide the latest empty state', async () => {
  store.fetchJson.mockImplementation(emptyApi);
  const { wrapper } = await mountStyleguide('/?theme=vue', { PostItem: true });

  let rejectOlder!: (error: Error) => void;
  store.fetchJson.mockImplementation(async (url: URL) => {
    if (url.pathname === '/posts' && url.searchParams.get('search') === 'older') {
      return new Promise((_resolve, reject) => { rejectOlder = reject; });
    }
    return emptyApi(url);
  });
  const filterForm = wrapper.getComponent(FilterForm);
  filterForm.vm.$emit('submit-filter-form', { search: 'older' });
  await flushPromises();
  filterForm.vm.$emit('submit-filter-form', { search: 'newer' });
  await flushPromises();
  expect(wrapper.find('#post-list .cv-empty').exists()).toBe(true);

  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    rejectOlder(new Error('synthetic late failure'));
    await flushPromises();
    expect(wrapper.find('#post-list .cv-empty').exists()).toBe(true);
    expect(consoleError).not.toHaveBeenCalled();
  } finally {
    consoleError.mockRestore();
  }
  wrapper.unmount();
});

test('the filters keep the facet options when the posts request fails', async () => {
  store.fetchJson.mockImplementation(async (url: URL) => {
    if (url.pathname === '/posts') throw new Error('synthetic outage');
    if (url.pathname === '/facets') {
      return { facet_counts: { date_facets: [{ slug: '2026-11', name: '2026-11', count: 2 }] } };
    }
    return {};
  });
  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const { wrapper } = await mountStyleguide('/?theme=vue');
    expect(wrapper.findComponent(FilterForm).props('facetCounts')).toMatchObject({
      date_facets: [{ slug: '2026-11' }],
    });
    expect(wrapper.find('#post-list .cv-empty').exists()).toBe(false);
    wrapper.unmount();
  } finally {
    consoleError.mockRestore();
  }
});
