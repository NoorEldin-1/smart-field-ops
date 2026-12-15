import { BadRequestException, Injectable, Logger, NotFoundException, OnApplicationBootstrap, OnModuleDestroy } from "@nestjs/common";
import { Interval } from "@nestjs/schedule";
import type { AssetType } from "@sfo/shared";
import { Subscription } from "rxjs";
import { IngestService } from "../assets/ingest.service";
import { EventsService } from "../events/events.service";
import { PrismaService } from "../prisma.service";
import { FAULTS, progress, RAMPS } from "./faults";
import { SiteKind } from "./load-profile";
import { ActiveFault, TwinAsset, twinReadings } from "./twin";

export const simulatorEnabled = () => process.env.SIMULATOR !== "off";
const TICK_MS = 5000;
const IDLE_PAUSE_MS = 15 * 60_000;
const BUCKET_MS = 300_000;
export const BACKFILL_HOURS = 72;

type SimAsset = TwinAsset & { id: string; tag: string };
type SimFault = ActiveFault & { id: string; assetId: string };

/** The digital twin: writes a reading for every sensor every 5 seconds through the one ingest entrance. */
@Injectable()
export class SimulatorService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger("Simulator");
  private assets: SimAsset[] | null = null;
  private faults: SimFault[] | null = null;
  private readonly stuck = new Map<string, number>();
  private lastTickAt: Date | null = null;
  private busy = false;
  private sub?: Subscription;
  private conn?: Subscription;

  constructor(
    private readonly prisma: PrismaService,
    private readonly ingest: IngestService,
    private readonly events: EventsService,
  ) {}

  async onApplicationBootstrap() {
    // Resolving the linked ticket heals the machine.
    this.sub = this.events.stream.subscribe((e) => {
      const p = e.payload as { code?: string; status?: string };
      if (e.type === "ticket.updated" && p?.status === "RESOLVED" && p.code) void this.healForTicket(p.code);
    });
    this.conn = this.events.connected.subscribe(() => void this.tick());
    if (!simulatorEnabled()) return;
    await this.backfillIfEmpty().catch((err) => this.log.error(err));
  }

  onModuleDestroy() {
    this.sub?.unsubscribe();
    this.conn?.unsubscribe();
  }

  invalidate() {
    this.assets = null;
    this.faults = null;
    this.stuck.clear();
    this.lastTickAt = null;
  }

  private async loadAssets(): Promise<SimAsset[]> {
    if (this.assets) return this.assets;
    const rows = await this.prisma.asset.findMany({ include: { sensors: { select: { id: true, signal: true } }, site: true } });
    this.assets = rows.map((a) => ({
      id: a.id,
      tag: a.tag,
      type: a.type as AssetType,
      rating: a.rating as Record<string, number>,
      siteKind: siteKind(a.site.serverRoom, a.servesServerRoom, a.site.code),
      sensors: a.sensors,
    }));
    return this.assets;
  }

  private async loadFaults(): Promise<SimFault[]> {
    if (this.faults) return this.faults;
    const rows = await this.prisma.demoFault.findMany({ where: { endedAt: null } });
    this.faults = rows
      .filter((f) => FAULTS[f.fault])
      .map((f) => ({ id: f.id, assetId: f.assetId, def: FAULTS[f.fault], startedAt: f.startedAt, rampMinutes: f.rampMinutes }));
    return this.faults;
  }

  /** Nobody watching for 15 minutes: rest. The next viewer triggers a catch-up. */
  get paused(): boolean {
    return this.events.clients === 0 && Date.now() - this.events.lastClientAt.getTime() > IDLE_PAUSE_MS;
  }

  @Interval(TICK_MS)
  async tick(now = new Date()) {
    if (!simulatorEnabled() || this.busy || this.paused) return;
    this.busy = true;
    try {
      // Catch up a long gap through the 5-minute summaries, then carry on live.
      if (this.lastTickAt && now.getTime() - this.lastTickAt.getTime() > 2 * BUCKET_MS) {
        await this.backfill(this.lastTickAt, now);
      }
      await this.step(now);
      this.lastTickAt = now;
    } catch (err) {
      this.log.error(err);
    } finally {
      this.busy = false;
    }
  }

  /** One reading per sensor at `at`. Exposed for tests and scenarios. */
  async step(at: Date) {
    const [assets, faults] = await Promise.all([this.loadAssets(), this.loadFaults()]);
    const readings = assets.flatMap((a) => twinReadings(a, at, faults.filter((f) => f.assetId === a.id), this.stuck));
    await this.ingest.ingest(readings);
  }

  async backfillIfEmpty() {
    if (await this.prisma.readingAgg5m.findFirst()) return;
    const now = new Date();
    await this.backfill(new Date(now.getTime() - BACKFILL_HOURS * 3_600_000), now);
  }

  /** History as 5-minute summaries (with any running faults applied at their own progress). */
  async backfill(from: Date, to: Date, onlyAssetId?: string) {
    const [assets, faults] = await Promise.all([this.loadAssets(), this.loadFaults()]);
    const start = Math.ceil(from.getTime() / BUCKET_MS) * BUCKET_MS;
    const rows: { sensorId: string; bucket: Date; avg: number; min: number; max: number; n: number }[] = [];
    for (const a of assets) {
      if (onlyAssetId && a.id !== onlyAssetId) continue;
      const af = faults.filter((f) => f.assetId === a.id);
      for (let t = start; t < to.getTime() - BUCKET_MS; t += BUCKET_MS) {
        const bucket = new Date(t);
        const samples = [0, 100_000, 200_000].map((o) => twinReadings(a, new Date(t + o), af));
        for (let i = 0; i < a.sensors.length; i++) {
          const vs = samples.map((s) => s[i].value);
          rows.push({
            sensorId: a.sensors[i].id, bucket,
            avg: vs.reduce((x, y) => x + y, 0) / vs.length, min: Math.min(...vs), max: Math.max(...vs), n: 60,
          });
        }
      }
    }
    await this.ingest.ingestAggregates(rows);
    return rows.length;
  }

  // ---- Demo lab ----

  async startFault(tag: string, fault: string, rampMinutes: number, by: string, opts: { backdateHours?: number } = {}) {
    const def = FAULTS[fault];
    if (!def) throw new BadRequestException(`Unknown fault ${fault}`);
    if (!RAMPS.includes(rampMinutes as (typeof RAMPS)[number])) throw new BadRequestException("rampMinutes must be 1, 10 or 60");
    const asset = await this.prisma.asset.findUnique({ where: { tag } });
    if (!asset) throw new NotFoundException(`Unknown asset ${tag}`);
    if (!def.types.includes(asset.type as AssetType)) throw new BadRequestException(`${def.nameEn} does not apply to ${asset.type}`);
    const startedAt = new Date(Date.now() - (opts.backdateHours ?? 0) * 3_600_000);
    const row = await this.prisma.demoFault.create({ data: { assetId: asset.id, fault, rampMinutes, startedBy: by, startedAt } });
    this.faults = null;
    if (opts.backdateHours) {
      // Rewrite this machine's history so the fault shows on past nights.
      const sensors = await this.prisma.sensor.findMany({ where: { assetId: asset.id }, select: { id: true } });
      await this.prisma.readingAgg5m.deleteMany({ where: { sensorId: { in: sensors.map((s) => s.id) }, bucket: { gte: startedAt } } });
      await this.backfill(startedAt, new Date(), asset.id);
    }
    this.events.emit("alert.updated", { fault: row.id });
    return row;
  }

  async stopFault(id: string) {
    const f = await this.prisma.demoFault.findUnique({ where: { id } });
    if (!f) throw new NotFoundException();
    await this.prisma.demoFault.update({ where: { id }, data: { endedAt: new Date() } });
    this.faults = null;
    this.stuck.clear();
    this.events.emit("alert.updated", { fault: id });
  }

  async healAll() {
    await this.prisma.demoFault.updateMany({ where: { endedAt: null }, data: { endedAt: new Date() } });
    this.faults = null;
    this.stuck.clear();
    this.events.emit("alert.updated", { healAll: true });
  }

  async healForTicket(code: string) {
    const alert = await this.prisma.alert.findFirst({ where: { ticket: { code } }, select: { assetId: true } });
    if (!alert) return;
    await this.prisma.demoFault.updateMany({ where: { assetId: alert.assetId, endedAt: null }, data: { endedAt: new Date() } });
    this.faults = null;
    this.stuck.clear();
  }

  async running() {
    const rows = await this.prisma.demoFault.findMany({
      where: { endedAt: null },
      orderBy: { startedAt: "desc" },
      include: { asset: { include: { alerts: { where: { state: { in: ["OPEN", "ACKNOWLEDGED", "TICKETED"] } }, select: { code: true, severity: true } } } } },
    });
    const now = new Date();
    return rows.map((f) => ({
      id: f.id,
      fault: f.fault,
      nameEn: FAULTS[f.fault]?.nameEn ?? f.fault,
      nameAr: FAULTS[f.fault]?.nameAr ?? f.fault,
      asset: { tag: f.asset.tag, nameEn: f.asset.nameEn, nameAr: f.asset.nameAr },
      rampMinutes: f.rampMinutes,
      startedAt: f.startedAt.toISOString(),
      startedBy: f.startedBy,
      progress: progress(f.startedAt, f.rampMinutes, now),
      alert: f.asset.alerts[0] ?? null,
    }));
  }
}

export function siteKind(siteServerRoom: boolean, servesServerRoom: boolean, siteCode: string): SiteKind {
  if (servesServerRoom || siteServerRoom) return "serverRoom";
  return siteCode === "DRC" ? "residential" : "office";
}
