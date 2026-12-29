<template>
  <section
    ref="root"
    class="cv-player"
    :class="{ 'is-started': shownTime > 0 || current, 'is-playing': playing }"
    :data-cv-loaded="current || undefined"
    :aria-label="title ? t('Audio player: %(title)s', { title }) : t('Audio player')"
    @keydown="onKeydown"
  >
    <div ref="display" class="cv-player__display">
      <span class="cv-player__time">{{ format(shownTime) }}</span>
      <span class="cv-player__total">{{ duration > 0 ? '−' + format(duration - shownTime) : '' }}</span>
      <p class="cv-player__chapter">{{ currentChapter?.title ?? title }}</p>
      <div class="cv-player__seek cv-seek" :style="{ '--cv-progress': progress + '%' }">
        <input
          type="range"
          min="0"
          :max="Math.max(1, Math.floor(duration))"
          step="1"
          :value="Math.floor(shownTime)"
          :disabled="duration <= 0"
          :aria-label="t('Seek')"
          :aria-valuetext="t('%(time)s of %(duration)s', { time: spoken(shownTime), duration: spoken(duration) })"
          @input="onScrub"
          @change="onScrubCommit"
        />
        <span
          v-for="chapter in chapterTicks"
          :key="chapter.start"
          class="cv-seek__stop"
          :class="{ 'is-passed': chapter.start <= shownTime }"
          :style="{ '--cv-at': (chapter.start / duration) * 100 + '%' }"
          aria-hidden="true"
        ></span>
      </div>
      <div class="cv-player__controls">
        <label class="cv-player__rate">
          <span class="cv-sr-only">{{ t('Playback speed') }}</span>
          <select :value="player.rate" @change="onRate">
            <option v-for="rate in rates" :key="rate" :value="rate">{{ rateLabel(rate) }}</option>
          </select>
        </label>
        <button type="button" class="cv-player__skip" :aria-label="t('Back 15 seconds')" @click="skipBy(-15)">
          <span aria-hidden="true">← 15</span>
        </button>
        <button
          type="button"
          class="cv-player__play"
          :aria-label="playing ? t('Pause') : t('Play')"
          aria-keyshortcuts="K"
          @click="onToggle"
        >
          <span v-if="busy" class="cv-spinner"></span>
          <cv-icon v-else :name="playing ? 'pause' : 'play'" />
        </button>
        <button type="button" class="cv-player__skip" :aria-label="t('Forward 30 seconds')" @click="skipBy(30)">
          <span aria-hidden="true">30 →</span>
        </button>
        <button
          type="button"
          class="cv-icon-button cv-player__mute"
          :aria-label="t('Mute')"
          :aria-pressed="player.muted"
          aria-keyshortcuts="M"
          @click="toggleMute"
        >
          <cv-icon :name="player.muted ? 'muted' : 'volume'" />
        </button>
      </div>
      <div class="cv-player__tools">
        <button
          v-if="meta?.hasTranscript"
          type="button"
          class="cv-player__tool"
          :aria-expanded="showTranscript"
          :aria-controls="ids.transcript"
          @click="toggleTranscript"
        >
          <cv-icon name="transcript" /> {{ t('Transcript') }}
        </button>
        <a v-if="download" class="cv-player__tool" :href="download.url" download target="_blank" rel="noopener">
          <cv-icon name="download" /> {{ t('Download') }} <span v-if="download.label" class="cv-player__tool-note">{{ download.label }}</span>
        </a>
        <button
          type="button"
          class="cv-player__tool cv-player__tool--help"
          :aria-expanded="showShortcuts"
          :aria-controls="ids.shortcuts"
          :aria-label="t('Keyboard shortcuts')"
          @click="showShortcuts = !showShortcuts"
        >
          <cv-icon name="keyboard" />
        </button>
      </div>
      <p v-if="error" class="cv-player__error" role="alert">
        {{ error }} <button type="button" class="cv-button" @click="retry">{{ t('Retry') }}</button>
      </p>
      <p class="cv-sr-only" role="status">{{ metaLoading && !meta ? t('Loading player...') : '' }}</p>
      <div v-show="showShortcuts" :id="ids.shortcuts" class="cv-player__shortcuts">
        <dl>
          <div><dt><kbd>K</kbd></dt><dd>{{ t('Play or pause') }}</dd></div>
          <div><dt><kbd>J</kbd> <kbd>L</kbd></dt><dd>{{ t('Back 15 s, forward 30 s') }}</dd></div>
          <div><dt><kbd>←</kbd> <kbd>→</kbd></dt><dd>{{ t('Back or forward 5 s') }}</dd></div>
          <div><dt><kbd>M</kbd></dt><dd>{{ t('Mute') }}</dd></div>
        </dl>
        <p>{{ t('Shortcuts work while the focus is inside the player.') }}</p>
      </div>
    </div>

    <div v-if="chapters.length > 0 || showTranscript" class="cv-player__route">
      <div v-show="showTranscript" :id="ids.transcript" class="cv-player__panel">
        <p v-if="transcriptError" class="cv-player__error" role="alert">
          {{ transcriptError }} <button type="button" class="cv-button" @click="loadTranscript(true)">{{ t('Retry') }}</button>
        </p>
        <p v-else-if="transcriptOpened && cues.length === 0" class="cv-transcript cv-transcript--loading" role="status">{{ t('Loading…') }}</p>
        <transcript-panel v-else-if="transcriptOpened" ref="panel" :cues="cues" :current-time="shownTime" :active="current" @seek="jumpTo" />
      </div>

      <ol v-if="chapters.length > 0" class="cv-stops" :aria-label="t('Chapters')">
        <li
          v-for="(chapter, index) in chapters"
          :key="index"
          class="cv-stop"
          :class="{ 'is-active': currentChapter?.number === index + 1, 'is-passed': chapterProgress[index] >= 1 }"
          :style="{ '--cv-min': chapterMinutes[index], '--cv-passed': chapterProgress[index] }"
        >
          <button
            type="button"
            class="cv-stop__button"
            :aria-current="currentChapter?.number === index + 1 ? 'true' : undefined"
            @click="jumpTo(chapter.start)"
          >
            <span class="cv-stop__time">{{ format(chapter.start) }}</span>
            <span class="cv-stop__title">{{ chapter.title }}</span>
          </button>
        </li>
      </ol>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue';
import CvIcon from './CvIcon.vue';
import TranscriptPanel from './TranscriptPanel.vue';
import { absoluteApiUrl, loadEpisode, pageEpisode, type Cue, type EpisodeMeta } from '../player/episode';
import { RATES, player, playEpisode, resume, savedPosition, seek, setRate, skip, toggle, toggleMute } from '../player/engine';
import { formatRate, formatTime, spokenTime } from '../helpers/time';
import { t } from '../helpers/texts';

// The full player of a post page. Django renders it complete (audio.html) with
// the same elements; this component takes over with the same data and plays
// through the app-wide audio engine (player/engine.ts). Only the transcript is
// loaded on demand, from the Podlove-format audio endpoint.

defineOptions({ name: 'AudioPlayer' });

const props = withDefaults(defineProps<{
  apiUrl: string;
  title?: string;
  url?: string;
  // The episode as the page delivers it (`cast_vue_player`).
  episode?: unknown;
}>(), { title: '', url: '', episode: undefined });

const rates = RATES;
const format = formatTime;
const spoken = spokenTime;
const rateLabel = formatRate;

const root = ref<HTMLElement | null>(null);
const display = ref<HTMLElement | null>(null);
const panel = ref<InstanceType<typeof TranscriptPanel> | null>(null);
const uid = useId();
const ids = { transcript: `${uid}-transcript`, shortcuts: `${uid}-shortcuts` };

const key = computed(() => absoluteApiUrl(props.apiUrl));
const current = computed(() => player.key !== '' && player.key === key.value);

// Episode data of this player, so chapters and duration show without playing.
const ownMeta = shallowRef<EpisodeMeta | null>(pageEpisode(props.episode));
const episodeRef = computed(() => ({
  apiUrl: props.apiUrl, title: props.title, url: props.url, meta: ownMeta.value ?? undefined,
}));
const metaLoading = ref(false);
const metaError = ref('');
let loadId = 0;

async function loadMeta(refresh = false) {
  const id = ++loadId;
  metaLoading.value = true;
  metaError.value = '';
  try {
    const loaded = await loadEpisode(props.apiUrl, refresh);
    if (id === loadId) ownMeta.value = loaded;
  } catch {
    if (id === loadId) metaError.value = t('Could not load the player. Please retry.');
  } finally {
    if (id === loadId) metaLoading.value = false;
  }
}

const meta = computed(() => (current.value && player.meta ? player.meta : ownMeta.value));
const playing = computed(() => current.value && player.playing);
const busy = computed(() => current.value && (player.status === 'loading' || player.waiting));
const error = computed(() => (current.value && player.status === 'error' ? player.error : metaError.value));
const duration = computed(() => (current.value && player.duration > 0 ? player.duration : meta.value?.duration ?? 0));

// Position shown while this episode is not the loaded one: where it stopped
// last time, or where the reader dragged the seek bar.
const restingTime = ref(0);
const restingMoved = ref(false);
const scrubTime = ref<number | null>(null);
const shownTime = computed(() => scrubTime.value ?? (current.value ? player.currentTime : restingTime.value));
const progress = computed(() => (duration.value > 0 ? Math.min(100, (shownTime.value / duration.value) * 100) : 0));

function readRestingTime() {
  restingTime.value = savedPosition(props.apiUrl);
  restingMoved.value = false;
}

const chapters = computed(() => meta.value?.chapters ?? []);
const chapterTicks = computed(() => (duration.value > 0 ? chapters.value.filter((chapter) => chapter.start > 0 && chapter.start < duration.value) : []));
const currentChapter = computed(() => {
  let found = -1;
  chapters.value.forEach((chapter, index) => {
    if (chapter.start <= shownTime.value) found = index;
  });
  return found >= 0 ? { number: found + 1, title: chapters.value[found].title } : null;
});

// How far the play head has travelled between each chapter and the next.
const chapterProgress = computed(() => chapters.value.map((chapter, index) => {
  const end = chapters.value[index + 1]?.start ?? duration.value;
  if (shownTime.value <= chapter.start || end <= chapter.start) return 0;
  return Math.min(1, (shownTime.value - chapter.start) / (end - chapter.start));
}));

// Longer chapters stand further apart on the line.
const chapterMinutes = computed(() => chapters.value.map((chapter, index) => {
  const minutes = ((chapters.value[index + 1]?.start ?? duration.value) - chapter.start) / 60;
  return Math.min(20, Math.max(0, minutes)).toFixed(1);
}));

const download = computed(() => {
  const sources = meta.value?.sources ?? [];
  const source = sources.find((candidate) => candidate.mimeType === 'audio/mpeg') ?? sources[0];
  if (!source) return null;
  return { url: source.url, label: source.size > 0 ? `${(source.size / 1048576).toFixed(source.size < 10485760 ? 1 : 0)} MB` : '' };
});

const showShortcuts = ref(false);
const showTranscript = ref(false);
const transcriptOpened = ref(false);
const transcriptError = ref('');
const cues = shallowRef<Cue[]>(meta.value?.cues ?? []);

async function loadTranscript(refresh = false) {
  const id = loadId;
  transcriptError.value = '';
  try {
    const loaded = await loadEpisode(props.apiUrl, refresh);
    if (id === loadId) cues.value = loaded.cues;
    if (id === loadId && loaded.cues.length === 0) transcriptError.value = t('Could not load the transcript. Please retry.');
  } catch {
    if (id === loadId) transcriptError.value = t('Could not load the transcript. Please retry.');
  }
}

function toggleTranscript() {
  showTranscript.value = !showTranscript.value;
  if (!showTranscript.value) return;
  if (transcriptOpened.value) {
    void nextTick(() => panel.value?.showCurrent());
    return;
  }
  transcriptOpened.value = true;
  if (cues.value.length === 0) void loadTranscript();
}

// On wide screens the transcript stands beside the chapters and rides along
// from the moment the episode plays. Until then the page stays as it loaded.
// In a narrow column of a text (--cv-stacked, styles.css) it would push the
// chapters down, so there only the button opens it.
const island = inject<HTMLElement | null>('cv-island', null);

watch(playing, (isPlaying) => {
  if (!isPlaying || transcriptOpened.value || !meta.value?.hasTranscript) return;
  if (island && getComputedStyle(island).getPropertyValue('--cv-stacked')) return;
  if (window.matchMedia?.('(min-width: 72rem)').matches) toggleTranscript();
}, { immediate: true });

function onToggle() {
  if (!current.value) {
    void playEpisode(episodeRef.value, restingMoved.value ? restingTime.value : undefined);
    return;
  }
  toggle(episodeRef.value);
}

// Chapters and transcript lines: go there and play.
function jumpTo(time: number) {
  void playEpisode(episodeRef.value, time);
}

function skipBy(delta: number) {
  if (current.value) {
    skip(delta);
  } else if (duration.value > 0) {
    restingTime.value = Math.min(Math.max(0, restingTime.value + delta), duration.value);
    restingMoved.value = true;
  }
}

function onScrub(event: Event) {
  scrubTime.value = Number((event.target as HTMLInputElement).value);
}

function onScrubCommit(event: Event) {
  const value = Number((event.target as HTMLInputElement).value);
  scrubTime.value = null;
  if (current.value) {
    seek(value);
  } else {
    restingTime.value = value;
    restingMoved.value = true;
  }
}

function onRate(event: Event) {
  setRate(Number((event.target as HTMLSelectElement).value));
}

function retry() {
  if (current.value && player.status === 'error') void resume();
  else void loadMeta(true);
}

function onKeydown(event: KeyboardEvent) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  const target = event.target as HTMLElement;
  const tag = target.tagName;
  const isRange = tag === 'INPUT' && (target as HTMLInputElement).type === 'range';
  if ((tag === 'INPUT' && !isRange) || tag === 'SELECT' || tag === 'TEXTAREA' || target.isContentEditable) return;
  const keyName = event.key.toLowerCase();
  if (keyName === 'k') onToggle();
  else if (keyName === 'j') skipBy(-15);
  else if (keyName === 'l') skipBy(30);
  else if (keyName === 'm') toggleMute();
  else if (keyName === 'arrowleft' && !isRange) skipBy(-5);
  else if (keyName === 'arrowright' && !isRange) skipBy(5);
  else return;
  event.preventDefault();
}

// The player bar hides while the display of the loaded episode is on screen. Down
// at the chapters the bar shows where a tap leads.
const onScreen = ref(false);
const countedVisible = ref(false);
let observer: IntersectionObserver | undefined;

watch(() => current.value && onScreen.value, (visible) => {
  if (visible === countedVisible.value) return;
  countedVisible.value = visible;
  player.inlineVisible = Math.max(0, player.inlineVisible + (visible ? 1 : -1));
});

watch(current, (isNowCurrent) => {
  if (!isNowCurrent) readRestingTime();
});

onMounted(() => {
  readRestingTime();
  if (!ownMeta.value) void loadMeta();
  if (display.value && typeof IntersectionObserver === 'function') {
    observer = new IntersectionObserver((entries) => {
      onScreen.value = entries.some((entry) => entry.isIntersecting);
    });
    observer.observe(display.value);
  } else {
    onScreen.value = true;
  }
});

onBeforeUnmount(() => {
  loadId += 1;
  observer?.disconnect();
  if (countedVisible.value) {
    countedVisible.value = false;
    player.inlineVisible = Math.max(0, player.inlineVisible - 1);
  }
});
</script>
