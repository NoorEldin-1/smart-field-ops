import { INestApplication } from "@nestjs/common";
import { PrismaService } from "../src/prisma.service";
import { freeStock, StorehouseService } from "../src/storehouse/storehouse.service";
import { TicketsService } from "../src/tickets/tickets.service";
import { bootApp, triage } from "./helpers";

let app: INestApplication;
let prisma: PrismaService;
let tickets: TicketsService;
let store: StorehouseService;
let siteId: string;

beforeAll(async () => {
  ({ app, prisma } = await bootApp());
  tickets = app.get(TicketsService);
  store = app.get(StorehouseService);
});
beforeEach(async () => {
  const { seed } = await import("../prisma/seed-data");
  await seed(prisma);
  siteId = (await prisma.site.findUniqueOrThrow({ where: { code: "DAT" } })).id;
});
afterAll(() => app.close());

const create = (over = {}) =>
  tickets.createFromTriage({ triage: triage(over), siteId, reporterName: "Test", source: "PERSON", originalText: "x", triageMs: 1000 });

describe("storehouse", () => {
  it("reserves free stock only and drafts a purchase line for the rest", async () => {
    const t = await create();
    const lug = t.parts.find((p) => p.sku === "EL-LUG-16")!;
    expect(lug).toMatchObject({ qty: 4, reserved: 2, status: "PARTIAL" });
    expect(t.parts.find((p) => p.sku === "EL-BRK-32A")).toMatchObject({ reserved: 1, status: "IN_STOCK" });
    const pr = await prisma.purchaseRequest.findFirstOrThrow({ include: { lines: true } });
    expect(pr.code).toMatch(/^PR-\d{4}-001$/);
    expect(pr.lines).toEqual([expect.objectContaining({ qty: 2, inCatalogue: true })]);
  });

  it("two tickets cannot claim the same last unit", async () => {
    const part = await prisma.part.update({ where: { sku: "PL-CLP-50" }, data: { onShelf: 1 } });
    const one = { parts: [{ search: "pipe repair clamp 50mm", category: "PLUMBING" as const, quantity: 1, reason: "" }], category: "PLUMBING" as const, form: { template: "FORM_PLUMBING_V1" as const, fields: {} } };
    await Promise.all([create(one), create(one), create(one)]);
    const agg = await prisma.reservation.aggregate({ where: { partId: part.id, state: "RESERVED" }, _sum: { qty: true } });
    expect(agg._sum.qty).toBe(1);
    expect(await freeStock(prisma, part.id)).toBe(0);
  });

  it("expired OPEN holds return to free stock; PARTS_READY holds do not expire", async () => {
    const a = await create();
    const b = await create({ parts: [{ search: "32A circuit breaker", category: "ELECTRICAL", quantity: 1, reason: "" }] });
    await tickets.transition(b.code, "PARTS_READY", "Store");
    const later = new Date(Date.now() + 25 * 3_600_000);
    const released = await store.releaseExpired(later);
    expect(released).toBe(2);
    const aHolds = await prisma.reservation.findMany({ where: { ticket: { code: a.code } } });
    expect(aHolds.every((h) => h.state === "RELEASED")).toBe(true);
    const bHolds = await prisma.reservation.findMany({ where: { ticket: { code: b.code } } });
    expect(bHolds.every((h) => h.state === "RESERVED" && h.expiresAt === null)).toBe(true);
  });
});
