import { Injectable, Logger } from "@nestjs/common";
import type { Channel } from "@prisma/client";

export interface OutboundMessage {
  channel: Channel;
  role: string;
  recipient: string;
  body: string;
}

/** A real WhatsApp/SMS/email provider implements this later. */
export interface ChannelAdapter {
  send(msg: OutboundMessage): Promise<void>;
}

/** Demo channel: the message is stored in the dispatch log and labelled simulated. */
@Injectable()
export class LogChannel implements ChannelAdapter {
  private readonly log = new Logger("SimulatedChannel");
  async send(msg: OutboundMessage): Promise<void> {
    this.log.debug(`[${msg.channel}] ${msg.role}: ${msg.body.slice(0, 80)}`);
  }
}
