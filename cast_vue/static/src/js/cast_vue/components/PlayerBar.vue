<template>
  <transition name="cv-bar">
    <aside v-if="visible" ref="bar" class="cv-player-bar" :class="{ 'is-playing': player.playing }" :aria-label="t('Now playing')">
      <span class="cv-player__time">{{ format(shownTime) }}</span>
      <button type="button" class="cv-player__play" :aria-label="player.playing ? t('Pause') : t('Play')" @click="onToggle">
        <span v-if="busy" class="cv-spinner"></span>
        <cv-icon v-else :name="player.playing ? 'pause' : 'play'" />
      </button>
      <div class="cv-player-bar__info">
        <span v-if="player.status === 'error'" class="cv-player-bar__chapter cv-player-bar__error" role="alert">{{ player.error }}</span>
        <span v-else-if="chapter" class="cv-player-bar__chapter">{{ chapter }}</span>
        <component
          :is="player.ref?.url ? 'a' : 'span'"
          class="cv-player-bar__title"
          :href="player.ref?.url || undefined"
          @click.exact="backToPlayer"
        >{{ title }}</component>
      </div>
      <div class="cv-player-bar__seek cv-seek" :style="{ '--cv-progress': progress + '%' }">
        <input
          type="range"
          min="0"
          :max="Math.max(1, Math.floor(player.duration))"
          step="1"
          :value="Math.floor(shownTime)"
          :disabled="player.duration <= 0"
          :aria-label="t('Seek')"
          :aria-valuetext="t('%(time)s of %(duration)s', { time: spoken(shownTime), duration: spoken(player.duration) })"
          @input="scrubTime = Number(($event.target as HTMLInputElement).value)"
          @change="commit"
        />
        <span
          v-for="stop in stops"
          :key="stop.start"
          class="cv-seek__stop"
          :class="{ 'is-passed': stop.start <= shownTime }"
          :style="{ '--cv-at': stop.at + '%' }"
          aria-hidden="true"
        ></span>
      </div>
      <div class="cv-player-bar__controls">
        <button type="button" class="cv-player__skip cv-player-bar__wide" :aria-label="t('Back 15 seconds')" @click="skip(-15)">
          <span aria-hidden="true">← 15</span>
        </button>
        <button type="button" class="cv-player__skip" :aria-label="t('Forward 30 seconds')" @click="skip(30)">
          <span aria-hidden="true">30 →</span>
        </button>
        <button type="button" class="cv-icon-button" :aria-label="t('Close player')" @click="closePlayer">
          <cv-icon name="close" />
        </button>
      </div>
    </aside>
  </transition>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import CvIcon from './CvIcon.vue';
import { closePlayer, player, resume, pause, seek, skip } from '../player/engine';
import { cancelVisit } from '../helpers/pageSwap';
import { formatTime, spokenTime } from '../helpers/time';
import { t } from '../helpers/texts';

// The bar at the bottom of the window that keeps the loaded episode at hand
// while the reader browses. It hides while the episode's own full player is on
// screen.

const format = formatTime;
const spoken = spokenTime;

const bar = ref<HTMLElement | null>(null);
const scrubTime = ref<number | null>(null);

const visible = computed(() => player.key !== '' && player.inlineVisible === 0);
const shownTime = computed(() => scrubTime.value ?? player.currentTime);
const progress = computed(() => (player.duration > 0 ? Math.min(100, (shownTime.value / player.duration) * 100) : 0));
const busy = computed(() => player.status === 'loading' || player.waiting);
const title = computed(() => player.ref?.title || player.meta?.title || t('Episode'));
const chapter = computed(() => {
  let found = '';
  for (const candidate of player.meta?.chapters ?? []) {
    if (candidate.start <= shownTime.value) found = candidate.title;
  }
  return found;
});

const stops = computed(() => (player.duration > 0 ? player.meta?.chapters ?? [] : [])
  .filter((stop) => stop.start < player.duration)
  .map((stop) => ({ start: stop.start, at: (stop.start / player.duration) * 100 })));

function commit(event: Event) {
  scrubTime.value = null;
  seek(Number((event.target as HTMLInputElement).value));
}

function onToggle() {
  if (player.status === 'loading') return;
  if (player.playing) pause();
  else void resume();
}

// On the page of the episode the title leads back up to the player. Loading the
// page again would lose a comment that is being written.
function backToPlayer(event: MouseEvent) {
  const url = player.ref?.url;
  if (!url || new URL(url, window.location.href).pathname !== window.location.pathname) return;
  const own = document.querySelector<HTMLElement>('.cv-player[data-cv-loaded]');
  if (!own) return;
  event.preventDefault();
  cancelVisit();
  own.scrollIntoView();
  own.querySelector<HTMLElement>('.cv-player__play')?.focus({ preventScroll: true });
}

// Content must not hide behind the bar: publish its height as --cv-bar-h.
function publishHeight() {
  const height = visible.value && bar.value ? bar.value.offsetHeight : 0;
  document.documentElement.style.setProperty('--cv-bar-h', `${height}px`);
}

watch(visible, async () => {
  await nextTick();
  publishHeight();
}, { immediate: true });

if (typeof window !== 'undefined') window.addEventListener('resize', publishHeight);
onBeforeUnmount(() => {
  window.removeEventListener('resize', publishHeight);
  document.documentElement.style.removeProperty('--cv-bar-h');
});
</script>
