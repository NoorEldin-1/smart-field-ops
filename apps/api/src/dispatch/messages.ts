import type { TicketPartResult } from "../storehouse/storehouse.service";

const hhmm = (d: Date, tz = "Asia/Riyadh") =>
  d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz });

export function technicianJob(code: string, priority: string, title: string, site: string, due: Date): string {
  return `New job: ${code} [${priority}] ${title} @ ${site}. Respond by ${hhmm(due)}.`;
}

export function storekeeperPick(code: string, parts: TicketPartResult[]): string | null {
  const lines = parts.filter((p) => p.reserved > 0).map((p) => `${p.reserved}× ${p.sku} (${p.location})`);
  return lines.length ? `Prepare for ${code}: ${lines.join("; ")}.` : null;
}

export function procurementDraft(parts: TicketPartResult[]): string | null {
  const lines = parts
    .filter((p) => p.reserved < p.qty)
    .map((p) => `${p.qty - p.reserved}× ${p.nameEn ?? `${p.predicted.search} (not in catalogue)`}`);
  return lines.length ? `Draft purchase requisition: ${lines.join("; ")}.` : null;
}

export function nobodyAvailable(code: string, trade: string, site: string): string {
  return `No technician available for ${code} (${trade}) @ ${site}. Assign one manually.`;
}

export function partsReady(code: string): string {
  return `Parts ready at the counter for ${code}.`;
}

export function slaWarning(code: string, pct: number, due: Date): string {
  return `${code} has used ${Math.round(pct * 100)}% of its response time. Due ${hhmm(due)}.`;
}

export function slaBreached(code: string, due: Date): string {
  return `${code} breached its response time (due ${hhmm(due)}). Escalated to the duty manager.`;
}
