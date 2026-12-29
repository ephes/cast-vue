// Time helpers shared by the audio player, chapters and transcript.
import { t } from "./texts";

// "01:02:03.500", "2:03", "75.5" or 75.5 -> seconds; anything else -> null.
export function parseClock(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value !== "string") return null;
  const parts = value.trim().split(":");
  if (parts.length === 0 || parts.length > 3 || parts.some((part) => !/^\d+(\.\d+)?$/.test(part))) return null;
  const seconds = parts.reduce((total, part) => total * 60 + Number(part), 0);
  return Number.isFinite(seconds) ? seconds : null;
}

// 75 -> "1:15", 3723 -> "1:02:03"
export function formatTime(value: number): string {
  const total = Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

// 3723 -> "1 hour 2 minutes 3 seconds" (for screen readers)
export function spokenTime(value: number): string {
  const total = Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const spoken: string[] = [];
  if (hours > 0) spoken.push(hours === 1 ? t("1 hour") : t("%(count)s hours", { count: hours }));
  if (minutes > 0) spoken.push(minutes === 1 ? t("1 minute") : t("%(count)s minutes", { count: minutes }));
  if (seconds > 0 || total === 0) spoken.push(seconds === 1 ? t("1 second") : t("%(count)s seconds", { count: seconds }));
  return spoken.join(" ");
}

// 754 -> "13 min", 4663 -> "1 h 18 min"
export function formatDuration(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "";
  const minutes = Math.max(1, Math.round(value / 60));
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest === 0 ? `${Math.floor(minutes / 60)} h` : `${Math.floor(minutes / 60)} h ${rest} min`;
}

// 1.5 -> 1.5× or 1,5×, in the language of the page.
export function formatRate(rate: number): string {
  return `${rate.toLocaleString(document.documentElement.lang || undefined)}×`;
}

// 2831155 -> 2.7 MB or 2,7 MB, in the language of the page.
export function formatSize(bytes: number): string {
  if (!(bytes > 0)) return "";
  const megabytes = bytes / 1048576;
  const digits = megabytes < 10 ? 1 : 0;
  const options = { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false };
  return `${megabytes.toLocaleString(document.documentElement.lang || undefined, options)} MB`;
}
