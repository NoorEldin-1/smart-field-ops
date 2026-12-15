import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { TicketSource } from "@prisma/client";
import { checkUpload, store } from "../common/uploads";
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
    checkUpload(input.photo, "image");
    checkUpload(input.audio, "audio");
    const site = await this.prisma.site.findUnique({ where: { code: input.siteCode } });
    if (!site) throw new NotFoundException(`Unknown site ${input.siteCode}`);
    const language = input.language || "auto";
    const typed = (input.text ?? "").trim().slice(0, 4000);
    const [photoUrl, audioUrl] = await Promise.all([
      input.photo ? store(input.photo) : null,
      input.audio ? store(input.audio) : null,
    ]);
    const steps: { name: string; ms: number }[] = [{ name: "intake", ms: Math.round(performance.now() - t0) }];

    let transcript = "";
    if (input.audio) {
      const t1 = performance.now();
      const tr = await this.ai.transcribe(input.audio, language);
      transcript = tr.text?.trim() ?? "";
      steps.push({ name: "transcription", ms: Math.round(performance.now() - t1) });
    }
    const text = [transcript, typed].filter(Boolean).join("\n");
    if (!text && !input.photo) throw new BadRequestException("Add a photo, a voice note or a few words");

    const t2 = performance.now();
    let triage = await this.ai.triage({ text, language, site: site.nameEn, photo: input.photo });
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
