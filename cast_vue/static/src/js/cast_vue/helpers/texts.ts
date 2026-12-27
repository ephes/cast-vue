// The app's own texts. English is built in and serves as the key; a page in
// another language hands over its translations as JSON (`cast_vue_texts` in
// base.html). Every text used here is also listed in cast_vue/texts.py.
let translations: Record<string, string> = {};

export function loadTexts(): void {
  translations = {};
  try {
    translations = JSON.parse(document.getElementById("cast-vue-texts")?.textContent || "{}") ?? {};
  } catch {
    // Without usable translations the app stays English.
  }
}
loadTexts();

// Fills Python-style placeholders such as `%(title)s`.
export function t(english: string, values: Record<string, string | number> = {}): string {
  return (translations[english] || english).replace(/%\((\w+)\)s/g, (placeholder, name) => String(values[name] ?? placeholder));
}
