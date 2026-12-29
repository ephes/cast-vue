import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { createApp, defineComponent, h } from "vue";
import PageOverlays from "@/components/PageOverlays.vue";
import { mountIslands, unmountIslands } from "@/helpers/islands";
import { installPageSwap } from "@/helpers/pageSwap";
import { player, resetPlayerForTests } from "@/player/engine";

const unmounted = vi.fn();
const Probe = defineComponent({ props: { name: String }, unmounted, render() { return h("b", `probe ${this.name}`); } });
const page = (title: string, body: string, lang = "en") => `<!DOCTYPE html><html lang="${lang}"><head><title>${title}</title>
  <link rel="canonical" href="https://example.org/${title}/"></head><body><div id="cv-app">${body}<main id="cv-main" tabindex="-1"></main></div></body></html>`;

const enter = (root: ParentNode) => mountIslands({ probe: Probe }, root);
// As in main.ts: the overlays hear a click before the page exchange does.
const overlays = document.createElement("div");
overlays.id = "cv-overlays";
createApp(PageOverlays).mount(overlays);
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

function click(id: string, init: MouseEventInit = {}): MouseEvent {
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, ...init });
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

test("keeps the browser's own clicks: another tab, a download, a form that changes something", () => {
  player.key = "http://localhost:3000/api/1/";
  const next = document.getElementById("next")!;
  for (const init of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
    click("next", init);
    expect(claimed).toBe(false);
  }
  next.setAttribute("target", "_blank");
  click("next");
  expect(claimed).toBe(false);
  next.removeAttribute("target");
  next.setAttribute("download", "");
  click("next");
  expect(claimed).toBe(false);
  const form = document.querySelector("form")!;
  form.method = "post";
  const submit = new SubmitEvent("submit", { bubbles: true, cancelable: true });
  form.dispatchEvent(submit);
  expect(submit.defaultPrevented).toBe(false);
  expect(fetch).not.toHaveBeenCalled();
});

test.each([
  ["a page in another language", () => new Response(page("Second", "", "de"), { headers: { "Content-Type": "text/html" } })],
  ["a page of another theme", () => new Response("<!DOCTYPE html><html lang=en><title>Other</title><main></main></html>", { headers: { "Content-Type": "text/html" } })],
  ["a file", () => new Response("ID3", { headers: { "Content-Type": "audio/mpeg" } })],
])("hands %s to the browser instead of showing it itself", async (_name, answer) => {
  // jsdom cannot navigate, but reports the attempt.
  const attempts = vi.fn();
  const { virtualConsole } = (globalThis as unknown as { jsdom: { virtualConsole: Record<"on" | "off", (name: string, listener: () => void) => void> } }).jsdom;
  virtualConsole.on("jsdomError", attempts);
  player.key = "http://localhost:3000/api/1/";
  respond = answer;
  click("next");
  await flushPromises();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(document.title).toBe("First");
  expect(location.pathname).toBe("/first/");
  expect(document.querySelector("#cv-app b")!.textContent).toBe("probe one");
  expect(attempts).toHaveBeenCalledTimes(1);
  expect(String(attempts.mock.calls[0][0])).toContain("navigation");
  virtualConsole.off("jsdomError", attempts);
});

test("only the last of two quick clicks counts", async () => {
  player.key = "http://localhost:3000/api/1/";
  document.getElementById("away")!.setAttribute("href", "/third/");
  const waiting: Record<string, () => void> = {};
  const signals: Record<string, AbortSignal> = {};
  vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => new Promise((resolve) => {
    const title = url.includes("second") ? "Second" : "Third";
    signals[title] = init.signal!;
    waiting[title] = () => resolve(new Response(page(title, ""), { headers: { "Content-Type": "text/html" } }));
  })));
  click("next");
  click("away");
  expect(signals.Second.aborted).toBe(true);
  waiting.Third();
  await flushPromises();
  waiting.Second();
  await flushPromises();
  expect(document.title).toBe("Third");
  expect(location.pathname).toBe("/third/");
  expect(document.documentElement.hasAttribute("data-cv-loading")).toBe(false);
});

// The page of the loaded episode with a comment that is being written, and answers that wait until they are released.
async function writeOnTheEpisode() {
  document.body.append(overlays);
  document.getElementById("cv-app")!.insertAdjacentHTML("beforeend",
    `<div class="cv-player" data-cv-loaded><button class="cv-player__play"></button></div><textarea></textarea>`);
  document.querySelector("textarea")!.value = "A draft";
  Element.prototype.scrollIntoView = vi.fn();
  player.key = "http://localhost:3000/api/1/";
  player.ref = { apiUrl: "/api/1/", title: "Episode", url: "/first/" };
  await flushPromises();
  const signals: AbortSignal[] = [];
  let release = () => {};
  vi.stubGlobal("fetch", vi.fn((_url: string, init: RequestInit) => new Promise((resolve) => {
    signals.push(init.signal!);
    release = () => resolve(respond("/second/"));
  })));
  const backToPlayer = () => document.querySelector<HTMLElement>(".cv-player-bar__title")!.click();
  return { signals, backToPlayer, answer: async () => { release(); await flushPromises(); } };
}

function expectTheEpisode(): void {
  expect(location.pathname).toBe("/first/");
  expect(document.title).toBe("First");
  expect(document.querySelector("textarea")!.value).toBe("A draft");
  expect(document.activeElement).toBe(document.querySelector(".cv-player__play"));
  expect(document.documentElement.hasAttribute("data-cv-loading")).toBe(false);
}

test("the way back to the player calls off a page that is still loading", async () => {
  const { signals, backToPlayer, answer } = await writeOnTheEpisode();
  click("next");
  expect(document.documentElement.hasAttribute("data-cv-loading")).toBe(true);
  backToPlayer();
  expect(signals[0].aborted).toBe(true);
  expectTheEpisode();
  await answer();
  expectTheEpisode();
});

test("the way back to the player calls off an exchange that is about to happen", async () => {
  const { backToPlayer, answer } = await writeOnTheEpisode();
  let change = () => {};
  const startViewTransition = vi.fn((update: () => void) => {
    const updateCallbackDone = new Promise<void>((resolve) => { change = () => { update(); resolve(); }; });
    return { ready: Promise.resolve(), updateCallbackDone };
  });
  Object.assign(document, { startViewTransition });
  try {
    click("next");
    await answer();
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    backToPlayer();
    change();
    await flushPromises();
    expectTheEpisode();
  } finally {
    delete (document as Partial<Document>).startViewTransition;
  }
});

test("a link still leads on after the way back to the player", async () => {
  const { backToPlayer, answer } = await writeOnTheEpisode();
  backToPlayer();
  click("next");
  await answer();
  expect(location.pathname).toBe("/second/");
  expect(document.title).toBe("Second");
  expect(document.documentElement.hasAttribute("data-cv-loading")).toBe(false);
});

test("goes back to where the reader was", async () => {
  player.key = "http://localhost:3000/api/1/";
  Object.defineProperty(window, "scrollY", { value: 420, configurable: true });
  click("next");
  await flushPromises();
  expect(window.scrollTo).toHaveBeenLastCalledWith(0, 0);
  Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
  respond = () => new Response(page("First", ""), { headers: { "Content-Type": "text/html" } });
  history.back();
  await vi.waitFor(() => expect(document.title).toBe("First"));
  expect(window.scrollTo).toHaveBeenLastCalledWith(0, 420);
});

test("an open picture closes when Back leaves its page, and playback goes on", async () => {
  // jsdom knows <dialog> but not its methods.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event("close")); };
  document.body.append(overlays);
  player.key = "http://localhost:3000/api/1/";
  player.playing = true;
  respond = () => new Response(page("Second", `<a id="photo" href="/a.jpg" data-cv-image><img src="/s.jpg"></a>`), { headers: { "Content-Type": "text/html" } });
  click("next");
  await flushPromises();
  click("photo");
  await flushPromises();
  expect(document.querySelector("dialog")!.open).toBe(true);

  respond = () => new Response(page("First", ""), { headers: { "Content-Type": "text/html" } });
  history.back();
  await vi.waitFor(() => expect(document.title).toBe("First"));
  expect(document.querySelector("dialog")!.open).toBe(false);
  expect(document.activeElement?.id).toBe("cv-main");
  expect(player.playing).toBe(true);
});

test("a broken island leaves its server markup and the others alone", () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  document.body.innerHTML = `<i data-cv-island="probe" data-cv-props="{broken">server</i><i data-cv-island="probe" data-cv-props='{"name":"ok"}'></i>`;
  enter(document);
  expect([...document.querySelectorAll("i")].map((element) => element.textContent)).toEqual(["server", "probe ok"]);
  expect(error).toHaveBeenCalledTimes(1);
  error.mockRestore();
});
