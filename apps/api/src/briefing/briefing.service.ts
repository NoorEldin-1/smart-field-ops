import { Controller, Get, Injectable, Logger, Query } from "@nestjs/common";
import { PrismaService } from "../prisma.service";
import { SettingsService } from "../settings/settings.service";
import { AiClient } from "../triage/ai-client";
import { BriefingFacts, numbersAllowed, templateBriefing, templateBriefingAr } from "./facts";

@Injectable()
export class BriefingService {
  private readonly log = new Logger(BriefingService.name);
  private cache = new Map<string, { at: number; value: unknown }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiClient,
    private readonly settings: SettingsService,
  ) {}

  async facts(now = new Date()): Promise<BriefingFacts> {
    const active = await this.prisma.ticket.findMany({
      where: { status: { in: ["OPEN", "PARTS_READY", "IN_PROGRESS"] } },
      include: { site: true, parts: { include: { part: true } } },
    });
    const waiting = active.filter((t) => !t.respondedAt);
    const minutesLeft = (d: Date) => Math.round((d.getTime() - now.getTime()) / 60_000);
    const shortMap = new Map<string, { sku: string; name: string; nameAr: string; qty: number }>();
    for (const t of active)
      for (const p of t.parts)
        if (p.reserved < p.qty) {
          const key = p.part?.sku ?? p.search;
          const e = shortMap.get(key) ?? { sku: p.part?.sku ?? "", name: p.part?.nameEn ?? p.search, nameAr: p.part?.nameAr ?? p.search, qty: 0 };
          e.qty += p.qty - p.reserved;
          shortMap.set(key, e);
        }
    const alerts = await this.prisma.alert.findMany({ where: { state: { in: ["OPEN", "ACKNOWLEDGED", "TICKETED"] } }, include: { asset: true } });
    const machine = alerts.filter((a) => a.kind !== "WASTE");
    const worst = machine.map((a) => a.asset).filter((a) => a.healthScore != null).sort((a, b) => (a.healthScore ?? 100) - (b.healthScore ?? 100))[0];
    const s = await this.settings.all();
    const waste = alerts
      .filter((a) => a.kind === "WASTE")
      .reduce((sum, a) => {
        const f = (a.facts ?? {}) as { m3PerDay?: number; kwhPerNight?: number };
        return sum + (f.m3PerDay ?? 0) * Number(s["tariff.m3"]) + (f.kwhPerNight ?? 0) * Number(s["tariff.kwh"]);
      }, 0);
    return {
      openAlerts: machine.length,
      worstAsset: worst ? { tag: worst.tag, name: worst.nameEn, nameAr: worst.nameAr, health: worst.healthScore as number } : null,
      wasteSarPerDay: Math.round(waste),
      alertsWaiting: machine
        .filter((a) => !a.ticketId && a.kind === "MACHINE" && (a.severity === "CRITICAL" || a.severity === "HIGH"))
        .slice(0, 2)
        .map((a) => ({ code: a.code, tag: a.asset.tag, titleEn: a.titleEn, titleAr: a.titleAr, severity: a.severity })),
      criticalOpen: active.filter((t) => t.priority === "CRITICAL").length,
      activeTickets: active.length,
      atRisk: waiting
        .filter((t) => t.slaDueAt > now)
        .sort((a, b) => a.slaDueAt.getTime() - b.slaDueAt.getTime())
        .slice(0, 3)
        .map((t) => ({ code: t.code, minutesLeft: minutesLeft(t.slaDueAt), site: t.site.nameEn, siteAr: t.site.nameAr })),
      breached: waiting.filter((t) => t.slaDueAt <= now).length,
      shortfalls: [...shortMap.values()].slice(0, 4),
      needsReview: active.filter((t) => t.needsReview).length,
      unassigned: active.filter((t) => !t.technicianId).length,
    };
  }

  async get(lang: "en" | "ar" = "en") {
    const hit = this.cache.get(lang);
    if (hit && Date.now() - hit.at < 60_000) return hit.value;
    const facts = await this.facts();
    let text = lang === "ar" ? templateBriefingAr(facts) : templateBriefing(facts);
    let source = "rules";
    try {
      const r = await this.ai.briefing({ ...facts, language: lang });
      if (r.source === "ai" && r.text && numbersAllowed(r.text, facts)) {
        text = r.text;
        source = "ai";
      }
    } catch (e) {
      this.log.warn(`briefing fell back to template: ${e}`);
    }
    const needs = [
      ...(facts.alertsWaiting ?? []).map((a) => ({ kind: "alert", code: a.code, tag: a.tag, title: lang === "ar" ? a.titleAr : a.titleEn })),
      ...facts.atRisk.filter((r) => r.minutesLeft <= 15).map((r) => ({ kind: "sla", code: r.code, minutesLeft: r.minutesLeft })),
      ...facts.shortfalls.map((s) => ({ kind: "buy", sku: s.sku, name: lang === "ar" ? s.nameAr : s.name, qty: s.qty })),
      ...(facts.needsReview ? [{ kind: "review", count: facts.needsReview }] : []),
    ];
    const value = { text, needs, facts, source, at: new Date().toISOString() };
    this.cache.set(lang, { at: Date.now(), value });
    return value;
  }

  invalidate() {
    this.cache.clear();
  }
}

@Controller()
export class BriefingController {
  constructor(
    private readonly briefing: BriefingService,
    private readonly ai: AiClient,
  ) {}

  @Get("briefing")
  get(@Query("lang") lang?: string) {
    return this.briefing.get(lang === "ar" ? "ar" : "en");
  }

  @Get("ai/health")
  health() {
    return this.ai.health();
  }
}
