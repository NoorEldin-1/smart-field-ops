import { level } from "../assets/limits";
import { AssetWindow, Finding, median } from "./types";

export type HealthState = "NORMAL" | "WATCH" | "WARNING" | "CRITICAL" | "UNKNOWN";

export interface Driver {
  signal: string;
  nameEn: string;
  nameAr: string;
  value: number | null;
  usual: number | null;
  unit: string;
  decimals: number;
  penalty: number;
  state: "ok" | "watch" | "warn" | "crit" | "nodata";
}

export interface Health {
  score: number | null;
  state: HealthState;
  drivers: Driver[];
  coverage: number;
}

/** score = 100 × (1 − (0.6 × worst + 0.4 × weighted average)). */
export function scoreFrom(penalties: { penalty: number; weight: number }[]): number {
  if (!penalties.length) return 100;
  const worst = Math.max(...penalties.map((p) => p.penalty));
  const w = penalties.reduce((s, p) => s + p.weight, 0) || 1;
  const avg = penalties.reduce((s, p) => s + p.penalty * p.weight, 0) / w;
  return Math.round(100 * (1 - (0.6 * worst + 0.4 * avg)));
}

export const stateOf = (score: number): HealthState => (score >= 85 ? "NORMAL" : score >= 70 ? "WATCH" : score >= 50 ? "WARNING" : "CRITICAL");

/** Penalty when a value approaches its warning limit: 0 at half way, 0.3 at the limit. */
export function approach(v: number, usual: number, l: { warnHigh?: number | null; warnLow?: number | null }): number {
  let f = 0;
  if (l.warnHigh != null && l.warnHigh > usual) f = Math.max(f, (v - usual) / (l.warnHigh - usual));
  if (l.warnLow != null && l.warnLow < usual) f = Math.max(f, (usual - v) / (usual - l.warnLow));
  return Math.min(0.3, Math.max(0, ((f - 0.5) / 0.5) * 0.3));
}

/**
 * Health score per machine. Penalties per signal: past critical 1.0, past warning 0.5, deviating
 * or trending 0.3, approaching warning 0–0.3. Less than 50% data coverage → UNKNOWN (no score).
 */
export function healthScore(a: AssetWindow, findings: Finding[]): Health {
  const drivers: Driver[] = [];
  const penalties: { penalty: number; weight: number }[] = [];
  let covered = 0;
  const flagged = new Set(findings.filter((f) => f.kind === "MACHINE" && (f.layer === 2 || f.layer === 3)).flatMap((f) => f.signals));
  const sensorFault = new Set(findings.filter((f) => f.kind === "SENSOR").map((f) => f.signal));

  for (const s of a.sensors) {
    const pts = s.raw.filter((p) => p.good && p.at > a.now - 120_000).map((p) => p.value);
    const fresh = s.lastAt != null && a.now - s.lastAt <= 30_000;
    const base = { signal: s.signal, nameEn: s.sig.nameEn, nameAr: s.sig.nameAr, unit: s.sig.unit, decimals: s.sig.decimals };
    const usual = s.baseline?.mean ?? (s.aggs.length ? median(s.aggs.map((x) => x.avg)) : null);
    if (!fresh || !pts.length || sensorFault.has(s.signal)) {
      drivers.push({ ...base, value: pts.length ? median(pts) : null, usual, penalty: 0, state: "nodata" });
      continue;
    }
    covered++;
    const v = median(pts.slice(-6));
    const lv = level(v, s.limits);
    let penalty = lv === "CRITICAL" ? 1 : lv === "WARNING" ? 0.5 : 0;
    if (!penalty && flagged.has(s.signal)) penalty = 0.3;
    if (!penalty && usual != null) penalty = approach(v, usual, s.limits);
    penalties.push({ penalty, weight: s.sig.weight });
    drivers.push({
      ...base, value: v, usual, penalty,
      state: lv === "CRITICAL" ? "crit" : lv === "WARNING" ? "warn" : penalty >= 0.15 ? "watch" : "ok",
    });
  }
  drivers.sort((x, y) => y.penalty - x.penalty);
  const coverage = a.sensors.length ? covered / a.sensors.length : 0;
  if (coverage < 0.5) return { score: null, state: "UNKNOWN", drivers, coverage };
  const score = scoreFrom(penalties);
  return { score, state: stateOf(score), drivers, coverage };
}
