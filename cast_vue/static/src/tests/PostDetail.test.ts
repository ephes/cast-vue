import { describe, test, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";

const mocks = vi.hoisted(() => {
  const fetchJson = vi.fn();
  return {
    fetchJson,
    fetchUncached: vi.fn(),
    dataStore: {
      slugToPost: {},
      fetchJson,
    },
  };
});

vi.mock("@/config", () => ({
  default: {
    pageType: "cast.Episode",
    postSlug: "test-episode",
    postListUrl: new URL("http://localhost:8000/api/v2/pages/?child_of=1"),
  },
}));

vi.mock("vue-router", () => ({
  useRoute: () => ({
    params: {
      slug: "test-episode",
    },
  }),
}));

vi.mock("@/stores/dataStore", () => ({
  useDataStore: () => mocks.dataStore,
}));

vi.mock("@/helpers/fetchJson", () => ({ fetchJson: mocks.fetchUncached }));

import PostDetail from "@/components/PostDetail.vue";

const apiPost = {
  id: 1,
  title: "Test Episode",
  visible_date: "2026-01-25",
  html_overview: "<p>overview</p>",
  html_detail: '<section class="episode-contributors">contributors</section>',
  comments_are_enabled: false,
  comments: [],
  comments_security_data: {
    content_type: "cast.episode",
    object_pk: "1",
    timestamp: "0",
    security_hash: "hash",
  },
  podlove_players: [],
  meta: {
    type: "cast.Episode",
    detail_url: "/episodes/test-episode/",
    html_url: "/episodes/test-episode/",
    slug: "test-episode",
    first_published_at: "2026-01-25",
  },
};

describe("PostDetail.vue", () => {
  beforeEach(() => {
    mocks.fetchJson.mockReset();
    mocks.dataStore.slugToPost = {};
    mocks.fetchJson.mockResolvedValue({ items: [apiPost] });
  });

  test("requests detail HTML outside feed mode so contributors are included", async () => {
    mount(PostDetail, {
      global: {
        stubs: {
          PreviewLink: {
            template: "<a><slot /></a>",
          },
          "post-item": {
            template: "<article></article>",
            props: ["post", "detail"],
          },
        },
      },
    });

    await flushPromises();

    expect(mocks.fetchJson).toHaveBeenCalledTimes(1);
    const url = mocks.fetchJson.mock.calls[0][0] as URL;
    expect(url.searchParams.get("slug")).toBe("test-episode");
    expect(url.searchParams.get("fields")).toContain("html_detail");
    expect(url.searchParams.get("render_for_feed")).toBe("false");
  });

  test.each([
    ["the session started on the list", { pageType: "", postSlug: "" }],
    ["the page was loaded for another post", { pageType: "cast.Post", postSlug: "written-post" }],
  ])("looks up the page type first when %s, so an episode is read as an episode", async (_label, page) => {
    const config = (await import("@/config")).default as { pageType: string; postSlug: string };
    const { pageType, postSlug } = config;
    Object.assign(config, page);
    mocks.fetchJson.mockImplementation(async (url: URL) => ({ items: [url.searchParams.get("fields") ? apiPost : { id: 1, title: "Test Episode", meta: { type: "cast.Episode", slug: "test-episode" } }] }));
    try {
      mount(PostDetail, { global: { stubs: { PreviewLink: { template: "<a><slot /></a>" }, "post-item": { template: "<article></article>", props: ["post", "detail"] } } } });
      await flushPromises();
      const [lookup, detail] = mocks.fetchJson.mock.calls.map((call) => call[0] as URL);
      expect(mocks.fetchJson).toHaveBeenCalledTimes(2);
      expect(lookup.searchParams.get("type")).toBe("cast.Post");
      expect(lookup.searchParams.get("fields")).toBeNull();
      expect(detail.searchParams.get("type")).toBe("cast.Episode");
      expect(detail.searchParams.get("fields")).toContain("comments_security_data");
    } finally {
      Object.assign(config, { pageType, postSlug });
    }
  });

  test("gives the comments a new signature of the displayed post without reloading it", async () => {
    const wrapper = mount(PostDetail, { global: { stubs: { PreviewLink: { template: "<a><slot /></a>" }, "post-item": { name: "post-item", template: "<article></article>", props: ["post", "detail", "refreshSecurity"] } } } });
    await flushPromises();
    const fresh = { ...apiPost.comments_security_data, timestamp: "7300", security_hash: "fresh" };
    mocks.fetchUncached.mockResolvedValue({ items: [{ ...apiPost, title: "Changed", comments_security_data: fresh }] });
    const item = wrapper.getComponent({ name: "post-item" });

    expect(await item.props("refreshSecurity")()).toEqual(fresh);
    // The answer never reaches the shared store, not even after leaving the post.
    expect(mocks.fetchJson).toHaveBeenCalledTimes(1);
    expect((mocks.fetchUncached.mock.calls[0][0] as URL).href).toBe((mocks.fetchJson.mock.calls[0][0] as URL).href);
    expect(item.props("post").title).toBe("Test Episode");
  });
});
