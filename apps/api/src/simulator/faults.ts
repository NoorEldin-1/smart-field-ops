import type { AssetType } from "@sfo/shared";

/**
 * Demo faults. Each one, at progress t (0..1), changes some signals of one machine.
 * `add` is in the signal's units, `mul` multiplies the healthy value, `stuck` freezes a signal,
 * `loadFloor` keeps a meter busy at night (left running), `addOfRange` adds a share of the rating.
 */
export interface Effect {
  add?: number;
  mul?: number;
  addOfRating?: { key: string; share: number };
}

export interface FaultDef {
  id: string;
  types: AssetType[];
  nameEn: string;
  nameAr: string;
  /** The detector signature this fault should produce. */
  pattern: string;
  effects: (t: number, type: AssetType) => Partial<Record<string, Effect>>;
  stuck?: string;
  loadFloor?: number;
}

export const FAULTS: Record<string, FaultDef> = {
  bearing_wear: {
    id: "bearing_wear", types: ["CHILLER", "PUMP"], nameEn: "Bearing wear", nameAr: "تآكل المحامل", pattern: "bearing_wear",
    effects: (t, type) => ({
      vibration: { add: 6.2 * t },
      ...(type === "CHILLER" ? { comp_current: { mul: 1 + 0.03 * t } } : { motor_current: { mul: 1 + 0.03 * t } }),
    }),
  },
  low_refrigerant: {
    id: "low_refrigerant", types: ["CHILLER", "CRAC"], nameEn: "Low refrigerant", nameAr: "نقص غاز التبريد", pattern: "low_refrigerant",
    effects: (t, type) =>
      type === "CHILLER"
        ? { chw_supply: { add: 5.2 * t }, chw_return: { add: 3 * t }, discharge_pressure: { add: -4.6 * t }, comp_current: { mul: 1 - 0.12 * t } }
        : { supply_air: { add: 7.5 * t }, room_air: { add: 5 * t }, comp_current: { mul: 1 - 0.35 * t } },
  },
  condenser_fouling: {
    id: "condenser_fouling", types: ["CHILLER"], nameEn: "Condenser fouling", nameAr: "اتساخ المكثف", pattern: "condenser_fouling",
    effects: (t) => ({ discharge_pressure: { add: 7 * t }, comp_current: { mul: 1 + 0.14 * t }, power: { mul: 1 + 0.16 * t } }),
  },
  electrical_overload: {
    id: "electrical_overload", types: ["CHILLER", "PUMP"], nameEn: "Electrical overload", nameAr: "حمل كهربائي زائد", pattern: "electrical_overload",
    effects: (t, type) =>
      type === "CHILLER" ? { comp_current: { mul: 1 + 0.32 * t }, power: { mul: 1 + 0.3 * t } } : { motor_current: { mul: 1 + 0.4 * t } },
  },
  clogged_filter: {
    id: "clogged_filter", types: ["AHU"], nameEn: "Clogged filter", nameAr: "انسداد الفلتر", pattern: "clogged_filter",
    effects: (t) => ({ filter_dp: { add: 290 * t }, airflow: { mul: 1 - 0.38 * t }, supply_air: { add: 1.5 * t } }),
  },
  belt_slip: {
    id: "belt_slip", types: ["AHU"], nameEn: "Belt slip", nameAr: "انزلاق السير", pattern: "belt_slip",
    effects: (t) => ({ fan_current: { mul: 1 - 0.55 * t }, airflow: { mul: 1 - 0.45 * t }, supply_air: { add: 4.5 * t } }),
  },
  drain_blocked: {
    id: "drain_blocked", types: ["CRAC"], nameEn: "Drain blocked", nameAr: "انسداد التصريف", pattern: "drain_blocked",
    effects: (t) => ({ drain_pan: { add: 80 * t }, humidity: { add: 9 * t } }),
  },
  pump_seal_leak: {
    id: "pump_seal_leak", types: ["PUMP"], nameEn: "Pump seal leak", nameAr: "تسرب من مانع تسرب المضخة", pattern: "pump_seal_leak",
    effects: (t) => ({ discharge_pressure: { add: -2.4 * t }, flow: { mul: 1 - 0.5 * t }, vibration: { add: 1.8 * t } }),
  },
  hidden_leak: {
    id: "hidden_leak", types: ["WATER_METER"], nameEn: "Hidden water leak", nameAr: "تسرب مياه خفي", pattern: "hidden_leak",
    effects: (t) => ({ flow: { addOfRating: { key: "flowRangeLmin", share: 0.03 * t } } }),
  },
  running_off_hours: {
    id: "running_off_hours", types: ["POWER_METER"], nameEn: "Running off-hours", nameAr: "تشغيل خارج أوقات الدوام", pattern: "running_off_hours",
    effects: () => ({}),
    loadFloor: 0.55,
  },
  stuck_sensor: {
    id: "stuck_sensor", types: ["CHILLER", "PUMP"], nameEn: "Stuck vibration sensor", nameAr: "تعلّق مستشعر الاهتزاز", pattern: "stuck",
    effects: () => ({}),
    stuck: "vibration",
  },
  leak_rope_wet: {
    id: "leak_rope_wet", types: ["LEAK_ROPE"], nameEn: "Leak sensor wet", nameAr: "حبل كشف التسرب مبلل", pattern: "leak_rope_wet",
    effects: (t) => ({ wet: { add: 2.5 * Math.min(1, t * 3) } }),
  },
};

export const RAMPS = [1, 10, 60] as const;

/** Progress of a fault that started `startedAt` with a ramp of `rampMinutes`. */
export const progress = (startedAt: Date, rampMinutes: number, at: Date) =>
  Math.min(1, Math.max(0, (at.getTime() - startedAt.getTime()) / (rampMinutes * 60_000)));
