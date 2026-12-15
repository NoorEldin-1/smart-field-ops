import type { Diagnosis } from "@sfo/shared";
import { PATTERNS } from "../detector/signatures";

/**
 * Used only when the AI service cannot be reached at all. The AI service has its own,
 * richer rules templates; this keeps the alert explainable even with the service down.
 */
export function localDiagnosis(a: { nameEn: string; nameAr: string; tag: string }, titleEn: string, titleAr: string, pattern: string | null): Diagnosis {
  const p = pattern ? PATTERNS[pattern] : undefined;
  return {
    summaryEn: `${titleEn} on ${a.nameEn} (${a.tag}).${p ? ` The readings match the ${p.nameEn.toLowerCase()} pattern.` : ""}`,
    summaryAr: `${titleAr} في ${a.nameAr} (${a.tag}).${p ? ` القراءات تطابق نمط ${p.nameAr}.` : ""}`,
    causes: p ? [p.id] : [],
    stepsEn: ["Check the machine on site and confirm the reading.", "Compare with the panel or local gauge.", "Record what you found when you close the ticket."],
    stepsAr: ["افحص الجهاز في الموقع وتأكد من القراءة.", "قارن مع اللوحة أو المقياس المحلي.", "سجّل ما وجدته عند إغلاق التذكرة."],
    safetyEn: "Isolate power before opening any panel.",
    safetyAr: "افصل الكهرباء قبل فتح أي لوحة.",
    source: "rules",
  };
}
