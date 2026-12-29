import { afterEach, expect, test } from "vitest";
import { mount } from "@vue/test-utils";
import CommentItem from "@/components/CommentItem.vue";
import TranscriptPanel from "@/components/TranscriptPanel.vue";
import styles from "../css/cast_vue/styles.css?raw";

// In a flex row `break-word` does not help: the row still gets as wide as its
// longest word. jsdom has no layout, so this looks at the cascaded value.
const name = "W".repeat(50);

const wrapOf = (selector: string) => getComputedStyle(document.querySelector(selector)!).getPropertyValue("overflow-wrap");

function addStyles() {
  const style = document.createElement("style");
  style.textContent = styles;
  document.head.append(style);
}

afterEach(() => {
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

test("a long name of a commenter or speaker breaks instead of widening the page", () => {
  addStyles();
  const comment = { id: 1, parent: null, user: name, date: "2023-05-26", comment: "Hello" };
  const attachTo = document.body;
  const item = mount(CommentItem, { attachTo, props: { comment, comments: [comment], commentsEnabled: false } });
  const cues = [{ start: 0, end: 5, speaker: name, text: "Hello" }];
  const panel = mount(TranscriptPanel, { attachTo, props: { cues, currentTime: 0, active: false } });
  expect(wrapOf(".cv-comment__user")).toBe("anywhere");
  expect(wrapOf(".cv-transcript__speaker")).toBe("anywhere");
  item.unmount();
  panel.unmount();
});

test.each([
  ["the name of the blog", '<a class="cv-brand">'],
  ["an entry of the navigation", '<nav class="cv-nav"><a>'],
  ["a link in the footer", '<nav class="cv-footer__links cv-links"><a>'],
  ["a tag", '<ul class="cv-facet__list"><li><a>'],
  ["an active filter", '<a class="cv-active__filter">'],
  ["a further audio", '<p class="cv-entry__audio">'],
  ["a chapter", '<span class="cv-stop__title">'],
  ["the title in the player", '<article class="cv-post"><div class="cv-player-slot"><p class="cv-player__chapter">'],
  ["a host or guest", '<span class="episode-contributors__name">'],
  ["a speaker on the transcript page", '<div class="cv-transcript-page__meta"><strong>'],
])("%s breaks a long word", (_, markup) => {
  addStyles();
  document.body.innerHTML = markup;
  let element = document.body.firstElementChild!;
  while (element.firstElementChild) element = element.firstElementChild;
  expect(getComputedStyle(element).getPropertyValue("overflow-wrap")).toBe("anywhere");
});
