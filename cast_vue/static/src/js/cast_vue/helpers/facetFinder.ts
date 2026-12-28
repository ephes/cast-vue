import { searchFacets } from "./filters";

// Narrows the full list of tags or categories, which Django renders as links,
// while the reader types. Without JavaScript the field stays hidden.
export function initFacetFinders(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>("[data-cv-finder]").forEach((finder) => {
    const input = finder.querySelector<HTMLInputElement>("input[type=search]");
    const status = finder.querySelector<HTMLElement>("[data-cv-finder-status]");
    const field = finder.querySelector<HTMLElement>("[data-cv-finder-field]");
    const entries = Array.from(finder.querySelectorAll<HTMLElement>("li[data-name]"));
    if (!input || !field || !field.hidden) return;
    const facets = entries.map((entry, index) => ({
      slug: String(index), name: entry.dataset.name ?? "", count: Number(entry.dataset.count) || 0,
    }));
    input.addEventListener("input", () => {
      const query = input.value.trim();
      const matches = new Set(searchFacets(facets, query).map((facet) => Number(facet.slug)));
      entries.forEach((entry, index) => { entry.hidden = query !== "" && !matches.has(index); });
      if (status) status.textContent = query !== "" && matches.size === 0 ? status.dataset.none ?? "" : "";
    });
    // Enter follows the only or best match instead of submitting nothing.
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      const best = searchFacets(facets, input.value)[0];
      if (best) entries[Number(best.slug)].querySelector<HTMLAnchorElement>("a")?.click();
    });
    field.hidden = false;
  });
}
