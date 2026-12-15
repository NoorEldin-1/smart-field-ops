import { AssetType, PrismaClient, Trade } from "@prisma/client";
import { ASSET_TEMPLATES, DEFAULT_SETTINGS, resolveLimits } from "@sfo/shared";
import assets from "./seed/assets.json";
import sites from "./seed/sites.json";
import technicians from "./seed/technicians.json";
import parts from "./seed/parts.json";

/** Wipes and reloads the demo catalogue. Used by `pnpm seed`, tests and demo reset. */
export async function seed(prisma: PrismaClient): Promise<void> {
  await prisma.$transaction([
    prisma.reading.deleteMany(),
    prisma.readingAgg5m.deleteMany(),
    prisma.alertEvent.deleteMany(),
    prisma.alert.deleteMany(),
    prisma.demoFault.deleteMany(),
    prisma.feedback.deleteMany(),
    prisma.sensor.deleteMany(),
    prisma.asset.deleteMany(),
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
  for (const a of assets) {
    const tpl = ASSET_TEMPLATES[a.type as AssetType];
    const rating = a.rating as Record<string, number>;
    await prisma.asset.create({
      data: {
        tag: a.tag, type: a.type as AssetType, nameEn: a.nameEn, nameAr: a.nameAr, area: a.area,
        criticality: a.criticality, servesServerRoom: a.servesServerRoom, rating, siteId: siteIds.get(a.site)!,
        sensors: { create: tpl.signals.map((sig) => ({ signal: sig.key, ...resolveLimits(sig, rating) })) },
      },
    });
  }
  await prisma.setting.createMany({
    data: Object.entries(DEFAULT_SETTINGS).map(([key, value]) => ({ key, value })),
  });
}
