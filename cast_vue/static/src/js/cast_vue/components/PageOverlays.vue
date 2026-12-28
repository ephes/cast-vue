<template>
  <player-bar />
  <image-viewer ref="viewer" />
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import ImageViewer from './ImageViewer.vue';
import PlayerBar from './PlayerBar.vue';
import { installGalleries } from '../helpers/gallery';

// What stays while pages come and go: the player bar and the image viewer.
const viewer = ref<InstanceType<typeof ImageViewer>>();
onMounted(() => installGalleries((images, index) => viewer.value?.open(images, index)));
</script>
