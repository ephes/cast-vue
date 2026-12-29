import { afterEach, expect, test } from "vitest";
import { mount } from "@vue/test-utils";
import PlayerBar from "@/components/PlayerBar.vue";
import { player, resetPlayerForTests } from "@/player/engine";

afterEach(() => resetPlayerForTests());

async function render(url = "") {
  const wrapper = mount(PlayerBar, { global: { stubs: { transition: false } } });
  player.key = "http://localhost:3000/api/1/";
  player.ref = { apiUrl: "/api/1/", title: "Episode", url };
  player.status = "ready";
  player.duration = 96;
  player.currentTime = 30;
  await wrapper.vm.$nextTick();
  return wrapper;
}

test("shows the loaded episode, links to its post and hides behind a visible inline player", async () => {
  const wrapper = await render("/show/episode/");
  expect(wrapper.find("a.cv-player-bar__title").attributes("href")).toBe("/show/episode/");
  expect(wrapper.find(".cv-player__time").text()).toBe("0:30");
  expect(document.documentElement.style.getPropertyValue("--cv-bar-h")).toMatch(/px$/);
  player.inlineVisible = 1;
  await wrapper.vm.$nextTick();
  expect(wrapper.find(".cv-player-bar").exists()).toBe(false);
  wrapper.unmount();
});

test("keeps the title plain when the page of the episode is unknown", async () => {
  const wrapper = await render();
  expect(wrapper.find("a.cv-player-bar__title").exists()).toBe(false);
  expect(wrapper.find("span.cv-player-bar__title").text()).toBe("Episode");
  await wrapper.find('[aria-label="Close player"]').trigger("click");
  expect(player.key).toBe("");
  wrapper.unmount();
});

test("marks the chapters of the episode along the bar", async () => {
  const wrapper = await render();
  player.meta = { chapters: [{ start: 24, title: "One" }, { start: 48, title: "Two" }, { start: 200, title: "Beyond" }] } as unknown as typeof player.meta;
  await wrapper.vm.$nextTick();
  const stops = wrapper.findAll<HTMLElement>(".cv-seek__stop");
  expect(stops.map((stop) => stop.element.style.getPropertyValue("--cv-at"))).toEqual(["25%", "50%"]);
  expect(stops.map((stop) => stop.classes("is-passed"))).toEqual([true, false]);
  wrapper.unmount();
});

test("tells in the bar when an episode cannot be played", async () => {
  const wrapper = await render("/show/episode/");
  player.status = "error";
  player.error = "The audio could not be loaded.";
  await wrapper.vm.$nextTick();
  expect(wrapper.get('[role="alert"]').text()).toBe("The audio could not be loaded.");
  expect(wrapper.get(".cv-player-bar__title").text()).toBe("Episode");
  wrapper.unmount();
});
