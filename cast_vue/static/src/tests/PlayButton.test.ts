import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import PlayButton from "@/components/PlayButton.vue";
import { clearEpisodeCacheForTests } from "@/player/episode";
import { player, resetPlayerForTests } from "@/player/engine";
import { memoryStorage, podlove } from "./fixtures";

beforeEach(() => {
  vi.stubGlobal("localStorage", memoryStorage());
  clearEpisodeCacheForTests();
  vi.spyOn(window.HTMLMediaElement.prototype, "play").mockImplementation(function (this: HTMLAudioElement) { this.dispatchEvent(new Event("play")); return Promise.resolve(); });
  vi.spyOn(window.HTMLMediaElement.prototype, "pause").mockImplementation(function (this: HTMLAudioElement) { this.dispatchEvent(new Event("pause")); });
  vi.spyOn(window.HTMLMediaElement.prototype, "load").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(podlove()))));
});
afterEach(() => {
  resetPlayerForTests();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("loads nothing until asked, then plays and shows the state", async () => {
  const wrapper = mount(PlayButton, { props: { apiUrl: "/api/1/", title: "Episode", url: "/show/episode/", duration: 754 } });
  const button = wrapper.get("button");
  expect(fetch).not.toHaveBeenCalled();
  expect(button.attributes("aria-label")).toBe("Play Episode, 13 min");
  expect(button.text()).toBe("13 min");
  await button.trigger("click");
  await flushPromises();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(player.ref?.url).toBe("/show/episode/");
  expect(button.attributes("aria-label")).toBe("Pause Episode");
  player.currentTime = 65;
  await flushPromises();
  expect(button.text()).toBe("1:05");
  await button.trigger("click");
  expect(button.attributes("aria-label")).toBe("Play Episode");
  wrapper.unmount();
});

test("offers to resume where the episode stopped", async () => {
  localStorage.setItem("cast-vue:player", JSON.stringify({ positions: { "http://localhost:3000/api/1/": 125 } }));
  const wrapper = mount(PlayButton, { props: { apiUrl: "/api/1/", duration: 754 } });
  await flushPromises();
  expect(wrapper.get("button").text()).toBe("Resume at 2:05");
  wrapper.unmount();
});

test("the stop of the episode in the list follows playback", async () => {
  const item = document.createElement("li");
  item.className = "cv-stream__item";
  const actions = item.appendChild(document.createElement("p"));
  actions.className = "cv-entry__actions";
  document.body.append(item);
  const wrapper = mount(PlayButton, { attachTo: actions, props: { apiUrl: "/api/1/", duration: 754 } });
  const extra = mount(PlayButton, { attachTo: item, props: { apiUrl: "/api/2/", duration: 60 } });
  await flushPromises();
  expect(item.classList.contains("is-current")).toBe(false);
  await wrapper.get("button").trigger("click");
  await flushPromises();
  expect(item.classList.contains("is-playing")).toBe(true);
  player.duration = 200;
  player.currentTime = 50;
  await flushPromises();
  expect(item.style.getPropertyValue("--cv-passed")).toBe("0.250");
  await wrapper.get("button").trigger("click");
  await flushPromises();
  expect(item.className).toBe("cv-stream__item is-current");
  extra.unmount();
  wrapper.unmount();
  item.remove();
});
