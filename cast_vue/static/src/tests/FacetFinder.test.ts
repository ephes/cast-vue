import { expect, test } from "vitest";
import { initFacetFinders } from "@/helpers/facetFinder";

test("narrows the full list while typing and shows everything again", () => {
  document.body.innerHTML = `<details data-cv-finder>
    <label data-cv-finder-field hidden><input type="search"></label>
    <p data-cv-finder-status data-none="No matching tags."></p>
    <ul>${["CSS", "Django", "Django Ninja"].map((name) => `<li data-name="${name}" data-count="1"><a href="#${name}">${name}</a></li>`).join("")}</ul>
  </details>`;
  initFacetFinders();
  const input = document.querySelector("input")!;
  const visible = () => [...document.querySelectorAll("li")].filter((entry) => !entry.hidden).map((entry) => entry.textContent);
  const type = (value: string) => { input.value = value; input.dispatchEvent(new Event("input")); };
  expect(document.querySelector("label")!.hidden).toBe(false);
  type("django");
  expect(visible()).toEqual(["Django", "Django Ninja"]);
  type("nothing");
  expect(visible()).toEqual([]);
  expect(document.querySelector("p")!.textContent).toBe("No matching tags.");
  type("");
  expect(visible()).toHaveLength(3);
  expect(document.querySelector("p")!.textContent).toBe("");
});
