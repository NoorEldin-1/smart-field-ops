"use client";
import { PRIORITIES, TicketDto, TRADES } from "@sfo/shared";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import type { Stats } from "@/lib/api";
import { seconds } from "@/lib/format";
import { usePathname, useRouter } from "@/i18n/routing";
import { Empty, SkeletonRows } from "../ui/Misc";
import { Seg } from "../ui/Seg";
import { LiveTag } from "../ui/Tags";
import { useOpenTicket } from "./TicketDrawer";
import { TicketRow } from "./TicketRow";

export function TicketsPage() {
  const t = useTranslations("tickets");
  const tr = useTranslations();
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const open = useOpenTicket();
  const priority = params.get("priority") ?? "";
  const category = params.get("category") ?? "";
  const source = params.get("source") ?? "";
  const site = params.get("site") ?? "";
  const active = params.get("active") !== "false";
  const q = new URLSearchParams();
  if (priority) q.set("priority", priority);
  if (category) q.set("category", category);
  if (source) q.set("source", source);
  if (site) q.set("site", site);
  if (active) q.set("active", "true");
  const { data, error } = useSWR<TicketDto[]>(`/tickets?${q.toString()}`);
  const { data: stats } = useSWR<Stats>("/stats/triage");

  const set = (k: string, v: string) => {
    const p = new URLSearchParams(params.toString());
    if (v) p.set(k, v);
    else p.delete(k);
    router.replace(`${path}?${p.toString()}`, { scroll: false });
  };
  const filtered = !!(priority || category || source || site || !active);

  const kpis: [string, string, string][] = [
    [t("kCritical"), String(stats?.criticalOpen ?? "—"), "crit"],
    [t("kAvg"), stats ? `${seconds(stats.avgTriageMs)}s` : "—", ""],
    [t("kSla"), stats?.slaCompliance == null ? "—" : `${Math.round(stats.slaCompliance * 1000) / 10}%`, ""],
    [t("kBreached"), String(stats?.slaBreached ?? "—"), stats?.slaBreached ? "crit" : ""],
    [t("kPick"), String(stats?.awaitingPick ?? "—"), ""],
    [t("kPr"), String(stats?.purchaseRequests ?? "—"), stats?.purchaseRequests ? "warn" : ""],
  ];

  return (
    <section className="view on">
      <div className="pagehead">
        <div>
          <h1>{t("title")}</h1>
          <p className="sub">{t("sub")}</p>
        </div>
        <LiveTag label={t("live")} />
      </div>
      <div className="grid g4 kpi6">
        {kpis.map(([a, b, c]) => (
          <div key={a} className="card">
            <div className="small muted">{a}</div>
            <div className="big" style={{ fontSize: 28, marginTop: 6, color: c ? `var(--${c})` : "inherit" }}>
              {b}
            </div>
          </div>
        ))}
      </div>
      <div className="card mt">
        <div className="row between wrap" style={{ gap: 10 }}>
          <div className="row wrap">
            <Seg label={t("filterPriority")} value={priority} onChange={(v) => set("priority", v)} options={[{ value: "", label: t("all") }, ...PRIORITIES.map((p) => ({ value: p, label: tr(`priority.${p}`) }))]} />
            <Seg label={t("filterTrade")} value={category} onChange={(v) => set("category", v)} options={[{ value: "", label: t("allTrades") }, ...TRADES.map((p) => ({ value: p, label: tr(`trade.${p}`) }))]} />
            <Seg
              label={t("filterSource")}
              value={source}
              onChange={(v) => set("source", v)}
              options={[
                { value: "", label: t("allSources") },
                { value: "PERSON", label: t("people") },
                { value: "PUBLIC", label: t("public") },
                { value: "SENSOR", label: t("sensors") },
              ]}
            />
            {site && (
              <button className="chip on" onClick={() => set("site", "")} aria-label={`${site} ✕`}>
                {site} ✕
              </button>
            )}
          </div>
          <label className="check-row small">
            <input type="checkbox" checked={active} onChange={(e) => set("active", e.target.checked ? "" : "false")} />
            <span>{t("activeOnly")}</span>
          </label>
        </div>
        <div className="list mt" aria-live="polite">
          {error ? (
            <p className="err">{tr("common.apiDown")}</p>
          ) : !data ? (
            <SkeletonRows n={6} />
          ) : data.length === 0 ? (
            filtered ? (
              <Empty
                icon="search"
                title={t("emptyTitle")}
                body={t("emptyBody")}
                action={
                  <button className="btn ghost sm" onClick={() => router.replace(path)}>
                    {t("showAll")}
                  </button>
                }
              />
            ) : (
              <Empty icon="spark" title={t("emptyNone")} />
            )
          ) : (
            data.map((x) => <TicketRow key={x.code} t={x} onOpen={open} />)
          )}
        </div>
      </div>
    </section>
  );
}
