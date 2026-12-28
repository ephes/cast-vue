import { expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import TranscriptPanel from "@/components/TranscriptPanel.vue";

const cues = [
  { start: 0, end: 5, speaker: "Mara", text: "Welcome to the show." },
  { start: 5, end: 9, speaker: "Mara", text: "Today: boring technology." },
  { start: 9, end: 14, speaker: "Tom", text: "I like boring." },
  { start: 14, end: 20, speaker: "Mara", text: "So do I." },
];

test("groups cues by speaker, marks the spoken cue and seeks on click", async () => {
  const wrapper = mount(TranscriptPanel, { props: { cues, currentTime: 6, active: true } });
  const runs = wrapper.findAll(".cv-transcript__run");
  expect(runs.map((run) => run.find(".cv-transcript__speaker").text())).toEqual(["Mara", "Tom", "Mara"]);
  expect(runs[0].findAll(".cv-transcript__cue")).toHaveLength(2);
  expect(wrapper.find(".cv-transcript__cue.is-active").text()).toBe("Today: boring technology.");
  expect(wrapper.findAll(".cv-transcript__run.is-active")).toHaveLength(1);

  await runs[1].find("button").trigger("click");
  await wrapper.findAll(".cv-transcript__cue")[3].trigger("click");
  expect(wrapper.emitted("seek")).toEqual([[9], [14]]);

  await wrapper.setProps({ active: false });
  expect(wrapper.find(".is-active").exists()).toBe(false);
});

test("search narrows the transcript and highlights matches", async () => {
  const wrapper = mount(TranscriptPanel, { props: { cues, currentTime: 0, active: false } });
  await wrapper.find("input").setValue("BORING");
  expect(wrapper.findAll(".cv-transcript__run")).toHaveLength(2);
  expect(wrapper.findAll("mark").map((mark) => mark.text())).toEqual(["boring", "boring"]);
  expect(wrapper.find('[role="status"]').text()).toBe("2 matches");
  // Matches can be reached and played from the keyboard; other lines stay out of the tab order.
  const cueButtons = wrapper.findAll('.cv-transcript__cue[role="button"]');
  expect(cueButtons.map((cue) => cue.attributes("tabindex"))).toEqual(["0", "0"]);
  await cueButtons[1].trigger("keydown", { key: "Enter" });
  expect(wrapper.emitted("seek")).toEqual([[9]]);
  await wrapper.find("input").setValue("");
  expect(wrapper.find(".cv-transcript__cue[tabindex]").exists()).toBe(false);
  await wrapper.find("input").setValue("BORING");
  await wrapper.find("input").setValue("nothing like this");
  expect(wrapper.find(".cv-transcript__runs").exists()).toBe(false);
  expect(wrapper.text()).toContain("Nothing in the transcript matches");
});

test("shows the first hit whenever the search changes", async () => {
  const wrapper = mount(TranscriptPanel, { props: { cues, currentTime: 0, active: false } });
  await wrapper.find("input").setValue("b");
  wrapper.get(".cv-transcript__runs").element.scrollTop = 400;
  await wrapper.find("input").setValue("bo");
  await flushPromises();
  const list = wrapper.get(".cv-transcript__runs").element;
  expect(list.scrollTop).toBe(0);

  // The hit stands 77 pixels below the visible part of the list.
  list.getBoundingClientRect = () => ({ bottom: 500 }) as DOMRect;
  const rect = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ bottom: 577 } as DOMRect);
  await wrapper.find("input").setValue("bor");
  await flushPromises();
  expect(list.scrollTop).toBe(77);
  rect.mockRestore();
});

test("transcripts without speakers are split into paragraphs", () => {
  const plain = Array.from({ length: 20 }, (_, index) => ({ start: index, end: index + 1, speaker: "", text: `Line ${index}.` }));
  const wrapper = mount(TranscriptPanel, { props: { cues: plain, currentTime: 0, active: false } });
  expect(wrapper.findAll(".cv-transcript__run")).toHaveLength(3);
  expect(wrapper.find(".cv-transcript__speaker").exists()).toBe(false);
});

test("opens at the words being spoken and returns there after a search", async () => {
  const scrolled = vi.fn();
  HTMLElement.prototype.scrollTo = scrolled as typeof HTMLElement.prototype.scrollTo;
  const wrapper = mount(TranscriptPanel, { props: { cues, currentTime: 15, active: true } });
  await flushPromises();
  expect(scrolled).toHaveBeenCalledTimes(1);
  expect(scrolled.mock.calls[0][0].behavior).toBe("auto");
  await wrapper.find("input").setValue("boring");
  await flushPromises();
  expect(scrolled).toHaveBeenCalledTimes(1);
  await wrapper.find("input").setValue("");
  await flushPromises();
  expect(scrolled).toHaveBeenCalledTimes(2);
  Reflect.deleteProperty(HTMLElement.prototype, "scrollTo");
});
