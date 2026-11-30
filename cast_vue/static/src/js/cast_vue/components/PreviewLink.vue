<template>
  <router-link :to="destination"><slot /></router-link>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter, type RouteLocationRaw } from 'vue-router';
import { themePreview } from '../helpers/theme';

const props = defineProps<{ to: RouteLocationRaw }>();
const route = useRoute();
const router = useRouter();

const destination = computed(() => {
  const { path, query, hash } = router.resolve(props.to);
  return { path, query: { ...themePreview(route.query), ...query }, hash };
});
</script>
