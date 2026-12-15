import { ASSET_TEMPLATES, AssetType, resolveLimits } from "@sfo/shared";
import { ActiveFault, TwinAsset, twinReadings } from "../simulator/twin";
import { learn, slotOf } from "./baseline";
import { AssetWindow, SensorWindow } from "./types";

/** Builds detector inputs from the digital twin (used by tests and the evaluation script). */
export const RATINGS: Record<string, Record<string, number>> = {
  CHILLER: { currentA: 220, powerKw: 140 },
  CRAC: { currentA: 32 },
  AHU: { currentA: 24, airflowM3h: 18000 },
  PUMP: { currentA: 18, flowLs: 6 },
};
// Sunday 2026-12-13 11:00 Riyadh.
export const NOW = Date.UTC(2026, 11, 13, 8);

function twinAsset(type: AssetType, kind: TwinAsset["siteKind"] = "serverRoom"): TwinAsset {
  return { type, rating: RATINGS[type], siteKind: kind, sensors: ASSET_TEMPLATES[type].signals.map((s) => ({ id: `${type}.${s.key}`, signal: s.key })) };
}

/** A machine window built from the twin: 15 minutes of raw readings, 6 h of summaries, learned baselines. */
export function windowOf(type: AssetType, faults: ActiveFault[] = [], now = NOW): AssetWindow {
  const t = twinAsset(type);
  const stuck = new Map<string, number>();
  const raw = new Map<string, { at: number; value: number; good: boolean }[]>();
  for (let at = now - 15 * 60_000 + 5000; at <= now; at += 5000)
    for (const r of twinReadings(t, new Date(at), faults, stuck)) (raw.get(r.sensorId) ?? raw.set(r.sensorId, []).get(r.sensorId)!).push({ at, value: r.value, good: true });
  // 3 healthy days of summaries for baselines, the last 6 h with faults applied.
  const hist = new Map<string, { at: number; avg: number }[]>();
  for (let at = now - 3 * 86_400_000; at < now - 300_000; at += 300_000) {
    const f = at >= now - 6 * 3_600_000 ? faults : [];
    for (const r of twinReadings(t, new Date(at), f)) (hist.get(r.sensorId) ?? hist.set(r.sensorId, []).get(r.sensorId)!).push({ at, avg: r.value });
  }
  const sensors: SensorWindow[] = ASSET_TEMPLATES[type].signals.map((sig) => {
    const id = `${type}.${sig.key}`;
    const h = hist.get(id)!;
    const bl = learn(h);
    return {
      id, signal: sig.key, sig, limits: resolveLimits(sig, RATINGS[type]), raw: raw.get(id)!,
      aggs: h.filter((p) => p.at >= now - 6 * 3_600_000), lastAt: now,
      baseline: bl.get(slotOf(now)) ?? null, usualAt: (at) => bl.get(slotOf(at)) ?? null,
    };
  });
  return { tag: type, type, rating: RATINGS[type], now, sensors, feedAlive: true };
}

