import { describe, expect, it } from "vitest";
import { reconcileCategory, TriageResult } from "./triage";

const base = {
  language: "en", titleEn: "t", titleAr: "ع", descriptionEn: "d", descriptionAr: "و",
  category: "PLUMBING", priority: "HIGH", confidence: 0.8,
  form: { template: "FORM_HVAC_V1", fields: {} }, parts: [], source: "ai",
} as const;

describe("TriageResult", () => {
  it("accepts a valid result", () => {
    expect(TriageResult.safeParse(base).success).toBe(true);
  });
  it("rejects confidence above 1", () => {
    expect(TriageResult.safeParse({ ...base, confidence: 1.4 }).success).toBe(false);
  });
  it("lets the form template win over the category", () => {
    expect(reconcileCategory(TriageResult.parse(base)).category).toBe("HVAC");
  });
});

describe("TriageResult from the Python service", () => {
  it("accepts null for optional fields (Pydantic sends None as null)", () => {
    const base = {
      language: "en", titleEn: "t", titleAr: "t", descriptionEn: "d", descriptionAr: "d",
      category: "ELECTRICAL", priority: "HIGH", confidence: 0.5,
      form: { template: "FORM_ELECTRICAL_V1", fields: {} }, parts: [], source: "rules",
    };
    expect(TriageResult.safeParse({ ...base, reason: null, steps: null }).success).toBe(true);
  });
});
