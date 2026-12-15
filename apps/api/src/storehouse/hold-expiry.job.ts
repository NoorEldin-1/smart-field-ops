import { Injectable, Logger } from "@nestjs/common";
import { Interval } from "@nestjs/schedule";
import { StorehouseService } from "./storehouse.service";

@Injectable()
export class HoldExpiryJob {
  private readonly log = new Logger(HoldExpiryJob.name);
  constructor(private readonly store: StorehouseService) {}

  @Interval(60_000)
  async run() {
    const n = await this.store.releaseExpired().catch((e) => (this.log.error(e), 0));
    if (n) this.log.log(`released ${n} expired holds`);
  }
}
