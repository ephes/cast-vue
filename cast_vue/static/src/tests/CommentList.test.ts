import { afterEach, expect, test, describe, vi } from "vitest";
import { flushPromises, mount } from '@vue/test-utils'
import CommentList, { HELD_NOTICE } from "@/components/CommentList.vue";
import { Comment, CommentMeta } from "@/components/types";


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

  const post = async (wrapper: ReturnType<typeof mount>, response: object) => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => response })));
    const complete = vi.fn();
    (wrapper.vm as any).submitComment(draft, complete);
    await flushPromises();
    return complete;
  };

  test.each([
    ["awaiting_approval for every commenter", { success: true, awaiting_approval: true }],
    ["is_moderated for staff", { success: true, is_moderated: true }],
  ])("shows the approval notice for %s", async (_label, response) => {
    const wrapper = mount(CommentList, { props: { comments: [], commentMeta: meta } });
    const complete = await post(wrapper, response);

    expect(complete).toHaveBeenCalledWith();
    const status = wrapper.find('[role="status"]');
    expect(status.exists()).toBe(true);
    expect(status.text()).toBe(HELD_NOTICE);
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(wrapper.emitted("comment-posted")).toHaveLength(1);
  });

  test("a published comment shows no approval notice, and the next submission clears it", async () => {
    const wrapper = mount(CommentList, { props: { comments: [], commentMeta: meta } });
    await post(wrapper, { success: true, awaiting_approval: true });
    expect(wrapper.find('[role="status"]').exists()).toBe(true);

    await post(wrapper, { success: true, awaiting_approval: false });
    expect(wrapper.find('[role="status"]').exists()).toBe(false);
  });

  test("another post does not inherit the approval notice", async () => {
    const wrapper = mount(CommentList, { props: { comments: [], commentMeta: meta } });
    await post(wrapper, { success: true, awaiting_approval: true });
    await wrapper.setProps({ commentMeta: { ...meta, object_pk: "2" } });
    expect(wrapper.find('[role="status"]').exists()).toBe(false);
  });
});
