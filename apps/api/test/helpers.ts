import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { TriageResult } from "@sfo/shared";
import { seed } from "../prisma/seed-data";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma.service";
import { AiClient } from "../src/triage/ai-client";

export function triage(over: Partial<TriageResult> = {}): TriageResult {
  return {
    language: "ur",
    titleEn: "Burnt 32A breaker in DB-04",
    titleAr: "قاطع 32 أمبير محترق في اللوحة DB-04",
    descriptionEn: "The 32 amp breaker in DB-04 is burnt and smoking.",
    descriptionAr: "القاطع 32 أمبير في اللوحة DB-04 محترق ويخرج منه دخان.",
    category: "ELECTRICAL",
    priority: "CRITICAL",
    confidence: 0.86,
    form: { template: "FORM_ELECTRICAL_V1", fields: { panel_id: "DB-04", fault_type: "breaker trip" } },
    parts: [
      { search: "32A circuit breaker", category: "ELECTRICAL", quantity: 1, reason: "burnt" },
      { search: "cable lug 16mm", category: "ELECTRICAL", quantity: 4, reason: "terminals damaged" },
    ],
    source: "rules",
    ...over,
  };
}

export const fakeAi = {
  triageResult: triage(),
  async triage() {
    return this.triageResult;
  },
  async transcribe() {
    return { text: "", language: "auto", source: "off" };
  },
  async briefing() {
    return { text: "", source: "rules" };
  },
  diagnosis: null as unknown,
  async diagnose() {
    return this.diagnosis;
  },
  copilotCalls: null as unknown,
  async copilot() {
    if (!this.copilotCalls) throw new Error("AI down");
    return { calls: this.copilotCalls, source: "ai" };
  },
  async copilotAnswer() {
    return { text: "", source: "rules" };
  },
  async health() {
    return { ai: "rules", speech: "off" };
  },
};

/** Integration tests drive the twin by hand. */
process.env.SIMULATOR = "off";
process.env.DETECTOR = "off";

export async function bootApp(): Promise<{ app: INestApplication; prisma: PrismaService }> {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(AiClient).useValue(fakeAi).compile();
  const app = mod.createNestApplication();
  app.getHttpAdapter().getInstance().set("trust proxy", 1);
  await app.init();
  const prisma = app.get(PrismaService);
  await seed(prisma);
  return { app, prisma };
}
