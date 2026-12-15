import { ASSET_TEMPLATES, AssetType, resolveLimits } from "@sfo/shared";
import assets from "../../prisma/seed/assets.json";
import { level } from "../assets/limits";
import { siteKind } from "./simulator.service";
import { FAULTS } from "./faults";
import { dayKind, load } from "./load-profile";
import { TwinAsset, twinReadings, twinValue } from "./twin";

const SERVER_ROOM_SITES = new Set(["KDC"]);

function fleet(): (TwinAsset & { tag: string })[] {
  return assets.map((a) => ({
    tag: a.tag,
    type: a.type as AssetType,
    rating: a.rating as Record<string, number>,
    siteKind: siteKind(SERVER_ROOM_SITES.has(a.site), a.servesServerRoom, a.site),
    sensors: ASSET_TEMPLATES[a.type as AssetType].signals.map((s) => ({ id: `${a.tag}.${s.key}`, signal: s.key })),
  }));
}

// 2026-12-13 is a Sunday (a working day in Saudi Arabia).
const sunday = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 13, h - 3, m));

describe("digital twin", () => {
  it("a healthy twin over 7 simulated days never crosses a warning limit", () => {
    const start = sunday(0).getTime();
    for (const a of fleet()) {
      const limits = Object.fromEntries(
        ASSET_TEMPLATES[a.type].signals.map((s) => [s.key, resolveLimits(s, a.rating)]),
      );
      for (let t = start; t < start + 7 * 86_400_000; t += 97_000) {
        for (const r of twinReadings(a, new Date(t))) {
          const signal = r.sensorId.split(".")[1];
          if (level(r.value, limits[signal]) !== "NORMAL") throw new Error(`${r.sensorId} ${r.value} at ${new Date(t).toISOString()}`);
        }
      }
    }
  });

  it("load follows the Saudi week and office hours; server rooms run 24/7", () => {
    expect(dayKind(sunday(10))).toBe("WORK");
    expect(dayKind(new Date(Date.UTC(2026, 11, 18, 7)))).toBe("FRI");
    expect(dayKind(new Date(Date.UTC(2026, 11, 19, 7)))).toBe("SAT");
    expect(load("office", sunday(11))).toBeGreaterThan(0.6);
    expect(load("office", sunday(5))).toBeLessThan(0.2);
    expect(load("office", sunday(20))).toBeLessThan(0.2);
    expect(load("office", new Date(Date.UTC(2026, 11, 18, 8)))).toBeLessThan(0.2); // Friday 11:00
    expect(load("serverRoom", sunday(3))).toBeGreaterThan(0.7);
    expect(load("residential", sunday(2))).toBe(0);
  });

  it("bearing wear at a 1-minute ramp passes the 7.1 mm/s critical limit within 90 s", () => {
    const ch = fleet().find((a) => a.tag === "KDC-CH-01")!;
    const startedAt = sunday(10);
    const f = [{ def: FAULTS.bearing_wear, startedAt, rampMinutes: 1 }];
    expect(twinValue(ch, "vibration", new Date(startedAt.getTime() + 90_000), f)).toBeGreaterThan(7.1);
    expect(twinValue(ch, "vibration", startedAt, f)).toBeLessThan(4.5);
  });

  it("each fault applies to its machine types and moves at least one signal past a limit (except sensor faults)", () => {
    for (const def of Object.values(FAULTS)) {
      if (def.stuck || def.id === "hidden_leak" || def.id === "running_off_hours") continue;
      for (const type of def.types) {
        const a = fleet().find((x) => x.type === type)!;
        const limits = Object.fromEntries(ASSET_TEMPLATES[type].signals.map((s) => [s.key, resolveLimits(s, a.rating)]));
        const at = sunday(11);
        const rs = twinReadings(a, at, [{ def, startedAt: new Date(at.getTime() - 120_000), rampMinutes: 1 }]);
        expect(rs.some((r) => level(r.value, limits[r.sensorId.split(".")[1]]) !== "NORMAL")).toBe(true);
      }
    }
  });

  it("a hidden leak keeps night flow above 0.5% of the meter range; healthy night flow is zero", () => {
    const wm = fleet().find((a) => a.tag === "DRC-WM-01")!;
    const night = sunday(2);
    expect(twinValue(wm, "flow", night)).toBe(0);
    const f = [{ def: FAULTS.hidden_leak, startedAt: new Date(night.getTime() - 86_400_000), rampMinutes: 60 }];
    expect(twinValue(wm, "flow", night, f)).toBeGreaterThan(0.005 * 120);
  });

  it("a stuck sensor repeats one value", () => {
    const ch = fleet().find((a) => a.tag === "RHT-CH-01")!;
    const stuck = new Map<string, number>();
    const f = [{ def: FAULTS.stuck_sensor, startedAt: sunday(9), rampMinutes: 1 }];
    const v = [0, 5, 10].map((s) => twinReadings(ch, new Date(sunday(10).getTime() + s * 1000), f, stuck).find((r) => r.sensorId.endsWith("vibration"))!.value);
    expect(new Set(v).size).toBe(1);
  });
});
