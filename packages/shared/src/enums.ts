export const PRIORITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const TRADES = ["ELECTRICAL", "HVAC", "PLUMBING", "GENERAL"] as const;
export type Trade = (typeof TRADES)[number];

export const TICKET_STATUSES = ["OPEN", "PARTS_READY", "IN_PROGRESS", "RESOLVED"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const STOCK_STATUSES = ["IN_STOCK", "PARTIAL", "OUT_OF_STOCK"] as const;
export type StockStatus = (typeof STOCK_STATUSES)[number];

export const TICKET_SOURCES = ["PERSON", "SENSOR", "PUBLIC"] as const;
export type TicketSource = (typeof TICKET_SOURCES)[number];

export const REPORT_LANGUAGES = ["auto", "ar", "en", "ur", "hi", "tl", "bn"] as const;
export type ReportLanguage = (typeof REPORT_LANGUAGES)[number];

export const FORM_TEMPLATES = {
  ELECTRICAL: "FORM_ELECTRICAL_V1",
  HVAC: "FORM_HVAC_V1",
  PLUMBING: "FORM_PLUMBING_V1",
  GENERAL: "FORM_GENERAL_V1",
} as const;
