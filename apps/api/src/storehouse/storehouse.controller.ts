import { By, parse } from "../common/validation";
import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Query } from "@nestjs/common";
import { EventsService } from "../events/events.service";
import { PrismaService } from "../prisma.service";
import { SettingsService } from "../settings/settings.service";

const RANK = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 } as const;

@Controller()
export class StorehouseController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly events: EventsService,
  ) {}

  @Get("store/parts")
  async parts(@Query("q") q?: string) {
    const lowAt = await this.settings.num("stock.lowAt");
    const parts = await this.prisma.part.findMany({
      orderBy: { sku: "asc" },
      include: { reservations: { where: { state: "RESERVED" }, include: { ticket: { select: { code: true, status: true } } } } },
    });
    const needle = q?.trim().toLowerCase();
    return parts
      .filter((p) => !needle || [p.sku, p.nameEn, p.nameAr, p.location, ...p.keywords].some((s) => s.toLowerCase().includes(needle)))
      .map((p) => {
        const reserved = p.reservations.reduce((s, r) => s + r.qty, 0);
        const free = p.onShelf - reserved;
        return {
          sku: p.sku, nameEn: p.nameEn, nameAr: p.nameAr, category: p.category, location: p.location,
          onShelf: p.onShelf, reserved, free, low: free <= lowAt,
          holds: p.reservations.map((r) => ({ ticket: r.ticket.code, status: r.ticket.status, qty: r.qty, expiresAt: r.expiresAt?.toISOString() ?? null })),
        };
      });
  }

  @Get("store/picklist")
  async picklist() {
    const tickets = await this.prisma.ticket.findMany({
      where: { status: "OPEN", parts: { some: {} } },
      include: { site: true, technician: true, parts: { include: { part: true } } },
    });
    tickets.sort((a, b) => RANK[a.priority] - RANK[b.priority] || a.slaDueAt.getTime() - b.slaDueAt.getTime());
    return tickets.map((t) => ({
      code: t.code, priority: t.priority, category: t.category, titleEn: t.titleEn, titleAr: t.titleAr,
      slaDueAt: t.slaDueAt.toISOString(), site: { code: t.site.code, nameEn: t.site.nameEn, nameAr: t.site.nameAr },
      technician: t.technician?.name ?? null,
      lines: t.parts.map((p) => ({
        sku: p.part?.sku ?? null, nameEn: p.part?.nameEn ?? p.search, nameAr: p.part?.nameAr ?? p.search,
        location: p.part?.location ?? null, qty: p.qty, reserved: p.reserved, toBuy: p.qty - p.reserved, status: p.status,
      })),
    }));
  }

  @Get("purchase-requests")
  async purchaseRequests() {
    const rows = await this.prisma.purchaseRequest.findMany({
      orderBy: { createdAt: "desc" },
      include: { ticket: { select: { code: true, priority: true } }, lines: { include: { part: true } } },
    });
    return rows.map((r) => ({
      code: r.code, status: r.status, createdAt: r.createdAt.toISOString(), decidedBy: r.decidedBy,
      decidedAt: r.decidedAt?.toISOString() ?? null, ticket: r.ticket,
      lines: r.lines.map((l) => ({ sku: l.part?.sku ?? null, description: l.description, nameAr: l.part?.nameAr ?? null, qty: l.qty, inCatalogue: l.inCatalogue })),
    }));
  }

  @Post("purchase-requests/:code/:decision")
  async decide(@Param("code") code: string, @Param("decision") decision: string, @Body() raw: unknown) {
    const body = parse(By, raw);
    if (!["approve", "reject"].includes(decision)) throw new NotFoundException();
    if (!body.by?.trim()) throw new BadRequestException("Your name is required");
    const pr = await this.prisma.purchaseRequest.findUnique({ where: { code } });
    if (!pr) throw new NotFoundException(`Purchase request ${code} not found`);
    if (pr.status !== "DRAFT") throw new BadRequestException(`Already ${pr.status}`);
    const status = decision === "approve" ? "APPROVED" : "REJECTED";
    await this.prisma.$transaction(async (tx) => {
      await tx.purchaseRequest.update({ where: { id: pr.id }, data: { status, decidedBy: body.by, decidedAt: new Date() } });
      if (pr.ticketId)
        await tx.ticketEvent.create({ data: { ticketId: pr.ticketId, type: `purchase.${status}`, actor: body.by!, data: { code } } });
    });
    this.events.emit("stock.changed", { pr: code });
    return { code, status };
  }
}
