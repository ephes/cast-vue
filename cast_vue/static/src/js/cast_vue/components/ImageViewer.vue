<template>
  <dialog
    ref="dialog"
    class="cv-viewer"
    tabindex="-1"
    :aria-label="t('Image viewer')"
    @close="onClose"
    @click="onBackdrop"
    @keydown.left="show(index - 1)"
    @keydown.right="show(index + 1)"
  >
    <template v-if="image">
      <div class="cv-viewer__bar">
        <span v-if="images.length > 1" class="cv-viewer__count">{{ index + 1 }} / {{ images.length }}</span>
        <a class="cv-viewer__original" :href="image.src" target="_blank" rel="noopener">{{ t('Full-sized image') }}</a>
        <button type="button" class="cv-icon-button" :aria-label="t('Close image viewer')" @click="dialog?.close()">
          <cv-icon name="close" />
        </button>
      </div>
      <picture class="cv-viewer__picture">
        <source v-if="image.avif" :srcset="image.avif" :sizes="image.sizes" type="image/avif">
        <img
          :key="image.src"
          class="cv-viewer__image"
          :src="image.src"
          :srcset="image.srcset || undefined"
          :sizes="image.sizes || undefined"
          :alt="image.alt || t('Full-sized image')"
          :width="image.width || undefined"
          :height="image.height || undefined"
        >
      </picture>
      <p v-if="image.caption" class="cv-viewer__caption">{{ image.caption }}</p>
      <template v-if="images.length > 1">
        <button type="button" class="cv-viewer__step cv-viewer__step--prev" :aria-label="t('Previous image')" :disabled="index === 0" @click="show(index - 1)">
          <cv-icon name="left" />
        </button>
        <button type="button" class="cv-viewer__step cv-viewer__step--next" :aria-label="t('Next image')" :disabled="index === images.length - 1" @click="show(index + 1)">
          <cv-icon name="right" />
        </button>
      </template>
    </template>
  </dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import CvIcon from './CvIcon.vue';
import type { ViewerImage } from '../helpers/gallery';
import { t } from '../helpers/texts';

// One viewer for all galleries of the page. The native dialog keeps the focus
// inside, closes with Escape and returns the focus to the thumbnail.
const dialog = ref<HTMLDialogElement>();
const images = ref<ViewerImage[]>([]);
const index = ref(0);
const image = computed(() => images.value[index.value]);

async function open(gallery: ViewerImage[], at: number) {
  images.value = gallery;
  index.value = at;
  await nextTick();
  dialog.value?.showModal();
}

async function show(next: number) {
  if (next < 0 || next >= images.value.length) return;
  index.value = next;
  await nextTick();
  // At either end the button just used is disabled and drops the focus, and with it the arrow keys.
  if (document.activeElement?.matches('body, :disabled')) dialog.value?.focus();
}

function onBackdrop(event: MouseEvent) {
  if (event.target === dialog.value) dialog.value?.close();
}

function onClose() {
  images.value = [];
}

defineExpose({ open });
</script>
