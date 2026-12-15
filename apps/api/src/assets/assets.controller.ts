import {
  BadRequestException, Body, Controller, Get, Headers, NotFoundException, Param, Patch, Post, Query, UnauthorizedException,
} from "@nestjs/common";
import { AssetType, Prisma } from "@prisma/client";
import { ASSET_TEMPLATES, RANGE_MS, READING_RANGES, ReadingRange, resolveLimits, validateLimits } from "@sfo/shared";
import { timingSafeEqual } from "crypto";
import { z } from "zod";
import { PrismaService } from "../prisma.service";
import { IngestService } from "./ingest.service";
import { DetectorService } from "../detector/detector.service";
import { SettingsService } from "../settings/settings.service";
import { level, limitsOf, signalOf } from "./limits";

const assetInclude = {
  site: { select: { code: true, nameEn: true, nameAr: true, serverRoom: true } },
  sensors: true,
  alerts: { where: { state: { in: ["OPEN", "ACKNOWLEDGED", "TICKETED"] } }, select: { code: true, kind: true, severity: true, state: true } },
} satisfies Prisma.AssetInclude;

type AssetRow = Prisma.AssetGetPayload<{ include: typeof assetInclude }>;

const IngestBody = z.object({
  readings: z
    .array(z.object({ sensorId: z.string().min(1), at: z.coerce.date().optional(), value: z.number().finite() }))
    .min(1)
    .max(5000),
});

const LimitsBody = z.union([
  z.object({ reset: z.literal(true) }),
  z.object({
    warnHigh: z.number().finite().nullable().optional(),
    critHigh: z.number().finite().nullable().optional(),
    warnLow: z.number().finite().nullable().optional(),
    critLow: z.number().finite().nullable().optional(),
  }),
]);

/** Downsampling per range: raw readings for short ranges, 5-minute summaries for long ones. */
const BIN: Record<ReadingRange, { table: "raw" | "agg"; seconds: number }> = {
  "1h": { table: "raw", seconds: 10 },
  "6h": { table: "raw", seconds: 60 },
  "1d": { table: "agg", seconds: 300 },
  "1w": { table: "agg", seconds: 1800 },
};

export function assetDto(a: AssetRow) {
  const tpl = ASSET_TEMPLATES[a.type as AssetType];
  return {
    tag: a.tag,
    type: a.type,
    nameEn: a.nameEn,
    nameAr: a.nameAr,
    area: a.area,
    criticality: a.criticality,
    servesServerRoom: a.servesServerRoom,
    site: a.site,
    health: { score: a.healthScore, state: a.healthState, drivers: a.healthDrivers ?? [], at: a.healthAt?.toISOString() ?? null },
    alerts: a.alerts,
    sensors: tpl.signals.map((sig) => {
      const s = a.sensors.find((x) => x.signal === sig.key)!;
      const limits = limitsOf(s);
      return {
        id: s.id,
        signal: sig.key,
        nameEn: sig.nameEn,
        nameAr: sig.nameAr,
        deviceEn: sig.deviceEn,
        deviceAr: sig.deviceAr,
        unit: sig.unit,
        decimals: sig.decimals,
        min: sig.min,
        max: sig.max,
        limits,
        defaults: resolveLimits(sig, a.rating as Record<string, number>),
        value: s.lastValue,
        at: s.lastAt?.toISOString() ?? null,
        level: s.lastValue == null ? null : level(s.lastValue, limits),
      };
    }),
  };
}

@Controller()
export class AssetsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ingestSvc: IngestService,
    private readonly detector: DetectorService,
    private readonly settings: SettingsService,
  ) {}

  /** Numbers for the Asset Pulse wall. Money is priced here, on read, from the tariffs. */
  @Get("assets/summary")
  async summary() {
    const now = Date.now();
    const [assets, sensors, alerts, s] = await Promise.all([
      this.prisma.asset.findMany({ select: { healthState: true, siteId: true } }),
      this.prisma.sensor.findMany({ select: { lastAt: true } }),
      this.prisma.alert.findMany({ where: { state: { in: ["OPEN", "ACKNOWLEDGED", "TICKETED"] } }, select: { kind: true, severity: true, facts: true } }),
      this.settings.all(),
    ]);
    const health = { CRITICAL: 0, WATCH: 0, NORMAL: 0, UNKNOWN: 0 } as Record<string, number>;
    for (const a of assets) health[a.healthState] = (health[a.healthState] ?? 0) + 1;
    const severity = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 } as Record<string, number>;
    for (const a of alerts) severity[a.severity] = (severity[a.severity] ?? 0) + 1;
    let m3PerDay = 0;
    let kwhPerNight = 0;
    for (const a of alerts.filter((x) => x.kind === "WASTE")) {
      const f = (a.facts ?? {}) as { m3PerDay?: number; kwhPerNight?: number };
      m3PerDay += f.m3PerDay ?? 0;
      kwhPerNight += f.kwhPerNight ?? 0;
    }
    const tariffs = { kwh: Number(s["tariff.kwh"]), m3: Number(s["tariff.m3"]) };
    return {
      assets: assets.length,
      sites: new Set(assets.map((a) => a.siteId)).size,
      sensors: sensors.length,
      reporting: sensors.filter((x) => x.lastAt && now - x.lastAt.getTime() <= 60_000).length,
      lastIngestAt: this.ingestSvc.lastIngestAt?.toISOString() ?? null,
      lastDetectorRunAt: this.detector.lastRunAt?.toISOString() ?? null,
      alerts: { total: alerts.length, ...severity },
      health,
      waste: {
        m3PerDay: Number(m3PerDay.toFixed(1)),
        kwhPerNight: Math.round(kwhPerNight),
        sarPerMonth: Math.round((m3PerDay * tariffs.m3 + kwhPerNight * tariffs.kwh) * 30),
        tariffs,
      },
    };
  }

  @Get("assets")
  async list(@Query("site") site?: string, @Query("type") type?: string) {
    const rows = await this.prisma.asset.findMany({
      where: { ...(site ? { site: { code: site } } : {}), ...(type ? { type: type as AssetType } : {}) },
      include: assetInclude,
    });
    // Worst first: no score (unknown) after critical, then ascending score.
    return rows
      .map(assetDto)
      .sort((a, b) => (a.health.score ?? 49.5) - (b.health.score ?? 49.5) || a.tag.localeCompare(b.tag));
  }

  @Get("assets/:tag")
  async get(@Param("tag") tag: string) {
    const a = await this.prisma.asset.findUnique({ where: { tag }, include: assetInclude });
    if (!a) throw new NotFoundException();
    return assetDto(a);
  }

  @Get("assets/:tag/readings")
  async readings(@Param("tag") tag: string, @Query("signal") signal: string, @Query("range") range: string = "1h") {
    if (!READING_RANGES.includes(range as ReadingRange)) throw new BadRequestException("range must be 1h, 6h, 1d or 1w");
    const sensor = await this.prisma.sensor.findFirst({ where: { signal, asset: { tag } } });
    if (!sensor) throw new NotFoundException();
    const r = range as ReadingRange;
    const from = new Date(Date.now() - RANGE_MS[r]);
    const bin = BIN[r];
    const interval = `${bin.seconds} seconds`;
    const rows =
      bin.table === "raw"
        ? await this.prisma.$queryRaw<{ t: Date; v: number; lo: number; hi: number }[]>`
            SELECT date_bin(${interval}::interval, at, TIMESTAMP '2000-01-01') AS t, avg(value) AS v, min(value) AS lo, max(value) AS hi
            FROM "Reading" WHERE "sensorId" = ${sensor.id} AND at >= ${from} AND quality = 'GOOD'
            GROUP BY 1 ORDER BY 1`
        : await this.prisma.$queryRaw<{ t: Date; v: number; lo: number; hi: number }[]>`
            SELECT date_bin(${interval}::interval, bucket, TIMESTAMP '2000-01-01') AS t,
                   sum(avg * n) / nullif(sum(n), 0) AS v, min(min) AS lo, max(max) AS hi
            FROM "ReadingAgg5m" WHERE "sensorId" = ${sensor.id} AND bucket >= ${from}
            GROUP BY 1 ORDER BY 1`;
    const limits = limitsOf(sensor);
    const points = rows.map((p) => {
      const at = p.t.getTime();
      const u = this.detector.usual(sensor.id, at);
      return {
        at: p.t.toISOString(),
        value: Number(p.v),
        min: Number(p.lo),
        max: Number(p.hi),
        usual: u ? [Number((u.mean - 2 * u.std).toFixed(3)), Number((u.mean + 2 * u.std).toFixed(3))] : null,
      };
    });
    // Forecast: only when the detector found a trend on this signal; a projection, not a failure date.
    const alert = await this.prisma.alert.findFirst({
      where: { assetId: sensor.assetId, signal, state: { in: ["OPEN", "ACKNOWLEDGED", "TICKETED"] } },
      orderBy: { openedAt: "desc" },
    });
    const hours = (alert?.facts as { forecastHours?: number } | null)?.forecastHours;
    const last = points[points.length - 1];
    const target = limits.critHigh ?? limits.warnHigh;
    const forecast =
      hours != null && last && target != null && target > last.value
        ? { from: { at: last.at, value: last.value }, to: { at: new Date(Date.parse(last.at) + hours * 3_600_000).toISOString(), value: target }, hours }
        : null;
    const alerts = await this.prisma.alert.findMany({
      where: { assetId: sensor.assetId, signal, openedAt: { lte: new Date() }, OR: [{ closedAt: null }, { closedAt: { gte: from } }] },
      select: { code: true, severity: true, openedAt: true, closedAt: true },
    });
    return {
      signal,
      range: r,
      limits,
      points,
      forecast,
      alerts: alerts.map((a) => ({ code: a.code, severity: a.severity, from: a.openedAt.toISOString(), to: a.closedAt?.toISOString() ?? null })),
    };
  }

  @Patch("sensors/:id/limits")
  async limits(@Param("id") id: string, @Body() body: unknown) {
    const parsed = LimitsBody.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message);
    const sensor = await this.prisma.sensor.findUnique({ where: { id }, include: { asset: true } });
    if (!sensor) throw new NotFoundException();
    const sig = signalOf(sensor.asset.type as AssetType, sensor.signal);
    const next =
      "reset" in parsed.data
        ? resolveLimits(sig, sensor.asset.rating as Record<string, number>)
        : { ...limitsOf(sensor), ...parsed.data };
    const err = validateLimits(next);
    if (err) throw new BadRequestException(err);
    const saved = await this.prisma.sensor.update({
      where: { id },
      data: { warnHigh: next.warnHigh ?? null, critHigh: next.critHigh ?? null, warnLow: next.warnLow ?? null, critLow: next.critLow ?? null },
    });
    return { id: saved.id, limits: limitsOf(saved) };
  }

  /** Device entrance. Needs `x-api-key` equal to INGEST_API_KEY; closed when the key is not set. */
  @Post("ingest")
  async ingest(@Headers("x-api-key") key: string | undefined, @Body() body: unknown) {
    const expected = process.env.INGEST_API_KEY;
    if (!expected || !key || key.length !== expected.length || !timingSafeEqual(Buffer.from(key), Buffer.from(expected)))
      throw new UnauthorizedException();
    const parsed = IngestBody.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message);
    const now = new Date();
    return this.ingestSvc.ingest(parsed.data.readings.map((r) => ({ sensorId: r.sensorId, value: r.value, at: r.at ?? now })));
  }
}
