import type { Priority, StockStatus, TicketSource, TicketStatus, Trade } from "./enums";

export interface TicketPartDto {
  search: string;
  sku: string | null;
  nameEn: string | null;
  nameAr: string | null;
  qty: number;
  reserved: number;
  status: StockStatus;
  location: string | null;
  holdExpiresAt: string | null;
  reason: string;
}

export interface DispatchMessageDto {
  id: string;
  channel: "WHATSAPP" | "EMAIL" | "SMS" | "DASHBOARD";
  recipient: string;
  role: string;
  body: string;
  createdAt: string;
}

export interface TicketEventDto {
  id: string;
  type: string;
  actor: string;
  data: unknown;
  createdAt: string;
}

export interface TicketDto {
  code: string;
  source: TicketSource;
  priority: Priority;
  category: Trade;
  status: TicketStatus;
  createdAt: string;
  slaDueAt: string;
  respondedAt: string | null;
  partsReadyAt: string | null;
  resolvedAt: string | null;
  confidence: number;
  needsReview: boolean;
  triageMs: number;
  triageSource: "ai" | "rules";
  triageReason: string | null;
  photoUrl: string | null;
  audioUrl: string | null;
  attachments: { url: string; kind: "image" | "audio" | "video" | "document"; name: string; size: number }[];
  originalText: string;
  originalLang: string;
  titleEn: string;
  titleAr: string;
  descriptionEn: string;
  descriptionAr: string;
  form: { template: string; fields: Record<string, string | boolean | string[]> };
  site: { code: string; nameEn: string; nameAr: string };
  area: string | null;
  danger: boolean;
  technician: { id: string; name: string; trade: Trade; phone: string } | null;
  reporterName: string;
  stockStatus: StockStatus | null;
  parts: TicketPartDto[];
  messages?: DispatchMessageDto[];
  events?: TicketEventDto[];
  trackingToken?: string;
  steps?: { name: string; ms: number }[];
}

export type LiveEventType =
  | "ticket.created"
  | "ticket.updated"
  | "stock.changed"
  | "alert.opened"
  | "alert.updated"
  | "reading.batch"
  | "asset.updated";

export interface LiveEvent {
  type: LiveEventType;
  payload: unknown;
}
