import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { PrismaService } from "../src/prisma.service";
import { bootApp, fakeAi } from "./helpers";

let app: INestApplication;
let prisma: PrismaService;
const http = () => request(app.getHttpServer());

beforeAll(async () => {
  ({ app, prisma } = await bootApp());
});
afterAll(() => {
  fakeAi.copilotCalls = null;
  return app.close();
});

async function newTicket() {
  const res = await http().post("/reports").field("site", "DAT").field("text", "breaker burnt").expect(201);
  return res.body.code as string;
}

it("answers from the tools with a rule answer when the model is off", async () => {
  await newTicket();
  fakeAi.copilotCalls = [{ name: "sla_risk", args: {} }, { name: "stock", args: {} }];
  const res = await http().post("/copilot").send({ message: "What is at risk?" }).expect(201);
  expect(res.body.source).toBe("rules");
  expect(res.body.calls.map((c: { tool: string }) => c.tool)).toEqual(["sla_risk", "stock"]);
  expect(res.body.text).toMatch(/minutes left/);
  expect(res.body.suggestions.length).toBeGreaterThan(0);
});

it("falls back to a safe plan when the planner is down", async () => {
  fakeAi.copilotCalls = null;
  const res = await http().post("/copilot").send({ message: "anything", lang: "ar" }).expect(201);
  expect(res.body.planner).toBe("rules");
  expect(res.body.calls.length).toBeGreaterThan(0);
});

it("drops unknown tools and arguments", async () => {
  fakeAi.copilotCalls = [{ name: "drop_tables", args: {} }, { name: "asset_health", args: { asset: "KDC-CH-01", sql: "x" } }];
  const res = await http().post("/copilot").send({ message: "how is KDC-CH-01" }).expect(201);
  expect(res.body.calls).toHaveLength(1);
  expect(res.body.calls[0].args).toEqual({ asset: "KDC-CH-01" });
  expect(res.body.calls[0].result.tag).toBe("KDC-CH-01");
});

it("reassigns only after confirmation and logs who asked", async () => {
  const code = await newTicket();
  const before = await prisma.ticket.findUniqueOrThrow({ where: { code } });
  fakeAi.copilotCalls = [{ name: "reassign_ticket", args: { code } }];
  const res = await http().post("/copilot").send({ message: `reassign ${code}` }).expect(201);
  expect(res.body.actions).toHaveLength(1);
  expect((await prisma.ticket.findUniqueOrThrow({ where: { code } })).technicianId).toBe(before.technicianId);

  await http().post(`/copilot/confirm/${res.body.actions[0].id}`).send({ by: "Huda" }).expect(201);
  const after = await prisma.ticket.findUniqueOrThrow({ where: { code }, include: { events: true } });
  expect(after.technicianId).not.toBe(before.technicianId);
  expect(after.events.find((e) => e.type === "reassigned")?.actor).toBe("Ask Field-Ops · Huda");
  await http().post(`/copilot/confirm/${res.body.actions[0].id}`).send({}).expect(404);
});

it("says the ticket is already with that technician instead of 'nobody available'", async () => {
  const code = await newTicket();
  const t = await prisma.ticket.findUniqueOrThrow({ where: { code }, include: { technician: true } });
  fakeAi.copilotCalls = [{ name: "reassign_ticket", args: { code, technician: t.technician!.name } }];
  const res = await http().post("/copilot").send({ message: `move ${code} to ${t.technician!.name}` }).expect(201);
  expect(res.body.actions).toHaveLength(0);
  expect(res.body.calls[0].result.error).toMatch(/already assigned/);
});

it("rejects bad input", async () => {
  await http().post("/copilot").send({ message: "" }).expect(400);
  await http().post("/copilot/confirm/nope").send({}).expect(404);
});

it("adds alerts and waste to the briefing facts", async () => {
  const res = await http().get("/briefing").expect(200);
  expect(res.body.facts).toHaveProperty("openAlerts");
  expect(res.body.facts).toHaveProperty("wasteSarPerDay");
});
