import { Body, Controller, Post, UploadedFiles, UseInterceptors } from "@nestjs/common";
import { FileFieldsInterceptor } from "@nestjs/platform-express";
import { MAX_UPLOAD } from "../common/uploads";
import { ReportsService } from "./reports.service";

type Files = { photo?: Express.Multer.File[]; audio?: Express.Multer.File[] };

export const reportFiles = () =>
  FileFieldsInterceptor([{ name: "photo", maxCount: 1 }, { name: "audio", maxCount: 1 }], { limits: { fileSize: MAX_UPLOAD } });

@Controller("reports")
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Post()
  @UseInterceptors(reportFiles())
  submit(@UploadedFiles() files: Files, @Body() body: Record<string, string>) {
    return this.reports.submit({
      siteCode: body.site,
      text: body.text,
      language: body.language,
      reporterName: body.name,
      reporterPhone: body.phone,
      area: body.area,
      danger: body.danger === "true",
      photo: files?.photo?.[0],
      audio: files?.audio?.[0],
      source: "PERSON",
    });
  }
}
