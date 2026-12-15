import { describe, expect, it } from "vitest";
import { ASSET_TEMPLATES, ASSET_TYPES, resolveLimits, resolveTwin, validateLimits } from "./assets";

const ratings: Record<string, Record<string, number>> = {
  CHILLER: { currentA: 220, powerKw: 140 },
  AHU: { currentA: 24, airflowM3h: 18000 },
  CRAC: { currentA: 32 },
  PUMP: { currentA: 18, flowLs: 6 },
  POWER_METER: { powerKw: 160, currentA: 260 },
  WATER_METER: { flowRangeLmin: 250 },
  LEAK_ROPE: {},
};

describe("limits validation", () => {
  it("rejects warning above critical", () => {
    expect(validateLimits({ warnHigh: 8, critHigh: 7.1 })).toMatch(/Warning/);
  });
  it("rejects a low warning below the low critical", () => {
    expect(validateLimits({ warnLow: 3, critLow: 4 })).toMatch(/Low warning/);
  });
  it("rejects low limits above high limits", () => {
    expect(validateLimits({ warnLow: 10, warnHigh: 9 })).toMatch(/below/);
  });
  it("accepts the template limits", () => {
    for (const type of ASSET_TYPES)
      for (const sig of ASSET_TEMPLATES[type].signals) expect(validateLimits(resolveLimits(sig, ratings[type]))).toBeNull();
  });
});

describe("templates", () => {
  it("uses rating multiples for compressor current (1.05 / 1.15)", () => {
    const sig = ASSET_TEMPLATES.CHILLER.signals.find((s) => s.key === "comp_current")!;
    expect(resolveLimits(sig, { currentA: 200 })).toMatchObject({ warnHigh: 210, critHigh: 230 });
  });
  it("keeps fixed vibration limits 4.5 / 7.1", () => {
    const sig = ASSET_TEMPLATES.CHILLER.signals.find((s) => s.key === "vibration")!;
    expect(resolveLimits(sig, {})).toMatchObject({ warnHigh: 4.5, critHigh: 7.1 });
  });
  it("healthy profile stays clear of every warning limit at any load, with 4 sigma of noise", () => {
    for (const type of ASSET_TYPES) {
      for (const sig of ASSET_TEMPLATES[type].signals) {
        const l = resolveLimits(sig, ratings[type]);
        const t = resolveTwin(sig, ratings[type]);
        for (const load of [0, 0.5, 1.1]) {
          const v = t.base + t.perLoad * load;
          const hi = v + 4 * t.noise;
          const lo = v - 4 * t.noise;
          if (l.warnHigh != null) expect(hi, `${type}.${sig.key} high @${load}`).toBeLessThan(l.warnHigh);
          if (l.warnLow != null) expect(lo, `${type}.${sig.key} low @${load}`).toBeGreaterThan(l.warnLow);
          expect(lo).toBeGreaterThanOrEqual(sig.min);
          expect(hi).toBeLessThanOrEqual(sig.max);
        }
      }
    }
  });
});
