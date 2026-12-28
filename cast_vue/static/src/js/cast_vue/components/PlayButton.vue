<template>
  <button
    type="button"
    class="cv-play"
    :class="{ 'is-current': current }"
    :aria-label="action"
    @pointerenter="prefetch"
    @focus="prefetch"
    @click="toggle(episode)"
  >
    <span class="cv-play__sign" aria-hidden="true">
      <span v-if="busy" class="cv-spinner"></span>
      <cv-icon v-else :name="playing ? 'pause' : 'play'" />
    </span>
    <span class="cv-play__label" aria-hidden="true">{{ label }}</span>
  </button>
  <span v-if="error" class="cv-play__error" role="alert">{{ error }}</span>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import CvIcon from './CvIcon.vue';
import { absoluteApiUrl, loadEpisode } from '../player/episode';
import { player, savedPosition, toggle } from '../player/engine';
import { formatDuration, formatTime } from '../helpers/time';
import { t } from '../helpers/texts';

// The play button of a listed episode. Playback goes on in the player bar.
const props = withDefaults(defineProps<{
  apiUrl: string;
  title?: string;
  url?: string;
  duration?: number;
}>(), { title: '', url: '', duration: 0 });

const episode = computed(() => ({ apiUrl: props.apiUrl, title: props.title, url: props.url }));
const key = computed(() => absoluteApiUrl(props.apiUrl));
const current = computed(() => player.key !== '' && player.key === key.value);
const playing = computed(() => current.value && player.playing);
const busy = computed(() => current.value && (player.status === 'loading' || player.waiting));
const error = computed(() => (current.value && player.status === 'error' ? player.error : ''));
const saved = ref(0);

function readSaved() {
  saved.value = savedPosition(props.apiUrl);
}
onMounted(readSaved);
watch(current, (isCurrent) => { if (!isCurrent) readSaved(); });

// Fetch the episode while the pointer approaches, so the click plays at once.
function prefetch() {
  if (!current.value) loadEpisode(props.apiUrl).catch(() => {});
}

const action = computed(() => {
  if (playing.value) return props.title ? t('Pause %(title)s', { title: props.title }) : t('Pause episode');
  return props.title ? t('Play %(title)s', { title: props.title }) : t('Play episode');
});

const label = computed(() => {
  if (current.value) return formatTime(player.currentTime);
  if (saved.value > 0) return t('Resume at %(time)s', { time: formatTime(saved.value) });
  return formatDuration(props.duration) || t('Play');
});
</script>
