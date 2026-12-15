import { z } from "zod";

/** The AI writes only words: summary, likely causes (among matched patterns), up to 5 steps, safety. */
export const Diagnosis = z.object({
  summaryEn: z.string().min(1),
  summaryAr: z.string().min(1),
  causes: z.array(z.string()).max(5),
  stepsEn: z.array(z.string()).max(5),
  stepsAr: z.array(z.string()).max(5),
  safetyEn: z.string(),
  safetyAr: z.string(),
  source: z.enum(["ai", "rules"]),
});
export type Diagnosis = z.infer<typeof Diagnosis>;

export const PROVIDER_NAMES = /claude|anthropic|openai|gpt|whisper/i;

/** Numbers in a text that are not in the facts (the AI must not invent figures). */
export function foreignNumbers(text: string, facts: Record<string, unknown>): string[] {
  const allowed = new Set<string>();
  const add = (v: unknown) => {
    if (typeof v === "number") {
      allowed.add(String(v));
      allowed.add(String(Math.round(v)));
      allowed.add(v.toFixed(1));
      allowed.add(v.toFixed(2));
    } else if (typeof v === "string") for (const m of v.match(/\d+(?:\.\d+)?/g) ?? []) allowed.add(m);
    else if (v && typeof v === "object") Object.values(v).forEach(add);
  };
  add(facts);
  // Step numbers 1-5 and common time words are fine.
  for (const n of ["1", "2", "3", "4", "5"]) allowed.add(n);
  return (text.match(/\d+(?:\.\d+)?/g) ?? []).filter((n) => !allowed.has(n) && !allowed.has(String(Number(n))));
}

/** Rejects a diagnosis that names a provider, cites unknown causes or invents numbers. */
export function checkDiagnosis(d: Diagnosis, patterns: string[], facts: Record<string, unknown>): string | null {
  const text = [d.summaryEn, d.summaryAr, ...d.stepsEn, ...d.stepsAr, d.safetyEn, d.safetyAr].join("\n");
  if (PROVIDER_NAMES.test(text)) return "names a provider";
  if (d.causes.some((c) => !patterns.includes(c))) return "cause outside the matched patterns";
  const extra = foreignNumbers(text, facts);
  if (extra.length) return `numbers not in the facts: ${extra.join(", ")}`;
  return null;
}

export const AUTONOMY_LEVELS = ["ADVISORY", "ASSISTED", "AUTOPILOT"] as const;
export type Autonomy = (typeof AUTONOMY_LEVELS)[number];
