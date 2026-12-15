import { PrismaClient } from "@prisma/client";
import { seed } from "./seed-data";

const prisma = new PrismaClient();
seed(prisma)
  .then(() => console.log("seeded"))
  .finally(() => prisma.$disconnect());
