import { Injectable } from "@nestjs/common";
import type { LiveEventType } from "@sfo/shared";
import { Subject } from "rxjs";

@Injectable()
export class EventsService {
  readonly stream = new Subject<{ type: LiveEventType; payload: unknown }>();

  emit(type: LiveEventType, payload: unknown): void {
    this.stream.next({ type, payload });
  }
}
