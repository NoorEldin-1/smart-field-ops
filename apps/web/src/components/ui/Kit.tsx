"use client";
import { PRIORITIES, STOCK_STATUSES, TICKET_STATUSES, TRADES } from "@sfo/shared";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Dropdown } from "./Dropdown";
import { Icon } from "./Icon";
import { Bar, Empty, SkeletonRows, Spark } from "./Misc";
import { Seg } from "./Seg";
import { LiveTag, PriorityTag, SourceBadge, StatusTag, StockTag, TradeTag } from "./Tags";

/** Every UI piece on one page, for the design check. */
export function Kit() {
  const t = useTranslations("kit");
  const [seg, setSeg] = useState("a");
  const [dd, setDd] = useState("1");
  return (
    <div className="app">
      <main>
        <h1>{t("title")}</h1>
        <div className="card mt">
          <div className="row wrap">
            {PRIORITIES.map((p) => (
              <PriorityTag key={p} p={p} />
            ))}
            {TRADES.map((p) => (
              <TradeTag key={p} trade={p} />
            ))}
            {TICKET_STATUSES.map((p) => (
              <StatusTag key={p} s={p} />
            ))}
            {STOCK_STATUSES.map((p) => (
              <StockTag key={p} s={p} />
            ))}
            <SourceBadge source="ai" />
            <SourceBadge source="rules" />
            <LiveTag label="Live" />
          </div>
          <div className="row wrap mt">
            <button className="btn">Primary</button>
            <button className="btn ghost">Ghost</button>
            <button className="btn sm">Small</button>
            <span className="pill">Pill</span>
            <span className="round">
              <Icon name="bell" />
            </span>
            <Seg label="seg" value={seg} onChange={setSeg} options={[{ value: "a", label: "One" }, { value: "b", label: "Two" }]} />
            <Dropdown label="dd" value={dd} onChange={setDd} options={[{ value: "1", label: "First" }, { value: "2", label: "Second" }]} />
          </div>
          <div className="grid g3 mt">
            <div className="card">
              <Spark seed={3} color="#2D6B67" />
              <Bar parts={[{ pct: 40, color: "var(--crit)" }, { pct: 30, color: "var(--warn)" }]} />
            </div>
            <div className="card">
              <SkeletonRows n={2} />
            </div>
            <div className="card">
              <Empty icon="check" title="Empty state" body="Body text" />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
