import { player } from "../player/engine";

// Links are ordinary page loads. Only while an episode is loaded in the player
// does the app fetch the next page itself and exchange the page content, so
// the audio element survives and playback continues without a gap. Everything
// the app cannot exchange (another theme, a file, an error) is left to the
// browser.

const SHELL = "cv-app";
const HEAD_TAGS = ['meta[name="description"]', 'meta[name="robots"]', 'link[rel="canonical"]'];

export interface PageSwapHooks {
  leave: (root: HTMLElement) => void;
  enter: (root: HTMLElement) => void;
}

let hooks: PageSwapHooks;
let request: AbortController | undefined;
let entry = 0;
const positions = new Map<number, number>();

const active = () => player.key !== "";

function assign(url: string): void {
  window.location.assign(url);
}

function samePage(url: URL): boolean {
  return url.pathname === window.location.pathname && url.search === window.location.search;
}

// Entries of this history that the app made (or left) carry their number.
function markEntry(): void {
  if (typeof history.state?.cvEntry === "number") {
    entry = history.state.cvEntry;
    return;
  }
  entry = nextEntry();
  history.replaceState({ ...history.state, cvEntry: entry }, "");
}

function nextEntry(): number {
  return Date.now() + Math.random();
}

async function fetchPage(url: string, signal: AbortSignal): Promise<{ page: Document; url: string } | null> {
  const response = await fetch(url, { signal, headers: { Accept: "text/html" }, credentials: "same-origin" });
  const type = response.headers.get("Content-Type") ?? "";
  const target = new URL(response.url || url, window.location.href);
  if (!type.startsWith("text/html") || target.origin !== window.location.origin) {
    // A download or feed: do not read it here, the browser asks for it itself.
    void response.body?.cancel().catch(() => {});
    return null;
  }
  const page = new DOMParser().parseFromString(await response.text(), "text/html");
  const sameShell = page.getElementById(SHELL) !== null && page.documentElement.lang === document.documentElement.lang;
  return sameShell ? { page, url: target.href } : null;
}

function exchange(page: Document): void {
  const current = document.getElementById(SHELL)!;
  const next = document.importNode(page.getElementById(SHELL)!, true);
  // A picture open in the viewer belongs to the page that goes.
  document.querySelector<HTMLDialogElement>("#cv-overlays dialog[open]")?.close();
  hooks.leave(current);
  current.replaceWith(next);
  document.title = page.title;
  for (const selector of HEAD_TAGS) {
    document.head.querySelector(selector)?.remove();
    const tag = page.head.querySelector(selector);
    if (tag) document.head.append(document.importNode(tag, true));
  }
  hooks.enter(next);
}

function scrollToPlace(url: URL, top: number | undefined): void {
  let target: HTMLElement | null = null;
  try {
    target = url.hash ? document.getElementById(decodeURIComponent(url.hash.slice(1))) : null;
  } catch {
    // A malformed fragment names no element.
  }
  if (top !== undefined) window.scrollTo(0, top);
  else if (target) target.scrollIntoView();
  else window.scrollTo(0, 0);
}

function focusContent(): void {
  // Screen readers and the keyboard continue in the new content.
  document.getElementById("cv-main")?.focus({ preventScroll: true });
}

// The reader stays on this page: a page that is still loading must not replace it.
export function cancelVisit(): void {
  request?.abort();
  request = undefined;
  document.documentElement.removeAttribute("data-cv-loading");
}

async function visit(href: string, options: { restore?: number } = {}): Promise<void> {
  request?.abort();
  const owner = new AbortController();
  request = owner;
  const back = options.restore !== undefined;
  document.documentElement.setAttribute("data-cv-loading", "");
  try {
    const result = await fetchPage(href, owner.signal);
    if (owner !== request) return;
    if (!result) {
      // Going back, the address already names the page: load it there.
      if (back) window.location.reload();
      else assign(href);
      return;
    }
    const url = new URL(result.url);
    const hash = new URL(href, window.location.href).hash;
    if (hash) url.hash = hash;
    const update = () => {
      // A transition calls this a moment later; the reader may have chosen something else by then.
      if (owner !== request) return;
      if (!back) {
        markEntry();
        positions.set(entry, window.scrollY);
        history.scrollRestoration = "manual";
        entry = nextEntry();
        history.pushState({ cvEntry: entry }, "", url.href);
      }
      exchange(result.page);
      scrollToPlace(url, back ? options.restore : undefined);
      focusContent();
    };
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (typeof document.startViewTransition === "function" && !reduced && !document.hidden) {
      const transition = document.startViewTransition(update);
      // A skipped transition still exchanges the page.
      transition.ready.catch(() => {});
      await transition.updateCallbackDone;
    } else {
      update();
    }
  } catch (cause) {
    if (owner !== request || owner.signal.aborted) return;
    console.error("cast-vue: could not exchange the page", cause);
    if (back) window.location.reload();
    else assign(href);
  } finally {
    if (owner === request) document.documentElement.removeAttribute("data-cv-loading");
  }
}

function onClick(event: MouseEvent): void {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = (event.target as Element | null)?.closest?.("a");
  if (!link || !link.href || link.hasAttribute("download")) return;
  if (link.target && link.target !== "_self") return;
  const url = new URL(link.href, window.location.href);
  if (url.origin !== window.location.origin) return;
  if (samePage(url) && url.hash) {
    // The browser jumps by itself. Where the app restores positions, note the place for Back.
    if (history.scrollRestoration === "manual") {
      markEntry();
      history.replaceState({ ...history.state, cvTop: window.scrollY }, "");
    }
    return;
  }
  if (!active()) return;
  event.preventDefault();
  void visit(url.href);
}

function onSubmit(event: SubmitEvent): void {
  if (!active() || event.defaultPrevented) return;
  const form = event.target as HTMLFormElement;
  if (form.method !== "get" || (form.target && form.target !== "_self")) return;
  const url = new URL(form.action, window.location.href);
  if (url.origin !== window.location.origin) return;
  const data = new FormData(form, event.submitter);
  url.search = new URLSearchParams([...data].filter((pair): pair is [string, string] => typeof pair[1] === "string")).toString();
  event.preventDefault();
  void visit(url.href);
}

function onPopState(event: PopStateEvent): void {
  if (typeof event.state?.cvEntry !== "number") return;
  if (event.state.cvEntry === entry) {
    // Between two places of the same page.
    if (history.scrollRestoration === "manual") {
      scrollToPlace(new URL(window.location.href), event.state.cvTop);
    }
    return;
  }
  positions.set(entry, window.scrollY);
  entry = event.state.cvEntry;
  void visit(window.location.href, { restore: positions.get(entry) ?? 0 });
}

// The entry the browser adds for an anchor belongs to the page around it.
function onHashChange(): void {
  if (history.scrollRestoration === "manual" && history.state?.cvEntry === undefined) {
    history.replaceState({ ...history.state, cvEntry: entry }, "");
  }
}

export function installPageSwap(pageHooks: PageSwapHooks): void {
  hooks = pageHooks;
  if (typeof history.state?.cvEntry === "number") {
    // Reloaded in the middle of exchanged pages: the browser restores the position again.
    entry = history.state.cvEntry;
    history.scrollRestoration = "auto";
  }
  document.addEventListener("click", onClick);
  document.addEventListener("submit", onSubmit);
  window.addEventListener("popstate", onPopState);
  window.addEventListener("hashchange", onHashChange);
}
