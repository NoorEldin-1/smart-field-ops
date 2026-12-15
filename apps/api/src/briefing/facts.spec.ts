import { numbersAllowed, templateBriefing, templateBriefingAr } from "./facts";

const facts = {
  criticalOpen: 2, activeTickets: 7, atRisk: [{ code: "TKT-2026-005", minutesLeft: 12, site: "Khobar Data Center", siteAr: "مركز بيانات الخبر" }],
  breached: 0, shortfalls: [{ sku: "HV-CDP-01", name: "Condensate Pump", nameAr: "مضخة تصريف", qty: 1 }], needsReview: 1, unassigned: 0,
};

describe("briefing checks", () => {
  it("accepts text whose numbers all come from the facts", () => {
    expect(numbersAllowed("2 critical, TKT-2026-005 has 12 minutes left.", facts)).toBe(true);
  });
  it("rejects a number the facts do not contain", () => {
    expect(numbersAllowed("3 critical tickets are open.", facts)).toBe(false);
  });
  it("the template only uses fact numbers", () => {
    expect(numbersAllowed(templateBriefing(facts), facts)).toBe(true);
    expect(numbersAllowed(templateBriefingAr(facts), facts)).toBe(true);
  });
  it("reads Arabic-Indic digits as the same numbers", () => {
    expect(numbersAllowed("٢ بلاغات حرجة", facts)).toBe(true);
    expect(numbersAllowed("٣ بلاغات حرجة", facts)).toBe(false);
  });
});
