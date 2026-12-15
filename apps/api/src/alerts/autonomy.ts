import type { Autonomy, Priority } from "@sfo/shared";

/**
 * Autopilot dispatches only HIGH and CRITICAL machine alerts with strong evidence and a diagnosis.
 * Waste always waits for a person; sensor alerts never become work orders.
 */
export function shouldAutopilot(
  level: Autonomy,
  a: { kind: "MACHINE" | "WASTE" | "SENSOR"; severity: Priority; evidenceScore: number; hasDiagnosis: boolean },
  evidenceMin: number,
): boolean {
  return (
    level === "AUTOPILOT" &&
    a.kind === "MACHINE" &&
    (a.severity === "HIGH" || a.severity === "CRITICAL") &&
    a.evidenceScore >= evidenceMin &&
    a.hasDiagnosis
  );
}

/** Which button the screen shows for an open alert. */
export function actionFor(level: Autonomy, kind: "MACHINE" | "WASTE" | "SENSOR"): "none" | "create" | "approve" {
  if (kind === "SENSOR") return "none";
  if (kind === "WASTE") return "approve";
  return level === "ADVISORY" ? "create" : "approve";
}
