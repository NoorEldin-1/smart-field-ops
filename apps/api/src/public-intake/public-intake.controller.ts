import { Body, Controller, Get, NotFoundException, Param, Post, UploadedFiles, UseGuards, UseInterceptors } from "@nestjs/common";
import { PrismaService } from "../prisma.service";
import { reportFiles } from "../reports/reports.controller";
import { ReportsService } from "../reports/reports.service";
import { RateLimitGuard } from "./rate-limit.guard";

type Files = { photo?: Express.Multer.File[]; audio?: Express.Multer.File[] };

@Controller("public")
export class PublicIntakeController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reports: ReportsService,
  ) {}

  @Get("sites/:code")
  async site(@Param("code") code: string) {
    const s = await this.prisma.site.findUnique({ where: { code: code.toUpperCase() } });
    if (!s) throw new NotFoundException("Unknown site");
    return { code: s.code, nameEn: s.nameEn, nameAr: s.nameAr, cityEn: s.cityEn, cityAr: s.cityAr, areas: s.areas };
  }

  @Post("reports")
  @UseGuards(RateLimitGuard)
  @UseInterceptors(reportFiles())
  async report(@UploadedFiles() files: Files, @Body() body: Record<string, string>) {
    const t = await this.reports.submit({
      siteCode: (body.site ?? "").toUpperCase(),
      text: body.text,
      language: body.language,
      reporterName: body.name,
      reporterPhone: body.phone,
      area: body.area,
      danger: body.danger === "true",
      photo: files?.photo?.[0],
      audio: files?.audio?.[0],
      source: "PUBLIC",
    });
    return { code: t.code, trackingToken: t.trackingToken, priority: t.priority, category: t.category, titleEn: t.titleEn, titleAr: t.titleAr };
  }

  /** Only what a reporter needs: no phone numbers, no stock, no internal notes. */
  @Get("track/:token")
  async track(@Param("token") token: string) {
    const t = await this.prisma.ticket.findUnique({ where: { trackingToken: token }, include: { site: true, technician: true } });
    if (!t) throw new NotFoundException("Unknown tracking link");
    return {
      code: t.code, status: t.status, priority: t.priority, category: t.category,
      titleEn: t.titleEn, titleAr: t.titleAr,
      site: { nameEn: t.site.nameEn, nameAr: t.site.nameAr },
      technician: t.technician ? t.technician.name.split(" ")[0] : null,
      createdAt: t.createdAt.toISOString(), partsReadyAt: t.partsReadyAt?.toISOString() ?? null,
      respondedAt: t.respondedAt?.toISOString() ?? null, resolvedAt: t.resolvedAt?.toISOString() ?? null,
    };
  }
}
