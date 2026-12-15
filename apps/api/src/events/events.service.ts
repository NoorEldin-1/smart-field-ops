import { Injectable } from "@nestjs/common";
import type { LiveEventType } from "@sfo/shared";
import { Subject } from "rxjs";

@Injectable()
export class EventsService {
  readonly stream = new Subject<{ type: LiveEventType; payload: unknown }>();
  /** Open SSE connections, and when the last one closed (the simulator rests when nobody watches). */
  clients = 0;
  lastClientAt = new Date();
  readonly connected = new Subject<void>();

  open() {
    this.clients++;
    this.lastClientAt = new Date();
    this.connected.next();
  }

  close() {
    this.clients = Math.max(0, this.clients - 1);
    this.lastClientAt = new Date();
  }

  emit(type: LiveEventType, payload: unknown): void {
    this.stream.next({ type, payload });
  }
}
