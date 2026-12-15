import { Controller, MessageEvent, Sse } from "@nestjs/common";
import { defer, finalize, interval, map, merge, Observable } from "rxjs";
import { EventsService } from "./events.service";

@Controller()
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Sse("events")
  stream(): Observable<MessageEvent> {
    const live = this.events.stream.pipe(map((e) => ({ type: e.type, data: e }) as MessageEvent));
    const ping = interval(25_000).pipe(map(() => ({ type: "ping", data: {} }) as MessageEvent));
    return defer(() => {
      this.events.open();
      return merge(live, ping).pipe(finalize(() => this.events.close()));
    });
  }
}
