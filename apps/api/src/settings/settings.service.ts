import { BadRequestException, Injectable } from "@nestjs/common";
import { DEFAULT_SETTINGS, SETTING_LIMITS } from "@sfo/shared";
import { PrismaService } from "../prisma.service";

export type SettingsMap = Record<string, number | string | boolean>;

@Injectable()
export class SettingsService {
  private cache: { at: number; map: SettingsMap } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async all(): Promise<SettingsMap> {
    if (this.cache && Date.now() - this.cache.at < 5_000) return this.cache.map;
    const rows = await this.prisma.setting.findMany();
    const map: SettingsMap = { ...DEFAULT_SETTINGS };
    for (const r of rows) map[r.key] = r.value as number | string | boolean;
    this.cache = { at: Date.now(), map };
    return map;
  }

  async num(key: string): Promise<number> {
    return Number((await this.all())[key]);
  }

  async update(changes: Record<string, unknown>): Promise<SettingsMap> {
    for (const [key, value] of Object.entries(changes)) {
      if (!(key in DEFAULT_SETTINGS)) throw new BadRequestException(`Unknown setting ${key}`);
      const lim = SETTING_LIMITS[key];
      if (lim) {
        const n = Number(value);
        if (!Number.isFinite(n) || n < lim.min || n > lim.max)
          throw new BadRequestException(`${key} must be between ${lim.min} and ${lim.max}`);
      }
    }
    await this.prisma.$transaction(
      Object.entries(changes).map(([key, value]) =>
        this.prisma.setting.upsert({
          where: { key },
          create: { key, value: typeof DEFAULT_SETTINGS[key] === "number" ? Number(value) : (value as string) },
          update: { value: typeof DEFAULT_SETTINGS[key] === "number" ? Number(value) : (value as string) },
        }),
      ),
    );
    this.cache = null;
    return this.all();
  }
}
