import { BadRequestException, Body, Controller, Logger, NotFoundException, Param, Post } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { nextCode } from "../common/codes";
import { EventsService } from "../events/events.service";
import { PrismaService } from "../prisma.service";
import { SettingsService } from "../settings/settings.service";
import { AiClient } from "../triage/ai-client";
import { Proposal, TOOLS, prepareAction, runTool } from "./tools";
import { ruleAnswer, suggestionsFor, textNumbersAllowed } from "./answer";

const Ask = z.object({
  message: z.string().trim().min(1).max(1000),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(2000) })).max(10).default([]),
  lang: z.enum(["en", "ar"]).default("en"),
  by: z.string().trim().max(80).optional(),
});
const Confirm = z.object({ by: z.string().trim().max(80).optional() });

const ACTION_TTL_MS = 10 * 60_000;
const MAX_CALLS = 4;

interface Pending extends Proposal {
  id: string;
  at: number;
}

@Controller()
export class CopilotController {
  private readonly log = new Logger(CopilotController.name);
  private static pending = new Map<string, Pending>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiClient,
    private readonly settings: SettingsService,
    private readonly events: EventsService,
  ) {}

  private async plan(message: string, history: { role: string; text: string }[]) {
    try {
      const r = await this.ai.copilot({ message, history, tools: TOOLS.map(({ name, description, args }) => ({ name, description, args })) });
      const known = new Set(TOOLS.map((t) => t.name));
      const calls = (r.calls ?? []).filter((c) => known.has(c.name)).slice(0, MAX_CALLS);
      if (calls.length) return { calls, source: r.source };
    } catch (e) {
      this.log.warn(`copilot planner unavailable: ${e}`);
    }
    return { calls: [{ name: "sla_risk", args: {} }, { name: "alert_evidence", args: {} }], source: "rules" };
  }

  @Post("copilot")
  async ask(@Body() body: unknown) {
    const p = Ask.safeParse(body ?? {});
    if (!p.success) throw new BadRequestException(p.error.issues[0]?.message);
    const { message, history, lang } = p.data;
    const s = await this.settings.all();
    const tariffs = { kwh: Number(s["tariff.kwh"]), m3: Number(s["tariff.m3"]) };
    const plan = await this.plan(message, history);

    const results: { tool: string; args: Record<string, string>; result: object }[] = [];
    const actions: { id: string; name: string; summaryEn: string; summaryAr: string }[] = [];
    for (const c of plan.calls) {
      const spec = TOOLS.find((t) => t.name === c.name)!;
      const args = Object.fromEntries(Object.entries(c.args ?? {}).filter(([k, v]) => spec.args.includes(k) && typeof v === "string"));
      try {
        if (spec.action) {
          const prop = await prepareAction(this.prisma, c.name, args);
          const id = randomUUID();
          CopilotController.pending.set(id, { ...prop, id, at: Date.now() });
          actions.push({ id, name: prop.name, summaryEn: prop.summaryEn, summaryAr: prop.summaryAr });
          results.push({ tool: c.name, args, result: { proposal: lang === "ar" ? prop.summaryAr : prop.summaryEn, needsConfirmation: true } });
        } else {
          results.push({ tool: c.name, args, result: await runTool(this.prisma, tariffs, c.name, args) });
        }
      } catch (e) {
        results.push({ tool: c.name, args, result: { error: (e as Error).message } });
      }
    }

    let text = ruleAnswer(results, lang);
    let source = "rules";
    try {
      const r = await this.ai.copilotAnswer({ message, results, lang });
      if (r.source === "ai" && r.text && textNumbersAllowed(r.text, [results, message])) {
        text = r.text;
        source = "ai";
      }
    } catch {
      // The rule answer stands.
    }
    return { text, source, planner: plan.source, calls: results, actions, suggestions: suggestionsFor(results, lang) };
  }

  @Post("copilot/confirm/:id")
  async confirm(@Param("id") id: string, @Body() body: unknown) {
    const p = Confirm.safeParse(body ?? {});
    if (!p.success) throw new BadRequestException(p.error.issues[0]?.message);
    const action = CopilotController.pending.get(id);
    if (!action || Date.now() - action.at > ACTION_TTL_MS) {
      CopilotController.pending.delete(id);
      throw new NotFoundException("This proposal expired. Ask again.");
    }
    CopilotController.pending.delete(id);
    const actor = `Ask Field-Ops · ${p.data.by || "Supervisor"}`;

    if (action.name === "reassign_ticket") {
      const d = action.data as { ticketId: string; code: string; technicianId: string; technician: string; from: string };
      await this.prisma.$transaction([
        this.prisma.ticket.update({ where: { id: d.ticketId }, data: { technicianId: d.technicianId } }),
        this.prisma.ticketEvent.create({ data: { ticketId: d.ticketId, type: "reassigned", actor, data: { from: d.from, to: d.technician } } }),
      ]);
      this.events.emit("ticket.updated", { code: d.code });
      return { done: true, name: action.name, code: d.code, technician: d.technician };
    }
    const lines = (action.data as { lines: { partId: string; description: string; qty: number }[] }).lines;
    const pr = await this.prisma.$transaction(async (tx) =>
      tx.purchaseRequest.create({ data: { code: await nextCode(tx, "PR"), decidedBy: null, lines: { create: lines } } }),
    );
    this.events.emit("stock.changed", { code: pr.code });
    this.log.log(`${actor} drafted ${pr.code}`);
    return { done: true, name: action.name, code: pr.code };
  }

  static clear() {
    CopilotController.pending.clear();
  }
}
