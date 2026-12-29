import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import AudioPlayer from "@/components/AudioPlayer.vue";
import TranscriptPanel from "@/components/TranscriptPanel.vue";
import { clearEpisodeCacheForTests } from "@/player/episode";
import { mountIslands, unmountIslands } from "@/helpers/islands";
import { player, resetPlayerForTests } from "@/player/engine";
import { memoryStorage, podlove } from "./fixtures";

const API = "/cast/api/audios/podlove/1/post/4/";
let respond: () => Response;
let play: ReturnType<typeof vi.fn>;
const mounted: ReturnType<typeof mount>[] = [];

function render(props: Record<string, unknown> = {}) {
  const wrapper = mount(AudioPlayer, { props: { apiUrl: API, title: "Episode", url: "/show/episode/", ...props } });
  mounted.push(wrapper);
  return wrapper;
}

beforeEach(() => {
  vi.stubGlobal("localStorage", memoryStorage());
  clearEpisodeCacheForTests();
  respond = () => new Response(JSON.stringify(podlove()));
  play = vi.fn(function (this: HTMLAudioElement) { this.dispatchEvent(new Event("play")); return Promise.resolve(); });
  vi.spyOn(window.HTMLMediaElement.prototype, "play").mockImplementation(play as any);
  vi.spyOn(window.HTMLMediaElement.prototype, "pause").mockImplementation(function (this: HTMLAudioElement) { this.dispatchEvent(new Event("pause")); });
  vi.spyOn(window.HTMLMediaElement.prototype, "load").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn(async () => respond()));
});
afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount());
  resetPlayerForTests();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("AudioPlayer.vue full player", () => {
  test("shows duration, chapters, transcript and download before playing", async () => {
    const wrapper = render();
    await flushPromises();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(wrapper.find(".cv-player__total").text()).toBe("−1:36");
    expect(wrapper.find('input[type="range"]').attributes("aria-valuetext")).toBe("0 seconds of 1 minute 36 seconds");
    expect(wrapper.find(".cv-player__chapter").text()).toContain("Intro");
    expect(wrapper.find("a[download]").attributes("href")).toBe("https://cdn.invalid/a.mp3");
    expect(play).not.toHaveBeenCalled();

    expect(wrapper.findAll(".cv-stop__button").map((item) => item.text())).toEqual(["0:00Intro", "0:40Second"]);

    expect(wrapper.findComponent(TranscriptPanel).exists()).toBe(false);
    await wrapper.findAll(".cv-player__tool").find((tab) => tab.text().includes("Transcript"))!.trigger("click");
    await flushPromises();
    expect(wrapper.findComponent(TranscriptPanel).text()).toContain("First line");
  });

  test.each([[true, 1], [false, 0]])("opens the transcript beside the chapters when playing on a wide screen: %s", async (wide, panels) => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: wide })));
    const wrapper = render({});
    await flushPromises();
    await wrapper.find(".cv-player__play").trigger("click");
    player.playing = true;
    await flushPromises();
    expect(wrapper.findAllComponents(TranscriptPanel)).toHaveLength(panels);
    vi.unstubAllGlobals();
  });

  // As the page exchange does it: it scrolls right after mounting, so the
  // transcript has to be there, or not, from the first render on.
  test.each([["", true], ["--cv-stacked: 1", false]])("a player of the playing episode, mounted in '%s', shows the transcript at once: %s", async (style, shown) => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
    const first = render({});
    await flushPromises();
    await first.find(".cv-player__play").trigger("click");
    player.playing = true;
    await flushPromises();
    document.body.innerHTML = `<div data-cv-island="player" data-cv-props="" style="${style}"></div>`;
    const slot = document.body.firstElementChild as HTMLElement;
    slot.dataset.cvProps = JSON.stringify({ apiUrl: API, title: "Episode", url: "/show/episode/" });
    mountIslands({ player: AudioPlayer });
    expect(Boolean(slot.querySelector(".cv-transcript"))).toBe(shown);
    unmountIslands(document.body);
    document.body.innerHTML = "";
    vi.unstubAllGlobals();
  });

  test("two players on one page name their own parts", async () => {
    document.body.innerHTML = [1, 2].map((id) => `<div data-cv-island="player" data-cv-props='{"apiUrl": "/api/${id}/"}'></div>`).join("");
    mountIslands({ player: AudioPlayer });
    await flushPromises();
    for (const slot of document.querySelectorAll<HTMLElement>("[data-cv-island]")) {
      const transcript = [...slot.querySelectorAll<HTMLElement>(".cv-player__tool")].find((tool) => tool.textContent!.includes("Transcript"))!;
      transcript.click();
      await flushPromises();
      const controls = [...slot.querySelectorAll("[aria-controls]")].map((button) => button.getAttribute("aria-controls")!);
      expect(controls).toHaveLength(2);
      for (const id of controls) expect(slot.contains(document.getElementById(id)), id).toBe(true);
    }
    unmountIslands(document.body);
    document.body.innerHTML = "";
  });

  test("hands over to the player bar when its display leaves the screen", async () => {
    let report: (entries: { isIntersecting: boolean }[]) => void = () => {};
    const observed: Element[] = [];
    vi.stubGlobal("IntersectionObserver", class {
      constructor(callback: typeof report) { report = callback; }
      observe(element: Element) { observed.push(element); }
      disconnect() {}
    });
    const wrapper = render();
    await flushPromises();
    expect(observed).toEqual([wrapper.find(".cv-player__display").element]);
    report([{ isIntersecting: true }]);
    await wrapper.find(".cv-player__play").trigger("click");
    await flushPromises();
    expect(player.inlineVisible).toBe(1);
    report([{ isIntersecting: false }]);
    await flushPromises();
    expect(player.inlineVisible).toBe(0);
  });

  test("shows the episode from the page without a request and loads only the transcript on demand", async () => {
    const { transcripts: _, ...page } = podlove();
    const wrapper = render({ episode: { ...page, duration: 96, transcript: true } });
    await flushPromises();
    expect(fetch).not.toHaveBeenCalled();
    expect(wrapper.find(".cv-player__total").text()).toBe("−1:36");
    expect(wrapper.findAll(".cv-stop")).toHaveLength(2);
    await wrapper.find(".cv-player__play").trigger("click");
    await flushPromises();
    expect(play).toHaveBeenCalledTimes(1);
    expect(fetch).not.toHaveBeenCalled();

    respond = () => new Response("gone", { status: 500 });
    const button = wrapper.findAll(".cv-player__tool").find((tool) => tool.text().includes("Transcript"))!;
    await button.trigger("click");
    expect(wrapper.find('.cv-player__panel [role="status"]').text()).toBe("Loading…");
    await flushPromises();
    expect(wrapper.find('[role="alert"]').text()).toContain("Could not load the transcript");
    respond = () => new Response(JSON.stringify(podlove()));
    await wrapper.find('[role="alert"] button').trigger("click");
    await flushPromises();
    expect(wrapper.findComponent(TranscriptPanel).text()).toContain("First line");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  test("moves the travelled part along the stops", async () => {
    const wrapper = render();
    await flushPromises();
    await wrapper.find(".cv-player__play").trigger("click");
    await flushPromises();
    player.currentTime = 68;
    await flushPromises();
    const passed = wrapper.findAll<HTMLElement>(".cv-stop").map((stop) => stop.element.style.getPropertyValue("--cv-passed"));
    expect(passed[0]).toBe("1");
    expect(Number(passed[1])).toBeCloseTo(0.5, 1);
  });

  test("plays through the shared engine and jumps to a chapter", async () => {
    const wrapper = render();
    await flushPromises();
    await wrapper.find(".cv-player__play").trigger("click");
    await flushPromises();
    expect(play).toHaveBeenCalledTimes(1);
    expect(player.ref).toMatchObject({ apiUrl: API, title: "Episode", url: "/show/episode/" });
    expect(wrapper.find(".cv-player__play").attributes("aria-label")).toBe("Pause");
    expect(fetch).toHaveBeenCalledTimes(1); // the engine reuses the player's episode data

    await wrapper.findAll(".cv-stop__button")[1].trigger("click");
    await flushPromises();
    expect(player.currentTime).toBeCloseTo(40.03);
    expect(wrapper.find(".cv-stop.is-active").text()).toContain("Second");

    await wrapper.find(".cv-player").trigger("keydown", { key: "k" });
    expect(player.playing).toBe(false);
    await wrapper.find(".cv-player").trigger("keydown", { key: "m" });
    expect(player.muted).toBe(true);
  });

  test("reports a failed load and retries", async () => {
    respond = () => new Response("gone", { status: 500 });
    const wrapper = render();
    await flushPromises();
    expect(wrapper.find('[role="alert"]').text()).toContain("Could not load the player");
    respond = () => new Response(JSON.stringify(podlove()));
    await wrapper.find('[role="alert"] button').trigger("click");
    await flushPromises();
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(wrapper.find(".cv-player__total").text()).toBe("−1:36");
  });
});
