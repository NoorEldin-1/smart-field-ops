import type { Prisma } from "@prisma/client";
import type { StockStatus, TicketDto } from "@sfo/shared";

export const ticketInclude = {
  site: true,
  technician: true,
  parts: { include: { part: true } },
  reservations: true,
} satisfies Prisma.TicketInclude;

export const ticketDetailInclude = {
  ...ticketInclude,
  messages: { orderBy: { createdAt: "asc" } },
  events: { orderBy: { createdAt: "asc" } },
} satisfies Prisma.TicketInclude;

type Row = Prisma.TicketGetPayload<{ include: typeof ticketInclude }> &
  Partial<Prisma.TicketGetPayload<{ include: typeof ticketDetailInclude }>>;

export function overallStock(statuses: StockStatus[]): StockStatus | null {
  if (statuses.length === 0) return null;
  if (statuses.every((s) => s === "IN_STOCK")) return "IN_STOCK";
  if (statuses.every((s) => s === "OUT_OF_STOCK")) return "OUT_OF_STOCK";
  return "PARTIAL";
}

export function toDto(t: Row, opts: { withToken?: boolean } = {}): TicketDto {
  const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
  return {
    code: t.code,
    source: t.source,
    priority: t.priority,
    category: t.category,
    status: t.status,
    createdAt: t.createdAt.toISOString(),
    slaDueAt: t.slaDueAt.toISOString(),
    respondedAt: iso(t.respondedAt),
    partsReadyAt: iso(t.partsReadyAt),
    resolvedAt: iso(t.resolvedAt),
    confidence: t.confidence,
    needsReview: t.needsReview,
    triageMs: t.triageMs,
    triageSource: t.triageSource as "ai" | "rules",
    triageReason: t.triageReason,
    photoUrl: t.photoUrl,
    audioUrl: t.audioUrl,
    attachments: (t.attachments as TicketDto["attachments"] | null) ?? [],
    originalText: t.originalText,
    originalLang: t.originalLang,
    titleEn: t.titleEn,
    titleAr: t.titleAr,
    descriptionEn: t.descriptionEn,
    descriptionAr: t.descriptionAr,
    form: t.form as TicketDto["form"],
    site: { code: t.site.code, nameEn: t.site.nameEn, nameAr: t.site.nameAr },
    area: t.area,
    danger: t.danger,
    technician: t.technician
      ? { id: t.technician.id, name: t.technician.name, trade: t.technician.trade, phone: t.technician.phone }
      : null,
    reporterName: t.reporterName,
    stockStatus: overallStock(t.parts.map((p) => p.status)),
    parts: t.parts.map((p) => {
      const hold = t.reservations.find((r) => r.partId === p.partId && r.state === "RESERVED");
      return {
        search: p.search,
        sku: p.part?.sku ?? null,
        nameEn: p.part?.nameEn ?? null,
        nameAr: p.part?.nameAr ?? null,
        qty: p.qty,
        reserved: p.reserved,
        status: p.status,
        location: p.part?.location ?? null,
        holdExpiresAt: iso(hold?.expiresAt),
        reason: p.reason,
      };
    }),
    messages: t.messages?.map((m) => ({
      id: m.id, channel: m.channel, recipient: m.recipient, role: m.role, body: m.body, createdAt: m.createdAt.toISOString(),
    })),
    events: t.events?.map((e) => ({ id: e.id, type: e.type, actor: e.actor, data: e.data, createdAt: e.createdAt.toISOString() })),
    trackingToken: opts.withToken ? t.trackingToken : undefined,
    steps: (t.triageSteps as TicketDto["steps"]) ?? undefined,
  };
}
