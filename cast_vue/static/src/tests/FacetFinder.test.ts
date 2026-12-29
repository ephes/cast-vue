import { expect, test, vi } from "vitest";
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

test("shows every match of a long list, and Enter follows the best one", () => {
  const names = [...Array.from({ length: 30 }, (_, number) => `Django ${number}`), "Django"];
  document.body.innerHTML = `<form><details data-cv-finder><label data-cv-finder-field hidden><input type="search"></label>
    <ul>${names.map((name) => `<li data-name="${name}" data-count="1"><a href="#${name}">${name}</a></li>`).join("")}</ul></details></form>`;
  initFacetFinders();
  const input = document.querySelector("input")!;
  input.value = "django";
  input.dispatchEvent(new Event("input"));
  expect([...document.querySelectorAll("li")].filter((entry) => !entry.hidden)).toHaveLength(31);

  const followed = vi.fn((event: Event) => { event.preventDefault(); return (event.target as HTMLElement).textContent; });
  document.querySelector("ul")!.addEventListener("click", followed);
  const press = (key: string) => { const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }); input.dispatchEvent(event); return event; };
  expect(press("a").defaultPrevented).toBe(false);
  expect(followed).not.toHaveBeenCalled();
  expect(press("Enter").defaultPrevented).toBe(true);
  expect(followed).toHaveBeenCalledTimes(1);
  expect(followed.mock.results[0].value).toBe("Django");
  input.value = "nothing";
  expect(press("Enter").defaultPrevented).toBe(true);
  expect(followed).toHaveBeenCalledTimes(1);
});
