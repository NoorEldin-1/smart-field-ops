import { PrismaClient, Trade } from "@prisma/client";
import { DEFAULT_SETTINGS } from "@sfo/shared";
import sites from "./seed/sites.json";
import technicians from "./seed/technicians.json";
import parts from "./seed/parts.json";

/** Wipes and reloads the demo catalogue. Used by `pnpm seed`, tests and demo reset. */
export async function seed(prisma: PrismaClient): Promise<void> {
  await prisma.$transaction([
    prisma.ticketEvent.deleteMany(),
    prisma.dispatchMessage.deleteMany(),
    prisma.purchaseRequestLine.deleteMany(),
    prisma.purchaseRequest.deleteMany(),
    prisma.reservation.deleteMany(),
    prisma.ticketPart.deleteMany(),
    prisma.ticket.deleteMany(),
    prisma.technician.deleteMany(),
    prisma.part.deleteMany(),
    prisma.site.deleteMany(),
    prisma.setting.deleteMany(),
    prisma.counter.deleteMany(),
  ]);
  await prisma.site.createMany({ data: sites });
  const siteIds = new Map((await prisma.site.findMany()).map((s) => [s.code, s.id]));
  await prisma.technician.createMany({
    data: technicians.map(({ site, trade, ...t }) => ({ ...t, trade: trade as Trade, siteId: siteIds.get(site)! })),
  });
  await prisma.part.createMany({ data: parts.map((p) => ({ ...p, category: p.category as Trade })) });
  await prisma.setting.createMany({
    data: Object.entries(DEFAULT_SETTINGS).map(([key, value]) => ({ key, value })),
  });
}
