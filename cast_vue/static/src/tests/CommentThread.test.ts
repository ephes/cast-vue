import { afterEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import CommentThread from "@/components/CommentThread.vue";

const now = () => String(Math.floor(Date.now() / 1000));
const comment = (id: number, text: string, parent: number | null = null) => ({
  id, parent, user: "Reader", date: "2026-12-01T10:00:00Z", dateLabel: `label ${id}`, comment: text,
});
const props = (timestamp = now()) => ({
  comments: [comment(1, "First"), comment(2, "Answer", 1)],
  commentMeta: {
    content_type: "cast.post", object_pk: "4", timestamp, security_hash: "page",
    postCommentUrl: "/comments/post/", csrfToken: "", commentsAreEnabled: true,
  },
  apiUrl: "/api/pages/?slug=post",
});

afterEach(() => vi.unstubAllGlobals());

async function send(wrapper: ReturnType<typeof mount>, text: string) {
  const form = wrapper.findAll("form").at(-1)!;
  const inputs = form.findAll("input");
  await inputs[0].setValue("Me");
  await form.get("textarea").setValue(text);
  await form.get("button").trigger("click");
  await flushPromises();
}

test("shows the page's comments with the date Django wrote, without a request", () => {
  vi.stubGlobal("fetch", vi.fn());
  const wrapper = mount(CommentThread, { props: props() });
  expect(wrapper.findAll(".cv-comment__body").map((body) => body.text())).toEqual(["First", "Answer"]);
  expect(wrapper.find("time").text()).toBe("label 1");
  expect(fetch).not.toHaveBeenCalled();
});

test("reads the thread again after a comment was sent", async () => {
  const requests: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: URL, init: RequestInit = {}) => {
    requests.push(`${init.method ?? "GET"} ${new URL(url, location.href).pathname}`);
    if (init.method === "POST") return new Response(JSON.stringify({ success: true }));
    return new Response(JSON.stringify({ items: [{ comments: [comment(1, "First"), comment(3, "New")], comments_security_data: {} }] }));
  }));
  const wrapper = mount(CommentThread, { props: props() });
  await send(wrapper, "New");
  expect(requests).toEqual(["POST /comments/post/", "GET /api/pages/"]);
  expect(wrapper.findAll(".cv-comment__body").map((body) => body.text())).toEqual(["First", "New"]);
});

test("renews the signature of a page that is older than an hour", async () => {
  let body = "";
  vi.stubGlobal("fetch", vi.fn(async (_url: URL, init: RequestInit = {}) => {
    if (init.method === "POST") { body = String(init.body); return new Response(JSON.stringify({ success: true })); }
    const security = { content_type: "cast.post", object_pk: "4", timestamp: now(), security_hash: "fresh" };
    return new Response(JSON.stringify({ items: [{ comments: [], comments_security_data: security }] }));
  }));
  const wrapper = mount(CommentThread, { props: props("1000") });
  await send(wrapper, "Late");
  expect(body).toContain("security_hash=fresh");
});
