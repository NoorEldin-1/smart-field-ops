import { siteKind } from "../simulator/load-profile";
import { Injectable, Logger } from "@nestjs/common";
import { Interval } from "@nestjs/schedule";
import { Prisma } from "@prisma/client";
import { AssetType } from "@sfo/shared";
import { limitsOf, signalOf } from "../assets/limits";
import { EventsService } from "../events/events.service";
import { PrismaService } from "../prisma.service";
import { SettingsService } from "../settings/settings.service";
import { learn, slotOf } from "./baseline";
import { detect } from "./detect";
import { healthScore } from "./health";
import { AssetWindow, Baseline, Finding, RaisedMap, SensorWindow } from "./types";
import { parseHHMM, wasteFindings } from "./waste";

export const detectorEnabled = () => process.env.DETECTOR !== "off";
const RELEARN_MS = 6 * 3_600_000;
const WASTE_EVERY_MS = 10 * 60_000;

export interface DetectorRun {
  at: Date;
  assetId: string;
  tag: string;
  findings: Finding[];
  /** Signals with data in the last 30 s (missing data never clears an alert). */
  fresh: string[];
}

/** Hook for the alert lifecycle (set by AlertsService, keeps the detector free of alert rules). */
export type FindingsSink = (runs: DetectorRun[]) => Promise<void>;

@Injectable()
export class DetectorService {
  private readonly log = new Logger("Detector");
  private readonly raised: RaisedMap = new Map();
  private baselines = new Map<string, Map<string, Baseline>>();
  private baselinesAt = 0;
  private waste = new Map<string, { at: number; findings: Finding[] }>();
  private busy = false;
  private sink: FindingsSink | null = null;
  lastRunAt: Date | null = null;

  /** Usual value for a sensor at a moment (hour of day and kind of day), once learned. */
  usual(sensorId: string, at: number): Baseline | null {
    return this.baselines.get(sensorId)?.get(slotOf(at)) ?? null;
  }
  lastFindings = new Map<string, Finding[]>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
    private readonly settings: SettingsService,
  ) {}

  setSink(sink: FindingsSink) {
    this.sink = sink;
  }

  invalidate() {
    this.raised.clear();
    this.baselines.clear();
    this.baselinesAt = 0;
    this.waste.clear();
    this.lastFindings.clear();
  }

  @Interval(10_000)
  async tick() {
    if (!detectorEnabled() || this.busy) return;
    this.busy = true;
    try {
      await this.run(new Date());
    } catch (err) {
      this.log.error(err);
    } finally {
      this.busy = false;
    }
  }

  /** Learns usual values per hour and kind of day, leaving out periods with alerts. */
  async relearn(now: Date) {
    const since = new Date(now.getTime() - 30 * 86_400_000);
    const [rows, alerts, sensors] = await Promise.all([
      this.prisma.readingAgg5m.findMany({ where: { bucket: { gte: since } }, select: { sensorId: true, bucket: true, avg: true } }),
      this.prisma.alert.findMany({ where: { kind: "MACHINE", openedAt: { gte: since } }, select: { assetId: true, openedAt: true, closedAt: true } }),
      this.prisma.sensor.findMany({ select: { id: true, assetId: true } }),
    ]);
    const assetOf = new Map(sensors.map((s) => [s.id, s.assetId]));
    const exclude = new Map<string, { from: number; to: number }[]>();
    for (const a of alerts) {
      const list = exclude.get(a.assetId) ?? [];
      list.push({ from: a.openedAt.getTime() - 300_000, to: (a.closedAt ?? now).getTime() + 300_000 });
      exclude.set(a.assetId, list);
    }
    const bySensor = new Map<string, { at: number; avg: number }[]>();
    for (const r of rows) {
      let list = bySensor.get(r.sensorId);
      if (!list) bySensor.set(r.sensorId, (list = []));
      list.push({ at: r.bucket.getTime(), avg: r.avg });
    }
    this.baselines = new Map([...bySensor].map(([id, list]) => [id, learn(list, exclude.get(assetOf.get(id) ?? "") ?? [])]));
    this.baselinesAt = now.getTime();
  }

  async run(now: Date): Promise<DetectorRun[]> {
    const t = now.getTime();
    if (t - this.baselinesAt > RELEARN_MS || !this.baselines.size) await this.relearn(now);
    const settings = await this.settings.all();
    const night = {
      start: parseHHMM(String(settings["waste.nightStart"])),
      end: parseHHMM(String(settings["waste.nightEnd"])),
      nights: 3,
      needed: Number(settings["waste.nightsNeeded"]),
    };

    const [assets, raw, aggs] = await Promise.all([
      this.prisma.asset.findMany({ include: { sensors: true, site: { select: { code: true, serverRoom: true } } } }),
      this.prisma.reading.findMany({
        where: { at: { gt: new Date(t - 15 * 60_000), lte: now } },
        select: { sensorId: true, at: true, value: true, quality: true },
        orderBy: { at: "asc" },
      }),
      this.prisma.readingAgg5m.findMany({ where: { bucket: { gt: new Date(t - 6 * 3_600_000) } }, orderBy: { bucket: "asc" } }),
    ]);
    const rawBy = group(raw, (r) => r.sensorId);
    const aggBy = group(aggs, (r) => r.sensorId);
    const feedAlive = assets.some((a) => a.sensors.some((s) => s.lastAt && t - s.lastAt.getTime() <= 30_000));

    const runs: DetectorRun[] = [];
    const healthEvents: { tag: string; score: number | null; state: string }[] = [];
    for (const asset of assets) {
      const type = asset.type as AssetType;
      const sensors: SensorWindow[] = asset.sensors.map((s) => {
        const bl = this.baselines.get(s.id);
        return {
          id: s.id,
          signal: s.signal,
          sig: signalOf(type, s.signal),
          limits: limitsOf(s),
          raw: (rawBy.get(s.id) ?? []).map((r) => ({ at: r.at.getTime(), value: r.value, good: r.quality === "GOOD" })),
          aggs: (aggBy.get(s.id) ?? []).map((r) => ({ at: r.bucket.getTime(), avg: r.avg })),
          lastAt: s.lastAt?.getTime() ?? null,
          baseline: bl?.get(slotOf(t)) ?? null,
          usualAt: bl ? (at: number) => bl.get(slotOf(at)) ?? null : undefined,
        };
      });
      const win: AssetWindow = { tag: asset.tag, type, rating: asset.rating as Record<string, number>, now: t, sensors, feedAlive };
      const findings = detect(win, this.raised);

      if (type === "WATER_METER" || type === "POWER_METER") {
        const cached = this.waste.get(asset.id);
        if (!cached || t - cached.at > WASTE_EVERY_MS) {
          const history = await this.prisma.readingAgg5m.findMany({
            where: { sensorId: { in: asset.sensors.map((s) => s.id) }, bucket: { gte: new Date(t - 4 * 86_400_000) } },
            orderBy: { bucket: "asc" },
          });
          const bySignal: Record<string, { at: number; avg: number }[]> = {};
          for (const h of history) {
            const sig = asset.sensors.find((s) => s.id === h.sensorId)!.signal;
            (bySignal[sig] ??= []).push({ at: h.bucket.getTime(), avg: h.avg });
          }
          this.waste.set(asset.id, { at: t, findings: wasteFindings(type, win.rating, bySignal, night, t, siteKind(asset.site.serverRoom, asset.servesServerRoom, asset.site.code)) });
        }
        findings.push(...this.waste.get(asset.id)!.findings);
      }

      const health = healthScore(win, findings);
      await this.prisma.asset.update({
        where: { id: asset.id },
        data: { healthScore: health.score, healthState: health.state, healthDrivers: health.drivers as unknown as Prisma.InputJsonValue, healthAt: now },
      });
      if (asset.healthScore !== health.score || asset.healthState !== health.state) healthEvents.push({ tag: asset.tag, score: health.score, state: health.state });
      this.lastFindings.set(asset.tag, findings);
      runs.push({ at: now, assetId: asset.id, tag: asset.tag, findings, fresh: sensors.filter((s) => s.lastAt != null && t - s.lastAt <= 30_000).map((s) => s.signal) });
    }
    if (this.sink) await this.sink(runs);
    this.lastRunAt = now;
    if (healthEvents.length) this.events.emit("asset.updated", healthEvents);
    return runs;
  }

  /** Forces the night-waste check on the next run (after a demo story rewrites history). */
  refreshWaste() {
    this.waste.clear();
  }
}

function group<T>(rows: T[], key: (r: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    let a = m.get(k);
    if (!a) m.set(k, (a = []));
    a.push(r);
  }
  return m;
}
