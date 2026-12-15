import type { AssetType, PredictedPart, Trade } from "@sfo/shared";
import { level, Level } from "../assets/limits";
import { AssetWindow, Finding, FindingLevel, median, SensorWindow } from "./types";

/** Layer 4: fault patterns per machine type. The pattern decides the parts, never the AI. */
export interface Pattern {
  id: string;
  nameEn: string;
  nameAr: string;
  types: AssetType[];
  trade: Trade;
  /** Parts a technician takes for this pattern (matched against the storehouse like any report). */
  parts: PredictedPart[];
}

export const PATTERNS: Record<string, Pattern> = {
  bearing_wear: { id: "bearing_wear", nameEn: "Bearing wear", nameAr: "تآكل المحامل", types: ["CHILLER", "PUMP"], trade: "HVAC", parts: [{ search: "Motor Bearing 6309-2RS", category: "HVAC", quantity: 2, reason: "worn bearings" }, { search: "Bearing Grease EP2", category: "HVAC", quantity: 1, reason: "relubricate" }] },
  low_refrigerant: { id: "low_refrigerant", nameEn: "Low refrigerant", nameAr: "نقص غاز التبريد", types: ["CHILLER", "CRAC"], trade: "HVAC", parts: [{ search: "Refrigerant R410A", category: "HVAC", quantity: 3, reason: "recharge after the leak is fixed" }] },
  condenser_fouling: { id: "condenser_fouling", nameEn: "Condenser fouling", nameAr: "اتساخ المكثف", types: ["CHILLER"], trade: "HVAC", parts: [{ search: "Coil Cleaner Spray", category: "HVAC", quantity: 2, reason: "clean the condenser coil" }] },
  electrical_overload: { id: "electrical_overload", nameEn: "Electrical overload", nameAr: "حمل كهربائي زائد", types: ["CHILLER", "PUMP"], trade: "ELECTRICAL", parts: [{ search: "Contactor 25A", category: "ELECTRICAL", quantity: 1, reason: "replace burnt contacts" }] },
  clogged_filter: { id: "clogged_filter", nameEn: "Clogged filter", nameAr: "انسداد الفلتر", types: ["AHU"], trade: "HVAC", parts: [{ search: "Air Filter G4 592x592", category: "HVAC", quantity: 4, reason: "replace clogged filters" }] },
  belt_slip: { id: "belt_slip", nameEn: "Belt slip", nameAr: "انزلاق السير", types: ["AHU"], trade: "HVAC", parts: [{ search: "V-Belt B52", category: "HVAC", quantity: 2, reason: "replace the slipping belt" }] },
  drain_blocked: { id: "drain_blocked", nameEn: "Drain blocked", nameAr: "انسداد التصريف", types: ["CRAC"], trade: "HVAC", parts: [{ search: "Condensate Pump", category: "HVAC", quantity: 1, reason: "drain pan not emptying" }, { search: "Drain Pan Tablets", category: "HVAC", quantity: 2, reason: "clear the drain pan" }] },
  pump_seal_leak: { id: "pump_seal_leak", nameEn: "Pump seal leak", nameAr: "تسرب من مانع تسرب المضخة", types: ["PUMP"], trade: "PLUMBING", parts: [{ search: "Pump Mechanical Seal 32mm", category: "PLUMBING", quantity: 1, reason: "replace the leaking seal" }] },
  leak_rope_wet: { id: "leak_rope_wet", nameEn: "Water on the floor", nameAr: "مياه على الأرض", types: ["LEAK_ROPE"], trade: "PLUMBING", parts: [{ search: "Pipe Repair Clamp 50mm", category: "PLUMBING", quantity: 1, reason: "stop the leak" }] },
  hidden_leak: { id: "hidden_leak", nameEn: "Hidden water leak", nameAr: "تسرب مياه خفي", types: ["WATER_METER"], trade: "PLUMBING", parts: [] },
  running_off_hours: { id: "running_off_hours", nameEn: "Running off-hours", nameAr: "تشغيل خارج أوقات الدوام", types: ["POWER_METER"], trade: "ELECTRICAL", parts: [] },
};

const RANK: Record<Level, number> = { NORMAL: 0, WARNING: 1, CRITICAL: 2 };

interface Now {
  v: number;
  lv: Level;
  /** Relative change from the usual value (0.1 = 10% higher). */
  dev: number;
}

function current(a: AssetWindow, s: SensorWindow | undefined): Now | null {
  if (!s) return null;
  const pts = s.raw.filter((p) => p.good && p.at > a.now - 120_000).map((p) => p.value);
  if (pts.length < 6) return null;
  const v = median(pts);
  const usual = s.baseline?.mean ?? median(s.aggs.map((x) => x.avg));
  const dev = Number.isFinite(usual) && Math.abs(usual) > 1e-9 ? (v - usual) / Math.abs(usual) : 0;
  return { v, lv: level(v, s.limits), dev };
}

type Rule = (g: (signal: string) => Now | null) => { level: FindingLevel; strength: number; signals: string[] } | null;

const past = (n: Now | null, min: Level = "WARNING") => !!n && RANK[n.lv] >= RANK[min];
const lv = (...ns: (Now | null)[]): FindingLevel => (ns.some((n) => n?.lv === "CRITICAL") ? "CRITICAL" : "WARNING");

const RULES: Partial<Record<AssetType, Record<string, Rule>>> = {
  CHILLER: {
    bearing_wear: (g) => (past(g("vibration")) && (g("comp_current")?.dev ?? 0) < 0.1 ? { level: lv(g("vibration")), strength: 0.9, signals: ["vibration"] } : null),
    low_refrigerant: (g) =>
      past(g("chw_supply")) && (g("discharge_pressure")?.dev ?? 0) < -0.2 ? { level: lv(g("chw_supply"), g("discharge_pressure")), strength: 0.85, signals: ["chw_supply", "discharge_pressure"] } : null,
    condenser_fouling: (g) =>
      past(g("discharge_pressure")) && (g("comp_current")?.dev ?? 0) > 0.08 ? { level: lv(g("discharge_pressure")), strength: 0.8, signals: ["discharge_pressure", "comp_current"] } : null,
    electrical_overload: (g) =>
      past(g("comp_current")) && !past(g("vibration")) && !past(g("discharge_pressure")) ? { level: lv(g("comp_current")), strength: 0.8, signals: ["comp_current", "power"] } : null,
  },
  CRAC: {
    drain_blocked: (g) => (past(g("drain_pan")) ? { level: lv(g("drain_pan")), strength: 0.95, signals: ["drain_pan"] } : null),
    low_refrigerant: (g) =>
      past(g("supply_air")) && (g("comp_current")?.dev ?? 0) < -0.2 ? { level: lv(g("supply_air"), g("room_air")), strength: 0.85, signals: ["supply_air", "comp_current"] } : null,
  },
  AHU: {
    clogged_filter: (g) => (past(g("filter_dp")) && (g("airflow")?.dev ?? 0) < -0.15 ? { level: lv(g("filter_dp"), g("airflow")), strength: 0.9, signals: ["filter_dp", "airflow"] } : null),
    belt_slip: (g) => {
      const fan = g("fan_current");
      const air = g("airflow");
      if (!fan || !air || fan.dev > -0.3 || air.dev > -0.2) return null;
      return { level: past(fan) || past(air) ? lv(fan, air) : "WARNING", strength: 0.85, signals: ["fan_current", "airflow"] };
    },
  },
  PUMP: {
    bearing_wear: (g) => (past(g("vibration")) && (g("motor_current")?.dev ?? 0) < 0.1 ? { level: lv(g("vibration")), strength: 0.85, signals: ["vibration"] } : null),
    electrical_overload: (g) => (past(g("motor_current")) && !past(g("vibration")) ? { level: lv(g("motor_current")), strength: 0.8, signals: ["motor_current"] } : null),
    pump_seal_leak: (g) => {
      const p = g("discharge_pressure");
      const f = g("flow");
      if (!p || !f || p.dev > -0.25 || f.dev > -0.25) return null;
      return { level: past(p) || past(f) ? lv(p, f) : "WARNING", strength: 0.8, signals: ["discharge_pressure", "flow"] };
    },
  },
  LEAK_ROPE: {
    leak_rope_wet: (g) => (past(g("wet")) ? { level: "CRITICAL", strength: 1, signals: ["wet"] } : null),
  },
};

export function signatures(a: AssetWindow): Finding[] {
  const rules = RULES[a.type];
  if (!rules) return [];
  const cache = new Map<string, Now | null>();
  const g = (signal: string) => {
    if (!cache.has(signal)) cache.set(signal, current(a, a.sensors.find((s) => s.signal === signal)));
    return cache.get(signal)!;
  };
  const out: Finding[] = [];
  for (const [id, rule] of Object.entries(rules)) {
    const m = rule(g);
    if (!m) continue;
    const p = PATTERNS[id];
    const facts: Record<string, string | number> = {};
    for (const sig of m.signals) {
      const n = g(sig);
      const s = a.sensors.find((x) => x.signal === sig);
      if (n && s) {
        facts[`${sig}`] = Number(n.v.toFixed(s.sig.decimals));
        facts[`${sig}_unit`] = s.sig.unit;
        if (s.baseline) facts[`${sig}_usual`] = Number(s.baseline.mean.toFixed(s.sig.decimals));
      }
    }
    out.push({
      kind: "MACHINE", layer: 4, key: `pattern:${id}`, level: m.level, pattern: id, signal: m.signals[0], signals: m.signals,
      score: m.strength, titleEn: p.nameEn, titleAr: p.nameAr, facts,
    });
  }
  return out;
}
