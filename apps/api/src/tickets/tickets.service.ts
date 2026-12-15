import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, TicketSource } from "@prisma/client";
import { PredictedPart, Priority, TicketStatus, Trade, TriageResult, FORM_TEMPLATES } from "@sfo/shared";
import { randomBytes } from "crypto";
import { nextCode } from "../common/codes";
import { LogChannel, OutboundMessage } from "../dispatch/channels";
import * as msg from "../dispatch/messages";
import { selectTechnician } from "../dispatch/select-technician";
import { EventsService } from "../events/events.service";
import { PrismaService, Tx } from "../prisma.service";
import { SettingsService } from "../settings/settings.service";
import { StorehouseService } from "../storehouse/storehouse.service";
import { canTransition } from "./lifecycle";
import { slaCompliance, slaDueAt } from "./sla";
import { ticketDetailInclude, ticketInclude, toDto } from "./ticket.mapper";

export interface CreateTicketInput {
  triage: TriageResult;
  siteId: string;
  reporterName: string;
  reporterPhone?: string | null;
  source: TicketSource;
  photoUrl?: string | null;
  audioUrl?: string | null;
  attachments?: { url: string; kind: string; name: string; size: number }[];
  originalText: string;
  triageMs: number;
  area?: string | null;
  danger?: boolean;
  steps?: { name: string; ms: number }[];
}

export interface TicketFilter {
  priority?: string[];
  category?: string[];
  source?: string[];
  active?: boolean;
  review?: boolean;
  site?: string;
}

const ACTIVE: TicketStatus[] = ["OPEN", "PARTS_READY", "IN_PROGRESS"];
const PRIORITY_RANK: Record<Priority, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };

@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly store: StorehouseService,
    private readonly events: EventsService,
    private readonly channel: LogChannel,
  ) {}

  private async send(tx: Tx, ticketId: string | null, m: OutboundMessage) {
    await tx.dispatchMessage.create({ data: { ticketId, ...m } });
    await this.channel.send(m);
  }

  private async openCounts(tx: Tx): Promise<Map<string, number>> {
    const rows = await tx.ticket.groupBy({
      by: ["technicianId"],
      where: { status: { in: ACTIVE }, technicianId: { not: null } },
      _count: true,
    });
    return new Map(rows.map((r) => [r.technicianId!, r._count]));
  }

  /** One creation path for person, public and (Stage 2) sensor reports. */
  async createFromTriage(input: CreateTicketInput) {
    const settings = await this.settings.all();
    const now = new Date();
    const t = input.triage;
    const reviewBelow = Number(settings["triage.reviewBelow"]);

    const id = await this.prisma.$transaction(
      async (tx) => {
        const site = await tx.site.findUniqueOrThrow({ where: { id: input.siteId } });
        const code = await nextCode(tx, "TKT", now);
        const due = slaDueAt(t.priority, now, settings);
        const ticket = await tx.ticket.create({
          data: {
            code,
            source: input.source,
            priority: t.priority,
            category: t.category,
            createdAt: now,
            slaDueAt: due,
            confidence: t.confidence,
            needsReview: t.confidence < reviewBelow,
            triageMs: Math.round(input.triageMs),
            triageSource: t.source,
            triageReason: t.reason ?? null,
            triageSteps: input.steps ?? Prisma.JsonNull,
            photoUrl: input.photoUrl ?? null,
            audioUrl: input.audioUrl ?? null,
            attachments: input.attachments?.length ? input.attachments : Prisma.JsonNull,
            originalText: input.originalText,
            originalLang: t.language,
            titleEn: t.titleEn,
            titleAr: t.titleAr,
            descriptionEn: t.descriptionEn,
            descriptionAr: t.descriptionAr,
            form: t.form as Prisma.InputJsonValue,
            area: input.area ?? null,
            danger: input.danger ?? false,
            reporterName: input.reporterName,
            reporterPhone: input.reporterPhone ?? null,
            trackingToken: randomBytes(12).toString("base64url"),
            siteId: site.id,
          },
        });
        const parts = await this.store.reserveForTicket(tx, ticket.id, t.parts, now);

        const techs = await tx.technician.findMany();
        const tech = selectTechnician(t.category, site.id, techs, await this.openCounts(tx));
        if (tech) await tx.ticket.update({ where: { id: ticket.id }, data: { technicianId: tech.id } });

        await tx.ticketEvent.createMany({
          data: [
            { ticketId: ticket.id, type: "created", actor: input.reporterName, data: { source: input.source } },
            {
              ticketId: ticket.id, type: "triaged", actor: t.source === "ai" ? "AI model" : "Rules",
              data: { priority: t.priority, category: t.category, confidence: t.confidence, ms: input.triageMs },
            },
            ...(t.confidence < reviewBelow
              ? [{ ticketId: ticket.id, type: "needs_review", actor: "System", data: { confidence: t.confidence } }]
              : []),
            {
              ticketId: ticket.id, type: tech ? "assigned" : "unassigned", actor: "System",
              data: tech ? { technician: tech.name } : {},
            },
          ],
        });

        if (tech) {
          await this.send(tx, ticket.id, {
            channel: "WHATSAPP", role: "Technician", recipient: tech.name,
            body: msg.technicianJob(code, t.priority, t.titleEn, site.nameEn, due),
          });
        } else {
          await this.send(tx, ticket.id, {
            channel: "DASHBOARD", role: "Duty supervisor", recipient: "Duty supervisor",
            body: msg.nobodyAvailable(code, t.category, site.nameEn),
          });
        }
        const pick = msg.storekeeperPick(code, parts);
        if (pick) await this.send(tx, ticket.id, { channel: "DASHBOARD", role: "Storekeeper", recipient: "Main storehouse", body: pick });
        const buy = msg.procurementDraft(parts);
        if (buy) await this.send(tx, ticket.id, { channel: "EMAIL", role: "Procurement", recipient: "Procurement team", body: buy });
        return ticket.id;
      },
      { timeout: 20_000 },
    );

    const dto = await this.byId(id, true);
    this.events.emit("ticket.created", { code: dto.code, priority: dto.priority });
    this.events.emit("stock.changed", { code: dto.code });
    return dto;
  }

  async byId(id: string, withToken = false) {
    const t = await this.prisma.ticket.findUniqueOrThrow({ where: { id }, include: ticketDetailInclude });
    return toDto(t, { withToken });
  }

  async get(code: string) {
    const t = await this.prisma.ticket.findUnique({ where: { code }, include: ticketDetailInclude });
    if (!t) throw new NotFoundException(`Ticket ${code} not found`);
    return toDto(t, { withToken: true });
  }

  async list(f: TicketFilter) {
    const where: Prisma.TicketWhereInput = {};
    if (f.priority?.length) where.priority = { in: f.priority as Priority[] };
    if (f.category?.length) where.category = { in: f.category as Trade[] };
    if (f.source?.length) where.source = { in: f.source as TicketSource[] };
    if (f.active) where.status = { in: ACTIVE };
    if (f.review) where.needsReview = true;
    if (f.site) where.site = { code: f.site };
    const rows = await this.prisma.ticket.findMany({ where, include: ticketInclude, take: 200, orderBy: { createdAt: "desc" } });
    const done = (s: TicketStatus) => (s === "RESOLVED" ? 1 : 0);
    rows.sort(
      (a, b) =>
        done(a.status) - done(b.status) ||
        PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
        a.slaDueAt.getTime() - b.slaDueAt.getTime(),
    );
    return rows.map((r) => toDto(r));
  }

  async transition(code: string, to: TicketStatus, by: string) {
    const t = await this.prisma.ticket.findUnique({ where: { code }, include: { technician: true } });
    if (!t) throw new NotFoundException(`Ticket ${code} not found`);
    if (!canTransition(t.status, to)) throw new BadRequestException(`Cannot move ${t.status} → ${to}`);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const data: Prisma.TicketUpdateInput = { status: to };
      if (to === "PARTS_READY") {
        data.partsReadyAt = now;
        await this.store.markReady(tx, t.id);
        if (t.technician) {
          await this.send(tx, t.id, { channel: "WHATSAPP", role: "Technician", recipient: t.technician.name, body: msg.partsReady(code) });
        }
      }
      if (to === "IN_PROGRESS" || to === "RESOLVED") {
        if (!t.respondedAt) data.respondedAt = now;
      }
      if (to === "RESOLVED") {
        data.resolvedAt = now;
        await this.store.consume(tx, t.id);
      }
      await tx.ticket.update({ where: { id: t.id }, data });
      await tx.ticketEvent.create({ data: { ticketId: t.id, type: `status.${to}`, actor: by || "Supervisor", data: { from: t.status, to } } });
    });
    this.events.emit("ticket.updated", { code, status: to });
    this.events.emit("stock.changed", { code });
    return this.get(code);
  }

  /** Supervisor overrides the AI. Before/after is stored as a TicketEvent for future training. */
  async correct(
    code: string,
    body: { by: string; category?: Trade; priority?: Priority; fields?: Record<string, string | boolean | string[]>; parts?: PredictedPart[]; approve?: boolean },
  ) {
    const t = await this.prisma.ticket.findUnique({ where: { code } });
    if (!t) throw new NotFoundException(`Ticket ${code} not found`);
    if (!body.by?.trim()) throw new BadRequestException("Your name is required");
    const settings = await this.settings.all();
    await this.prisma.$transaction(async (tx) => {
      const data: Prisma.TicketUpdateInput = {};
      const before: Record<string, unknown> = {};
      const after: Record<string, unknown> = {};
      if (body.priority && body.priority !== t.priority) {
        before.priority = t.priority;
        after.priority = body.priority;
        data.priority = body.priority;
        data.slaDueAt = slaDueAt(body.priority, t.createdAt, settings);
      }
      const form = t.form as { template: string; fields: Record<string, unknown> };
      if (body.category && body.category !== t.category) {
        before.category = t.category;
        after.category = body.category;
        data.category = body.category;
        data.form = { template: FORM_TEMPLATES[body.category], fields: body.fields ?? {} };
        if (t.status === "OPEN") {
          const techs = await tx.technician.findMany();
          const tech = selectTechnician(body.category, t.siteId, techs, await this.openCounts(tx));
          data.technician = tech ? { connect: { id: tech.id } } : { disconnect: true };
          after.technician = tech?.name ?? null;
        }
      } else if (body.fields) {
        before.fields = form.fields;
        after.fields = body.fields;
        data.form = { template: form.template, fields: body.fields } as Prisma.InputJsonValue;
      }
      if (body.parts) {
        if (t.status !== "OPEN") throw new BadRequestException("Parts can only change while the ticket is open");
        await this.store.releaseAll(tx, t.id);
        await this.store.reserveForTicket(tx, t.id, body.parts);
        after.parts = body.parts.map((p) => `${p.quantity}× ${p.search}`);
      }
      if (body.approve || Object.keys(after).length) {
        data.needsReview = false;
        data.reviewedBy = body.by;
      }
      await tx.ticket.update({ where: { id: t.id }, data });
      await tx.ticketEvent.create({
        data: {
          ticketId: t.id,
          type: Object.keys(after).length ? "corrected" : "approved",
          actor: body.by,
          data: { before, after } as Prisma.InputJsonValue,
        },
      });
    });
    this.events.emit("ticket.updated", { code });
    return this.get(code);
  }

  async stats() {
    const now = new Date();
    const since = new Date(now.getTime() - 30 * 86_400_000);
    const tickets = await this.prisma.ticket.findMany({
      where: { createdAt: { gte: since } },
      select: { status: true, priority: true, createdAt: true, slaDueAt: true, respondedAt: true, triageMs: true, needsReview: true },
    });
    const active = tickets.filter((t) => t.status !== "RESOLVED");
    const avg = tickets.length ? tickets.reduce((s, t) => s + t.triageMs, 0) / tickets.length : 0;
    const prDrafts = await this.prisma.purchaseRequest.count({ where: { status: "DRAFT" } });
    return {
      criticalOpen: active.filter((t) => t.priority === "CRITICAL").length,
      avgTriageMs: Math.round(avg),
      slaCompliance: slaCompliance(tickets, now),
      slaBreached: tickets.filter((t) => (t.respondedAt ? t.respondedAt > t.slaDueAt : now > t.slaDueAt && t.status !== "RESOLVED")).length,
      awaitingPick: active.filter((t) => t.status === "OPEN").length,
      purchaseRequests: prDrafts,
      needsReview: active.filter((t) => t.needsReview).length,
      total: tickets.length,
      active: active.length,
    };
  }
}
