import { z } from "zod";

export const TradeSchema = z.enum(["ELECTRICAL", "HVAC", "PLUMBING", "GENERAL"]);
export const PrioritySchema = z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]);

export const PredictedPart = z.object({
  search: z.string().min(2),
  category: TradeSchema,
  quantity: z.number().int().min(1).max(50),
  reason: z.string(),
});
export type PredictedPart = z.infer<typeof PredictedPart>;

export const TriageForm = z.object({
  template: z.enum(["FORM_ELECTRICAL_V1", "FORM_HVAC_V1", "FORM_PLUMBING_V1", "FORM_GENERAL_V1"]),
  fields: z.record(z.string(), z.union([z.string(), z.boolean(), z.array(z.string())])),
});

export const TriageStep = z.object({ name: z.string(), ms: z.number() });

export const TriageResult = z.object({
  language: z.string(),
  titleEn: z.string(),
  titleAr: z.string(),
  descriptionEn: z.string(),
  descriptionAr: z.string(),
  category: TradeSchema,
  priority: PrioritySchema,
  confidence: z.number().min(0).max(1),
  form: TriageForm,
  parts: z.array(PredictedPart).max(8),
  source: z.enum(["ai", "rules"]),
  reason: z.string().optional(),
  steps: z.array(TriageStep).optional(),
});
export type TriageResult = z.infer<typeof TriageResult>;

const TEMPLATE_TRADE: Record<string, z.infer<typeof TradeSchema>> = {
  FORM_ELECTRICAL_V1: "ELECTRICAL",
  FORM_HVAC_V1: "HVAC",
  FORM_PLUMBING_V1: "PLUMBING",
  FORM_GENERAL_V1: "GENERAL",
};

/** Spec 4.5: if category and form template disagree, the form wins. */
export function reconcileCategory(r: TriageResult): TriageResult {
  const trade = TEMPLATE_TRADE[r.form.template];
  return trade && trade !== r.category ? { ...r, category: trade } : r;
}
