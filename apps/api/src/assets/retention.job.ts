import { Injectable } from "@nestjs/common";
import { Interval } from "@nestjs/schedule";
import { PrismaService } from "../prisma.service";

export const RAW_KEEP_MS = 6 * 3_600_000;
export const AGG_KEEP_MS = 30 * 86_400_000;

/** Every 5 minutes: summarise raw readings into 5-minute buckets, then drop old data. */
@Injectable()
export class RetentionJob {
  constructor(private readonly prisma: PrismaService) {}

  @Interval(300_000)
  async tick() {
    await this.run();
  }

  async run(now = new Date()) {
    const to = new Date(Math.floor(now.getTime() / 300_000) * 300_000);
    const from = new Date(to.getTime() - 30 * 60_000);
    await this.aggregate(from, to);
    await this.prisma.reading.deleteMany({ where: { at: { lt: new Date(now.getTime() - RAW_KEEP_MS) } } });
    await this.prisma.readingAgg5m.deleteMany({ where: { bucket: { lt: new Date(now.getTime() - AGG_KEEP_MS) } } });
  }

  /** Summaries only use GOOD readings; re-running a window is safe (upsert). */
  async aggregate(from: Date, to: Date) {
    await this.prisma.$executeRaw`
      INSERT INTO "ReadingAgg5m" ("sensorId", bucket, avg, min, max, n)
      SELECT "sensorId", date_bin('5 minutes', at, TIMESTAMP '2000-01-01') AS bucket,
             avg(value), min(value), max(value), count(*)::int
      FROM "Reading"
      WHERE quality = 'GOOD' AND at >= ${from} AND at < ${to}
      GROUP BY 1, 2
      ON CONFLICT ("sensorId", bucket) DO UPDATE
        SET avg = EXCLUDED.avg, min = EXCLUDED.min, max = EXCLUDED.max, n = EXCLUDED.n`;
  }
}
