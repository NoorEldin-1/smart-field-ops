import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { AlertsService } from "../src/alerts/alerts.service";
import { DetectorService } from "../src/detector/detector.service";
import { PrismaService } from "../src/prisma.service";
import { SimulatorService } from "../src/simulator/simulator.service";
import { bootApp } from "./helpers";

let app: INestApplication;
let prisma: PrismaService;
let sim: SimulatorService;
let detector: DetectorService;
let clock = Date.now();

/** Feeds the twin every 5 s up to `to` and runs the detector at the end. */
async function advance(ms: number) {
  const to = clock + ms;
  for (let t = clock + 5000; t <= to; t += 5000) await sim.step(new Date(t));
  clock = to;
  await detector.run(new Date(clock));
}

async function startFault(tag: string, fault: string, agoMinutes = 10) {
  const f = await sim.startFault(tag, fault, 1, "Test");
  await prisma.demoFault.update({ where: { id: f.id }, data: { startedAt: new Date(clock - agoMinutes * 60_000) } });
  sim.invalidate();
  return f;
}

const alertOf = (tag: string, kind = "MACHINE") =>
  prisma.alert.findFirst({ where: { asset: { tag }, kind: kind as "MACHINE" }, orderBy: { openedAt: "desc" } });

async function settled(code: string, state?: string) {
  for (let i = 0; i < 100; i++) {
    const a = await prisma.alert.findUniqueOrThrow({ where: { code } });
    if (state ? a.state === state : a.diagnosis && (a.workOrder || a.kind === "SENSOR")) return a;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`alert ${code} never settled`);
}

beforeAll(async () => {
  ({ app, prisma } = await bootApp());
  sim = app.get(SimulatorService);
  detector = app.get(DetectorService);
  sim.invalidate();
  detector.invalidate();
  await sim.backfill(new Date(clock - 24 * 3_600_000), new Date(clock));
  await advance(150_000);
}, 120_000);
afterAll(() => app.close());

it("a healthy fleet raises no alerts", async () => {
  expect(await prisma.alert.count()).toBe(0);
  const assets = await prisma.asset.findMany();
  expect(assets.every((a) => a.healthState === "NORMAL")).toBe(true);
});

it("bearing wear on the data-center chiller: CRITICAL alert, rules diagnosis, prepared work order, approve → ticket with 2 bearings", async () => {
  await startFault("KDC-CH-01", "bearing_wear");
  await advance(150_000);
  const a = (await alertOf("KDC-CH-01"))!;
  expect(a).toMatchObject({ kind: "MACHINE", state: "OPEN", severity: "CRITICAL", pattern: "bearing_wear" });
  const s = await settled(a.code);
  expect(s.diagnosis).toMatchObject({ source: "rules", causes: ["bearing_wear"] });

  const http = request(app.getHttpServer());
  const { body } = await http.post(`/alerts/${a.code}/approve`).send({ by: "Supervisor" }).expect(201);
  expect(body.state).toBe("TICKETED");
  const t = await prisma.ticket.findUniqueOrThrow({
    where: { code: body.ticket.code },
    include: { parts: { include: { part: true } }, technician: { include: { site: true } } },
  });
  expect(t).toMatchObject({ source: "SENSOR", priority: "CRITICAL", category: "HVAC", reporterName: "Sensor monitoring · KDC-CH-01" });
  expect(t.slaDueAt.getTime() - t.createdAt.getTime()).toBe(30 * 60_000);
  expect(t.technician?.site.code).toBe("KDC");
  const bearing = t.parts.find((p) => p.part?.sku === "HV-BRG-6309")!;
  expect(bearing).toMatchObject({ qty: 2, reserved: 2, status: "IN_STOCK" });
  expect(t.parts.find((p) => p.part?.sku === "HV-GRS-EP2")).toMatchObject({ reserved: 1 });
});

it("one active alert per asset and kind; repeats bump timesSeen; an active alert never gets milder", async () => {
  const before = (await alertOf("KDC-CH-01"))!;
  await advance(10_000);
  const after = (await alertOf("KDC-CH-01"))!;
  expect(after.id).toBe(before.id);
  expect(after.timesSeen).toBeGreaterThan(before.timesSeen);
  expect(await prisma.alert.count({ where: { asset: { tag: "KDC-CH-01" }, kind: "MACHINE" } })).toBe(1);
  expect(after.severity).toBe("CRITICAL");
});

it("resolving the work order resolves the alert and heals the machine", async () => {
  const a = (await alertOf("KDC-CH-01"))!;
  const t = await prisma.ticket.findUniqueOrThrow({ where: { id: a.ticketId! } });
  await request(app.getHttpServer()).post(`/tickets/${t.code}/transition`).send({ to: "RESOLVED", by: "Tech" }).expect(201);
  await new Promise((r) => setTimeout(r, 300));
  expect((await prisma.alert.findUniqueOrThrow({ where: { id: a.id } })).state).toBe("RESOLVED");
  expect(await prisma.demoFault.count({ where: { asset: { tag: "KDC-CH-01" }, endedAt: null } })).toBe(0);
  await request(app.getHttpServer())
    .post(`/tickets/${t.code}/feedback`)
    .send({ outcome: "CONFIRMED", note: "Bearings were worn", by: "Imran" })
    .expect(201);
  expect(await prisma.feedback.findUnique({ where: { ticketId: t.id } })).toMatchObject({ outcome: "CONFIRMED" });
});

it("clears after 10 minutes without the finding; missing data never clears it", async () => {
  const f = await startFault("DAT-AHU-01", "clogged_filter");
  await advance(150_000);
  const a = (await alertOf("DAT-AHU-01"))!;
  expect(a.state).toBe("OPEN");
  await sim.stopFault(f.id);
  // The filter signal goes silent (no data): the alert must stay.
  const filter = await prisma.sensor.findFirstOrThrow({ where: { signal: "filter_dp", asset: { tag: "DAT-AHU-01" } } });
  await prisma.reading.deleteMany({ where: { sensorId: filter.id, at: { gt: new Date(clock) } } });
  clock += 11 * 60_000;
  await prisma.sensor.update({ where: { id: filter.id }, data: { lastAt: new Date(clock - 5 * 60_000) } });
  await detector.run(new Date(clock));
  expect((await prisma.alert.findUniqueOrThrow({ where: { id: a.id } })).state).not.toBe("CLEARED");
  // Data back and healthy for 10+ minutes: cleared.
  await advance(150_000);
  clock += 11 * 60_000;
  await advance(150_000);
  expect((await prisma.alert.findUniqueOrThrow({ where: { id: a.id } })).state).toBe("CLEARED");
});

it("dismiss needs name and reason and silences the finding for 6 hours", async () => {
  await startFault("RHT-AHU-02", "belt_slip");
  await advance(150_000);
  const a = (await alertOf("RHT-AHU-02"))!;
  const http = request(app.getHttpServer());
  await http.post(`/alerts/${a.code}/dismiss`).send({ by: "Supervisor" }).expect(400);
  await http.post(`/alerts/${a.code}/dismiss`).send({ by: "Supervisor", reason: "Belt replaced this morning" }).expect(201);
  await advance(20_000);
  expect(await prisma.alert.count({ where: { asset: { tag: "RHT-AHU-02" }, state: { in: ["OPEN", "ACKNOWLEDGED"] } } })).toBe(0);
  await app.get(SimulatorService).healAll();
});

it("sensor alerts never become work orders", async () => {
  await startFault("RHT-CH-01", "stuck_sensor");
  await advance(150_000);
  const a = (await alertOf("RHT-CH-01", "SENSOR"))!;
  expect(a).toMatchObject({ kind: "SENSOR", severity: "LOW" });
  await request(app.getHttpServer()).post(`/alerts/${a.code}/approve`).send({}).expect(400);
  expect(await alertOf("RHT-CH-01")).toBeNull(); // no machine alarm from a broken sensor
  await app.get(SimulatorService).healAll();
});

it("Autopilot dispatches a blocked drain with no click; waste waits for a person", async () => {
  const http = request(app.getHttpServer());
  await http.patch("/settings/autonomy").send({ level: "AUTOPILOT" }).expect(200);
  await startFault("KDC-CRAC-01", "drain_blocked");
  await advance(150_000);
  const a = (await alertOf("KDC-CRAC-01"))!;
  const s = await settled(a.code, "TICKETED");
  expect(s.state).toBe("TICKETED");
  // The event is written just after the state changes, so wait for it as well.
  let dispatched = null as { actor: string } | null;
  for (let i = 0; i < 50 && !dispatched; i++) {
    dispatched = await prisma.alertEvent.findFirst({ where: { alertId: a.id, type: "dispatched_autopilot" } });
    if (!dispatched) await new Promise((r) => setTimeout(r, 100));
  }
  expect(dispatched?.actor).toBe("Autopilot");

  await http.post("/demo/stories/leak").send({}).expect(201);
  detector.refreshWaste();
  await advance(10_000);
  const w = (await alertOf("DRC-WM-01", "WASTE"))!;
  expect(w).toMatchObject({ kind: "WASTE", severity: "MEDIUM", pattern: "hidden_leak" });
  const ws = await settled(w.code);
  expect(ws.state).toBe("OPEN");
  const detail = (await http.get(`/alerts/${w.code}`).expect(200)).body;
  expect(detail.action).toBe("approve");
  expect(detail.facts.m3PerDay).toBeGreaterThan(0);
  await http.patch("/settings/autonomy").send({ level: "ASSISTED" }).expect(200);
});

it("alert detail shows the pipeline from sensor to technician and the frozen evidence", async () => {
  const a = (await prisma.alert.findFirstOrThrow({ where: { asset: { tag: "KDC-CRAC-01" } } }))!;
  const { body } = await request(app.getHttpServer()).get(`/alerts/${a.code}`).expect(200);
  expect(body.pipeline.map((p: { step: string }) => p.step)).toEqual(["detected", "diagnosed", "parts", "work_order", "dispatched", "resolved"]);
  expect(body.pipeline[3].seconds).not.toBeNull();
  expect(Object.keys(body.evidence)).toContain("drain_pan");
  expect(body.timeline[0]).toMatchObject({ type: "opened", actor: "Detector" });
});
