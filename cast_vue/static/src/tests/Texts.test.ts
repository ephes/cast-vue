import { afterEach, describe, expect, test } from "vitest";
import { mount } from "@vue/test-utils";
import CommentForm from "@/components/CommentForm.vue";
import { loadTexts, t } from "@/helpers/texts";
import { spokenTime } from "@/helpers/time";

function handOver(texts: Record<string, string> | string): void {
  document.getElementById("cast-vue-texts")?.remove();
  const script = document.createElement("script");
  script.id = "cast-vue-texts";
  script.type = "application/json";
  script.textContent = typeof texts === "string" ? texts : JSON.stringify(texts);
  document.head.append(script);
  loadTexts();
}

afterEach(() => {
  document.getElementById("cast-vue-texts")?.remove();
  loadTexts();
});

describe("texts of the app", () => {
  test("are English without translations, also when the JSON is unusable", () => {
    expect(t("Skip to content")).toBe("Skip to content");
    expect(t("Page %(page)s of %(total)s", { page: 2, total: 5 })).toBe("Page 2 of 5");
    handOver("{broken");
    expect(t("Skip to content")).toBe("Skip to content");
    handOver("null");
    expect(t("Skip to content")).toBe("Skip to content");
  });

  test("use the page's translations and keep English for the rest", () => {
    handOver({ "Page %(page)s of %(total)s": "Seite %(page)s von %(total)s", "1 hour": "1 Stunde", "%(count)s seconds": "%(count)s Sekunden" });
    expect(t("Page %(page)s of %(total)s", { page: 2, total: 5 })).toBe("Seite 2 von 5");
    expect(spokenTime(3605)).toBe("1 Stunde 5 Sekunden");
    expect(t("Read more")).toBe("Read more");
  });

  test("a value that looks like a placeholder or a replacement pattern stays as it is", () => {
    expect(t("Search: %(query)s", { query: "$& %(query)s" })).toBe("Search: $& %(query)s");
  });

  test("components show the translations", () => {
    handOver({ "Leave a comment": "Kommentar schreiben", "Send comment": "Kommentar senden" });
    const form = mount(CommentForm);
    expect(form.get("h3").text()).toBe("Kommentar schreiben");
    expect(form.get("button").text()).toBe("Kommentar senden");
  });
});
