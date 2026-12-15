import { ruleAnswer } from "./answer";

describe("copilot rule answers", () => {
  it("names the nearest ticket still inside its deadline and counts the late ones apart", () => {
    const text = ruleAnswer([{ tool: "sla_risk", result: { late: 4, atRisk: [{ code: "TKT-2026-007", site: "Riyadh HQ Tower", minutesLeft: 95 }] } }], "en");
    expect(text).toContain("TKT-2026-007 at Riyadh HQ Tower is closest to its deadline with 95 minutes left; 4 already past it");
    expect(text).not.toMatch(/-\d+ minutes/);
  });

  it("uses the Arabic site name in Arabic", () => {
    const text = ruleAnswer([{ tool: "sla_risk", result: { late: 0, atRisk: [{ code: "TKT-2026-007", site: "Riyadh HQ Tower", siteAr: "برج المقر الرئيسي", minutesLeft: 95 }] } }], "ar");
    expect(text).toContain("برج المقر الرئيسي");
    expect(text).not.toContain("Riyadh");
  });

  it("says when every waiting ticket is already late", () => {
    expect(ruleAnswer([{ tool: "sla_risk", result: { late: 3, atRisk: [] } }], "en")).toContain("3 tickets are past their deadline");
  });

  it("reports the true number of active tickets, not the length of the sample", () => {
    const tickets = ["001", "002", "003", "004", "005", "006", "007", "008"].map((n) => ({ code: `TKT-2026-${n}` }));
    const text = ruleAnswer([{ tool: "list_tickets", result: { total: 11, tickets } }], "en");
    expect(text).toContain("11 active tickets: TKT-2026-001, TKT-2026-002, TKT-2026-003, TKT-2026-004 and 7 more");
  });
});
