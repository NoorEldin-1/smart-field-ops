import { ASSET_TEMPLATES, AssetType, Limits, SignalTemplate } from "@sfo/shared";

export type Level = "NORMAL" | "WARNING" | "CRITICAL";

export function signalOf(type: AssetType, key: string): SignalTemplate {
  const sig = ASSET_TEMPLATES[type].signals.find((s) => s.key === key);
  if (!sig) throw new Error(`Unknown signal ${type}.${key}`);
  return sig;
}

/** Valid range check: readings outside are kept but marked BAD. */
export function inRange(sig: Pick<SignalTemplate, "min" | "max">, value: number): boolean {
  return Number.isFinite(value) && value >= sig.min && value <= sig.max;
}

export function level(value: number, l: Limits): Level {
  if ((l.critHigh != null && value >= l.critHigh) || (l.critLow != null && value <= l.critLow)) return "CRITICAL";
  if ((l.warnHigh != null && value >= l.warnHigh) || (l.warnLow != null && value <= l.warnLow)) return "WARNING";
  return "NORMAL";
}

/**
 * Has the value moved back inside the limit with the clear margin (spec: 2%)?
 * `past` is the level that is currently raised.
 */
export function clearedWithMargin(value: number, l: Limits, past: Level, margin = 0.02): boolean {
  if (past === "NORMAL") return true;
  const hi = past === "CRITICAL" ? l.critHigh : l.warnHigh;
  const lo = past === "CRITICAL" ? l.critLow : l.warnLow;
  if (hi != null && value > hi * (1 - margin)) return false;
  if (lo != null && value < lo * (1 + margin)) return false;
  return true;
}

export function limitsOf(s: { warnHigh: number | null; critHigh: number | null; warnLow: number | null; critLow: number | null }): Limits {
  return { warnHigh: s.warnHigh, critHigh: s.critHigh, warnLow: s.warnLow, critLow: s.critLow };
}
