import { Module } from "@nestjs/common";
import { ScheduleModule } from "@nestjs/schedule";
import { AlertsController } from "./alerts/alerts.controller";
import { AlertsService } from "./alerts/alerts.service";
import { AssetsController } from "./assets/assets.controller";
import { IngestService } from "./assets/ingest.service";
import { RetentionJob } from "./assets/retention.job";
import { BriefingController, BriefingService } from "./briefing/briefing.service";
import { DemoController } from "./demo/demo.controller";
import { LogChannel } from "./dispatch/channels";
import { DispatchController } from "./dispatch/dispatch.controller";
import { EventsController } from "./events/events.controller";
import { EventsService } from "./events/events.service";
import { PrismaService } from "./prisma.service";
import { PublicIntakeController } from "./public-intake/public-intake.controller";
import { RateLimitGuard } from "./public-intake/rate-limit.guard";
import { ReportsController } from "./reports/reports.controller";
import { ReportsService } from "./reports/reports.service";
import { SettingsController } from "./settings/settings.controller";
import { SettingsService } from "./settings/settings.service";
import { HoldExpiryJob } from "./storehouse/hold-expiry.job";
import { StorehouseController } from "./storehouse/storehouse.controller";
import { StorehouseService } from "./storehouse/storehouse.service";
import { SlaEscalationJob } from "./tickets/sla-escalation.job";
import { TicketsController } from "./tickets/tickets.controller";
import { TicketsService } from "./tickets/tickets.service";
import { DetectorService } from "./detector/detector.service";
import { SimulatorService } from "./simulator/simulator.service";
import { AiClient } from "./triage/ai-client";
import { CopilotController } from "./copilot/copilot.controller";

@Module({
  imports: [ScheduleModule.forRoot()],
  controllers: [
    TicketsController, ReportsController, StorehouseController, DispatchController, SettingsController,
    EventsController, PublicIntakeController, BriefingController, DemoController,
    AssetsController, AlertsController, CopilotController,
  ],
  providers: [
    PrismaService, SettingsService, EventsService, StorehouseService, TicketsService, ReportsService,
    AiClient, LogChannel, BriefingService, HoldExpiryJob, SlaEscalationJob, RateLimitGuard,
    IngestService, RetentionJob, SimulatorService, DetectorService, AlertsService,
  ],
})
export class AppModule {}
