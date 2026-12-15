import { BadRequestException } from "@nestjs/common";
import { PredictedPart, PRIORITIES, TICKET_STATUSES, TRADES } from "@sfo/shared";
import { z } from "zod";

/** Every request body goes through a zod schema; the first problem becomes a 400. */
export function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const p = schema.safeParse(body ?? {});
  if (!p.success) throw new BadRequestException(p.error.issues[0]?.message ?? "Invalid body");
  return p.data;
}

export const Name = z.string().trim().max(80);
export const By = z.object({ by: Name.optional() });

export const Transition = z.object({ to: z.enum(TICKET_STATUSES), by: Name.optional() });

const FieldValue = z.union([z.string().max(2000), z.boolean(), z.array(z.string().max(200)).max(50)]);
export const Correction = z.object({
  by: Name.min(1, "Your name is required"),
  category: z.enum(TRADES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  fields: z.record(z.string().max(80), FieldValue).optional(),
  parts: z.array(PredictedPart).max(20).optional(),
  approve: z.boolean().optional(),
});

export const Story = z.object({ rampMinutes: z.union([z.literal(1), z.literal(10), z.literal(60)]).optional(), by: Name.optional() });
