/**
 * Asset Pulse templates (spec 4.9). Each asset type lists its signals with a valid range,
 * warning/critical limits, a weight in the health score, and the healthy-twin profile
 * (value = base + perLoad * load, plus noise) used by the simulator.
 */

export const ASSET_TYPES = ["CHILLER", "AHU", "CRAC", "PUMP", "POWER_METER", "WATER_METER", "LEAK_ROPE"] as const;
export type AssetType = (typeof ASSET_TYPES)[number];

export interface Limits {
  warnHigh?: number | null;
  critHigh?: number | null;
  warnLow?: number | null;
  critLow?: number | null;
}

export interface SignalTemplate {
  key: string;
  nameEn: string;
  nameAr: string;
  deviceEn: string;
  deviceAr: string;
  unit: string;
  decimals: number;
  /** Valid range: anything outside is stored with quality BAD. */
  min: number;
  max: number;
  /** Fixed limits, or multiples of the asset rating (see `ratingKey`). */
  limits: Limits;
  ratingKey?: string;
  weight: number;
  twin: { base: number; perLoad: number; noise: number };
}

export interface AssetTemplate {
  type: AssetType;
  nameEn: string;
  nameAr: string;
  signals: SignalTemplate[];
}

const s = (t: SignalTemplate) => t;

export const ASSET_TEMPLATES: Record<AssetType, AssetTemplate> = {
  CHILLER: {
    type: "CHILLER",
    nameEn: "Chiller",
    nameAr: "مبرّد",
    signals: [
      s({ key: "chw_supply", nameEn: "Chilled-water supply", nameAr: "حرارة المياه المبرّدة الخارجة", deviceEn: "Water temperature probe", deviceAr: "مجس حرارة المياه", unit: "°C", decimals: 1, min: -5, max: 30, limits: { warnHigh: 9, critHigh: 11 }, weight: 1, twin: { base: 6.4, perLoad: 0.5, noise: 0.08 } }),
      s({ key: "chw_return", nameEn: "Chilled-water return", nameAr: "حرارة المياه المبرّدة الراجعة", deviceEn: "Water temperature probe", deviceAr: "مجس حرارة المياه", unit: "°C", decimals: 1, min: -5, max: 35, limits: { warnHigh: 14, critHigh: 16 }, weight: 0.6, twin: { base: 9.6, perLoad: 1.8, noise: 0.1 } }),
      s({ key: "comp_current", nameEn: "Compressor current", nameAr: "تيار الضاغط", deviceEn: "Current clamp", deviceAr: "ملقط قياس التيار", unit: "A", decimals: 0, min: 0, max: 600, limits: { warnHigh: 1.05, critHigh: 1.15 }, ratingKey: "currentA", weight: 1, twin: { base: 0.55, perLoad: 0.38, noise: 0.01 } }),
      s({ key: "power", nameEn: "Power", nameAr: "القدرة", deviceEn: "Energy meter", deviceAr: "عداد الطاقة", unit: "kW", decimals: 1, min: 0, max: 600, limits: { warnHigh: 1.05, critHigh: 1.15 }, ratingKey: "powerKw", weight: 0.6, twin: { base: 0.5, perLoad: 0.42, noise: 0.01 } }),
      s({ key: "vibration", nameEn: "Vibration", nameAr: "الاهتزاز", deviceEn: "Wireless vibration sensor", deviceAr: "مستشعر اهتزاز لاسلكي", unit: "mm/s", decimals: 2, min: 0, max: 50, limits: { warnHigh: 4.5, critHigh: 7.1 }, weight: 1, twin: { base: 1.9, perLoad: 0.6, noise: 0.08 } }),
      s({ key: "discharge_pressure", nameEn: "Discharge pressure", nameAr: "ضغط الطرد", deviceEn: "Pressure transmitter", deviceAr: "مرسل ضغط", unit: "bar", decimals: 1, min: 0, max: 30, limits: { warnHigh: 14, critHigh: 16, warnLow: 6, critLow: 4.5 }, weight: 0.8, twin: { base: 9.6, perLoad: 1.4, noise: 0.08 } }),
    ],
  },
  AHU: {
    type: "AHU",
    nameEn: "Air handling unit",
    nameAr: "وحدة مناولة الهواء",
    signals: [
      s({ key: "supply_air", nameEn: "Supply air", nameAr: "حرارة هواء الإمداد", deviceEn: "Duct temperature sensor", deviceAr: "مستشعر حرارة مجرى الهواء", unit: "°C", decimals: 1, min: -5, max: 50, limits: { warnHigh: 17, critHigh: 20 }, weight: 1, twin: { base: 12.4, perLoad: 1.2, noise: 0.1 } }),
      s({ key: "return_air", nameEn: "Return air", nameAr: "حرارة الهواء الراجع", deviceEn: "Duct temperature sensor", deviceAr: "مستشعر حرارة مجرى الهواء", unit: "°C", decimals: 1, min: -5, max: 50, limits: { warnHigh: 27, critHigh: 30 }, weight: 0.6, twin: { base: 22.6, perLoad: 1.4, noise: 0.1 } }),
      s({ key: "filter_dp", nameEn: "Filter pressure drop", nameAr: "فرق الضغط على الفلتر", deviceEn: "Differential pressure sensor", deviceAr: "مستشعر فرق الضغط", unit: "Pa", decimals: 0, min: 0, max: 1000, limits: { warnHigh: 250, critHigh: 350 }, weight: 0.8, twin: { base: 120, perLoad: 40, noise: 3 } }),
      s({ key: "fan_current", nameEn: "Fan motor current", nameAr: "تيار محرك المروحة", deviceEn: "Current clamp", deviceAr: "ملقط قياس التيار", unit: "A", decimals: 1, min: 0, max: 200, limits: { warnHigh: 1.05, critHigh: 1.15, warnLow: 0.45, critLow: 0.3 }, ratingKey: "currentA", weight: 0.8, twin: { base: 0.6, perLoad: 0.3, noise: 0.008 } }),
      s({ key: "airflow", nameEn: "Airflow", nameAr: "تدفق الهواء", deviceEn: "Airflow station", deviceAr: "محطة قياس تدفق الهواء", unit: "m³/h", decimals: 0, min: 0, max: 40000, limits: { warnLow: 0.7, critLow: 0.55 }, ratingKey: "airflowM3h", weight: 1, twin: { base: 0.82, perLoad: 0.12, noise: 0.008 } }),
    ],
  },
  CRAC: {
    type: "CRAC",
    nameEn: "Server-room cooling unit",
    nameAr: "وحدة تبريد غرفة الخوادم",
    signals: [
      s({ key: "room_air", nameEn: "Room air", nameAr: "حرارة هواء الغرفة", deviceEn: "Room temperature sensor", deviceAr: "مستشعر حرارة الغرفة", unit: "°C", decimals: 1, min: 0, max: 50, limits: { warnHigh: 27, critHigh: 30 }, weight: 1, twin: { base: 22.6, perLoad: 1.0, noise: 0.08 } }),
      s({ key: "supply_air", nameEn: "Supply air", nameAr: "حرارة هواء الإمداد", deviceEn: "Duct temperature sensor", deviceAr: "مستشعر حرارة مجرى الهواء", unit: "°C", decimals: 1, min: 0, max: 50, limits: { warnHigh: 19, critHigh: 22 }, weight: 0.8, twin: { base: 15.2, perLoad: 1.0, noise: 0.08 } }),
      s({ key: "comp_current", nameEn: "Compressor current", nameAr: "تيار الضاغط", deviceEn: "Current clamp", deviceAr: "ملقط قياس التيار", unit: "A", decimals: 1, min: 0, max: 200, limits: { warnHigh: 1.05, critHigh: 1.15, warnLow: 0.35, critLow: 0.25 }, ratingKey: "currentA", weight: 0.8, twin: { base: 0.6, perLoad: 0.3, noise: 0.01 } }),
      s({ key: "drain_pan", nameEn: "Drain pan level", nameAr: "منسوب حوض التصريف", deviceEn: "Float level sensor", deviceAr: "مستشعر منسوب بعوامة", unit: "%", decimals: 0, min: 0, max: 100, limits: { warnHigh: 50, critHigh: 75 }, weight: 1, twin: { base: 12, perLoad: 6, noise: 1 } }),
      s({ key: "humidity", nameEn: "Room humidity", nameAr: "رطوبة الغرفة", deviceEn: "Humidity sensor", deviceAr: "مستشعر الرطوبة", unit: "%RH", decimals: 0, min: 0, max: 100, limits: { warnHigh: 60, critHigh: 70, warnLow: 30, critLow: 20 }, weight: 0.5, twin: { base: 44, perLoad: 2, noise: 0.6 } }),
    ],
  },
  PUMP: {
    type: "PUMP",
    nameEn: "Booster pump",
    nameAr: "مضخة التعزيز",
    signals: [
      s({ key: "flow", nameEn: "Flow", nameAr: "التدفق", deviceEn: "Flow meter", deviceAr: "مقياس التدفق", unit: "L/s", decimals: 1, min: 0, max: 30, limits: { warnLow: 0.5, critLow: 0.35 }, ratingKey: "flowLs", weight: 1, twin: { base: 0.62, perLoad: 0.28, noise: 0.01 } }),
      s({ key: "discharge_pressure", nameEn: "Discharge pressure", nameAr: "ضغط الطرد", deviceEn: "Pressure transmitter", deviceAr: "مرسل ضغط", unit: "bar", decimals: 1, min: 0, max: 16, limits: { warnLow: 3, critLow: 2.2, warnHigh: 8, critHigh: 9.5 }, weight: 0.8, twin: { base: 4.6, perLoad: 1.1, noise: 0.05 } }),
      s({ key: "suction_pressure", nameEn: "Suction pressure", nameAr: "ضغط السحب", deviceEn: "Pressure transmitter", deviceAr: "مرسل ضغط", unit: "bar", decimals: 2, min: 0, max: 6, limits: { warnLow: 0.4, critLow: 0.2 }, weight: 0.5, twin: { base: 1.1, perLoad: -0.2, noise: 0.02 } }),
      s({ key: "motor_current", nameEn: "Motor current", nameAr: "تيار المحرك", deviceEn: "Current clamp", deviceAr: "ملقط قياس التيار", unit: "A", decimals: 1, min: 0, max: 120, limits: { warnHigh: 1.05, critHigh: 1.15 }, ratingKey: "currentA", weight: 0.8, twin: { base: 0.55, perLoad: 0.33, noise: 0.01 } }),
      s({ key: "vibration", nameEn: "Vibration", nameAr: "الاهتزاز", deviceEn: "Wireless vibration sensor", deviceAr: "مستشعر اهتزاز لاسلكي", unit: "mm/s", decimals: 2, min: 0, max: 50, limits: { warnHigh: 4.5, critHigh: 7.1 }, weight: 1, twin: { base: 1.5, perLoad: 0.5, noise: 0.07 } }),
    ],
  },
  POWER_METER: {
    type: "POWER_METER",
    nameEn: "Power meter",
    nameAr: "عداد الكهرباء",
    signals: [
      s({ key: "power", nameEn: "Power", nameAr: "القدرة", deviceEn: "Energy meter", deviceAr: "عداد الطاقة", unit: "kW", decimals: 1, min: 0, max: 2000, limits: { warnHigh: 0.9, critHigh: 1 }, ratingKey: "powerKw", weight: 1, twin: { base: 0.16, perLoad: 0.6, noise: 0.006 } }),
      s({ key: "current", nameEn: "Current", nameAr: "التيار", deviceEn: "Energy meter", deviceAr: "عداد الطاقة", unit: "A", decimals: 0, min: 0, max: 4000, limits: { warnHigh: 0.9, critHigh: 1 }, ratingKey: "currentA", weight: 0.8, twin: { base: 0.16, perLoad: 0.6, noise: 0.006 } }),
      s({ key: "voltage", nameEn: "Voltage", nameAr: "الجهد", deviceEn: "Energy meter", deviceAr: "عداد الطاقة", unit: "V", decimals: 0, min: 0, max: 500, limits: { warnHigh: 418, critHigh: 430, warnLow: 382, critLow: 370 }, weight: 0.6, twin: { base: 401, perLoad: -3, noise: 1 } }),
      s({ key: "power_factor", nameEn: "Power factor", nameAr: "معامل القدرة", deviceEn: "Energy meter", deviceAr: "عداد الطاقة", unit: "", decimals: 2, min: 0, max: 1, limits: { warnLow: 0.85, critLow: 0.8 }, weight: 0.4, twin: { base: 0.93, perLoad: 0.03, noise: 0.004 } }),
    ],
  },
  WATER_METER: {
    type: "WATER_METER",
    nameEn: "Water meter",
    nameAr: "عداد المياه",
    signals: [
      s({ key: "flow", nameEn: "Flow", nameAr: "التدفق", deviceEn: "Ultrasonic water meter", deviceAr: "عداد مياه بالموجات فوق الصوتية", unit: "L/min", decimals: 1, min: 0, max: 400, limits: { warnHigh: 0.85, critHigh: 0.95 }, ratingKey: "flowRangeLmin", weight: 1, twin: { base: 0, perLoad: 0.06, noise: 0 } }),
      s({ key: "pressure", nameEn: "Line pressure", nameAr: "ضغط الخط", deviceEn: "Pressure transmitter", deviceAr: "مرسل ضغط", unit: "bar", decimals: 1, min: 0, max: 12, limits: { warnLow: 2, critLow: 1.4 }, weight: 0.6, twin: { base: 3.6, perLoad: -0.4, noise: 0.04 } }),
      s({ key: "water_temp", nameEn: "Water temperature", nameAr: "حرارة المياه", deviceEn: "Water temperature probe", deviceAr: "مجس حرارة المياه", unit: "°C", decimals: 1, min: 0, max: 70, limits: { warnHigh: 40, critHigh: 45 }, weight: 0.3, twin: { base: 27, perLoad: 2, noise: 0.1 } }),
    ],
  },
  LEAK_ROPE: {
    type: "LEAK_ROPE",
    nameEn: "Leak detection rope",
    nameAr: "حبل كشف التسرب",
    signals: [
      s({ key: "wet", nameEn: "Wet length", nameAr: "الطول المبلل", deviceEn: "Leak detection rope", deviceAr: "حبل كشف التسرب", unit: "m", decimals: 1, min: 0, max: 30, limits: { warnHigh: 0.1, critHigh: 0.3 }, weight: 1, twin: { base: 0, perLoad: 0, noise: 0 } }),
    ],
  },
};

/** Absolute limits for one sensor: fixed numbers, or multiples of the asset rating. */
export function resolveLimits(sig: SignalTemplate, rating: Record<string, number>): Limits {
  if (!sig.ratingKey) return { ...sig.limits };
  const r = rating[sig.ratingKey];
  if (!r) throw new Error(`Missing rating ${sig.ratingKey}`);
  const m = (x?: number | null) => (x == null ? null : round(x * r, sig.decimals + 1));
  return { warnHigh: m(sig.limits.warnHigh), critHigh: m(sig.limits.critHigh), warnLow: m(sig.limits.warnLow), critLow: m(sig.limits.critLow) };
}

/** Healthy profile in absolute units: twin values scale by the rating like the limits. */
export function resolveTwin(sig: SignalTemplate, rating: Record<string, number>) {
  const r = sig.ratingKey ? rating[sig.ratingKey] : 1;
  return { base: sig.twin.base * r, perLoad: sig.twin.perLoad * r, noise: sig.twin.noise * r };
}

/** Warning must sit before critical on each side; low limits below high limits. */
export function validateLimits(l: Limits): string | null {
  const has = (x?: number | null): x is number => x != null && Number.isFinite(x);
  if (has(l.warnHigh) && has(l.critHigh) && l.warnHigh > l.critHigh) return "Warning must not be above critical";
  if (has(l.warnLow) && has(l.critLow) && l.warnLow < l.critLow) return "Low warning must not be below low critical";
  const lo = has(l.warnLow) ? l.warnLow : has(l.critLow) ? l.critLow : null;
  const hi = has(l.warnHigh) ? l.warnHigh : has(l.critHigh) ? l.critHigh : null;
  if (lo != null && hi != null && lo >= hi) return "Low limits must be below high limits";
  return null;
}

export function round(x: number, d: number): number {
  const f = 10 ** d;
  return Math.round(x * f) / f;
}

export const READING_RANGES = ["1h", "6h", "1d", "1w"] as const;
export type ReadingRange = (typeof READING_RANGES)[number];
export const RANGE_MS: Record<ReadingRange, number> = { "1h": 3_600_000, "6h": 21_600_000, "1d": 86_400_000, "1w": 604_800_000 };
