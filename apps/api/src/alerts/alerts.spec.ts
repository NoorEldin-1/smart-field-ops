import { PATTERNS } from "../detector/signatures";
import { actionFor, shouldAutopilot } from "./autonomy";
import { severityOf } from "./severity";
import { buildWorkOrder } from "./work-order";

const plain = { servesServerRoom: false, criticality: "NORMAL" };
const serverRoom = { servesServerRoom: true, criticality: "HIGH" };

describe("severity", () => {
  it("severity: Watch→LOW, Warning→HIGH, Critical→CRITICAL, +1 for server room", () => {
    expect(severityOf({ kind: "MACHINE", level: "WATCH" }, plain)).toBe("LOW");
    expect(severityOf({ kind: "MACHINE", level: "WARNING" }, plain)).toBe("HIGH");
    expect(severityOf({ kind: "MACHINE", level: "CRITICAL" }, plain)).toBe("CRITICAL");
    expect(severityOf({ kind: "MACHINE", level: "WATCH" }, serverRoom)).toBe("MEDIUM");
    expect(severityOf({ kind: "MACHINE", level: "WARNING" }, serverRoom)).toBe("CRITICAL");
  });
  it("a forecast under 4 hours is at least HIGH", () => {
    expect(severityOf({ kind: "MACHINE", level: "WATCH", forecastHours: 3 }, plain)).toBe("HIGH");
    expect(severityOf({ kind: "MACHINE", level: "WATCH", forecastHours: 10 }, plain)).toBe("LOW");
  });
  it("a sensor fault is always LOW and waste is at most MEDIUM", () => {
    expect(severityOf({ kind: "SENSOR", level: "CRITICAL" }, serverRoom)).toBe("LOW");
    expect(severityOf({ kind: "WASTE", level: "CRITICAL" }, serverRoom)).toBe("MEDIUM");
  });
});

describe("autonomy", () => {
  const strong = { kind: "MACHINE" as const, severity: "CRITICAL" as const, evidenceScore: 0.9, hasDiagnosis: true };
  it("autopilot dispatches HIGH/CRITICAL machine alerts with evidence >= 0.6 and a diagnosis; waste waits", () => {
    expect(shouldAutopilot("AUTOPILOT", strong, 0.6)).toBe(true);
    expect(shouldAutopilot("AUTOPILOT", { ...strong, severity: "MEDIUM" }, 0.6)).toBe(false);
    expect(shouldAutopilot("AUTOPILOT", { ...strong, evidenceScore: 0.5 }, 0.6)).toBe(false);
    expect(shouldAutopilot("AUTOPILOT", { ...strong, hasDiagnosis: false }, 0.6)).toBe(false);
    expect(shouldAutopilot("AUTOPILOT", { ...strong, kind: "WASTE" }, 0.6)).toBe(false);
    expect(shouldAutopilot("ASSISTED", strong, 0.6)).toBe(false);
  });
  it("sensor alerts never offer a work order", () => {
    expect(actionFor("AUTOPILOT", "SENSOR")).toBe("none");
    expect(actionFor("ADVISORY", "MACHINE")).toBe("create");
    expect(actionFor("ASSISTED", "MACHINE")).toBe("approve");
    expect(actionFor("ADVISORY", "WASTE")).toBe("approve");
  });
});

describe("sensor work order", () => {
  it("sensor work order parts come from the pattern, never from the AI", () => {
    const aiSaid = {
      summaryEn: "Replace the compressor and 9 filters", summaryAr: "س", causes: ["bearing_wear"],
      stepsEn: [], stepsAr: [], safetyEn: "", safetyAr: "", source: "ai" as const,
    };
    const wo = buildWorkOrder({
      asset: { tag: "KDC-CH-01", type: "CHILLER", nameEn: "Chiller 1", nameAr: "المبرّد 1", area: "Chiller yard" },
      alert: { code: "ALR-2026-001", titleEn: "Bearing wear", titleAr: "تآكل المحامل", pattern: "bearing_wear", signal: "vibration", severity: "CRITICAL", evidenceScore: 0.9 },
      diagnosis: aiSaid,
    });
    expect(wo.parts).toEqual(PATTERNS.bearing_wear.parts);
    expect(wo).toMatchObject({ category: "HVAC", priority: "CRITICAL", source: "rules", form: { template: "FORM_HVAC_V1" } });
  });
});
