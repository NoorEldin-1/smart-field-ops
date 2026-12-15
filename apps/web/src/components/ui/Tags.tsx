"use client";
import type { Priority, StockStatus, TicketStatus, Trade } from "@sfo/shared";
import { useTranslations } from "next-intl";
import { PRIORITY_STYLE, STATUS_TAG, STOCK_TAG, TRADE_ICON } from "@/lib/format";
import { Icon } from "./Icon";

export function PriorityTag({ p }: { p: Priority }) {
  const t = useTranslations("priority");
  return <span className={`tag ${PRIORITY_STYLE[p].tag}`}>{t(p)}</span>;
}

export function TradeTag({ trade }: { trade: Trade }) {
  const t = useTranslations("trade");
  return (
    <span className="tag">
      <Icon name={TRADE_ICON[trade]} /> {t(trade)}
    </span>
  );
}

export function StatusTag({ s }: { s: TicketStatus }) {
  const t = useTranslations("status");
  return <span className={`tag ${STATUS_TAG[s]}`}>{t(s)}</span>;
}

export function StockTag({ s }: { s: StockStatus }) {
  const t = useTranslations("stock");
  return <span className={`tag ${STOCK_TAG[s]}`}>{t(s)}</span>;
}

export function SourceBadge({ source }: { source: "ai" | "rules" }) {
  const t = useTranslations("common");
  return source === "ai" ? <span className="tag ai shine">{t("aiModel")}</span> : <span className="tag warn">{t("rules")}</span>;
}

export function LiveTag({ label }: { label: string }) {
  return (
    <span className="tag ok live">
      <span className="dot" />
      {label}
    </span>
  );
}

export function Code({ children }: { children: React.ReactNode }) {
  return <span className="code muted">{children}</span>;
}
