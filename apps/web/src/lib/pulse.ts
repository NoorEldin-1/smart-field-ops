"use client";
import type { Diagnosis, Priority } from "@sfo/shared";

export interface Limits {
  warnHigh?: number | null;
  critHigh?: number | null;
  warnLow?: number | null;
  critLow?: number | null;
}

export interface SensorDto {
  id: string;
  signal: string;
  nameEn: string;
  nameAr: string;
  deviceEn: string;
  deviceAr: string;
  unit: string;
  decimals: number;
  min: number;
  max: number;
  limits: Limits;
  defaults: Limits;
  value: number | null;
  at: string | null;
  level: "NORMAL" | "WARNING" | "CRITICAL" | null;
}

export interface Driver {
  signal: string;
  nameEn: string;
  nameAr: string;
  unit: string;
  decimals: number;
  value: number | null;
  usual: number | null;
  penalty: number;
  state: string;
}

export interface AssetDto {
  tag: string;
  type: string;
  nameEn: string;
  nameAr: string;
  area: string;
  criticality: string;
  servesServerRoom: boolean;
  site: { code: string; nameEn: string; nameAr: string; serverRoom: boolean };
  health: { score: number | null; state: "CRITICAL" | "WARNING" | "WATCH" | "NORMAL" | "UNKNOWN"; drivers: Driver[]; at: string | null };
  alerts: { code: string; kind: string; severity: Priority; state: string }[];
  sensors: SensorDto[];
}

export interface PulseSummary {
  assets: number;
  sites: number;
  sensors: number;
  reporting: number;
  lastIngestAt: string | null;
  lastDetectorRunAt: string | null;
  alerts: { total: number; CRITICAL: number; HIGH: number; MEDIUM: number; LOW: number };
  health: { CRITICAL: number; WARNING?: number; WATCH: number; NORMAL: number; UNKNOWN: number };
  waste: { m3PerDay: number; kwhPerNight: number; sarPerMonth: number; tariffs: { kwh: number; m3: number } };
}

export interface ReadingsDto {
  signal: string;
  range: string;
  limits: Limits;
  points: { at: string; value: number; min: number; max: number; usual: [number, number] | null }[];
  forecast: { from: { at: string; value: number }; to: { at: string; value: number }; hours: number } | null;
  alerts: { code: string; severity: Priority; from: string; to: string | null }[];
}

export type AlertKind = "MACHINE" | "WASTE" | "SENSOR";
export type AlertAction = "none" | "approve" | "create" | "advisory";

export interface AlertCardDto {
  code: string;
  kind: AlertKind;
  state: "OPEN" | "ACKNOWLEDGED" | "TICKETED" | "CLEARED" | "DISMISSED" | "RESOLVED";
  severity: Priority;
  titleEn: string;
  titleAr: string;
  pattern: string | null;
  signal: string | null;
  layer: number;
  evidenceScore: number | null;
  timesSeen: number;
  openedAt: string;
  lastSeenAt: string;
  closedAt: string | null;
  facts: Record<string, string | number> | null;
  ticket: { code: string; status: string } | null;
  action: string;
  prepared: boolean;
  diagnosed: boolean;
  asset: { tag: string; nameEn: string; nameAr: string; type: string; area: string };
  site: { code: string; nameEn: string; nameAr: string };
}

export interface AlertDetailDto extends AlertCardDto {
  evidence: Record<string, [string, number][]> | null;
  diagnosis: Diagnosis | null;
  workOrder: {
    triage: { priority: Priority; category: string; slaMinutes?: number };
    parts: { search: string; sku: string | null; nameEn: string; nameAr: string; location: string | null; qty: number; free: number }[];
    technician: { name: string; nameAr: string } | null;
  } | null;
  autonomy: "ADVISORY" | "ASSISTED" | "AUTOPILOT";
  pipeline: { step: string; at: string | null; seconds: number | null }[];
  timeline: { type: string; actor: string; data: Record<string, unknown> | null; at: string }[];
  ticketDetail: {
    code: string;
    status: string;
    priority: Priority;
    slaDueAt: string;
    technician: { name: string; nameAr: string } | null;
    parts: { sku: string | null; nameEn: string; nameAr: string; qty: number; reserved: number; status: string; location: string | null }[];
  } | null;
}

export const HEALTH_COLOR = (score: number | null) =>
  score == null ? "var(--muted)" : score < 50 ? "var(--crit)" : score < 85 ? "var(--warn)" : "var(--ok)";
export const HEALTH_TAG: Record<string, string> = { CRITICAL: "solid-crit", WARNING: "crit", WATCH: "warn", NORMAL: "ok", UNKNOWN: "" };
export const SEVERITY_TAG: Record<Priority, string> = { CRITICAL: "solid-crit", HIGH: "crit", MEDIUM: "warn", LOW: "" };
export const SEVERITY_EDGE: Record<Priority, string> = { CRITICAL: "var(--crit)", HIGH: "var(--crit)", MEDIUM: "var(--warn)", LOW: "#BFC5B8" };

export const fmtValue = (v: number | null | undefined, decimals = 1) => (v == null ? "—" : v.toFixed(decimals));

/** Money for night waste, priced on read from the tariffs. */
export function wasteSar(facts: Record<string, string | number> | null, tariffs?: { kwh: number; m3: number }) {
  if (!facts || !tariffs) return null;
  const m3 = Number(facts.m3PerDay ?? 0);
  const kwh = Number(facts.kwhPerNight ?? 0);
  const day = m3 * tariffs.m3 + kwh * tariffs.kwh;
  return day > 0 ? Math.round(day * 30) : null;
}
