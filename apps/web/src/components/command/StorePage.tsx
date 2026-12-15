"use client";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import useSWR from "swr";
import { PickCard, post, PurchaseRequest, StockPart } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";
import { usePathname, useRouter } from "@/i18n/routing";
import { Icon } from "../ui/Icon";
import { Empty, SkeletonRows } from "../ui/Misc";
import { Seg } from "../ui/Seg";
import { PriorityTag, StockTag, TradeTag } from "../ui/Tags";
import { useOpenTicket } from "../tickets/TicketDrawer";
import { siteName } from "../tickets/TicketRow";
import { PrCard, useDeciderName } from "./ApprovalsPage";

export function StorePage() {
  const t = useTranslations("store");
  const tr = useTranslations();
  const locale = useLocale();
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const tab = (params.get("tab") as "pick" | "stock" | "pr") || "pick";
  const [q, setQ] = useState("");
  const { data: picks, mutate: mutatePicks } = useSWR<PickCard[]>("/store/picklist");
  const { data: parts } = useSWR<StockPart[]>(`/store/parts${q ? `?q=${encodeURIComponent(q)}` : ""}`, { keepPreviousData: true });
  const { data: prs, mutate: mutatePrs } = useSWR<PurchaseRequest[]>("/purchase-requests");
  const [name] = useDeciderName();
  const [err, setErr] = useState("");
  const open = useOpenTicket();
  const drafts = (prs ?? []).filter((p) => p.status === "DRAFT").length;

  const ready = async (code: string) => {
    try {
      await post(`/tickets/${code}/transition`, { to: "PARTS_READY", by: name || tr("tech.role.Storekeeper") });
      mutatePicks();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const decide = async (code: string, d: "approve" | "reject") => {
    if (!name.trim()) return setErr(tr("common.nameRequired"));
    try {
      await post(`/purchase-requests/${code}/${d}`, { by: name });
      mutatePrs();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <section className="view on">
      <div className="pagehead">
        <div>
          <h1>{t("title")}</h1>
          <p className="sub">{t("sub")}</p>
        </div>
        <Seg
          label={t("title")}
          value={tab}
          onChange={(v) => router.replace(v === "pick" ? path : `${path}?tab=${v}`)}
          options={[
            { value: "pick", label: t("tabPick", { n: picks?.length ?? 0 }) },
            { value: "stock", label: t("tabStock") },
            { value: "pr", label: t("tabPr", { n: drafts }) },
          ]}
        />
      </div>
      {err && (
        <p className="err" role="alert">
          {err}
        </p>
      )}

      {tab === "pick" &&
        (!picks ? (
          <SkeletonRows n={3} />
        ) : picks.length === 0 ? (
          <div className="card">
            <Empty icon="box" title={t("emptyPick")} />
          </div>
        ) : (
          <div className="grid g3">
            {picks.map((p) => (
              <div key={p.code} className="card" data-pick={p.code}>
                <div className="row between wrap">
                  <div className="row">
                    <PriorityTag p={p.priority} />
                    <TradeTag trade={p.category} />
                  </div>
                  <button className="code muted" style={{ background: "none", border: 0, cursor: "pointer" }} onClick={() => open(p.code)}>
                    {p.code}
                  </button>
                </div>
                <h3 style={{ marginTop: 10, fontSize: 15 }}>{locale === "ar" ? p.titleAr : p.titleEn}</h3>
                <div className="small muted">
                  {siteName(p.site, locale)} · {p.technician ?? tr("tickets.unassigned")} · {fmtDateTime(p.slaDueAt, locale)}
                </div>
                <div className="list mt">
                  {p.lines.map((l, i) => (
                    <div key={i} className="row between" style={{ padding: "8px 0" }}>
                      <div>
                        <div style={{ fontWeight: 500 }}>{locale === "ar" ? l.nameAr : l.nameEn}</div>
                        <div className="small muted">
                          {l.sku ?? "—"} {l.location && <span className="shelf">{l.location}</span>}
                        </div>
                      </div>
                      <div style={{ textAlign: "end" }}>
                        <b>
                          {l.reserved}/{l.qty}
                        </b>
                        {l.toBuy > 0 && (
                          <div className="small" style={{ color: "var(--crit)" }}>
                            {tr("drawer.toOrderN", { n: l.toBuy })}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                {p.lines.some((l) => l.toBuy > 0) && (
                  <div className="need warn mt">
                    <Icon name="cart" />
                    <div>{t("procurement")}</div>
                  </div>
                )}
                <button className="btn sm mt" style={{ width: "100%", justifyContent: "center" }} onClick={() => ready(p.code)}>
                  <Icon name="check" /> {t("markReady")}
                </button>
              </div>
            ))}
          </div>
        ))}

      {tab === "stock" && (
        <div className="card">
          <div className="card-h">
            <h2>{t("tabStock")}</h2>
            <div className="row">
              <label className="search">
                <Icon name="search" />
                <input placeholder={t("searchPh")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("searchPh")} />
              </label>
              <span className="tag">{t("partsN", { n: parts?.length ?? 0 })}</span>
              <span className="tag warn">{t("lowN", { n: (parts ?? []).filter((p) => p.low).length })}</span>
            </div>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th>{t("colSku")}</th>
                  <th>{t("colPart")}</th>
                  <th>{t("colCategory")}</th>
                  <th>{t("colShelf")}</th>
                  <th>{t("colReserved")}</th>
                  <th>{t("colFree")}</th>
                  <th>{t("colLocation")}</th>
                  <th>{t("colHolds")}</th>
                </tr>
              </thead>
              <tbody>
                {(parts ?? []).map((p) => (
                  <tr key={p.sku} data-sku={p.sku}>
                    <td className="code">{p.sku}</td>
                    <td>
                      {locale === "ar" ? p.nameAr : p.nameEn}
                      {p.low && (
                        <>
                          {" "}
                          <span className="tag warn">{t("lowStock")}</span>
                        </>
                      )}
                    </td>
                    <td>{tr.has(`trade.${p.category}`) ? tr(`trade.${p.category}` as "trade.HVAC") : p.category}</td>
                    <td>{p.onShelf}</td>
                    <td>{p.reserved}</td>
                    <td>
                      <StockTag s={p.free <= 0 ? "OUT_OF_STOCK" : p.low ? "PARTIAL" : "IN_STOCK"} /> <b data-free>{p.free}</b>
                    </td>
                    <td>
                      <span className="shelf">{p.location}</span>
                    </td>
                    <td className="small">
                      {p.holds.length === 0
                        ? "—"
                        : p.holds.map((h) => (
                            <div key={h.ticket}>
                              <button className="code" style={{ background: "none", border: 0, padding: 0, cursor: "pointer" }} onClick={() => open(h.ticket)}>
                                {h.ticket}
                              </button>{" "}
                              ×{h.qty}
                            </div>
                          ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "pr" &&
        (!prs ? (
          <SkeletonRows n={3} />
        ) : prs.length === 0 ? (
          <div className="card">
            <Empty icon="cart" title={tr("approvals.emptyPr")} />
          </div>
        ) : (
          <div className="grid g2">
            {prs.map((p) => (
              <PrCard key={p.code} p={p} onDecide={decide} />
            ))}
          </div>
        ))}
    </section>
  );
}
