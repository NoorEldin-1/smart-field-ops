import { Injectable, Logger } from "@nestjs/common";
import { Interval } from "@nestjs/schedule";
import { slaBreached, slaWarning } from "../dispatch/messages";
import { EventsService } from "../events/events.service";
import { PrismaService } from "../prisma.service";
import { SettingsService } from "../settings/settings.service";
import { slaUsed } from "./sla";

/** At 50% of the window the supervisor is told, at 100% the duty manager. Once each. */
@Injectable()
export class SlaEscalationJob {
  private readonly log = new Logger(SlaEscalationJob.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly events: EventsService,
  ) {}

  @Interval(30_000)
  async run(now = new Date()) {
    try {
      const half = await this.settings.num("escalation.supervisorAt");
      const full = await this.settings.num("escalation.managerAt");
      const open = await this.prisma.ticket.findMany({
        where: { respondedAt: null, status: { in: ["OPEN", "PARTS_READY"] }, OR: [{ escalatedHalf: false }, { escalatedFull: false }] },
      });
      for (const t of open) {
        const used = slaUsed(t, now);
        if (used >= full && !t.escalatedFull) {
          await this.prisma.$transaction([
            this.prisma.dispatchMessage.create({ data: { ticketId: t.id, channel: "DASHBOARD", role: "Duty manager", recipient: "Duty manager", body: slaBreached(t.code, t.slaDueAt) } }),
            this.prisma.ticket.update({ where: { id: t.id }, data: { escalatedFull: true, escalatedHalf: true } }),
            this.prisma.ticketEvent.create({ data: { ticketId: t.id, type: "sla.breached", actor: "System" } }),
          ]);
          this.events.emit("ticket.updated", { code: t.code });
        } else if (used >= half && !t.escalatedHalf) {
          await this.prisma.$transaction([
            this.prisma.dispatchMessage.create({ data: { ticketId: t.id, channel: "DASHBOARD", role: "Supervisor", recipient: "Supervisor", body: slaWarning(t.code, used, t.slaDueAt) } }),
            this.prisma.ticket.update({ where: { id: t.id }, data: { escalatedHalf: true } }),
            this.prisma.ticketEvent.create({ data: { ticketId: t.id, type: "sla.warning", actor: "System" } }),
          ]);
          this.events.emit("ticket.updated", { code: t.code });
        }
      }
    } catch (e) {
      this.log.error(e);
    }
  }
}
