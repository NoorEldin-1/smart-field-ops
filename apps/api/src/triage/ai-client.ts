import { BadGatewayException, Injectable, Logger } from "@nestjs/common";
import { checkDiagnosis, Diagnosis, reconcileCategory, TriageResult } from "@sfo/shared";

export interface UploadedBlob {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
}

export interface DiagnoseInput {
  asset: { tag: string; type: string; nameEn: string; nameAr: string; site: string; servesServerRoom: boolean };
  findings: { titleEn: string; layer: number; level: string; pattern?: string | null; signal?: string | null }[];
  patterns: string[];
  facts: Record<string, string | number>;
  lang: "en" | "ar" | "both";
}

const AI_URL = () => process.env.AI_URL ?? "http://localhost:8000";

@Injectable()
export class AiClient {
  private readonly log = new Logger(AiClient.name);

  private async post(path: string, body: FormData | object, timeoutMs = 45_000): Promise<unknown> {
    const isForm = body instanceof FormData;
    const res = await fetch(`${AI_URL()}${path}`, {
      method: "POST",
      body: isForm ? body : JSON.stringify(body),
      headers: isForm ? undefined : { "content-type": "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    }).catch((e) => {
      this.log.error(`AI service unreachable: ${e}`);
      throw new BadGatewayException("The AI service is not reachable");
    });
    if (!res.ok) throw new BadGatewayException(`AI service ${path} returned ${res.status}`);
    return res.json();
  }

  async transcribe(audio: UploadedBlob, language: string): Promise<{ text: string; language: string; source: string }> {
    const form = new FormData();
    form.append("audio", new Blob([new Uint8Array(audio.buffer)], { type: audio.mimetype }), audio.originalname || "note.webm");
    form.append("language", language);
    return (await this.post("/transcribe", form)) as { text: string; language: string; source: string };
  }

  /** Strict validation: anything that does not match the contract fails the report. */
  async triage(input: { text: string; language: string; site: string; photo?: UploadedBlob; extras?: UploadedBlob[] }): Promise<TriageResult> {
    const form = new FormData();
    form.append("text", input.text);
    form.append("language", input.language);
    form.append("site", input.site);
    if (input.photo) form.append("photo", new Blob([new Uint8Array(input.photo.buffer)], { type: input.photo.mimetype }), input.photo.originalname || "photo.jpg");
    for (const f of input.extras ?? []) form.append("extras", new Blob([new Uint8Array(f.buffer)], { type: f.mimetype }), f.originalname || "file");
    const raw = await this.post("/triage", form, 90_000);
    const parsed = TriageResult.safeParse(raw);
    if (!parsed.success) {
      this.log.error(`Invalid triage result: ${parsed.error.message}`);
      throw new BadGatewayException("The triage result was not valid; nothing was saved");
    }
    return reconcileCategory(parsed.data);
  }

  async briefing(facts: object): Promise<{ text: string; source: string }> {
    return (await this.post("/briefing", facts, 20_000)) as { text: string; source: string };
  }

  /** Diagnosis words for an alert. Returns null when the service is down or the answer is not valid. */
  async diagnose(input: DiagnoseInput): Promise<Diagnosis | null> {
    try {
      const raw = await this.post("/diagnose", input, 30_000);
      const parsed = Diagnosis.safeParse(raw);
      if (!parsed.success) {
        this.log.error(`Invalid diagnosis: ${parsed.error.message}`);
        return null;
      }
      const why = checkDiagnosis(parsed.data, input.patterns, input.facts);
      if (why) {
        this.log.warn(`Diagnosis rejected (${why})`);
        return null;
      }
      return parsed.data;
    } catch {
      return null;
    }
  }

  /** Ask Field-Ops plan: which read-only tools or actions answer the question. */
  async copilot(input: { message: string; history: { role: string; text: string }[]; tools: { name: string; description: string; args: string[] }[] }) {
    return (await this.post("/copilot", input, 20_000)) as { calls: { name: string; args: Record<string, string> }[]; source: string };
  }

  async copilotAnswer(input: { message: string; results: object[]; lang: string }) {
    return (await this.post("/copilot/answer", input, 20_000)) as { text: string; source: string };
  }

  async health(): Promise<{ ai: string; speech: string }> {
    try {
      const res = await fetch(`${AI_URL()}/health`, { signal: AbortSignal.timeout(3_000) });
      return (await res.json()) as { ai: string; speech: string };
    } catch {
      return { ai: "down", speech: "down" };
    }
  }
}
