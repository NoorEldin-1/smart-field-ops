import { Controller, NotFoundException, Post } from "@nestjs/common";
import { seed } from "../../prisma/seed-data";
import { BriefingService } from "../briefing/briefing.service";
import { EventsService } from "../events/events.service";
import { PrismaService } from "../prisma.service";
import { RateLimitGuard } from "../public-intake/rate-limit.guard";

export const demoEnabled = () => process.env.DEMO_MODE !== "false";

@Controller("demo")
export class DemoController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
    private readonly briefing: BriefingService,
  ) {}

  @Post("reset")
  async reset() {
    if (!demoEnabled()) throw new NotFoundException();
    await seed(this.prisma);
    RateLimitGuard.clear();
    this.briefing.invalidate();
    this.events.emit("ticket.updated", { reset: true });
    this.events.emit("stock.changed", { reset: true });
    return { ok: true };
  }
}
