import type { Tx } from "../prisma.service";

/** Atomic yearly counter: TKT-2026-001, PR-2026-001, ALR-2026-001. */
export async function nextCode(tx: Tx, prefix: "TKT" | "PR" | "ALR", now = new Date()): Promise<string> {
  const year = now.getUTCFullYear();
  const key = `${prefix}-${year}`;
  const rows = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO "Counter" ("key", "value") VALUES (${key}, 1)
    ON CONFLICT ("key") DO UPDATE SET "value" = "Counter"."value" + 1
    RETURNING "value"`;
  return `${key}-${String(rows[0].value).padStart(3, "0")}`;
}
