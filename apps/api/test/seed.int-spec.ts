import { PrismaClient } from "@prisma/client";
import { seed } from "../prisma/seed-data";

const prisma = new PrismaClient();
afterAll(() => prisma.$disconnect());

it("seeds the demo catalogue", async () => {
  await seed(prisma);
  expect(await prisma.site.count()).toBe(5);
  expect(await prisma.technician.count()).toBe(10);
  expect(await prisma.part.count()).toBe(36);
  expect(await prisma.asset.count()).toBe(20);
  expect(await prisma.sensor.count()).toBe(93);
  expect(await prisma.setting.findUnique({ where: { key: "sla.CRITICAL.minutes" } })).toMatchObject({ value: 30 });
});
