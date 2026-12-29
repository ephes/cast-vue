import { t } from "./texts";

const labels: Record<string, () => string> = {
  name: () => t("Name"),
  email: () => t("Email"),
  title: () => t("Title"),
  comment: () => t("Comment"),
};

// django-cast sends the errors of each field as rendered HTML. The reader gets
// their text, with the label of the field: "Comment: This field is required."
export function commentErrors(errors: Record<string, unknown> | string): string {
  const fields: [string, unknown][] = typeof errors === "string" ? [["", errors]] : Object.entries(errors ?? {});
  return fields.map(([field, html]) => {
    const page = new DOMParser().parseFromString(String(html ?? ""), "text/html");
    const text = (page.body.textContent ?? "").replace(/\s+/g, " ").trim();
    return text && labels[field] ? `${labels[field]()}: ${text}` : text;
  }).filter(Boolean).join(" ");
}
