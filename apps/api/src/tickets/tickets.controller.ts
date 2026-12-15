import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { TICKET_STATUSES, TicketStatus } from "@sfo/shared";
import { BadRequestException } from "@nestjs/common";
import { TicketsService } from "./tickets.service";

const list = (v?: string) => (v ? v.split(",").filter(Boolean) : undefined);

@Controller()
export class TicketsController {
  constructor(private readonly tickets: TicketsService) {}

  @Get("tickets")
  find(@Query() q: Record<string, string>) {
    return this.tickets.list({
      priority: list(q.priority), category: list(q.category), source: list(q.source),
      active: q.active === "true", review: q.review === "true", site: q.site?.toUpperCase(),
    });
  }

  @Get("tickets/:code")
  one(@Param("code") code: string) {
    return this.tickets.get(code);
  }

  @Post("tickets/:code/transition")
  move(@Param("code") code: string, @Body() body: { to: TicketStatus; by?: string }) {
    if (!TICKET_STATUSES.includes(body.to)) throw new BadRequestException("Unknown status");
    return this.tickets.transition(code, body.to, body.by ?? "Supervisor");
  }

  @Patch("tickets/:code/correction")
  correct(@Param("code") code: string, @Body() body: Parameters<TicketsService["correct"]>[1]) {
    return this.tickets.correct(code, body);
  }

  @Get("stats/triage")
  stats() {
    return this.tickets.stats();
  }
}
