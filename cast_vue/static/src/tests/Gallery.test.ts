import { afterEach, beforeAll, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import PageOverlays from "@/components/PageOverlays.vue";

beforeAll(() => {
  // jsdom knows <dialog> but not its methods.
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) { this.open = true; });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event("close")); });
});
afterEach(() => { document.body.innerHTML = ""; });

const photo = (name: string) => `<a href="/large-${name}.jpg" data-cv-image><picture>
  <source type="image/avif" data-modal-srcset="/${name}.avif 1x"><img alt="${name}" src="/${name}.jpg"></picture></a>`;

test("opens a thumbnail in the viewer and steps only through its own gallery", async () => {
  document.body.innerHTML = `
    <div class="cast-gallery-container">${photo("a")}${photo("b")}</div>
    <div class="cast-gallery-container">${photo("b")}<figure>${photo("c")}<figcaption> A caption </figcaption></figure></div>`;
  const wrapper = mount(PageOverlays, { attachTo: document.body });
  const second = document.querySelectorAll(".cast-gallery-container")[1].querySelector("img")!;
  const click = new MouseEvent("click", { bubbles: true, cancelable: true });
  second.dispatchEvent(click);
  await flushPromises();
  expect(click.defaultPrevented).toBe(true);
  const image = () => new URL(wrapper.get(".cv-viewer__image").attributes("src")!).pathname;
  expect(image()).toBe("/large-b.jpg");
  expect(wrapper.get(".cv-viewer__step--prev").attributes("disabled")).toBeDefined();
  const caption = () => wrapper.get(".cv-viewer__caption").text();
  expect(caption()).toBe("b");  // The alternative text, where there is no caption.
  const next = wrapper.get<HTMLButtonElement>(".cv-viewer__step--next");
  next.element.focus();
  await next.trigger("click");
  await flushPromises();
  // The button is disabled now; without the focus in the dialog the arrow keys would be dead.
  expect(document.activeElement).toBe(wrapper.get("dialog").element);
  expect(caption()).toBe("A caption");
  expect(image()).toBe("/large-c.jpg");
  expect(wrapper.get(".cv-viewer__step--next").attributes("disabled")).toBeDefined();
  await wrapper.get("dialog").trigger("keydown", { key: "ArrowLeft" });
  expect(image()).toBe("/large-b.jpg");
  await wrapper.get("dialog").trigger("keydown", { key: "ArrowLeft" });
  expect(image()).toBe("/large-b.jpg");  // The first one stays.
  await wrapper.get('[aria-label="Close image viewer"]').trigger("click");
  expect(wrapper.find(".cv-viewer__image").exists()).toBe(false);
  wrapper.unmount();
});

test("leaves a click with a modifier key to the browser", () => {
  document.body.innerHTML = photo("a");
  const wrapper = mount(PageOverlays, { attachTo: document.body });
  document.addEventListener("click", (event) => event.preventDefault(), { once: true });
  document.querySelector("img")!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, metaKey: true }));
  expect(wrapper.find(".cv-viewer__image").exists()).toBe(false);
  wrapper.unmount();
});
