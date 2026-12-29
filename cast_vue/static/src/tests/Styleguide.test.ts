import { afterEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import Styleguide from "@/components/Styleguide.vue";

const payload = {
  styleguide_url: "/cast/styleguide/", theme_choices: [{ slug: "vue", name: "Vue.js" }, { slug: "plain", name: "Plain" }],
  active_theme: "vue", active_label: "Vue.js", warning: null, query_params: [], media_post_slug: "media",
};
const post = (title: string) => ({
  id: 1, title, visible_date: "2024-03-02T10:00:00Z", meta: { html_url: "/blog/post/" },
  html_overview: "<p>Overview</p>", html_detail: "<p>Detail</p>",
});

function setUp(answer: (url: URL) => Response) {
  document.body.innerHTML = `<script id="vue-configuration" type="application/json" data-wagtail-api-pages-url="/api/pages/">{}</script>
    <script id="cast-vue-styleguide-data" type="application/json">${JSON.stringify(payload)}</script>`;
  vi.stubGlobal("fetch", vi.fn(async (url: URL) => answer(url)));
  return mount(Styleguide);
}
const json = (items: unknown[]) => new Response(JSON.stringify({ items }), { headers: { "Content-Type": "application/json" } });
afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = ""; });

test("shows the samples of the demo data and the themes to choose from", async () => {
  const wrapper = setUp((url) => json([post(url.searchParams.get("slug") === "media" ? "Media post" : "Listed post")]));
  await flushPromises();
  expect(wrapper.text()).toContain("Theme: Vue.js");
  expect(wrapper.findAll("#styleguide-theme option").map((option) => option.text())).toEqual(["Vue.js", "Plain"]);
  expect(wrapper.get("#post-list .cv-entry__title a").text()).toBe("Listed post");
  expect(wrapper.get("#content-blocks .cv-post__title").text()).toBe("Media post");
  expect(wrapper.get("#content-blocks .cv-post__body").html()).toContain("<p>Detail</p>");
  // Every section link has its section.
  for (const link of wrapper.findAll(".cast-styleguide-nav a")) expect(wrapper.find(link.attributes("href")!).exists()).toBe(true);
  wrapper.unmount();
});

test("says so when the samples cannot be loaded", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const wrapper = setUp(() => new Response("no", { status: 500 }));
  await flushPromises();
  expect(wrapper.findAll('[role="alert"]').map((alert) => alert.text())).toEqual(["Could not load the posts.", "Could not load the sample post."]);
  error.mockRestore();
  wrapper.unmount();
});
