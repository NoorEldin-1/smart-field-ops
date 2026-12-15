import { AssetType } from "@sfo/shared";
import { FAULTS } from "../simulator/faults";
import { learn } from "./baseline";
import { detect } from "./detect";
import { healthScore, scoreFrom } from "./health";
import { limitLevel } from "./limits";
import { trend } from "./trend";
import { NOW, windowOf } from "./sim-window";
import { Baseline } from "./types";
import { hiddenLeak, offHours, usualNightKw, wasteFindings } from "./waste";

const pts = (vals: number[]) => vals.map((value) => ({ value }));
const vib = { warnHigh: 4.5, critHigh: 7.1 };

describe("layer 1: limits", () => {
  it("limit layer needs 80% of the last 2 minutes past the limit", () => {
    expect(limitLevel(pts([...Array(19).fill(8), ...Array(5).fill(3)]), vib)).toBe("NORMAL"); // 79%
    expect(limitLevel(pts([...Array(20).fill(8), ...Array(4).fill(3)]), vib)).toBe("CRITICAL"); // 83%
  });
  it("limit clears only with a 2% margin", () => {
    const hold = pts([...Array(20).fill(3), ...Array(4).fill(7.0)]); // 7.0 is within 2% of 7.1
    expect(limitLevel(hold, vib, "CRITICAL")).toBe("CRITICAL");
    const clear = pts([...Array(20).fill(3), ...Array(4).fill(6.9)]);
    expect(limitLevel(clear, vib, "CRITICAL")).not.toBe("CRITICAL");
  });
});

describe("health score", () => {
  it("health = 100*(1-(0.6*worst + 0.4*weightedAvg))", () => {
    // Chiller weights: supply 1, return .6, current 1, power .6, vibration 1, pressure .8 (sum 5).
    const p = [1, 0.6, 1, 0.6, 1, 0.8].map((weight, i) => ({ weight, penalty: i === 4 ? 1 : 0 }));
    expect(scoreFrom(p)).toBe(Math.round(100 * (1 - (0.6 * 1 + 0.4 * (1 / 5)))));
    expect(scoreFrom(p)).toBe(32);
  });
  it("a chiller with critical vibration is CRITICAL with vibration as the top driver", () => {
    const w = windowOf("CHILLER", [{ def: FAULTS.bearing_wear, startedAt: new Date(NOW - 10 * 60_000), rampMinutes: 1 }]);
    const h = healthScore(w, detect(w, new Map()));
    expect(h.state).toBe("CRITICAL");
    expect(h.drivers[0].signal).toBe("vibration");
  });
  it("coverage below 50% gives UNKNOWN and no score", () => {
    const w = windowOf("CHILLER");
    w.sensors.slice(0, 4).forEach((s) => (s.lastAt = NOW - 60_000));
    expect(healthScore(w, [])).toMatchObject({ score: null, state: "UNKNOWN" });
  });
});

describe("detector on the twin", () => {
  it.each(["CHILLER", "CRAC", "AHU", "PUMP"] as AssetType[])("a healthy %s gives no findings and a normal score", (type) => {
    const w = windowOf(type);
    expect(detect(w, new Map())).toEqual([]);
    expect(healthScore(w, []).state).toBe("NORMAL");
  });
  it.each([
    ["CHILLER", "bearing_wear"], ["CHILLER", "low_refrigerant"], ["CHILLER", "condenser_fouling"], ["CHILLER", "electrical_overload"],
    ["CRAC", "drain_blocked"], ["CRAC", "low_refrigerant"], ["AHU", "clogged_filter"], ["AHU", "belt_slip"],
    ["PUMP", "bearing_wear"], ["PUMP", "pump_seal_leak"],
  ] as [AssetType, string][])("%s %s is recognised by its signature", (type, fault) => {
    const w = windowOf(type, [{ def: FAULTS[fault], startedAt: new Date(NOW - 10 * 60_000), rampMinutes: 1 }]);
    const f = detect(w, new Map()).filter((x) => x.layer === 4);
    expect(f.map((x) => x.pattern)).toContain(fault);
  });
  it("a stuck sensor is a SENSOR finding and raises no machine alarm", () => {
    const w = windowOf("CHILLER", [{ def: FAULTS.stuck_sensor, startedAt: new Date(NOW - 10 * 60_000), rampMinutes: 1 }]);
    const f = detect(w, new Map());
    expect(f).toEqual([expect.objectContaining({ kind: "SENSOR", pattern: "stuck", signal: "vibration" })]);
  });
  it("no data is only a fault while the feed is alive", () => {
    const w = windowOf("CHILLER");
    w.sensors[0].lastAt = NOW - 3 * 60_000;
    expect(detect(w, new Map()).map((f) => f.pattern)).toContain("silent");
    expect(detect({ ...w, feedAlive: false }, new Map()).filter((f) => f.kind === "SENSOR")).toEqual([]);
  });
});

describe("trend and baselines", () => {
  it("trend forecast is reported as a projection, not a failure date", () => {
    const w = windowOf("CHILLER");
    const s = w.sensors.find((x) => x.signal === "vibration")!;
    // A slow climb of 0.12 mm/s per hour on top of the usual value.
    s.aggs = s.aggs.map((p) => ({ at: p.at, avg: (s.usualAt!(p.at)?.mean ?? 2.3) + 0.12 * ((p.at - (NOW - 6 * 3_600_000)) / 3_600_000) + 0.6 }));
    const f = trend(w).find((x) => x.signal === "vibration");
    expect(f).toBeDefined();
    expect(f!.forecastHours).toBeGreaterThan(0);
    expect(f!.forecastHours).toBeLessThanOrEqual(24);
    expect(String(f!.facts.note)).toMatch(/projection of the trend, not a failure date/);
  });
  it("baselines exclude periods with alerts", () => {
    const rows = Array.from({ length: 24 }, (_, i) => ({ at: NOW - i * 86_400_000 / 4, avg: 2 }));
    const bad = rows.map((r, i) => (i < 12 ? { ...r, avg: 9 } : r));
    const withFault = learn(bad);
    const clean = learn(bad, [{ from: bad[11].at, to: bad[0].at }]);
    const slot = (m: Map<string, Baseline>) => [...m.values()][0];
    expect(slot(withFault)?.mean ?? 9).toBeGreaterThan(2);
    for (const b of clean.values()) expect(b.mean).toBe(2);
  });
});

describe("night waste", () => {
  const cfg = { start: 1, end: 4, nights: 3, needed: 2 };
  // Night buckets: 01:00–04:00 Riyadh = 22:00–01:00 UTC.
  const nights = (perNight: number[], now: number) =>
    perNight.flatMap((v, n) => Array.from({ length: 36 }, (_, i) => ({ at: Date.UTC(2026, 11, 12 + n, 22) + i * 300_000, avg: v })));
  const now = Date.UTC(2026, 11, 15, 8);

  it("hidden leak needs 2 of 3 nights with min night flow above 0.5% of range", () => {
    expect(hiddenLeak(nights([0, 0, 3], now), 120, cfg, now).nightsHit).toBe(1);
    const w = hiddenLeak(nights([0, 3, 3], now), 120, cfg, now);
    expect(w.nightsHit).toBe(2);
    expect(w.m3PerDay).toBeCloseTo((3 * 1440) / 1000, 2);
    expect(hiddenLeak(nights([0.5, 0.5, 0.5], now), 120, cfg, now).nightsHit).toBe(0); // 0.42% of range
  });
  it("running off-hours needs night power 25% above the usual night", () => {
    const usual = usualNightKw({ powerKw: 160 });
    expect(offHours(nights([usual * 1.2, usual * 1.2, usual * 1.2], now), usual, cfg, now).nightsHit).toBe(0);
    const w = offHours(nights([usual * 1.5, usual * 1.5, usual], now), usual, cfg, now);
    expect(w.nightsHit).toBe(2);
    expect(w.kwhPerNight).toBe(Math.round(usual * 0.5 * 12));
  });
  it("a meter feeding a server room is not waste for running all night", () => {
    const rating = { powerKw: 160 };
    const serverNight = usualNightKw(rating, "serverRoom");
    expect(serverNight).toBeGreaterThan(usualNightKw(rating) * 1.25);
    const power = nights([serverNight, serverNight, serverNight], now);
    expect(wasteFindings("POWER_METER", rating, { power }, cfg, now, "serverRoom")).toEqual([]);
    const hot = nights([serverNight * 1.4, serverNight * 1.4, serverNight * 1.4], now);
    expect(wasteFindings("POWER_METER", rating, { power: hot }, cfg, now, "serverRoom")).toHaveLength(1);
  });
});
