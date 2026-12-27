import { afterEach, expect, test, describe, vi } from "vitest";
import { flushPromises, mount } from '@vue/test-utils'
import CommentList from "@/components/CommentList.vue";
import { Comment, CommentMeta } from "@/components/types";

const HELD_NOTICE = "Thank you. Your comment appears once it has been approved.";
const NOT_PUBLIC_NOTICE = "Your comment was saved but is not public.";


describe("CommentList.vue", () => {
  test("renders comment list", () => {
    const comments: Comment[] = [
      {
        id: 1,
        parent: null,
        user: "User1",
        date: "2023-05-26",
        comment: "Hello World",
      },
      {
        id: 2,
        parent: 1,
        user: "User2",
        date: "2023-05-27",
        comment: "Hello back",
      },
    ];

    const commentMeta: CommentMeta = {
      content_type: "cast.post",
      object_pk: "1",
      timestamp: "1685519465",
      security_hash: "fea323148dc8d5886db3e30c1f4714f35b130073",
      csrfToken: "ELgJPDvW24T0u7NGr4i9z8nyKIFNThd4Y6PNyPUEhKv1N5CMAPdQxrk2IF5mYdKL",
      postCommentUrl: new URL("http://localhost:8000/show/comments/post/ajax/"),
      commentsAreEnabled: true,
    }

    expect(CommentList).toBeTruthy()

    const wrapper = mount(CommentList, {
      props: {
        comments: comments,
        commentMeta,
      },
    })

    expect(wrapper.findAllComponents({ name: "CommentItem" })).toHaveLength(2);
  });
});

describe("CommentList.vue held comments", () => {
  const meta: CommentMeta = {
    content_type: "cast.post",
    object_pk: "1",
    timestamp: "0",
    security_hash: "synthetic-hash",
    csrfToken: "synthetic-csrf",
    postCommentUrl: new URL("/comments", window.location.href),
    commentsAreEnabled: true,
  };
  const draft = { comment: "Synthetic comment", name: "Reader", email: "", title: "", parent: "" };
  afterEach(() => vi.unstubAllGlobals());

  const status = (wrapper: ReturnType<typeof mount>) => wrapper.get('[role="status"]').text();

  const post = async (wrapper: ReturnType<typeof mount>, response: object) => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => response })));
    const complete = vi.fn();
    (wrapper.vm as any).submitComment(draft, complete);
    await flushPromises();
    return complete;
  };

  test("the status region is mounted and empty before anything was sent", () => {
    const wrapper = mount(CommentList, { props: { comments: [], commentMeta: meta } });
    expect(status(wrapper)).toBe("");
  });

  test.each([
    ["awaiting_approval for every commenter", { success: true, awaiting_approval: true }, HELD_NOTICE],
    ["awaiting_approval with is_moderated for staff", { success: true, awaiting_approval: true, is_moderated: true }, HELD_NOTICE],
    ["is_moderated alone, which also marks spam", { success: true, is_moderated: true }, NOT_PUBLIC_NOTICE],
  ])("notice for %s", async (_label, response, notice) => {
    const wrapper = mount(CommentList, { props: { comments: [], commentMeta: meta } });
    const complete = await post(wrapper, response);

    expect(complete).toHaveBeenCalledWith();
    expect(status(wrapper)).toBe(notice);
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(wrapper.emitted("comment-posted")).toHaveLength(1);
  });

  test("a published comment shows no notice, and the next submission clears it", async () => {
    const wrapper = mount(CommentList, { props: { comments: [], commentMeta: meta } });
    await post(wrapper, { success: true, awaiting_approval: true });
    expect(status(wrapper)).toBe(HELD_NOTICE);

    await post(wrapper, { success: true, awaiting_approval: false });
    expect(status(wrapper)).toBe("");
  });

  test("a late response of an earlier submission does not set the notice", async () => {
    const resolvers: Array<(response: any) => void> = [];
    vi.stubGlobal("fetch", vi.fn(() => new Promise(resolve => { resolvers.push(resolve); })));
    const wrapper = mount(CommentList, { props: { comments: [], commentMeta: meta } });
    const first = vi.fn();
    const second = vi.fn();
    (wrapper.vm as any).submitComment(draft, first);
    (wrapper.vm as any).submitComment({ ...draft, parent: "7" }, second);

    resolvers[1]({ ok: true, json: async () => ({ success: true }) });
    await flushPromises();
    resolvers[0]({ ok: true, json: async () => ({ success: true, awaiting_approval: true }) });
    await flushPromises();

    expect(first).toHaveBeenCalledWith();
    expect(second).toHaveBeenCalledWith();
    expect(status(wrapper)).toBe("");
  });

  test("another post does not inherit the notice", async () => {
    const wrapper = mount(CommentList, { props: { comments: [], commentMeta: meta } });
    await post(wrapper, { success: true, awaiting_approval: true });
    await wrapper.setProps({ commentMeta: { ...meta, object_pk: "2" } });
    expect(status(wrapper)).toBe("");
  });
});

describe("CommentList.vue signature age", () => {
  const now = Math.floor(Date.now() / 1000);
  const meta = (age: number): CommentMeta => ({
    content_type: "cast.episode",
    object_pk: "90",
    timestamp: String(now - age),
    security_hash: "loaded",
    csrfToken: "synthetic-csrf",
    postCommentUrl: new URL("/comments", window.location.href),
    commentsAreEnabled: true,
  });
  const fresh = { content_type: "cast.episode", object_pk: "90", timestamp: String(now), security_hash: "fresh" };
  const draft = { comment: "Synthetic comment", name: "Reader", email: "", title: "", parent: "" };
  afterEach(() => vi.unstubAllGlobals());

  test.each([
    ["a recent signature is sent as it is", 60, async () => fresh, "loaded", 0],
    ["an old signature is renewed first", 7300, async () => fresh, "fresh", 1],
    ["a signature for another post is not used", 7300, async () => ({ ...fresh, object_pk: "91" }), "loaded", 1],
    ["a failed renewal still sends the comment", 7300, async () => { throw new Error("offline"); }, "loaded", 1],
  ])("%s", async (_label, age, renew, hash, renewals) => {
    const fetch = vi.fn(async (_url: URL, _init: RequestInit) => ({ ok: true, json: async () => ({ success: true }) }));
    vi.stubGlobal("fetch", fetch);
    const refreshSecurity = vi.fn(renew);
    const commentMeta = meta(age);
    const wrapper = mount(CommentList, { props: { comments: [], commentMeta, refreshSecurity } });
    const complete = vi.fn();
    (wrapper.vm as any).submitComment(draft, complete);
    await flushPromises();

    expect(refreshSecurity).toHaveBeenCalledTimes(renewals);
    expect(fetch).toHaveBeenCalledOnce();
    const sent = fetch.mock.calls[0][1].body as URLSearchParams;
    expect(sent.get("security_hash")).toBe(hash);
    expect(sent.get("timestamp")).toBe(hash === "fresh" ? fresh.timestamp : commentMeta.timestamp);
    expect(sent.get("object_pk")).toBe("90");
    expect(sent.get("comment")).toBe("Synthetic comment");
    expect(complete).toHaveBeenCalledWith();
  });
});
