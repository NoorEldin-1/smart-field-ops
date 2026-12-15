import type { Priority } from "@sfo/shared";

export const PRIORITY_STYLE: Record<Priority, { tag: string; color: string }> = {
  CRITICAL: { tag: "solid-crit", color: "var(--crit)" },
  HIGH: { tag: "crit", color: "#D07A63" },
  MEDIUM: { tag: "warn", color: "var(--warn)" },
  LOW: { tag: "", color: "#BFC5B8" },
};

export const STATUS_TAG: Record<string, string> = { OPEN: "", PARTS_READY: "ok", IN_PROGRESS: "ai", RESOLVED: "ok" };
export const STOCK_TAG: Record<string, string> = { IN_STOCK: "ok", PARTIAL: "warn", OUT_OF_STOCK: "crit" };
export const TRADE_ICON = { ELECTRICAL: "zap", HVAC: "snow", PLUMBING: "drop", GENERAL: "wrench" } as const;

/** Splits a duration in minutes into parts the translator formats. */
export function durationParts(totalMin: number): { key: "min" | "hm" | "h"; values: Record<string, number> } {
  const m = Math.max(0, Math.round(totalMin));
  if (m < 60) return { key: "min", values: { n: m } };
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? { key: "h", values: { n: h } } : { key: "hm", values: { h, m: r } };
}

export function minutesBetween(a: Date | string, b: Date | string): number {
  return (new Date(b).getTime() - new Date(a).getTime()) / 60_000;
}

export const pct = (v: number | null | undefined, digits = 1) =>
  v === null || v === undefined ? "—" : `${(v * 100).toFixed(digits).replace(/\.0$/, "")}%`;

export const seconds = (ms: number) => (ms / 1000).toFixed(1);

export function fmtTime(iso: string, locale: string): string {
  return new Date(iso).toLocaleTimeString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-GB", {
    hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Riyadh",
  });
}

export function fmtDateTime(iso: string, locale: string): string {
  return new Date(iso).toLocaleString(locale === "ar" ? "ar-SA-u-nu-latn-ca-gregory" : "en-GB", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Riyadh",
  });
}

export const initials = (name: string) => name.split(/[\s-]+/).filter(Boolean).map((x) => x[0]).join("").slice(0, 2).toUpperCase();

export const formKey = (v: string) => v.trim().replace(/\s+/g, "_");
