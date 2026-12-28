import { beforeAll, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import PageOverlays from "@/components/PageOverlays.vue";

// The app listens to clicks for as long as the page lives, so this test has a document of its own.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.open = true; });
});

test("opens a single picture of the text, but follows a link to a page", async () => {
  const block = (href: string) => `<div class="block-image"><a href="${href}"><picture><source type="image/avif" srcset="/s.avif 493w, /l.avif 1479w">
    <img alt="Stairs" src="/s.jpg" srcset="/s.jpg 493w, /l.jpg 1479w" width="493" height="740"></picture></a></div>`;
  document.body.innerHTML = block("/s.jpg?signed=1") + block("/about/");
  const wrapper = mount(PageOverlays, { attachTo: document.body });
  const [picture, linked] = document.querySelectorAll("img");
  document.addEventListener("click", (event) => { if (event.target === linked) event.preventDefault(); }, { once: false });
  linked.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  await flushPromises();
  expect(wrapper.find(".cv-viewer__image").exists()).toBe(false);
  picture.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  await flushPromises();
  const image = wrapper.get(".cv-viewer__image");
  expect([image.attributes("src"), image.attributes("sizes"), image.attributes("width")]).toEqual(["/l.jpg", "100vw", "493"]);
  expect(wrapper.get(".cv-viewer source").attributes("srcset")).toContain("/l.avif");
  wrapper.unmount();
});
