import type { LocationQuery, LocationQueryRaw } from "vue-router";

// The blog's list and post pages ask the pages API for this theme's post HTML,
// also in a `?theme=vue` preview (otherwise the API renders posts with the
// session or site theme). The styleguide sets its own `template_base_dir`.
export const THEME_SLUG = 'vue';

export function themePreview(query: LocationQuery): LocationQueryRaw {
  const preview: LocationQueryRaw = {};
  for (const key of ["theme", "template_base_dir"]) {
    if (key in query) preview[key] = query[key];
  }
  return preview;
}
