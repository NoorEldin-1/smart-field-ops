import type { AssetType, Limits, SignalTemplate } from "@sfo/shared";
import type { Level } from "../assets/limits";

export type FindingKind = "MACHINE" | "WASTE" | "SENSOR";
export type FindingLevel = "WATCH" | "WARNING" | "CRITICAL";

export interface RawPoint {
  at: number;
  value: number;
  good: boolean;
}

export interface Baseline {
  mean: number;
  std: number;
  n: number;
}

export interface SensorWindow {
  id: string;
  signal: string;
  sig: SignalTemplate;
  limits: Limits;
  /** Raw readings of the last 15 minutes, oldest first. */
  raw: RawPoint[];
  /** 5-minute averages of the last 6 hours, oldest first. */
  aggs: { at: number; avg: number }[];
  lastAt: number | null;
  /** Usual value for this hour and kind of day (null until learned). */
  baseline: Baseline | null;
  /** Baseline lookup for any time (trend projection). */
  usualAt?: (at: number) => Baseline | null;
}

export interface AssetWindow {
  tag: string;
  type: AssetType;
  rating: Record<string, number>;
  now: number;
  sensors: SensorWindow[];
  /** True when any sensor in the fleet reported in the last 30 s (otherwise "no data" means the feed is idle, not a fault). */
  feedAlive: boolean;
}

export interface Finding {
  kind: FindingKind;
  layer: 0 | 1 | 2 | 3 | 4;
  /** Stable key: one alert per asset and kind; this tells repeats of the same finding apart. */
  key: string;
  level: FindingLevel;
  signal?: string;
  pattern?: string;
  /** Evidence strength 0..1 (autopilot needs >= 0.6). */
  score: number;
  titleEn: string;
  titleAr: string;
  /** Numbers the AI may quote (and only these). */
  facts: Record<string, string | number>;
  forecastHours?: number;
  signals: string[];
}

/** Per-sensor state the detector keeps between runs (limit hysteresis). */
export type RaisedMap = Map<string, Level>;

export const median = (xs: number[]) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export const fmt = (v: number, d: number) => Number(v.toFixed(d));
