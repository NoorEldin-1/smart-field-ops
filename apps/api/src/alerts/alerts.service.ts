import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { AlertKind, AlertState, Prisma } from "@prisma/client";
import { Autonomy, Diagnosis, Priority, TriageResult } from "@sfo/shared";
import { Subscription } from "rxjs";
import { nextCode } from "../common/codes";
import { worst } from "../detector/detect";
import { DetectorRun, DetectorService } from "../detector/detector.service";
import { PATTERNS } from "../detector/signatures";
import { Finding } from "../detector/types";
import { selectTechnician } from "../dispatch/select-technician";
import { EventsService } from "../events/events.service";
import { PrismaService } from "../prisma.service";
import { SettingsService } from "../settings/settings.service";
import { freeStock } from "../storehouse/storehouse.service";
import { TicketsService } from "../tickets/tickets.service";
import { AiClient } from "../triage/ai-client";
import { actionFor, shouldAutopilot } from "./autonomy";
import { localDiagnosis } from "./diagnosis-fallback";
import { maxPriority, rank, severityOf } from "./severity";
import { buildWorkOrder } from "./work-order";

export const ACTIVE: AlertState[] = ["OPEN", "ACKNOWLEDGED", "TICKETED"];
export const CLEAR_AFTER_MS = 10 * 60_000;
export const SILENCE_MS = 6 * 3_600_000;
const KINDS: AlertKind[] = ["MACHINE", "WASTE", "SENSOR"];

type AlertRow = Prisma.AlertGetPayload<{ include: { asset: { include: { site: true } } } }>;

@Injectable()
export class AlertsService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger("Alerts");
  private sub?: Subscription;
  /** Alerts being diagnosed right now (so a run does not start a second diagnosis). */
  private readonly pending = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly tickets: TicketsService,
    private readonly events: EventsService,
    private readonly ai: AiClient,
    private readonly detector: DetectorService,
  ) {}

  onModuleInit() {
    this.detector.setSink((runs) => this.upsertFromFindings(runs));
    this.sub = this.events.stream.subscribe((e) => {
      const p = e.payload as { code?: string; status?: string };
      if (e.type === "ticket.updated" && p?.status === "RESOLVED" && p.code) void this.onTicketResolved(p.code).catch((err) => this.log.error(err));
    });
  }

  onModuleDestroy() {
    this.sub?.unsubscribe();
  }

  private event(alertId: string, type: string, actor: string, data?: Prisma.InputJsonValue) {
    return this.prisma.alertEvent.create({ data: { alertId, type, actor, data } });
  }

  // ---------- detector → alerts ----------

  async upsertFromFindings(runs: DetectorRun[]) {
    for (const run of runs) {
      for (const kind of KINDS) {
        const findings = run.findings.filter((f) => f.kind === kind);
        await this.upsertOne(run, kind, findings);
      }
    }
  }

  private async upsertOne(run: DetectorRun, kind: AlertKind, findings: Finding[]) {
    const now = run.at;
    const active = await this.prisma.alert.findFirst({ where: { assetId: run.assetId, kind, state: { in: ACTIVE } }, include: { asset: true } });
    const f = worst(findings);

    if (!f) {
      if (!active || active.state === "TICKETED") return;
      // Missing data never clears an alert.
      if (active.signal && !run.fresh.includes(active.signal)) return;
      if (now.getTime() - active.lastSeenAt.getTime() < CLEAR_AFTER_MS) return;
      await this.prisma.alert.update({ where: { id: active.id }, data: { state: "CLEARED", closedAt: now } });
      await this.event(active.id, "cleared", "Detector", { minutes: Math.round((now.getTime() - active.lastSeenAt.getTime()) / 60_000) });
      this.events.emit("alert.updated", { code: active.code, state: "CLEARED" });
      return;
    }

    const asset = active?.asset ?? (await this.prisma.asset.findUniqueOrThrow({ where: { id: run.assetId } }));
    const severity = severityOf(f, asset);

    if (active) {
      // One active alert per machine and kind; it only gets worse.
      const worse = rank(severity) > rank(active.severity);
      await this.prisma.alert.update({
        where: { id: active.id },
        data: {
          timesSeen: { increment: 1 },
          lastSeenAt: now,
          evidenceScore: Math.max(active.evidenceScore, f.score),
          ...(worse ? { severity: maxPriority(active.severity, severity), titleEn: f.titleEn, titleAr: f.titleAr, pattern: f.pattern ?? active.pattern, signal: f.signal ?? active.signal, layer: f.layer, findingKey: f.key, facts: f.facts } : {}),
        },
      });
      if (worse) {
        await this.event(active.id, "escalated", "Detector", { from: active.severity, to: severity });
        this.events.emit("alert.updated", { code: active.code, severity });
      }
      return;
    }

    // Dismissed with a reason: the same finding stays quiet for 6 hours.
    const silenced = await this.prisma.alert.findFirst({
      where: { assetId: run.assetId, kind, findingKey: f.key, state: "DISMISSED", silencedUntil: { gt: now } },
    });
    if (silenced) return;

    await this.open(run, kind, f, severity, findings);
  }

  private async open(run: DetectorRun, kind: AlertKind, f: Finding, severity: Priority, all: Finding[]) {
    const now = run.at;
    const evidence = await this.freezeEvidence(run.assetId, now);
    const alert = await this.prisma.$transaction(async (tx) => {
      const code = await nextCode(tx, "ALR", now);
      return tx.alert.create({
        data: {
          code, kind, severity, findingKey: f.key, pattern: f.pattern ?? null, signal: f.signal ?? null, layer: f.layer,
          evidenceScore: f.score, titleEn: f.titleEn, titleAr: f.titleAr,
          facts: { ...f.facts, ...(f.forecastHours != null ? { forecastHours: Number(f.forecastHours.toFixed(1)) } : {}) },
          evidence, openedAt: now, lastSeenAt: now, assetId: run.assetId,
        },
      });
    });
    await this.event(alert.id, "opened", "Detector", { severity, layer: f.layer, findings: all.map((x) => x.titleEn) });
    this.events.emit("alert.opened", { code: alert.code, severity, kind, tag: run.tag, titleEn: f.titleEn, titleAr: f.titleAr });
    // Diagnosis can take a few seconds; the detector carries on meanwhile.
    void this.diagnoseAndAct(alert.id, all).catch((err) => this.log.error(err));
  }

  /** 3 hours of every signal of the machine, frozen when the alert opens. */
  private async freezeEvidence(assetId: string, now: Date): Promise<Prisma.InputJsonValue> {
    const sensors = await this.prisma.sensor.findMany({ where: { assetId } });
    const from = new Date(now.getTime() - 3 * 3_600_000);
    const out: Record<string, [string, number][]> = {};
    for (const s of sensors) {
      const aggs = await this.prisma.readingAgg5m.findMany({ where: { sensorId: s.id, bucket: { gte: from } }, orderBy: { bucket: "asc" } });
      const lastAgg = aggs.length ? aggs[aggs.length - 1].bucket.getTime() + 300_000 : from.getTime();
      const raw = await this.prisma.$queryRaw<{ t: Date; v: number }[]>`
        SELECT date_bin('30 seconds', at, TIMESTAMP '2000-01-01') AS t, avg(value) AS v FROM "Reading"
        WHERE "sensorId" = ${s.id} AND at >= ${new Date(lastAgg)} AND at <= ${now} AND quality = 'GOOD' GROUP BY 1 ORDER BY 1`;
      out[s.signal] = [...aggs.map((a) => [a.bucket.toISOString(), a.avg] as [string, number]), ...raw.map((r) => [r.t.toISOString(), Number(r.v)] as [string, number])];
    }
    return out;
  }

  private async diagnoseAndAct(alertId: string, findings: Finding[]) {
    if (this.pending.has(alertId)) return;
    this.pending.add(alertId);
    try {
      const a = await this.prisma.alert.findUniqueOrThrow({ where: { id: alertId }, include: { asset: { include: { site: true } } } });
      const t0 = Date.now();
      const patterns = [...new Set(findings.map((x) => x.pattern).filter((p): p is string => !!p && !!PATTERNS[p]))];
      let diagnosis: Diagnosis | null = null;
      if (a.kind !== "SENSOR") {
        diagnosis = await this.ai.diagnose({
          asset: { tag: a.asset.tag, type: a.asset.type, nameEn: a.asset.nameEn, nameAr: a.asset.nameAr, site: a.asset.site.nameEn, servesServerRoom: a.asset.servesServerRoom },
          findings: findings.map((x) => ({ titleEn: x.titleEn, layer: x.layer, level: x.level, pattern: x.pattern ?? null, signal: x.signal ?? null })),
          patterns,
          facts: a.facts as Record<string, string | number>,
          lang: "both",
        });
      }
      diagnosis ??= localDiagnosis(a.asset, a.titleEn, a.titleAr, a.pattern);
      await this.prisma.alert.update({ where: { id: a.id }, data: { diagnosis: diagnosis as unknown as Prisma.InputJsonValue } });
      await this.event(a.id, "diagnosed", diagnosis.source === "ai" ? "AI model" : "Rules", { ms: Date.now() - t0 });

      if (a.kind === "SENSOR") return this.events.emit("alert.updated", { code: a.code });

      const s = await this.settings.all();
      const level = String(s["autonomy.level"]) as Autonomy;
      const triage = buildWorkOrder({ asset: a.asset, alert: { ...a, severity: a.severity }, diagnosis });
      if (level !== "ADVISORY" || a.kind === "WASTE") {
        await this.prisma.alert.update({ where: { id: a.id }, data: { workOrder: (await this.preview(triage, a.asset.siteId)) as unknown as Prisma.InputJsonValue } });
        await this.event(a.id, "work_order_prepared", "System", { parts: triage.parts.length });
      }
      if (shouldAutopilot(level, { kind: a.kind, severity: a.severity, evidenceScore: a.evidenceScore, hasDiagnosis: true }, Number(s["autopilot.evidenceMin"]))) {
        await this.dispatch(a.code, "Autopilot", "autopilot");
        return;
      }
      this.events.emit("alert.updated", { code: a.code });
    } finally {
      this.pending.delete(alertId);
    }
  }

  /** What the work order will do, shown before anyone approves it (nothing is reserved yet). */
  private async preview(triage: TriageResult, siteId: string) {
    const parts = await Promise.all(
      triage.parts.map(async (p) => {
        const part = await this.prisma.part.findFirst({ where: { OR: [{ nameEn: { equals: p.search, mode: "insensitive" } }, { sku: p.search }] } });
        const free = part ? await freeStock(this.prisma, part.id) : 0;
        return { search: p.search, sku: part?.sku ?? null, nameEn: part?.nameEn ?? p.search, nameAr: part?.nameAr ?? p.search, location: part?.location ?? null, qty: p.quantity, free };
      }),
    );
    const techs = await this.prisma.technician.findMany();
    const tech = selectTechnician(triage.category, siteId, techs, new Map());
    return { triage, parts, technician: tech ? { name: tech.name, nameAr: tech.nameAr } : null };
  }

  // ---------- people (and autopilot) ----------

  async dispatch(code: string, by: string, how: "approve" | "create" | "autopilot") {
    const a = await this.prisma.alert.findUnique({ where: { code }, include: { asset: { include: { site: true } } } });
    if (!a) throw new NotFoundException(`Alert ${code} not found`);
    if (a.kind === "SENSOR") throw new BadRequestException("Sensor alerts never become work orders: a technician would find nothing to fix");
    if (a.ticketId) throw new BadRequestException("This alert already has a work order");
    if (!["OPEN", "ACKNOWLEDGED"].includes(a.state)) throw new BadRequestException(`Alert is ${a.state}`);
    const diagnosis = (a.diagnosis as Diagnosis | null) ?? localDiagnosis(a.asset, a.titleEn, a.titleAr, a.pattern);
    const triage = buildWorkOrder({ asset: a.asset, alert: a, diagnosis });
    const opened = await this.prisma.alertEvent.findMany({ where: { alertId: a.id }, orderBy: { createdAt: "asc" } });
    const diagMs = (opened.find((e) => e.type === "diagnosed")?.data as { ms?: number } | null)?.ms ?? 0;
    const ticket = await this.tickets.createFromTriage({
      triage,
      siteId: a.asset.siteId,
      reporterName: `Sensor monitoring · ${a.asset.tag}`,
      source: "SENSOR",
      originalText: `${a.titleEn} (${a.code})`,
      triageMs: Date.now() - a.openedAt.getTime(),
      area: a.asset.area,
      steps: [{ name: "detection", ms: 0 }, { name: "diagnosis", ms: diagMs }],
    });
    await this.prisma.alert.update({ where: { id: a.id }, data: { state: "TICKETED", ticketId: (await this.prisma.ticket.findUniqueOrThrow({ where: { code: ticket.code } })).id } });
    await this.event(a.id, how === "autopilot" ? "dispatched_autopilot" : how === "create" ? "work_order_created" : "approved", by, { ticket: ticket.code });
    this.events.emit("alert.updated", { code: a.code, state: "TICKETED", ticket: ticket.code });
    return this.detail(code);
  }

  async ack(code: string, by: string) {
    const a = await this.prisma.alert.findUnique({ where: { code } });
    if (!a) throw new NotFoundException();
    if (a.state !== "OPEN") throw new BadRequestException(`Alert is ${a.state}`);
    await this.prisma.alert.update({ where: { id: a.id }, data: { state: "ACKNOWLEDGED" } });
    await this.event(a.id, "acknowledged", by || "Supervisor");
    this.events.emit("alert.updated", { code, state: "ACKNOWLEDGED" });
    return this.detail(code);
  }

  async dismiss(code: string, by: string, reason: string) {
    if (!by?.trim() || !reason?.trim()) throw new BadRequestException("Dismissing needs a name and a reason");
    const a = await this.prisma.alert.findUnique({ where: { code } });
    if (!a) throw new NotFoundException();
    if (!["OPEN", "ACKNOWLEDGED"].includes(a.state)) throw new BadRequestException(`Alert is ${a.state}`);
    const now = new Date();
    await this.prisma.alert.update({ where: { id: a.id }, data: { state: "DISMISSED", closedAt: now, silencedUntil: new Date(now.getTime() + SILENCE_MS) } });
    await this.event(a.id, "dismissed", by.trim(), { reason: reason.trim().slice(0, 500) });
    this.events.emit("alert.updated", { code, state: "DISMISSED" });
    return this.detail(code);
  }

  async onTicketResolved(ticketCode: string) {
    const a = await this.prisma.alert.findFirst({ where: { ticket: { code: ticketCode }, state: "TICKETED" } });
    if (!a) return;
    await this.prisma.alert.update({ where: { id: a.id }, data: { state: "RESOLVED", closedAt: new Date() } });
    await this.event(a.id, "resolved", "Technician", { ticket: ticketCode });
    this.events.emit("alert.updated", { code: a.code, state: "RESOLVED" });
  }

  // ---------- reads ----------

  async list(f: { state?: string; kind?: string }) {
    const states = f.state === "active" || !f.state ? ACTIVE : (f.state.split(",") as AlertState[]);
    const rows = await this.prisma.alert.findMany({
      where: { state: { in: states }, ...(f.kind ? { kind: f.kind as AlertKind } : {}) },
      include: { asset: { include: { site: true } }, ticket: { select: { code: true, status: true } } },
      orderBy: [{ openedAt: "desc" }],
      take: 200,
    });
    const level = String((await this.settings.all())["autonomy.level"]) as Autonomy;
    return rows
      .map((a) => this.card(a, level))
      .sort((x, y) => rank(y.severity) - rank(x.severity) || (x.openedAt < y.openedAt ? 1 : -1));
  }

  private card(a: AlertRow & { ticket?: { code: string; status: string } | null }, level: Autonomy) {
    return {
      code: a.code, kind: a.kind, state: a.state, severity: a.severity, titleEn: a.titleEn, titleAr: a.titleAr,
      pattern: a.pattern, signal: a.signal, layer: a.layer, evidenceScore: a.evidenceScore, timesSeen: a.timesSeen,
      openedAt: a.openedAt.toISOString(), lastSeenAt: a.lastSeenAt.toISOString(), closedAt: a.closedAt?.toISOString() ?? null,
      facts: a.facts, ticket: a.ticket ?? null, action: a.ticketId || !ACTIVE.includes(a.state) ? "none" : actionFor(level, a.kind),
      prepared: !!a.workOrder, diagnosed: !!a.diagnosis,
      asset: { tag: a.asset.tag, nameEn: a.asset.nameEn, nameAr: a.asset.nameAr, type: a.asset.type, area: a.asset.area },
      site: { code: a.asset.site.code, nameEn: a.asset.site.nameEn, nameAr: a.asset.site.nameAr },
    };
  }

  async detail(code: string) {
    const a = await this.prisma.alert.findUnique({
      where: { code },
      include: {
        asset: { include: { site: true } },
        events: { orderBy: { createdAt: "asc" } },
        ticket: { include: { technician: true, parts: { include: { part: true } } } },
      },
    });
    if (!a) throw new NotFoundException(`Alert ${code} not found`);
    const level = String((await this.settings.all())["autonomy.level"]) as Autonomy;
    const at = (type: string) => a.events.find((e) => e.type === type)?.createdAt ?? null;
    const sinceOpen = (d: Date | null) => (d ? Math.round((d.getTime() - a.openedAt.getTime()) / 1000) : null);
    const ticketAt = a.ticket?.createdAt ?? null;
    const pipeline = [
      { step: "detected", at: a.openedAt, seconds: 0 },
      { step: "diagnosed", at: at("diagnosed"), seconds: sinceOpen(at("diagnosed")) },
      { step: "parts", at: ticketAt ?? at("work_order_prepared"), seconds: sinceOpen(ticketAt ?? at("work_order_prepared")) },
      { step: "work_order", at: ticketAt, seconds: sinceOpen(ticketAt) },
      { step: "dispatched", at: a.ticket?.technicianId ? ticketAt : null, seconds: a.ticket?.technicianId ? sinceOpen(ticketAt) : null },
      { step: "resolved", at: a.ticket?.resolvedAt ?? null, seconds: sinceOpen(a.ticket?.resolvedAt ?? null) },
    ].map((p) => ({ ...p, at: p.at?.toISOString() ?? null }));
    return {
      ...this.card({ ...a, ticket: a.ticket ? { code: a.ticket.code, status: a.ticket.status } : null }, level),
      evidence: a.evidence,
      diagnosis: a.diagnosis,
      workOrder: a.workOrder,
      autonomy: level,
      pipeline,
      timeline: a.events.map((e) => ({ type: e.type, actor: e.actor, data: e.data, at: e.createdAt.toISOString() })),
      ticketDetail: a.ticket
        ? {
            code: a.ticket.code, status: a.ticket.status, priority: a.ticket.priority, slaDueAt: a.ticket.slaDueAt.toISOString(),
            technician: a.ticket.technician ? { name: a.ticket.technician.name, nameAr: a.ticket.technician.nameAr } : null,
            parts: a.ticket.parts.map((p) => ({ sku: p.part?.sku ?? null, nameEn: p.part?.nameEn ?? p.search, nameAr: p.part?.nameAr ?? p.search, qty: p.qty, reserved: p.reserved, status: p.status, location: p.part?.location ?? null })),
          }
        : null,
    };
  }
}
