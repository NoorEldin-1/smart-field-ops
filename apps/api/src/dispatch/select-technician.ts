import type { Trade } from "@sfo/shared";

export interface TechCandidate {
  id: string;
  trade: Trade | string;
  siteId: string;
  available: boolean;
}

function pick<T extends TechCandidate>(trade: string, siteId: string, techs: T[], open: Map<string, number>): T | null {
  const pool = techs.filter((t) => t.available && t.trade === trade);
  pool.sort((a, b) => {
    const site = Number(b.siteId === siteId) - Number(a.siteId === siteId);
    return site !== 0 ? site : (open.get(a.id) ?? 0) - (open.get(b.id) ?? 0);
  });
  return pool[0] ?? null;
}

/** Same trade, same site first, fewest active tickets; then a general technician; else null. */
export function selectTechnician<T extends TechCandidate>(
  trade: Trade,
  siteId: string,
  techs: T[],
  openCounts: Map<string, number>,
): T | null {
  return pick(trade, siteId, techs, openCounts) ?? (trade !== "GENERAL" ? pick("GENERAL", siteId, techs, openCounts) : null);
}
