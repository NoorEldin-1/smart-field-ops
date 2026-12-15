"use client";
import type { TicketDto } from "@sfo/shared";

export const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function handle<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg = res.statusText;
    try {
      const body = await res.json();
      msg = Array.isArray(body.message) ? body.message.join(", ") : (body.message ?? msg);
    } catch {}
    throw new ApiError(res.status, msg);
  }
  return res.json() as Promise<T>;
}

export const fetcher = <T,>(path: string): Promise<T> => fetch(`${API}${path}`).then((r) => handle<T>(r));

export function post<T>(path: string, body?: unknown, method = "POST"): Promise<T> {
  return fetch(`${API}${path}`, {
    method,
    headers: body instanceof FormData ? undefined : { "content-type": "application/json" },
    body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
  }).then((r) => handle<T>(r));
}

export const fileUrl = (p: string | null | undefined) => (p ? (p.startsWith("http") ? p : `${API}${p}`) : null);

export interface Site {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  cityEn: string;
  cityAr: string;
  areas: string[];
  serverRoom: boolean;
}

export interface Stats {
  criticalOpen: number;
  avgTriageMs: number;
  slaCompliance: number | null;
  slaBreached: number;
  awaitingPick: number;
  purchaseRequests: number;
  needsReview: number;
  total: number;
  active: number;
}

export interface StockPart {
  sku: string;
  nameEn: string;
  nameAr: string;
  category: string;
  location: string;
  onShelf: number;
  reserved: number;
  free: number;
  low: boolean;
  holds: { ticket: string; status: string; qty: number; expiresAt: string | null }[];
}

export interface PickCard {
  code: string;
  priority: TicketDto["priority"];
  category: TicketDto["category"];
  titleEn: string;
  titleAr: string;
  slaDueAt: string;
  site: { code: string; nameEn: string; nameAr: string };
  technician: string | null;
  lines: { sku: string | null; nameEn: string; nameAr: string; location: string | null; qty: number; reserved: number; toBuy: number; status: string }[];
}

export interface PurchaseRequest {
  code: string;
  status: "DRAFT" | "APPROVED" | "REJECTED";
  createdAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
  ticket: { code: string; priority: string } | null;
  lines: { sku: string | null; description: string; nameAr: string | null; qty: number; inCatalogue: boolean }[];
}

export interface Technician {
  id: string;
  name: string;
  nameAr: string;
  trade: TicketDto["category"];
  phone: string;
  available: boolean;
  site: { code: string; nameEn: string; nameAr: string };
  jobs: { code: string; priority: string; status: string; slaDueAt: string; respondedAt: string | null }[];
}

export interface Message {
  id: string;
  channel: "WHATSAPP" | "SMS" | "EMAIL" | "DASHBOARD";
  role: string;
  recipient: string;
  body: string;
  ticket: string | null;
  createdAt: string;
}

export interface Briefing {
  text: string;
  source: "ai" | "rules";
  at: string;
  needs: (
    | { kind: "sla"; code: string; minutesLeft: number }
    | { kind: "buy"; sku: string; name: string; qty: number }
    | { kind: "review"; count: number }
    | { kind: "alert"; code: string; tag: string; title: string }
  )[];
  facts: { activeTickets: number; criticalOpen: number; breached: number };
}

export interface SettingsResponse {
  values: Record<string, number | string | boolean>;
  limits: Record<string, { min: number; max: number }>;
  demoMode: boolean;
}

export interface AiHealth {
  ai: "live" | "rules" | "down";
  speech: "live" | "off" | "down";
}
