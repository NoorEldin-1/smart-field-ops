import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { PrismaService } from "../src/prisma.service";
import { bootApp } from "./helpers";

let app: INestApplication;
let prisma: PrismaService;

beforeAll(async () => ({ app, prisma } = await bootApp()));
afterAll(() => app.close());

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

it("public form takes a photo, a video, a PDF and a voice note together", async () => {
  const { body } = await request(app.getHttpServer())
    .post("/public/reports")
    .field("site", "DAT")
    .field("text", "Water leaking from the ceiling")
    .attach("photo", png, { filename: "a.png", contentType: "image/png" })
    .attach("files", Buffer.from("fake mp4"), { filename: "clip.mp4", contentType: "video/mp4" })
    .attach("files", Buffer.from("%PDF-1.4"), { filename: "plan.pdf", contentType: "application/pdf" })
    .attach("audio", Buffer.from("fake m4a"), { filename: "note.m4a", contentType: "audio/mp4" })
    .expect(201);
  const t = await prisma.ticket.findUniqueOrThrow({ where: { code: body.code } });
  expect(t.photoUrl).toMatch(/\.png$/);
  expect(t.audioUrl).toMatch(/\.m4a$/);
  expect(t.attachments).toEqual([
    expect.objectContaining({ kind: "video", name: "clip.mp4" }),
    expect.objectContaining({ kind: "document", name: "plan.pdf" }),
  ]);
});

it("uses the first picture among the files when no photo field is sent", async () => {
  const { body } = await request(app.getHttpServer())
    .post("/public/reports")
    .field("site", "DAT")
    .attach("files", png, { filename: "only.png", contentType: "image/png" })
    .expect(201);
  const t = await prisma.ticket.findUniqueOrThrow({ where: { code: body.code } });
  expect(t.photoUrl).toMatch(/\.png$/);
  expect(t.attachments).toBeNull();
});

it("rejects files that are not media or PDF", async () => {
  await request(app.getHttpServer())
    .post("/public/reports")
    .field("site", "DAT")
    .field("text", "x")
    .attach("files", Buffer.from("MZ"), { filename: "run.exe", contentType: "application/x-msdownload" })
    .expect(400);
});
