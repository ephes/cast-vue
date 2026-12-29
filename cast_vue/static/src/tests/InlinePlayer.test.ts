import { afterEach, expect, test } from "vitest";
import styles from "../css/cast_vue/styles.css?raw";

// jsdom knows neither layout nor container queries, so these tests read the
// rules: a player inside a text is arranged by the width of its column, and in
// a narrow column exactly as on a phone.
const flat = styles.replace(/\/\*.*?\*\//gs, "").replace(/\s+/g, " ");
const query = "@container cv-inline-player (max-width: 43.99rem) {";
const [phone, narrow = ""] = flat.split(query);

function declaration(css: string, selector: string, property: string) {
  const rule = css.split(/(?<=[{}])/).findIndex((part) => part.trim() === `${selector} {`);
  const body = css.split(/(?<=[{}])/)[rule + 1] ?? "";
  return body.replace("}", "").split(";").map((part) => part.trim()).find((part) => part.startsWith(`${property}:`))?.slice(property.length + 1).trim();
}

afterEach(() => {
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

test("only a player inside a text is measured by its column", () => {
  expect(flat.split("cv-inline-player")).toHaveLength(5);
  expect(declaration(flat, ".block-audio", "container")).toBe("cv-inline-player / inline-size");
  expect(flat).toContain(query);
  // Chapters and transcript need more room side by side than the display.
  const [, stacked = ""] = flat.split("@container cv-inline-player (max-width: 65.99rem) {");
  expect(declaration(stacked, ".cv-player-slot", "--cv-stacked")).toBe("1");
  expect(declaration(stacked, ".cv-player__route", "display")).toBe("block");
});

test.each([
  ...["--cv-w", "--cv-x", "--cv-gap", "--cv-end", "--cv-start", "--cv-text"].map((name) => [".cv-player", name, ":root"]),
  [".cv-player__display", "grid-template"],
  [".cv-player__display", "align-items"],
  [".cv-player__display", "padding"],
  [".cv-player__display .cv-player__play", "width", ".cv-player__play"],
  [".cv-player__display .cv-player__play", "height", ".cv-player__play"],
  [".cv-player__time", "font-size"],
  [".block-audio .cv-player__chapter", "margin-top", ".cv-player__chapter"],
  [".block-audio .cv-player__chapter", "font-weight", ".cv-player__chapter"],
  [".block-audio .cv-player__chapter", "line-height", ".cv-player__chapter"],
  [".cv-player__controls", "min-height"],
  [".cv-seek", "--cv-thumb"],
  [".cv-stop", "min-height"],
  [".cv-stop__button", "gap"],
  [".cv-stop__button", "justify-content"],
  [".cv-stop__button", "width"],
  [".cv-stop__button", "margin-left"],
  [".cv-stop__title", "order"],
  [".cv-transcript", "max-height"],
  [".cv-transcript", "margin-bottom"],
  [".cv-transcript--loading", "height"],
])("in a narrow column %s has the %s of a phone", (selector, property, onPhone = selector) => {
  const value = declaration(narrow, selector, property);
  expect(value).toBeTruthy();
  expect(value).toBe(declaration(phone, onPhone, property));
});

// The gutter of the page grows with the window: at 1920 pixels it left no room for the title.
test("in a wide column the player does not take the gutter of the window", () => {
  const [, wide = ""] = flat.split("@container cv-inline-player (min-width: 44rem) {");
  const page = flat.slice(flat.indexOf("--cv-gutter: max(3rem, (100vw - 84rem) / 2)"));
  expect(declaration(wide, ".cv-player", "--cv-gutter")).toBe("3rem");
  for (const name of ["--cv-x", "--cv-end"]) expect(page).toContain(`${name}: ${declaration(wide, ".cv-player", name)};`);
  expect(declaration(wide, ".cv-player", "--cv-text")).toBe(declaration(phone, ":root", "--cv-text"));
});

test("a long word in the title of a player inside a text breaks", () => {
  const style = document.createElement("style");
  style.textContent = styles;
  document.head.append(style);
  document.body.innerHTML = '<div class="block-audio"><div class="cv-player-slot"><p class="cv-player__chapter"></p></div></div>';
  expect(getComputedStyle(document.querySelector("p")!).getPropertyValue("overflow-wrap")).toBe("anywhere");
});
