import { ASSET_TEMPLATES, AssetType, resolveTwin, round, SignalTemplate } from "@sfo/shared";
import { FaultDef, progress } from "./faults";
import { load, SiteKind } from "./load-profile";

export interface TwinSensor {
  id: string;
  signal: string;
}

export interface TwinAsset {
  type: AssetType;
  rating: Record<string, number>;
  siteKind: SiteKind;
  sensors: TwinSensor[];
}

export interface ActiveFault {
  def: FaultDef;
  startedAt: Date;
  rampMinutes: number;
}

/** Deterministic noise in [-3, 3] (mean 0, sd 1) from the sensor id and the 5-second slot. */
export function noise(seed: string, at: Date): number {
  let h = 2166136261;
  const key = `${seed}:${Math.floor(at.getTime() / 5000)}`;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  const r = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
  return (r() + r() + r() - 1.5) * 2;
}

export function signalTemplate(type: AssetType, key: string): SignalTemplate {
  return ASSET_TEMPLATES[type].signals.find((s) => s.key === key)!;
}

/** Usage for meters that should read zero when nobody uses water. */
const usage = (l: number) => (l < 0.2 ? 0 : l);

/** Healthy value of one signal for a given load. */
export function healthyValue(type: AssetType, rating: Record<string, number>, signal: string, seed: string, at: Date, l: number): number {
  const sig = signalTemplate(type, signal);
  const t = resolveTwin(sig, rating);
  const effLoad = type === "WATER_METER" && signal === "flow" ? usage(l) : l;
  const v = t.base + t.perLoad * effLoad + t.noise * noise(seed, at);
  return Math.min(sig.max, Math.max(sig.min, v));
}

/**
 * One reading per sensor at `at`. Faults change the healthy value; a stuck sensor repeats `stuckAt`.
 * `stuckValues` keeps the frozen value per sensor across ticks.
 */
export function twinReadings(asset: TwinAsset, at: Date, faults: ActiveFault[] = [], stuckValues?: Map<string, number>) {
  let l = load(asset.siteKind, at);
  for (const f of faults) if (f.def.loadFloor != null) l = Math.max(l, f.def.loadFloor * progress(f.startedAt, f.rampMinutes, at));
  return asset.sensors.map((s) => {
    let v = healthyValue(asset.type, asset.rating, s.signal, s.id, at, l);
    for (const f of faults) {
      const t = progress(f.startedAt, f.rampMinutes, at);
      const e = f.def.effects(t, asset.type)[s.signal];
      if (e?.mul != null) v *= e.mul;
      if (e?.add != null) v += e.add;
      if (e?.addOfRating) v += (asset.rating[e.addOfRating.key] ?? 0) * e.addOfRating.share;
      if (f.def.stuck === s.signal && stuckValues) {
        if (!stuckValues.has(s.id)) stuckValues.set(s.id, v);
        v = stuckValues.get(s.id)!;
      }
    }
    const sig = signalTemplate(asset.type, s.signal);
    return { sensorId: s.id, at, value: round(Math.max(0, v), sig.decimals + 1) };
  });
}

/** For tests and docs: the value one sensor would read (twinValue in the plan). */
export function twinValue(asset: TwinAsset, signal: string, at: Date, faults: ActiveFault[] = []): number {
  const one = { ...asset, sensors: asset.sensors.filter((s) => s.signal === signal) };
  return twinReadings(one, at, faults)[0].value;
}
