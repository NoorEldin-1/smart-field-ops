import { Diagnosis, FORM_TEMPLATES, Priority, Trade, TriageResult } from "@sfo/shared";
import { PATTERNS } from "../detector/signatures";

const TYPE_TRADE: Record<string, Trade> = {
  CHILLER: "HVAC", AHU: "HVAC", CRAC: "HVAC", PUMP: "PLUMBING", POWER_METER: "ELECTRICAL", WATER_METER: "PLUMBING", LEAK_ROPE: "PLUMBING",
};

export interface WorkOrderInput {
  asset: { tag: string; type: string; nameEn: string; nameAr: string; area: string };
  alert: { code: string; titleEn: string; titleAr: string; pattern: string | null; signal: string | null; severity: Priority; evidenceScore: number };
  diagnosis: Diagnosis | null;
}

/**
 * A sensor work order is a TriageResult built from the pattern, never from the AI:
 * the same fault always gives the same trade, form and parts. The AI's words (diagnosis)
 * only fill the description.
 */
export function buildWorkOrder(i: WorkOrderInput): TriageResult {
  const p = i.alert.pattern ? PATTERNS[i.alert.pattern] : undefined;
  const trade: Trade = p?.trade ?? TYPE_TRADE[i.asset.type] ?? "GENERAL";
  const what = { en: p?.nameEn ?? i.alert.titleEn, ar: p?.nameAr ?? i.alert.titleAr };
  const d = i.diagnosis;
  const stepsEn = d?.stepsEn.length ? `\nSteps: ${d.stepsEn.map((s, n) => `${n + 1}. ${s}`).join(" ")}` : "";
  const stepsAr = d?.stepsAr.length ? `\nالخطوات: ${d.stepsAr.map((s, n) => `${n + 1}. ${s}`).join(" ")}` : "";
  return {
    language: "en",
    titleEn: `${what.en} · ${i.asset.nameEn} ${i.asset.tag}`,
    titleAr: `${what.ar} · ${i.asset.nameAr} ${i.asset.tag}`,
    descriptionEn: `${d?.summaryEn ?? `${i.alert.titleEn} on ${i.asset.nameEn} (${i.asset.tag}).`}${stepsEn}${d?.safetyEn ? `\nSafety: ${d.safetyEn}` : ""}`,
    descriptionAr: `${d?.summaryAr ?? `${i.alert.titleAr} في ${i.asset.nameAr} (${i.asset.tag}).`}${stepsAr}${d?.safetyAr ? `\nالسلامة: ${d.safetyAr}` : ""}`,
    category: trade,
    priority: i.alert.severity,
    confidence: Math.max(0.6, Math.min(1, i.alert.evidenceScore)),
    form: {
      template: FORM_TEMPLATES[trade],
      fields: {
        asset_tag: i.asset.tag,
        alert: i.alert.code,
        pattern: what.en,
        ...(i.alert.signal ? { signal: i.alert.signal } : {}),
      },
    },
    parts: p?.parts ?? [],
    source: "rules",
    reason: `From sensor alert ${i.alert.code}; parts from the ${what.en.toLowerCase()} pattern.`,
  };
}
