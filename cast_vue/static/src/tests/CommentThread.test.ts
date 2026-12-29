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
  document.body.innerHTML = '<h2 id="cv-comments-title">Kommentare (12)</h2>';
  const wrapper = mount(CommentThread, { props: props() });
  await send(wrapper, "New");
  expect(document.body.textContent).toBe("Kommentare (2)");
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

test("shows the text of a rejected field, not its HTML", async () => {
  const error = (text: string) => `\n<div class="invalid-feedback">\n <span><strong>${text}</strong></span>\n</div>\n`;
  const errors = { name: error("At most 50 characters."), comment: error("Use &lt;b&gt; less.") };
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ success: false, errors }))));
  const wrapper = mount(CommentThread, { props: props() });
  await send(wrapper, "Kept");
  expect(wrapper.get("[role=alert]").text())
    .toBe("Some other error occurred saving comment: Name: At most 50 characters. Comment: Use <b> less.");
  expect((wrapper.findAll("form").at(-1)!.get("textarea").element as HTMLTextAreaElement).value).toBe("Kept");
});

test("the heading has no number while the first comment waits for approval", async () => {
  document.body.innerHTML = '<h2 id="cv-comments-title">Comments</h2>';
  vi.stubGlobal("fetch", vi.fn(async (_url: URL, init: RequestInit = {}) => new Response(JSON.stringify(
    init.method === "POST" ? { success: true, awaiting_approval: true } : { items: [{ comments: [], comments_security_data: {} }] },
  ))));
  const wrapper = mount(CommentThread, { props: { ...props(), comments: [] } });
  await send(wrapper, "Held");
  expect(document.body.textContent).toBe("Comments");
});

test("a late answer leaves the heading of the next page alone", async () => {
  document.body.innerHTML = '<h2 id="cv-comments-title">Comments (2)</h2>';
  let answer!: (response: Response) => void;
  vi.stubGlobal("fetch", vi.fn(async (_url: URL, init: RequestInit = {}) => (
    init.method === "POST" ? new Response(JSON.stringify({ success: true })) : new Promise<Response>((resolve) => { answer = resolve; })
  )));
  const wrapper = mount(CommentThread, { props: props() });
  await send(wrapper, "Sent");
  wrapper.unmount();
  document.body.innerHTML = '<h2 id="cv-comments-title">Comments (7)</h2>';
  answer(new Response(JSON.stringify({ items: [{ comments: [comment(1, "First")], comments_security_data: {} }] })));
  await flushPromises();
  expect(document.body.textContent).toBe("Comments (7)");
});
