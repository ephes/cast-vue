import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { defineComponent, h } from "vue";
import { mountIslands, unmountIslands } from "@/helpers/islands";
import { installPageSwap } from "@/helpers/pageSwap";
import { player, resetPlayerForTests } from "@/player/engine";

const unmounted = vi.fn();
const Probe = defineComponent({ props: { name: String }, unmounted, render() { return h("b", `probe ${this.name}`); } });
const page = (title: string, body: string, lang = "en") => `<!DOCTYPE html><html lang="${lang}"><head><title>${title}</title>
  <link rel="canonical" href="https://example.org/${title}/"></head><body><div id="cv-app">${body}<main id="cv-main" tabindex="-1"></main></div></body></html>`;

const enter = (root: ParentNode) => mountIslands({ probe: Probe }, root);
installPageSwap({ leave: unmountIslands, enter });

let respond: (url: string) => Response;
beforeEach(() => {
  document.documentElement.lang = "en";
  document.title = "First";
  document.body.innerHTML = `<div id="cv-app"><i data-cv-island="probe" data-cv-props='{"name":"one"}'>server</i>
    <a id="next" href="/second/">next</a><a id="same" href="#part">part</a><a id="away" href="https://example.org/">away</a>
    <form action="/second/"><input name="search" value="vue"></form></div>`;
  history.replaceState(null, "", "/first/");
  enter(document);
  window.scrollTo = vi.fn() as never;
  respond = () => new Response(page("Second", `<i data-cv-island="probe" data-cv-props='{"name":"two"}'></i>`), { headers: { "Content-Type": "text/html; charset=utf-8" } });
  vi.stubGlobal("fetch", vi.fn(async (url: string) => respond(url)));
});
afterEach(() => {
  unmountIslands(document);
  resetPlayerForTests();
  unmounted.mockClear();
  vi.unstubAllGlobals();
});

function click(id: string): MouseEvent {
  const event = new MouseEvent("click", { bubbles: true, cancelable: true });
  // jsdom cannot navigate: stop whatever the app left to the browser.
  window.addEventListener("click", (last) => { claimed = last.defaultPrevented; last.preventDefault(); }, { once: true });
  document.getElementById(id)!.dispatchEvent(event);
  return event;
}
let claimed = false;

test("leaves every link to the browser while nothing is loaded in the player", () => {
  click("next");
  expect(claimed).toBe(false);
  expect(fetch).not.toHaveBeenCalled();
});

test("exchanges the page while an episode is loaded, and goes back", async () => {
  player.key = "http://localhost:3000/api/1/";
  click("next");
  expect(claimed).toBe(true);
  await flushPromises();
  expect(location.pathname).toBe("/second/");
  expect(document.title).toBe("Second");
  expect(document.querySelector('link[rel="canonical"]')!.getAttribute("href")).toBe("https://example.org/Second/");
  expect(document.querySelector("#cv-app b")!.textContent).toBe("probe two");
  expect(unmounted).toHaveBeenCalledTimes(1);
  expect(document.activeElement?.id).toBe("cv-main");

  respond = () => new Response(page("First", ""), { headers: { "Content-Type": "text/html" } });
  history.back();
  await vi.waitFor(() => expect(document.title).toBe("First"));
  expect(location.pathname).toBe("/first/");
});

test("leaves anchors of the page and other sites to the browser", () => {
  player.key = "http://localhost:3000/api/1/";
  for (const id of ["same", "away"]) {
    click(id);
    expect(claimed).toBe(false);
  }
});

test("sends a search form through the same exchange", async () => {
  player.key = "http://localhost:3000/api/1/";
  document.querySelector("form")!.dispatchEvent(new SubmitEvent("submit", { bubbles: true, cancelable: true }));
  await flushPromises();
  expect(fetch).toHaveBeenCalledWith("http://localhost:3000/second/?search=vue", expect.anything());
});

test("a broken island leaves its server markup and the others alone", () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  document.body.innerHTML = `<i data-cv-island="probe" data-cv-props="{broken">server</i><i data-cv-island="probe" data-cv-props='{"name":"ok"}'></i>`;
  enter(document);
  expect([...document.querySelectorAll("i")].map((element) => element.textContent)).toEqual(["server", "probe ok"]);
  expect(error).toHaveBeenCalledTimes(1);
  error.mockRestore();
});
