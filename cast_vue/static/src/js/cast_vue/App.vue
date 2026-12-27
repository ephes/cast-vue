<template>
  <div class="cv-app">
    <a class="cv-skip" href="#cv-main" @click.prevent="focusMain">{{ t("Skip to content") }}</a>
    <header class="cv-header">
      <div class="cv-container cv-header__inner">
        <preview-link class="cv-brand" to="/">
          <span class="cv-brand__mark" aria-hidden="true"></span>
          <span class="cv-brand__name">{{ blogTitle || t('Home') }}</span>
        </preview-link>
        <div class="cv-header__actions">
          <a v-if="subscribe" class="cv-header__subscribe cv-button" :href="subscribe.feedPageUrl">
            <cv-icon name="rss" /> {{ subscribe.isPodcast ? t('Subscribe') : t('Feeds') }}
          </a>
          <appearance-menu />
        </div>
      </div>
    </header>
    <main id="cv-main" ref="main" class="cv-main" tabindex="-1">
      <div class="cv-container">
        <router-view></router-view>
      </div>
    </main>
    <footer class="cv-footer">
      <div class="cv-container cv-footer__inner">
        <div v-if="blogTitle || subscribe" class="cv-footer__site">
          <span v-if="blogTitle" class="cv-footer__title">{{ blogTitle }}</span>
          <nav v-if="subscribe" class="cv-footer__links" :aria-label="t('Follow and subscribe')">
            <a :href="subscribe.feedPageUrl">{{ t('Feeds') }}</a>
            <a v-for="link in subscribe.followLinks" :key="link.label" :href="link.url" :rel="link.rel">{{ link.label }}</a>
          </nav>
        </div>
        <select-theme v-if="showThemeSelect"></select-theme>
      </div>
    </footer>
    <player-bar></player-bar>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { parseQuery, useRouter } from 'vue-router';
import config from './config';
import AppearanceMenu from './components/AppearanceMenu.vue';
import CvIcon from './components/CvIcon.vue';
import PreviewLink from './components/PreviewLink.vue';
import PlayerBar from './components/PlayerBar.vue';
import SelectTheme from './components/SelectTheme.vue';
import { useDataStore } from './stores/dataStore';
import { blogTitle, setBlogTitle } from './helpers/site';
import { t } from './helpers/texts';

const router = useRouter();
const main = ref<HTMLElement | null>(null);
const showThemeSelect = config.pageType !== 'styleguide';
const subscribe = config.subscribe;

const query = parseQuery(window.location.search);
const hash = window.location.hash;
const params = config.vueRouteName === 'PostDetail' ? { slug: config.postSlug } : {};
void router.replace({ name: config.vueRouteName, params, query, hash });

function focusMain() {
  main.value?.focus();
  main.value?.scrollIntoView();
}

// The post list reports the blog itself; other pages ask for it here.
onMounted(async () => {
  if (config.vueRouteName === 'PostList') return;
  try {
    const blog = await useDataStore().fetchJson(config.blogDetailUrl);
    setBlogTitle(blog.title);
  } catch {
    // The header simply stays without the blog title.
  }
});
</script>
