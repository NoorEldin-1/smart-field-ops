import { Controller, Get } from "@nestjs/common";
import { PrismaService } from "../prisma.service";

@Controller()
export class DispatchController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("sites")
  sites() {
    return this.prisma.site.findMany({ orderBy: { code: "asc" } });
  }

  @Get("technicians")
  async technicians() {
    const techs = await this.prisma.technician.findMany({
      orderBy: [{ trade: "asc" }, { name: "asc" }],
      include: {
        site: true,
        tickets: { where: { status: { in: ["OPEN", "PARTS_READY", "IN_PROGRESS"] } }, orderBy: { slaDueAt: "asc" } },
      },
    });
    return techs.map((t) => ({
      id: t.id, name: t.name, nameAr: t.nameAr, trade: t.trade, phone: t.phone, available: t.available,
      site: { code: t.site.code, nameEn: t.site.nameEn, nameAr: t.site.nameAr },
      jobs: t.tickets.map((j) => ({ code: j.code, priority: j.priority, status: j.status, slaDueAt: j.slaDueAt.toISOString(), respondedAt: j.respondedAt?.toISOString() ?? null })),
    }));
  }

  @Get("dispatch/messages")
  async messages() {
    const rows = await this.prisma.dispatchMessage.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { ticket: { select: { code: true } } } });
    return rows.map((m) => ({ id: m.id, channel: m.channel, role: m.role, recipient: m.recipient, body: m.body, ticket: m.ticket?.code ?? null, createdAt: m.createdAt.toISOString() }));
  }
}
