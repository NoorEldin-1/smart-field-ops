import { Controller, Get, Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma.service";
import { AiClient } from "../triage/ai-client";
import { BriefingFacts, numbersAllowed, templateBriefing } from "./facts";

@Injectable()
export class BriefingService {
  private readonly log = new Logger(BriefingService.name);
  private cache: { at: number; value: unknown } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiClient,
  ) {}

  async facts(now = new Date()): Promise<BriefingFacts> {
    const active = await this.prisma.ticket.findMany({
      where: { status: { in: ["OPEN", "PARTS_READY", "IN_PROGRESS"] } },
      include: { site: true, parts: { include: { part: true } } },
    });
    const waiting = active.filter((t) => !t.respondedAt);
    const minutesLeft = (d: Date) => Math.round((d.getTime() - now.getTime()) / 60_000);
    const shortMap = new Map<string, { sku: string; name: string; qty: number }>();
    for (const t of active)
      for (const p of t.parts)
        if (p.reserved < p.qty) {
          const key = p.part?.sku ?? p.search;
          const e = shortMap.get(key) ?? { sku: p.part?.sku ?? "", name: p.part?.nameEn ?? p.search, qty: 0 };
          e.qty += p.qty - p.reserved;
          shortMap.set(key, e);
        }
    return {
      criticalOpen: active.filter((t) => t.priority === "CRITICAL").length,
      activeTickets: active.length,
      atRisk: waiting
        .filter((t) => t.slaDueAt > now)
        .sort((a, b) => a.slaDueAt.getTime() - b.slaDueAt.getTime())
        .slice(0, 3)
        .map((t) => ({ code: t.code, minutesLeft: minutesLeft(t.slaDueAt), site: t.site.nameEn })),
      breached: waiting.filter((t) => t.slaDueAt <= now).length,
      shortfalls: [...shortMap.values()].slice(0, 4),
      needsReview: active.filter((t) => t.needsReview).length,
      unassigned: active.filter((t) => !t.technicianId).length,
    };
  }

  async get() {
    if (this.cache && Date.now() - this.cache.at < 60_000) return this.cache.value;
    const facts = await this.facts();
    let text = templateBriefing(facts);
    let source = "rules";
    try {
      const r = await this.ai.briefing(facts);
      if (r.source === "ai" && r.text && numbersAllowed(r.text, facts)) {
        text = r.text;
        source = "ai";
      }
    } catch (e) {
      this.log.warn(`briefing fell back to template: ${e}`);
    }
    const needs = [
      ...facts.atRisk.filter((r) => r.minutesLeft <= 15).map((r) => ({ kind: "sla", code: r.code, minutesLeft: r.minutesLeft })),
      ...facts.shortfalls.map((s) => ({ kind: "buy", sku: s.sku, name: s.name, qty: s.qty })),
      ...(facts.needsReview ? [{ kind: "review", count: facts.needsReview }] : []),
    ];
    const value = { text, needs, facts, source, at: new Date().toISOString() };
    this.cache = { at: Date.now(), value };
    return value;
  }

  invalidate() {
    this.cache = null;
  }
}

@Controller()
export class BriefingController {
  constructor(
    private readonly briefing: BriefingService,
    private readonly ai: AiClient,
  ) {}

  @Get("briefing")
  get() {
    return this.briefing.get();
  }

  @Get("ai/health")
  health() {
    return this.ai.health();
  }
}
