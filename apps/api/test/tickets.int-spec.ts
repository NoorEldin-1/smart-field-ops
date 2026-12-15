import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { firstValueFrom, take, toArray } from "rxjs";
import { EventsService } from "../src/events/events.service";
import { PrismaService } from "../src/prisma.service";
import { RateLimitGuard } from "../src/public-intake/rate-limit.guard";
import { TicketsService } from "../src/tickets/tickets.service";
import { SlaEscalationJob } from "../src/tickets/sla-escalation.job";
import { bootApp, fakeAi, triage } from "./helpers";

let app: INestApplication;
let prisma: PrismaService;
let tickets: TicketsService;

beforeAll(async () => {
  ({ app, prisma } = await bootApp());
  tickets = app.get(TicketsService);
});
beforeEach(async () => {
  const { seed } = await import("../prisma/seed-data");
  await seed(prisma);
  fakeAi.triageResult = triage();
});
afterAll(() => app.close());

const http = () => request(app.getHttpServer());

describe("tickets", () => {
  it("creates a ticket from a report with SLA, technician, holds and messages", async () => {
    const res = await http().post("/reports").field("site", "DAT").field("text", "breaker burnt").expect(201);
    expect(res.body.code).toMatch(/^TKT-\d{4}-001$/);
    expect(res.body.technician.name).toBe("Faisal Al-Harbi");
    const due = new Date(res.body.slaDueAt).getTime() - new Date(res.body.createdAt).getTime();
    expect(due).toBe(30 * 60_000);
    const roles = res.body.messages.map((m: { role: string }) => m.role).sort();
    expect(roles).toEqual(["Procurement", "Storekeeper", "Technician"]);
  });

  it("confidence below 0.6 flags needsReview", async () => {
    fakeAi.triageResult = triage({ confidence: 0.5 });
    const res = await http().post("/reports").field("site", "DAT").field("text", "something").expect(201);
    expect(res.body.needsReview).toBe(true);
  });

  it("resolving consumes reservations and deducts stock", async () => {
    const { body } = await http().post("/reports").field("site", "DAT").field("text", "x").expect(201);
    const before = await prisma.part.findUniqueOrThrow({ where: { sku: "EL-BRK-32A" } });
    await http().post(`/tickets/${body.code}/transition`).send({ to: "IN_PROGRESS", by: "Sup" }).expect(201);
    const mid = await prisma.ticket.findUniqueOrThrow({ where: { code: body.code } });
    expect(mid.respondedAt).not.toBeNull();
    await http().post(`/tickets/${body.code}/transition`).send({ to: "RESOLVED", by: "Sup" }).expect(201);
    const after = await prisma.part.findUniqueOrThrow({ where: { sku: "EL-BRK-32A" } });
    expect(after.onShelf).toBe(before.onShelf - 1);
    await http().post(`/tickets/${body.code}/transition`).send({ to: "OPEN", by: "Sup" }).expect(400);
  });

  it("records corrections with before and after", async () => {
    const { body } = await http().post("/reports").field("site", "DAT").field("text", "x").expect(201);
    const res = await http().patch(`/tickets/${body.code}/correction`).send({ by: "Noor", priority: "HIGH" }).expect(200);
    expect(res.body.priority).toBe("HIGH");
    const ev = res.body.events.find((e: { type: string }) => e.type === "corrected");
    expect(ev.data).toEqual({ before: { priority: "CRITICAL" }, after: { priority: "HIGH" } });
  });

  it("nobody available notifies the duty supervisor", async () => {
    await prisma.technician.updateMany({ data: { available: false } });
    const { body } = await http().post("/reports").field("site", "DAT").field("text", "x").expect(201);
    expect(body.technician).toBeNull();
    expect(body.messages.some((m: { role: string }) => m.role === "Duty supervisor")).toBe(true);
  });

  it("escalates at 50% and 100% of the window, once each", async () => {
    const { body } = await http().post("/reports").field("site", "DAT").field("text", "x").expect(201);
    const job = app.get(SlaEscalationJob);
    const created = new Date(body.createdAt).getTime();
    await job.run(new Date(created + 16 * 60_000));
    await job.run(new Date(created + 17 * 60_000));
    await job.run(new Date(created + 31 * 60_000));
    const msgs = await prisma.dispatchMessage.findMany({ where: { ticket: { code: body.code }, role: { in: ["Supervisor", "Duty manager"] } } });
    expect(msgs.map((m) => m.role).sort()).toEqual(["Duty manager", "Supervisor"]);
  });

  it("emits ticket.created on the live stream", async () => {
    const events = app.get(EventsService);
    const got = firstValueFrom(events.stream.pipe(take(1), toArray()));
    await http().post("/reports").field("site", "DAT").field("text", "x").expect(201);
    expect((await got)[0].type).toBe("ticket.created");
  });
});

describe("public intake", () => {
  it("public track hides phone numbers and stock", async () => {
    const { body } = await http().post("/public/reports").field("site", "dat").field("text", "x").field("phone", "+966500000000").expect(201);
    const res = await http().get(`/public/track/${body.trackingToken}`).expect(200);
    const text = JSON.stringify(res.body);
    expect(text).not.toContain("+966");
    expect(text).not.toContain("EL-BRK");
    expect(res.body.technician).toBe("Faisal");
  });

  it("rate limit returns 429 on the 6th request", async () => {
    RateLimitGuard.limit = 5;
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) {
      const r = await http().post("/public/reports").set("X-Forwarded-For", "10.9.9.9").field("site", "DAT").field("text", "x");
      codes.push(r.status);
    }
    expect(codes.slice(0, 5).every((c) => c === 201)).toBe(true);
    expect(codes[5]).toBe(429);
  });

  it("rejects files that are not images or audio", async () => {
    await http().post("/public/reports").set("X-Forwarded-For", "10.9.9.8").field("site", "DAT").attach("photo", Buffer.from("x"), { filename: "a.exe", contentType: "application/x-msdownload" }).expect(400);
  });
});
