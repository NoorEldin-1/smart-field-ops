import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { PrismaService } from "../src/prisma.service";
import { SimulatorService } from "../src/simulator/simulator.service";
import { bootApp } from "./helpers";

let app: INestApplication;
let prisma: PrismaService;
let sim: SimulatorService;

beforeAll(async () => {
  ({ app, prisma } = await bootApp());
  sim = app.get(SimulatorService);
  sim.invalidate();
});
afterAll(() => app.close());

const vibration = () => prisma.sensor.findFirstOrThrow({ where: { signal: "vibration", asset: { tag: "KDC-CH-01" } } });

it("a tick writes one reading per sensor through the ingest entrance", async () => {
  await sim.step(new Date());
  expect(await prisma.reading.count()).toBe(93);
});

it("Demo lab starts a fault, shows it running, and stops it", async () => {
  const http = request(app.getHttpServer());
  await http.post("/demo/faults").send({ assetTag: "KDC-CH-01", fault: "belt_slip", rampMinutes: 1 }).expect(400);
  const { body } = await http.post("/demo/faults").send({ assetTag: "KDC-CH-01", fault: "bearing_wear", rampMinutes: 1 }).expect(201);
  await sim.step(new Date(Date.now() + 90_000));
  expect((await vibration()).lastValue).toBeGreaterThan(7.1);
  const running = (await http.get("/demo/faults").expect(200)).body;
  expect(running).toHaveLength(1);
  expect(running[0]).toMatchObject({ fault: "bearing_wear", asset: { tag: "KDC-CH-01" } });
  await http.delete(`/demo/faults/${body.id}`).expect(204);
  await sim.step(new Date(Date.now() + 95_000));
  expect((await vibration()).lastValue).toBeLessThan(4.5);
});

it("heal-all ends every running fault", async () => {
  const http = request(app.getHttpServer());
  await http.post("/demo/stories/drain").send({ rampMinutes: 1 }).expect(201);
  await http.post("/demo/heal-all").expect(201);
  expect((await http.get("/demo/faults")).body).toHaveLength(0);
});

it("a night-waste story rewrites the meter's past nights", async () => {
  await request(app.getHttpServer()).post("/demo/stories/leak").send({}).expect(201);
  const flow = await prisma.sensor.findFirstOrThrow({ where: { signal: "flow", asset: { tag: "DRC-WM-01" } } });
  const aggs = await prisma.readingAgg5m.count({ where: { sensorId: flow.id } });
  expect(aggs).toBeGreaterThan(800);
  await request(app.getHttpServer()).post("/demo/heal-all").expect(201);
});

it("scenarios: a spoken report becomes a ticket, a machine scenario sets the autonomy", async () => {
  const http = request(app.getHttpServer());
  const r = (await http.post("/demo/scenario/urdu-breaker").expect(201)).body;
  expect(r.open).toMatch(/^\/tickets\?ticket=TKT-/);
  const t = await prisma.ticket.findUniqueOrThrow({ where: { code: r.ticket } });
  expect(t.category).toBe("ELECTRICAL");
  const d = (await http.post("/demo/scenario/drain-autopilot").expect(201)).body;
  expect(d).toMatchObject({ open: "/alerts", assets: ["KDC-CRAC-01"] });
  expect((await prisma.setting.findUniqueOrThrow({ where: { key: "autonomy.level" } })).value).toBe("AUTOPILOT");
  const w = (await http.post("/demo/scenario/night-waste").expect(201)).body;
  expect(w.assets).toEqual(["DRC-WM-01", "RHQ-PM-L5"]);
  await http.post("/demo/scenario/nope").expect(404);
  await http.post("/demo/heal-all").expect(201);
  await prisma.setting.update({ where: { key: "autonomy.level" }, data: { value: "ASSISTED" } });
});

it("every demo route is hidden when DEMO_MODE=false", async () => {
  process.env.DEMO_MODE = "false";
  try {
    const http = request(app.getHttpServer());
    await http.get("/demo/faults").expect(404);
    await http.post("/demo/faults").send({ assetTag: "KDC-CH-01", fault: "bearing_wear", rampMinutes: 1 }).expect(404);
    await http.post("/demo/heal-all").expect(404);
    await http.post("/demo/reset").expect(404);
    await http.get("/demo/catalog").expect(404);
    await http.post("/demo/scenario/urdu-breaker").expect(404);
    await http.post("/demo/stories/bearing").expect(404);
  } finally {
    delete process.env.DEMO_MODE;
  }
});
