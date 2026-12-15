import { DEFAULT_SETTINGS } from "@sfo/shared";
import { canTransition } from "./lifecycle";
import { slaCompliance, slaDueAt, slaUsed } from "./sla";

const t0 = new Date("2026-12-15T06:00:00Z");
const min = (m: number) => new Date(t0.getTime() + m * 60_000);

describe("SLA", () => {
  it("sets the deadline from the SLA table, not the model", () => {
    expect(slaDueAt("CRITICAL", t0, DEFAULT_SETTINGS).toISOString()).toBe(min(30).toISOString());
    expect(slaDueAt("HIGH", t0, DEFAULT_SETTINGS).toISOString()).toBe(min(120).toISOString());
    expect(slaDueAt("MEDIUM", t0, DEFAULT_SETTINGS).toISOString()).toBe(min(480).toISOString());
    expect(slaDueAt("LOW", t0, DEFAULT_SETTINGS).toISOString()).toBe(min(2880).toISOString());
  });

  it("SLA compliance = on-time / (responded + overdue unresponded)", () => {
    const tickets = [
      { createdAt: t0, slaDueAt: min(30), respondedAt: min(10) },
      { createdAt: t0, slaDueAt: min(30), respondedAt: min(40) },
      { createdAt: t0, slaDueAt: min(30), respondedAt: null },
      { createdAt: t0, slaDueAt: min(500), respondedAt: null },
    ];
    expect(slaCompliance(tickets, min(60))).toBeCloseTo(1 / 3);
    expect(slaCompliance([], min(60))).toBeNull();
  });

  it("measures how much of the window is used", () => {
    expect(slaUsed({ createdAt: t0, slaDueAt: min(30), respondedAt: null }, min(15))).toBeCloseTo(0.5);
  });
});

describe("lifecycle", () => {
  it("may skip forward but never reverse", () => {
    expect(canTransition("OPEN", "IN_PROGRESS")).toBe(true);
    expect(canTransition("OPEN", "PARTS_READY")).toBe(true);
    expect(canTransition("IN_PROGRESS", "PARTS_READY")).toBe(false);
    expect(canTransition("RESOLVED", "OPEN")).toBe(false);
    expect(canTransition("OPEN", "OPEN")).toBe(false);
  });
});
