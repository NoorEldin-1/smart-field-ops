import { dayKind, DayKind, riyadh } from "../simulator/load-profile";
import { AssetWindow, Baseline, Finding } from "./types";

/** Usual value per hour of day and kind of day (working day, Friday, Saturday). */
export const slotOf = (at: number): string => {
  const d = new Date(at);
  return `${dayKind(d)}:${Math.floor(riyadh(d).hour)}`;
};

export const MIN_SLOT_SAMPLES = 6;

/**
 * Learns baselines from 5-minute summaries. Buckets inside `exclude` (periods with an alert on the
 * machine) are left out, so a fault never becomes "normal".
 */
export function learn(rows: { at: number; avg: number }[], exclude: { from: number; to: number }[] = []): Map<string, Baseline> {
  const acc = new Map<string, number[]>();
  for (const r of rows) {
    if (exclude.some((e) => r.at >= e.from && r.at <= e.to)) continue;
    const k = slotOf(r.at);
    let a = acc.get(k);
    if (!a) acc.set(k, (a = []));
    a.push(r.avg);
  }
  const out = new Map<string, Baseline>();
  for (const [k, xs] of acc) {
    if (xs.length < MIN_SLOT_SAMPLES) continue;
    const mean = xs.reduce((s, x) => s + x, 0) / xs.length;
    const std = Math.sqrt(xs.reduce((s, x) => s + (x - mean) ** 2, 0) / (xs.length - 1));
    out.set(k, { mean, std, n: xs.length });
  }
  return out;
}

export type { DayKind };

/** Layer 2: the last three 5-minute averages are all far from the usual value for this hour. */
export function unusual(a: AssetWindow): Finding[] {
  const out: Finding[] = [];
  for (const s of a.sensors) {
    const b = s.baseline;
    if (!b) continue;
    const avgs: number[] = [];
    for (let i = 3; i >= 1; i--) {
      const from = a.now - i * 300_000;
      const pts = s.raw.filter((p) => p.good && p.at > from && p.at <= from + 300_000);
      if (pts.length < 20) break;
      avgs.push(pts.reduce((x, p) => x + p.value, 0) / pts.length);
    }
    if (avgs.length < 3) continue;
    // Far = beyond 4 usual deviations and beyond a quarter of the way to the nearest limit.
    const nearest = [s.limits.warnHigh, s.limits.warnLow].filter((x): x is number => x != null).map((x) => Math.abs(x - b.mean));
    const room = nearest.length ? Math.min(...nearest) : Math.abs(b.mean) || 1;
    const tol = Math.max(4 * b.std, 0.25 * room, 1e-9);
    const devs = avgs.map((v) => v - b.mean);
    const same = devs.every((d) => d > tol) || devs.every((d) => d < -tol);
    if (!same) continue;
    const last = avgs[2];
    const up = last > b.mean;
    out.push({
      kind: "MACHINE",
      layer: 2,
      key: `unusual:${s.signal}`,
      level: "WATCH",
      signal: s.signal,
      signals: [s.signal],
      score: Math.min(0.75, 0.35 + Math.abs(devs[2]) / tol / 10),
      titleEn: `${s.sig.nameEn} ${up ? "higher" : "lower"} than usual for this time`,
      titleAr: `${s.sig.nameAr} ${up ? "أعلى" : "أقل"} من المعتاد في هذا الوقت`,
      facts: { value: Number(last.toFixed(s.sig.decimals)), usual: Number(b.mean.toFixed(s.sig.decimals)), unit: s.sig.unit },
    });
  }
  return out;
}
