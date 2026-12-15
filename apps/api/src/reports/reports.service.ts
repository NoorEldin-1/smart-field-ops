import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { TicketSource } from "@prisma/client";
import { checkUpload, kindOf, MAX_FILES, store } from "../common/uploads";
import { PrismaService } from "../prisma.service";
import { AiClient, UploadedBlob } from "../triage/ai-client";
import { TicketsService } from "../tickets/tickets.service";

export interface ReportInput {
  siteCode: string;
  text?: string;
  language?: string;
  reporterName?: string;
  reporterPhone?: string;
  area?: string;
  danger?: boolean;
  photo?: UploadedBlob;
  audio?: UploadedBlob;
  /** Extra photos, videos and PDFs (up to 5). */
  files?: UploadedBlob[];
  source: TicketSource;
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiClient,
    private readonly tickets: TicketsService,
  ) {}

  async submit(input: ReportInput) {
    const t0 = performance.now();
    const files = input.files ?? [];
    if (files.length > MAX_FILES) throw new BadRequestException(`Up to ${MAX_FILES} files`);
    checkUpload(input.photo, "image");
    checkUpload(input.audio, "audio");
    for (const f of files) checkUpload(f, "image", "video", "document");
    // The first picture is what the triage looks at, whichever field it came in.
    const photo = input.photo ?? files.find((f) => kindOf(f.mimetype) === "image");
    const extra = files.filter((f) => f !== photo);
    const site = await this.prisma.site.findUnique({ where: { code: input.siteCode } });
    if (!site) throw new NotFoundException(`Unknown site ${input.siteCode}`);
    const language = input.language || "auto";
    const typed = (input.text ?? "").trim().slice(0, 4000);
    const [photoUrl, audioUrl, ...extraUrls] = await Promise.all([
      photo ? store(photo) : null,
      input.audio ? store(input.audio) : null,
      ...extra.map((f) => store(f)),
    ]);
    const attachments = extra.map((f, i) => ({
      url: extraUrls[i]!, kind: kindOf(f.mimetype)!, name: (f.originalname || "file").slice(0, 120), size: f.buffer.length,
    }));
    const steps: { name: string; ms: number }[] = [{ name: "intake", ms: Math.round(performance.now() - t0) }];

    let transcript = "";
    if (input.audio) {
      const t1 = performance.now();
      const tr = await this.ai.transcribe(input.audio, language);
      transcript = tr.text?.trim() ?? "";
      steps.push({ name: "transcription", ms: Math.round(performance.now() - t1) });
    }
    const text = [transcript, typed].filter(Boolean).join("\n");
    if (!text && !photo && !attachments.length) throw new BadRequestException("Add a photo, a voice note or a few words");

    const t2 = performance.now();
    let triage = await this.ai.triage({ text, language, site: site.nameEn, photo, extras: extra });
    steps.push({ name: "triage", ms: Math.round(performance.now() - t2) });

    // Rule: a reporter saying someone is in danger makes it critical, whatever the model said.
    if (input.danger && triage.priority !== "CRITICAL") {
      triage = { ...triage, priority: "CRITICAL", reason: `${triage.reason ?? ""} Reporter said someone is in danger.`.trim() };
    }

    const t3 = performance.now();
    const triageMs = performance.now() - t0;
    const ticket = await this.tickets.createFromTriage({
      triage,
      siteId: site.id,
      reporterName: input.reporterName?.trim() || (input.source === "PUBLIC" ? "Public report" : "Field worker"),
      reporterPhone: input.reporterPhone?.trim() || null,
      source: input.source,
      photoUrl,
      audioUrl,
      attachments,
      originalText: text,
      triageMs,
      area: input.area ?? null,
      danger: input.danger,
      steps: [...steps, { name: "rules", ms: 0 }],
    });
    const rulesMs = Math.round(performance.now() - t3);
    return { ...ticket, steps: [...steps, { name: "rules", ms: rulesMs }] };
  }
}
