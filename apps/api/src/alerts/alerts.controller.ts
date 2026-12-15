import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Patch, Post, Query } from "@nestjs/common";
import { AUTONOMY_LEVELS } from "@sfo/shared";
import { z } from "zod";
import { EventsService } from "../events/events.service";
import { PrismaService } from "../prisma.service";
import { SettingsService } from "../settings/settings.service";
import { AlertsService } from "./alerts.service";

const By = z.object({ by: z.string().trim().max(80).optional() });
const Dismiss = z.object({ by: z.string().trim().min(1).max(80), reason: z.string().trim().min(3).max(500) });
const Feedback = z.object({
  outcome: z.enum(["CONFIRMED", "DIFFERENT_CAUSE", "FALSE_ALARM"]),
  note: z.string().trim().max(1000).optional(),
  by: z.string().trim().max(80).optional(),
});

const parse = <T>(schema: z.ZodType<T>, body: unknown): T => {
  const p = schema.safeParse(body ?? {});
  if (!p.success) throw new BadRequestException(p.error.issues[0]?.message);
  return p.data;
};

@Controller()
export class AlertsController {
  constructor(
    private readonly alerts: AlertsService,
    private readonly settings: SettingsService,
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
  ) {}

  @Get("alerts")
  list(@Query("state") state?: string, @Query("kind") kind?: string) {
    if (kind && !["MACHINE", "WASTE", "SENSOR"].includes(kind)) throw new BadRequestException("kind must be MACHINE, WASTE or SENSOR");
    return this.alerts.list({ state, kind });
  }

  @Get("alerts/:code")
  get(@Param("code") code: string) {
    return this.alerts.detail(code);
  }

  @Post("alerts/:code/ack")
  ack(@Param("code") code: string, @Body() body: unknown) {
    return this.alerts.ack(code, parse(By, body).by || "Supervisor");
  }

  @Post("alerts/:code/dismiss")
  dismiss(@Param("code") code: string, @Body() body: unknown) {
    const d = parse(Dismiss, body);
    return this.alerts.dismiss(code, d.by, d.reason);
  }

  /** Advisory: a person creates the work order. */
  @Post("alerts/:code/work-order")
  workOrder(@Param("code") code: string, @Body() body: unknown) {
    return this.alerts.dispatch(code, parse(By, body).by || "Supervisor", "create");
  }

  /** Assisted: the work order is prepared; a person approves and dispatches. */
  @Post("alerts/:code/approve")
  approve(@Param("code") code: string, @Body() body: unknown) {
    return this.alerts.dispatch(code, parse(By, body).by || "Supervisor", "approve");
  }

  @Patch("settings/autonomy")
  async autonomy(@Body() body: { level?: string }) {
    if (!AUTONOMY_LEVELS.includes(body?.level as (typeof AUTONOMY_LEVELS)[number]))
      throw new BadRequestException(`level must be one of ${AUTONOMY_LEVELS.join(", ")}`);
    await this.settings.update({ "autonomy.level": body.level });
    this.events.emit("alert.updated", { autonomy: body.level });
    return { level: body.level };
  }

  /** What the technician found. Recorded today; meant to train the system later. */
  @Post("tickets/:code/feedback")
  async feedback(@Param("code") code: string, @Body() body: unknown) {
    const f = parse(Feedback, body);
    const t = await this.prisma.ticket.findUnique({ where: { code } });
    if (!t) throw new NotFoundException();
    if (t.status !== "RESOLVED") throw new BadRequestException("Feedback is recorded when the ticket is resolved");
    const by = f.by || "Supervisor";
    const saved = await this.prisma.feedback.upsert({
      where: { ticketId: t.id },
      create: { ticketId: t.id, outcome: f.outcome, note: f.note ?? null, by },
      update: { outcome: f.outcome, note: f.note ?? null, by },
    });
    await this.prisma.ticketEvent.create({ data: { ticketId: t.id, type: "feedback", actor: by, data: { outcome: f.outcome, note: f.note ?? null } } });
    return { outcome: saved.outcome, note: saved.note, by: saved.by };
  }
}
