/**
 * How hard a machine works at a moment (0..1.1), from site hours and outdoor heat.
 * Saudi week: Friday and Saturday are the weekend. Times are Riyadh time (UTC+3, no DST).
 */
export type SiteKind = "office" | "serverRoom" | "residential";

const RIYADH_OFFSET_MS = 3 * 3_600_000;

export function riyadh(at: Date): { day: number; hour: number } {
  const d = new Date(at.getTime() + RIYADH_OFFSET_MS);
  return { day: d.getUTCDay(), hour: d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600 };
}

export type DayKind = "WORK" | "FRI" | "SAT";
export const dayKind = (at: Date): DayKind => {
  const { day } = riyadh(at);
  return day === 5 ? "FRI" : day === 6 ? "SAT" : "WORK";
};

/** Outdoor heat: 0 before dawn, peak 1 at 15:00. */
export function heat(hour: number): number {
  const x = Math.cos(((hour - 15) / 24) * 2 * Math.PI);
  return Math.max(0, (x + 0.35) / 1.35);
}

/** Smooth step between two hours (20 min ramps), used for office start/end. */
function window(hour: number, start: number, end: number): number {
  const ramp = 1 / 3;
  const up = Math.min(1, Math.max(0, (hour - start + ramp) / ramp));
  const down = Math.min(1, Math.max(0, (end - hour) / ramp));
  return Math.min(up, down);
}

export function load(kind: SiteKind, at: Date): number {
  const { hour } = riyadh(at);
  const dk = dayKind(at);
  const h = heat(hour);
  if (kind === "serverRoom") return 0.72 + 0.12 * h; // 24/7
  if (kind === "residential") {
    // Morning and evening peaks; nobody draws water between 01:00 and 04:30.
    const morning = Math.exp(-((hour - 7) ** 2) / 2);
    const evening = Math.exp(-((hour - 20) ** 2) / 4);
    const asleep = hour >= 1 && hour < 4.5 ? 0 : 1;
    return Math.min(1, asleep * (0.18 + 0.6 * Math.max(morning, evening) + 0.15 * h));
  }
  // Office: working days 06:30–18:30; weekends a skeleton load.
  const open = dk === "WORK" ? window(hour, 6.5, 18.5) : 0;
  const base = dk === "WORK" ? 0.12 : 0.1;
  return Math.min(1.05, base + open * (0.62 + 0.28 * h));
}

export function siteKind(siteServerRoom: boolean, servesServerRoom: boolean, siteCode: string): SiteKind {
  if (servesServerRoom || siteServerRoom) return "serverRoom";
  return siteCode === "DRC" ? "residential" : "office";
}
