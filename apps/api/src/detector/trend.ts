import { AssetWindow, Finding, median } from "./types";

/** Theil–Sen: the median of all pairwise slopes. Robust to spikes. Units per hour. */
export function theilSen(pts: { at: number; v: number }[]): number {
  const slopes: number[] = [];
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) {
      const dt = (pts[j].at - pts[i].at) / 3_600_000;
      if (dt > 0) slopes.push((pts[j].v - pts[i].v) / dt);
    }
  return median(slopes);
}

export const TREND_HOURS = 6;
export const HORIZON_HOURS = 24;

/**
 * Layer 3: a robust slope over 6 hours that will reach a warning limit within 24 hours.
 * The slope is taken on the difference from the usual value, so the daily cycle is not a trend.
 * Reported as a projection of the trend, not a failure date.
 */
export function trend(a: AssetWindow): Finding[] {
  const out: Finding[] = [];
  for (const s of a.sensors) {
    if (!s.usualAt) continue;
    const cutoff = a.now - TREND_HOURS * 3_600_000;
    const pts = s.aggs
      .filter((p) => p.at >= cutoff)
      .flatMap((p) => {
        const u = s.usualAt!(p.at);
        return u ? [{ at: p.at, v: p.avg - u.mean }] : [];
      });
    if (pts.length < 36) continue;
    const slope = theilSen(pts);
    const residuals = pts.map((p) => p.v - (pts[0].v + slope * ((p.at - pts[0].at) / 3_600_000)));
    const spread = median(residuals.map((r) => Math.abs(r))) * 1.4826 || 1e-6;
    if (Math.abs(slope) * HORIZON_HOURS < 3 * spread) continue; // not a real trend

    const lastV = pts[pts.length - 1].v;
    const target = slope > 0 ? s.limits.warnHigh : s.limits.warnLow;
    if (target == null) continue;
    // Walk forward hour by hour with the usual value of that hour.
    let hours: number | null = null;
    for (let h = 0.25; h <= HORIZON_HOURS; h += 0.25) {
      const at = a.now + h * 3_600_000;
      const u = s.usualAt(at) ?? s.baseline;
      if (!u) continue;
      const projected = u.mean + lastV + slope * h;
      if ((slope > 0 && projected >= target) || (slope < 0 && projected <= target)) {
        hours = h;
        break;
      }
    }
    if (hours == null) continue;
    const nowU = s.baseline?.mean;
    const nowV = nowU != null ? nowU + lastV : undefined;
    if (nowV != null && ((slope > 0 && nowV >= target) || (slope < 0 && nowV <= target))) continue; // already past: layer 1's job
    out.push({
      kind: "MACHINE",
      layer: 3,
      key: `trend:${s.signal}`,
      level: "WATCH",
      signal: s.signal,
      signals: [s.signal],
      score: 0.5,
      forecastHours: hours,
      titleEn: `${s.sig.nameEn} trending toward its warning limit`,
      titleAr: `${s.sig.nameAr} يتجه نحو حدها التحذيري`,
      facts: {
        slopePerHour: Number(slope.toFixed(s.sig.decimals + 1)),
        hoursToLimit: Number(hours.toFixed(1)),
        limit: target,
        unit: s.sig.unit,
        note: "A projection of the trend, not a failure date",
      },
    });
  }
  return out;
}
