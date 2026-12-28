<template>
  <section class="cast-styleguide cv-styleguide">
    <header class="cast-styleguide-header">
      <div class="cast-styleguide-heading">
        <h1>Styleguide</h1>
        <p v-if="styleguideData">
          Theme: {{ styleguideData.active_label || styleguideData.active_theme }}
        </p>
      </div>
      <form
        v-if="styleguideData"
        class="cast-styleguide-theme-switcher cv-theme-select"
        @submit.prevent="switchTheme"
      >
        <label class="cv-label" for="styleguide-theme">Theme</label>
        <span class="cv-select-wrap">
          <select id="styleguide-theme" v-model="selectedTheme" class="cv-select" @change="switchTheme">
            <option v-for="choice in styleguideData.theme_choices" :key="choice.slug" :value="choice.slug">
              {{ choice.name }}
            </option>
          </select>
          <cv-icon name="down" />
        </span>
        <button type="submit" class="cv-button cv-button--small">Switch</button>
      </form>
      <p v-if="styleguideData?.warning" class="cast-styleguide-warning">{{ styleguideData.warning }}</p>
    </header>

    <nav class="cast-styleguide-nav">
      <a href="#typography">Typography</a>
      <a href="#buttons">Buttons &amp; links</a>
      <a href="#forms">Forms</a>
      <a href="#post-list">Post list</a>
      <a href="#content-blocks">Content blocks</a>
      <a href="#errors">Errors</a>
    </nav>

    <div class="cast-styleguide-content">
      <section id="typography">
        <h2>Typography</h2>
        <div class="cv-prose">
          <p><strong>Lead:</strong> Sample paragraph text for layout preview.</p>
          <p>
            Body text with
            <a href="#">inline link</a>,
            <strong>emphasis</strong>,
            <em>italics</em>,
            <code>code</code>.
          </p>
          <ul>
            <li>Unordered list item</li>
            <li>Another list item</li>
          </ul>
          <ol>
            <li>Ordered list item</li>
            <li>Second ordered item</li>
          </ol>
          <blockquote>
            <p>Blockquote sample for editorial layouts.</p>
            <cite>Attribution</cite>
          </blockquote>
        </div>
      </section>

      <section id="buttons">
        <h2>Buttons &amp; links</h2>
        <p class="cast-styleguide-row">
          <a href="#">Primary link</a>
          <button type="button" class="cv-button">Button</button>
          <button type="button" class="cv-button cv-button--primary">Primary button</button>
          <button type="button" class="cv-button" disabled>Disabled</button>
        </p>
      </section>

      <section id="forms">
        <h2>Forms</h2>
        <form class="cv-search" role="search" @submit.prevent>
          <label class="cv-sr-only" for="styleguide-search">Search posts</label>
          <input id="styleguide-search" class="cv-input" type="search" placeholder="Search posts">
          <button class="cv-search__button" type="submit" aria-label="Search posts"><cv-icon name="search" /></button>
        </form>
        <div class="cv-comments"><comment-form /></div>
      </section>

      <section id="post-list">
        <h2>Post list</h2>
        <p v-if="listState === 'loading'" role="status">Loading data...</p>
        <p v-else-if="listState === 'error'" class="cv-form-error" role="alert">Could not load the posts.</p>
        <ol v-else class="cv-stream" role="list">
          <li v-for="post in posts" :key="post.id" class="cv-stream__item">
            <article class="cv-entry">
              <header class="cv-entry__header">
                <p class="cv-entry__meta"><time :datetime="post.visible_date">{{ dateLabel(post.visible_date) }}</time></p>
                <h3 class="cv-entry__title"><a :href="post.meta.html_url">{{ post.title }}</a></h3>
              </header>
              <div class="cv-entry__body cv-prose" v-html="post.html_overview"></div>
            </article>
          </li>
          <li v-if="posts.length === 0" class="cv-empty"><strong>No posts found.</strong></li>
        </ol>
      </section>

      <section id="content-blocks">
        <h2>Content blocks</h2>
        <p v-if="detailState === 'loading'" role="status">Loading post...</p>
        <p v-else-if="detailState === 'error'" class="cv-form-error" role="alert">Could not load the sample post.</p>
        <article v-else-if="detailPost" class="cv-post">
          <h3 class="cv-post__title">{{ detailPost.title }}</h3>
          <div ref="detailBody" class="cv-post__body cv-prose" v-html="detailPost.html_detail"></div>
        </article>
      </section>

      <section id="errors">
        <h2>Error pages</h2>
        <div>
          <h3>Bad Request</h3>
          <p>Bad request! Something in your request was just not right.</p>
        </div>
        <div>
          <h3>Permission Denied</h3>
          <p>Authorization failed.</p>
        </div>
        <div>
          <h3>Page not found</h3>
          <p>This is not the page you were looking for.</p>
        </div>
        <div>
          <h3>Server Error</h3>
          <p>Ooops!!! 500 — looks like something went wrong.</p>
        </div>
      </section>
    </div>
  </section>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import AudioPlayer from './AudioPlayer.vue';
import CommentForm from './CommentForm.vue';
import CvIcon from './CvIcon.vue';
import { fetchJson } from '../helpers/fetchJson';
import { mountIslands, unmountIslands } from '../helpers/islands';
import type { Post, PostsFromApi } from './types';

// django-cast's styleguide page (cast/vue/styleguide/index.html) brings only a
// mount point and this data; the samples come from the pages API.
interface StyleguidePayload {
  styleguide_url: string;
  theme_choices: { slug: string; name: string }[];
  active_theme: string;
  active_label: string;
  warning: string | null;
  query_params: [string, string][];
  media_post_slug: string;
}
type LoadState = 'loading' | 'ready' | 'error';

function readPayload(): StyleguidePayload | null {
  try {
    return JSON.parse(document.getElementById('cast-vue-styleguide-data')?.textContent || 'null');
  } catch {
    return null;
  }
}

const styleguideData = readPayload();
const apiUrl = document.getElementById('vue-configuration')?.dataset.wagtailApiPagesUrl ?? '';
const selectedTheme = ref(styleguideData?.active_theme ?? 'vue');
const posts = ref<Post[]>([]);
const detailPost = ref<Post>();
const listState = ref<LoadState>('loading');
const detailState = ref<LoadState>('loading');
const detailBody = ref<HTMLElement>();

async function fetchPosts(params: Record<string, string>): Promise<Post[]> {
  const url = new URL(apiUrl, window.location.href);
  const all = { type: 'cast.Post', render_for_feed: 'false', theme: 'vue', ...params };
  Object.entries(all).forEach(([name, value]) => url.searchParams.set(name, value));
  return ((await fetchJson(url)) as PostsFromApi).items ?? [];
}

async function loadList() {
  try {
    posts.value = await fetchPosts({ fields: 'html_overview,visible_date', limit: '5', order: '-visible_date', use_post_filter: 'true' });
    listState.value = 'ready';
  } catch (cause) {
    console.error('Error fetching styleguide list data: ', cause);
    listState.value = 'error';
  }
}

async function loadDetail() {
  const slug = styleguideData?.media_post_slug;
  try {
    detailPost.value = slug ? (await fetchPosts({ fields: 'html_detail,visible_date', slug }))[0] : undefined;
    detailState.value = 'ready';
    await nextTick();
    if (detailBody.value) mountIslands({ player: AudioPlayer }, detailBody.value);
  } catch (cause) {
    console.error('Error fetching styleguide detail post: ', cause);
    detailState.value = 'error';
  }
}

const dateLabel = (value: string) => new Date(value).toLocaleDateString(document.documentElement.lang || undefined, { dateStyle: 'medium' });

function switchTheme() {
  if (!styleguideData) return;
  const url = new URL(styleguideData.styleguide_url || window.location.pathname, window.location.origin);
  for (const [key, value] of styleguideData.query_params || []) url.searchParams.append(key, value);
  url.searchParams.set('theme', selectedTheme.value);
  window.location.assign(url.toString());
}

onMounted(() => { void loadList(); void loadDetail(); });
onBeforeUnmount(() => { if (detailBody.value) unmountIslands(detailBody.value); });
</script>
