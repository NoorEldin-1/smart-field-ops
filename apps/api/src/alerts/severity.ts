import type { Priority } from "@sfo/shared";
import type { Finding, FindingKind, FindingLevel } from "../detector/types";

const ORDER: Priority[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
export const rank = (p: Priority) => ORDER.indexOf(p);
export const maxPriority = (a: Priority, b: Priority): Priority => (rank(a) >= rank(b) ? a : b);
const up = (p: Priority): Priority => ORDER[Math.min(ORDER.length - 1, rank(p) + 1)];

const BASE: Record<FindingLevel, Priority> = { WATCH: "LOW", WARNING: "HIGH", CRITICAL: "CRITICAL" };

/**
 * Severity is decided by rules (spec 4.9): Watch → LOW, Warning → HIGH, Critical → CRITICAL;
 * one step up for machines serving a server room or of high criticality; a forecast under
 * 4 hours is at least HIGH; a sensor fault is always LOW; waste is at most MEDIUM.
 */
export function severityOf(
  f: Pick<Finding, "level" | "forecastHours"> & { kind: FindingKind },
  asset: { servesServerRoom: boolean; criticality: string },
): Priority {
  if (f.kind === "SENSOR") return "LOW";
  let p = BASE[f.level];
  if (asset.servesServerRoom || asset.criticality === "HIGH") p = up(p);
  if (f.forecastHours != null && f.forecastHours < 4) p = maxPriority(p, "HIGH");
  if (f.kind === "WASTE" && rank(p) > rank("MEDIUM")) p = "MEDIUM";
  return p;
}
