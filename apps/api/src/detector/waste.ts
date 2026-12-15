import { ASSET_TEMPLATES, AssetType, resolveTwin } from "@sfo/shared";
import { load, riyadh, SiteKind } from "../simulator/load-profile";
import { Finding } from "./types";

/**
 * Waste at night: 01:00–04:00 site time on the last 3 nights; a finding needs 2 of 3 nights.
 * Hidden leak: lowest night flow above 0.5% of the meter's range → m³ lost per day.
 * Left running: average night power more than 25% above the usual night → kWh per night.
 * Money is never stored here: the screen prices these figures with the tariffs on read.
 */
export interface NightConfig {
  start: number;
  end: number;
  nights: number;
  needed: number;
}

export const parseHHMM = (s: string) => {
  const [h, m] = s.split(":").map(Number);
  return h + (m || 0) / 60;
};

/** Off-hours a left-running floor wastes per night (18:30 → 06:30). */
export const OFF_HOURS_PER_NIGHT = 12;

export interface NightWaste {
  m3PerDay?: number;
  kwhPerNight?: number;
  nightsHit: number;
  nights: { date: string; value: number; hit: boolean }[];
}

/** Groups 5-minute summaries by night (keyed by the Riyadh date) inside the night window. */
function byNight(aggs: { at: number; avg: number }[], cfg: NightConfig, now: number) {
  const nights = new Map<string, number[]>();
  for (const p of aggs) {
    if (p.at > now || p.at < now - (cfg.nights + 1) * 86_400_000) continue;
    const r = riyadh(new Date(p.at));
    if (r.hour < cfg.start || r.hour >= cfg.end) continue;
    const key = new Date(p.at + 3 * 3_600_000).toISOString().slice(0, 10);
    let a = nights.get(key);
    if (!a) nights.set(key, (a = []));
    a.push(p.avg);
  }
  // Only complete-ish nights; the newest `cfg.nights`.
  return [...nights.entries()].filter(([, v]) => v.length >= 12).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-cfg.nights);
}

export function hiddenLeak(aggs: { at: number; avg: number }[], rangeLmin: number, cfg: NightConfig, now: number): NightWaste {
  const nights = byNight(aggs, cfg, now).map(([date, vs]) => {
    const min = Math.min(...vs);
    return { date, value: min, hit: min > 0.005 * rangeLmin };
  });
  const hits = nights.filter((n) => n.hit);
  const res: NightWaste = { nightsHit: hits.length, nights };
  if (hits.length) res.m3PerDay = Number(((hits.reduce((s, n) => s + n.value, 0) / hits.length) * 1440 / 1000).toFixed(2));
  return res;
}

export function offHours(aggs: { at: number; avg: number }[], usualNightKw: number, cfg: NightConfig, now: number): NightWaste {
  const nights = byNight(aggs, cfg, now).map(([date, vs]) => {
    const avg = vs.reduce((s, v) => s + v, 0) / vs.length;
    return { date, value: avg, hit: avg > usualNightKw * 1.25 };
  });
  const hits = nights.filter((n) => n.hit);
  const res: NightWaste = { nightsHit: hits.length, nights };
  if (hits.length) {
    const excess = hits.reduce((s, n) => s + (n.value - usualNightKw), 0) / hits.length;
    res.kwhPerNight = Math.round(excess * OFF_HOURS_PER_NIGHT);
  }
  return res;
}

/** 02:00 Riyadh on a working day: the reference moment for the usual night load. */
const NIGHT_REF = new Date("2026-12-14T23:00:00Z");

/**
 * The usual night power of a meter: its commissioning profile at the night-time load of what it feeds.
 * A meter on a server room runs all night by design, so its usual night is high and only a rise above it counts.
 */
export function usualNightKw(rating: Record<string, number>, kind: SiteKind = "office"): number {
  const sig = ASSET_TEMPLATES.POWER_METER.signals.find((s) => s.key === "power")!;
  const t = resolveTwin(sig, rating);
  return t.base + t.perLoad * load(kind, NIGHT_REF);
}

export function wasteFindings(
  type: AssetType,
  rating: Record<string, number>,
  aggsBySignal: Record<string, { at: number; avg: number }[]>,
  cfg: NightConfig,
  now: number,
  kind: SiteKind = "office",
): Finding[] {
  if (type === "WATER_METER") {
    const w = hiddenLeak(aggsBySignal.flow ?? [], rating.flowRangeLmin, cfg, now);
    if (w.nightsHit < cfg.needed || w.m3PerDay == null) return [];
    return [{
      kind: "WASTE", layer: 4, key: "waste:hidden_leak", level: "WARNING", pattern: "hidden_leak", signal: "flow", signals: ["flow"],
      score: Math.min(1, 0.5 + w.nightsHit / (2 * cfg.nights)),
      titleEn: "Water never stopped flowing at night", titleAr: "لم يتوقف تدفق المياه ليلًا",
      facts: { m3PerDay: w.m3PerDay, nightsHit: w.nightsHit, nights: cfg.nights, minNightFlowLmin: Number(Math.min(...w.nights.filter((n) => n.hit).map((n) => n.value)).toFixed(1)) },
    }];
  }
  if (type === "POWER_METER") {
    const usual = usualNightKw(rating, kind);
    const w = offHours(aggsBySignal.power ?? [], usual, cfg, now);
    if (w.nightsHit < cfg.needed || w.kwhPerNight == null) return [];
    return [{
      kind: "WASTE", layer: 4, key: "waste:running_off_hours", level: "WARNING", pattern: "running_off_hours", signal: "power", signals: ["power"],
      score: Math.min(1, 0.5 + w.nightsHit / (2 * cfg.nights)),
      titleEn: "Power stays high at night", titleAr: "استهلاك الكهرباء يبقى مرتفعًا ليلًا",
      facts: { kwhPerNight: w.kwhPerNight, nightsHit: w.nightsHit, nights: cfg.nights, usualNightKw: Math.round(usual) },
    }];
  }
  return [];
}
