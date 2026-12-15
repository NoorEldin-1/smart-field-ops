import { selectTechnician } from "./select-technician";

const techs = [
  { id: "e-other", trade: "ELECTRICAL", siteId: "B", available: true },
  { id: "e-same-busy", trade: "ELECTRICAL", siteId: "A", available: true },
  { id: "e-same-free", trade: "ELECTRICAL", siteId: "A", available: true },
  { id: "e-off", trade: "ELECTRICAL", siteId: "A", available: false },
  { id: "g-1", trade: "GENERAL", siteId: "B", available: true },
];
const open = new Map([["e-same-busy", 3], ["e-same-free", 1], ["e-other", 0]]);

describe("selectTechnician", () => {
  it("picks same-site specialist with fewest open jobs", () => {
    expect(selectTechnician("ELECTRICAL", "A", techs, open)?.id).toBe("e-same-free");
  });
  it("falls back to another site of the same trade", () => {
    expect(selectTechnician("ELECTRICAL", "C", techs, open)?.id).toBe("e-other");
  });
  it("then a general technician", () => {
    expect(selectTechnician("PLUMBING", "A", techs, open)?.id).toBe("g-1");
  });
  it("else null", () => {
    expect(selectTechnician("PLUMBING", "A", techs.filter((t) => t.trade !== "GENERAL"), open)).toBeNull();
  });
});
