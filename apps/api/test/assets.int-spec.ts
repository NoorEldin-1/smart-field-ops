import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { IngestService } from "../src/assets/ingest.service";
import { RetentionJob } from "../src/assets/retention.job";
import { PrismaService } from "../src/prisma.service";
import { bootApp } from "./helpers";

let app: INestApplication;
let prisma: PrismaService;

beforeAll(async () => {
  process.env.INGEST_API_KEY = "test-key";
  ({ app, prisma } = await bootApp());
});
afterAll(() => app.close());

const sensorOf = (tag: string, signal: string) =>
  prisma.sensor.findFirstOrThrow({ where: { signal, asset: { tag } } });

it("stores out-of-range readings with quality BAD and keeps the last value", async () => {
  const s = await sensorOf("KDC-CH-01", "vibration");
  const ingest = app.get(IngestService);
  await ingest.ingest([
    { sensorId: s.id, at: new Date(Date.now() - 5000), value: 2.1 },
    { sensorId: s.id, at: new Date(), value: 999 },
  ]);
  const rows = await prisma.reading.findMany({ where: { sensorId: s.id }, orderBy: { at: "asc" } });
  expect(rows.map((r) => r.quality)).toEqual(["GOOD", "BAD"]);
  expect((await sensorOf("KDC-CH-01", "vibration")).lastValue).toBe(999);
});

it("device entrance needs the API key", async () => {
  const s = await sensorOf("DRC-WM-01", "flow");
  await request(app.getHttpServer()).post("/ingest").send({ readings: [{ sensorId: s.id, value: 1 }] }).expect(401);
  await request(app.getHttpServer())
    .post("/ingest")
    .set("x-api-key", "test-key")
    .send({ readings: [{ sensorId: s.id, value: 1.5 }] })
    .expect(201)
    .expect(({ body }) => expect(body).toEqual({ stored: 1, unknown: 0 }));
});

it("limits editor rejects warning above critical and can go back to defaults", async () => {
  const s = await sensorOf("KDC-CH-01", "vibration");
  const http = request(app.getHttpServer());
  await http.patch(`/sensors/${s.id}/limits`).send({ warnHigh: 8 }).expect(400);
  await http.patch(`/sensors/${s.id}/limits`).send({ warnHigh: 5 }).expect(200);
  expect((await sensorOf("KDC-CH-01", "vibration")).warnHigh).toBe(5);
  await http.patch(`/sensors/${s.id}/limits`).send({ reset: true }).expect(200);
  expect((await sensorOf("KDC-CH-01", "vibration")).warnHigh).toBe(4.5);
});

it("retention keeps 6 h of raw readings and 30 days of 5-minute summaries", async () => {
  const s = await sensorOf("RHQ-PM-L5", "power");
  const now = new Date();
  const h = 3_600_000;
  // Both recent readings sit at the start of one 5-minute bucket, so they always aggregate together.
  const bucket = Math.floor((now.getTime() - 10 * 60_000) / 300_000) * 300_000;
  await prisma.reading.createMany({
    data: [
      { sensorId: s.id, at: new Date(now.getTime() - 7 * h), value: 50 },
      { sensorId: s.id, at: new Date(bucket + 1000), value: 60 },
      { sensorId: s.id, at: new Date(bucket + 6000), value: 70 },
    ],
  });
  await prisma.readingAgg5m.createMany({
    data: [
      { sensorId: s.id, bucket: new Date(now.getTime() - 31 * 24 * h), avg: 1, min: 1, max: 1, n: 1 },
      { sensorId: s.id, bucket: new Date(now.getTime() - 29 * 24 * h), avg: 1, min: 1, max: 1, n: 1 },
    ],
  });
  await app.get(RetentionJob).run(now);
  const raw = await prisma.reading.findMany({ where: { sensorId: s.id } });
  expect(raw.map((r) => r.value).sort()).toEqual([60, 70]);
  const aggs = await prisma.readingAgg5m.findMany({ where: { sensorId: s.id }, orderBy: { bucket: "asc" } });
  expect(aggs).toHaveLength(2);
  expect(aggs[1]).toMatchObject({ avg: 65, min: 60, max: 70, n: 2 });
});

it("lists assets with sensors and serves readings for a range", async () => {
  const http = request(app.getHttpServer());
  const { body } = await http.get("/assets").expect(200);
  expect(body).toHaveLength(20);
  const ch = body.find((a: { tag: string }) => a.tag === "KDC-CH-01");
  expect(ch.sensors).toHaveLength(6);
  await http.get("/assets/KDC-CH-01/readings?signal=vibration&range=1h").expect(200);
  await http.get("/assets/KDC-CH-01/readings?signal=vibration&range=2y").expect(400);
});
