import type { Priority } from "@sfo/shared";

export function slaMinutes(priority: Priority, settings: Record<string, unknown>): number {
  return Number(settings[`sla.${priority}.minutes`]);
}

/** The deadline always comes from the SLA table, never from the model. */
export function slaDueAt(priority: Priority, createdAt: Date, settings: Record<string, unknown>): Date {
  return new Date(createdAt.getTime() + slaMinutes(priority, settings) * 60_000);
}

export interface SlaTicket {
  createdAt: Date;
  slaDueAt: Date;
  respondedAt: Date | null;
}

/** SLA compliance = on-time responses / (all responses + overdue tickets with no response). */
export function slaCompliance(tickets: SlaTicket[], now: Date): number | null {
  let onTime = 0;
  let responded = 0;
  let overdue = 0;
  for (const t of tickets) {
    if (t.respondedAt) {
      responded++;
      if (t.respondedAt <= t.slaDueAt) onTime++;
    } else if (now > t.slaDueAt) overdue++;
  }
  const denom = responded + overdue;
  return denom === 0 ? null : onTime / denom;
}

/** Fraction of the SLA window used (0..∞). */
export function slaUsed(t: SlaTicket, now: Date): number {
  const total = t.slaDueAt.getTime() - t.createdAt.getTime();
  return total <= 0 ? 1 : (now.getTime() - t.createdAt.getTime()) / total;
}
