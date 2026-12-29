import { createApp, type App, type Component } from "vue";

// Django renders every page in full. Where a page needs behaviour it marks an
// element with data-cv-island="name" and gives the data as JSON in
// data-cv-props (`cast_vue_props`); the matching Vue component takes the
// element over. What Django put inside stays until then and is what readers
// without JavaScript get.

const mounted = new Map<HTMLElement, App>();
let started = 0;

export function mountIslands(islands: Record<string, Component>, root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>("[data-cv-island]").forEach((element) => {
    const component = islands[element.dataset.cvIsland ?? ""];
    if (!component || mounted.has(element)) return;
    try {
      const app = createApp(component, JSON.parse(element.dataset.cvProps || "{}"));
      app.provide("cv-island", element);
      // Every app counts its ids (useId) from zero.
      app.config.idPrefix = `cv${++started}`;
      app.mount(element);
      mounted.set(element, app);
    } catch (cause) {
      // One broken island must not take the others or the page down.
      console.error(`cast-vue: could not start ${element.dataset.cvIsland}`, cause);
    }
  });
}

export function unmountIslands(root: Node): void {
  for (const [element, app] of mounted) {
    if (!root.contains(element)) continue;
    app.unmount();
    mounted.delete(element);
  }
}
