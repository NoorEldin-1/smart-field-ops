import { parse, Story } from "../common/validation";
import { CopilotController } from "../copilot/copilot.controller";
import { BadRequestException, Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Post } from "@nestjs/common";
import { z } from "zod";
import { seed } from "../../prisma/seed-data";
import { IngestService } from "../assets/ingest.service";
import { BriefingService } from "../briefing/briefing.service";
import { DetectorService } from "../detector/detector.service";
import { EventsService } from "../events/events.service";
import { PrismaService } from "../prisma.service";
import { RateLimitGuard } from "../public-intake/rate-limit.guard";
import { FAULTS } from "../simulator/faults";
import { SimulatorService, simulatorEnabled } from "../simulator/simulator.service";
import { STORIES } from "./stories";
import { SCENARIOS } from "./scenarios";
import { ReportsService } from "../reports/reports.service";
import { SettingsService } from "../settings/settings.service";

export const demoEnabled = () => process.env.DEMO_MODE !== "false";
const guard = () => {
  if (!demoEnabled()) throw new NotFoundException();
};

const FaultBody = z.object({
  assetTag: z.string().min(1),
  fault: z.string().min(1),
  rampMinutes: z.union([z.literal(1), z.literal(10), z.literal(60)]).default(10),
  by: z.string().max(80).optional(),
});

@Controller("demo")
export class DemoController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
    private readonly briefing: BriefingService,
    private readonly sim: SimulatorService,
    private readonly ingest: IngestService,
    private readonly detector: DetectorService,
    private readonly reports: ReportsService,
    private readonly settings: SettingsService,
  ) {}

  /** Runs one demo scenario and says which screen to open. */
  @Post("scenario/:id")
  async scenario(@Param("id") id: string) {
    guard();
    const s = SCENARIOS.find((x) => x.id === id);
    if (!s) throw new NotFoundException();
    if (s.kind === "report") {
      const t = await this.reports.submit({ siteCode: s.site, text: s.text, language: s.language, reporterName: s.name, area: s.area, source: "PERSON" });
      return { id, open: `/tickets?ticket=${t.code}`, ticket: t.code };
    }
    if (s.autonomy) {
      await this.settings.update({ "autonomy.level": s.autonomy });
      this.events.emit("alert.updated", { autonomy: s.autonomy });
    }
    const started: string[] = [];
    for (const storyId of s.stories) {
      const st = STORIES.find((x) => x.id === storyId)!;
      await this.sim.startFault(st.assetTag, st.fault, 1, "Demo scenario", { backdateHours: st.backdateHours });
      started.push(st.assetTag);
    }
    if (s.stories.some((x) => STORIES.find((st) => st.id === x)?.backdateHours)) this.detector.refreshWaste();
    return { id, open: s.open, assets: started };
  }

  @Post("reset")
  async reset() {
    guard();
    await seed(this.prisma);
    RateLimitGuard.clear();
    CopilotController.clear();
    this.ingest.invalidate();
    this.sim.invalidate();
    this.detector.invalidate();
    // History is rebuilt in the background so the reset answers at once.
    if (simulatorEnabled()) void this.sim.backfillIfEmpty().catch(() => undefined);
    this.briefing.invalidate();
    this.events.emit("ticket.updated", { reset: true });
    this.events.emit("stock.changed", { reset: true });
    this.events.emit("alert.updated", { reset: true });
    return { ok: true };
  }

  @Get("catalog")
  catalog() {
    guard();
    return {
      stories: STORIES,
      scenarios: SCENARIOS.map(({ id, nameEn, nameAr, kind }) => ({ id, nameEn, nameAr, kind })),
      faults: Object.values(FAULTS).map((f) => ({ id: f.id, nameEn: f.nameEn, nameAr: f.nameAr, types: f.types })),
    };
  }

  @Get("faults")
  running() {
    guard();
    return this.sim.running();
  }

  @Post("faults")
  async start(@Body() body: unknown) {
    guard();
    const p = FaultBody.safeParse(body);
    if (!p.success) throw new BadRequestException(p.error.issues[0]?.message);
    const f = await this.sim.startFault(p.data.assetTag, p.data.fault, p.data.rampMinutes, p.data.by || "Supervisor");
    return { id: f.id };
  }

  @Post("stories/:id")
  async story(@Param("id") id: string, @Body() raw: unknown) {
    const body = parse(Story, raw);
    guard();
    const s = STORIES.find((x) => x.id === id);
    if (!s) throw new NotFoundException();
    const ramp = [1, 10, 60].includes(Number(body?.rampMinutes)) ? Number(body.rampMinutes) : 1;
    const f = await this.sim.startFault(s.assetTag, s.fault, ramp, body?.by || "Supervisor", { backdateHours: s.backdateHours });
    if (s.backdateHours) this.detector.refreshWaste();
    return { id: f.id, assetTag: s.assetTag };
  }

  @Delete("faults/:id")
  @HttpCode(204)
  async stop(@Param("id") id: string) {
    guard();
    await this.sim.stopFault(id);
  }

  @Post("heal-all")
  async healAll() {
    guard();
    await this.sim.healAll();
    return { ok: true };
  }
}
