import { clearedWithMargin, level, Level } from "../assets/limits";
import { AssetWindow, Finding, median, RaisedMap } from "./types";

/** Layer 1: 80% of the last 2 minutes past a limit raises it; it clears only with a 2% margin. */
export const LIMIT_WINDOW_MS = 120_000;
export const LIMIT_SHARE = 0.8;

const RANK: Record<Level, number> = { NORMAL: 0, WARNING: 1, CRITICAL: 2 };

export function limitLevel(points: { value: number }[], l: Parameters<typeof level>[1], raised: Level = "NORMAL"): Level {
  if (points.length < 6) return raised;
  const levels = points.map((p) => level(p.value, l));
  const share = (lv: Level) => levels.filter((x) => RANK[x] >= RANK[lv]).length / levels.length;
  let next: Level = share("CRITICAL") >= LIMIT_SHARE ? "CRITICAL" : share("WARNING") >= LIMIT_SHARE ? "WARNING" : "NORMAL";
  // Hysteresis: stay raised until the latest value is back inside with the margin.
  if (RANK[next] < RANK[raised] && !clearedWithMargin(points[points.length - 1].value, l, raised)) next = raised;
  return next;
}

export function limits(a: AssetWindow, raised: RaisedMap): Finding[] {
  const out: Finding[] = [];
  for (const s of a.sensors) {
    const pts = s.raw.filter((p) => p.good && p.at > a.now - LIMIT_WINDOW_MS);
    const lv = limitLevel(pts, s.limits, raised.get(s.id) ?? "NORMAL");
    if (lv === "NORMAL") {
      raised.delete(s.id);
      continue;
    }
    raised.set(s.id, lv);
    const v = median(pts.slice(-6).map((p) => p.value));
    const high = (s.limits.warnHigh != null && v >= s.limits.warnHigh) || (s.limits.critHigh != null && v >= s.limits.critHigh);
    const lim = lv === "CRITICAL" ? (high ? s.limits.critHigh : s.limits.critLow) : high ? s.limits.warnHigh : s.limits.warnLow;
    const share = pts.length ? pts.filter((p) => level(p.value, s.limits) !== "NORMAL").length / pts.length : 1;
    const which = lv === "CRITICAL" ? { en: "critical", ar: "الحرج" } : { en: "warning", ar: "التحذيري" };
    out.push({
      kind: "MACHINE",
      layer: 1,
      key: `limit:${s.signal}`,
      level: lv,
      signal: s.signal,
      signals: [s.signal],
      score: Math.min(1, 0.55 + 0.45 * share) * (lv === "CRITICAL" ? 1 : 0.85),
      titleEn: `${s.sig.nameEn} ${high ? "above" : "below"} its ${which.en} limit`,
      titleAr: `${s.sig.nameAr} ${high ? "أعلى من" : "أقل من"} حدها ${which.ar}`,
      facts: { value: Number(v.toFixed(s.sig.decimals)), limit: lim ?? "", unit: s.sig.unit, usual: s.baseline ? Number(s.baseline.mean.toFixed(s.sig.decimals)) : "" },
    });
  }
  return out;
}
