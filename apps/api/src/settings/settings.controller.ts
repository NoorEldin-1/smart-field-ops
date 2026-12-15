import { Body, Controller, Get, Patch } from "@nestjs/common";
import { SETTING_LIMITS } from "@sfo/shared";
import { SettingsService } from "./settings.service";

@Controller("settings")
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  async list() {
    return { values: await this.settings.all(), limits: SETTING_LIMITS, demoMode: process.env.DEMO_MODE !== "false" };
  }

  @Patch()
  update(@Body() body: Record<string, unknown>) {
    return this.settings.update(body);
  }
}
