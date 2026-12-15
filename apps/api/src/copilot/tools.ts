import { BadRequestException, NotFoundException } from "@nestjs/common";
import { Trade } from "@sfo/shared";
import { selectTechnician } from "../dispatch/select-technician";
import type { PrismaService } from "../prisma.service";
import { freeStock } from "../storehouse/storehouse.service";
import { ACTIVE } from "../alerts/alerts.service";

export const ACTIVE_TICKETS = ["OPEN", "PARTS_READY", "IN_PROGRESS"] as const;

export interface ToolSpec {
  name: string;
  description: string;
  args: string[];
  action?: boolean;
}

/** What the planner may call. Actions only prepare a proposal; nothing changes until a person confirms. */
export const TOOLS: ToolSpec[] = [
  { name: "list_tickets", description: "Active tickets with priority, status and technician", args: [] },
  { name: "sla_risk", description: "Tickets closest to or past their response deadline", args: [] },
  { name: "ticket", description: "One ticket in detail", args: ["code"] },
  { name: "stock", description: "Parts low on free stock, or one part by name", args: ["part"] },
  { name: "technician_load", description: "Active tickets per technician", args: [] },
  { name: "asset_health", description: "Health score, drivers and open alerts of an asset by tag or name", args: ["asset"] },
  { name: "alert_evidence", description: "Open alerts with their facts", args: [] },
  { name: "night_waste", description: "Water and power wasted at night, priced with the tariffs", args: [] },
  { name: "reassign_ticket", description: "Propose moving a ticket to another technician", args: ["code", "technician"], action: true },
  { name: "draft_purchase", description: "Propose a purchase request for parts short on stock", args: ["part"], action: true },
];

export type ToolArgs = Record<string, string>;
type Db = PrismaService;
const minutesLeft = (d: Date, now: Date) => Math.round((d.getTime() - now.getTime()) / 60_000);

async function openCounts(db: Db) {
  const rows = await db.ticket.groupBy({ by: ["technicianId"], where: { status: { in: [...ACTIVE_TICKETS] } }, _count: true });
  return new Map(rows.filter((r) => r.technicianId).map((r) => [r.technicianId as string, r._count]));
}

async function findAsset(db: Db, q: string) {
  const query = q.trim();
  if (!query) return null;
  const byTag = await db.asset.findUnique({ where: { tag: query.toUpperCase() } });
  if (byTag) return byTag;
  const list = await db.asset.findMany({
    where: { OR: [{ nameEn: { contains: query, mode: "insensitive" } }, { nameAr: { contains: query } }] },
    orderBy: { healthScore: "asc" },
  });
  return list[0] ?? null;
}

export async function lowStock(db: Db, part?: string) {
  const parts = await db.part.findMany({
    where: part ? { OR: [{ nameEn: { contains: part, mode: "insensitive" } }, { nameAr: { contains: part } }, { sku: part.toUpperCase() }] } : {},
    orderBy: { sku: "asc" },
  });
  const out = [];
  for (const p of parts) {
    const free = await freeStock(db, p.id);
    if (part || free <= 2) out.push({ sku: p.sku, name: p.nameEn, nameAr: p.nameAr, onShelf: p.onShelf, free, location: p.location });
  }
  return out.slice(0, 8);
}

/** Read-only tools. Each returns plain facts the answer may quote. */
export async function runTool(db: Db, tariffs: { kwh: number; m3: number }, name: string, args: ToolArgs, now = new Date()): Promise<object> {
  switch (name) {
    case "list_tickets": {
      const where = { status: { in: [...ACTIVE_TICKETS] } };
      const [t, total] = await Promise.all([
        db.ticket.findMany({ where, include: { technician: true, site: true }, orderBy: [{ slaDueAt: "asc" }], take: 8 }),
        db.ticket.count({ where }),
      ]);
      return {
        total,
        tickets: t.map((x) => ({ code: x.code, priority: x.priority, status: x.status, site: x.site.nameEn, technician: x.technician?.name ?? null })),
      };
    }
    case "sla_risk": {
      const waiting = { status: { in: [...ACTIVE_TICKETS] }, respondedAt: null };
      const [t, late] = await Promise.all([
        db.ticket.findMany({ where: { ...waiting, slaDueAt: { gt: now } }, include: { site: true, technician: true }, orderBy: { slaDueAt: "asc" }, take: 5 }),
        db.ticket.count({ where: { ...waiting, slaDueAt: { lte: now } } }),
      ]);
      return {
        late,
        atRisk: t.map((x) => ({ code: x.code, priority: x.priority, site: x.site.nameEn, siteAr: x.site.nameAr, minutesLeft: minutesLeft(x.slaDueAt, now), technician: x.technician?.name ?? null })),
      };
    }
    case "ticket": {
      const x = await db.ticket.findUnique({
        where: { code: (args.code ?? "").toUpperCase() },
        include: { site: true, technician: true, parts: { include: { part: true } } },
      });
      if (!x) return { error: `No ticket ${args.code ?? ""}` };
      return {
        code: x.code, status: x.status, priority: x.priority, category: x.category, site: x.site.nameEn,
        technician: x.technician?.name ?? null, minutesLeft: minutesLeft(x.slaDueAt, now), title: x.titleEn,
        parts: x.parts.map((p) => ({ name: p.part?.nameEn ?? p.search, qty: p.qty, reserved: p.reserved })),
      };
    }
    case "stock":
      return { parts: await lowStock(db, args.part) };
    case "technician_load": {
      const [techs, counts] = await Promise.all([db.technician.findMany({ orderBy: { name: "asc" } }), openCounts(db)]);
      return {
        technicians: techs
          .map((t) => ({ name: t.name, trade: t.trade, available: t.available, active: counts.get(t.id) ?? 0 }))
          .sort((a, b) => b.active - a.active)
          .slice(0, 10),
      };
    }
    case "asset_health": {
      const a = await findAsset(db, args.asset ?? "");
      if (!a) return { error: `No asset matches "${args.asset ?? ""}"` };
      const alerts = await db.alert.findMany({ where: { assetId: a.id, state: { in: ACTIVE } }, orderBy: { openedAt: "desc" } });
      return {
        tag: a.tag, name: a.nameEn, nameAr: a.nameAr, health: a.healthScore, state: a.healthState, drivers: a.healthDrivers,
        alerts: alerts.map((x) => ({ code: x.code, title: x.titleEn, severity: x.severity, facts: x.facts })),
      };
    }
    case "alert_evidence": {
      const alerts = await db.alert.findMany({
        where: { state: { in: ACTIVE }, kind: { not: "WASTE" } },
        include: { asset: true },
        orderBy: { openedAt: "desc" },
        take: 5,
      });
      return { alerts: alerts.map((x) => ({ code: x.code, asset: x.asset.tag, title: x.titleEn, severity: x.severity, state: x.state, facts: x.facts })) };
    }
    case "night_waste": {
      const alerts = await db.alert.findMany({ where: { state: { in: ACTIVE }, kind: "WASTE" }, include: { asset: true } });
      return {
        waste: alerts.map((x) => {
          const f = (x.facts ?? {}) as { m3PerDay?: number; kwhPerNight?: number };
          const sarPerDay = f.m3PerDay != null ? f.m3PerDay * tariffs.m3 : (f.kwhPerNight ?? 0) * tariffs.kwh;
          return { code: x.code, asset: x.asset.tag, title: x.titleEn, m3PerDay: f.m3PerDay, kwhPerNight: f.kwhPerNight, sarPerDay: Math.round(sarPerDay) };
        }),
      };
    }
    default:
      throw new BadRequestException(`Unknown tool ${name}`);
  }
}

export interface Proposal {
  name: "reassign_ticket" | "draft_purchase";
  summaryEn: string;
  summaryAr: string;
  data: Record<string, string | number | { partId: string; description: string; qty: number }[]>;
}

/** Actions are prepared here and run only after confirmation. */
export async function prepareAction(db: Db, name: string, args: ToolArgs): Promise<Proposal> {
  if (name === "reassign_ticket") {
    const t = await db.ticket.findUnique({ where: { code: (args.code ?? "").toUpperCase() }, include: { technician: true } });
    if (!t) throw new NotFoundException(`No ticket ${args.code ?? ""}`);
    if (!ACTIVE_TICKETS.includes(t.status as (typeof ACTIVE_TICKETS)[number])) throw new BadRequestException(`${t.code} is not active`);
    const all = await db.technician.findMany();
    const techs = all.filter((x) => x.id !== t.technicianId);
    const wanted = args.technician?.trim();
    const matches = (x: { name: string; nameAr: string }) => !!wanted && (x.name.toLowerCase().includes(wanted.toLowerCase()) || x.nameAr.includes(wanted));
    if (t.technician && matches(t.technician) && !techs.some(matches))
      throw new BadRequestException(`${t.code} is already assigned to ${t.technician.name}`);
    const tech = wanted
      ? techs.find(matches)
      : selectTechnician(t.category as Trade, t.siteId, techs, await openCounts(db));
    if (!tech) throw new BadRequestException("No other technician is available");
    return {
      name,
      summaryEn: `Move ${t.code} from ${t.technician?.name ?? "nobody"} to ${tech.name}`,
      summaryAr: `نقل ${t.code} من ${t.technician?.nameAr ?? "بدون فني"} إلى ${tech.nameAr}`,
      data: { ticketId: t.id, code: t.code, technicianId: tech.id, technician: tech.name, from: t.technician?.name ?? "" },
    };
  }
  if (name === "draft_purchase") {
    const short = (await lowStock(db, args.part || undefined)).filter((p) => p.free <= 2);
    if (!short.length) throw new BadRequestException("No part is short on stock");
    const parts = await db.part.findMany({ where: { sku: { in: short.map((p) => p.sku) } } });
    const lines = parts.map((p) => ({ partId: p.id, description: p.nameEn, qty: Math.max(1, 4 - (short.find((s) => s.sku === p.sku)?.free ?? 0)) }));
    return {
      name,
      summaryEn: `Draft a purchase request: ${lines.map((l) => `${l.qty}× ${l.description}`).join(", ")}`,
      summaryAr: `مسودة طلب شراء: ${parts.map((p, i) => `${lines[i].qty}× ${p.nameAr}`).join("، ")}`,
      data: { lines },
    };
  }
  throw new BadRequestException(`Unknown action ${name}`);
}
