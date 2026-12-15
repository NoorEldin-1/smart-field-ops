import { Injectable } from "@nestjs/common";
import { StockStatus } from "@prisma/client";
import type { PredictedPart } from "@sfo/shared";
import { nextCode } from "../common/codes";
import { EventsService } from "../events/events.service";
import { PrismaService, Tx } from "../prisma.service";
import { SettingsService } from "../settings/settings.service";
import { matchPart } from "./part-matcher";

export interface TicketPartResult {
  predicted: PredictedPart;
  partId: string | null;
  sku: string | null;
  nameEn: string | null;
  qty: number;
  reserved: number;
  status: StockStatus;
  location: string | null;
  score: number;
}

export async function freeStock(tx: Tx, partId: string): Promise<number> {
  const part = await tx.part.findUniqueOrThrow({ where: { id: partId } });
  const agg = await tx.reservation.aggregate({ where: { partId, state: "RESERVED" }, _sum: { qty: true } });
  return part.onShelf - (agg._sum.qty ?? 0);
}

@Injectable()
export class StorehouseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly events: EventsService,
  ) {}

  /** Match each predicted part, reserve free stock (row-locked) and draft a purchase request for the rest. */
  async reserveForTicket(tx: Tx, ticketId: string, parts: PredictedPart[], now = new Date()): Promise<TicketPartResult[]> {
    const catalogue = await tx.part.findMany();
    const acceptAt = await this.settings.num("match.acceptAt");
    const holdHours = await this.settings.num("hold.hours");
    const expiresAt = new Date(now.getTime() + holdHours * 3_600_000);
    const results: TicketPartResult[] = [];
    const toBuy: { partId: string | null; description: string; qty: number; inCatalogue: boolean }[] = [];

    for (const predicted of parts) {
      const { part, score } = matchPart(predicted, catalogue, acceptAt);
      if (!part) {
        results.push({ predicted, partId: null, sku: null, nameEn: null, qty: predicted.quantity, reserved: 0, status: "OUT_OF_STOCK", location: null, score });
        toBuy.push({ partId: null, description: predicted.search, qty: predicted.quantity, inCatalogue: false });
        continue;
      }
      await tx.$queryRaw`SELECT "id" FROM "Part" WHERE "id" = ${part.id} FOR UPDATE`;
      const free = Math.max(0, await freeStock(tx, part.id));
      const reserved = Math.min(free, predicted.quantity);
      if (reserved > 0) {
        await tx.reservation.create({ data: { ticketId, partId: part.id, qty: reserved, expiresAt } });
      }
      const status: StockStatus = reserved === predicted.quantity ? "IN_STOCK" : reserved > 0 ? "PARTIAL" : "OUT_OF_STOCK";
      if (reserved < predicted.quantity) {
        toBuy.push({ partId: part.id, description: part.nameEn, qty: predicted.quantity - reserved, inCatalogue: true });
      }
      results.push({ predicted, partId: part.id, sku: part.sku, nameEn: part.nameEn, qty: predicted.quantity, reserved, status, location: part.location, score });
    }

    await tx.ticketPart.createMany({
      data: results.map((r) => ({
        ticketId, partId: r.partId, search: r.predicted.search, reason: r.predicted.reason,
        qty: r.qty, reserved: r.reserved, status: r.status, score: r.score,
      })),
    });

    if (toBuy.length > 0) {
      const existing = await tx.purchaseRequest.findUnique({ where: { ticketId } });
      if (existing) {
        await tx.purchaseRequestLine.createMany({ data: toBuy.map((l) => ({ ...l, requestId: existing.id })) });
      } else {
        await tx.purchaseRequest.create({
          data: { code: await nextCode(tx, "PR", now), ticketId, lines: { create: toBuy } },
        });
      }
    }
    return results;
  }

  /** Parts marked ready: holds stop expiring. */
  async markReady(tx: Tx, ticketId: string): Promise<void> {
    await tx.reservation.updateMany({ where: { ticketId, state: "RESERVED" }, data: { expiresAt: null } });
  }

  /** Ticket resolved: holds become real deductions. */
  async consume(tx: Tx, ticketId: string): Promise<void> {
    const holds = await tx.reservation.findMany({ where: { ticketId, state: "RESERVED" } });
    for (const h of holds) {
      await tx.part.update({ where: { id: h.partId }, data: { onShelf: { decrement: h.qty } } });
    }
    await tx.reservation.updateMany({ where: { ticketId, state: "RESERVED" }, data: { state: "CONSUMED" } });
  }

  /** Releases every hold of a ticket (used when parts are corrected). */
  async releaseAll(tx: Tx, ticketId: string): Promise<void> {
    await tx.reservation.updateMany({ where: { ticketId, state: "RESERVED" }, data: { state: "RELEASED" } });
    await tx.ticketPart.deleteMany({ where: { ticketId } });
  }

  /** Expired holds on tickets still OPEN return to free stock. */
  async releaseExpired(now = new Date()): Promise<number> {
    const expired = await this.prisma.reservation.findMany({
      where: { state: "RESERVED", expiresAt: { lt: now }, ticket: { status: "OPEN" } },
    });
    if (expired.length === 0) return 0;
    await this.prisma.$transaction(async (tx) => {
      await tx.reservation.updateMany({ where: { id: { in: expired.map((e) => e.id) } }, data: { state: "RELEASED" } });
      for (const e of expired) {
        await tx.ticketEvent.create({ data: { ticketId: e.ticketId, type: "hold.expired", actor: "System", data: { partId: e.partId, qty: e.qty } } });
      }
    });
    this.events.emit("stock.changed", { released: expired.length });
    return expired.length;
  }
}
