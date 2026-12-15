import { Injectable } from "@nestjs/common";
import { AssetType, Prisma } from "@prisma/client";
import { EventsService } from "../events/events.service";
import { PrismaService } from "../prisma.service";
import { inRange, signalOf } from "./limits";

export interface IncomingReading {
  sensorId: string;
  at: Date;
  value: number;
}

interface Meta {
  min: number;
  max: number;
  assetTag: string;
  signal: string;
}

/** The one entrance for readings: simulated and real devices both come through here. */
@Injectable()
export class IngestService {
  private meta = new Map<string, Meta>();
  /** Timestamp of the last stored batch, shown on the "path of a reading". */
  lastIngestAt: Date | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
  ) {}

  invalidate() {
    this.meta.clear();
  }

  private async loadMeta() {
    const sensors = await this.prisma.sensor.findMany({ include: { asset: { select: { tag: true, type: true } } } });
    this.meta = new Map(
      sensors.map((s) => {
        const sig = signalOf(s.asset.type as AssetType, s.signal);
        return [s.id, { min: sig.min, max: sig.max, assetTag: s.asset.tag, signal: s.signal }];
      }),
    );
  }

  async ingest(readings: IncomingReading[], opts: { emit?: boolean } = {}): Promise<{ stored: number; unknown: number }> {
    if (!readings.length) return { stored: 0, unknown: 0 };
    if (readings.some((r) => !this.meta.has(r.sensorId))) await this.loadMeta();
    const known = readings.filter((r) => this.meta.has(r.sensorId));
    if (!known.length) return { stored: 0, unknown: readings.length };

    await this.prisma.reading.createMany({
      data: known.map((r) => ({
        sensorId: r.sensorId,
        at: r.at,
        value: r.value,
        quality: inRange(this.meta.get(r.sensorId)!, r.value) ? "GOOD" : "BAD",
      })),
    });

    const latest = new Map<string, IncomingReading>();
    for (const r of known) {
      const prev = latest.get(r.sensorId);
      if (!prev || prev.at <= r.at) latest.set(r.sensorId, r);
    }
    const rows = [...latest.values()];
    await this.prisma.$executeRaw`
      UPDATE "Sensor" s SET "lastValue" = v.value, "lastAt" = v.at
      FROM (SELECT unnest(${rows.map((r) => r.sensorId)}::text[]) AS id,
                   unnest(${rows.map((r) => r.value)}::float8[]) AS value,
                   unnest(${rows.map((r) => r.at.toISOString())}::timestamp(3)[]) AS at) v
      WHERE s.id = v.id AND (s."lastAt" IS NULL OR s."lastAt" <= v.at)`;

    this.lastIngestAt = new Date();
    if (opts.emit !== false) {
      this.events.emit(
        "reading.batch",
        rows.map((r) => {
          const m = this.meta.get(r.sensorId)!;
          return { sensorId: r.sensorId, tag: m.assetTag, signal: m.signal, value: r.value, at: r.at.toISOString() };
        }),
      );
    }
    return { stored: known.length, unknown: readings.length - known.length };
  }

  /** Bulk history (simulator backfill) goes straight to the 5-minute summaries. */
  async ingestAggregates(rows: Prisma.ReadingAgg5mCreateManyInput[]) {
    for (let i = 0; i < rows.length; i += 5000) {
      await this.prisma.readingAgg5m.createMany({ data: rows.slice(i, i + 5000), skipDuplicates: true });
    }
  }
}
