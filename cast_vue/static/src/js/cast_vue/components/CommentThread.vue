<template>
  <comment-list
    :comments="shownComments"
    :comment-meta="meta"
    :refresh-security="refreshSecurity"
    @comment-posted="reload"
  />
</template>

<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import CommentList from './CommentList.vue';
import { fetchJson } from '../helpers/fetchJson';
import type { Comment, CommentMeta, CommentSecurityData, Post, PostsFromApi } from './types';

// Takes over the comments Django rendered: same markup, plus replying and
// sending. After a comment was sent, the thread is read again from the API.
const props = defineProps<{ comments: Comment[]; commentMeta: CommentMeta; apiUrl: string }>();

const shownComments = shallowRef(props.comments);
const security = ref<CommentSecurityData>();
const meta = computed(() => ({ ...props.commentMeta, ...security.value }));

async function fetchPost(): Promise<Post | undefined> {
  const url = new URL(props.apiUrl, window.location.href);
  const posts = await fetchJson(url, { cache: 'reload' }) as PostsFromApi;
  return posts.items?.[0];
}

async function refreshSecurity(): Promise<CommentSecurityData | undefined> {
  return (await fetchPost())?.comments_security_data;
}

async function reload(): Promise<void> {
  // Django wrote the heading with the number (comments.html). By the time of the answer the page may be another.
  const title = document.getElementById('cv-comments-title');
  try {
    const post = await fetchPost();
    if (!post || !Array.isArray(post.comments)) return;
    shownComments.value = post.comments;
    const count = post.comments.length;
    if (title) title.textContent = title.textContent!.replace(/\s*\(\d+\)\s*$/, '') + (count > 0 ? ` (${count})` : '');
    if (post.comments_security_data?.security_hash) security.value = post.comments_security_data;
  } catch (cause) {
    // The comment is saved; it shows with the next page load.
    console.error('cast-vue: could not reload the comments', cause);
  }
}
</script>
