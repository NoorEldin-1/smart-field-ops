import type { TicketStatus } from "@sfo/shared";

export const LIFECYCLE: TicketStatus[] = ["OPEN", "PARTS_READY", "IN_PROGRESS", "RESOLVED"];

/** Steps can be skipped but never reversed. */
export function canTransition(from: TicketStatus, to: TicketStatus): boolean {
  return LIFECYCLE.indexOf(to) > LIFECYCLE.indexOf(from);
}
